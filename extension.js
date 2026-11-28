'use strict';

const vscode = require('vscode');
const { run, WordcraftError } = require('./interpreter');

function activate(context) {
  const output = vscode.window.createOutputChannel('Wordcraft');
  const diagnostics = vscode.languages.createDiagnosticCollection('wordcraft');

  context.subscriptions.push(output, diagnostics,
    vscode.workspace.onDidChangeTextDocument(({ document }) => diagnostics.delete(document.uri)),
    vscode.workspace.onDidCloseTextDocument(document => diagnostics.delete(document.uri)),
    vscode.commands.registerCommand('wordcraft.importJavaScript', async () => {
      const editor = vscode.window.activeTextEditor;
      if (editor?.document.languageId !== 'javascript') {
        vscode.window.showInformationMessage('Open a JavaScript file to import it.');
        return;
      }
      let source;
      try {
        const { importJavaScript } = require('./import-javascript');
        source = importJavaScript(editor.document.getText());
      } catch (error) {
        vscode.window.showErrorMessage(error.message);
        return;
      }
      const document = await vscode.workspace.openTextDocument({ language: 'wordcraft', content: source });
      await vscode.window.showTextDocument(document);
    }),
    vscode.commands.registerCommand('wordcraft.run', () => {
      const document = vscode.window.activeTextEditor?.document;
      if (document?.languageId !== 'wordcraft') {
        vscode.window.showInformationMessage('Open a Wordcraft file to run it.');
        return;
      }

      diagnostics.delete(document.uri);
      output.clear();
      const lines = [];
      try {
        run(document.getText(), line => lines.push(line));
      } catch (error) {
        lines.push(error.message);
        if (error instanceof WordcraftError) {
          const line = document.lineAt(error.line - 1);
          const start = Math.min(error.column - 1, line.text.length);
          const end = Math.min(start + 1, line.text.length);
          const range = new vscode.Range(error.line - 1, start, error.line - 1, end);
          const diagnostic = new vscode.Diagnostic(range, error.message, vscode.DiagnosticSeverity.Error);
          diagnostic.source = 'Wordcraft';
          diagnostics.set(document.uri, [diagnostic]);
        }
      }
      output.appendLine(lines.length ? lines.join('\n') : 'Program finished without output.');
      output.show(true);
    }));
}

module.exports = { activate };
