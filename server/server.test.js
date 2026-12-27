import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { after, test } from 'node:test'

const PASSWORD = 'a password for the tests'
const folder = mkdtempSync(`${tmpdir()}/tf-`)
Object.assign(process.env, { DATA_DIR: folder, PORT: '0', ADMIN_EMAIL: 'owner@example.com', ADMIN_HASH: 'x' })
const auth = await import('./auth.js')
process.env.ADMIN_HASH = await auth.hash(PASSWORD)
const { server } = await import('./server.js')
if (!server.listening) await new Promise(ready => server.once('listening', ready))
const SITE = `http://localhost:${server.address().port}`
after(() => { server.close(); server.closeAllConnections(); rmSync(folder, { recursive: true }) })

const get = (path, cookie = '') => fetch(SITE + path, { headers: { cookie }, redirect: 'manual' })
const post = (path, fields, { cookie = '', ip = '10.0.0.1', ...headers } = {}) =>
  fetch(SITE + path, { method: 'POST', redirect: 'manual', headers: { cookie, 'cf-connecting-ip': ip, ...headers }, body: new URLSearchParams(fields) })
const enter = async (password = PASSWORD) => (await post('/login', { email: 'Owner@Example.com ', password }, { ip: '10.0.0.9' })).headers.get('set-cookie')?.split(';')[0]

test('serves the site, and nothing else from the folder', async () => {
  for (const path of ['/', '/about.html', '/gallery.html', '/faq.html', '/style.css', '/images/logo.png', '/fonts/poppins-400.woff2']) assert.equal((await get(path)).status, 200, path)
  for (const path of ['/server/server.js', '/package.json', '/README.md', '/.git/config', '/images/../package.json', '/images/%2e%2e/package.json', '/data/site.db', '/constructor']) assert.equal((await get(path)).status, 404, path)
  const page = await get('/')
  assert.match(await page.text(), /<a href="login" rel="nofollow">Login<\/a>/)
  assert.equal((await fetch(SITE, { headers: { 'if-none-match': page.headers.get('etag') } })).status, 304)
  assert.match(page.headers.get('content-security-policy'), /default-src 'self'/)
})

test('the dashboard asks for a login', async () => {
  for (const path of ['/admin', '/admin/password']) {
    const answer = await get(path, `session=${'0'.repeat(64)}`)
    assert.equal(answer.status, 303, path)
    assert.equal(answer.headers.get('location'), '/login')
  }
})

test('signs in and out', async () => {
  assert.equal((await post('/login', { email: 'owner@example.com', password: 'wrong' })).status, 401)
  assert.equal((await post('/login', { email: 'other@example.com', password: PASSWORD })).status, 401)
  const answer = await post('/login', { email: 'owner@example.com', password: PASSWORD }, { 'x-forwarded-proto': 'https' })
  assert.match(answer.headers.get('set-cookie'), /HttpOnly; SameSite=Lax; Max-Age=\d+; Secure/)
  const cookie = await enter()
  assert.equal((await get('/admin/password', cookie)).status, 200)
  await post('/logout', {}, { cookie })
  assert.equal((await get('/admin/password', cookie)).status, 303)
})

test('blocks password guessing', async () => {
  for (let i = 0; i < 8; i++) assert.equal((await post('/login', { email: 'owner@example.com', password: 'guess' }, { ip: '10.0.0.2' })).status, 401)
  assert.equal((await post('/login', { email: 'owner@example.com', password: PASSWORD }, { ip: '10.0.0.2' })).status, 429)
  assert.ok(await enter(), 'other connections still get in')
})

test('refuses forms sent from another site', async () => {
  const cookie = await enter()
  assert.equal((await post('/logout', {}, { cookie, origin: 'https://example.net' })).status, 403)
  assert.equal((await post('/logout', {}, { cookie, origin: 'null' })).status, 403)
  assert.equal((await get('/admin/password', cookie)).status, 200)
})

test('changes the password and closes the other sessions', async () => {
  const cookie = await enter(), other = await enter(), next = 'another good one'
  assert.equal((await post('/admin/password', { current: 'wrong', next, again: next }, { cookie })).status, 400)
  assert.equal((await post('/admin/password', { current: PASSWORD, next: 'short', again: 'short' }, { cookie })).status, 400)
  assert.equal((await post('/admin/password', { current: PASSWORD, next, again: next + '!' }, { cookie })).status, 400)
  const answer = await post('/admin/password', { current: PASSWORD, next, again: next }, { cookie })
  assert.equal(answer.status, 303)
  assert.equal((await get('/admin/password', other)).status, 303)
  assert.equal((await get('/admin/password', answer.headers.get('set-cookie').split(';')[0])).status, 200)
  assert.equal(await enter(), undefined, 'the old password stops working')
  assert.ok(await enter(next))
  process.env.ADMIN_HASH = await auth.hash(PASSWORD)
  assert.ok(await enter(), 'a new ADMIN_HASH resets the password')
})
