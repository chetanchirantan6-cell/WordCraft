'use strict';

(() => {
  const acorn = typeof module !== 'undefined' && module.exports
    ? require('./vendor/acorn')
    : globalThis.acorn;
  const small = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
  const tens = 'twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
  const scales = ['thousand', 'million', 'billion'];
  const operations = new Map([
    ['===', ['is', 1]], ['!==', ['is not', 1]],
    ['<', ['is less than', 1]], ['>', ['is greater than', 1]],
    ['<=', ['is at most', 1]], ['>=', ['is at least', 1]],
    ['+', ['plus', 2]], ['-', ['minus', 2]],
    ['*', ['times', 3]], ['%', ['remainder after', 3]],
  ]);
  const builtins = new Set(['absolute', 'minimum', 'maximum', 'uppercase', 'lowercase', 'length', 'join']);

  function spell(number) {
    if (number < 20) return small[number];
    if (number < 100) {
      const word = tens[Math.floor(number / 10) - 2];
      return number % 10 ? word + ' ' + spell(number % 10) : word;
    }
    if (number < 1000) {
      const word = spell(Math.floor(number / 100)) + ' hundred';
      return number % 100 ? word + ' ' + spell(number % 100) : word;
    }
    const index = number >= 1e9 ? 2 : number >= 1e6 ? 1 : 0;
    const scale = 1000 ** (index + 1);
    const word = spell(Math.floor(number / scale)) + ' ' + scales[index];
    return number % scale ? word + ' ' + spell(number % scale) : word;
  }

  class ImportError extends Error {
    constructor(location, message) {
      const { line, column } = location;
      super(`JavaScript line ${line}, column ${column + 1}: ${message}`);
      this.line = line;
      this.column = column + 1;
    }
  }

  function importJavaScript(source) {
    function fail(node, message) {
      throw new ImportError(node.loc.start, message);
    }

    let tree;
    try {
      tree = acorn.parse(source, { ecmaVersion: 'latest', sourceType: 'module', locations: true });
    } catch (error) {
      if (error.loc) throw new ImportError(error.loc, error.message.replace(/ \(\d+:\d+\)$/, ''));
      if (error instanceof RangeError) throw new ImportError({ line: 1, column: 0 }, 'Source is nested too deeply.');
      throw error;
    }

    const output = [];
    const globals = new Map();
    const functions = new Map();
    let expressionDepth = 0;

    function identifier(node) {
      if (node?.type !== 'Identifier' || !/^[a-z]+$/.test(node.name) || ['also', 'console', 'the'].includes(node.name)) {
        fail(node, 'Use names made of lowercase English letters, excluding also, console, and the.');
      }
      return node.name;
    }

    function expression(node, scope, minimum = 0, allowCall = true) {
      if (++expressionDepth > 64) fail(node, 'Expression is nested too deeply.');
      try {
        switch (node.type) {
          case 'Literal':
            if (typeof node.value === 'boolean') return String(node.value);
            if (typeof node.value === 'number' && Number.isSafeInteger(node.value) && node.value < 1e12) {
              return spell(node.value);
            }
            if (typeof node.value === 'string' && /^[\p{L}\p{M}]+(?: [\p{L}\p{M}]+)*$/u.test(node.value)) {
              return 'words ' + node.value;
            }
            fail(node, 'Use a boolean, a whole number below one trillion, or text with single spaces between words.');
            break;
          case 'Identifier': {
            const name = identifier(node);
            if (!scope.has(name) && !globals.has(name)) fail(node, `Declare ${name} before using it.`);
            return 'the ' + name;
          }
          case 'UnaryExpression':
            if (node.operator === '-' && node.argument.type === 'Literal' && typeof node.argument.value === 'number' && node.argument.value > 0) {
              return 'negative ' + expression(node.argument, scope);
            }
            fail(node, 'Only a minus sign before a positive whole number can be imported as a unary operator.');
            break;
          case 'BinaryExpression': {
            const operation = operations.get(node.operator);
            if (!operation) fail(node, `Operator ${node.operator} is outside the supported import subset.`);
            const [words, precedence] = operation;
            if (precedence < minimum) {
              fail(node, 'Store this calculation in a separate variable to preserve the order of operations.');
            }
            const left = expression(node.left, scope, precedence === 1 ? 2 : precedence, false);
            const right = expression(node.right, scope, precedence + 1, false);
            if (left.startsWith('words ') || (right.startsWith('words ') && !['===', '!=='].includes(node.operator))) {
              fail(node, 'Store text in a variable before combining it with an operator.');
            }
            return `${left} ${words} ${right}`;
          }
          case 'CallExpression': {
            if (!allowCall) fail(node, 'Store this call in a separate variable before using its result here.');
            const name = identifier(node.callee);
            if (scope.has(name)) fail(node, `The local variable ${name} hides this function.`);
            if (!functions.has(name)) fail(node, `Declare function ${name} before calling it.`);
            if (node.optional || node.arguments.length !== functions.get(name)) {
              fail(node, 'Use a direct call with one argument for each parameter.');
            }
            const args = node.arguments.map(argument => expression(argument, scope, 0, false));
            if (args.slice(0, -1).some(arg => arg.startsWith('words '))) {
              fail(node, 'Put inline text last or store it in a separate variable.');
            }
            return 'call ' + name + (args.length ? ' with ' + args.join(' also ') : '');
          }
          default:
            fail(node, `Expression ${node.type} is outside the supported import subset.`);
        }
      } finally {
        expressionDepth--;
      }
    }

    const emit = (indent, text) => output.push('    '.repeat(indent) + text);
    function block(node, scope, indent, inFunction) {
      if (node.type === 'BlockStatement') {
        for (const child of node.body) statement(child, scope, indent, inFunction, false);
      } else {
        statement(node, scope, indent, inFunction, false);
      }
    }

    function statement(node, scope, indent, inFunction = false, declarations = true) {
      if (indent > 32) fail(node, 'Blocks are nested too deeply.');
      switch (node.type) {
        case 'EmptyStatement': break;
        case 'VariableDeclaration':
          if (!declarations || !['let', 'const'].includes(node.kind)) {
            fail(node, 'Use let or const at the program or function level.');
          }
          for (const entry of node.declarations) {
            const name = identifier(entry.id);
            if (!entry.init) fail(entry, 'Give each variable a starting value.');
            const value = expression(entry.init, scope);
            scope.set(name, node.kind);
            emit(indent, `remember ${name} as ${value}`);
          }
          break;
        case 'FunctionDeclaration': {
          if (indent || node.async || node.generator) fail(node, 'Use a regular function at the top level.');
          const name = identifier(node.id);
          if (functions.has(name) || builtins.has(name)) fail(node, 'This function name is reserved or already used.');
          const params = node.params.map(identifier);
          const locals = new Map(params.map(param => [param, 'let']));
          functions.set(name, params.length);
          emit(indent, 'define ' + name + (params.length ? ' with ' + params.join(' also ') : ''));
          for (const child of node.body.body) statement(child, locals, indent + 1, true);
          emit(indent, 'end');
          break;
        }
        case 'ReturnStatement':
          if (!inFunction || !node.argument) fail(node, 'Return a value from the function.');
          emit(indent, 'return ' + expression(node.argument, scope));
          break;
        case 'IfStatement':
          emit(indent, 'if ' + expression(node.test, scope) + ' then');
          block(node.consequent, scope, indent + 1, inFunction);
          if (node.alternate) {
            emit(indent, 'otherwise');
            block(node.alternate, scope, indent + 1, inFunction);
          }
          emit(indent, 'end');
          break;
        case 'WhileStatement':
          emit(indent, 'while ' + expression(node.test, scope) + ' then');
          block(node.body, scope, indent + 1, inFunction);
          emit(indent, 'end');
          break;
        case 'ExpressionStatement': {
          const expr = node.expression;
          if (expr.type === 'CallExpression' && expr.callee.type === 'MemberExpression' &&
              !expr.optional && !expr.callee.optional && !expr.callee.computed &&
              expr.callee.object.name === 'console' && expr.callee.property.name === 'log' && expr.arguments.length === 1) {
            emit(indent, 'say ' + expression(expr.arguments[0], scope));
            break;
          }
          if (expr.type === 'AssignmentExpression' && expr.operator === '=') {
            const name = identifier(expr.left);
            if (scope.get(name) !== 'let') fail(expr.left, 'Assign only to a let variable or parameter in this scope.');
            emit(indent, `set ${name} to ${expression(expr.right, scope)}`);
            break;
          }
          fail(node, 'Use console.log with one value or a simple assignment here.');
          break;
        }
        default:
          fail(node, `Statement ${node.type} is outside the supported import subset.`);
      }
    }

    for (const node of tree.body) statement(node, globals, 0);
    return output.length ? output.join('\n') + '\n' : '';
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = { importJavaScript, ImportError };
  else globalThis.WordcraftImport = { importJavaScript, ImportError };
})();
