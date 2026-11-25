import { createCombobox } from '../combobox.js'
import { createPlayerHandler } from '../player-modal.js'
import { drawBalancedTeams, drawTeams } from '../shuffle.js'
import { escapeHtml } from '../ui.js'

const PLAYER_COUNT = 10

function slotHtml(index) {
  return `
    <div class="draw-slot">
      <span class="draw-slot-no">${index + 1}</span>
      <div class="combo">
        <input autocomplete="off" spellcheck="false" placeholder="Oyuncu adı yaz…" role="combobox" aria-expanded="false" aria-autocomplete="list" aria-label="${index + 1}. oyuncu">
        <ul class="combo-list" role="listbox" hidden></ul>
      </div>
    </div>`
}

export function drawHtml() {
  return `
    <section class="panel admin-card draw-card" id="draw">
      <span class="eyebrow">ADIM 1 · OYUNCULAR</span>
      <h2>Kura için 10 oyuncu seç</h2>
      <p class="draw-intro">İsmini yazarak seç; listede yoksa "+ oyuncuyu ekle" ile resmiyle birlikte ekleyebilirsin. Sonra takımları rastgele ya da KDA'ya göre dengeli böl.</p>
      <div class="draw-slots">${Array.from({ length: PLAYER_COUNT }, (_, index) => slotHtml(index)).join('')}</div>
      <div class="draw-actions">
        <span class="draw-count" data-role="count">0 / ${PLAYER_COUNT} oyuncu seçildi</span>
        <button class="btn btn-ghost" type="button" data-draw="clear">Temizle</button>
        <button class="btn btn-ghost draw-go" type="button" data-draw="random" disabled>🎲 Rastgele oluştur</button>
        <button class="btn btn-primary draw-go" type="button" data-draw="balanced" disabled>⚖️ KDA'ya göre dengeli</button>
      </div>
      <div class="draw-result" data-role="result" hidden></div>
    </section>`
}

// options: ortak öneri listesi · kdaOf(id): oyuncunun KDA'sı (maçı yoksa ortalama) · onDraw({ blue, red })
export function mountDraw(main, { options, kdaOf, onDraw }) {
  const root = main.querySelector('#draw')
  const onCreate = createPlayerHandler(options)
  const labelOf = (id) => options.find((option) => option.id === id)?.label ?? '?'

  const combos = [...root.querySelectorAll('.draw-slot .combo')].map((slot, index, all) => createCombobox(slot, {
    options: () => options,
    isTaken: (id) => combos.some((combo, other) => other !== index && combo.value === id),
    onChange: update,
    onCreate,
  }))
  const selected = () => combos.map((combo) => combo.value).filter(Boolean)

  function update() {
    const count = selected().length
    const counter = root.querySelector('[data-role="count"]')
    counter.textContent = `${count} / ${PLAYER_COUNT} oyuncu seçildi`
    counter.classList.toggle('ready', count === PLAYER_COUNT)
    root.querySelectorAll('.draw-go').forEach((button) => { button.disabled = count !== PLAYER_COUNT })
  }

  function showResult(teams, kind) {
    const average = (ids) => (ids.reduce((sum, id) => sum + kdaOf(id), 0) / ids.length).toFixed(2)
    const names = (ids) => ids.map((id) => `<span>${escapeHtml(labelOf(id))}</span>`).join('')
    const result = root.querySelector('[data-role="result"]')
    result.innerHTML = `
      <span class="eyebrow">SON KURA · ${kind === 'balanced' ? 'KDA\'YA GÖRE DENGELİ' : 'RASTGELE'}</span>
      <div class="team-row team-blue"><span class="team-label">Mavi</span>${names(teams.blue)}<small class="draw-avg">ort. KDA ${average(teams.blue)}</small></div>
      <div class="team-row team-red"><span class="team-label">Kırmızı</span>${names(teams.red)}<small class="draw-avg">ort. KDA ${average(teams.red)}</small></div>
      <button class="btn btn-ghost btn-small" type="button" data-draw="${kind}">Tekrar karıştır</button>`
    result.hidden = false
  }

  function clear() {
    combos.forEach((combo) => combo.set(null))
    root.querySelector('[data-role="result"]').hidden = true
    update()
  }

  root.addEventListener('click', (event) => {
    const action = event.target.closest('[data-draw]')?.dataset.draw
    if (action === 'clear') {
      clear()
    } else if (action === 'random' || action === 'balanced') {
      if (selected().length !== PLAYER_COUNT) return
      const teams = action === 'balanced' ? drawBalancedTeams(selected(), kdaOf) : drawTeams(selected())
      if (onDraw(teams) === false) return // kullanıcı formdaki verinin üzerine yazmayı reddetti
      showResult(teams, action)
    }
  })

  update()
  return {
    clear,
    // Kayıtlı gruptan oyuncuları geri yükler
    setPlayers(ids) {
      ids.forEach((id, index) => combos[index]?.set(id))
      update()
    },
  }
}
