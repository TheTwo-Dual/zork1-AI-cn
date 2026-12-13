import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { app } from 'electron';

export interface SaveSlot {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  room: string;
  score: number;
  turns: number;
  summary: string;
}

export interface SaveMeta {
  room: string;
  score: number;
  turns: number;
}

const INDEX_VERSION = 1;

interface SaveIndex {
  version: number;
  slots: SaveSlot[];
}

function savesDir() {
  return path.join(app.getPath('userData'), 'saves');
}

function indexFile() {
  return path.join(savesDir(), 'index.json');
}

function ensureDir() {
  fs.mkdirSync(savesDir(), { recursive: true });
}

function isSaveSlot(value: unknown): value is SaveSlot {
  const slot = value as Partial<SaveSlot> | null;
  return (
    Boolean(slot) &&
    typeof slot?.id === 'string' &&
    typeof slot.name === 'string' &&
    typeof slot.createdAt === 'string' &&
    typeof slot.updatedAt === 'string'
  );
}

function readIndex(): SaveIndex {
  try {
    const parsed = JSON.parse(fs.readFileSync(indexFile(), 'utf8'));
    // v0 stored a bare array; keep reading it so existing players keep their saves.
    if (Array.isArray(parsed)) {
      return { version: 0, slots: parsed.filter(isSaveSlot) };
    }
    if (parsed && typeof parsed === 'object' && Array.isArray(parsed.slots)) {
      return {
        version: typeof parsed.version === 'number' ? parsed.version : 0,
        slots: parsed.slots.filter(isSaveSlot),
      };
    }
  } catch {
    // Missing or corrupt index is treated as empty.
  }
  return { version: INDEX_VERSION, slots: [] };
}

function readSlots(): SaveSlot[] {
  return readIndex().slots;
}

function writeSlots(slots: SaveSlot[]) {
  ensureDir();
  const temporary = `${indexFile()}.tmp`;
  fs.writeFileSync(
    temporary,
    JSON.stringify({ version: INDEX_VERSION, slots }, null, 2),
    'utf8'
  );
  fs.renameSync(temporary, indexFile());
}

function safeId(id: string) {
  return /^[a-z0-9-]+$/i.test(id) ? id : null;
}

function summaryOf(meta: SaveMeta) {
  return `${meta.room || '未知地点'} · ${meta.score} 分 · ${meta.turns} 步`;
}

export function listSaveSlots(): SaveSlot[] {
  return readSlots().sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));
}

export function saveSlotPath(id: string): string | null {
  const valid = safeId(id);
  if (!valid) return null;
  ensureDir();
  return path.join(savesDir(), `${valid}.glksave`);
}

export function createSaveSlot(name: string, meta: SaveMeta): SaveSlot {
  const now = new Date().toISOString();
  const id = `${Date.now().toString(36)}-${crypto.randomBytes(4).toString('hex')}`;
  const slot: SaveSlot = {
    id,
    name: name.trim().slice(0, 40) || '未命名存档',
    createdAt: now,
    updatedAt: now,
    room: meta.room,
    score: meta.score,
    turns: meta.turns,
    summary: summaryOf(meta),
  };
  const slots = readSlots();
  slots.push(slot);
  writeSlots(slots);
  return slot;
}

export function ensureAutosaveSlot(meta: SaveMeta): SaveSlot {
  const id = 'autosave';
  const slots = readSlots();
  const existing = slots.find((slot) => slot.id === id);
  const now = new Date().toISOString();
  if (existing) {
    existing.updatedAt = now;
    existing.room = meta.room;
    existing.score = meta.score;
    existing.turns = meta.turns;
    existing.summary = summaryOf(meta);
    writeSlots(slots);
    return existing;
  }
  const slot: SaveSlot = {
    id,
    name: '自动存档',
    createdAt: now,
    updatedAt: now,
    room: meta.room,
    score: meta.score,
    turns: meta.turns,
    summary: summaryOf(meta),
  };
  slots.push(slot);
  writeSlots(slots);
  return slot;
}

export function updateSaveSlot(id: string, meta: SaveMeta): SaveSlot | null {
  const slots = readSlots();
  const slot = slots.find((entry) => entry.id === id);
  if (!slot) return null;
  slot.updatedAt = new Date().toISOString();
  slot.room = meta.room;
  slot.score = meta.score;
  slot.turns = meta.turns;
  slot.summary = summaryOf(meta);
  writeSlots(slots);
  return slot;
}

export function deleteSaveSlot(id: string): boolean {
  const valid = safeId(id);
  if (!valid) return false;
  const slots = readSlots();
  const remaining = slots.filter((slot) => slot.id !== valid);
  if (remaining.length === slots.length) return false;
  writeSlots(remaining);
  const file = saveSlotPath(valid);
  if (file) {
    try {
      fs.unlinkSync(file);
    } catch {
      // Missing files are already effectively deleted.
    }
  }
  return true;
}
