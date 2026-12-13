import fs from 'node:fs/promises';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { migrateHistory } from './history.mjs';

export const CHECKPOINT_SCHEMA = 1;
const plain = value => value !== null && typeof value === 'object' && !Array.isArray(value);

export class UnsupportedCheckpointError extends Error {}

export function decodeCheckpoint(text) {
  const parsed = JSON.parse(text);
  if (!plain(parsed)) throw Error('Checkpoint must contain a session object');
  if (Object.hasOwn(parsed, 'schemaVersion') && parsed.schemaVersion !== CHECKPOINT_SCHEMA) {
    throw new UnsupportedCheckpointError(`Unsupported checkpoint schema ${parsed.schemaVersion}; source left untouched`);
  }
  const legacy = !Object.hasOwn(parsed, 'schemaVersion');
  const groups = legacy ? [parsed] : [parsed.sessions, parsed.practiceSessions || {}];
  if (groups.some(group => !plain(group))) throw Error('Invalid checkpoint session groups');
  const sessions = Object.create(null);
  for (const group of groups) for (const [id, session] of Object.entries(group)) {
    if (!/^[a-zA-Z0-9_-]{1,80}$/.test(id) || ['__proto__','prototype','constructor'].includes(id) || Object.hasOwn(sessions, id)) throw Error('Invalid or duplicate saved session ID');
    if (!plain(session)) throw Error(`Invalid saved session ${id}`);
    if (![3,4,5,6].includes(session.version)) throw new UnsupportedCheckpointError(`Unsupported session version ${session.version}; source left untouched`);
    if (session.version === 3 && session.transcript === undefined) {
      session.transcript = [];
      session.historyLimitations = {...session.historyLimitations,legacyTranscriptUnavailable:true};
    }
    if (session.id !== id || !plain(session.tokens) || typeof session.tokens.michael !== 'string' ||
        !Number.isSafeInteger(session.index) || session.index < 0 || !Array.isArray(session.transcript) || !Array.isArray(session.journal)) throw Error(`Invalid saved session ${id}`);
    session.saveMigration ??= {sourceVersion:session.version};
    migrateHistory(session);
    session.version = 6;
    sessions[id] = session;
  }
  return { sessions, legacy };
}

export function encodeCheckpoint(sessions, now = Date.now()) {
  const campaign = Object.create(null), practice = Object.create(null);
  for (const [id, session] of Object.entries(sessions)) (session.isPractice ? practice : campaign)[id] = session;
  return JSON.stringify({ schemaVersion: CHECKPOINT_SCHEMA, savedAt: new Date(now).toISOString(), sessions: campaign, practiceSessions: practice });
}

export class CheckpointStore {
  constructor(file, { io = fs, report = message => console.error(message) } = {}) {
    this.file = file;
    this.io = io;
    this.report = report;
    this.revision = 0;
    this.savedRevision = 0;
    this.writing = null;
    this.lastGood = null;
  }

  async load() {
    let primaryError;
    try {
      const text = await this.io.readFile(this.file, 'utf8');
      const decoded = decodeCheckpoint(text);
      this.lastGood = text;
      if (decoded.legacy) {
        // Immutable migration copy, created once. Migration never rewrites the source on load.
        try { await this.io.writeFile(this.file + '.legacy-original', text, { flag: 'wx' }); }
        catch (error) { if (error.code !== 'EEXIST') throw error; }
        this.markDirty();
      }
      return { ...decoded, recoveredFromBackup: false };
    } catch (error) {
      if (error instanceof UnsupportedCheckpointError) throw error;
      primaryError = error;
    }
    try {
      const text = await this.io.readFile(this.file + '.bak', 'utf8');
      const decoded = decodeCheckpoint(text);
      if (primaryError.code !== 'ENOENT') await this.preserveCorruptPrimary();
      this.lastGood = text;
      this.markDirty();
      this.report('Checkpoint recovered from its previous valid backup; original damaged file preserved.');
      return { ...decoded, recoveredFromBackup: true };
    } catch (backupError) {
      if (backupError instanceof UnsupportedCheckpointError) throw backupError;
      if (primaryError.code === 'ENOENT' && backupError.code === 'ENOENT') return { sessions: Object.create(null), legacy: false, recoveredFromBackup: false };
      throw new Error('No valid checkpoint or backup could be loaded. Both source files were left untouched; restore a known checkpoint before restarting.', { cause: primaryError });
    }
  }

  async preserveCorruptPrimary() {
    const name = this.file + `.corrupt-${Date.now()}-${randomBytes(4).toString('hex')}`;
    await this.io.copyFile(this.file, name);
  }

  markDirty() { this.revision++; }

  async writeAtomic(file, text) {
    const temporary = `${file}.${process.pid}.${randomBytes(6).toString('hex')}.tmp`;
    let handle;
    try {
      handle = await this.io.open(temporary, 'wx');
      await handle.writeFile(text, 'utf8');
      await handle.sync();
      await handle.close(); handle = null;
      await this.io.rename(temporary, file);
    } finally {
      if (handle) await handle.close().catch(() => {});
      await this.io.unlink(temporary).catch(error => { if (error.code !== 'ENOENT') this.report('Could not remove an unfinished checkpoint temporary file.'); });
    }
  }

  flush(snapshot) {
    if (this.writing) return this.writing.then(() => {
      if (this.savedRevision < this.revision) return this.flush(snapshot);
    });
    this.writing = (async () => {
      await this.io.mkdir(path.dirname(this.file), { recursive: true });
      while (this.savedRevision < this.revision) {
        const revision = this.revision;
        const payload = encodeCheckpoint(snapshot());
        if (this.lastGood !== null) await this.writeAtomic(this.file + '.bak', this.lastGood);
        await this.writeAtomic(this.file, payload);
        this.lastGood = payload;
        this.savedRevision = revision;
      }
    })().finally(() => { this.writing = null; });
    return this.writing;
  }
}
