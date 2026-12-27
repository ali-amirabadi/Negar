import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

const commands = new Map<string, (...args: unknown[]) => unknown>();
let disposeHandler: (() => void) | undefined;
let changeDocHandler: ((ev: { document: unknown }) => void) | undefined;
let changeEditorHandler: ((ed: { document: unknown } | undefined) => void) | undefined;
const infoMsgs: string[] = [];
const warnMsgs: string[] = [];
const errMsgs: string[] = [];
const executed: unknown[][] = [];

let activeEditor:
  | {
      document: {
        languageId: string;
        isDirty: boolean;
        uri: { scheme: string; fsPath: string; toString: () => string };
        getText: () => string;
        save: () => Promise<boolean>;
      };
    }
  | undefined;

const panel = {
  title: "",
  webview: { html: "" },
  reveal: vi.fn(),
  onDidDispose: (fn: () => void) => {
    disposeHandler = fn;
  },
};

vi.mock("vscode", () => ({
  ViewColumn: { Beside: 2 },
  Uri: { file: (p: string) => ({ fsPath: p, scheme: "file", toString: () => `file://${p}` }) },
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
    showInformationMessage: (m: string, btn?: string) => {
      infoMsgs.push(m);
      return Promise.resolve(btn);
    },
    createWebviewPanel: () => panel,
    onDidChangeActiveTextEditor: (fn: (ed: { document: unknown } | undefined) => void) => {
      changeEditorHandler = fn;
      return { dispose: () => {} };
    },
  },
  workspace: {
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
  infoMsgs.length = 0;
  warnMsgs.length = 0;
  errMsgs.length = 0;
  executed.length = 0;
  activeEditor = undefined;
  panel.webview.html = "";
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir && existsSync(dir)) rmSync(dir, { recursive: true, force: true });
  }
});

describe("vscode extension activation and commands", () => {
  it("registers preview, export, and lint-fix commands and handles missing/valid markdown editors", async () => {
    const dir = mkdtempSync(join(tmpdir(), "negar-vscode-"));
    tempDirs.push(dir);
    const mdFile = join(dir, "slides.md");
    writeFileSync(mdFile, "## كلاس\n\nفرمول $\\frac{1}{2}$\n", "utf8");

    const ctx = {
      subscriptions: [] as { dispose: () => void }[],
      asAbsolutePath: (rel: string) => join(dir, rel),
    } as unknown as import("vscode").ExtensionContext;

    await activate(ctx);
    expect(commands.has("negar.openPreview")).toBe(true);
    expect(commands.has("negar.exportPptx")).toBe(true);
    expect(commands.has("negar.exportHtml")).toBe(true);
    expect(commands.has("negar.exportPdf")).toBe(true);
    expect(commands.has("negar.lintFix")).toBe(true);

    // No active markdown editor -> warnings emitted cleanly.
    commands.get("negar.openPreview")?.();
    await commands.get("negar.exportPptx")?.();
    await commands.get("negar.lintFix")?.();
    expect(warnMsgs).toHaveLength(3);

    // Active saved markdown editor -> preview opens, lintFix normalizes, export builds PPTX & HTML.
    const saved = vi.fn().mockResolvedValue(true);
    activeEditor = {
      document: {
        languageId: "markdown",
        isDirty: true,
        uri: { scheme: "file", fsPath: mdFile, toString: () => `file://${mdFile}` },
        getText: () => "## كلاس\n\nفرمول $\\frac{1}{2}$\n",
        save: saved,
      },
    };
    commands.get("negar.openPreview")?.();
    expect(panel.webview.html).toContain("Content-Security-Policy");
    commands.get("negar.openPreview")?.();
    expect(panel.reveal).toHaveBeenCalled();

    changeDocHandler?.({ document: activeEditor.document });
    changeEditorHandler?.(activeEditor);

    await commands.get("negar.exportPptx")?.();
    expect(saved).toHaveBeenCalled();
    expect(existsSync(join(dir, "slides.pptx"))).toBe(true);
    expect(executed.some((args) => args[0] === "revealFileInOS")).toBe(true);

    await commands.get("negar.exportHtml")?.();
    expect(existsSync(join(dir, "slides.html"))).toBe(true);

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
    };
    await commands.get("negar.exportPptx")?.();
    expect(errMsgs.some((m) => m.includes("NEG-MATH-001"))).toBe(true);

    disposeHandler?.();
    await deactivate();
  });
});
