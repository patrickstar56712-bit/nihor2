import { requireAdmin } from '../lib/auth.js'
import { getDb } from '../lib/db.js'
import { HttpError, handle, json, readJson } from '../lib/http.js'

// Rastgele Eşya Kurası'nda dağıtılmayacak eşyalar.
//  GET            → herkese açık id listesi { ids }
//  GET ?admin=1   → moderatör: adlarıyla birlikte, önbelleksiz { items }
//  PUT            → moderatör: ekle / havuza geri al
const NO_STORE = { headers: { 'Cache-Control': 'no-store' } }

export const GET = handle(async (request) => {
  if (new URL(request.url).searchParams.has('admin')) {
    await requireAdmin(request)
    const { rows } = await getDb().execute('SELECT item_id, name FROM aram_excluded_items ORDER BY name')
    return json({ items: rows.map((row) => ({ id: row.item_id, name: row.name })) }, NO_STORE)
  }
  const { rows } = await getDb().execute('SELECT item_id FROM aram_excluded_items')
  return json({ ids: rows.map((row) => row.item_id) }, { headers: { 'Cache-Control': 's-maxage=30, stale-while-revalidate=300' } })
})

// Tek eşya: { itemId, name, excluded }  ·  Toplu: { items: [{ itemId, name }], excluded }
// excluded: true → istenmeyenlere ekle, false → havuza geri al
export const PUT = handle(async (request) => {
  await requireAdmin(request)
  const body = await readJson(request)
  if (typeof body.excluded !== 'boolean') throw new HttpError(400, 'Geçersiz istek.')
  const items = Array.isArray(body.items) ? body.items : [{ itemId: body.itemId, name: body.name }]
  if (!items.length || items.length > 1000) throw new HttpError(400, 'Geçersiz eşya listesi.')
  for (const item of items) {
    if (typeof item?.itemId !== 'string' || !/^\d{1,8}$/.test(item.itemId)) throw new HttpError(400, 'Geçersiz eşya.')
  }

  const statements = items.map((item) => (body.excluded
    ? {
      sql: 'INSERT INTO aram_excluded_items (item_id, name) VALUES (?, ?) ON CONFLICT(item_id) DO UPDATE SET name = excluded.name',
      args: [item.itemId, typeof item.name === 'string' ? item.name.slice(0, 80) : null],
    }
    : { sql: 'DELETE FROM aram_excluded_items WHERE item_id = ?', args: [item.itemId] }))
  await getDb().batch(statements, 'write')
  return json({ ok: true, count: items.length }, NO_STORE)
})
