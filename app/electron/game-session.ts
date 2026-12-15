import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { ZVM } from 'ifvms';
import { Glk, RemGlkOte } from 'glkote-term';

export interface GameLine {
  style: string;
  text: string;
}

export interface InputRequest {
  id: number;
  gen: number;
  maxlen: number;
}

export interface SpecialInput {
  type: string;
  filetype: string;
  filemode: string;
  gameid: string;
}

export interface GameSnapshot {
  reset: boolean;
  lines: GameLine[];
  status: string;
  room: string;
  roomOriginal?: string;
  roomObject?: number;
  score: number;
  turns: number;
  input: InputRequest | null;
  special: SpecialInput | null;
  exited: boolean;
}

function contentText(content: any): string {
  if (!Array.isArray(content)) return '';
  if (typeof content[0] === 'string' && typeof content[1] === 'string') return content[1];
  return content
    .map((run: any) => (Array.isArray(run) ? String(run[1] ?? '') : ''))
    .join('');
}

export class GameSession extends EventEmitter {
  private readonly stdin: PassThrough;
  private readonly stdout: PassThrough;
  private readonly glkote: any;
  private readonly vm: any;
  private raw = '';
  private lines: GameLine[] = [];
  private lastLineCount = 0;
  private status = '';
  private room = '';
  private score = 0;
  private turns = 0;
  private gen = 0;
  private bufferWindowId: number | null = null;
  private gridWindowId: number | null = null;
  private pendingInput: InputRequest | null = null;
  private pendingSpecial: SpecialInput | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private exited = false;
  private started = false;
  private restartPending = false;

  constructor(story: Buffer, dialog: any) {
    super();
    this.stdin = new PassThrough();
    this.stdout = new PassThrough();
    (this.stdin as any).isTTY = false;
    (this.stdout as any).isTTY = false;

    this.glkote = new RemGlkOte({
      stdin: this.stdin,
      stdout: this.stdout,
      showlog: false,
    });
    this.stdout.on('data', (chunk: Buffer) => this.onData(chunk.toString('utf8')));

    this.vm = new ZVM();
    this.vm.prepare(story, { vm: this.vm, Glk, GlkOte: this.glkote });
    Glk.init({ vm: this.vm, Glk, GlkOte: this.glkote, Dialog: dialog });
  }

  start() {
    if (this.started) return;
    this.started = true;
    this.stdin.write(
      JSON.stringify({
        type: 'init',
        gen: 0,
        metrics: { width: 80, height: 25 },
        support: ['timer', 'unicode'],
      }) + '\n'
    );
  }

  sendCommand(command: string) {
    if (this.exited) return { ok: false, error: '游戏已经结束' };
    if (!this.pendingInput) return { ok: false, error: '游戏还在处理上一条命令' };
    const { id, gen } = this.pendingInput;
    this.pendingInput = null;
    this.stdin.write(JSON.stringify({ type: 'line', gen, window: id, value: command }) + '\n');
    return { ok: true };
  }

  restart() {
    if (this.exited) return { ok: false, error: '游戏已经结束' };
    if (!this.pendingInput) return { ok: false, error: '游戏还在处理上一条命令' };
    this.restartPending = true;
    const sent = this.sendCommand('restart');
    if (!sent.ok) this.restartPending = false;
    return sent;
  }

  sendSpecialResponse(value: { filename: string; usage: string }) {
    if (!this.pendingSpecial) return;
    const special = this.pendingSpecial;
    this.pendingSpecial = null;
    this.stdin.write(
      JSON.stringify({
        type: 'specialresponse',
        gen: this.gen,
        window: this.bufferWindowId,
        response: 'fileref_prompt',
        value: { ...value, usage: value.usage || special.filetype || 'save' },
      }) + '\n'
    );
  }

  cancelSpecial() {
    if (!this.pendingSpecial) return;
    this.pendingSpecial = null;
    this.stdin.write(
      JSON.stringify({
        type: 'specialresponse',
        gen: this.gen,
        window: this.bufferWindowId,
        response: 'fileref_prompt',
        value: null,
      }) + '\n'
    );
  }

  destroy() {
    this.clearTimer();
    this.stdin.end();
    this.stdout.end();
    this.removeAllListeners();
  }

  private onData(chunk: string) {
    this.raw += chunk;
    let index: number;
    while ((index = this.raw.indexOf('\n\n')) >= 0) {
      const rawMessage = this.raw.slice(0, index).trim();
      this.raw = this.raw.slice(index + 2);
      if (!rawMessage) continue;
      try {
        this.onMessage(JSON.parse(rawMessage));
      } catch (error) {
        this.emit('error', `无法解析游戏输出: ${(error as Error).message}`);
      }
    }
  }

