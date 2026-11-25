import { getAdmin } from './auth.js'
import { getDb } from './db.js'
import { HttpError } from './http.js'

function clientIp(request) {
  const forwarded = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
  return forwarded || request.headers.get('x-real-ip') || 'unknown'
}

// Herkese açık işlemler için: aynı IP'den belirli sürede en fazla `max` işlem. Giriş yapmış moderatör sınırlanmaz.
export async function rateLimit(request, kind, max, minutes = 60) {
  if (await getAdmin(request)) return
  const db = getDb()
  const ip = clientIp(request)
  const { rows } = await db.execute({
    sql: "SELECT COUNT(*) AS n FROM aram_rate_events WHERE kind = ? AND ip = ? AND created_at > datetime('now', ?)",
    args: [kind, ip, `-${minutes} minutes`],
  })
  if (rows[0].n >= max) throw new HttpError(429, 'Çok fazla işlem yaptın, biraz sonra tekrar dene.')
  await db.execute({ sql: 'INSERT INTO aram_rate_events (kind, ip) VALUES (?, ?)', args: [kind, ip] })
  // Eski kayıtları ara sıra temizle.
  if (Math.random() < 0.05) await db.execute("DELETE FROM aram_rate_events WHERE created_at < datetime('now', '-1 day')")
}
