import assert from 'node:assert/strict';
import {
  ACTION_BY_NAME,
  ACTION_LEXICON,
  ACTION_SPECS,
  CONTENT_ACTIONS,
  CONTEXT_ACTIONS,
  DESTINATION_ACTIONS,
  INSTRUMENT_ACTIONS,
  INTRANSITIVE_ACTIONS,
  INVENTORY_ACTIONS,
  TARGET_MARKER_ACTIONS,
  VERB_ZH,
  type ActionCommandContext,
} from '../electron/nlu/action-specs';
import { tokenizeChinese } from '../electron/nlu/zh-parser';

const names = new Set<string>();
for (const spec of ACTION_SPECS) {
  assert.ok(!names.has(spec.action), `动作重复：${spec.action}`);
  names.add(spec.action);
  if (spec.synthetic) {
    assert.equal(spec.synonyms.length, 0, `合成动作不应有同义词：${spec.action}`);
  } else {
    assert.ok(spec.synonyms.length > 0, `动作缺少同义词：${spec.action}`);
  }
  if (spec.kind === 'verb') {
    assert.equal(typeof spec.command, 'function', `动词缺少命令模板：${spec.action}`);
  }
}

const seen = new Map<string, string>();
for (const spec of ACTION_SPECS) {
  for (const synonym of spec.synonyms) {
    assert.ok(!seen.has(synonym), `同义词重复：${synonym}（${seen.get(synonym)} / ${spec.action}）`);
    seen.set(synonym, spec.action);
  }
}

assert.equal(ACTION_LEXICON.length, 209);
assert.equal(ACTION_LEXICON.find((entry) => entry.zh === '砸碎')?.action, 'destroy');
assert.equal(ACTION_LEXICON.find((entry) => entry.zh === '拿')?.action, 'take');
assert.equal(ACTION_LEXICON.find((entry) => entry.zh === '周围')?.kind, 'meta');
for (const entry of ACTION_LEXICON) {
  const tokens = tokenizeChinese(entry.zh, []);
  assert.equal(tokens.length, 1, `同义词未被整体识别：${entry.zh}`);
  assert.equal(tokens[0].action, entry.action, `同义词动作不匹配：${entry.zh}`);
  assert.equal(tokens[0].kind, entry.kind, `同义词类型不匹配：${entry.zh}`);
}

assert.deepEqual(
  [...INTRANSITIVE_ACTIONS].sort(),
  ['again', 'climb', 'enter-window', 'jump', 'listen', 'look', 'pray', 'swim', 'wait']
);
assert.ok(CONTEXT_ACTIONS.has('destroy'));
assert.ok(INVENTORY_ACTIONS.has('drop'));
assert.ok(TARGET_MARKER_ACTIONS.has('throw'));
assert.ok(DESTINATION_ACTIONS.has('pour'));
assert.ok(INSTRUMENT_ACTIONS.has('open'));
assert.ok(CONTENT_ACTIONS.has('drink'));
assert.equal(VERB_ZH.destroy, '砸');
assert.equal(VERB_ZH.give, '给');

function command(action: string, context: Partial<ActionCommandContext> = {}): string | null {
  return ACTION_BY_NAME.get(action)?.command?.({
    thing: '',
    destination: '',
    tool: '',
    themeIsLamp: false,
    ...context,
  }) ?? null;
}

assert.equal(command('take', { thing: 'egg' }), 'take egg');
assert.equal(command('take', { thing: 'egg', destination: 'Troll' }), 'give egg to Troll');
assert.equal(command('drop', { thing: 'egg' }), 'drop egg');
assert.equal(command('place', { thing: 'egg', destination: 'nest' }), 'put egg in nest');
assert.equal(command('place', { thing: 'egg' }), 'drop egg');
assert.equal(command('pour', { thing: 'water', destination: 'bottle' }), 'pour water in bottle');
assert.equal(command('throw', { thing: 'egg' }), 'throw egg');
assert.equal(command('throw', { thing: 'egg', destination: 'nest' }), 'put egg in nest');
assert.equal(command('throw-at', { thing: 'egg', destination: 'nest' }), 'throw egg at nest');
assert.equal(command('give', { thing: 'egg', destination: 'Troll' }), 'give egg to Troll');
assert.equal(command('attack', { thing: 'Troll', tool: 'sword' }), 'attack Troll with sword');
assert.equal(command('destroy', { thing: 'egg' }), 'throw egg');
assert.equal(command('destroy', { thing: 'egg', tool: 'sword' }), 'break egg with sword');
assert.equal(command('open', { thing: 'door', tool: 'key' }), 'unlock door with key');
assert.equal(command('open', { thing: 'lamp', themeIsLamp: true }), 'turn on lamp');
assert.equal(command('close', { thing: 'lamp', themeIsLamp: true }), 'turn off lamp');
assert.equal(command('unlock', { thing: 'door', tool: 'key' }), 'unlock door with key');
assert.equal(command('lock', { thing: 'door' }), 'lock door');
assert.equal(command('light', { thing: 'torch' }), 'light torch');
assert.equal(command('extinguish', { thing: 'torch' }), 'extinguish torch');
assert.equal(command('take-off', { thing: 'coat' }), 'take off coat');
assert.equal(command('turn-on'), 'turn on lamp');
assert.equal(command('turn-off'), 'turn off lamp');
assert.equal(command('look'), 'look');
assert.equal(command('listen'), 'listen');
assert.equal(command('listen', { thing: 'bird' }), 'listen to bird');
assert.equal(command('wait'), 'wait');
assert.equal(command('jump'), 'jump');
assert.equal(command('swim'), 'swim');
assert.equal(command('pray'), 'pray');
assert.equal(command('again'), 'again');
assert.equal(command('enter', { thing: 'window' }), 'enter window');
assert.equal(command('enter-window'), 'enter window');
assert.equal(command('push', { thing: 'block' }), 'push block');

console.log('ACTIONS OK');
