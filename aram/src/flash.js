import { escapeHtml } from './ui.js'

// Sayfa yeniden çizildikten sonra gösterilecek bildirim (ör. "Maç oluşturuldu").
let pendingFlash = null

export function queueFlash(message, kind = 'success') {
  pendingFlash = { message, kind }
}

export function flashHtml() {
  if (!pendingFlash) return '<div class="flash" hidden></div>'
  const { message, kind } = pendingFlash
  pendingFlash = null
  return `<div class="flash ${kind}">${escapeHtml(message)}</div>`
}

export function showFlash(main, message, kind = 'error') {
  const flash = main.querySelector('.flash')
  flash.className = `flash ${kind}`
  flash.textContent = message
  flash.hidden = false
  flash.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
}

// Form işlemleri için ortak yardımcılar: busy (çift gönderimi engeller), fail (hata gösterir), done (bildirimle yeniler).
export function formHelpers(main, refresh, { onAuthError } = {}) {
  const fail = (error) => {
    if (onAuthError && onAuthError(error)) return
    showFlash(main, error.message ?? String(error))
  }
  const done = (message) => {
    queueFlash(message)
    refresh()
  }
  const busy = async (form, task) => {
    const buttons = form.querySelectorAll('button')
    buttons.forEach((button) => { button.disabled = true })
    try {
      await task()
    } catch (error) {
      buttons.forEach((button) => { button.disabled = false })
      fail(error)
    }
  }
  return { fail, done, busy, showFlash: (message, kind) => showFlash(main, message, kind) }
}
