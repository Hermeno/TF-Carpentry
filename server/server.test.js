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
  for (const mark of ['', 'W/']) assert.equal((await fetch(SITE, { headers: { 'if-none-match': mark + page.headers.get('etag') } })).status, 304)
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

test('counts every address of one IPv6 connection together, and limits the change of password too', async () => {
  for (let i = 0; i < 8; i++) assert.equal((await post('/login', { email: 'owner@example.com', password: 'guess' }, { ip: `2001:db8:1:2:${i}::1` })).status, 401)
  assert.equal((await post('/login', { email: 'owner@example.com', password: PASSWORD }, { ip: '2001:db8:1:2:ffff::1' })).status, 429)
  const cookie = await enter(), guess = { current: 'guess', next: PASSWORD, again: PASSWORD }
  for (let i = 0; i < 8; i++) assert.equal((await post('/admin/password', guess, { cookie, ip: '10.0.0.5' })).status, 400)
  assert.equal((await post('/admin/password', guess, { cookie, ip: '10.0.0.5' })).status, 429)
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
  const stranger = await enter(next)
  process.env.ADMIN_HASH = await auth.hash(PASSWORD)
  assert.ok(await enter(), 'a new ADMIN_HASH resets the password')
  assert.equal((await get('/admin', stranger)).status, 303, 'and closes the sessions that were open')
})

const joe = { name: 'Joe <b>O’Neil</b> & Sons', email: 'joe@example.com', phone: '203-555-0100', town: 'Naugatuck', work: 'Deck or porch', details: 'Line one\nLine "two"' }

test('a request from the site shows up in the dashboard', async () => {
  const cookie = await enter()
  assert.match(await (await get('/admin', cookie)).text(), /Nenhum pedido ainda/)
  assert.equal((await post('/requests', joe)).status, 200)
  const list = await (await get('/admin', cookie)).text()
  assert.match(list, /Joe &lt;b&gt;O’Neil&lt;\/b&gt; &amp; Sons/)
  assert.match(list, /Pedidos <b>1<\/b>/)
  const open = await (await get('/admin?id=1', cookie)).text()
  assert.match(open, /href="tel:2035550100"/)
  assert.match(open, /Line one\nLine &quot;two&quot;/)
  assert.doesNotMatch(open, /<b>O’Neil|Pedidos <b>/)
  assert.equal((await post('/admin/request/delete?id=1', {})).headers.get('location'), '/login', 'only the owner deletes')
  assert.equal((await post('/admin/request/delete?id=1', {}, { cookie })).status, 303)
  assert.match(await (await get('/admin?id=1', cookie)).text(), /Nenhum pedido ainda/)
  await post('/requests', { ...joe, details: 'x'.repeat(499) + '\r\n' + 'x'.repeat(500) }, { ip: '10.0.0.6' }).then(answer => assert.equal(answer.status, 200, 'a line break counts once'))
  await post('/admin/request/delete?id=1', {}, { cookie })
  assert.match(await (await get('/admin?id=2', cookie)).text(), /203-555-0100/, 'an old page can not delete the next request')
  await post('/admin/request/delete?id=2', {}, { cookie })
})

test('refuses incomplete, oversized and automatic requests', async () => {
  const cookie = await enter(), ip = '10.0.0.3'
  for (const wrong of [{ name: ' ' }, { email: 'joe' }, { phone: '' }, { details: 'x'.repeat(1001) }]) assert.equal((await post('/requests', { ...joe, ...wrong }, { ip })).status, 400, JSON.stringify(wrong).slice(0, 40))
  assert.equal((await post('/requests', { ...joe, website: 'http://spam.example' }, { ip })).status, 200)
  assert.match(await (await get('/admin', cookie)).text(), /Nenhum pedido ainda/)
  for (let i = 0; i < 4; i++) assert.equal((await post('/requests', joe, { ip })).status, 200)
  assert.equal((await post('/requests', joe, { ip })).status, 429)
  assert.equal((await post('/requests', joe, { ip, origin: 'https://example.net' })).status, 403)
  await post('/requests', { ...joe, details: 'x'.repeat(30_000) }, { ip }).then(answer => assert.equal(answer.status, 413), () => {})
})

