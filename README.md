# TF-Carpentry

Site da TF Carpentry, em Waterbury, Connecticut, com login e painel para o dono.

## O site

HTML, CSS e JavaScript puros: `index.html`, `about.html`, `gallery.html` e `faq.html`.

- **Fotos:** trocam-se no painel, em Galeria e em Páginas. O painel corta a foto, deixa leve e tira a localização que o celular grava nela.
- **Fotos atuais:** são do Pexels e do Unsplash, com uso comercial livre, e servem de exemplo até chegarem as da empresa.
- **Formulário:** o pedido fica guardado e aparece no painel, em Pedidos. Se o servidor não responder, abre o e-mail do visitante já preenchido, para o pedido não se perder.
- **Fonte:** Poppins, com a licença em `fonts/OFL.txt`.

## Onde está no ar

- **Site:** https://tf-carpentry.onrender.com. São só os arquivos, sem servidor: abre sempre na hora, e o formulário abre o e-mail do visitante.
- **Painel:** https://tf-carpentry.onrender.com/admin. O `admin.html` acorda o servidor, que no plano grátis desliga depois de 15 minutos sem visitas, e abre o painel. Por enquanto é só para teste: as fotos e os pedidos do painel são os da cópia em https://tfcarpentry.onrender.com, não os do site, e se apagam quando o servidor desliga.

## O servidor

Fica em `server/`, em Node 24, sem nada para instalar. Serve o site e o painel, que abre em `/login`.

1. `npm run password` cria uma senha e o código `ADMIN_HASH` dela.
2. `ADMIN_EMAIL=... ADMIN_HASH=... npm start` abre em http://localhost:3000.
3. `npm test` confere tudo.

- `ADMIN_EMAIL` e `ADMIN_HASH`: login do painel. Ficam só no servidor, nunca neste repositório, que é público.
- `DATA_DIR`: pasta onde o servidor guarda os dados. Tem de ficar num disco que não se apaga. Na Render sem disco, tudo se apaga quando o servidor fica parado: serve só para teste, e o painel avisa.
- **Perdeu a senha?** Rode `npm run password` outra vez e troque o `ADMIN_HASH` no servidor.
