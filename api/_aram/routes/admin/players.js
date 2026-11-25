import { requireAdmin } from '../../lib/auth.js'
import { deleteBlob } from '../../lib/blob.js'
import { getDb } from '../../lib/db.js'
import { HttpError, handle, json, readJson } from '../../lib/http.js'
import { assertUniqueIngameName, assertUniqueName, insertPlayer, parsePlayer } from '../../lib/players.js'

const NO_STORE = { headers: { 'Cache-Control': 'no-store' } }

async function findPlayer(id) {
  const { rows } = await getDb().execute({
    sql: 'SELECT p.*, (SELECT COUNT(*) FROM aram_match_players mp WHERE mp.player_id = p.id) AS games FROM aram_players p WHERE p.id = ?',
    args: [id],
  })
  if (!rows[0]) throw new HttpError(404, 'Oyuncu bulunamadı.')
  return rows[0]
}

function parseId(value) {
  const id = Number(value)
  if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, 'Geçersiz oyuncu.')
  return id
}

export const GET = handle(async (request) => {
  await requireAdmin(request)
  const { rows } = await getDb().execute(`
    SELECT p.id, p.game_name, p.ingame_name, p.tag, p.avatar_url, p.is_active, p.created_at,
           (SELECT COUNT(*) FROM aram_match_players mp WHERE mp.player_id = p.id) AS games
    FROM aram_players p
    ORDER BY p.is_active DESC, p.game_name COLLATE NOCASE`)
  return json({
    players: rows.map((row) => ({
      id: row.id,
      gameName: row.game_name,
      ingameName: row.ingame_name,
      tag: row.tag,
      avatarUrl: row.avatar_url,
      isActive: row.is_active === 1,
      games: row.games,
    })),
  }, NO_STORE)
})

export const POST = handle(async (request) => {
  const admin = await requireAdmin(request)
  const player = await insertPlayer(parsePlayer(await readJson(request), { partial: false }), admin.id)
  return json(player, { status: 201, ...NO_STORE })
})

export const PATCH = handle(async (request) => {
  await requireAdmin(request)
  const body = await readJson(request)
  const id = parseId(body.id)
  const fields = parsePlayer(body, { partial: true })
  const columns = Object.keys(fields)
  if (!columns.length) throw new HttpError(400, 'Değiştirilecek alan yok.')

  const existing = await findPlayer(id)
  if (fields.game_name) await assertUniqueName(fields.game_name, id)
  if (fields.ingame_name) await assertUniqueIngameName(fields.ingame_name, id)
  await getDb().execute({
    sql: `UPDATE aram_players SET ${columns.map((column) => `${column} = ?`).join(', ')} WHERE id = ?`,
    args: [...Object.values(fields), id],
  })
  if ('avatar_url' in fields && existing.avatar_url !== fields.avatar_url) await deleteBlob(existing.avatar_url)
  return json({ ok: true }, NO_STORE)
})

export const DELETE = handle(async (request) => {
  await requireAdmin(request)
  const id = parseId(new URL(request.url).searchParams.get('id'))
  const existing = await findPlayer(id)
  if (existing.games > 0) {
    throw new HttpError(409, 'Bu oyuncunun maç kaydı var; silmek yerine pasifleştir (geçmiş maçlar bozulmasın).')
  }
  await getDb().execute({ sql: 'DELETE FROM aram_players WHERE id = ?', args: [id] })
  await deleteBlob(existing.avatar_url)
  return json({ ok: true }, NO_STORE)
})
