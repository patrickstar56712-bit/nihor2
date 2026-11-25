import { toSquareAvatar } from './image.js'
import { escapeHtml, initials } from './ui.js'

export function avatarPicker(player = {}) {
  const preview = player.avatarUrl
    ? `<img src="${escapeHtml(player.avatarUrl)}" alt="">`
    : `<span>${escapeHtml(player.gameName ? initials(player.gameName) : '+')}</span>`
  return `
    <label class="avatar-picker" title="Profil resmi seç">
      <input type="file" name="avatar" accept="image/png,image/jpeg,image/webp" hidden>
      <span class="avatar avatar-picker-preview">${preview}</span>
      <small>${player.avatarUrl ? 'Resmi değiştir' : 'Resim seç'}</small>
    </label>`
}

// ingame: oyun içi ad alanı da gösterilsin (sadece admin formlarında)
export function playerFields(player = {}, { ingame = false } = {}) {
  return `
    <label class="field"><span>Nick</span><input name="gameName" maxlength="32" required value="${escapeHtml(player.gameName ?? '')}"></label>
    <label class="field"><span>Tag <small>(boş bırakılırsa TR1)</small></span><input name="tag" maxlength="11" placeholder="TR1" value="${escapeHtml(player.tag ?? 'TR1')}"></label>
    ${ingame ? `<label class="field field-ingame"><span>Oyun içi adı <small>(metinden maç eklerken bu adla eşleşir)</small></span><input name="ingameName" maxlength="32" value="${escapeHtml(player.ingameName ?? '')}"></label>` : ''}`
}

// Seçilen resmi kare kırpıp önizler; yüklenecek blob'u form üzerinde saklar (form.avatarBlob).
export function bindAvatarPicker(form, onError) {
  const input = form.querySelector('input[name="avatar"]')
  input.addEventListener('change', async () => {
    const file = input.files[0]
    if (!file) return
    try {
      form.avatarBlob = await toSquareAvatar(file)
      form.removeAvatar = false
      form.querySelector('.avatar-picker-preview').innerHTML = `<img src="${URL.createObjectURL(form.avatarBlob)}" alt="">`
      form.querySelector('.avatar-picker small').textContent = 'Resmi değiştir'
    } catch (error) {
      onError(error.message)
    }
    input.value = ''
  })
}

export function avatarFileName(blob) {
  return blob.type === 'image/webp' ? 'avatar.webp' : 'avatar.png'
}
