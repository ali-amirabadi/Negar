import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

const commands = new Map<string, (...args: unknown[]) => unknown>();
let disposeHandler: (() => void) | undefined;
let changeDocHandler: ((ev: { document: unknown }) => void) | undefined;
let changeSelectionHandler: ((ev: { textEditor: unknown }) => void) | undefined;
let changeEditorHandler: ((ed: { document: unknown } | undefined) => void) | undefined;
let webviewMsgHandler: ((msg: unknown) => void) | undefined;
const infoMsgs: string[] = [];
const warnMsgs: string[] = [];
const errMsgs: string[] = [];
const executed: unknown[][] = [];
const openedExternal: unknown[] = [];
const postedMessages: unknown[] = [];
let nextAction: string | undefined = "Reveal in Folder";
let nextQuickPickId: string | undefined = "thesis-defense";
let mockWorkspaceFolders: Array<{ uri: { fsPath: string } }> | undefined;
let nextOpenDialogFolders: Array<{ fsPath: string }> | undefined;
const shownDocs: string[] = [];

interface MockDoc {
  languageId: string;
  isDirty: boolean;
  uri: { scheme: string; fsPath: string; toString: () => string };
  getText: () => string;
  save: () => Promise<boolean>;
}

const docsByPath = new Map<string, MockDoc>();

let activeEditor:
  | {
      document: MockDoc;
      selection: { active: { line: number } };
    }
  | undefined;

const panel = {
  title: "",
  webview: {
    html: "",
    onDidReceiveMessage: (fn: (msg: unknown) => void) => {
      webviewMsgHandler = fn;
    },
    postMessage: (m: unknown) => {
      postedMessages.push(m);
      return Promise.resolve(true);
    },
  },
  reveal: vi.fn(),
  onDidDispose: (fn: () => void) => {
    disposeHandler = fn;
  },
};

vi.mock("vscode", () => ({
  ViewColumn: { Beside: 2 },
  Uri: { file: (p: string) => ({ fsPath: p, scheme: "file", toString: () => `file://${p}` }) },
  env: {
    openExternal: (uri: unknown) => {
      openedExternal.push(uri);
      return Promise.resolve(true);
    },
  },
  window: {
    get activeTextEditor() {
      return activeEditor;
    },
    showWarningMessage: (m: string) => {
      warnMsgs.push(m);
      return Promise.resolve(undefined);
    },
    showErrorMessage: (m: string) => {
      errMsgs.push(m);
      return Promise.resolve(undefined);
    },
    showInformationMessage: (m: string, ...buttons: string[]) => {
      infoMsgs.push(m);
      if (nextAction && buttons.includes(nextAction)) {
        return Promise.resolve(nextAction);
      }
      return Promise.resolve(buttons[0]);
    },
    showQuickPick: async (items: Array<{ templateId: string }>) =>
      nextQuickPickId ? items.find((i) => i.templateId === nextQuickPickId) : undefined,
    showOpenDialog: async () => nextOpenDialogFolders,
    showTextDocument: async (doc: MockDoc) => {
      shownDocs.push(doc.uri.fsPath);
      return doc;
    },
    createWebviewPanel: () => panel,
    onDidChangeTextEditorSelection: (fn: (ev: { textEditor: unknown }) => void) => {
      changeSelectionHandler = fn;
      return { dispose: () => {} };
    },
    onDidChangeActiveTextEditor: (fn: (ed: { document: unknown } | undefined) => void) => {
      changeEditorHandler = fn;
      return { dispose: () => {} };
    },
  },
  workspace: {
    get workspaceFolders() {
      return mockWorkspaceFolders;
    },
    openTextDocument: async (uri: { fsPath: string; scheme: string; toString: () => string }) => {
      const existing = docsByPath.get(uri.fsPath);
      if (existing) return existing;
      const text = readFileSync(uri.fsPath, "utf8");
      const d: MockDoc = {
        languageId: "markdown",
        isDirty: false,
        uri,
        getText: () => text,
        save: async () => true,
      };
      docsByPath.set(uri.fsPath, d);
      return d;
    },
    onDidChangeTextDocument: (fn: (ev: { document: unknown }) => void) => {
      changeDocHandler = fn;
      return { dispose: () => {} };
    },
  },
  commands: {
    registerCommand: (id: string, fn: (...args: unknown[]) => unknown) => {
      commands.set(id, fn);
      return { dispose: () => {} };
    },
    executeCommand: (...args: unknown[]) => {
      executed.push(args);
      return Promise.resolve(undefined);
    },
  },
}));

