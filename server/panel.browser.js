for (const form of document.querySelectorAll('[data-ask]')) {
  form.addEventListener('submit', e => { if (!confirm(form.dataset.ask)) e.preventDefault() })
}

// Photo form: shows the photo cut as on the site, makes the sizes the site needs and sends them.
// Redrawing the photo also drops the place where it was taken, which phones write inside the file.
const form = document.querySelector('.photo')
if (form) {
  const $ = selector => form.querySelector(selector)
  const canvas = $('canvas'), slide = $('[type=range]'), pick = $('[type=file]'), error = $('.error'), button = $('button')
  const { width, height } = canvas
  let image

  const open = src => new Promise((done, fail) => {
    const next = new Image()
    next.onload = () => done(next)
    next.onerror = () => fail(new Error('Essa foto não abriu. Use uma foto em JPG, PNG ou WebP.'))
    next.src = src
  })
  const draw = (target, w, h) => {
    const scale = Math.max(w / image.naturalWidth, h / image.naturalHeight), part = slide.value / 100
    const across = image.naturalWidth * scale, down = image.naturalHeight * scale
    Object.assign(target, { width: w, height: h })
    const context = target.getContext('2d')
    context.imageSmoothingQuality = 'high'
    context.fillStyle = '#fff'
    context.fillRect(0, 0, w, h)
    context.drawImage(image, (w - across) * part, (h - down) * part, across, down)
  }
  // "720x480" cuts the photo to that shape, "1400" keeps the whole photo with its longest side at 1400
  const make = size => new Promise(done => {
    let [w, h] = size.split('x').map(Number)
    if (!h) {
      const scale = Math.min(1, w / Math.max(image.naturalWidth, image.naturalHeight));
      [w, h] = [Math.round(image.naturalWidth * scale), Math.round(image.naturalHeight * scale)]
    }
    const target = document.createElement('canvas')
    draw(target, w, h)
    // Safari can't write WebP and answers with a heavy PNG instead
    target.toBlob(file => file.type === 'image/webp' ? done(file) : target.toBlob(done, 'image/jpeg', .82), 'image/webp', .8)
  })
  const say = message => {
    error.textContent = message
    error.hidden = !message
  }

  slide.addEventListener('input', () => draw(canvas, width, height))
  pick.addEventListener('change', async () => {
    if (!pick.files.length) return
    say('')
    try {
      image = await open(URL.createObjectURL(pick.files[0]))
      slide.value = 50
      slide.parentElement.hidden = Math.abs(image.naturalWidth / image.naturalHeight - width / height) < .02
      draw(canvas, width, height)
      canvas.hidden = false
      $('img')?.remove()
    } catch (problem) {
      pick.value = ''
      say(problem.message)
    }
  })
  form.addEventListener('submit', async e => {
    e.preventDefault()
    say('')
    button.disabled = true
    button.textContent = 'Salvando…'
    try {
      const files = image ? await Promise.all(form.dataset.sizes.split(' ').map(make)) : []
      const fields = new URLSearchParams(new FormData(form))
      fields.set('sizes', files.map(file => file.size))
      const answer = await fetch(`${form.getAttribute('action')}&${fields}`, { method: 'POST', body: new Blob(files) })
      if (answer.redirected) throw new Error('Sua sessão terminou e nada foi salvo. Entre de novo em outra aba e clique em Salvar aqui.')
      if (!answer.ok) throw new Error(answer.status === 400 ? await answer.text() : 'Não deu para salvar agora. Tente de novo.')
      location.href = form.dataset.back + (fields.get('place') ?? '')
    } catch (problem) {
      say(problem instanceof TypeError ? 'Sem conexão com o servidor. Tente de novo.' : problem.message)
      button.disabled = false
      button.textContent = 'Salvar'
    }
  })
}
