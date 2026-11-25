import { championIcon, championName, getChampionLookup } from '../ddragon.js'
import { getKda } from '../stats.js'
import { escapeHtml } from '../ui.js'

// Admin → Maçlar: maç sonu özet metnini yapıştırıp formu otomatik doldurma.
// Satır biçimi: "Şampiyon (Oyuncu Adı): K / D / A (x KDA)" — başlık ve boş satırlar yok sayılır.

// Şampiyon: ilk "(" öncesi · Oyuncu: ilk "(" ile ":" öncesindeki son ")" arası (oyuncu adında parantez olabilir)
const LINE_PATTERN = /^(.*?)\s*\((.*)\)\s*:\s*(\d+)\s*\/\s*(\d+)\s*\/\s*(\d+)/

export function parseTeamText(text) {
  return String(text ?? '')
    .split(/\r?\n/)
    .map((line) => line.trim().match(LINE_PATTERN))
    .filter(Boolean)
    .map(([, championText, playerName, kills, deaths, assists]) => ({
      championText: championText.trim(),
      playerName: playerName.trim(),
      kills: Number(kills),
      deaths: Number(deaths),
      assists: Number(assists),
    }))
}

// Oyuncu adı eşleştirme: büyük/küçük harf, boşluk ve Türkçe karakter farkı önemsiz
const nameKey = (text) => String(text ?? '')
  .toLocaleLowerCase('tr').replace(/ı/g, 'i').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '')

export function quickAddHtml() {
  const team = (key, title) => `
    <div class="quick-team team-${key}">
      <label class="quick-label" for="quick-${key}">${title}</label>
      <textarea id="quick-${key}" data-team="${key}" spellcheck="false" placeholder="BURAYA YAZIN"></textarea>
      <div class="quick-preview" data-preview="${key}"></div>
    </div>`
  return `
    <section class="panel admin-card quick-card" id="quick-add">
      <span class="eyebrow">HIZLI MAÇ EKLE</span>
      <h2>Metinden maç ekle</h2>
      <div class="quick-grid">${team('blue', 'Mavi Takım')}${team('red', 'Kırmızı Takım')}</div>
      <div class="match-form-actions">
        <button class="btn btn-ghost" type="button" data-quick="clear">Temizle</button>
        <button class="btn btn-primary" type="button" data-quick="apply">Forma aktar</button>
      </div>
    </section>`
}

// options: admin maç formunun oyuncu seçenekleri ([{ id, label }]) · form: mountMatchForm API'si
export function mountQuickAdd(main, helpers, { options, form }) {
  const root = main.querySelector('#quick-add')
  let lookup = () => null
  getChampionLookup().then((fn) => { lookup = fn; render() }).catch(() => {})

  // Metni oku, şampiyon ve oyuncuları eşleştir. Oyuncu önce oyun içi adıyla, yoksa nick'iyle bulunur.
  function resolve(key) {
    const players = new Map(options.map((option) => [nameKey(option.label), option]))
    for (const option of options) if (option.ingameName) players.set(nameKey(option.ingameName), option)
    return parseTeamText(root.querySelector(`textarea[data-team="${key}"]`).value).map((row) => {
      const player = players.get(nameKey(row.playerName))
      return { ...row, playerId: player?.id ?? null, playerLabel: player?.label ?? null, champion: lookup(row.championText) }
    })
  }

  function previewHtml(rows) {
    if (!rows.length) return ''
    const unknown = rows.filter((row) => !row.playerId).length
    return `
      <div class="quick-summary ${rows.length === 5 && !unknown ? 'ok' : 'warn'}">${rows.length} / 5 oyuncu${unknown ? ` · ${unknown} oyuncu sistemde bulunamadı` : ''}${rows.length > 5 ? ' · ilk 5 satır alınır' : ''}</div>
      ${rows.map((row) => `
        <div class="quick-row ${row.playerId ? '' : 'unknown'}">
          ${row.champion ? championIcon(row.champion) : '<span class="champ-icon champ-icon-text" title="Şampiyon tanınmadı">?</span>'}
          <span class="quick-champ">${escapeHtml(row.champion ? championName(row.champion) : row.championText || '—')}</span>
          <span class="quick-player" title="${row.playerId ? 'Sistemdeki oyuncu' : 'Bu isimde oyuncu yok: oyuncunun "Oyun içi adı"na ekle ya da formda listeden seç'}">${row.playerId ? '✓' : '✗'} ${escapeHtml(row.playerLabel ?? row.playerName)}${row.playerId && nameKey(row.playerLabel) !== nameKey(row.playerName) ? ` <small>(${escapeHtml(row.playerName)})</small>` : ''}</span>
          <span class="quick-kda">${row.kills} / ${row.deaths} / ${row.assists} <small>${getKda(row).toFixed(2)}</small></span>
        </div>`).join('')}`
  }

  function render() {
    for (const key of ['blue', 'red']) root.querySelector(`[data-preview="${key}"]`).innerHTML = previewHtml(resolve(key))
  }

  root.addEventListener('input', render)
  root.addEventListener('click', (event) => {
    const action = event.target.closest('[data-quick]')?.dataset.quick
    if (action === 'clear') {
      root.querySelectorAll('textarea').forEach((area) => { area.value = '' })
      render()
    }
    if (action === 'apply') {
      const teams = { blue: resolve('blue'), red: resolve('red') }
      if (!teams.blue.length || !teams.red.length) return helpers.showFlash('İki takımın da oyuncu satırlarını yapıştır. Biçim: Şampiyon (Oyuncu): K / D / A')
      form.loadQuick(teams)
      const unknown = [...teams.blue, ...teams.red].filter((row) => !row.playerId).length
      const missing = [teams.blue, teams.red].some((rows) => rows.length < 5)
      helpers.showFlash(unknown || missing
        ? `Forma aktarıldı. ${unknown ? `${unknown} oyuncu sistemde bulunamadı (kırmızı kutular): listeden seç ya da "+ oyuncuyu ekle". ` : ''}${missing ? 'Bir takımda 5\'ten az satır var, eksikleri formda tamamla. ' : ''}Kazanan takımı seçip kaydet.`
        : 'Forma aktarıldı. Kazanan takımı seçip kontrol et ve "Maçı kaydet"e bas.', unknown || missing ? 'error' : 'success')
    }
  })
}
