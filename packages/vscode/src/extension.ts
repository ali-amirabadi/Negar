import { randomBytes } from "node:crypto";
import { basename, dirname, join } from "node:path";
import { buildDeck, formatDiagnostic, lintDeck, runDoctor, scaffoldNewDeck } from "@negar/cli";
import { listTemplates } from "@negar/themes";
import * as vscode from "vscode";
import {
  LanguageClient,
  type LanguageClientOptions,
  type ServerOptions,
  TransportKind,
} from "vscode-languageclient/node";
import { getSlideIndexAtLine, renderLivePreviewHtml } from "./webview.ts";

let client: LanguageClient | undefined;
let previewPanel: vscode.WebviewPanel | undefined;
let previewDocUri: string | undefined;
let previewFsPath: string | undefined;
let lastSlideIndex = 0;
let doctorChannel: vscode.OutputChannel | undefined;
let updateTimer: ReturnType<typeof setTimeout> | undefined;
let cursorTimer: ReturnType<typeof setTimeout> | undefined;

function activeMarkdownDocument(): vscode.TextDocument | undefined {
  const editor = vscode.window.activeTextEditor;
  if (editor && editor.document.languageId === "markdown") {
    return editor.document;
  }
  return undefined;
}

function cursorSlideForDoc(doc: vscode.TextDocument): number {
  const editor = vscode.window.activeTextEditor;
  if (editor && editor.document.uri.toString() === doc.uri.toString()) {
    return getSlideIndexAtLine(doc.getText(), editor.selection.active.line + 1);
  }
  return lastSlideIndex;
}

async function resolveTargetDocument(
  targetUri?: vscode.Uri,
): Promise<vscode.TextDocument | undefined> {
  if (targetUri) {
    if (targetUri.scheme !== "file") return undefined;
    return vscode.workspace.openTextDocument(targetUri);
  }
  return activeMarkdownDocument();
}

async function updatePreview(doc: vscode.TextDocument): Promise<void> {
  if (!previewPanel) return;
  const isFile = doc.uri.scheme === "file";
  const fileName = isFile ? basename(doc.uri.fsPath) : "deck.md";
  const rootDir = isFile ? dirname(doc.uri.fsPath) : undefined;
  const slideIdx = cursorSlideForDoc(doc);
  lastSlideIndex = slideIdx;
  const nonce = randomBytes(16).toString("hex");
  const result = await renderLivePreviewHtml(doc.getText(), {
    fileName,
    ...(rootDir ? { rootDir } : {}),
    nonce,
    initialSlide: slideIdx,
    highlight: true,
  });
  if (!previewPanel || doc.uri.toString() !== previewDocUri) return;
  previewPanel.title = `Negar: ${fileName}`;
  previewPanel.webview.html = result.html;
}

function schedulePreviewUpdate(doc: vscode.TextDocument): void {
  if (!previewPanel || doc.uri.toString() !== previewDocUri) return;
  if (updateTimer) clearTimeout(updateTimer);
  updateTimer = setTimeout(() => {
    updateTimer = undefined;
    void updatePreview(doc);
  }, 150);
}

function scheduleCursorSync(editor: vscode.TextEditor): void {
  if (!previewPanel || editor.document.uri.toString() !== previewDocUri) return;
  if (cursorTimer) clearTimeout(cursorTimer);
  cursorTimer = setTimeout(() => {
    cursorTimer = undefined;
    if (!previewPanel || editor.document.uri.toString() !== previewDocUri) return;
    const idx = getSlideIndexAtLine(editor.document.getText(), editor.selection.active.line + 1);
    if (idx !== lastSlideIndex) {
      lastSlideIndex = idx;
      void previewPanel.webview.postMessage({ type: "gotoSlide", index: idx });
    }
  }, 80);
}

