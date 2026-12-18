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

  const combat = await translator.translateLines(
    [
      { style: 'normal', text: 'What do you want to attack the troll with?' },
      { style: 'normal', text: "You don't have the sword." },
      { style: 'normal', text: '(with the sword)' },
      { style: 'normal', text: 'quick stroke, but the troll is on guard.' },
      { style: 'normal', text: 'The axe hits your sword and knocks it spinning.' },
      { style: 'normal', text: 'It is pitch black. You are likely to be eaten by a grue.' },
    ],
    DEFAULT_CONFIG,
    glossary
  );
  const translated = combat.map((line) => line.text);
  assert.deepEqual(translated, [
    '你想用什么攻击巨魔？',
    '你没有剑。',
    '（用剑）',
    '你迅速一击，但巨魔早有防备。',
    '斧头击中你的剑，把它打飞了。',
    '一片漆黑。你很可能被格鲁吃掉。',
  ]);
}

void main();
