import { getJson } from '../api.js'
import { championIcon, championName, ddragonReady } from '../ddragon.js'
import { avatar, crown, escapeHtml, relativeTime, stateBox } from '../ui.js'

const ROW_COLORS = ['blue', 'orange', 'teal', 'red']

// İki mod: 'top' = klasik leaderboard (en iyi KDA 1.), 'bok' = BOK List (en kötü KDA 1.)
const MODES = {
  top: {
    eyebrow: 'SEZON 01 · ARAM ARENA',
    title: 'Leaderboard',
    podiumEyebrow: 'SIRALAMA · LP',
    podiumTitle: "Sezonun MVP'leri",
    tableTitle: 'Oyuncu sıralaması',
    podiumColors: ['gold', 'silver', 'bronze'],
    defaultSort: 'lp',
  },
  bok: {
    eyebrow: 'SEZON 01 · ARAM ARENA · UTANÇ TABLOSU',
    title: 'BOK List <span class="bok-emoji">💩</span>',
    podiumEyebrow: 'SIRALAMA · EN KÖTÜ KDA',
    podiumTitle: "Sezonun BOK'ları",
    tableTitle: 'Diğer adaylar',
    podiumColors: ['poop1', 'poop2', 'poop3'],
    defaultSort: 'kda',
  },
}

function toViewPlayer(player, index, mode) {
  return {
    ...player,
    rank: index + 1,
    name: player.gameName,
    tag: player.tag ? `#${player.tag}` : '',
    color: MODES[mode].podiumColors[index] ?? ROW_COLORS[index % ROW_COLORS.length],
    kda: Number(player.kda).toFixed(2),
  }
}

// BOK modunda avatar kahverengi halkalı; 1.'nin etrafında sinekler uçar, üstünden koku çıkar.
function podiumAvatar(player, position, mode) {
  if (mode !== 'bok') return `${avatar(player, 'avatar-large')}<span class="online-dot"></span>`
  const effects = position === 1
    ? '<span class="stink stink-1">〰</span><span class="stink stink-2">〰</span><span class="stink stink-3">〰</span><span class="fly fly-1">🪰</span><span class="fly fly-2">🪰</span><span class="fly fly-3">🪰</span>'
    : ''
  return `${avatar(player, 'avatar-large')}${effects}`
}

function podiumPlayer(player, position, mode) {
  if (!player) return ''
  const badge = position === 1 ? (mode === 'bok' ? '💩' : crown) : position
  return `
    <article class="podium-player podium-${position}">
      <div class="podium-rank">${badge}</div>
      <div class="podium-avatar-wrap">${podiumAvatar(player, position, mode)}</div>
      <h3>${escapeHtml(player.name)}</h3>
      <span class="player-tag">${escapeHtml(player.tag)}</span>
      ${championLines(player, 'podium-champ')}
      ${podiumScore(player, mode)}
      <div class="podium-stats"><span>${player.kills} <small>K</small></span><i></i><span>${player.deaths} <small>D</small></span><i></i><span>${player.assists} <small>A</small></span></div>
      <div class="podium-winrate"><strong>%${player.winRate}</strong> WIN RATE <i></i> <span>${player.games} maç</span></div>
    </article>`
}

// En çok oynadığı ve en çok kazandığı şampiyon: resim + ad + sayı.
// Aynı şampiyonsa tek satır ("5 maç · 3 W"), farklıysa iki satır.
function championLines(player, className) {
  const played = player.mostPlayedChampion
  const wins = player.mostWinsChampion
  if (!played) return `<div class="${className} champ-none">Şampiyon kaydı yok</div>`
  const line = (champion, label, extra) => `
    <div class="champ-line" title="${escapeHtml(`${label}: ${championName(champion.id)}`)}">
      ${championIcon(champion.id)}
      <span><strong>${escapeHtml(championName(champion.id))}</strong><small>${label} · ${extra}</small></span>
    </div>`
  const same = wins && wins.id === played.id
  return `<div class="${className}">
    ${line(played, 'En çok oynadığı', `${played.games} maç${same ? ` · ${played.wins} W` : ''}`)}
    ${wins && !same ? line(wins, 'En çok kazandığı', `${wins.wins} W`) : ''}
  </div>`
}

// Podyumdaki büyük sayı: Leaderboard'da LP, BOK List'te KDA (diğeri küçük yazılır)
function podiumScore(player, mode) {
  const [main, label, sub] = mode === 'bok' ? [player.kda, 'KDA', `${player.lp} LP`] : [player.lp, 'LP', `${player.kda} KDA`]
  return `<div class="podium-kda"><strong>${main}</strong><span>${label}</span><small>${sub}</small></div>`
}

// Alt tablo sıralaması (üstteki ilk 3 sabit kalır). Sayfalar arası geçişte hatırlanır; null = sayfanın kendi sırası.
let tableSort = null

const SORT_VALUES = { lp: (player) => player.lp, kda: (player) => Number(player.kda), winrate: (player) => player.winRate }

// Alt tablodaki oyuncular (4. ve sonrası) seçilen ölçüte göre sıralanır.
// BOK List'te sıralama tersine: en düşük değer en üstte.
function sortRest(rest, sort, mode) {
  if (sort === MODES[mode].defaultSort) return rest // sayfa sırası zaten bu ölçüte göre
  const value = SORT_VALUES[sort]
  const direction = mode === 'bok' ? 1 : -1
  return [...rest].sort((a, b) => direction * (value(a) - value(b)) || b.games - a.games)
}