async function runExport(
  format: "pptx" | "html" | "pdf",
  targetUri?: vscode.Uri,
  notifyWebview = false,
  mode: "slide" | "handout" = "slide",
): Promise<void> {
  const fsPath = targetUri?.scheme === "file" ? targetUri.fsPath : previewFsPath;
  let doc: vscode.TextDocument | undefined;
  if (targetUri) {
    doc = await resolveTargetDocument(targetUri);
  } else {
    doc = activeMarkdownDocument();
    if (!doc && fsPath) {
      doc = await vscode.workspace.openTextDocument(vscode.Uri.file(fsPath));
    }
  }
  if (doc?.uri.scheme !== "file") {
    const msg = "Open or select a saved Markdown (.md) file to export.";
    void vscode.window.showWarningMessage(msg);
    if (notifyWebview) {
      void previewPanel?.webview.postMessage({ type: "exportStatus", ok: false, message: msg });
    }
    return;
  }
  if (doc.isDirty) {
    await doc.save();
  }
  const result = await buildDeck(doc.uri.fsPath, {
    formats: [format],
    noHighlight: false,
    mode,
  });
  if (result.hasErrors) {
    const first = result.diagnostics.find((d) => d.severity === "error") ?? result.diagnostics[0];
    const msg = first ? formatDiagnostic(first) : `Export to ${format.toUpperCase()} failed.`;
    void vscode.window.showErrorMessage(`Negar export failed: ${msg}`);
    if (notifyWebview) {
      void previewPanel?.webview.postMessage({ type: "exportStatus", ok: false, message: msg });
    }
    return;
  }
  const built = result.outputs[0];
  if (built) {
    const okMsg = `Negar exported ${built.format.toUpperCase()}: ${basename(built.path)} (${built.bytes} B)`;
    if (notifyWebview) {
      void previewPanel?.webview.postMessage({ type: "exportStatus", ok: true, message: okMsg });
    }
    const action = await vscode.window.showInformationMessage(
      okMsg,
      "Open File",
      "Reveal in Folder",
    );
    const outUri = vscode.Uri.file(built.path);
    if (action === "Open File") {
      await vscode.env.openExternal(outUri);
    } else if (action === "Reveal in Folder") {
      await vscode.commands.executeCommand("revealFileInOS", outUri);
    }
  }
}

