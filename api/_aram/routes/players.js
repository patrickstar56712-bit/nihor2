import { handle, json, readJson } from '../lib/http.js'
import { insertPlayer, parsePlayer } from '../lib/players.js'
import { rateLimit } from '../lib/ratelimit.js'

// Herkese açık oyuncu ekleme (Grup Kurası'ndaki "Oyuncu ekle" paneli). Oyuncu hemen aktif olur.
export const POST = handle(async (request) => {
  const fields = parsePlayer(await readJson(request), { partial: false })
  await rateLimit(request, 'player', 10)
  const player = await insertPlayer(fields)
  return json(player, { status: 201, headers: { 'Cache-Control': 'no-store' } })
})
