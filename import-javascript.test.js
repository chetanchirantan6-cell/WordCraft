'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { run } = require('./interpreter');
const { importJavaScript, ImportError } = require('./import-javascript');

test('translates functions, variables, arithmetic, loops and branches with matching output', () => {
  const javascript = fs.readFileSync(path.join(__dirname, 'examples/countdown.js'), 'utf8');
  const expected = [];
  const actual = [];
  vm.runInNewContext(javascript, { console: { log: value => expected.push(String(value)) } }, { timeout: 500 });
  const wordcraft = importJavaScript(javascript);
  assert.match(wordcraft, /^[\p{L}\p{M} \n]+$/u);
  run(wordcraft, value => actual.push(value));
  assert.deepEqual(actual, expected);
});

test('handles spelled number scales, negative numbers and Unicode text', () => {
  const actual = [];
  run(importJavaScript('console.log(987654321098); console.log(-20); console.log("नमस्ते दुनिया");'), value => actual.push(value));
  assert.deepEqual(actual, ['987654321098', '-20', 'नमस्ते दुनिया']);
});

for (const [source, line, message] of [
  ['let n = 1;\nconst broken = ;', 2, /Unexpected token/],
  ['console.log({});', 1, /ObjectExpression/],
  ['console.log(1 - (2 - 3));', 1, /preserve the order/],
  ['console.log(5 / 2);', 1, /outside the supported import subset/],
  ['console.log("Hello!");', 1, /single spaces between words/],
  ['const count = 2;\ncount = 3;', 2, /Assign only/],
  ['import fs from "node:fs";', 1, /ImportDeclaration/],
]) {
  test(`rejects ${source.replaceAll('\n', ' ')} with a source location`, () => {
    assert.throws(() => importJavaScript(source), error =>
      error instanceof ImportError && error.line === line && error.column > 0 && message.test(error.message));
  });
}
