import { sendJson } from '../api.js'
import { championIcon } from '../ddragon.js'
import { TEAMS, formatMatchDate, teamOf } from '../match.js'
import { playerOption } from '../player-modal.js'
import { escapeHtml, relativeTime } from '../ui.js'
import { matchFormHtml, mountMatchForm } from './match-form.js'
import { mountQuickAdd, quickAddHtml } from './quick-add.js'

const statText = (player) => (player.kills === null || player.kills === undefined ? '—' : `${player.kills}/${player.deaths}/${player.assists}`)

function teamRow(match, team) {
  const players = match.players.filter((player) => player.team === team.key)
  if (!players.length) return ''
  const names = players.map((player) => {
    const mvp = player.playerId === match.mvpPlayerId
    return `<span class="${mvp ? 'is-mvp' : ''}">${championIcon(player.champion, 'row-champ')}${mvp ? '★ ' : ''}${escapeHtml(player.gameName)} <small>${statText(player)}</small></span>`
  }).join('')
  return `<div class="team-row team-${team.key}"><span class="team-label">${team.short}${match.winningTeam === team.key ? ' ✓' : ''}</span>${names}</div>`
}

function shotThumb(url) {
  return url ? `<a class="shot-thumb" href="${escapeHtml(url)}" target="_blank" rel="noopener" title="Ekran görüntüsünü aç"><img src="${escapeHtml(url)}" alt="" loading="lazy"></a>` : ''
}

let missingOnly = false
const missingChampions = (match) => match.players.filter((player) => !player.champion).length
const incompleteCount = (matches) => matches.filter((match) => missingChampions(match) > 0).length

function matchItem(match) {
  const winner = teamOf(match.winningTeam)
  const missing = missingChampions(match)
  return `
    <article class="admin-match ${missing ? 'missing-champions' : ''}" data-match-id="${match.id}">
      <div class="admin-match-head">
        <span class="badge badge-${winner.key}">${winner.short} kazandı</span>
        <strong>${escapeHtml(formatMatchDate(match.playedAt))}</strong>
        <span class="admin-match-score"><span class="score-blue">${match.blueScore}</span> — <span class="score-red">${match.redScore}</span></span>
        ${missing ? `<span class="badge badge-missing">${missing} şampiyon eksik</span>` : ''}
        ${shotThumb(match.screenshotUrl)}
        <div class="admin-actions">
          <button class="btn ${missing ? 'btn-primary' : 'btn-ghost'} btn-small" data-action="match-edit">${missing ? 'Şampiyonları gir' : 'Düzenle'}</button>
          <button class="btn btn-danger btn-small" data-action="match-delete">Sil</button>
        </div>
      </div>
      <div class="admin-match-teams">${TEAMS.map((team) => teamRow(match, team)).join('')}</div>
    </article>`
}

function pendingItem(match) {
  const winner = match.winningTeam ? teamOf(match.winningTeam) : null
  const scored = match.players.every((player) => player.kills !== null && player.kills !== undefined)
  return `
    <article class="admin-match pending-match" data-pending-id="${match.id}">
      <div class="admin-match-head">
        <span class="badge badge-pending">Onay bekliyor</span>
        <strong>${escapeHtml(formatMatchDate(match.playedAt))}</strong>
        ${winner ? `<span class="badge badge-${winner.key}">${winner.short} kazandı</span>` : '<span class="pending-note">Kazanan girilmemiş</span>'}
        ${scored ? '' : '<span class="pending-note">Skorlar eksik</span>'}
        ${shotThumb(match.screenshotUrl)}
        <span class="pending-note">${escapeHtml(relativeTime(`${String(match.createdAt).replace(' ', 'T')}Z`))} oluşturuldu</span>
        <div class="admin-actions">
          <button class="btn btn-primary btn-small" data-action="pending-review">İncele ve onayla</button>
          <button class="btn btn-danger btn-small" data-action="pending-reject">Reddet</button>
        </div>
      </div>
      <div class="admin-match-teams">${TEAMS.map((team) => teamRow(match, team)).join('')}</div>
    </article>`
}

