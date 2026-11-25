import { sendJson, uploadFile } from './api.js'
import { avatarFileName, avatarPicker, bindAvatarPicker, playerFields } from './avatar-picker.js'

// Öneri kutusu seçeneği
export function playerOption(player) {
  return { id: player.id, label: player.gameName, hint: player.tag ? `#${player.tag}` : '', ingameName: player.ingameName ?? null }
}

// Öneri kutularının onCreate'i: paneli açar, eklenen oyuncuyu ortak seçenek listesine ekler, id'sini döndürür.
export function createPlayerHandler(options) {
  return async (name) => {
    const player = await openPlayerModal({ name })
    if (!player) return null
    options.push(playerOption(player))
    return player.id
  }
}

// "Oyuncu ekle" paneli. Eklenen oyuncuyu ({ id, gameName, tag, avatarUrl }) döndürür; vazgeçilirse null.
export function openPlayerModal({ name = '' } = {}) {
  return new Promise((resolve) => {
    const dialog = document.createElement('dialog')
    dialog.className = 'modal'
    dialog.innerHTML = `
      <form class="panel modal-card" method="dialog" novalidate>
        <span class="eyebrow">YENİ OYUNCU</span>
        <h2>Oyuncu ekle</h2>
        ${avatarPicker()}
        ${playerFields({ gameName: name })}
        <p class="form-error" hidden></p>
        <div class="modal-actions">
          <button class="btn btn-ghost" type="button" data-modal="cancel">Vazgeç</button>
          <button class="btn btn-primary" type="submit">Oyuncuyu ekle</button>
        </div>
      </form>`
    document.body.append(dialog)

    const form = dialog.querySelector('form')
    const error = form.querySelector('.form-error')
    const showError = (message) => {
      error.textContent = message
      error.hidden = false
    }
    let result = null

    bindAvatarPicker(form, showError)
    dialog.addEventListener('close', () => {
      dialog.remove()
      resolve(result)
    })
    form.querySelector('[data-modal="cancel"]').addEventListener('click', () => dialog.close())
    // Arka plana tıklayınca kapansın
    dialog.addEventListener('click', (event) => { if (event.target === dialog) dialog.close() })

    form.addEventListener('submit', async (event) => {
      event.preventDefault()
      const buttons = form.querySelectorAll('button')
      buttons.forEach((button) => { button.disabled = true })
      error.hidden = true
      try {
        if (!form.gameName.value.trim()) throw new Error('Oyundaki adı boş olamaz.')
        const avatarUrl = form.avatarBlob
          ? (await uploadFile('/api/upload?folder=avatars', form.avatarBlob, avatarFileName(form.avatarBlob))).url
          : null
        result = await sendJson('POST', '/api/players', { gameName: form.gameName.value, tag: form.tag.value, avatarUrl })
        dialog.close()
      } catch (err) {
        showError(err.message)
        buttons.forEach((button) => { button.disabled = false })
      }
    })

    dialog.showModal()
    form.gameName.focus()
    form.gameName.select()
  })
}
