import { requireAdmin } from '../../lib/auth.js'
import { deleteBlob } from '../../lib/blob.js'
import { getDb } from '../../lib/db.js'
import { handle, json } from '../../lib/http.js'
import { findPending } from '../../lib/pending.js'
import { parseId } from '../../lib/validate.js'

const NO_STORE = { headers: { 'Cache-Control': 'no-store' } }

// Onay bekleyen maçlar; oyuncu adları/avatarları güncel players tablosundan eklenir.
export const GET = handle(async (request) => {
  await requireAdmin(request)
  const db = getDb()
  const { rows } = await db.execute('SELECT * FROM aram_pending_matches ORDER BY id DESC')
  const pending = rows.map((row) => ({ ...row, data: JSON.parse(row.data) }))

  const ids = [...new Set(pending.flatMap((match) => match.data.players.map((line) => line.playerId)))]
  const players = new Map()
  if (ids.length) {
    const result = await db.execute({ sql: `SELECT id, game_name, avatar_url, is_active FROM aram_players WHERE id IN (${ids.map(() => '?').join(', ')})`, args: ids })
    for (const row of result.rows) players.set(row.id, row)
  }

  return json({
    pending: pending.map((match) => ({
      id: match.id,
      playedAt: match.played_at,
      createdAt: match.created_at,
      winningTeam: match.data.winningTeam,
      mvpPlayerId: match.data.mvpPlayerId,
      screenshotUrl: match.screenshot_url,
      players: match.data.players.map((line) => ({
        ...line,
        gameName: players.get(line.playerId)?.game_name ?? '(silinmiş oyuncu)',
        avatarUrl: players.get(line.playerId)?.avatar_url ?? null,
        isActive: players.get(line.playerId)?.is_active === 1,
      })),
    })),
  }, NO_STORE)
})

// Reddet: maç ve ekran görüntüsü silinir.
export const DELETE = handle(async (request) => {
  await requireAdmin(request)
  const id = parseId(new URL(request.url).searchParams.get('id'), 'maç')
  const pending = await findPending(id)
  await getDb().execute({ sql: 'DELETE FROM aram_pending_matches WHERE id = ?', args: [id] })
  await deleteBlob(pending.screenshot_url)
  return json({ ok: true }, NO_STORE)
})
