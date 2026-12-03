'use strict';

const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');

const CURRENT_SCHEMA_VERSION = 1;

function quoteSql(value) {
  return "'" + String(value).replace(/'/g, "''") + "'";
}

function hasUserTables(db) {
  return !!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' LIMIT 1").get();
}

function verifyBackup(filePath) {
  const check = new Database(filePath, { readonly: true, fileMustExist: true });
  try {
    const result = check.pragma('integrity_check', { simple: true });
    if (result !== 'ok') throw new Error('SQLite integrity_check failed: ' + result);
  } finally {
    check.close();
  }
}

function createDatabaseBackup(db, databasePath, backupDirectory, reason) {
  fs.mkdirSync(backupDirectory, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  let destination = path.join(backupDirectory, 'database-' + reason + '-' + stamp + '.db');
  let suffix = 1;
  while (fs.existsSync(destination)) {
    destination = path.join(backupDirectory, 'database-' + reason + '-' + stamp + '-' + suffix++ + '.db');
  }

  // Checkpoint WAL content before taking a standalone SQLite snapshot.
  try { db.pragma('wal_checkpoint(FULL)'); } catch (_) {}
  db.exec('VACUUM INTO ' + quoteSql(destination));
  try {
    verifyBackup(destination);
  } catch (error) {
    try { fs.rmSync(destination, { force: true }); } catch (_) {}
    throw error;
  }
  return {
    filename: path.basename(destination),
    path: destination,
    sizeBytes: fs.statSync(destination).size,
    createdAt: new Date().toISOString()
  };
}

function prepareDatabase(db, databasePath, backupDirectory) {
  const existedBeforeOpen = fs.existsSync(databasePath);
  const version = Number(db.pragma('user_version', { simple: true }) || 0);

  if (version > CURRENT_SCHEMA_VERSION) {
    throw new Error(
      'This database was created by a newer BLACKED Local database schema (v' +
      version + '). This release supports up to v' + CURRENT_SCHEMA_VERSION +
      '. Startup was stopped to protect your library. Use a newer application build.'
    );
  }

  let backup = null;
  if (existedBeforeOpen && version < CURRENT_SCHEMA_VERSION && hasUserTables(db)) {
    backup = createDatabaseBackup(db, databasePath, backupDirectory, 'before-v' + CURRENT_SCHEMA_VERSION);
  }

  return { previousVersion: version, currentVersion: CURRENT_SCHEMA_VERSION, backup };
}

function finalizeDatabase(db) {
  const current = Number(db.pragma('user_version', { simple: true }) || 0);
  if (current > CURRENT_SCHEMA_VERSION) {
    throw new Error('Refusing to lower a newer SQLite schema version.');
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      description TEXT NOT NULL,
      applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `);

  const apply = db.transaction(() => {
    db.prepare(
      'INSERT OR IGNORE INTO schema_migrations(version, description) VALUES(?, ?)'
    ).run(CURRENT_SCHEMA_VERSION, 'BLACKED Local v0.8 database compatibility baseline');
    db.pragma('user_version = ' + CURRENT_SCHEMA_VERSION);
  });
  apply();
}

function getDatabaseInfo(db, databasePath, backupDirectory) {
  const version = Number(db.pragma('user_version', { simple: true }) || 0);
  const migrations = db.prepare(
    'SELECT version, description, applied_at FROM schema_migrations ORDER BY version'
  ).all();
  const backups = fs.existsSync(backupDirectory)
    ? fs.readdirSync(backupDirectory, { withFileTypes: true })
        .filter(entry => entry.isFile() && /^database-.*\\.db$/i.test(entry.name))
        .map(entry => {
          const fullPath = path.join(backupDirectory, entry.name);
          const stat = fs.statSync(fullPath);
          return { filename: entry.name, sizeBytes: stat.size, modifiedAt: stat.mtime.toISOString() };
        })
        .sort((a, b) => b.modifiedAt.localeCompare(a.modifiedAt))
    : [];

  return {
    databaseFile: path.basename(databasePath),
    databasePath,
    exists: fs.existsSync(databasePath),
    sizeBytes: fs.existsSync(databasePath) ? fs.statSync(databasePath).size : 0,
    sqliteSchemaVersion: version,
    supportedSchemaVersion: CURRENT_SCHEMA_VERSION,
    migrations,
    backups
  };
}

module.exports = {
  CURRENT_SCHEMA_VERSION,
  prepareDatabase,
  finalizeDatabase,
  createDatabaseBackup,
  getDatabaseInfo
};
