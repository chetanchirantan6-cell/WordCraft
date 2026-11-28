#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const readline = require('node:readline');
const { run, createSession } = require('./interpreter');

function repl() {
  const session = createSession();
  const terminal = process.stdin.isTTY === true;
  const prompt = readline.createInterface({ input: process.stdin, output: process.stdout, terminal });
  let source = '';
  let incomplete;
  if (terminal) console.log('Wordcraft interactive prompt. Type exit to leave.');
  const showPrompt = () => {
    if (terminal) {
      prompt.setPrompt(incomplete ? '... ' : 'wordcraft> ');
      prompt.prompt();
    }
  };
  prompt.on('line', line => {
    if (line.trim().toLowerCase() === 'exit') {
      source = '';
      incomplete = undefined;
      prompt.close();
      return;
    }
    source += line + '\n';
    try {
      session.run(source, text => console.log(text));
      source = '';
      incomplete = undefined;
    } catch (error) {
      incomplete = error.incomplete ? error : undefined;
      if (!incomplete) {
        console.error(error.message);
        source = '';
        if (!terminal) process.exitCode = 1;
      }
    }
    showPrompt();
  });
  prompt.on('close', () => {
    if (incomplete) {
      console.error(incomplete.message);
      process.exitCode = 1;
    }
  });
  showPrompt();
}

const args = process.argv.slice(2);
const usage = 'Usage: wordcraft [file.wordcraft | --repl | --import-js file.js]';
if (!args.length || (args.length === 1 && args[0] === '--repl')) {
  repl();
} else if (args.length === 1 && args[0] === '--help') {
  console.log(usage);
} else if (args[0] === '--import-js' && args.length === 2) {
  try {
    const { importJavaScript } = require('./import-javascript');
    process.stdout.write(importJavaScript(fs.readFileSync(args[1], 'utf8')));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
} else if (args.length !== 1) {
  console.error(usage);
  process.exitCode = 2;
} else {
  try {
    run(fs.readFileSync(args[0], 'utf8'), line => console.log(line));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
