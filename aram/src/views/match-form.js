import { getJson, sendJson, uploadFile } from '../api.js'
import { openChampionPicker } from '../champion-picker.js'
import { createCombobox } from '../combobox.js'
import { championIcon, championName, getItemPool, itemIcon } from '../ddragon.js'
import { compressImage } from '../image.js'
import { TEAMS, TEAM_SIZE, formatMatchDate } from '../match.js'
import { createPlayerHandler } from '../player-modal.js'
import { randomKit } from '../shuffle.js'
import { getKda } from '../stats.js'

// Modlar:
//  public → herkes (Normal Kura / Eşya Kurası sayfaları): bir grup birden çok maç oynar.
//           "Maçı gönder" maçı onaya yollar, takımlar kalır; "Grubu kapat" grubu bitirir. Skorlar isteğe bağlı.
//  admin  → moderatör: her şey zorunlu; yeni maç, düzenleme ve bekleyen maçı onaylama.
// items: true → her oyuncuya rastgele ARAM eşya seti (Rastgele Eşya Kurası).
const TEXT = {
  public: {
    eyebrow: 'MAÇ BİLGİLERİ',
    title: 'Maç bilgileri',
    hint: 'Takımlar sabit kalır. Her maç bitince istersen K/D/A, kazanan, şampiyon ve ekran görüntüsünü gir ve "Maçı gönder"e bas: maç onaya gider, aynı takımlarla sıradaki maça geçilir. Oyun bitince "Grubu kapat".',
    submit: 'Maçı gönder · sıradaki maç',
  },
  admin: {
    eyebrow: 'YENİ MAÇ',
    title: 'Maç sonucu gir',
    hint: 'Skorlar takımların toplam kill\'inden otomatik hesaplanır. MVP, maçtaki en yüksek KDA\'lı oyuncuya otomatik atanır; ★\'a tıklayarak değiştirebilirsin.',
    submit: 'Maçı kaydet',
  },
}

// 10 satır: 0-4 mavi, 5-9 kırmızı
const LINE_TEAMS = TEAMS.flatMap((team) => Array(TEAM_SIZE).fill(team.key))
const LINE_COUNT = LINE_TEAMS.length
// Eşya kurası: her oyuncu bir maç için eşyalarını en fazla bu kadar yeniden atabilir
const REROLLS_PER_MATCH = 2

// type="date" alanı için yerel tarih "YYYY-MM-DD"
function todayLocal() {
  const date = new Date()
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset())
  return date.toISOString().slice(0, 10)
}

function lineHtml(index, items) {
  return `
    <div class="match-line-wrap" data-line="${index}">
      <div class="match-line">
        <div class="combo">
          <input name="player" autocomplete="off" spellcheck="false" placeholder="Oyuncu adı yaz…" role="combobox" aria-expanded="false" aria-autocomplete="list" aria-label="${(index % TEAM_SIZE) + 1}. oyuncu">
          <ul class="combo-list" role="listbox" hidden></ul>
        </div>
        <input name="kills" type="number" min="0" max="99" inputmode="numeric" placeholder="K" aria-label="Kill">
        <input name="deaths" type="number" min="0" max="99" inputmode="numeric" placeholder="D" aria-label="Ölüm">
        <input name="assists" type="number" min="0" max="99" inputmode="numeric" placeholder="A" aria-label="Asist">
        <span class="line-kda">—</span>
        <label class="mvp-pick" title="Maçın en iyi oyuncusu"><input type="radio" name="mvp" value="${index}"><span>★</span></label>
      </div>
      <div class="line-extra">
        <button class="champ-button" type="button" data-action="pick-champion" title="Oynadığı şampiyonu seç"><span class="champ-slot">+</span><span class="champ-label">Şampiyon seç</span></button>
        ${items ? '<div class="kit" data-role="kit"></div><button class="kit-reroll" type="button" data-action="reroll-kit" title="Eşyaları yeniden at (bu maç için 2 hak)">🎲<small data-role="rerolls"></small></button>' : ''}
      </div>
    </div>`
}