function leaderboardRows(rest, mode) {
  return rest.map((player, index) => `
    <div class="leader-row">
      <div class="rank-number">${String(index + 4).padStart(2, '0')}${mode === 'bok' ? '<span class="row-poop">💩</span>' : ''}</div>
      <div class="player-cell">${avatar(player)}<div><strong>${escapeHtml(player.name)}</strong><span>${escapeHtml(player.tag)}</span></div></div>
      ${championLines(player, 'row-champions')}
      <div class="row-lp"><strong>${player.lp}</strong><span>LP</span></div>
      <div class="row-kda"><strong>${player.kda}</strong><span>${player.kills} / ${player.deaths} / ${player.assists}</span></div>
      <div class="winrate"><div class="winrate-label"><span>${player.winRate}%</span><small>${player.games} maç</small></div><div class="progress"><span style="width: ${player.winRate}%"></span></div></div>
      <div class="mvp-count ${player.mvpCount ? '' : 'none'}"><span>★</span>${player.mvpCount}</div>
    </div>`).join('')
}

function statsStrip(stats) {
  return `<section class="stats-strip"><div><span class="stat-label">TOPLAM MAÇ</span><strong>${stats.totalMatches}</strong><small>Bu sezon</small></div><div><span class="stat-label">GENEL KDA</span><strong>${Number(stats.overallKda).toFixed(2)}</strong><small>Tüm oyuncular</small></div><div><span class="stat-label">AKTİF OYUNCU</span><strong>${String(stats.activePlayers).padStart(2, '0')}</strong><small>Leaderboard'da</small></div><div class="last-update"><span class="pulse"></span><span>Son güncelleme<br><strong>${relativeTime(stats.lastUpdate)}</strong></span></div></section>`
}

function boardSwitch(mode) {
  return `<nav class="board-switch" aria-label="Liste türü">
    <a href="/aram/" data-link class="${mode === 'top' ? 'active' : ''}">🏆 Leaderboard</a>
    <a href="/aram/bok" data-link class="${mode === 'bok' ? 'active' : ''}">💩 BOK List</a>
  </nav>`
}

export async function leaderboardView(mode = 'top') {
  // Şampiyon ikonları için Data Dragon sürümü (en fazla 1.5 sn beklenir; ilk seferden sonra anında)
  const [{ players, stats }] = await Promise.all([getJson('/api/leaderboard'), ddragonReady()])
  const text = MODES[mode]
  // BOK List: sadece maçı olanlar, en düşük KDA en üstte.
  const ordered = mode === 'bok'
    ? players.filter((player) => player.games > 0).sort((a, b) => a.kda - b.kda || b.games - a.games)
    : players
  const ranked = ordered.map((player, index) => toViewPlayer(player, index, mode))

  const heading = `<section class="hero-heading"><div><span class="eyebrow">${text.eyebrow}</span><h1>${text.title}</h1></div>${boardSwitch(mode)}</section>`
  const rest = ranked.slice(3)
  const currentSort = () => tableSort ?? text.defaultSort
  const page = (content) => ({
    html: `<div class="board board-${mode}">${content}</div>`,
    mount: (main) => {
      // Sayfa arka planı ve menü çizgisi de moda göre renklensin.
      document.body.classList.toggle('bok-mode', mode === 'bok')
      // Alt tablo sıralama butonları (üstteki podyum etkilenmez)
      main.querySelector('.table-sort')?.addEventListener('click', (event) => {
        const sort = event.target.closest('[data-sort]')?.dataset.sort
        if (!sort || sort === currentSort()) return
        tableSort = sort
        main.querySelectorAll('.table-sort [data-sort]').forEach((button) => button.classList.toggle('active', button.dataset.sort === sort))
        main.querySelector('#leader-rows').innerHTML = leaderboardRows(sortRest(rest, sort, mode), mode)
      })
    },
  })

  if (!ranked.length) {
    return page(`${heading}${statsStrip(stats)}${mode === 'bok' ? '' : `<section class="panel">${stateBox('Henüz oyuncu eklenmedi.')}</section>`}`)
  }

  const sortButton = (sort, label) => `<button type="button" data-sort="${sort}" class="${currentSort() === sort ? 'active' : ''}">${label}</button>`
  const table = rest.length
    ? `<section class="table-panel panel"><div class="table-heading"><div><span class="eyebrow">TÜM OYUNCULAR</span><h2>${text.tableTitle}</h2></div><div class="sort-control"><span>Sırala:</span><div class="table-sort" role="group" aria-label="Sıralama">${sortButton('lp', 'LP')}${sortButton('kda', 'KDA')}${sortButton('winrate', 'WIN RATE')}</div></div></div><div class="table-labels"><span>#</span><span>OYUNCU</span><span>ŞAMPİYON</span><span>LP</span><span>KDA</span><span>WIN RATE</span><span>MVP</span></div><div id="leader-rows">${leaderboardRows(sortRest(rest, currentSort(), mode), mode)}</div></section>`
    : ''

  return page(`
    ${heading}
    ${statsStrip(stats)}
    <section class="leaderboard-panel panel"><div class="panel-heading"><div><span class="eyebrow">${text.podiumEyebrow}</span><h2>${text.podiumTitle}</h2></div></div><div class="podium">${podiumPlayer(ranked[1], 2, mode)}${podiumPlayer(ranked[0], 1, mode)}${podiumPlayer(ranked[2], 3, mode)}</div></section>
    ${table}`)
}
