import assert from 'node:assert/strict';
import path from 'node:path';
import { loadGlossary } from '../electron/llm';
import { Translator } from '../electron/translation';
import { DEFAULT_CONFIG } from '../electron/config';

const root = path.join(process.cwd(), '..');
const glossary = loadGlossary(path.join(root, 'docs', 'glossary-starter.csv'));
const translator = new Translator(path.join(root, 'translation', 'tm.json'), glossary);
const lines = [
  { style: 'normal', text: 'West of House' },
  { style: 'normal', text: 'You are standing in an open field west of a white house, with a boarded front door.' },
  { style: 'normal', text: 'There is a small mailbox here.' },
  { style: 'normal', text: '' },
  { style: 'normal', text: 'The small mailbox is closed.' },
  { style: 'normal', text: 'The kitchen window is closed.' },
  { style: 'normal', text: 'Opening the small mailbox reveals a leaflet.' },
  { style: 'normal', text: '(Taken)' },
  { style: 'normal', text: 'You are carrying:' },
  { style: 'normal', text: '  A leaflet' },
  { style: 'normal', text: 'North of House' },
  { style: 'normal', text: 'You are facing the north side of a white house. There is no door here, and all the windows are boarded up. To the north a narrow path winds through the trees.' },
];
async function main() {
  const result = await translator.translateLines(lines, DEFAULT_CONFIG, glossary);
  for (const line of result) console.log(line.translated ? '✓' : '·', JSON.stringify(line.text), line.translated ? '' : `<= ${JSON.stringify(line.original)}`);
  console.log('term West of House =>', translator.translateTerm('West of House'));
  console.log('term small mailbox =>', translator.translateTerm('small mailbox'));
  console.log('term The kitchen window =>', translator.translateTerm('The kitchen window'));
  assert.equal(translator.translateTerm('The kitchen window'), '厨房窗户');
  assert.equal(result.find((line) => line.original === 'The kitchen window is closed.')?.text, '厨房窗户是关着的。');
  assert.ok(result.find((line) => line.original === 'The kitchen window is closed.')?.translated);
}

void main();
