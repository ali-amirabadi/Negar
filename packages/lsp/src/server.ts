#!/usr/bin/env node
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import {
  createConnection,
  ProposedFeatures,
  TextDocumentSyncKind,
  TextDocuments,
} from "vscode-languageserver/node";
import { TextDocument } from "vscode-languageserver-textdocument";
import { diagnoseDocument, getCodeActions, getCompletions } from "./features.ts";

const connection = createConnection(ProposedFeatures.all);
const documents = new TextDocuments(TextDocument);

function rootDirFromUri(uri: string): string | undefined {
  if (!uri.startsWith("file://")) return undefined;
  try {
    return dirname(fileURLToPath(uri));
  } catch {
    return undefined;
  }
}

connection.onInitialize(() => ({
  capabilities: {
    textDocumentSync: TextDocumentSyncKind.Incremental,
    completionProvider: {
      triggerCharacters: ["{", "=", ":", '"', "'", "/", "."],
    },
    codeActionProvider: true,
  },
}));

const pendingTimers = new Map<string, ReturnType<typeof setTimeout>>();

function scheduleValidate(doc: TextDocument): void {
  const prev = pendingTimers.get(doc.uri);
  if (prev) clearTimeout(prev);
  const timer = setTimeout(() => {
    pendingTimers.delete(doc.uri);
    const rootDir = rootDirFromUri(doc.uri);
    const diagnostics = diagnoseDocument(doc.getText(), doc.uri, rootDir ? { rootDir } : {});
    void connection.sendDiagnostics({ uri: doc.uri, diagnostics });
  }, 120);
  pendingTimers.set(doc.uri, timer);
}

documents.onDidOpen((event) => scheduleValidate(event.document));
documents.onDidChangeContent((event) => scheduleValidate(event.document));
documents.onDidClose((event) => {
  const prev = pendingTimers.get(event.document.uri);
  if (prev) clearTimeout(prev);
  pendingTimers.delete(event.document.uri);
  void connection.sendDiagnostics({ uri: event.document.uri, diagnostics: [] });
});

connection.onCompletion((params) => {
  const doc = documents.get(params.textDocument.uri);
  if (!doc) return [];
  const rootDir = rootDirFromUri(doc.uri);
  return getCompletions(doc.getText(), params.position, rootDir ? { rootDir } : {});
});

connection.onCodeAction((params) => {
  const doc = documents.get(params.textDocument.uri);
  if (!doc) return [];
  return getCodeActions(doc.getText(), doc.uri, params.context.diagnostics);
});

documents.listen(connection);
connection.listen();
