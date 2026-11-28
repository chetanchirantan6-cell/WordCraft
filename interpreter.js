'use strict';

class WordcraftError extends Error {
  constructor(line, column, message, incomplete = false) {
    super(`Line ${line}, column ${column}: ${message}`);
    this.line = line;
    this.column = column;
    this.incomplete = incomplete;
  }
}

const small = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
const tens = 'twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
const scales = ['billion', 'million', 'thousand'];
const numberWords = new Set([...small, ...tens, ...scales, 'hundred', 'and']);
const operators = [
  ['is at least', 'is at most', 'is not', 'is less than', 'is greater than', 'is'],
  ['plus', 'minus'],
  ['times', 'divided by', 'remainder after'],
].map(group => group.map(phrase => phrase.split(' ')));

const fail = (line, message, column = 1, incomplete = false) => {
  throw new WordcraftError(line, column, message, incomplete);
};
const isName = word => /^[a-z]+$/.test(word ?? '');
const isLetter = /^[\p{L}\p{M}]$/u;

function lex(source) {
  const rows = source.replace(/^\uFEFF/, '').split(/\r\n|\n|\r/);
  return rows.map((row, index) => {
    const line = index + 1;
    const tokens = [];
    for (const match of row.matchAll(/[\p{L}\p{M}]+|[^ \t]/gu)) {
      const text = match[0];
      const column = match.index + 1;
      if (!isLetter.test(Array.from(text)[0])) {
        fail(line, 'Use words, spaces, and line breaks. Spell out numbers.', column);
      }
      tokens.push({ text, value: text.toLowerCase(), line, column });
    }
    return { line, tokens, endColumn: row.length + 1 };
  });
}

function underHundred(words) {
  if (words.length === 1 && small.includes(words[0])) return small.indexOf(words[0]);
  const tensIndex = tens.indexOf(words[0]);
  if (tensIndex < 0) return undefined;
  const units = words.length === 1 ? 0 : small.indexOf(words[1]);
  if (words.length === 1 || (words.length === 2 && units > 0 && units < 10)) {
    return (tensIndex + 2) * 10 + units;
  }
}

function underThousand(words) {
  if (words[1] !== 'hundred') return underHundred(words);
  const hundreds = small.indexOf(words[0]);
  if (hundreds < 1 || hundreds > 9) return undefined;
  if (words.length === 2) return hundreds * 100;
  const rest = underHundred(words.slice(words[2] === 'and' ? 3 : 2));
  if (rest > 0) return hundreds * 100 + rest;
}

function readNumber(words, line, column) {
  let total = 0;
  for (const [index, scale] of scales.entries()) {
    const split = words.indexOf(scale);
    if (split < 0) continue;
    const part = underThousand(words.slice(0, split));
    if (!(part > 0)) fail(line, 'Invalid number in words.', column);
    total += part * 1000 ** (3 - index);
    words = words.slice(split + 1);
  }
  if (total && !words.length) return total;
  if (total && words[0] === 'and') {
    const rest = underHundred(words.slice(1));
    if (rest > 0) return total + rest;
    fail(line, 'Invalid number after and.', column);
  }
  const rest = underThousand(words);
  if (rest === undefined || (total && rest === 0)) fail(line, 'Invalid number in words.', column);
  return total + rest;
}

function readExpression(tokens, line, endColumn, depth = 0) {
  const words = tokens.map(token => token.value);
  let pos = 0;
  const at = index => tokens[index]?.column ?? endColumn;
  const matches = phrase => phrase.every((word, index) => words[pos + index] === word);

  function atom() {
    const start = pos;
    const column = at(pos);
    const word = words[pos++];
    if (word === 'the') {
      const name = words[pos++];
      if (!isName(name)) fail(line, 'Expected a variable name after the.', at(pos - 1));
      return { name, column };
    }
    if (word === 'true' || word === 'false') return { value: word === 'true', column };
    if (word === 'words') {
      const value = tokens.slice(pos).map(token => token.text).join(' ');
      if (!value) fail(line, 'Expected text after words.', at(pos));
      pos = words.length;
      return { value, column };
    }
    if (word === 'call') {
      if (depth >= 32) fail(line, 'Calls can nest up to thirty two levels in an expression.', column);
      const name = words[pos++];
      if (!isName(name)) fail(line, 'Expected a function name after call.', at(pos - 1));
      const args = [];
      if (pos < words.length) {
        if (words[pos] !== 'with') fail(line, 'Use with before function arguments.', at(pos));
        let first = ++pos;
        while (pos < words.length) {
          if (words[pos] === 'also' && words[pos - 1] !== 'the' && words[first] !== 'words') {
            args.push(readExpression(tokens.slice(first, pos), line, at(pos), depth + 1));
            first = pos + 1;
          }
          pos++;
        }
        args.push(readExpression(tokens.slice(first), line, endColumn, depth + 1));
      }
      return { call: name, args, column };
    }
    const negative = word === 'negative';
    const numberStart = negative ? pos : start;
    while (numberWords.has(words[pos])) pos++;
    if (!numberWords.has(words[numberStart])) {
      fail(line, 'Expected a number, true, false, words, the followed by a name, or call.', at(numberStart));
    }
    const value = readNumber(words.slice(numberStart, pos), line, column);
    return { value: negative ? -value : value, column };
  }

  function expression(level) {
    if (level === operators.length) return atom();
    const first = expression(level + 1);
    const steps = [];
    let phrase = operators[level].find(matches);
    while (phrase) {
      const column = at(pos);
      if (level === 0 && steps.length) fail(line, 'Use one comparison per expression.', column);
      pos += phrase.length;
      steps.push([phrase.join(' '), expression(level + 1), column]);
      phrase = operators[level].find(matches);
    }
    return steps.length ? { first, steps, column: first.column } : first;
  }

  const result = expression(0);
  if (pos !== words.length) fail(line, `Unexpected word "${tokens[pos].text}".`, at(pos));
  return result;
}

