const $ = (s, root = document) => root.querySelector(s)
const $$ = (s, root = document) => [...root.querySelectorAll(s)]

const menu = $('.menu')
menu.addEventListener('click', () => {
  menu.setAttribute('aria-expanded', menu.getAttribute('aria-expanded') !== 'true')
})
// "Services" and "Contact Us" only scroll on the home page, so the open menu has to close itself
$('#nav').addEventListener('click', () => menu.setAttribute('aria-expanded', false))

$('.search').addEventListener('toggle', e => { if (e.target.open) $('input', e.target).focus() })

// FAQ: questions that match the header search
const query = new URLSearchParams(location.search).get('q')?.trim()
const found = $('.found')
if (query && found) {
  const words = query.toLowerCase().split(/\s+/)
  const questions = $$('.faq details')
  const hits = questions.filter(d => words.every(w => d.textContent.toLowerCase().includes(w)))
  if (hits.length) {
    questions.forEach(d => { d.hidden = !hits.includes(d) })
    hits[0].open = true
    found.innerHTML = 'Showing answers for “<b></b>.” <a href="faq.html">See all questions</a>'
  } else {
    found.innerHTML = 'Nothing here about “<b></b>” yet. <a href="index.html#contact">Send us your question</a>'
  }
  $('b', found).textContent = query
  found.hidden = false
}

// Gallery: enlarged photo
const box = $('dialog')
if (box) {
  const tiles = $$('.grid a')
  let current
  const show = tile => {
    current = tile
    $('img', box).src = tile.href
    $('p', box).textContent = tile.textContent
  }
  const step = n => show(tiles.at((tiles.indexOf(current) + n) % tiles.length))
  tiles.forEach(t => t.addEventListener('click', e => {
    e.preventDefault()
    show(t)
    box.showModal()
  }))
  $('.prev', box).addEventListener('click', () => step(-1))
  $('.next', box).addEventListener('click', () => step(1))
  $('.close', box).addEventListener('click', () => box.close())
  box.addEventListener('click', e => { if (e.target === box) box.close() })
  box.addEventListener('keydown', e => {
    if (e.key === 'ArrowLeft') step(-1)
    if (e.key === 'ArrowRight') step(1)
  })
}

// Estimate request: saved on the site. If that fails, it opens in the visitor's email app so it isn't lost
// The free site has no server, and Render answers 200 to any form there: only our server says "Saved"
const form = $('.panel form')
form?.addEventListener('submit', async e => {
  e.preventDefault()
  const say = message => {
    $$('.sent, .retry, .unsent', form).forEach(p => { p.hidden = p !== message })
    message.focus()
  }
  const button = $('.btn', form)
  button.disabled = true
  const reply = await fetch(form.action, { method: 'POST', body: new URLSearchParams(new FormData(form)) })
    .then(async answer => ({ status: answer.status, text: await answer.text() })).catch(() => ({}))
  button.disabled = false
  if (reply.text === 'Saved') {
    form.reset()
    return say($('.sent', form))
  }
  if (reply.status === 400) {
    $('.retry', form).textContent = reply.text
    return say($('.retry', form))
  }
  const f = Object.fromEntries(new FormData(form))
  const subject = `Estimate request from ${f.name}`
  const body = [`Name: ${f.name}`, `Phone: ${f.phone}`, `Email: ${f.email}`, `Town: ${f.town}`, `Type of work: ${f.work}`, '', f.details].join('\n').replaceAll('\n', '\r\n')
  location.href = `mailto:${$('.unsent', form).dataset.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
  say($('.unsent', form))
})
