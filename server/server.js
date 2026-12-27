// Serves the site and the owner's dashboard. Start it with: npm start
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname } from 'node:path'
import { fileURLToPath } from 'node:url'
import * as auth from './auth.js'
import { photos, requests, spots, trial } from './data.js'
import * as panel from './panel.js'
import { SECTIONS, covers, fill, rooms, shots, swap } from './views.js'

const { ADMIN_EMAIL, ADMIN_HASH, PORT = 3000 } = process.env
if (!ADMIN_EMAIL || !ADMIN_HASH) throw new Error('ADMIN_EMAIL and ADMIN_HASH are missing. "npm run password" makes a hash.')

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const HTML = 'text/html; charset=utf-8'
const TYPES = { '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2' }

// Only the files listed here can be downloaded
const files = new Map()
const publish = (path, file, cache) => TYPES[extname(file)] && files.set(path, { type: TYPES[extname(file)], body: readFileSync(ROOT + file), cache })
for (const name of ['style.css', 'script.js']) publish(`/${name}`, name, 'no-cache')
for (const name of ['panel.css', 'panel.browser.js']) publish(`/${name}`, `server/${name}`, 'no-cache')
for (const folder of ['images', 'fonts']) for (const name of readdirSync(ROOT + folder)) publish(`/${folder}/${name}`, `${folder}/${name}`, 'public, max-age=86400')
const pages = Object.fromEntries(['index', 'about', 'gallery', 'faq'].map(name => [name, readFileSync(`${ROOT}${name}.html`, 'utf8')]))

const html = (body, status = 200) => ({ status, type: HTML, body })
const say = (status, body) => ({ status, type: 'text/plain; charset=utf-8', body })
const go = (to, cookie) => ({ status: 303, headers: { Location: to, ...cookie && { 'Set-Cookie': cookie } } })

const page = (name, { sent } = {}) => {
  const list = photos.list()
  let body = fill(pages[name], 'login', '<a href="login" rel="nofollow">Login</a>')
  for (const [part, make] of Object.entries({ covers, rooms, shots })) body = fill(body, part, make(list))
  body = swap(body, spots.list())
  return { type: HTML, cache: 'no-cache', body: sent ? body.replace(/(class="sent"[^>]*) hidden/, '$1') : body }
}

const read = async (req, limit) => {
  const parts = []
  let size = 0
  for await (const part of req) {
    size += part.length
    if (size > limit) throw Object.assign(new Error('Too large'), { status: 413 })
    parts.push(part)
  }
  return Buffer.concat(parts)
}
// The browser sends the sizes of a photo one after the other in a single body
const imageType = file => file.subarray(8, 12).toString('latin1') === 'WEBP' ? 'image/webp' : file.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])) ? 'image/jpeg' : null
const readImages = async (req, sizes, count) => {
  const body = await read(req, 8_000_000)
  if (!body.length) return null
  let end = 0
  const images = (sizes ?? '').split(',').map(size => body.subarray(end, end += Number(size)))
  if (images.length !== count || end !== body.length || !images.every(imageType)) throw Object.assign(new Error('Essa foto não abriu. Tente outra.'), { status: 400 })
  return images
}
const form = async req => Object.fromEntries(new URLSearchParams((await read(req, 20_000)).toString()))

// shortcut: counted in memory, a restart clears it, move it to the database if there is ever more than one server
const attempts = new Map()
const tooMany = (key, max, minutes) => {
  const recent = (attempts.get(key) ?? []).filter(time => time > Date.now() - minutes * 60_000)
  if (recent.length >= max) return true
  attempts.set(key, [...recent, Date.now()])
  return false
}
setInterval(() => attempts.forEach((times, key) => { if (times.at(-1) < Date.now() - 3_600_000) attempts.delete(key) }), 600_000).unref()
// shortcut: one IPv6 connection owns the first four groups, addresses that shorten them with :: still count apart
const visitor = req => (req.headers['cf-connecting-ip'] ?? String(req.socket.remoteAddress)).split(':', 4).join(':')

// The same limits as the form on the home page
const LIMITS = { name: 80, email: 120, phone: 30, town: 60, work: 60, details: 1000 }

const cookie = (req, { token, seconds }) =>
  `session=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${seconds}${req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : ''}`