function parse(rows) {
  const root = { body: [] };
  const stack = [{ node: root, body: root.body }];
  for (const { line, tokens, endColumn } of rows) {
    if (!tokens.length) continue;
    const [command, ...args] = tokens.map(token => token.value);
    const column = tokens[0].column;
    const at = index => tokens[index]?.column ?? endColumn;
    const read = (start, end = tokens.length) => readExpression(tokens.slice(start, end), line, at(end));
    const frame = stack.at(-1);
    if (command === 'note') continue;
    if ((command === 'end' || command === 'otherwise') && args.length) fail(line, `Write ${command} on its own line.`, at(1));
    if (command === 'end') {
      if (stack.length === 1) fail(line, 'There is no block to end.', column);
      stack.pop();
      continue;
    }
    if (command === 'otherwise') {
      if (frame.node.command !== 'if' || frame.node.otherwise) fail(line, 'Otherwise must appear once inside an if block.', column);
      frame.node.otherwise = [];
      frame.body = frame.node.otherwise;
      continue;
    }

    const node = { command, line, column };
    switch (command) {
      case 'say':
        node.expression = read(1);
        break;
      case 'return':
        if (stack[1]?.node.command !== 'define') fail(line, 'Return belongs inside a function.', column);
        node.expression = read(1);
        break;
      case 'remember':
      case 'set': {
        const connector = command === 'remember' ? 'as' : 'to';
        if (!isName(args[0])) fail(line, 'Expected a variable name.', at(1));
        if (args[1] !== connector) fail(line, `Expected ${connector} after the variable name.`, at(2));
        node.name = args[0];
        node.expression = read(3);
        break;
      }
      case 'repeat':
      case 'while':
      case 'if': {
        const ending = command === 'repeat' ? 'times' : 'then';
        if (args.at(-1) !== ending) fail(line, `End this line with ${ending}.`, endColumn);
        node.expression = read(1, tokens.length - 1);
        break;
      }
      case 'define':
        if (stack.length !== 1) fail(line, 'Define functions at the top level.', column);
        if (!isName(args[0])) fail(line, 'Expected a function name.', at(1));
        node.name = args[0];
        node.params = [];
        if (args.length > 1) {
          if (args[1] !== 'with') fail(line, 'Use with before parameter names.', at(2));
          for (let i = 2; ; i += 2) {
            const name = args[i];
            if (!isName(name)) fail(line, 'Expected a parameter name.', at(i + 1));
            if (node.params.includes(name)) fail(line, `Parameter ${name} is already listed.`, at(i + 1));
            node.params.push(name);
            if (i + 1 === args.length) break;
            if (args[i + 1] !== 'also') fail(line, 'Use also between parameters.', at(i + 2));
          }
        }
        break;
      default:
        fail(line, `Unknown command "${tokens[0].text}".`, column);
    }

    frame.body.push(node);
    if (command === 'repeat' || command === 'while' || command === 'if' || command === 'define') {
      if (stack.length > 64) fail(line, 'Blocks can nest up to sixty four levels.', column);
      node.body = [];
      stack.push({ node, body: node.body });
    }
  }
  if (stack.length > 1) {
    const { line, column } = stack.at(-1).node;
    fail(line, 'This block is missing its end.', column, true);
  }
  return root.body;
}

function calculate(left, operator, right, line, column) {
  if (operator === 'is') return left === right;
  if (operator === 'is not') return left !== right;
  if (typeof left !== 'number' || typeof right !== 'number') fail(line, `${operator} needs two numbers.`, column);
  let result;
  switch (operator) {
    case 'is at least': return left >= right;
    case 'is at most': return left <= right;
    case 'is less than': return left < right;
    case 'is greater than': return left > right;
    case 'plus': result = BigInt(left) + BigInt(right); break;
    case 'minus': result = BigInt(left) - BigInt(right); break;
    case 'times': result = BigInt(left) * BigInt(right); break;
    case 'divided by':
    case 'remainder after':
      if (right === 0) fail(line, 'Cannot divide by zero.', column);
      result = operator === 'divided by' ? BigInt(left) / BigInt(right) : BigInt(left) % BigInt(right);
      break;
  }
  const number = Number(result);
  if (!Number.isSafeInteger(number)) fail(line, 'The result is outside the supported whole number range.', column);
  return number;
}

