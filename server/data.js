import { mkdirSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'

const folder = process.env.DATA_DIR || 'data'
mkdirSync(folder, { recursive: true })

export const db = new DatabaseSync(`${folder}/site.db`)
db.exec(`
  pragma journal_mode = wal;
  create table if not exists setting (name text primary key, value text not null);
  create table if not exists session (token text primary key, expires integer not null);
`)
