import { requireAdmin } from '../../lib/auth.js'
import { deleteBlob, isBlobUrl } from '../../lib/blob.js'
import { getDb } from '../../lib/db.js'
import { HttpError, handle, json, readJson } from '../../lib/http.js'
import { listMatches } from '../../lib/matches.js'
import { findPending } from '../../lib/pending.js'
import { TEAMS, assertPlayersExist, parseDate, parseId, parseLines } from '../../lib/validate.js'

const NO_STORE = { headers: { 'Cache-Control': 'no-store' } }

// Maç gövdesini doğrular (onaylı maçta her şey zorunlu). allowedInactive: maçta zaten olan, sonradan pasifleşmiş oyuncular.
// Skorlar istemciden alınmaz; her takımın toplam kill'inden hesaplanır.
async function parseMatch(body, allowedInactive = new Set()) {
  const playedAt = parseDate(body.playedAt)
  if (!TEAMS.includes(body.winningTeam)) throw new HttpError(400, 'Kazanan takım Mavi veya Kırmızı olmalı.')
  const lines = parseLines(body.players, { statsRequired: true })
  const ids = lines.map((line) => line.playerId)

  const mvpPlayerId = Number(body.mvpPlayerId)
  if (!ids.includes(mvpPlayerId)) throw new HttpError(400, 'MVP maçtaki oyunculardan biri olmalı.')

  const teamKills = (team) => lines.filter((line) => line.team === team).reduce((sum, line) => sum + line.kills, 0)

  const screenshotUrl = body.screenshotUrl ?? null
  if (screenshotUrl !== null && !isBlobUrl(screenshotUrl)) throw new HttpError(400, 'Geçersiz ekran görüntüsü adresi.')

  await assertPlayersExist(ids, allowedInactive)

  return {
    playedAt, winningTeam: body.winningTeam, blueScore: teamKills('blue'), redScore: teamKills('red'), mvpPlayerId, screenshotUrl, lines,
  }
}

async function findMatch(id) {
  const db = getDb()
  const [match, players] = await db.batch([
    { sql: 'SELECT id, screenshot_url FROM aram_matches WHERE id = ?', args: [id] },
    { sql: 'SELECT player_id FROM aram_match_players WHERE match_id = ?', args: [id] },
  ], 'read')
  if (!match.rows[0]) throw new HttpError(404, 'Maç bulunamadı.')
  return { ...match.rows[0], playerIds: new Set(players.rows.map((row) => row.player_id)) }
}

// matches + match_players yazımı tek batch'te: veritabanına tek gidiş-dönüş, tek transaction
// (biri başarısız olursa hiçbiri kaydedilmez). pendingId: onaylanan bekleyen maç, aynı işlemde silinir.
async function writeMatch(match, { id, adminId, pendingId }) {
  // Yeni maçta id henüz bilinmiyor: transaction içinde AUTOINCREMENT sayacından (sqlite_sequence) okunur.
  const matchIdSql = id ? '?' : "(SELECT seq FROM sqlite_sequence WHERE name = 'aram_matches')"
  const matchIdArgs = id ? [id] : []
  const statements = []
  if (pendingId) statements.push({ sql: 'DELETE FROM aram_pending_matches WHERE id = ?', args: [pendingId] })
  if (id) {
    statements.push(
      {
        sql: 'UPDATE aram_matches SET played_at = ?, winning_team = ?, blue_score = ?, red_score = ?, mvp_player_id = ?, screenshot_url = ? WHERE id = ?',
        args: [match.playedAt, match.winningTeam, match.blueScore, match.redScore, match.mvpPlayerId, match.screenshotUrl, id],
      },
      { sql: 'DELETE FROM aram_match_players WHERE match_id = ?', args: [id] },
    )
  } else {
    statements.push({
      sql: 'INSERT INTO aram_matches (played_at, winning_team, blue_score, red_score, mvp_player_id, screenshot_url, created_by) VALUES (?, ?, ?, ?, ?, ?, ?)',
      args: [match.playedAt, match.winningTeam, match.blueScore, match.redScore, match.mvpPlayerId, match.screenshotUrl, adminId],
    })
  }
  for (const line of match.lines) {
    statements.push({
      sql: `INSERT INTO aram_match_players (match_id, player_id, team, champion, kills, deaths, assists) VALUES (${matchIdSql}, ?, ?, ?, ?, ?, ?)`,
      args: [...matchIdArgs, line.playerId, line.team, line.champion, line.kills, line.deaths, line.assists],
    })
  }
  statements.push({ sql: `SELECT ${matchIdSql} AS id`, args: matchIdArgs })
  const results = await getDb().batch(statements, 'write')
  return Number(results.at(-1).rows[0].id)
}

export const GET = handle(async (request) => {
  await requireAdmin(request)
  return json({ matches: await listMatches() }, NO_STORE)
})

export const POST = handle(async (request) => {
  const admin = await requireAdmin(request)
  const body = await readJson(request)
  // Onay: herkesin oluşturduğu bekleyen maç, admin'in tamamladığı verilerle onaylı maça dönüşür.
  const pending = body.pendingId ? await findPending(parseId(body.pendingId, 'maç')) : null
  const allowed = new Set(pending ? pending.data.players.map((line) => line.playerId) : [])
  const match = await parseMatch(body, allowed)
  const id = await writeMatch(match, { adminId: admin.id, pendingId: pending?.id })
  if (pending && pending.screenshot_url !== match.screenshotUrl) await deleteBlob(pending.screenshot_url)
  return json({ id }, { status: 201, ...NO_STORE })
})

export const PATCH = handle(async (request) => {
  await requireAdmin(request)
  const body = await readJson(request)
  const id = parseId(body.id)
  const existing = await findMatch(id)
  const match = await parseMatch(body, existing.playerIds)
  await writeMatch(match, { id })
  if (existing.screenshot_url !== match.screenshotUrl) await deleteBlob(existing.screenshot_url)
  return json({ ok: true }, NO_STORE)
})

export const DELETE = handle(async (request) => {
  await requireAdmin(request)
  const id = parseId(new URL(request.url).searchParams.get('id'))
  const existing = await findMatch(id)
  // match_players açıkça silinir; foreign key cascade'e güvenilmez.
  await getDb().batch([
    { sql: 'DELETE FROM aram_match_players WHERE match_id = ?', args: [id] },
    { sql: 'DELETE FROM aram_matches WHERE id = ?', args: [id] },
  ], 'write')
  await deleteBlob(existing.screenshot_url)
  return json({ ok: true }, NO_STORE)
})
