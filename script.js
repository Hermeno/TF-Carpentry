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
    found.innerHTML = 'Showing answers for “<b></b>”. <a href="faq.html">See all questions</a>'
  } else {
    found.innerHTML = 'Nothing here about “<b></b>” yet. <a href="index.html#contact">Send us your question</a>'
  }
  $('b', found).textContent = query
  found.hidden = false
}

// Gallery: tabs. The service cards link straight to one, like gallery.html#decks
const tiles = $$('.grid a')
const tabs = $$('.tabs button')
tabs.forEach(tab => tab.addEventListener('click', () => {
  tabs.forEach(t => t.setAttribute('aria-pressed', t === tab))
  tiles.forEach(t => { t.hidden = tab.value !== 'all' && t.dataset.cat !== tab.value })
}))
const openTab = () => tabs.find(t => t.value === location.hash.slice(1))?.click()
addEventListener('hashchange', openTab)
openTab()

// Gallery: enlarged photo
const box = $('dialog')
if (box) {
  let current
  const show = tile => {
    current = tile
    const thumb = $('img', tile)
    $('img', box).src = tile.href
    $('img', box).alt = thumb.alt
    $('p', box).textContent = thumb.alt
  }
  const step = n => {
    const visible = tiles.filter(t => !t.hidden)
    show(visible.at((visible.indexOf(current) + n) % visible.length))
  }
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

// shortcut: the form hands the request to the visitor's email app, switch to a form service when requests must arrive without it
const form = $('.panel form')
form?.addEventListener('submit', e => {
  e.preventDefault()
  const f = Object.fromEntries(new FormData(form))
  const subject = `Estimate request from ${f.name}`
  const body = [`Name: ${f.name}`, `Phone: ${f.phone}`, `Email: ${f.email}`, `Town: ${f.town}`, `Type of work: ${f.work}`, '', f.details].join('\n').replaceAll('\n', '\r\n')
  location.href = `${form.action}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
  $('[role=status]', form).hidden = false
})
