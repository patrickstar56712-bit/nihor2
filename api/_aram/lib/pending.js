import { getDb } from './db.js'
import { HttpError } from './http.js'

export async function findPending(id) {
  const { rows } = await getDb().execute({ sql: 'SELECT * FROM aram_pending_matches WHERE id = ?', args: [id] })
  if (!rows[0]) throw new HttpError(404, 'Onay bekleyen maç bulunamadı (onaylanmış veya reddedilmiş olabilir).')
  return { ...rows[0], data: JSON.parse(rows[0].data) }
}