function teamPanelHtml(team, offset, items) {
  return `
    <section class="team-panel team-${team.key}" data-team="${team.key}">
      <header class="team-panel-head">
        <strong>${team.name}</strong>
        <span class="team-win" hidden>KAZANDI</span>
        <span class="team-score" title="Takımın toplam kill'i"><small>SKOR</small><b data-role="score">0</b></span>
      </header>
      <div class="match-lines-head"><span>OYUNCU</span><span>K</span><span>D</span><span>A</span><span>KDA</span><span>MVP</span></div>
      ${Array.from({ length: TEAM_SIZE }, (_, index) => lineHtml(offset + index, items)).join('')}
    </section>`
}

export function matchFormHtml(mode, { items = false } = {}) {
  const text = TEXT[mode]
  const isPublic = mode === 'public'
  return `
    <form class="panel admin-card match-form ${items ? 'with-items' : ''}" id="match-form" novalidate>
      <span class="eyebrow" data-role="form-eyebrow">${text.eyebrow}</span>
      <h2 data-role="form-title">${text.title}</h2>
      <div class="match-meta">
        <label class="field"><span>Tarih</span><input type="date" name="playedAt" required></label>
        <div class="field"><span>Kazanan takım${isPublic ? ' <small>(isteğe bağlı)</small>' : ''}</span>
          <div class="segmented team-picker">
            <label><input type="radio" name="winningTeam" value="blue"><span>Mavi</span></label>
            <label><input type="radio" name="winningTeam" value="red"><span>Kırmızı</span></label>
          </div>
        </div>
      </div>
      ${items ? `<div class="kit-bar"><span>Her oyuncuya 1 bot + 5 rastgele eşya. Her oyuncunun bu maç için ${REROLLS_PER_MATCH} zar hakkı var (🎲); yeni maçta haklar yenilenir.</span></div>` : ''}
      <div class="teams">${TEAMS.map((team, index) => teamPanelHtml(team, index * TEAM_SIZE, items)).join('')}</div>
      <p class="match-hint">${text.hint}</p>
      <div class="shot-picker">
        <label class="btn btn-ghost btn-small"><input type="file" name="screenshot" accept="image/png,image/jpeg,image/webp" hidden>Maç ekran görüntüsü seç <small>(isteğe bağlı)</small></label>
        <a class="shot-preview" target="_blank" rel="noopener" hidden><img alt="Maç ekran görüntüsü"></a>
        <button class="btn btn-ghost btn-small" type="button" data-action="match-remove-shot" hidden>Resmi kaldır</button>
      </div>
      <div class="match-form-actions">
        ${isPublic ? '<button class="btn btn-danger" type="button" data-action="group-close">Grubu kapat</button>' : '<button class="btn btn-danger" type="button" data-action="match-reject" hidden>Reddet</button><button class="btn btn-ghost" type="button" data-action="match-cancel" hidden>İptal</button>'}
        <button class="btn btn-primary" type="submit" data-role="submit">${text.submit}</button>
      </div>
    </form>`
}

