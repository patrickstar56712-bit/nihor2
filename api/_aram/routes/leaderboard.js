import { getDb, toIsoUtc } from '../lib/db.js'

const PLAYERS_SQL = 'SELECT * FROM aram_leaderboard ORDER BY kda DESC, games DESC, game_name'

const STATS_SQL = `
  SELECT
    (SELECT COUNT(*) FROM aram_matches) AS total_matches,
    (SELECT ROUND((COALESCE(SUM(kills), 0) + COALESCE(SUM(assists), 0)) * 1.0
                  / MAX(COALESCE(SUM(deaths), 0), 1), 2) FROM aram_match_players) AS overall_kda,
    (SELECT COUNT(*) FROM aram_players WHERE is_active = 1) AS active_players,
    (SELECT MAX(created_at) FROM aram_matches) AS last_update`

// Oyuncu × şampiyon: kaç maç oynadı, kaçını kazandı
const CHAMPIONS_SQL = `
  SELECT mp.player_id, mp.champion, COUNT(*) AS games, COALESCE(SUM(mp.team = m.winning_team), 0) AS wins
  FROM aram_match_players mp JOIN aram_matches m ON m.id = mp.match_id
  WHERE mp.champion IS NOT NULL
  GROUP BY mp.player_id, mp.champion`

// LP (puan), maç başına: katılım 10 · galibiyet +20 · galibiyette maç KDA'sı 4'ün üstündeyse +10 · MVP +5
// Maç kayıtlarından her seferinde hesaplanır; kurallar değişirse geçmiş maçlar da yeni kurala göre sayılır.
const LP_RULES = { match: 10, win: 20, winKdaBonus: 10, kdaThreshold: 4, mvp: 5 }
const LP_SQL = `
  SELECT mp.player_id,
    SUM(${LP_RULES.match}
      + CASE WHEN mp.team = m.winning_team THEN ${LP_RULES.win}
          + CASE WHEN mp.kills IS NOT NULL AND (mp.kills + mp.assists) * 1.0 / MAX(mp.deaths, 1) > ${LP_RULES.kdaThreshold}
              THEN ${LP_RULES.winKdaBonus} ELSE 0 END
        ELSE 0 END
      + CASE WHEN m.mvp_player_id = mp.player_id THEN ${LP_RULES.mvp} ELSE 0 END) AS lp
  FROM aram_match_players mp JOIN aram_matches m ON m.id = mp.match_id
  GROUP BY mp.player_id`

// Her oyuncu için en çok oynadığı ve en çok kazandığı şampiyon
function championStats(rows) {
  const byPlayer = new Map()
  for (const row of rows) {
    if (!byPlayer.has(row.player_id)) byPlayer.set(row.player_id, [])
    byPlayer.get(row.player_id).push({ id: row.champion, games: row.games, wins: row.wins })
  }
  const stats = new Map()
  for (const [playerId, list] of byPlayer) {
    const mostPlayed = [...list].sort((a, b) => b.games - a.games || b.wins - a.wins)[0]
    const mostWins = [...list].filter((champion) => champion.wins > 0).sort((a, b) => b.wins - a.wins || a.games - b.games)[0] ?? null
    stats.set(playerId, { mostPlayed, mostWins })
  }
  return stats
}

export async function GET() {
  const [playersResult, statsResult, championsResult, lpResult] = await getDb().batch([PLAYERS_SQL, STATS_SQL, CHAMPIONS_SQL, LP_SQL], 'read')
  const stats = statsResult.rows[0]
  const champions = championStats(championsResult.rows)
  const lpById = new Map(lpResult.rows.map((row) => [row.player_id, row.lp]))

  // Sıralama LP'ye göre; eşitlikte KDA, sonra maç sayısı (PLAYERS_SQL sırası korunur)
  const rows = playersResult.rows.map((row, index) => ({ row, index, lp: lpById.get(row.id) ?? 0 }))
    .sort((a, b) => b.lp - a.lp || a.index - b.index)

  return Response.json(
    {
      lpRules: LP_RULES,
      players: rows.map(({ row, lp }) => ({
        id: row.id,
        lp,
        gameName: row.game_name,
        tag: row.tag,
        avatarUrl: row.avatar_url,
        games: row.games,
        kills: row.kills,
        deaths: row.deaths,
        assists: row.assists,
        wins: row.wins,
        kda: row.kda,
        avgKda: row.avg_kda,
        winRate: row.win_rate,
        mvpCount: row.mvp_count,
        lastPlayedAt: row.last_played_at,
        mostPlayedChampion: champions.get(row.id)?.mostPlayed ?? null,
        mostWinsChampion: champions.get(row.id)?.mostWins ?? null,
      })),
      stats: {
        totalMatches: stats.total_matches,
        overallKda: stats.overall_kda,
        activePlayers: stats.active_players,
        lastUpdate: toIsoUtc(stats.last_update),
      },
    },
    { headers: { 'Cache-Control': 's-maxage=30, stale-while-revalidate=300' } },
  )
}