test('works without JavaScript and pages through old requests', async () => {
  const cookie = await enter()
  const answer = await post('/requests', joe, { ip: '10.0.0.4', accept: 'text/html' })
  assert.equal(answer.headers.get('location'), '/?sent#sent')
  assert.match(await (await get('/?sent')).text(), /<p class="sent" id="sent" role="status" tabindex="-1">/)
  for (let i = 0; i < 52; i++) await post('/requests', { ...joe, name: `Number ${i}` }, { ip: `10.0.1.${i}` })
  const first = await (await get('/admin', cookie)).text(), older = /href="(\/admin\?before=\d+)"/.exec(first)[1]
  assert.match(first, /Number 51/)
  assert.doesNotMatch(first, /Number 1</)
  const old = await (await get(older, cookie)).text(), before = older.match(/\d+/)[0]
  assert.match(old, /Number 1</)
  const reading = await (await get(/href="([^"]+)"[^>]*>\s*<strong>Number 1</.exec(old)[1], cookie)).text()
  assert.match(reading, new RegExp(`href="/admin\\?before=${before}">Voltar à lista`))
  assert.doesNotMatch(reading, /Number 51/, 'the old list stays open')
})

const image = name => readFileSync(new URL(`../images/${name}.webp`, import.meta.url))
const send = (path, images, cookie) => fetch(`${SITE}${path}&sizes=${images.map(i => i.length)}`, { method: 'POST', headers: { cookie }, body: Buffer.concat(images), redirect: 'manual' })
const captions = async () => [...(await (await get('/gallery.html')).text()).matchAll(/height="640" loading="lazy">([^<]+)<\/a>/g)].map(found => found[1])

test('starts with the same pages as the plain HTML files', async () => {
  const plain = text => text.replace(/<!--login-->.*?<!--\/login-->/, '<!--login--><!--/login-->').replace(/(src|href)="(images\/(thumb-)?(framing|deck|interior|exterior)-\d\.webp|\/photos\/[^"]+)"/g, '$1=""')
  for (const name of ['index', 'about', 'gallery', 'faq']) assert.equal(plain(await (await get(`/${name}.html`)).text()), plain(readFileSync(new URL(`../${name}.html`, import.meta.url), 'utf8')), name)
})

test('adds, replaces, moves and deletes gallery photos', async () => {
  const cookie = await enter(), before = await captions(), caption = 'Deck <i>$& $1</i> & "stairs"'
  const add = await send(`/admin/photo?place=decks&caption=${encodeURIComponent(caption)}`, [image('crew'), image('contact'), image('faq')], cookie)
  assert.equal(add.status, 200)
  const page = await (await get('/gallery.html')).text()
  const [, id, version] = /\/photos\/(\d+)-tile\?v=(\d+)"[^>]*>Deck &lt;i&gt;\$&amp; \$1&lt;\/i&gt; &amp; &quot;stairs&quot;</.exec(page)
  assert.equal((await captions()).indexOf(page.match(/Deck &lt;i[^<]*/)[0]), 6, 'goes to the end of its section')
  for (const [size, name] of [['full', 'crew'], ['tile', 'contact'], ['thumb', 'faq']]) {
    const file = await get(`/photos/${id}-${size}?v=1`)
    assert.equal(file.headers.get('content-type'), 'image/webp')
    assert.deepEqual(Buffer.from(await file.arrayBuffer()), image(name))
  }

  await post(`/admin/photo/cover?id=${id}`, {}, { cookie })
  assert.match(await (await get('/')).text(), new RegExp(`gallery.html#decks"><img src="/photos/${id}-tile\\?v=${version}"`))

  assert.equal((await send(`/admin/photo?id=${id}&place=exteriors&caption=Moved`, [image('team'), image('team'), image('team')], cookie)).status, 200)
  assert.equal((await captions()).at(-1), 'Moved')
  assert.match(await (await get('/gallery.html')).text(), new RegExp(`/photos/${id}-full\\?v=${Number(version) + 1}`))
  assert.equal((await post(`/admin/photo?id=${id}&place=exteriors&caption=Only+words`, {}, { cookie })).status, 200)
  assert.deepEqual(Buffer.from(await (await get(`/photos/${id}-full?v=2`)).arrayBuffer()), image('team'))

  await post(`/admin/photo/delete?id=${id}`, {}, { cookie })
  assert.deepEqual(await captions(), before)
  assert.equal((await get(`/photos/${id}-full?v=2`)).status, 404)
  assert.equal((await post(`/admin/photo?id=${id}&place=decks&caption=Gone`, {}, { cookie })).status, 400, 'an old page can not edit it')
  await send('/admin/photo?place=decks&caption=Next', [image('crew'), image('contact'), image('faq')], cookie)
  const [, next] = /\/photos\/(\d+)-tile\?v=\d+"[^>]*>Next</.exec(await (await get('/gallery.html')).text())
  assert.notEqual(next, id, 'an old page can not delete the next one')
  await post(`/admin/photo/delete?id=${next}`, {}, { cookie })
})

