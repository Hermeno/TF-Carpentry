import { mkdirSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'

const folder = process.env.DATA_DIR || 'data'
mkdirSync(folder, { recursive: true })

export const db = new DatabaseSync(`${folder}/site.db`)
db.exec(`
  pragma journal_mode = wal;
  create table if not exists setting (name text primary key, value text not null);
  create table if not exists session (token text primary key, expires integer not null);
  create table if not exists request (
    id integer primary key, at text not null, seen integer not null default 0,
    name text not null, email text not null, phone text not null, town text not null, work text not null, details text not null
  );
`)

export const requests = {
  add: ({ name, email, phone, town, work, details }) =>
    db.prepare('insert into request (at, name, email, phone, town, work, details) values (?, ?, ?, ?, ?, ?, ?)').run(new Date().toISOString(), name, email, phone, town, work, details),
  today: () => db.prepare('select count(*) as n from request where at > ?').get(new Date(Date.now() - 86_400_000).toISOString()).n,
  unseen: () => db.prepare('select count(*) as n from request where seen = 0').get().n,
  list: before => db.prepare('select * from request where id < ? order by id desc limit 51').all(before),
  open: id => db.prepare('update request set seen = 1 where id = ? returning *').get(id),
  remove: id => db.prepare('delete from request where id = ?').run(id),
}
