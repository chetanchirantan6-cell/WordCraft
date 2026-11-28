'use strict';

const programs = {
  countdown: `remember count as five

repeat the count times
    say the count
    set count to the count minus one
end

say words Lift off`,
  functions: `define total with price also quantity
    return the price times the quantity
end

remember bill as call total with seven also four
say the bill
say call uppercase with words order ready`,
  greeting: `say words Hello world
say words नमस्ते दुनिया
say words مرحبا بالعالم`,
};
const source = document.querySelector('#source');
const output = document.querySelector('#output');
const examples = document.querySelector('#examples');
const runButton = document.querySelector('#run');

function runProgram() {
  const lines = [];
  let failed = false;
  try {
    globalThis.Wordcraft.run(source.value, line => lines.push(line));
  } catch (error) {
    lines.push(error.message);
    failed = true;
  }
  output.dataset.error = String(failed);
  output.textContent = lines.length ? lines.join('\n') : 'Program finished without output.';
}

function loadExample() {
  source.value = programs[examples.value];
  output.dataset.error = 'false';
  output.textContent = 'Run the program to see its output here.';
}

examples.addEventListener('change', loadExample);
runButton.addEventListener('click', runProgram);
document.addEventListener('keydown', event => {
  if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
    event.preventDefault();
    runProgram();
  }
});
loadExample();

const javascript = document.querySelector('#javascript');
const importStatus = document.querySelector('#import-status');

document.querySelector('#convert').addEventListener('click', () => {
  try {
    source.value = globalThis.WordcraftImport.importJavaScript(javascript.value);
    output.textContent = 'Run the program to see its output here.';
    output.dataset.error = 'false';
    importStatus.dataset.error = 'false';
    importStatus.textContent = 'Converted. Your Wordcraft program is ready to run.';
  } catch (error) {
    importStatus.dataset.error = 'true';
    importStatus.textContent = error.message;
  }
});
