import fs from 'node:fs';
import path from 'node:path';
import { Dialog } from 'glkote-term/src/electrofs.js';
import { GameSession, type GameSnapshot } from '../electron/game-session';

class TestDialog extends Dialog {
  get_user_path() { return '/tmp/zork-test'; }
  get_temp_path() { return '/tmp'; }
  open(_t: boolean, _u: string, _g: string, cb: (ref: any) => void) { cb(null); }
}
const root = path.join(process.cwd(), '..');
const story = fs.readFileSync(path.join(root, 'dist', 'zork1-v0.1.0.z3'));
const session = new GameSession(story, new TestDialog());
let stage = 0;
session.on('snapshot', (snapshot: GameSnapshot) => {
  const text = snapshot.lines.filter(l => l.style !== 'input').map(l => l.text).join('\n').trim();
  console.log(`\n[stage ${stage}] reset=${snapshot.reset} input=${!!snapshot.input} room=${snapshot.room} turns=${snapshot.turns}`);
  if (text) console.log(text.slice(0, 500));
  if (stage === 0 && snapshot.input) {
    stage = 1;
    session.sendCommand('north');
  } else if (stage === 1 && snapshot.input) {
    stage = 2;
    const result = session.restart();
    console.log('restart() =>', result);
  } else if (stage === 2 && snapshot.reset && snapshot.input) {
    console.log('RESTART OK');
    process.exit(0);
  }
});
session.start();
setTimeout(() => { console.error('TIMEOUT'); process.exit(1); }, 10000);