const routes = {
  'GET /': (req, query) => page('index', { sent: query.has('sent') }),
  'GET /index.html': () => page('index'),
  'GET /about.html': () => page('about'),
  'GET /gallery.html': () => page('gallery'),
  'GET /faq.html': () => page('faq'),

  'POST /requests': async req => {
    const { website, ...sent } = await form(req)
    const wanted = Object.fromEntries(Object.keys(LIMITS).map(key => [key, (sent[key] ?? '').replaceAll('\r\n', '\n').trim()]))
    const wrong = Object.entries(LIMITS).some(([key, max]) => !wanted[key] || wanted[key].length > max) || !/^[^\s@]+@[^\s@]+$/.test(wanted.email)
    if (wrong) return say(400, 'Please fill in every field and check your email address.')
    if (tooMany(`request ${visitor(req)}`, 5, 60) || requests.today() >= 300) return say(429, 'We can’t take another request online right now. Please call (267) 345-3627.')
    if (!website) requests.add(wanted)          // only robots fill in the hidden "website" field
    return req.headers.accept?.includes('text/html') ? go('/?sent#sent') : say(200, 'Saved')       // a browser without JavaScript asks for a page
  },

  'GET /login': req => auth.signedIn(req) ? go('/admin') : html(panel.login()),
  'POST /login': async req => {
    const key = `login ${visitor(req)}`
    if (tooMany(key, 8, 15)) return html(panel.login('Muitas tentativas. Espere 15 minutos e tente de novo.'), 429)
    const { email = '', password = '' } = await form(req)
    const right = await auth.rightPassword(password)
    if (!right || email.trim().toLowerCase() !== ADMIN_EMAIL.toLowerCase()) return html(panel.login('E-mail ou senha errados.', email), 401)
    attempts.delete(key)
    return go('/admin', cookie(req, auth.signIn()))
  },
  'POST /logout': req => {
    auth.signOut(req)
    return go('/login', cookie(req, { token: '', seconds: 0 }))
  },

  'GET /admin': (req, query) => {
    const open = query.has('id') && requests.open(Number(query.get('id')))
    const before = Number(query.get('before')) || ''
    return html(panel.requests(requests.list(before || Number.MAX_SAFE_INTEGER), open, before, query.has('deleted') ? 'Pedido apagado.' : ''))
  },
  'POST /admin/request/delete': (req, query) => {
    requests.remove(Number(query.get('id')))
    return go('/admin?deleted')
  },
  'GET /admin/gallery': (req, query) => html(panel.gallery(photos.list(), query.has('saved') ? 'Pronto. O site já mostra a mudança.' : '')),
  'GET /admin/photo': (req, query) => {
    const photo = photos.list().find(p => p.id === Number(query.get('id')))
    return query.has('id') && !photo ? go('/admin/gallery') : html(panel.photo(photo ?? { place: query.get('place'), caption: '' }))
  },
  'POST /admin/photo': async (req, query) => {
    const id = Number(query.get('id')), place = query.get('place') ?? '', caption = (query.get('caption') ?? '').trim()
    if (!Object.hasOwn(SECTIONS, place) || !caption || caption.length > 100) return say(400, 'Escreva a legenda e escolha a seção.')
    const images = await readImages(req, query.get('sizes'), 3)
    if (!id && !images) return say(400, 'Escolha uma foto.')
    if (!id) photos.add(place, caption, images)
    else {
      if (!photos.change(id, place, caption).changes) return say(400, 'Esta foto já foi apagada.')
      if (images) photos.replace(id, images)
    }
    return say(200, 'Saved')
  },
  'POST /admin/photo/cover': (req, query) => {
    photos.cover(Number(query.get('id')))
    return go('/admin/gallery?saved')
  },
  'POST /admin/photo/delete': (req, query) => {
    photos.remove(Number(query.get('id')))
    return go('/admin/gallery?saved')
  },

  'GET /admin/pages': (req, query) => html(panel.spots(spots.list(), query.has('saved') ? 'Pronto. O site já mostra a mudança.' : '')),
  'GET /admin/spot': (req, query) => Object.hasOwn(panel.SPOTS, query.get('name')) ? html(panel.spot(query.get('name'), spots.list())) : go('/admin/pages'),
  'POST /admin/spot': async (req, query) => {
    const name = query.get('name'), alt = (query.get('alt') ?? '').trim()
    if (!Object.hasOwn(panel.SPOTS, name) || alt.length > 150) return say(400, 'Essa descrição não serve.')
    const images = await readImages(req, query.get('sizes'), 1)
    if (images) spots.put(name, alt, images[0])
    else if (!spots.describe(name, alt).changes) return say(400, 'Para salvar, escolha uma foto sua em “Trocar a foto”.')
    return say(200, 'Saved')
  },
  'POST /admin/spot/original': (req, query) => {
    spots.remove(query.get('name'))
    return go('/admin/pages?saved')
  },

  'GET /admin/password': (req, query) => html(panel.password('', query.has('ok') ? 'Senha trocada.' : '')),
  'POST /admin/password': async req => {
    const key = `password ${visitor(req)}`
    if (tooMany(key, 8, 15)) return html(panel.password('Muitas tentativas. Espere 15 minutos e tente de novo.'), 429)
    const { current = '', next = '', again = '' } = await form(req)
    if (!await auth.rightPassword(current)) return html(panel.password('A senha atual está errada.'), 400)
    attempts.delete(key)
    if (next.length < 10 || next.length > 100) return html(panel.password('A senha nova precisa ter de 10 a 100 caracteres.'), 400)
    if (next !== again) return html(panel.password('As duas senhas novas não são iguais.'), 400)
    await auth.setPassword(next)
    return go('/admin/password?ok', cookie(req, auth.signIn()))
  },
}