// options: ortak, değiştirilebilir öneri listesi ([{ id, label, hint }]); "Oyuncu ekle" ile eklenenler de buraya girer.
// helpers: { showFlash, done, fail, busy } (src/flash.js formHelpers)
// storageKey (public): grup (takımlar + gönderilen maç sayısı) bu tarayıcıda saklanır, sayfa yenilense de kaybolmaz.
export function mountMatchForm(main, helpers, { mode, options, items = false, storageKey = null, onReject, onGroupClosed }) {
  const text = TEXT[mode]
  const form = main.querySelector('#match-form')
  const wraps = [...form.querySelectorAll('.match-line-wrap')]
  const lines = wraps.map((wrap) => wrap.querySelector('.match-line'))
  const state = {
    editingId: null, pendingId: null, mvpTouched: false, shotBlob: null, shotUrl: null, extraOptions: [],
    champions: Array(LINE_COUNT).fill(null), kits: Array(LINE_COUNT).fill(null), sent: 0,
    rerolls: Array(LINE_COUNT).fill(REROLLS_PER_MATCH),
  }
  const allOptions = () => [...options, ...state.extraOptions]
  const onCreate = createPlayerHandler(options)
  const labelOf = (id) => allOptions().find((option) => option.id === id)?.label ?? ''

  const combos = lines.map((line, index) => createCombobox(line.querySelector('.combo'), {
    options: allOptions,
    isTaken: (id) => combos.some((combo, other) => other !== index && combo.value === id),
    onChange: () => { updateDerived(); saveGroup() },
    onCreate,
  }))

  const field = (line, name) => line.querySelector(`[name="${name}"]`)
  const stat = (line, name) => field(line, name).value
  const setText = (role, value) => { form.querySelector(`[data-role="${role}"]`).textContent = value }
  const toggleAction = (action, visible) => {
    const button = form.querySelector(`[data-action="${action}"]`)
    if (button) button.hidden = !visible
  }
  const hasStats = () => lines.some((line) => ['kills', 'deaths', 'assists'].some((name) => stat(line, name) !== ''))

  // ---------- Şampiyon ve eşya gösterimi ----------

  function renderChampion(index) {
    const id = state.champions[index]
    const button = wraps[index].querySelector('.champ-button')
    button.classList.toggle('chosen', Boolean(id))
    button.querySelector('.champ-slot').innerHTML = id ? championIcon(id) : '+'
    button.querySelector('.champ-label').textContent = id ? championName(id) : 'Şampiyon seç'
  }

  function renderKit(index) {
    const kit = wraps[index].querySelector('[data-role="kit"]')
    if (!kit) return
    kit.innerHTML = state.kits[index] ? state.kits[index].map(itemIcon).join('') : '<span class="kit-empty">Kuradan sonra eşyalar dağıtılır</span>'
    const left = state.rerolls[index]
    const button = wraps[index].querySelector('[data-action="reroll-kit"]')
    button.querySelector('[data-role="rerolls"]').textContent = left
    button.disabled = !state.kits[index] || left <= 0
    button.title = left > 0 ? `Eşyaları yeniden at (bu maç için ${left} hak kaldı)` : 'Bu maç için zar hakkı bitti'
  }

  // Yeni maç: herkesin zar hakkı yenilenir
  function resetRerolls() {
    state.rerolls.fill(REROLLS_PER_MATCH)
  }

  // Bir maçtaki tüm oyunculara (veya tek oyuncuya) eşya dağıtır; aynı eşya mümkün olduğunca iki kişiye çıkmaz.
  // only === null → yeni maç: herkese eşya dağıtılır ve zar hakları yenilenir.
  // only === oyuncu sırası → o oyuncunun bir zar hakkı kullanılır.
  async function rollKits(only = null) {
    if (!items) return
    if (only !== null) {
      if (state.rerolls[only] <= 0) return
      state.rerolls[only] -= 1
    } else {
      resetRerolls()
    }
    let pool
    try {
      // Admin panelinden "istenmeyen" işaretlenen eşyalar dağıtılmaz.
      const excluded = await getJson('/api/excluded-items').catch(() => ({ ids: [] }))
      pool = await getItemPool(excluded.ids)
      if (!pool.boots.length && !pool.legendary.length) throw new Error('Dağıtılacak eşya kalmadı: hepsi "istenmeyen" olarak işaretlenmiş.')
    } catch (error) {
      if (only !== null) state.rerolls[only] += 1 // dağıtılamadıysa hak yanmasın
      return helpers.showFlash(error.message.startsWith('Dağıtılacak') ? error.message : 'Eşya listesi alınamadı (Data Dragon). İnternet bağlantını kontrol et.')
    }
    const indexes = only === null ? [...Array(LINE_COUNT).keys()] : [only]
    for (const index of indexes) {
      const used = new Set(state.kits.flatMap((kit, other) => (other !== index && kit ? kit.map((item) => item.id) : [])))
      state.kits[index] = randomKit(pool, 5, used)
    }
    wraps.forEach((_, index) => renderKit(index))
    saveGroup()
  }

  // ---------- Grup (seri maç) kaydı ----------

  function saveGroup() {
    if (!storageKey) return
    const ids = combos.map((combo) => combo.value)
    try {
      // Eşyalar ve kalan zar hakları da saklanır: sayfayı yenileyip yeni eşya almak mümkün olmasın.
      if (ids.some(Boolean)) localStorage.setItem(storageKey, JSON.stringify({ ids, sent: state.sent, kits: items ? state.kits : undefined, rerolls: items ? state.rerolls : undefined }))
      else localStorage.removeItem(storageKey)
    } catch { /* gizli sekme vb. — saklanamazsa sorun değil */ }
  }

  function updateGroupTitle() {
    if (mode !== 'public') return
    const inGroup = combos.some((combo) => combo.value)
    setText('form-eyebrow', inGroup ? `GRUP · ${state.sent + 1}. MAÇ${state.sent ? ` · ${state.sent} maç onaya gönderildi` : ''}` : text.eyebrow)
  }

  // ---------- Hesaplamalar ----------

  // Satır KDA'ları, takım skorları (toplam kill), kazanan rozeti ve otomatik MVP önerisi.
  function updateDerived() {
    const scores = { blue: 0, red: 0 }
    let best = null
    lines.forEach((line, index) => {
      const values = { kills: Number(stat(line, 'kills')) || 0, deaths: Number(stat(line, 'deaths')) || 0, assists: Number(stat(line, 'assists')) || 0 }
      const filled = ['kills', 'deaths', 'assists'].some((name) => stat(line, name) !== '')
      const kda = getKda(values)
      scores[LINE_TEAMS[index]] += values.kills
      line.querySelector('.line-kda').textContent = filled ? kda.toFixed(2) : '—'
      if (combos[index].value && filled && (!best || kda > best.kda)) best = { index, kda }
    })
    const winner = form.querySelector('[name="winningTeam"]:checked')?.value
    form.querySelectorAll('.team-panel').forEach((panel) => {
      panel.querySelector('[data-role="score"]').textContent = scores[panel.dataset.team]
      panel.querySelector('.team-win').hidden = panel.dataset.team !== winner
      panel.classList.toggle('is-winner', panel.dataset.team === winner)
    })
    if (!state.mvpTouched && best) field(lines[best.index], 'mvp').checked = true
    updateGroupTitle()
  }

  // Maç sonucu alanlarını sıfırlar (K/D/A, kazanan, MVP, resim, şampiyonlar); oyuncular yerinde kalır.
  function clearResult() {
    lines.forEach((line) => ['kills', 'deaths', 'assists'].forEach((name) => { field(line, name).value = '' }))
    form.querySelectorAll('[name="winningTeam"], [name="mvp"]').forEach((input) => { input.checked = false })
    Object.assign(state, { mvpTouched: false, shotBlob: null, shotUrl: null })
    state.champions.fill(null)
    state.champions.forEach((_, index) => renderChampion(index))
    form.playedAt.value = todayLocal()
    setShotPreview(null)
    updateDerived()
  }

  function reset() {
    form.reset()
    Object.assign(state, { editingId: null, pendingId: null, mvpTouched: false, shotBlob: null, shotUrl: null, extraOptions: [], sent: 0 })
    state.champions.fill(null)
    state.kits.fill(null)
    resetRerolls()
    combos.forEach((combo) => combo.set(null))
    wraps.forEach((_, index) => { renderChampion(index); renderKit(index) })
    form.playedAt.value = todayLocal()
    setText('form-eyebrow', text.eyebrow)
    setText('form-title', text.title)
    setText('submit', text.submit)
    toggleAction('match-cancel', false)
    toggleAction('match-reject', false)
    setShotPreview(null)
    updateDerived()
  }

  function setShotPreview(src) {
    const preview = form.querySelector('.shot-preview')
    preview.hidden = !src
    preview.href = src ?? ''
    preview.querySelector('img').src = src ?? ''
    toggleAction('match-remove-shot', Boolean(src))
  }

  // Maçı forma doldurur. Bekleyen maçlarda K/D/A, kazanan, MVP ve şampiyon boş olabilir.
  function fill(match, { pendingId = null } = {}) {
    reset()
    Object.assign(state, { editingId: pendingId ? null : match.id, pendingId, mvpTouched: Boolean(match.mvpPlayerId), shotUrl: match.screenshotUrl })
    state.extraOptions = match.players
      .filter((player) => !options.some((option) => option.id === player.playerId))
      .map((player) => ({ id: player.playerId, label: player.gameName, hint: '(pasif)' }))
    form.playedAt.value = String(match.playedAt).slice(0, 10)
    if (match.winningTeam) form.querySelector(`[name="winningTeam"][value="${match.winningTeam}"]`).checked = true
    TEAMS.forEach((team, teamIndex) => {
      match.players.filter((player) => player.team === team.key).slice(0, TEAM_SIZE).forEach((player, position) => {
        const index = teamIndex * TEAM_SIZE + position
        const line = lines[index]
        combos[index].set(player.playerId)
        field(line, 'kills').value = player.kills ?? ''
        field(line, 'deaths').value = player.deaths ?? ''
        field(line, 'assists').value = player.assists ?? ''
        field(line, 'mvp').checked = player.playerId === match.mvpPlayerId
        state.champions[index] = player.champion ?? null
        renderChampion(index)
      })
    })
    if (pendingId) {
      setText('form-eyebrow', `ONAY BEKLEYEN MAÇ · ${formatMatchDate(match.playedAt)}`)
      setText('form-title', 'Kontrol et ve onayla')
      setText('submit', 'Onayla ve kaydet')
      toggleAction('match-reject', true)
    } else {
      setText('form-eyebrow', `MAÇ DÜZENLENİYOR · ${formatMatchDate(match.playedAt)}`)
      setText('form-title', 'Maçı düzenle')
    }
    toggleAction('match-cancel', true)
    setShotPreview(match.screenshotUrl)
    updateDerived()
    form.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  // Kuradan gelen takımları yerleştirir (yeni grup başlar); K/D/A ve kazanan maç bitince girilir.
  function loadTeams({ blue, red }, { sent = 0 } = {}) {
    if (hasStats() && !confirm('Maç formunda girilmiş K/D/A değerleri var. Kura sonucu bunların üzerine yazılsın mı?')) return false
    reset()
    state.sent = sent
    ;[...blue, ...red].forEach((id, index) => combos[index].set(id))
    setText('form-title', mode === 'public' ? 'Takımlar' : 'Kura takımları')
    updateDerived()
    saveGroup()
    rollKits()
    return true
  }

  // Hızlı ekleme: metinden okunan satırları forma yerleştirir (yeni maç).
  // teams: { blue: [satır], red: [satır] } · satır: { playerId|null, playerName, champion|null, kills, deaths, assists }
  function loadQuick(teams) {
    reset()
    TEAMS.forEach((team, teamIndex) => {
      teams[team.key].slice(0, TEAM_SIZE).forEach((row, position) => {
        const index = teamIndex * TEAM_SIZE + position
        const line = lines[index]
        // Oyuncu bulunduysa seçilir; bulunamadıysa adı kutuya yazılır (kırmızı) → listeden seç ya da "+ oyuncuyu ekle"
        if (row.playerId) combos[index].set(row.playerId)
        else combos[index].setText(row.playerName)
        field(line, 'kills').value = row.kills
        field(line, 'deaths').value = row.deaths
        field(line, 'assists').value = row.assists
        state.champions[index] = row.champion
        renderChampion(index)
      })
    })
    setText('form-eyebrow', 'HIZLI EKLEME · KONTROL ET')
    setText('form-title', 'Maç sonucu gir')
    toggleAction('match-cancel', true)
    updateDerived()
    form.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  // strict: admin (her şey zorunlu). Değilse K/D/A, kazanan, MVP ve şampiyon boş bırakılabilir.
  function read(strict) {
    const num = (value) => (value === '' ? null : Number(value))
    if (!form.playedAt.value) throw new Error('Maçın tarihini gir.')
    const winningTeam = form.querySelector('[name="winningTeam"]:checked')?.value ?? null
    if (strict && !winningTeam) throw new Error('Kazanan takımı seç.')

    const team = lines.map((line, index) => ({
      playerId: combos[index].value,
      team: LINE_TEAMS[index],
      champion: state.champions[index],
      kills: num(stat(line, 'kills')),
      deaths: num(stat(line, 'deaths')),
      assists: num(stat(line, 'assists')),
    }))
    const missing = team.findIndex((line) => !line.playerId)
    if (missing !== -1) {
      const teamName = TEAMS.find((item) => item.key === team[missing].team).name
      throw new Error(`${teamName} için ${(missing % TEAM_SIZE) + 1}. oyuncuyu listeden seç.`)
    }
    if (new Set(team.map((line) => line.playerId)).size !== team.length) throw new Error('Aynı oyuncu iki kez seçilmiş.')
    for (const line of team) {
      const values = [line.kills, line.deaths, line.assists]
      const filled = values.filter((value) => value !== null).length
      if (values.some((value) => value !== null && !Number.isInteger(value))) throw new Error('K / D / A tam sayı olmalı.')
      if (strict && filled !== 3) throw new Error('Her oyuncunun K / D / A değerlerini gir (0 olabilir).')
      if (filled !== 0 && filled !== 3) throw new Error(`${labelOf(line.playerId)}: K / D / A değerlerini ya üçünü birden gir ya da hiç girme.`)
    }
    const mvpIndex = form.querySelector('[name="mvp"]:checked')?.value
    if (strict && mvpIndex === undefined) throw new Error('Maçın MVP\'sini seç.')

    return { playedAt: form.playedAt.value, winningTeam, mvpPlayerId: mvpIndex === undefined ? null : team[Number(mvpIndex)].playerId, players: team }
  }

  async function uploadShot() {
    if (!state.shotBlob) return state.shotUrl
    const path = mode === 'admin' ? '/api/admin/upload?folder=matches' : '/api/upload?folder=matches'
    const { url } = await uploadFile(path, state.shotBlob, state.shotBlob.type === 'image/webp' ? 'match.webp' : 'match.png')
    return url
  }

  // Herkese açık: maçı onaya gönderir.
  async function sendPending() {
    const payload = read(false)
    await sendJson('POST', '/api/pending-matches', { ...payload, screenshotUrl: await uploadShot() })
    state.sent += 1
  }

  form.addEventListener('input', updateDerived)
  // Sayı kutusunun üzerinde fare tekerleği çevrilince değer yanlışlıkla değişmesin.
  form.addEventListener('wheel', (event) => {
    if (event.target.type === 'number' && event.target === document.activeElement) event.target.blur()
  }, { passive: true })
  form.addEventListener('change', (event) => {
    if (event.target.name === 'mvp') state.mvpTouched = true
    if (event.target.name === 'winningTeam') updateDerived()
  })

  form.querySelector('[name="screenshot"]').addEventListener('change', async (event) => {
    const file = event.target.files[0]
    event.target.value = ''
    if (!file) return
    try {
      state.shotBlob = await compressImage(file)
      setShotPreview(URL.createObjectURL(state.shotBlob))
    } catch (error) {
      helpers.showFlash(error.message)
    }
  })

  form.addEventListener('submit', (event) => {
    event.preventDefault()
    helpers.busy(form, async () => {
      if (mode === 'public') {
        await sendPending()
        // Takımlar kalır; sıradaki maç için sonuç alanları sıfırlanır ve (eşya kurasında) yeni eşyalar dağıtılır.
        clearResult()
        saveGroup()
        await rollKits()
        form.querySelectorAll('button').forEach((button) => { button.disabled = false })
        helpers.showFlash(`${state.sent}. maç onaya gönderildi! Takımlar aynı kaldı, ${state.sent + 1}. maçın bilgilerini girebilirsin.`, 'success')
        return
      }
      const payload = { ...read(true) }
      payload.screenshotUrl = await uploadShot()
      if (state.pendingId) {
        await sendJson('POST', '/api/admin/matches', { ...payload, pendingId: state.pendingId })
        helpers.done('Maç onaylandı; maç geçmişine ve leaderboard\'a eklendi (en geç 30 sn içinde görünür).')
      } else if (state.editingId) {
        await sendJson('PATCH', '/api/admin/matches', { id: state.editingId, ...payload })
        helpers.done('Maç güncellendi. Leaderboard en geç 30 sn içinde yenilenir.')
      } else {
        await sendJson('POST', '/api/admin/matches', payload)
        helpers.done('Maç kaydedildi. Leaderboard en geç 30 sn içinde yenilenir.')
      }
    })
  })

  // Grubu kapat: girilmiş K/D/A varsa son maç önce onaya gönderilir, sonra grup tamamen temizlenir.
  async function closeGroup(button) {
    const withStats = hasStats()
    if (!withStats && !confirm(state.sent
      ? `Grup kapatılsın mı? Bu grupta ${state.sent} maç onaya gönderildi; son maçta skor girilmediği için o gönderilmeyecek.`
      : 'Grup kapatılsın mı? Takımlar temizlenecek.')) return
    await helpers.busy(form, async () => {
      if (withStats) await sendPending()
      const total = state.sent
      reset()
      saveGroup()
      onGroupClosed?.()
      form.querySelectorAll('button').forEach((item) => { item.disabled = false })
      helpers.showFlash(total ? `Grup kapatıldı. Bu gruptan toplam ${total} maç admin onayına gönderildi.` : 'Grup kapatıldı.', 'success')
    })
    button.disabled = false
  }

  form.addEventListener('click', async (event) => {
    const button = event.target.closest('[data-action]')
    const action = button?.dataset.action
    const index = Number(button?.closest('[data-line]')?.dataset.line)
    if (action === 'match-cancel') reset()
    if (action === 'match-remove-shot') {
      state.shotBlob = null
      state.shotUrl = null
      setShotPreview(null)
    }
    if (action === 'match-reject' && state.pendingId) onReject?.(state.pendingId)
    if (action === 'group-close') closeGroup(button)
    if (action === 'reroll-kit') rollKits(index)
    if (action === 'pick-champion') {
      const picked = await openChampionPicker({ current: state.champions[index], playerName: labelOf(combos[index].value) })
      if (picked === undefined) return
      state.champions[index] = picked
      renderChampion(index)
    }
  })

  reset()

  // Sayfa yenilendiyse yarım kalan grup geri yüklenir.
  if (storageKey) {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) ?? 'null')
      const known = new Set(options.map((option) => option.id))
      if (saved?.ids?.length === LINE_COUNT && saved.ids.every((id) => !id || known.has(id))) {
        state.sent = saved.sent ?? 0
        saved.ids.forEach((id, index) => combos[index].set(id))
        setText('form-title', 'Takımlar')
        updateDerived()
        // Kayıtlı eşyalar ve kalan zar hakları aynen geri gelir; yoksa yeni dağıtılır.
        if (items && Array.isArray(saved.kits) && saved.kits.length === LINE_COUNT && saved.kits.every((kit) => Array.isArray(kit))) {
          saved.kits.forEach((kit, index) => { state.kits[index] = kit })
          saved.rerolls?.forEach((left, index) => { state.rerolls[index] = Math.max(0, Math.min(REROLLS_PER_MATCH, Number(left) || 0)) })
          wraps.forEach((_, index) => renderKit(index))
        } else {
          rollKits()
        }
      }
    } catch { /* bozuk kayıt — yok say */ }
  }

  return { fill, loadTeams, loadQuick, reset, playerIds: () => combos.map((combo) => combo.value) }
}
