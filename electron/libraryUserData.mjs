import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { PROVENANCE_DIRECTORY_NAME } from './provenancePaths.mjs';
import { applyLibraryUserDataPatch } from './libraryUserDataPatch.mjs';

const recordKeys = {
  annotations: 'imageId',
  shadows: 'imageId',
  manualTags: 'name',
  clusterPreferences: 'clusterId',
  automationRules: 'id',
  autoTagOverrides: 'imageId',
};

const legacyDomains = Object.keys(recordKeys).filter(domain => domain !== 'autoTagOverrides');
const migrationBatchSize = 512;

export function registerLibraryUserData({ ipcMain, userDataPath, isAuthorized, getDetachedViewerImageId = () => undefined, usesAlternateAnnotationStorage = () => false }) {
  const directory = path.join(userDataPath, PROVENANCE_DIRECTORY_NAME);
  const databasePath = path.join(directory, 'library-user-data.sqlite');
  const authorityPath = path.join(directory, 'library-user-data.active');
  const backupDirectory = path.join(directory, 'library-user-data-backups');
  let database;
  let backupTimer;
  let restoring = false;
  const open = () => {
    if (database) return database;
    fs.mkdirSync(directory, { recursive: true });
    if (fs.existsSync(authorityPath) && !fs.existsSync(databasePath)) {
      throw new Error('The SQLite library database is missing.');
    }
    const connection = new DatabaseSync(databasePath);
    try {
      connection.exec(`
        PRAGMA busy_timeout = 5000;
        PRAGMA synchronous = FULL;
        CREATE TABLE IF NOT EXISTS auto_tag_preferences (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          generation INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS collections (
          id TEXT PRIMARY KEY,
          payload TEXT NOT NULL CHECK (json_valid(payload))
        );
        CREATE TABLE IF NOT EXISTS imports (
          domain TEXT PRIMARY KEY,
          completed_at INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS personal_import_progress (
          domain TEXT PRIMARY KEY,
          fingerprint TEXT NOT NULL,
          total INTEGER NOT NULL,
          written INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS personal_records (
          domain TEXT NOT NULL,
          id TEXT NOT NULL,
          payload TEXT NOT NULL CHECK (json_valid(payload)),
          PRIMARY KEY (domain, id)
        );
      `);
      database = connection;
      return connection;
    } catch (error) {
      connection.close();
      throw error;
    }
  };
  const backup = (db, automatic = false) => {
    fs.mkdirSync(backupDirectory, { recursive: true });
    const filename = new Date().toISOString().slice(0, 10) + (automatic ? '-auto-' : '-') + randomUUID() + '.sqlite';
    const temporary = path.join(backupDirectory, filename + '.tmp');
    try {
      db.prepare('VACUUM INTO ?').run(temporary);
      const snapshot = new DatabaseSync(temporary, { readOnly: true });
      try {
        if (snapshot.prepare('PRAGMA integrity_check').get().integrity_check !== 'ok') {
          throw new Error('The library database backup failed validation.');
        }
      } finally {
        snapshot.close();
      }
      fs.renameSync(temporary, path.join(backupDirectory, filename));
    } finally {
      fs.rmSync(temporary, { force: true });
    }
    return filename;
  };
  const rotateAutomaticBackups = () => {
    const automatic = fs.readdirSync(backupDirectory)
      .filter(name => /^\d{4}-\d{2}-\d{2}-auto-[a-f0-9-]{36}\.sqlite$/.test(name))
      .sort().reverse();
    const older = automatic.slice(7);
    const coveredWeeks = new Set();
    for (const filename of older) {
      const epoch = Date.parse(filename.slice(0, 10));
      if (!Number.isFinite(epoch)) continue;
      const week = Math.floor(epoch / (7 * 24 * 60 * 60 * 1000));
      if (!coveredWeeks.has(week) && coveredWeeks.size < 4) {
        coveredWeeks.add(week);
      } else {
        fs.unlinkSync(path.join(backupDirectory, filename));
      }
    }
  };
  const scheduleBackup = (db) => {
    if (backupTimer) return;
    backupTimer = setTimeout(() => {
      backupTimer = undefined;
      try {
        const today = new Date().toISOString().slice(0, 10);
        const snapshots = fs.existsSync(backupDirectory) ? fs.readdirSync(backupDirectory) : [];
        const migrated = db.prepare("SELECT count(*) AS count FROM imports WHERE domain IN ('personal_records', 'collections')").get().count === 2;
        if (migrated && !snapshots.some(filename => filename.startsWith(today + '-auto-') && filename.endsWith('.sqlite'))) {
          backup(db, true);
          rotateAutomaticBackups();
        }
      } catch (error) {
        console.warn('Could not back up the SQLite library database:', error);
      }
    }, 1000);
    backupTimer.unref();
  };
  ipcMain.handle('auto-tag-generation', (event, options) => {
    if (!isAuthorized(event.sender)) throw new Error('Auto-tag preferences are unavailable in this window.');
    const db = open();
    if (options?.clear === true) {
      const generation = Number(db.prepare(`
        INSERT INTO auto_tag_preferences (id, generation) VALUES (1, 1)
        ON CONFLICT (id) DO UPDATE SET generation = generation + 1
        RETURNING generation
      `).get().generation);
      scheduleBackup(db);
      return generation;
    }
    return Number(db.prepare('SELECT generation FROM auto_tag_preferences WHERE id = 1').get()?.generation ?? 0);
  });
  ipcMain.handle('library-personal-records', (event, request) => {
    if (!isAuthorized(event.sender)) {
      const imageId = getDetachedViewerImageId(event.sender);
      const canAccessImage = request?.domain === 'shadows' && (
        (request.action === 'read' && Array.isArray(request.ids) &&
          request.ids.length === 1 && request.ids[0] === imageId) ||
        (request.action === 'patch' && request.id === imageId)
      );
      if (!imageId || (request?.action !== 'status' && !canAccessImage)) {
        throw new Error('Library data is unavailable in this window.');
      }
    }
    const db = open();
    const imported = Boolean(db.prepare("SELECT 1 FROM imports WHERE domain = 'personal_records'").get());
    if (request?.action === 'status') return { ready: imported };
    if (restoring && request?.action !== 'read') throw new Error('Reloading restored library data.');
    const parse = row => row ? JSON.parse(row.payload) : null;
    const query = db.prepare('SELECT payload FROM personal_records WHERE domain = ? AND id = ?');
    const read = (domain, id) => parse(query.get(domain, id));
    const checkDomain = domain => {
      if (!Object.hasOwn(recordKeys, domain)) throw new Error('Unknown library data domain.');
      return recordKeys[domain];
    };
    const upsert = db.prepare(`
      INSERT INTO personal_records (domain, id, payload) VALUES (?, ?, ?)
      ON CONFLICT (domain, id) DO UPDATE SET payload = excluded.payload
    `);
    const put = (domain, record) => {
      const key = checkDomain(domain);
      if (typeof record?.[key] !== 'string' || !record[key]) throw new Error('Invalid library record key.');
      upsert.run(domain, record[key], JSON.stringify(record));
    };
    const erase = (domain, id) => db.prepare('DELETE FROM personal_records WHERE domain = ? AND id = ?').run(domain, id);
    const commit = operation => {
      db.exec('BEGIN IMMEDIATE');
      try {
        const result = operation();
        db.exec('COMMIT');
        return result;
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    };
    const activateImport = () => {
      backup(db);
      fs.writeFileSync(authorityPath, '1', { flush: true });
      db.prepare("INSERT INTO imports (domain, completed_at) VALUES ('personal_records', ?)").run(Date.now());
      return { ready: true };
    };
    const readImportProgress = domain =>
      db.prepare('SELECT fingerprint, total, written FROM personal_import_progress WHERE domain = ?').get(domain);

    if (request?.action === 'prepare-migration-domain') {
      if (imported) return { ready: true };
      const { domain, fingerprint, total } = request;
      if (!legacyDomains.includes(domain) || typeof fingerprint !== 'string' || !fingerprint ||
          !Number.isSafeInteger(total) || total < 0) {
        throw new Error('Invalid library import source.');
      }
      const previous = readImportProgress(domain);
      if (previous?.fingerprint === fingerprint && previous.total === total) {
        return { written: previous.written };
      }
      commit(() => {
        // This domain is still staging. A changed source invalidates its prior batches.
        db.prepare('DELETE FROM personal_records WHERE domain = ?').run(domain);
        db.prepare(`
          INSERT INTO personal_import_progress (domain, fingerprint, total, written) VALUES (?, ?, ?, 0)
          ON CONFLICT (domain) DO UPDATE SET fingerprint = excluded.fingerprint, total = excluded.total, written = 0
        `).run(domain, fingerprint, total);
      });
      return { written: 0 };
    }
    if (request?.action === 'migrate-records') {
      if (imported) return { ready: true };
      const { domain, fingerprint, offset, records } = request;
      const progress = readImportProgress(domain);
      if (!legacyDomains.includes(domain) || !progress || fingerprint !== progress.fingerprint ||
          offset !== progress.written || !Array.isArray(records) || !records.length ||
          records.length > migrationBatchSize || offset + records.length > progress.total) {
        throw new Error('Invalid or stale library import batch.');
      }
      const written = offset + records.length;
      commit(() => {
        for (const record of records) put(domain, record);
        db.prepare('UPDATE personal_import_progress SET written = ? WHERE domain = ?').run(written, domain);
      });
      return { written };
    }
    if (request?.action === 'finish-migration') {
      if (imported) return { ready: true };
      for (const domain of legacyDomains) {
        const progress = readImportProgress(domain);
        const { count } = db.prepare('SELECT count(*) AS count FROM personal_records WHERE domain = ?').get(domain);
        if (!progress || progress.written !== progress.total || count !== progress.total) {
          throw new Error('The staged library import is incomplete.');
        }
      }
      return activateImport();
    }
    if (request?.action === 'migrate') {
      if (imported) return { ready: true };
      commit(() => {
        db.exec('DELETE FROM personal_records');
        db.exec('DELETE FROM personal_import_progress');
        for (const domain of legacyDomains) {
          const records = request.snapshot?.[domain];
          if (!Array.isArray(records)) throw new Error('The library data snapshot is incomplete.');
          for (const record of records) put(domain, record);
          const { count } = db.prepare('SELECT count(*) AS count FROM personal_records WHERE domain = ?').get(domain);
          if (count !== records.length) throw new Error('The library record count does not match the source.');
        }
      });
      return activateImport();
    }
    if (!imported) throw new Error('Library data is still being migrated.');

    if (request?.action === 'transfer' || request?.action === 'transfer-auto-tag-overrides') {
      const onlyOverrides = request.action === 'transfer-auto-tag-overrides';
      const affectedIds = new Set();
      commit(() => {
        const copies = request.transfers.filter(({ sourceImageId, targetImageId }) => sourceImageId !== targetImageId);
        for (const domain of onlyOverrides ? ['autoTagOverrides'] : ['annotations', 'shadows']) {
          const sources = copies.map(copy => read(domain, copy.sourceImageId));
          if (request.move) for (const { sourceImageId } of copies) {
            affectedIds.add(sourceImageId);
            erase(domain, sourceImageId);
          }
          copies.forEach(({ targetImageId }, index) => {
            affectedIds.add(targetImageId);
            if (sources[index]) put(domain, {
              ...sources[index],
              imageId: targetImageId,
              ...(!onlyOverrides && { updatedAt: Date.now() }),
            });
          });
        }
      });
      scheduleBackup(db);
      return onlyOverrides ? {
        records: [...affectedIds].map(imageId => read('autoTagOverrides', imageId) ?? { imageId, tags: [] }),
      } : {};
    }

    const { domain } = request;
    const key = checkDomain(domain);
    if (request.action === 'read') {
      const records = request.ids
        ? request.ids.map(id => read(domain, id)).filter(Boolean)
        : db.prepare('SELECT payload FROM personal_records WHERE domain = ?').all(domain).map(parse);
      return { records };
    }
    const result = commit(() => {
      switch (request.action) {
        case 'put':
          for (const record of request.records) put(domain, record);
          return {};
        case 'delete':
          for (const id of request.ids) erase(domain, id);
          return {};
        case 'rename': {
          const source = read(domain, request.id);
          const target = read(domain, request.targetId);
          put(domain, { ...source, ...target, [key]: request.targetId, updatedAt: Date.now() });
          erase(domain, request.id);
          return {};
        }
        case 'suppress-auto-tags': {
          if (domain !== 'autoTagOverrides' || !Array.isArray(request.tags) ||
              !request.tags.every(tag => typeof tag === 'string' && tag.length > 0)) {
            throw new Error('Invalid auto-tag removal.');
          }
          const current = read(domain, request.id);
          const payload = {
            imageId: request.id,
            tags: [...new Set([...(current?.tags ?? []), ...request.tags])],
          };
          put(domain, payload);
          return { payload };
        }
        case 'patch': {
          if (domain !== 'annotations' && domain !== 'shadows') throw new Error('Invalid patch domain.');
          const payload = applyLibraryUserDataPatch(domain === 'annotations', read(domain, request.id), request.patch);
          if (payload) put(domain, { ...payload, [key]: request.id });
          else erase(domain, request.id);
          return { payload };
        }
        default:
          throw new Error('Unknown library data operation.');
      }
    });
    scheduleBackup(db);
    return result;
  });
  ipcMain.handle('library-collections', (event, request) => {
    if (!isAuthorized(event.sender)) throw new Error('Collections are unavailable in this window.');
    const db = open();
    const migrated = () => Boolean(db.prepare("SELECT 1 FROM imports WHERE domain = 'collections'").get());
    if (request?.action === 'status') return { ready: migrated() };
    if (restoring && request?.action !== 'list') throw new Error('Reloading restored library data.');

    const transaction = operation => {
      db.exec('BEGIN IMMEDIATE');
      try {
        operation();
        db.exec('COMMIT');
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    };
    const save = collections => {
      if (!Array.isArray(collections)) throw new Error('A collection list is required.');
      const update = db.prepare(`
        INSERT INTO collections (id, payload) VALUES (?, ?)
        ON CONFLICT (id) DO UPDATE SET payload = excluded.payload
      `);
      for (const collection of collections) {
        if (typeof collection?.id !== 'string' || !collection.id ||
            typeof collection.name !== 'string' || (collection.imageIds != null && !Array.isArray(collection.imageIds))) {
          throw new Error('Invalid collection or collection membership.');
        }
        update.run(collection.id, JSON.stringify(collection));
      }
    };

    if (request?.action === 'migrate') {
      if (!migrated()) {
        transaction(() => {
          if (!Array.isArray(request.collections)) throw new Error('Collection migration requires a complete source snapshot.');
          db.exec('DELETE FROM collections');
          save(request.collections);
          const count = db.prepare('SELECT count(*) AS count FROM collections').get().count;
          if (count !== request.collections.length) throw new Error('The migrated collection count does not match the source.');
        });
        backup(db);
        // A missing database must fail closed after cutover. If this write
        // succeeds and activation fails, the next migration safely retries.
        fs.writeFileSync(authorityPath, '1', { flush: true });
        db.prepare("INSERT INTO imports (domain, completed_at) VALUES ('collections', ?)").run(Date.now());
        try {
          backup(db);
        } catch (error) {
          console.warn('Could not back up the activated library database:', error);
        }
      }
      return { ready: true };
    }
    if (!migrated()) throw new Error('Collections are still being migrated.');

    switch (request?.action) {
      case 'list':
        return { collections: db.prepare('SELECT payload FROM collections').all().map(row => JSON.parse(row.payload)) };
      case 'put':
        transaction(() => save(request.collections));
        scheduleBackup(db);
        return { ready: true };
      case 'delete':
        if (typeof request.id !== 'string' || !request.id) throw new Error('A collection ID is required.');
        db.prepare('DELETE FROM collections WHERE id = ?').run(request.id);
        scheduleBackup(db);
        return { ready: true };
      default:
        throw new Error('Unknown collection operation.');
    }
  });
  ipcMain.handle('library-user-data-backup', (event, request) => {
    if (!isAuthorized(event.sender)) throw new Error('Library backups are unavailable in this window.');
    if (usesAlternateAnnotationStorage()) {
      throw new Error('This profile uses the experimental provenance annotation database. Library snapshots do not cover that database.');
    }
    const countImports = database =>
      database.prepare("SELECT count(*) AS count FROM imports WHERE domain IN ('personal_records', 'collections')").get().count;
    if (request?.action === 'create') {
      const db = open();
      if (countImports(db) !== 2) throw new Error('Wait for the library data migration to finish.');
      return { id: backup(db) };
    }
    const validName = name => typeof name === 'string' && /^\d{4}-\d{2}-\d{2}-(?:auto-)?[a-f0-9-]{36}\.sqlite$/.test(name);
    if (request?.action === 'list') {
      const candidates = fs.existsSync(backupDirectory) ? fs.readdirSync(backupDirectory) : [];
      const snapshots = [];
      for (const id of candidates.filter(validName)) {
        const filename = path.join(backupDirectory, id);
        let snapshot;
        try {
          if (!fs.lstatSync(filename).isFile()) continue;
          snapshot = new DatabaseSync(filename, { readOnly: true });
          if (countImports(snapshot) === 2) snapshots.push({ id, createdAt: fs.statSync(filename).mtimeMs });
        } catch {
          // Ignore an incomplete or unreadable snapshot during selection.
        } finally {
          snapshot?.close();
        }
      }
      return { snapshots: snapshots.sort((a, b) => b.createdAt - a.createdAt) };
    }
    if (request?.action !== 'restore' || !validName(request.id)) throw new Error('Invalid library backup.');
    const filename = path.join(backupDirectory, request.id);
    if (!fs.lstatSync(filename).isFile()) throw new Error('Invalid library backup file.');
    const snapshot = new DatabaseSync(filename, { readOnly: true });
    try {
      if (countImports(snapshot) !== 2 || snapshot.prepare('PRAGMA integrity_check').get().integrity_check !== 'ok') {
        throw new Error('This library backup could not be validated.');
      }
      const collections = snapshot.prepare('SELECT id, payload FROM collections').all();
      const records = snapshot.prepare('SELECT domain, id, payload FROM personal_records').all();
      let db;
      if (fs.existsSync(databasePath)) {
        try {
          const active = open();
          if (active.prepare('PRAGMA integrity_check').get().integrity_check === 'ok') {
            if (countImports(active) !== 2) throw new Error('Wait for the library data migration to finish.');
            db = active;
          }
        } catch (error) {
          // Only corruption permits replacement. A locked or inaccessible
          // database could still be healthy and in use.
          const sqliteCode = error?.errcode & 0xff;
          if (sqliteCode !== 11 && sqliteCode !== 26) throw error;
        }
      }
      let safetyCopy;
      if (db) {
        safetyCopy = backup(db);
        db.exec('BEGIN IMMEDIATE');
        try {
          db.exec('DELETE FROM collections; DELETE FROM personal_records');
          const collectionInsert = db.prepare('INSERT INTO collections (id, payload) VALUES (?, ?)');
          for (const row of collections) collectionInsert.run(row.id, row.payload);
          const recordInsert = db.prepare('INSERT INTO personal_records (domain, id, payload) VALUES (?, ?, ?)');
          for (const row of records) recordInsert.run(row.domain, row.id, row.payload);
          db.exec('COMMIT');
        } catch (error) {
          db.exec('ROLLBACK');
          throw error;
        }
      } else {
        clearTimeout(backupTimer);
        backupTimer = undefined;
        database?.close();
        database = undefined;
        const staged = path.join(directory, randomUUID() + '.restore.sqlite');
        const quarantine = path.join(directory, randomUUID() + '.unreadable.sqlite');
        const moved = [];
        try {
          snapshot.prepare('VACUUM INTO ?').run(staged);
          fs.writeFileSync(authorityPath, '1', { flush: true });
          for (const suffix of ['', '-journal', '-wal', '-shm']) {
            const original = databasePath + suffix;
            if (!fs.existsSync(original)) continue;
            const preserved = quarantine + suffix;
            fs.renameSync(original, preserved);
            moved.push({ original, preserved });
          }
          fs.renameSync(staged, databasePath);
        } catch (error) {
          for (const { original, preserved } of moved.reverse()) fs.renameSync(preserved, original);
          throw error;
        } finally {
          fs.rmSync(staged, { force: true });
        }
      }
      if (typeof event.sender.once === 'function') {
        restoring = true;
        const allowWrites = () => { restoring = false; };
        event.sender.once('dom-ready', allowWrites);
        event.sender.once('destroyed', allowWrites);
      }
      return { id: safetyCopy };
    } finally {
      snapshot.close();
    }
  });
  return () => {
    clearTimeout(backupTimer);
    database?.close();
  };
}