export function matchesTabHtml(matches, pending) {
  return `
    <section class="panel admin-card pending-card">
      <span class="eyebrow">ONAY BEKLEYENLER · ${pending.length}</span>
      <h2>Onay bekleyen maçlar</h2>
      <div class="admin-match-list">${pending.length ? pending.map(pendingItem).join('') : '<p class="admin-empty">Onay bekleyen maç yok.</p>'}</div>
    </section>
    ${quickAddHtml()}
    ${matchFormHtml('admin')}
    <section class="panel admin-card" id="approved-matches">
      <div class="approved-head">
        <div><span class="eyebrow">ONAYLANMIŞ MAÇLAR · ${matches.length}</span><h2>Girilen maçlar</h2></div>
        ${incompleteCount(matches) ? `<label class="missing-filter"><input type="checkbox" data-role="missing-only"> Sadece şampiyonu eksik maçlar <b>${incompleteCount(matches)}</b></label>` : ''}
      </div>
      <p class="match-hint">Eski maçlarda oynanan şampiyonları girmek için "Şampiyonları gir"e bas: form dolu açılır, her oyuncunun altındaki "Şampiyon seç" ile seçip kaydet. İstatistikler (en çok oynanan / kazanılan şampiyon) buna göre güncellenir.</p>
      <div class="admin-match-list">${matches.length ? matches.map(matchItem).join('') : '<p class="admin-empty">Henüz maç girilmedi.</p>'}</div>
    </section>`
}

// helpers: src/flash.js formHelpers
export function mountMatches(main, helpers, { matches, pending, players }) {
  const matchesById = new Map(matches.map((match) => [match.id, match]))
  const pendingById = new Map(pending.map((match) => [match.id, match]))
  const options = players.filter((player) => player.isActive).map(playerOption)

  async function reject(id) {
    const match = pendingById.get(id)
    if (!confirm(`${formatMatchDate(match.playedAt)} tarihli bekleyen maç reddedilsin mi? Maç ve ekran görüntüsü silinir.`)) return
    try {
      await sendJson('DELETE', `/api/admin/pending-matches?id=${id}`)
      helpers.done('Bekleyen maç reddedildi.')
    } catch (error) {
      helpers.fail(error)
    }
  }

  const form = mountMatchForm(main, helpers, { mode: 'admin', options, onReject: reject })
  mountQuickAdd(main, helpers, { options, form })

  // "Sadece şampiyonu eksik maçlar" filtresi (kaydedip sayfa yenilense de açık kalır)
  const approved = main.querySelector('#approved-matches')
  const missingToggle = approved.querySelector('[data-role="missing-only"]')
  const applyFilter = () => approved.classList.toggle('only-missing', Boolean(missingToggle?.checked))
  if (missingToggle) {
    missingToggle.checked = missingOnly
    missingToggle.addEventListener('change', () => {
      missingOnly = missingToggle.checked
      applyFilter()
    })
    applyFilter()
  }

  main.addEventListener('click', async (event) => {
    const button = event.target.closest('[data-action^="match-"], [data-action^="pending-"]')
    if (!button || button.closest('#match-form')) return
    const action = button.dataset.action
    const match = matchesById.get(Number(button.closest('[data-match-id]')?.dataset.matchId))
    const pendingId = Number(button.closest('[data-pending-id]')?.dataset.pendingId)

    if (action === 'match-edit') return form.fill(match)
    if (action === 'pending-review') return form.fill(pendingById.get(pendingId), { pendingId })
    if (action === 'pending-reject') return reject(pendingId)
    if (action === 'match-delete') {
      if (!confirm(`${formatMatchDate(match.playedAt)} tarihli maç silinsin mi? Leaderboard istatistikleri de güncellenir.`)) return
      button.disabled = true
      try {
        await sendJson('DELETE', `/api/admin/matches?id=${match.id}`)
        helpers.done('Maç silindi.')
      } catch (error) {
        button.disabled = false
        helpers.fail(error)
      }
    }
  })
}
