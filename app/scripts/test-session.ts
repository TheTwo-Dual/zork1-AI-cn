import fs from 'node:fs';
import path from 'node:path';
import { Dialog } from 'glkote-term/src/electrofs.js';
import { GameSession, type GameSnapshot } from '../electron/game-session';
import { loadGlossary, loadVocabulary, ruleBasedMap } from '../electron/llm';
import { Translator } from '../electron/translation';
import { DEFAULT_CONFIG } from '../electron/config';

class TestDialog extends Dialog {
  get_user_path() {
    return '/tmp/zork-test';
  }

  get_temp_path() {
    return '/tmp';
  }

  open(_tosave: boolean, _usage: string, _gameid: string, callback: (ref: any) => void) {
    callback(null);
  }
}

const root = path.join(process.cwd(), '..');
const story = fs.readFileSync(path.join(root, 'dist', 'zork1-v0.1.0.z3'));
const glossary = loadGlossary(path.join(root, 'docs', 'glossary-starter.csv'));
const vocabulary = loadVocabulary(path.join(root, 'docs', 'vocabulary.csv'));
const translator = new Translator(path.join(root, 'translation', 'tm.json'), glossary);

const utterances = ['看看邮箱', '打开邮箱', '读传单', '物品栏', '往北走', '看', '得分'];
let index = 0;

const session = new GameSession(story, new TestDialog());
session.on('error', (message: string) => console.error('ERROR', message));
session.on('snapshot', async (snapshot: GameSnapshot) => {
  const text = snapshot.lines
    .filter((line) => line.style !== 'input')
    .map((line) => line.text)
    .join('\n')
    .trim();
  if (text) console.log('\n--- GAME ---\n' + text);
  console.log(`[status] room=${snapshot.room} score=${snapshot.score} turns=${snapshot.turns} raw=${JSON.stringify(snapshot.status)}`);

  if (snapshot.exited) {
    console.log('EXITED');
    process.exit(0);
  }
  if (snapshot.input && index < utterances.length) {
    const utterance = utterances[index++];
    const mapped = ruleBasedMap(utterance, glossary, vocabulary);
    console.log(`\n[player] ${utterance} -> ${mapped.command} (${mapped.source}, ${mapped.confidence})`);
    if (!mapped.command) {
      console.log('[clarify]', mapped.clarify);
      return;
    }
    const sent = session.sendCommand(mapped.command);
    if (!sent.ok) console.log('[send error]', sent.error);
  } else if (snapshot.input && index >= utterances.length) {
    const translated = await translator.translateLines(snapshot.lines, DEFAULT_CONFIG, glossary);
    console.log(
      `[translation] ${translated.filter((line) => line.translated).length}/${translated.length} lines translated`
    );
    setTimeout(() => process.exit(0), 100);
  }
});

session.start();
setTimeout(() => {
  console.error('TIMEOUT');
  process.exit(1);
}, 12000);
