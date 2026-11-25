import { getDb } from './db.js'

// Tüm maçlar (yeniden eskiye) ve her maçın oyuncuları; admin paneli ve herkese açık maç geçmişi ortak kullanır.
export async function listMatches() {
  const [matches, lines] = await getDb().batch([
    'SELECT * FROM aram_matches ORDER BY played_at DESC, id DESC',
    `SELECT mp.match_id, mp.player_id, mp.team, mp.champion, p.game_name, p.avatar_url, mp.kills, mp.deaths, mp.assists
     FROM aram_match_players mp JOIN aram_players p ON p.id = mp.player_id
     ORDER BY mp.match_id, mp.rowid`,
  ], 'read')

  const playersByMatch = new Map()
  for (const row of lines.rows) {
    if (!playersByMatch.has(row.match_id)) playersByMatch.set(row.match_id, [])
    playersByMatch.get(row.match_id).push({
      playerId: row.player_id,
      team: row.team,
      champion: row.champion,
      gameName: row.game_name,
      avatarUrl: row.avatar_url,
      kills: row.kills,
      deaths: row.deaths,
      assists: row.assists,
    })
  }

  return matches.rows.map((row) => ({
    id: row.id,
    playedAt: row.played_at,
    winningTeam: row.winning_team,
    blueScore: row.blue_score,
    redScore: row.red_score,
    mvpPlayerId: row.mvp_player_id,
    screenshotUrl: row.screenshot_url,
    players: playersByMatch.get(row.id) ?? [],
  }))
}