  private onMessage(message: any) {
    if (message.type === 'update') {
      this.handleUpdate(message);
      return;
    }
    if (message.type === 'exit') {
      this.exited = true;
      this.emitSnapshot(false);
      return;
    }
    if (message.type === 'error') {
      this.emit('error', message.message || '游戏核心报错');
    }
  }

  private handleUpdate(message: any) {
    const gen = Number(message.gen ?? this.gen);
    this.gen = gen;
    let reset = false;

    if (Array.isArray(message.windows) && message.windows.length) {
      const buffer = message.windows.find((window: any) => window.type === 'buffer');
      const grid = message.windows.find((window: any) => window.type === 'grid');
      this.bufferWindowId = buffer ? buffer.id : null;
      this.gridWindowId = grid ? grid.id : null;
      this.lines = [];
      this.lastLineCount = 0;
      this.status = '';
      reset = true;
    }

    for (const item of message.content || []) {
      if (item.clear) {
        this.lines = [];
        reset = true;
      }
      if (item.id === this.bufferWindowId && Array.isArray(item.text)) {
        for (let index = 0; index < item.text.length; index += 1) {
          const run = item.text[index];
          if (!run || !Array.isArray(run.content)) {
            this.lines.push({ style: 'normal', text: '' });
            continue;
          }
          if (index === 0 && run.append !== true) {
            this.lines = [];
            reset = true;
          }
          const style = typeof run.content[0] === 'string' ? run.content[0] : 'normal';
          const text = contentText(run.content);
          this.lines.push({ style, text });
        }
      }
      if (item.id === this.gridWindowId && Array.isArray(item.lines)) {
        const status = item.lines
          .map((line: any) => contentText(line.content))
          .join(' ');
        if (status) this.status = status;
      }
    }

    if (Array.isArray(message.input)) {
      const lineInput = message.input.find((input: any) => input.type === 'line');
      this.pendingInput = lineInput
        ? {
            id: lineInput.id,
            gen: Number(lineInput.gen ?? gen),
            maxlen: Number(lineInput.maxlen ?? 119),
          }
        : null;
      this.pendingSpecial = null;
    }

    if (message.specialinput) {
      this.pendingSpecial = message.specialinput as SpecialInput;
      this.pendingInput = null;
    }

    if (this.restartPending && this.pendingInput) {
      this.restartPending = false;
      const { id, gen: inputGen } = this.pendingInput;
      this.pendingInput = null;
      this.stdin.write(
        JSON.stringify({ type: 'line', gen: inputGen, window: id, value: 'yes' }) + '\n'
      );
    }

    if (message.timer !== undefined) {
      this.setTimer(Number(message.timer) || 0);
    }

    this.parseStatus();
    this.emitSnapshot(reset);
  }

  private parseStatus() {
    const match = this.status.match(
      /^\s*(.*?)\s+(?:Score|得分):\s*(-?\d+)\s+(?:Turns|Moves|步数):\s*(\d+)\s*$/i
    );
    if (match) {
      this.room = match[1].trim();
      this.score = Number(match[2]);
      this.turns = Number(match[3]);
    } else if (this.status.trim()) {
      this.room = this.status.trim();
    }
  }

  private currentRoomObject(): number | undefined {
    const vm = this.vm as any;
    const globals = Number(vm?.globals);
    if (!Number.isFinite(globals)) return undefined;
    const object = vm?.ram?.getUint16?.(globals);
    return Number.isFinite(object) && object > 0 ? object : undefined;
  }

  private emitSnapshot(reset: boolean) {
    const newLines = reset ? this.lines.slice() : this.lines.slice(this.lastLineCount);
    this.lastLineCount = this.lines.length;
    const snapshot: GameSnapshot = {
      reset,
      lines: newLines,
      status: this.status,
      room: this.room,
      roomObject: this.currentRoomObject(),
      score: this.score,
      turns: this.turns,
      input: this.pendingInput,
      special: this.pendingSpecial,
      exited: this.exited,
    };
    this.emit('snapshot', snapshot);
  }

  private setTimer(ms: number) {
    this.clearTimer();
    if (ms <= 0) return;
    this.timer = setInterval(() => {
      if (!this.exited) {
        this.stdin.write(JSON.stringify({ type: 'timer', gen: this.gen }) + '\n');
      }
    }, ms);
  }

  private clearTimer() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }
}