vi.mock("vscode-languageclient/node", () => ({
  TransportKind: { ipc: 1 },
  LanguageClient: class {
    start = vi.fn().mockResolvedValue(undefined);
    stop = vi.fn().mockResolvedValue(undefined);
  },
}));

import { activate, deactivate } from "./extension.ts";

const tempDirs: string[] = [];
afterEach(() => {
  commands.clear();
  docsByPath.clear();
  infoMsgs.length = 0;
  warnMsgs.length = 0;
  errMsgs.length = 0;
  executed.length = 0;
  openedExternal.length = 0;
  postedMessages.length = 0;
  nextAction = "Reveal in Folder";
  nextQuickPickId = "thesis-defense";
  mockWorkspaceFolders = undefined;
  nextOpenDialogFolders = undefined;
  shownDocs.length = 0;
  activeEditor = undefined;
  panel.webview.html = "";
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir && existsSync(dir)) rmSync(dir, { recursive: true, force: true });
  }
});

describe("vscode extension activation and commands", () => {
  it("supports preview, Export button bridge, Explorer targetUri, cursor sync, and Shiki exports", async () => {
    const dir = mkdtempSync(join(tmpdir(), "negar-vscode-"));
    tempDirs.push(dir);
    const mdContent = "## كلاس\n\nفرمول $\\frac{1}{2}$\n\n---\n\n```java\nint x = 1; // عدد\n```\n";
    const mdFile = join(dir, "slides.md");
    writeFileSync(mdFile, mdContent, "utf8");

    const ctx = {
      subscriptions: [] as { dispose: () => void }[],
      asAbsolutePath: (rel: string) => join(dir, rel),
    } as unknown as import("vscode").ExtensionContext;

    await activate(ctx);
    for (const id of [
      "negar.openPreview",
      "negar.exportPptx",
      "negar.exportHtml",
      "negar.exportPdf",
      "negar.lintFix",
      "negar.newFromTemplate",
    ]) {
      expect(commands.has(id)).toBe(true);
    }

    // No active markdown editor -> warnings emitted cleanly.
    await commands.get("negar.openPreview")?.();
    await commands.get("negar.exportPptx")?.();
    await commands.get("negar.lintFix")?.();
    expect(warnMsgs).toHaveLength(3);

    // Active saved markdown editor on slide 2 -> preview highlights with Shiki & starts on slide 1.
    const saved = vi.fn().mockResolvedValue(true);
    const doc: MockDoc = {
      languageId: "markdown",
      isDirty: true,
      uri: { scheme: "file", fsPath: mdFile, toString: () => `file://${mdFile}` },
      getText: () => mdContent,
      save: saved,
    };
    activeEditor = { document: doc, selection: { active: { line: 7 } } };

    await commands.get("negar.openPreview")?.();
    expect(panel.webview.html).toContain("Content-Security-Policy");
    expect(panel.webview.html).toContain('"initialSlide":1');
    expect(panel.webview.html).toContain('id="negar-export-btn"');
    expect(panel.webview.html).toMatch(/style="color:#[0-9A-Fa-f]{6}"/);

    await commands.get("negar.openPreview")?.();
    expect(panel.reveal).toHaveBeenCalled();

    // Cursor move back to slide 0 posts gotoSlide smoothly.
    activeEditor = { document: doc, selection: { active: { line: 0 } } };
    changeSelectionHandler?.({ textEditor: activeEditor });
    await new Promise((r) => setTimeout(r, 120));
    expect(postedMessages.some((m) => (m as { type?: string }).type === "gotoSlide")).toBe(true);

    changeDocHandler?.({ document: doc });
    changeEditorHandler?.(activeEditor);

    // Export PPTX with Reveal in Folder.
    nextAction = "Reveal in Folder";
    await commands.get("negar.exportPptx")?.();
    expect(saved).toHaveBeenCalled();
    expect(existsSync(join(dir, "slides.pptx"))).toBe(true);
    expect(executed.some((args) => args[0] === "revealFileInOS")).toBe(true);

    // Export HTML via Explorer targetUri with Open File.
    const explorerFile = join(dir, "explorer.md");
    writeFileSync(explorerFile, "## Explorer\n", "utf8");
    nextAction = "Open File";
    await commands.get("negar.exportHtml")?.({
      scheme: "file",
      fsPath: explorerFile,
      toString: () => `file://${explorerFile}`,
    });
    expect(existsSync(join(dir, "explorer.html"))).toBe(true);
    expect(openedExternal.length).toBeGreaterThanOrEqual(1);

    // Trigger export via Webview Export button message.
    webviewMsgHandler?.({ type: "export", format: "html" });
    await new Promise((r) => setTimeout(r, 150));
    expect(
      postedMessages.some((m) => (m as { type?: string; ok?: boolean }).type === "exportStatus"),
    ).toBe(true);

    await commands.get("negar.lintFix")?.();
    expect(infoMsgs.some((m) => m.includes("normalized"))).toBe(true);

    // Bad math triggers error notification cleanly.
    const badFile = join(dir, "bad.md");
    writeFileSync(badFile, "## Bad\n\n$$\\frac{1$$\n", "utf8");
    activeEditor = {
      document: {
        languageId: "markdown",
        isDirty: false,
        uri: { scheme: "file", fsPath: badFile, toString: () => `file://${badFile}` },
        getText: () => "## Bad\n\n$$\\frac{1$$\n",
        save: saved,
      },
      selection: { active: { line: 0 } },
    };
    await commands.get("negar.exportPptx")?.();
    expect(errMsgs.some((m) => m.includes("NEG-MATH-001"))).toBe(true);

    // Non-file targetUri warns cleanly without crashing.
    await commands.get("negar.openPreview")?.({
      scheme: "untitled",
      fsPath: "",
      toString: () => "untitled:1",
    });
    expect(warnMsgs.length).toBeGreaterThanOrEqual(4);
    await commands.get("negar.exportHtml")?.({
      scheme: "untitled",
      fsPath: "",
      toString: () => "untitled:1",
    });
    await commands.get("negar.lintFix")?.({
      scheme: "untitled",
      fsPath: "",
      toString: () => "untitled:1",
    });
    // Also exercise changeDocHandler & changeEditorHandler with non-markdown doc.
    changeDocHandler?.({ document: { languageId: "plaintext", uri: { toString: () => "x" } } });
    changeEditorHandler?.(undefined);
    changeSelectionHandler?.({ textEditor: { document: { languageId: "plaintext" } } });

    // Webview Export button on bad math posts error toast status cleanly.
    const badFile2 = join(dir, "bad2.md");
    writeFileSync(badFile2, "## Bad2\n\n$$\\frac{1$$\n", "utf8");
    activeEditor = {
      document: {
        languageId: "markdown",
        isDirty: false,
        uri: { scheme: "file", fsPath: badFile2, toString: () => `file://${badFile2}` },
        getText: () => "## Bad2\n\n$$\\frac{1$$\n",
        save: saved,
      },
      selection: { active: { line: 0 } },
    };
    await commands.get("negar.openPreview")?.();
    webviewMsgHandler?.({ type: "export", format: "pdf" });
    await new Promise((r) => setTimeout(r, 150));
    expect(
      postedMessages.some((m) => (m as { type?: string; ok?: boolean }).type === "exportStatus"),
    ).toBe(true);

    // P2-5: scaffold a thesis-defense deck via QuickPick (dialog fallback + overwrite error + cancel).
    const tplDir = mkdtempSync(join(tmpdir(), "negar-vscode-tpl-"));
    tempDirs.push(tplDir);
    nextQuickPickId = undefined;
    await commands.get("negar.newFromTemplate")?.();
    expect(existsSync(join(tplDir, "slides.md"))).toBe(false);

    nextQuickPickId = "thesis-defense";
    nextOpenDialogFolders = [{ fsPath: tplDir }];
    await commands.get("negar.newFromTemplate")?.();
    expect(existsSync(join(tplDir, "slides.md"))).toBe(true);
    expect(shownDocs).toContain(join(tplDir, "slides.md"));
    expect(readFileSync(join(tplDir, "slides.md"), "utf8")).toContain("دفاع پایان‌نامه");

    // Second invocation in same folder refuses to overwrite.
    mockWorkspaceFolders = [{ uri: { fsPath: tplDir } }];
    await commands.get("negar.newFromTemplate")?.();
    expect(errMsgs.some((m) => m.includes("already exists"))).toBe(true);

    disposeHandler?.();
    await deactivate();
  });
});
