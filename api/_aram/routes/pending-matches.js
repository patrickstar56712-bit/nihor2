import { isBlobUrl } from '../lib/blob.js'
import { getDb } from '../lib/db.js'
import { HttpError, handle, json, readJson } from '../lib/http.js'
import { rateLimit } from '../lib/ratelimit.js'
import { TEAMS, assertPlayersExist, parseDate, parseLines } from '../lib/validate.js'

// Herkese açık maç oluşturma: maç admin onayına düşer, onaylanana kadar leaderboard'u etkilemez.
// Takımlar zorunlu; K/D/A, kazanan, MVP ve ekran görüntüsü isteğe bağlı.
export const POST = handle(async (request) => {
  const body = await readJson(request)
  const playedAt = parseDate(body.playedAt)
  const lines = parseLines(body.players, { statsRequired: false })

  const winningTeam = body.winningTeam ?? null
  if (winningTeam !== null && !TEAMS.includes(winningTeam)) throw new HttpError(400, 'Kazanan takım Mavi veya Kırmızı olmalı.')
  const mvpPlayerId = body.mvpPlayerId ?? null
  if (mvpPlayerId !== null && !lines.some((line) => line.playerId === mvpPlayerId)) throw new HttpError(400, 'MVP maçtaki oyunculardan biri olmalı.')
  const screenshotUrl = body.screenshotUrl ?? null
  if (screenshotUrl !== null && !isBlobUrl(screenshotUrl)) throw new HttpError(400, 'Geçersiz ekran görüntüsü adresi.')

  await assertPlayersExist(lines.map((line) => line.playerId))
  await rateLimit(request, 'match', 10)

  const result = await getDb().execute({
    sql: 'INSERT INTO aram_pending_matches (played_at, data, screenshot_url) VALUES (?, ?, ?)',
    args: [playedAt, JSON.stringify({ winningTeam, mvpPlayerId, players: lines }), screenshotUrl],
  })
  return json({ id: Number(result.lastInsertRowid) }, { status: 201, headers: { 'Cache-Control': 'no-store' } })
})
