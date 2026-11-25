import { normalize } from './combobox.js'
import { championIcon, getChampions } from './ddragon.js'
import { escapeHtml } from './ui.js'

// Şampiyon seçme paneli. Seçilen şampiyonun id'sini döndürür; "Kaldır" → null; vazgeçilirse undefined.
export async function openChampionPicker({ current = null, playerName = '' } = {}) {
  let champions
  try {
    champions = await getChampions()
  } catch {
    alert('Şampiyon listesi alınamadı (Data Dragon). İnternet bağlantını kontrol et.')
    return undefined
  }

  return new Promise((resolve) => {
    const dialog = document.createElement('dialog')
    dialog.className = 'modal champ-modal'
    dialog.innerHTML = `
      <div class="panel modal-card">
        <span class="eyebrow">ŞAMPİYON SEÇ${playerName ? ` · ${escapeHtml(playerName.toLocaleUpperCase('tr'))}` : ''}</span>
        <input class="champ-search" type="search" placeholder="Şampiyon ara…" autocomplete="off" spellcheck="false">
        <div class="champ-grid" role="listbox"></div>
        <div class="modal-actions">
          ${current ? '<button class="btn btn-ghost" type="button" data-pick="clear">Şampiyonu kaldır</button>' : ''}
          <button class="btn btn-ghost" type="button" data-pick="cancel">Vazgeç</button>
        </div>
      </div>`
    document.body.append(dialog)
    const grid = dialog.querySelector('.champ-grid')
    const search = dialog.querySelector('.champ-search')
    let result

    function render() {
      const query = normalize(search.value)
      const list = champions.filter((champion) => !query || normalize(champion.name).includes(query) || normalize(champion.id).includes(query))
      grid.innerHTML = list.length
        ? list.map((champion) => `<button type="button" class="champ-option ${champion.id === current ? 'selected' : ''}" data-id="${champion.id}" title="${escapeHtml(champion.name)}">${championIcon(champion.id)}<span>${escapeHtml(champion.name)}</span></button>`).join('')
        : '<p class="admin-empty">Şampiyon bulunamadı.</p>'
    }

    search.addEventListener('input', render)
    // Enter: listedeki ilk şampiyonu seç
    search.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter') return
      event.preventDefault()
      const first = grid.querySelector('[data-id]')
      if (first) { result = first.dataset.id; dialog.close() }
    })
    dialog.addEventListener('click', (event) => {
      if (event.target === dialog) return dialog.close()
      const option = event.target.closest('[data-id]')
      const action = event.target.closest('[data-pick]')?.dataset.pick
      if (option) result = option.dataset.id
      else if (action === 'clear') result = null
      else if (action !== 'cancel') return
      dialog.close()
    })
    dialog.addEventListener('close', () => {
      dialog.remove()
      resolve(result)
    })

    render()
    dialog.showModal()
    search.focus()
  })
}