const respond = async req => {
  const url = URL.parse(req.url, 'http://site')
  if (!url) return say(400, 'Bad request')
  const { origin, host } = req.headers
  const method = req.method === 'HEAD' ? 'GET' : req.method
  if (method === 'POST' && origin && origin !== `https://${host}` && origin !== `http://${host}`) return say(403, 'Blocked')
  if (url.pathname.startsWith('/admin') && !auth.signedIn(req)) return go('/login')
  const own = method === 'GET' && spots.file(/^\/images\/([a-z\d-]+)\.webp$/.exec(url.pathname)?.[1] ?? '')
  if (own) return { type: imageType(Buffer.from(own)), body: own, cache: url.searchParams.has('v') ? 'public, max-age=31536000, immutable' : 'no-cache' }
  const [, id, size] = /^\/photos\/(\d+)-(full|tile|thumb)$/.exec(url.pathname) ?? []
  const photo = method === 'GET' && id && photos.file(Number(id), size)
  if (photo) return { type: imageType(Buffer.from(photo)), body: photo, cache: 'public, max-age=31536000, immutable' }
  const file = method === 'GET' && files.get(url.pathname)
  if (url.pathname === '/style.css' && file) return { ...file, body: swap(file.body.toString(), spots.list()) }
  return file || (await routes[`${method} ${url.pathname}`]?.(req, url.searchParams) ?? html('<!doctype html><title>Page not found</title><p>Page not found. <a href="/">Go to the home page</a>', 404))
}

const SECURITY = {
  'Content-Security-Policy': "default-src 'self'; img-src 'self' data: blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Strict-Transport-Security': 'max-age=31536000',
  'X-Content-Type-Options': 'nosniff',
  ...trial && { 'X-Robots-Tag': 'noindex' },
}

export const server = createServer(async (req, res) => {
  const { status = 200, type, body = '', cache = 'no-store', headers } = await respond(req).catch(error => {
    if (!error.status) console.error(error)
    return say(error.status ?? 500, error.status ? error.message : /^\/(admin|log)/.test(req.url) ? 'Algo deu errado. Espere um pouco e tente de novo.' : 'Something went wrong. Please try again.')
  })
  const etag = cache !== 'no-store' && `"${createHash('sha1').update(body).digest('base64url')}"`
  const same = etag && req.headers['if-none-match']?.replace('W/', '') === etag       // proxies that compress the page add W/
  res.writeHead(same ? 304 : status, { ...SECURITY, 'Cache-Control': cache, ...type && { 'Content-Type': type }, ...etag && { ETag: etag }, ...headers })
  res.end(same ? undefined : body)
})
server.listen(PORT, () => console.log(`http://localhost:${server.address().port}`))