function boundedText(text, line, column) {
  if (text.length > 100000) fail(line, 'Text exceeds the limit of one hundred thousand characters.', column);
  return text;
}

const library = new Map([
  ['absolute', { arity: 1, type: 'number', apply: Math.abs }],
  ['minimum', { arity: 2, type: 'number', apply: Math.min }],
  ['maximum', { arity: 2, type: 'number', apply: Math.max }],
  ['uppercase', { arity: 1, type: 'string', apply: text => text.toUpperCase() }],
  ['lowercase', { arity: 1, type: 'string', apply: text => text.toLowerCase() }],
  ['length', { arity: 1, type: 'string', apply: text => Array.from(text).length }],
  ['join', { arity: 2, type: 'string', apply: (left, right) => left + ' ' + right }],
]);

function createSession() {
  const globals = new Map();
  const functions = new Map();

  function run(source, print = () => {}) {
    const program = parse(lex(source));
    let remaining = 25000;
    let outputSize = 0;

    function spend(line, column) {
      if (remaining-- <= 0) fail(line, 'Program reached its execution limit. Try fewer repetitions.', column);
    }

    function evaluate(expr, line, locals, depth) {
      const { column } = expr;
      spend(line, column);
      if (expr.name !== undefined) {
        if (locals.has(expr.name)) return locals.get(expr.name);
        if (globals.has(expr.name)) return globals.get(expr.name);
        fail(line, `Remember ${expr.name} before using it.`, column);
      }
      if (expr.call !== undefined) {
        if (depth >= 64) fail(line, 'Function calls reached the depth limit.', column);
        const builtin = library.get(expr.call);
        const fn = functions.get(expr.call);
        const count = builtin?.arity ?? fn?.params.length;
        if (count === undefined) fail(line, `Define ${expr.call} before calling it.`, column);
        if (expr.args.length !== count) fail(line, `${expr.call} needs ${count} argument(s).`, column);
        const args = expr.args.map(arg => evaluate(arg, line, locals, depth));
        if (builtin) {
          if (args.some(arg => typeof arg !== builtin.type)) {
            fail(line, `${expr.call} needs ${builtin.type === 'string' ? 'text' : 'numbers'}.`, column);
          }
          const result = builtin.apply(...args);
          return typeof result === 'string' ? boundedText(result, line, column) : result;
        }
        const scope = new Map(fn.params.map((name, index) => [name, args[index]]));
        const result = execute(fn.body, scope, depth + 1);
        if (result === undefined) fail(line, `${expr.call} finished without returning a value.`, column);
        return result;
      }
      if (!expr.steps) {
        return typeof expr.value === 'string' ? boundedText(expr.value, line, column) : expr.value;
      }
      let value = evaluate(expr.first, line, locals, depth);
      for (const [operator, right, operatorColumn] of expr.steps) {
        value = calculate(value, operator, evaluate(right, line, locals, depth), line, operatorColumn);
      }
      return value;
    }

    function execute(statements, locals, depth) {
      for (const node of statements) {
        const { command, line, column, name } = node;
        spend(line, column);
        if (command === 'define') {
          if (functions.has(name) || library.has(name)) fail(line, `Function ${name} already exists.`, column);
          functions.set(name, node);
          continue;
        }
        if (command === 'while') {
          while (true) {
            const condition = evaluate(node.expression, line, locals, depth);
            if (typeof condition !== 'boolean') fail(line, 'While needs true, false, or a comparison.', node.expression.column);
            if (!condition) break;
            const result = execute(node.body, locals, depth);
            if (result !== undefined) return result;
          }
          continue;
        }
        const value = evaluate(node.expression, line, locals, depth);
        switch (command) {
          case 'say': {
            const text = String(value);
            outputSize += text.length + 1;
            if (outputSize > 500000) fail(line, 'Program reached its output limit.', column);
            print(text);
            break;
          }
          case 'return':
            return value;
          case 'remember':
            if (locals.has(name)) fail(line, `${name} already exists. Use set to change it.`, column);
            locals.set(name, value);
            break;
          case 'set':
            if (!locals.has(name)) fail(line, `Remember ${name} before setting it in this scope.`, column);
            locals.set(name, value);
            break;
          case 'if': {
            if (typeof value !== 'boolean') fail(line, 'If needs true, false, or a comparison.', node.expression.column);
            const result = execute(value ? node.body : (node.otherwise ?? []), locals, depth);
            if (result !== undefined) return result;
            break;
          }
          case 'repeat':
            if (typeof value !== 'number' || value < 0) fail(line, 'Repeat needs a nonnegative whole number.', node.expression.column);
            for (let count = 0; count < value; count++) {
              spend(line, column);
              const result = execute(node.body, locals, depth);
              if (result !== undefined) return result;
            }
            break;
        }
      }
    }

    execute(program, globals, 0);
  }

  return { run };
}

function run(source, print) {
  return createSession().run(source, print);
}

const wordcraft = { createSession, run, lex, parse, WordcraftError };
if (typeof module !== 'undefined' && module.exports) module.exports = wordcraft;
else globalThis.Wordcraft = wordcraft;
