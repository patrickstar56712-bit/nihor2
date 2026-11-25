import { handle, json } from '../lib/http.js'
import { listMatches } from '../lib/matches.js'

// Herkese açık maç geçmişi (sadece okuma).
export const GET = handle(async () =>
  json({ matches: await listMatches() }, { headers: { 'Cache-Control': 's-maxage=30, stale-while-revalidate=300' } }),
)
