// Pages of the owner's dashboard, in Portuguese
import { requests as data } from './data.js'
import { SECTIONS, bySection, esc } from './views.js'

const head = title => `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex">
  <title>${title} | TF Carpentry</title>
  <link rel="icon" href="/images/icon.png">
  <link rel="stylesheet" href="/panel.css">
  <script src="/panel.browser.js" defer></script>
</head>`

export const login = (error = '', email = '') => `${head('Entrar')}
<body class="login">
  <a class="logo" href="/"><img src="/images/logo-white.png" alt="TF Carpentry" width="1099" height="426"></a>
  <main>
    <form method="post" action="/login">
      <h1>Entrar</h1>
      ${error && `<p class="error" role="alert">${error}</p>`}
      <label>E-mail<input name="email" type="email" value="${esc(email)}" autocomplete="username" required${email ? '' : ' autofocus'}></label>
      <label>Senha<input name="password" type="password" autocomplete="current-password" required${email ? ' autofocus' : ''}></label>
      <button class="btn">Entrar</button>
      <p><a href="/">Voltar ao site</a></p>
    </form>
  </main>
</body>
</html>`

const MENU = { '/admin': 'Pedidos', '/admin/gallery': 'Galeria', '/admin/password': 'Senha' }

const frame = (path, title, content, message = '') => `${head(title)}
<body class="panel">
  <header>
    <a class="logo" href="/admin"><img src="/images/logo-white.png" alt="TF Carpentry" width="1099" height="426"></a>
    <nav>
      ${Object.entries(MENU).map(([to, name]) => `<a href="${to}"${to === path ? ' aria-current="page"' : ''}>${name}${to === '/admin' && data.unseen() ? ` <b>${data.unseen()}</b>` : ''}</a>`).join('\n      ')}
    </nav>
    <a href="/">Ver o site</a>
    <form method="post" action="/logout"><button>Sair</button></form>
  </header>
  <main>
    <h1>${title}</h1>
    ${message && `<p class="message" role="status">${message}</p>`}
${content}
  </main>
</body>
</html>`

export const password = (error = '', message = '') => frame('/admin/password', 'Senha', `    <form class="fields" method="post" action="/admin/password">
      ${error && `<p class="error" role="alert">${error}</p>`}
      <label>Senha atual<input name="current" type="password" autocomplete="current-password" required></label>
      <label>Senha nova, com 10 caracteres ou mais<input name="next" type="password" autocomplete="new-password" minlength="10" maxlength="100" required></label>
      <label>Senha nova outra vez<input name="again" type="password" autocomplete="new-password" minlength="10" maxlength="100" required></label>
      <button class="btn">Trocar a senha</button>
    </form>`, message)

const when = (at, style) => new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/New_York', timeStyle: 'short', dateStyle: style }).format(new Date(at))

const details = r => `<article>
        <p class="back"><a href="/admin">Voltar à lista</a></p>
        <h2>${esc(r.name)}</h2>
        <p>Recebido em ${when(r.at, 'long')}, horário de Connecticut</p>
        <dl>
          <dt>Telefone</dt><dd><a href="tel:${esc(r.phone.replace(/[^+\d]/g, ''))}">${esc(r.phone)}</a></dd>
          <dt>E-mail</dt><dd><a href="mailto:${esc(encodeURIComponent(r.email).replace('%40', '@'))}">${esc(r.email)}</a></dd>
          <dt>Cidade</dt><dd>${esc(r.town)}</dd>
          <dt>Serviço</dt><dd>${esc(r.work)}</dd>
        </dl>
        <p class="words" lang="en">${esc(r.details)}</p>
        <div class="actions">
          <a class="btn" href="mailto:${esc(encodeURIComponent(r.email).replace('%40', '@'))}?subject=${encodeURIComponent('Your estimate request | TF Carpentry')}">Responder por e-mail</a>
          <form method="post" action="/admin/request/delete?id=${r.id}" data-ask="Apagar o pedido de ${esc(r.name)}? Não dá para voltar atrás."><button>Apagar</button></form>
        </div>
      </article>`

