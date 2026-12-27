// Pages of the owner's dashboard, in Portuguese
import { esc } from './views.js'

const head = title => `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex">
  <title>${title} | TF Carpentry</title>
  <link rel="icon" href="/images/icon.png">
  <link rel="stylesheet" href="/panel.css">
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

const MENU = { '/admin/password': 'Senha' }

export const frame = (path, title, content, message = '') => `${head(title)}
<body class="panel">
  <header>
    <a class="logo" href="/admin"><img src="/images/logo-white.png" alt="TF Carpentry" width="1099" height="426"></a>
    <nav>
      ${Object.entries(MENU).map(([to, name]) => `<a href="${to}"${to === path ? ' aria-current="page"' : ''}>${name}</a>`).join('\n      ')}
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
