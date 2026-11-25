import { getJson } from '../api.js'
import { championIcon, ddragonReady } from '../ddragon.js'
import { TEAMS, formatMatchDate, teamOf } from '../match.js'
import { getKda } from '../stats.js'
import { avatar, escapeHtml, stateBox } from '../ui.js'

const backLink = '<a class="back-link" href="/aram/history" data-link>← Maç geçmişi</a>'

// Maç ekleme formunun salt-okunur hali: aynı düzen, değerler kutu içinde, hiçbir alan düzenlenemez.
function readonlyLine(player, isMvp) {
  return `
    <div class="match-line readonly">
      <div class="player-chip">${avatar({ ...player, name: player.gameName }, 'avatar-xs')}<strong>${escapeHtml(player.gameName)}</strong>${championIcon(player.champion, 'chip-champ')}</div>
      <span class="value-box">${player.kills}</span>
      <span class="value-box">${player.deaths}</span>
      <span class="value-box">${player.assists}</span>
      <span class="line-kda">${getKda(player).toFixed(2)}</span>
      <span class="mvp-pick" title="${isMvp ? 'Maçın MVP\'si' : ''}"><span class="${isMvp ? 'on' : ''}">★</span></span>
    </div>`
}

function readonlyTeam(match, team) {
  const players = match.players.filter((player) => player.team === team.key)
  const isWinner = match.winningTeam === team.key
  return `
    <section class="team-panel team-${team.key} ${isWinner ? 'is-winner' : ''}">
      <header class="team-panel-head">
        <strong>${team.name}</strong>
        ${isWinner ? '<span class="team-win">KAZANDI</span>' : ''}
        <span class="team-score"><small>SKOR</small><b>${team.key === 'blue' ? match.blueScore : match.redScore}</b></span>
      </header>
      <div class="match-lines-head"><span>OYUNCU</span><span>K</span><span>D</span><span>A</span><span>KDA</span><span>MVP</span></div>
      ${players.length ? players.map((player) => readonlyLine(player, player.playerId === match.mvpPlayerId)).join('') : '<p class="admin-empty">Bu takım için oyuncu kaydı yok.</p>'}
    </section>`
}

export async function matchDetailView(id) {
  const [{ matches }] = await Promise.all([getJson('/api/matches'), ddragonReady()])
  const match = matches.find((item) => item.id === id)
  if (!match) return `${backLink}${stateBox('Maç bulunamadı.', 'error')}`

  const winner = teamOf(match.winningTeam)
  const mvp = match.players.find((player) => player.playerId === match.mvpPlayerId)

  return `
    ${backLink}
    <section class="hero-heading">
      <div>
        <span class="eyebrow">MAÇ #${match.id} · ${escapeHtml(formatMatchDate(match.playedAt, { day: 'numeric', month: 'long', year: 'numeric', weekday: 'long' }).toLocaleUpperCase('tr'))}</span>
        <h1 class="winner-${winner.key}">${winner.short} kazandı</h1>
        <p>Skor <b class="score-blue">${match.blueScore}</b> — <b class="score-red">${match.redScore}</b>${mvp ? ` · MVP <b>${escapeHtml(mvp.gameName)}</b>` : ''}</p>
      </div>
    </section>
    <section class="panel admin-card match-form match-view">
      <div class="match-meta">
        <div class="field"><span>Tarih</span><div class="value-box value-wide">${escapeHtml(formatMatchDate(match.playedAt, { day: 'numeric', month: 'long', year: 'numeric' }))}</div></div>
        <div class="field"><span>Kazanan takım</span>
          <div class="segmented team-picker is-readonly">
            ${TEAMS.map((team) => `<label><input type="radio" disabled ${team.key === match.winningTeam ? 'checked' : ''}><span>${team.short}</span></label>`).join('')}
          </div>
        </div>
      </div>
      <div class="teams">${TEAMS.map((team) => readonlyTeam(match, team)).join('')}</div>
      ${match.screenshotUrl ? `
        <figure class="match-shot">
          <a href="${escapeHtml(match.screenshotUrl)}" target="_blank" rel="noopener"><img src="${escapeHtml(match.screenshotUrl)}" alt="Maç sonu ekran görüntüsü" loading="lazy"></a>
          <figcaption>Maç sonu ekran görüntüsü · tam boyut için tıkla</figcaption>
        </figure>` : ''}
    </section>`
}
