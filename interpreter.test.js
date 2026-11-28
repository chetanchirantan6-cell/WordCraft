'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { run, WordcraftError } = require('./interpreter');

function output(source) {
  const lines = [];
  run(source, line => lines.push(line));
  return lines;
}

for (const [file, expected] of Object.entries({
  hello: ['Hello world'],
  countdown: ['5', '4', '3', '2', '1', 'Lift off'],
  calculator: ['Here are some calculations', '14', '24', '2', '3', '2000001', 'true'],
})) {
  test(`runs the ${file} example`, () => {
    const source = fs.readFileSync(path.join(__dirname, 'examples', file + '.wordcraft'), 'utf8');
    assert.deepEqual(output(source), expected);
  });
}

test('handles UTF-8 text, case, tabs, a BOM, and Windows line endings', () => {
  assert.deepEqual(output('\uFEFFREMEMBER Greeting AS WORDS Héllo 世界 مرحبا\r\n\tSAY THE greeting\r\n'),
    ['Héllo 世界 مرحبا']);
});

test('runs nested blocks and otherwise branches', () => {
  assert.deepEqual(output(`
remember count as two
repeat the count times
    if false then
        say the missing
    otherwise
        repeat zero times
            say the missing
        end
        say true
    end
end`), ['true', 'true']);
});

test('evaluates arithmetic precedence, associativity, division, and equality', () => {
  assert.deepEqual(output(`
say twenty minus four minus three
say negative seven divided by three
say negative seven remainder after three
say one plus three is at least four
say three is at most two
say true is not false
remember message as words Good morning
say the message is words Good morning
say nine hundred ninety nine billion nine hundred ninety nine million nine hundred ninety nine thousand nine hundred ninety nine
`), ['13', '-2', '-1', 'true', 'false', 'true', 'true', '999999999999']);
});

for (const [source, line, message] of [
  ['say words Hello\nsay 42', 2, /Spell out numbers/],
  ['say words Hello!', 1, /Use words/],
  ['say one million zero', 1, /Invalid number/],
  ['say negative', 1, /Expected a number/],
  ['say one is one is one', 1, /one comparison/],
  ['say the unknown', 1, /Remember unknown/],
  ['set item to one', 1, /Remember item/],
  ['remember item as one\nremember item as two', 2, /already exists/],
  ['if one then\nend', 1, /If needs/],
  ['repeat negative one times\nend', 1, /nonnegative/],
  ['repeat one times', 1, /missing its end/],
  ['say one divided by zero', 1, /Cannot divide by zero/],
  ['say one billion times one billion', 1, /whole number range/],
  ['otherwise', 1, /inside an if block/],
  ['end', 1, /no block to end/],
  ['repeat one billion times\nend', 1, /execution limit/],
]) {
  test(`reports a line number for ${source.replaceAll('\n', ' / ')}`, () => {
    assert.throws(() => output(source), error =>
      error instanceof WordcraftError && error.line === line && message.test(error.message));
  });
}

test('runs functions, arguments, returns from loops, and library calls', () => {
  const demo = fs.readFileSync(path.join(__dirname, 'examples/functions.wordcraft'), 'utf8');
  assert.deepEqual(output(demo), ['28', 'ORDER READY', '3']);
  assert.deepEqual(output(`
remember greeting as words Hello
define morning
    repeat two times
        return call join with the greeting also words everyone
    end
end
say call morning
say call maximum with two also seven
say call minimum with two also seven
say call lowercase with words HELLO
say call length with words 世界
`), ['Hello everyone', '7', '2', 'hello', '2']);
});

test('functions can read globals and have independent local variables', () => {
  assert.deepEqual(output(`
remember score as two
define change with score
    set score to the score plus one
    return the score
end
say call change with four
say call change with nine
say the score
`), ['5', '10', '2']);
});

test('reports columns for lexical, syntax, and runtime errors', () => {
  for (const [source, column] of [['  say 7', 7], ['  say the', 10], ['  say one divided by zero', 11]]) {
    assert.throws(() => output(source), { line: 1, column });
  }
});

test('persists session declarations and detects incomplete blocks', () => {
  const { createSession } = require('./interpreter');
  const session = createSession();
  session.run('remember amount as nine');
  assert.throws(() => session.run('repeat two times'), { incomplete: true });
  const result = [];
  session.run('say the amount', line => result.push(line));
  assert.deepEqual(result, ['9']);
});
