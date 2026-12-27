import { mkdirSync, readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'

// On Render without a disk (DATA_DIR) everything is erased each time the server rests: good for a trial, not for real customers
export const trial = Boolean(process.env.RENDER && !process.env.DATA_DIR)
const folder = process.env.DATA_DIR || 'data'
mkdirSync(folder, { recursive: true })

export const db = new DatabaseSync(`${folder}/site.db`)
db.exec(`
  pragma journal_mode = wal;
  create table if not exists setting (name text primary key, value text not null);
  create table if not exists session (token text primary key, expires integer not null);
  create table if not exists request (
    id integer primary key autoincrement, at text not null, seen integer not null default 0,
    name text not null, email text not null, phone text not null, town text not null, work text not null, details text not null
  );
  create table if not exists photo (
    id integer primary key autoincrement, place text not null, caption text not null, sort integer not null, version integer not null,
    full blob not null, tile blob not null, thumb blob not null
  );
  create table if not exists spot (name text primary key, alt text not null, version integer not null, image blob not null);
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

export const photos = {
  list: () => db.prepare('select id, place, caption, version from photo order by sort, id').all().map(({ version, ...photo }) =>
    ({ ...photo, full: `/photos/${photo.id}-full?v=${version}`, tile: `/photos/${photo.id}-tile?v=${version}`, thumb: `/photos/${photo.id}-thumb?v=${version}` })),
  file: (id, size) => db.prepare(`select ${{ full: 'full', tile: 'tile', thumb: 'thumb' }[size]} as body from photo where id = ?`).get(id)?.body,
  // the first version is the time, so an address is never used twice: browsers keep each one for a year
  add: (place, caption, [full, tile, thumb]) =>
    db.prepare('insert into photo (place, caption, sort, version, full, tile, thumb) values (?, ?, (select coalesce(max(sort), 0) + 1 from photo), ?, ?, ?, ?)').run(place, caption, Date.now(), full, tile, thumb),
  // a photo that moves to another section goes to the end of it
  change: (id, place, caption) =>
    db.prepare('update photo set caption = ?, sort = case when place = ? then sort else (select max(sort) + 1 from photo) end, place = ? where id = ?').run(caption, place, place, id),
  replace: (id, [full, tile, thumb]) => db.prepare('update photo set full = ?, tile = ?, thumb = ?, version = version + 1 where id = ?').run(full, tile, thumb, id),
  cover: id => db.prepare('update photo set sort = (select min(sort) - 1 from photo) where id = ?').run(id),
  remove: id => db.prepare('delete from photo where id = ?').run(id),
}

// Photos with a fixed place on the pages. Only the ones the owner replaced are here, the others come from images/
export const spots = {
  list: () => db.prepare('select name, alt, version from spot').all(),
  file: name => db.prepare('select image from spot where name = ?').get(name)?.image,
  put: (name, alt, image) => db.prepare('insert into spot values (?, ?, ?, ?) on conflict (name) do update set alt = excluded.alt, version = excluded.version, image = excluded.image').run(name, alt, Date.now(), image),
  describe: (name, alt) => db.prepare('update spot set alt = ? where name = ?').run(alt, name),
  remove: name => db.prepare('delete from spot where name = ?').run(name),
}

// The photos a new site starts with, the same ones as in gallery.html
const FIRST = [
  ['framing', 'framing-1', 'House frame with stud walls and sheathing'],
  ['framing', 'framing-2', 'Ceiling joists and stud walls'],
  ['framing', 'framing-3', 'Sheathed house with the roof going on'],
  ['decks', 'deck-1', 'Backyard deck with railing and stairs'],
  ['decks', 'deck-2', 'Covered back porch'],
  ['decks', 'deck-3', 'Front porch with columns and railing'],
  ['interiors', 'interior-1', 'Kitchen cabinets and island'],
  ['interiors', 'interior-2', 'Staircase with turned balusters'],
  ['interiors', 'interior-3', 'Wainscoting and crown molding'],
  ['exteriors', 'exterior-1', 'Front entry with wood double doors'],
  ['exteriors', 'exterior-2', 'Lap, shingle, and board-and-batten siding'],
  ['exteriors', 'exterior-3', 'Exterior trim and front steps'],
]
if (!db.prepare('pragma user_version').get().user_version) {
  const image = name => readFileSync(new URL(`../images/${name}.webp`, import.meta.url))
  db.exec('begin')
  for (const [place, name, caption] of FIRST) photos.add(place, caption, [image(name), image(name), image(`thumb-${name}`)])
  db.exec('pragma user_version = 1; commit')
}
