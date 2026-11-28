# Wordcraft

Wordcraft is a programming language written with words, spaces, and line breaks.
It uses English commands and spelled-out numbers. Save programs with the
`.wordcraft` extension.

```text
remember stars as three

repeat the stars times
    say words Look at the sky
end

if the stars is greater than two then
    say words What a bright night
end
```

## Run in Visual Studio Code

1. Open Visual Studio Code desktop version 1.85 or newer.
2. Open the Command Palette using **View → Command Palette**. Choose
   **Extensions: Install from VSIX…** and select `wordcraft-1.2.0.vsix`.
3. Open `examples/hello.wordcraft` or make your own `.wordcraft` file. Type
   `say words Hello world` on the first line.
4. Click the play button at the top right of the editor, or choose
   **Wordcraft: Run Program** from the Command Palette. Read the result in the
   **Wordcraft** Output panel. Errors also appear in the Problems panel.

The same package is designed for desktop VS Code on Windows, macOS, and Linux.
It requires no account, network connection, or separate runtime. You can share
the VSIX and your `.wordcraft` files directly.

## Language reference

| What to do | Example |
| --- | --- |
| Print text, a value, or a calculation | `say words Hello world` or `say two plus three` |
| Create a variable | `remember score as ten` |
| Look up a variable | `say the score` |
| Change a variable | `set score to the score plus one` |
| Repeat a block | `repeat three times`, followed by commands and `end` |
| Make a decision | `if the score is greater than ten then`, followed by commands and `end` |
| Add an optional alternative | `otherwise` on its own line inside an `if` block |
| Add a comment | `note This line is ignored` |

- Put one command on each line. Indentation is optional. Close each `if` and
  `repeat` with its own `end`. Blocks can nest. Variables are shared across
  blocks and must be created before use.
- Commands and variable names ignore capitalization. Use letters A through Z
  in variable names. Text after `words` keeps its capitalization and can
  contain letters from other languages, as in `say words नमस्ते दुनिया`.
  Consecutive spaces and tabs between words become one space. Text extends to
  the end of the expression.
- Spell out whole numbers, for example `twenty one`, `one hundred and two`,
  and `negative five`. Number literals go up to
  `nine hundred ninety nine billion nine hundred ninety nine million nine hundred ninety nine thousand nine hundred ninety nine`.
- Use `plus`, `minus`, `times`, `divided by`, or `remainder after`.
  Multiplication, division, and remainder run before addition and subtraction.
  Operators at the same level run from left to right. Division truncates
  toward zero. Calculations must stay within JavaScript's safe integer range.
- Use `true`, `false`, or comparisons with `is`, `is not`, `is less than`,
  `is greater than`, `is at least`, and `is at most`. Use one comparison per
  expression. Arithmetic runs before comparison.
- Repeat counts must be nonnegative integers. The interpreter stops very large
  runs with a line-numbered error so they cannot keep the editor busy indefinitely.

## Functions and built-ins

```text
define total with price also quantity
    return the price times the quantity
end

remember bill as call total with seven also four
say the bill
say call uppercase with words order ready
```

Define functions at the top level before calling them. Use `with` before
parameters and `also` between them. Omit `with` for a function with no
parameters. Each call gets its own local variables. A function can read
global values, and `set` can change variables created in the current scope.
A function must return a value on the path taken.

A call with arguments consumes the rest of its expression. To use a call's
result in another calculation, store it in a variable first. When passing
inline text with `words`, put it last. Use a variable for earlier text
arguments, as in `call join with the greeting also words everyone`.

| Built-in | Use |
| --- | --- |
| `absolute` | Magnitude of one number |
| `minimum`, `maximum` | Smaller or larger of two numbers |
| `uppercase`, `lowercase` | Change the case of text |
| `length` | Count Unicode code points in text |
| `join` | Join two text values with a space |

## Run from a terminal

With Node.js 18 or newer, run files or start the interactive REPL:

```text
node cli.js examples/functions.wordcraft
node cli.js --repl
npm test
```

In the REPL, variables and functions remain available between inputs. Close
multi-line blocks with `end` and type `exit` to leave the prompt.

If you have the release tarball, install it locally with
`npm install --global ./wordcraft-1.2.0.tgz`, then use
`wordcraft examples/functions.wordcraft` or `wordcraft --repl`.

## Browser playground

Open `playground.html` from this folder. Select an example, edit the program,
and click **Run program**. The browser uses the same interpreter as the CLI
and VS Code.

Read [DESIGN.md](DESIGN.md) for the design and execution model. The source is
available under the MIT license.

## Import JavaScript

Open a JavaScript file in VS Code, then use **Wordcraft: Import JavaScript**.
The command opens the converted program in a new tab. Save it as a
`.wordcraft` file or run it from that tab. In the browser playground, open
**Import JavaScript**, paste code, and select **Convert to Wordcraft**.

```text
node cli.js --import-js examples/countdown.js > countdown.wordcraft
node cli.js countdown.wordcraft
```

The importer uses Acorn to parse JavaScript and translates a beginner subset:
initialized `let` and `const` variables, assignment, regular functions, returns,
`if`, `else`, `while`, numeric arithmetic, strict equality, numeric
comparisons, and `console.log` with a single value. Use Boolean conditions,
whole-number arithmetic within the safe-integer range, and word-only text.
Wordcraft has no coercion, so imported operators must use the appropriate
value types. Use top-level or function-level declarations, write function
definitions before calls, and assign a call's result to a variable before
using it inside another expression. Unsupported syntax is reported with
the original JavaScript line and column. Importing parses the source without
executing the JavaScript.

The parser and its MIT license are in `vendor/`.