test('replaces a fixed photo of the pages and goes back to the original', async () => {
  const cookie = await enter(), before = await (await get('/')).text(), style = await (await get('/style.css')).text()
  assert.equal((await send('/admin/spot?name=hero&alt=New+%24%26+%22deck%22', [image('crew')], cookie)).status, 200)
  assert.equal((await send('/admin/spot?name=band', [image('faq')], cookie)).status, 200)
  const page = await (await get('/')).text(), address = /srcset="(images\/hero\.webp\?v=\d+)"/.exec(page)[1]
  assert.ok(page.includes(`src="${address}" alt="New $&amp; &quot;deck&quot;"`))
  assert.ok(!page.includes('hero-phone'))
  assert.deepEqual(Buffer.from(await (await get(`/${address}`)).arrayBuffer()), image('crew'))
  assert.equal((await (await get('/style.css')).text()).match(/images\/band\.webp\?v=\d+/g).length, 2)
  assert.equal((await post('/admin/spot?name=hero&alt=Only+words', {}, { cookie })).status, 200)
  assert.match(await (await get('/')).text(), /alt="Only words"/)
  assert.ok((await (await get('/')).text()).includes(address), 'new words keep the photo')

  assert.equal((await post('/admin/spot?name=faq&alt=No+photo+yet', {}, { cookie })).status, 400)
  assert.equal((await send('/admin/spot?name=logo', [image('crew')], cookie)).status, 400)
  assert.equal((await send('/admin/spot?name=hero', [image('crew')], '')).headers.get('location'), '/login')
  for (const name of ['hero', 'band']) assert.equal((await post(`/admin/spot/original?name=${name}`, {}, { cookie })).status, 303)
  assert.equal(await (await get('/')).text(), before)
  assert.equal(await (await get('/style.css')).text(), style)
  assert.deepEqual(Buffer.from(await (await get('/images/hero.webp')).arrayBuffer()), image('hero'))
})

test('refuses files that are not photos and people who are not signed in', async () => {
  const cookie = await enter(), before = await captions(), good = [image('crew'), image('crew'), image('crew')], page = Buffer.from('<script>alert(1)</script>')
  assert.equal((await send('/admin/photo?place=decks&caption=Fake', [page, page, page], cookie)).status, 400)
  assert.equal((await send('/admin/photo?place=decks&caption=Two', good.slice(1), cookie)).status, 400)
  assert.equal((await send('/admin/photo?place=constructor&caption=Place', good, cookie)).status, 400)
  assert.equal((await send('/admin/photo?place=decks&caption=+', good, cookie)).status, 400)
  assert.equal((await post('/admin/photo?place=decks&caption=Empty', {}, { cookie })).status, 400)
  assert.equal((await send('/admin/photo?place=decks&caption=Stranger', good, '')).headers.get('location'), '/login')
  await send('/admin/photo?place=decks&caption=Huge', [Buffer.concat([image('crew'), Buffer.alloc(9_000_000)])], cookie).then(answer => assert.equal(answer.status, 413), () => {})
  assert.deepEqual(await captions(), before)
})