export const requests = (list, open, message) => frame('/admin', 'Pedidos', list.length || open ? `    <div class="mail${open ? ' reading' : ''}">
      <ul>
        ${list.slice(0, 50).map(r => `<li><a href="/admin?id=${r.id}"${r.id === open?.id ? ' aria-current="true"' : ''}${r.seen ? '' : ' class="new"'}>
          <strong>${esc(r.name)}</strong> <time datetime="${r.at}">${when(r.at, 'short')}</time>
          <span>${esc(r.work)}, ${esc(r.town)}</span></a></li>`).join('\n        ')}
        ${list.length > 50 ? `<li><a href="/admin?before=${list[49].id}">Ver pedidos mais antigos</a></li>` : ''}
      </ul>
      ${open ? details(open) : '<p class="empty">Escolha um pedido para ler.</p>'}
    </div>` : `    <p>Nenhum pedido ainda. Quando alguém preencher o formulário do site, o pedido aparece aqui.</p>`, message)

export const gallery = (photos, message) => frame('/admin/gallery', 'Galeria', Object.entries(SECTIONS).map(([id, name]) => {
  const own = photos.filter(p => p.place === id)
  return `    <section id="${id}">
      <h2>${esc(name)} <a href="/admin/photo?place=${id}">Adicionar foto</a></h2>
      ${own.length ? `<ul class="photos">
        ${own.map((p, i) => `<li><a href="/admin/photo?id=${p.id}"><img src="${p.thumb}" alt="" width="300" height="200" loading="lazy">${i ? '' : '<b>Capa</b>'}${esc(p.caption)}</a></li>`).join('\n        ')}
      </ul>` : '<p>Nenhuma foto. Enquanto estiver vazia, esta seção não aparece no site.</p>'}
    </section>`
}).join('\n'), message)

// Photo on the left, exactly as it will look on the site, and what goes with it on the right
const photoForm = ({ action, back, image, sizes, fields }) => `    <form class="photo" action="${action}" data-back="${back}" data-sizes="${sizes.join(' ')}">
      <div>
        <canvas width="${sizes.at(image.size).split('x')[0]}" height="${sizes.at(image.size).split('x')[1]}" role="img" aria-label="Foto como aparece no site" data-image="${image.src ?? ''}"></canvas>
        <label class="slide" hidden>Arraste para escolher a parte que aparece<input type="range" min="0" max="100" value="50"></label>
        <label class="btn pick">${image.src ? 'Trocar a foto' : 'Escolher a foto'}<input type="file" accept="image/jpeg,image/png,image/webp"></label>
      </div>
      <div class="fields">
        ${fields}
        <p class="error" role="alert" hidden></p>
        <button class="btn">Salvar</button>
      </div>
    </form>`

export const photo = p => frame('/admin/gallery', p.id ? 'Editar foto' : 'Nova foto', `    <p><a href="/admin/gallery#${esc(p.place)}">Voltar à galeria</a></p>
${photoForm({
  action: `/admin/photo?${p.id ? `id=${p.id}` : ''}`,
  back: `/admin/gallery?saved#`,
  image: { src: p.full, size: 1 },
  sizes: ['1400', '720x480', '300x200'],
  fields: `<label>Legenda em inglês, aparece embaixo da foto<input name="caption" value="${esc(p.caption)}" maxlength="100" autocomplete="off" required></label>
        <label>Seção<select name="place">${Object.entries(SECTIONS).map(([id, name]) => `<option value="${id}"${id === p.place ? ' selected' : ''}>${esc(name)}</option>`).join('')}</select></label>`,
})}
${p.id ? `    <div class="actions">
      <form method="post" action="/admin/photo/cover?id=${p.id}"><button>Usar como capa da seção</button></form>
      <form method="post" action="/admin/photo/delete?id=${p.id}" data-ask="Apagar esta foto? Não dá para voltar atrás."><button>Apagar a foto</button></form>
    </div>` : ''}`)
