for (const form of document.querySelectorAll('[data-ask]')) {
  form.addEventListener('submit', e => { if (!confirm(form.dataset.ask)) e.preventDefault() })
}
