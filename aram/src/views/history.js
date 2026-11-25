import { getJson } from '../api.js'
import { formatMatchDate, teamOf } from '../match.js'
import { avatar, escapeHtml, stateBox } from '../ui.js'

const percent = (part, total) => (total ? Math.round((100 * part) / total) : 0)

function mvpOf(match) {
  return match.players.find((player) => player.playerId === match.mvpPlayerId)
}

function historyCard(match) {
  const winner = teamOf(match.winningTeam)
  const mvp = mvpOf(match)
  return `
    <a class="history-card" href="/aram/history/${match.id}" data-link>
      <div class="hc-date"><strong>${escapeHtml(formatMatchDate(match.playedAt, { day: '2-digit', month: 'short' }))}</strong><span>${escapeHtml(formatMatchDate(match.playedAt, { year: 'numeric' }))}</span></div>
      <div class="hc-result">
        <span class="badge badge-${winner.key}">${winner.short} kazandı</span>
        <span class="hc-score"><span class="score-blue">${match.blueScore}</span><i>—</i><span class="score-red">${match.redScore}</span></span>
      </div>
      <div class="hc-mvp">
        ${mvp ? `${avatar({ ...mvp, name: mvp.gameName }, 'avatar-xs')}<div><span>★ MVP</span><strong>${escapeHtml(mvp.gameName)}</strong><small>${mvp.kills} / ${mvp.deaths} / ${mvp.assists}</small></div>` : '<div><span>MVP</span><strong>—</strong></div>'}
      </div>
      ${match.screenshotUrl ? `<img class="hc-shot" src="${escapeHtml(match.screenshotUrl)}" alt="" loading="lazy">` : '<span class="hc-shot hc-shot-empty"></span>'}
      <span class="hc-arrow" aria-hidden="true">→</span>
    </a>`
}

function seasonSummary(matches) {
  const blueWins = matches.filter((match) => match.winningTeam === 'blue').length
  const redWins = matches.length - blueWins
  const avgKills = matches.length
    ? (matches.reduce((sum, match) => sum + match.blueScore + match.redScore, 0) / matches.length).toFixed(1)
    : '—'

  const mvpCounts = new Map()
  for (const match of matches) {
    const mvp = mvpOf(match)
    if (mvp) mvpCounts.set(mvp.gameName, (mvpCounts.get(mvp.gameName) ?? 0) + 1)
  }
  const [topMvp, topMvpCount] = [...mvpCounts].sort((a, b) => b[1] - a[1])[0] ?? ['—', 0]

  return `
    <aside class="panel performance-card">
      <span class="eyebrow">SEZON ÖZETİ</span>
      <h2>Takım dengesi</h2>
      <div class="side-bar" title="Mavi %${percent(blueWins, matches.length)} · Kırmızı %${percent(redWins, matches.length)}">
        <span class="side-blue" style="width: ${matches.length ? percent(blueWins, matches.length) : 50}%"></span><span class="side-red"></span>
      </div>
      <div class="side-legend"><span class="score-blue">Mavi ${blueWins}</span><span class="score-red">${redWins} Kırmızı</span></div>
      <div class="performance-stat"><span>Toplam maç</span><strong>${matches.length}</strong></div>
      <div class="performance-stat"><span>Maç başı toplam kill</span><strong>${avgKills}</strong></div>
      <div class="performance-stat"><span>En çok MVP</span><strong>${escapeHtml(topMvp)}${topMvpCount ? ` <small>×${topMvpCount}</small>` : ''}</strong></div>
    </aside>`
}

export async function historyView() {
  const { matches } = await getJson('/api/matches')
  const blueWins = matches.filter((match) => match.winningTeam === 'blue').length

  return `
    <section class="hero-heading history-heading">
      <div><span class="eyebrow">SEZON 01 · ARAM ARENA</span><h1>Maç Geçmişi</h1><p>Oynanan tüm maçlar. Detayını görmek için bir maça tıkla.</p></div>
      <div class="record-card"><span>GALİBİYETLER</span><strong><b class="score-blue">${blueWins}</b> <i>—</i> <b class="score-red">${matches.length - blueWins}</b></strong><small>Mavi — Kırmızı · ${matches.length} maç</small></div>
    </section>
    <section class="history-layout">
      <div class="panel match-list">
        <div class="panel-heading"><div><span class="eyebrow">SON KARŞILAŞMALAR</span><h2>Maçlar</h2></div><span class="match-count">${matches.length} maç</span></div>
        ${matches.length ? `<div class="history-cards">${matches.map(historyCard).join('')}</div>` : stateBox('Henüz maç oynanmadı.')}
      </div>
      ${seasonSummary(matches)}
    </section>`
}
