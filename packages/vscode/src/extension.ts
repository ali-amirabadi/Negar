import { randomBytes } from "node:crypto";
import { basename, dirname, join } from "node:path";
import { buildDeck, formatDiagnostic, lintDeck } from "@negar/cli";
import * as vscode from "vscode";
import {
  LanguageClient,
  type LanguageClientOptions,
  type ServerOptions,
  TransportKind,
} from "vscode-languageclient/node";
import { renderLivePreviewHtml } from "./webview.ts";

let client: LanguageClient | undefined;
let previewPanel: vscode.WebviewPanel | undefined;
let previewDocUri: string | undefined;
let updateTimer: ReturnType<typeof setTimeout> | undefined;

function activeMarkdownDocument(): vscode.TextDocument | undefined {
  const editor = vscode.window.activeTextEditor;
  if (editor && editor.document.languageId === "markdown") {
    return editor.document;
  }
  return undefined;
}

function updatePreview(doc: vscode.TextDocument): void {
  if (!previewPanel) return;
  const isFile = doc.uri.scheme === "file";
  const fileName = isFile ? basename(doc.uri.fsPath) : "deck.md";
  const rootDir = isFile ? dirname(doc.uri.fsPath) : undefined;
  const nonce = randomBytes(16).toString("hex");
  const result = renderLivePreviewHtml(doc.getText(), {
    fileName,
    ...(rootDir ? { rootDir } : {}),
    nonce,
  });
  previewPanel.title = `Negar: ${fileName}`;
  previewPanel.webview.html = result.html;
}

function schedulePreviewUpdate(doc: vscode.TextDocument): void {
  if (!previewPanel || doc.uri.toString() !== previewDocUri) return;
  if (updateTimer) clearTimeout(updateTimer);
  updateTimer = setTimeout(() => {
    updateTimer = undefined;
    updatePreview(doc);
  }, 150);
}

async function runExport(format: "pptx" | "html" | "pdf"): Promise<void> {
  const doc = activeMarkdownDocument();
  if (doc?.uri.scheme !== "file") {
    void vscode.window.showWarningMessage("Open a saved Markdown (.md) file to export.");
    return;
  }
  if (doc.isDirty) {
    await doc.save();
  }
  const result = await buildDeck(doc.uri.fsPath, {
    formats: [format],
    noHighlight: true,
  });
  if (result.hasErrors) {
    const first = result.diagnostics.find((d) => d.severity === "error") ?? result.diagnostics[0];
    const msg = first ? formatDiagnostic(first) : `Export to ${format.toUpperCase()} failed.`;
    void vscode.window.showErrorMessage(`Negar export failed: ${msg}`);
    return;
  }
  const built = result.outputs[0];
  if (built) {
    const action = await vscode.window.showInformationMessage(
      `Negar exported ${built.format.toUpperCase()}: ${basename(built.path)} (${built.bytes} B)`,
      "Reveal File",
    );
    if (action === "Reveal File") {
      await vscode.commands.executeCommand("revealFileInOS", vscode.Uri.file(built.path));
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
    vscode.commands.registerCommand("negar.openPreview", () => {
      const doc = activeMarkdownDocument();
      if (!doc) {
        void vscode.window.showWarningMessage("Open a Markdown (.md) file to preview.");
        return;
      }
      previewDocUri = doc.uri.toString();
      if (!previewPanel) {
        previewPanel = vscode.window.createWebviewPanel(
          "negarPreview",
          "Negar Preview",
          vscode.ViewColumn.Beside,
          { enableScripts: true, localResourceRoots: [] },
        );
        previewPanel.onDidDispose(() => {
          previewPanel = undefined;
          previewDocUri = undefined;
          if (updateTimer) clearTimeout(updateTimer);
        });
      } else {
        previewPanel.reveal(vscode.ViewColumn.Beside);
      }
      updatePreview(doc);
    }),
    vscode.commands.registerCommand("negar.exportPptx", () => runExport("pptx")),
    vscode.commands.registerCommand("negar.exportHtml", () => runExport("html")),
    vscode.commands.registerCommand("negar.exportPdf", () => runExport("pdf")),
    vscode.commands.registerCommand("negar.lintFix", async () => {
      const doc = activeMarkdownDocument();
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
    vscode.workspace.onDidChangeTextDocument((event) => {
      if (event.document.languageId === "markdown") {
        schedulePreviewUpdate(event.document);
      }
    }),
    vscode.window.onDidChangeActiveTextEditor((editor) => {
      if (editor?.document.languageId === "markdown" && previewPanel) {
        previewDocUri = editor.document.uri.toString();
        updatePreview(editor.document);
      }
    }),
  );
}

export async function deactivate(): Promise<void> {
  if (updateTimer) clearTimeout(updateTimer);
  if (client) {
    await client.stop();
  }
}
