import Database from 'better-sqlite3'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
export const DATA_DIR = path.resolve(__dirname, '..', 'data')
export const COVER_DIR = path.join(DATA_DIR, 'covers')

fs.mkdirSync(COVER_DIR, { recursive: true })

export const db = new Database(path.join(DATA_DIR, 'library.db'))
db.pragma('journal_mode = WAL')
db.pragma('foreign_keys = ON')

db.exec(`
CREATE TABLE IF NOT EXISTS roots (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  path TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS tracks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  root_id INTEGER NOT NULL,
  path TEXT NOT NULL UNIQUE,
  dir TEXT NOT NULL,
  filename TEXT NOT NULL,
  ext TEXT NOT NULL,
  title TEXT,
  artist TEXT,
  album TEXT,
  duration REAL NOT NULL DEFAULT 0,
  size INTEGER NOT NULL DEFAULT 0,
  mtime INTEGER NOT NULL DEFAULT 0,
  cover TEXT,
  play_count INTEGER NOT NULL DEFAULT 0,
  is_missing INTEGER NOT NULL DEFAULT 0,
  scanned_at INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_tracks_dir ON tracks(dir);
CREATE INDEX IF NOT EXISTS idx_tracks_root ON tracks(root_id);

CREATE TABLE IF NOT EXISTS playlists (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'custom',
  sort_mode TEXT NOT NULL DEFAULT 'manual',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS playlist_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  playlist_id INTEGER NOT NULL,
  track_id INTEGER NOT NULL,
  position INTEGER NOT NULL,
  added_at INTEGER NOT NULL,
  UNIQUE(playlist_id, track_id)
);
CREATE INDEX IF NOT EXISTS idx_items_playlist ON playlist_items(playlist_id, position);

CREATE TABLE IF NOT EXISTS dir_views (
  dir TEXT PRIMARY KEY,
  sort_mode TEXT NOT NULL DEFAULT 'name_asc',
  custom_order TEXT
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT
);
`)

/** 确保「我的喜欢」列表存在 */
export function ensureFavorites() {
  const row = db.prepare("SELECT id FROM playlists WHERE type = 'favorites' LIMIT 1").get()
  if (row) return row.id
  const now = Date.now()
  const info = db
    .prepare("INSERT INTO playlists (name, type, sort_mode, created_at, updated_at) VALUES (?, 'favorites', 'manual', ?, ?)")
    .run('我的喜欢', now, now)
  return info.lastInsertRowid
}

export const FAVORITES_ID = ensureFavorites()