export async function activate(context: vscode.ExtensionContext): Promise<void> {
  const serverModule = context.asAbsolutePath(join("dist", "server.cjs"));
  const serverOptions: ServerOptions = {
    run: { module: serverModule, transport: TransportKind.ipc },
    debug: { module: serverModule, transport: TransportKind.ipc },
  };
  const clientOptions: LanguageClientOptions = {
    documentSelector: [{ scheme: "file", language: "markdown" }],
  };
  client = new LanguageClient("negar-lsp", "Negar Language Server", serverOptions, clientOptions);
  await client.start();

  context.subscriptions.push(
    vscode.commands.registerCommand("negar.openPreview", async (targetUri?: vscode.Uri) => {
      const doc = await resolveTargetDocument(targetUri);
      if (!doc) {
        void vscode.window.showWarningMessage("Open or select a Markdown (.md) file to preview.");
        return;
      }
      previewDocUri = doc.uri.toString();
      previewFsPath = doc.uri.scheme === "file" ? doc.uri.fsPath : undefined;
      if (!previewPanel) {
        previewPanel = vscode.window.createWebviewPanel(
          "negarPreview",
          "Negar Preview",
          vscode.ViewColumn.Beside,
          { enableScripts: true, localResourceRoots: [] },
        );
        previewPanel.webview.onDidReceiveMessage((msg: unknown) => {
          if (
            typeof msg === "object" &&
            msg !== null &&
            (msg as { type?: unknown }).type === "export"
          ) {
            const fmt = (msg as { format?: unknown }).format;
            if (fmt === "pptx" || fmt === "html" || fmt === "pdf") {
              const uri = previewFsPath ? vscode.Uri.file(previewFsPath) : undefined;
              void runExport(fmt, uri, true);
            }
          }
        });
        previewPanel.onDidDispose(() => {
          previewPanel = undefined;
          previewDocUri = undefined;
          previewFsPath = undefined;
          if (updateTimer) clearTimeout(updateTimer);
          if (cursorTimer) clearTimeout(cursorTimer);
        });
      } else {
        previewPanel.reveal(vscode.ViewColumn.Beside);
      }
      await updatePreview(doc);
    }),
    vscode.commands.registerCommand("negar.exportPptx", (targetUri?: vscode.Uri) =>
      runExport("pptx", targetUri),
    ),
    vscode.commands.registerCommand("negar.exportHtml", (targetUri?: vscode.Uri) =>
      runExport("html", targetUri),
    ),
    vscode.commands.registerCommand("negar.exportPdf", (targetUri?: vscode.Uri) =>
      runExport("pdf", targetUri),
    ),
    vscode.commands.registerCommand("negar.exportHandoutPdf", (targetUri?: vscode.Uri) =>
      runExport("pdf", targetUri, false, "handout"),
    ),
    vscode.commands.registerCommand("negar.lintFix", async (targetUri?: vscode.Uri) => {
      const doc = await resolveTargetDocument(targetUri);
      if (doc?.uri.scheme !== "file") {
        void vscode.window.showWarningMessage("Open a saved Markdown (.md) file to lint-fix.");
        return;
      }
      if (doc.isDirty) await doc.save();
      const res = lintDeck(doc.uri.fsPath, { fix: true });
      void vscode.window.showInformationMessage(
        res.fixed
          ? `Negar normalized ${res.changeCount} Arabic Yeh/Kaf character(s).`
          : "Negar: no Arabic Yeh/Kaf characters found outside code, math, and URLs.",
      );
    }),
    vscode.commands.registerCommand("negar.newFromTemplate", async () => {
      const items = listTemplates().map((tpl) => ({
        label: `${tpl.nameFa} (${tpl.id})`,
        description: tpl.name,
        detail: tpl.description,
        templateId: tpl.id,
      }));
      const picked = await vscode.window.showQuickPick(items, {
        placeHolder: "Select a Negar starter or academic template",
      });
      if (!picked) return;

      let targetDir = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
      if (!targetDir) {
        const chosen = await vscode.window.showOpenDialog({
          canSelectFiles: false,
          canSelectFolders: true,
          canSelectMany: false,
          openLabel: "Create slides.md here",
        });
        targetDir = chosen?.[0]?.fsPath;
      }
      if (!targetDir) return;

      const res = scaffoldNewDeck(targetDir, picked.templateId);
      if (!res.ok || !res.path) {
        void vscode.window.showErrorMessage(res.error ?? "Failed to create deck from template.");
        return;
      }
      const createdDoc = await vscode.workspace.openTextDocument(vscode.Uri.file(res.path));
      await vscode.window.showTextDocument(createdDoc);
      void vscode.window.showInformationMessage(
        `Negar created ${basename(res.path)} from template '${picked.templateId}'.`,
      );
    }),
    vscode.commands.registerCommand("negar.doctor", async (targetUri?: vscode.Uri) => {
      const doc = await resolveTargetDocument(targetUri);
      if (doc?.uri.scheme !== "file") {
        void vscode.window.showWarningMessage("Open a saved Markdown (.md) file to run Doctor.");
        return;
      }
      if (doc.isDirty) await doc.save();
      const report = runDoctor(doc.uri.fsPath);
      if (!doctorChannel) {
        doctorChannel = vscode.window.createOutputChannel("Negar Doctor");
      }
      const channel = doctorChannel;
      channel.clear();
      channel.appendLine(
        `Negar Doctor — ${basename(doc.uri.fsPath)}: ${report.slideStats.length} slide(s), ${report.totalWords} words, est. ~${report.estimatedMinutes} min`,
      );
      if (report.diagnostics.length === 0) {
        channel.appendLine("No issues found.");
      } else {
        for (const d of report.diagnostics) {
          channel.appendLine(formatDiagnostic(d));
        }
      }
      channel.show(true);
    }),
    vscode.workspace.onDidChangeTextDocument((event) => {
      if (event.document.languageId === "markdown") {
        schedulePreviewUpdate(event.document);
      }
    }),
    vscode.window.onDidChangeTextEditorSelection((event) => {
      if (event.textEditor.document.languageId === "markdown") {
        scheduleCursorSync(event.textEditor);
      }
    }),
    vscode.window.onDidChangeActiveTextEditor((editor) => {
      if (editor?.document.languageId === "markdown" && previewPanel) {
        previewDocUri = editor.document.uri.toString();
        previewFsPath =
          editor.document.uri.scheme === "file" ? editor.document.uri.fsPath : undefined;
        void updatePreview(editor.document);
      }
    }),
  );
}

export async function deactivate(): Promise<void> {
  if (updateTimer) clearTimeout(updateTimer);
  if (cursorTimer) clearTimeout(cursorTimer);
  doctorChannel?.dispose();
  doctorChannel = undefined;
  if (client) {
    await client.stop();
  }
}
