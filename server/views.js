// Parts of the pages that depend on the photos kept in the dashboard
export const SECTIONS = { framing: 'Framing', decks: 'Decks & Porches', interiors: 'Interiors', exteriors: 'Exteriors' }

export const esc = text => String(text).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

export const bySection = photos => Object.entries(SECTIONS)
  .map(([id, name]) => ({ id, name: esc(name), photos: photos.filter(p => p.place === id) }))
  .filter(s => s.photos.length)

// Home page: one photo for each kind of work, linked to its place in the gallery
export const covers = photos => bySection(photos).map(s =>
  `<a href="gallery.html#${s.id}"><img src="${s.photos[0].tile}" alt="" width="960" height="640" loading="lazy">${s.name}</a>`).join('\n          ')

// Gallery page: every kind of work in its own section
export const rooms = photos => `<p class="jump">
          ${bySection(photos).map(s => `<a href="#${s.id}">${s.name}</a>`).join('\n          ')}
        </p>
${bySection(photos).map(s => `        <section class="room" id="${s.id}">
          <h2>${s.name}</h2>
          <div class="grid">
${s.photos.map(p => `            <a href="${p.full}"><img src="${p.tile}" alt="" width="960" height="640" loading="lazy">${esc(p.caption)}</a>`).join('\n')}
          </div>
        </section>`).join('\n')}`

// Footer: the first deck and the first interior
export const shots = photos => bySection(photos).filter(s => s.id === 'decks' || s.id === 'interiors').map(s =>
  `<li><a href="gallery.html#${s.id}"><img src="${s.photos[0].thumb}" alt="" width="300" height="200" loading="lazy"><span>${esc(s.photos[0].caption)}<small>${s.name}</small></span></a></li>`).join('\n          ')

// Puts the owner's photos in the fixed places. The address changes with each new photo, so browsers never show an old one
export const swap = (text, spots) => spots.reduce((page, { name, alt, version }) => {
  const own = `images/${name}.webp?v=${version}`
  return page
    .replace(new RegExp(`(images/${name}\\.webp"[^>]* alt=")[^"]*`), (_, start) => start + esc(alt))
    .replaceAll(`images/${name}.webp`, own)
    .replaceAll(name === 'hero' ? 'images/hero-phone.webp' : own, own)
}, text)

// Replaces what is between <!--name--> and <!--/name-->
export const fill = (html, name, content) => html.replace(new RegExp(`(<!--${name}-->)[^]*?(<!--/${name}-->)`), (_, open, close) => open + content + close)
