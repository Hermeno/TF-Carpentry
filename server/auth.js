import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { db } from './data.js'

const MONTH = 30 * 24 * 60 * 60
const derive = promisify(scrypt)
// The password is part of it, so a new password, also one set with ADMIN_HASH, closes every open session
const sha = token => createHash('sha256').update(token + currentHash()).digest('hex')

export const hash = async password => {
  const salt = randomBytes(16)
  return `${salt.toString('hex')}:${(await derive(password, salt, 32)).toString('hex')}`
}

const matches = async (password, stored) => {
  const [salt, key] = stored.split(':').map(part => Buffer.from(part, 'hex'))
  return timingSafeEqual(await derive(password, salt, 32), key)
}

// A password changed in the dashboard is valid until ADMIN_HASH changes on the server: that is how a lost password is reset
const currentHash = () => {
  const own = JSON.parse(db.prepare("select value from setting where name = 'password'").get()?.value ?? '{}')
  return own.replaces === process.env.ADMIN_HASH ? own.hash : process.env.ADMIN_HASH
}

export const rightPassword = password => matches(password, currentHash())

export const setPassword = async password => {
  const value = JSON.stringify({ hash: await hash(password), replaces: process.env.ADMIN_HASH })
  db.prepare("insert or replace into setting values ('password', ?)").run(value)
}

export const signIn = () => {
  const token = randomBytes(32).toString('hex')
  db.prepare('delete from session where expires < ?').run(Date.now())
  db.prepare('insert into session values (?, ?)').run(sha(token), Date.now() + MONTH * 1000)
  return { token, seconds: MONTH }
}

const tokenOf = req => /(?:^|; )session=([0-9a-f]{64})/.exec(req.headers.cookie ?? '')?.[1] ?? ''

export const signedIn = req => Boolean(db.prepare('select 1 from session where token = ? and expires > ?').get(sha(tokenOf(req)), Date.now()))

export const signOut = req => db.prepare('delete from session where token = ?').run(sha(tokenOf(req)))
