import { isBlobUrl } from './blob.js'
import { getDb } from './db.js'
import { HttpError } from './http.js'

export const DEFAULT_TAG = 'TR1'

// Gövdeden gelen oyuncu alanlarını doğrular; sadece gönderilen alanları (DB kolon adlarıyla) döndürür.
export function parsePlayer(body, { partial }) {
  const fields = {}
  if (!partial || body.gameName !== undefined) {
    const gameName = typeof body.gameName === 'string' ? body.gameName.trim().replace(/\s+/g, ' ') : ''
    if (!gameName || gameName.length > 32) throw new HttpError(400, 'Oyundaki ad 1-32 karakter olmalı.')
    fields.game_name = gameName
  }
  // Tag girilmezse varsayılan TR1
  if (!partial || body.tag !== undefined) {
    const tag = typeof body.tag === 'string' ? body.tag.trim().replace(/^#/, '') : ''
    if (tag.length > 10) throw new HttpError(400, 'Tag en fazla 10 karakter olabilir.')
    fields.tag = tag || DEFAULT_TAG
  }
  // Oyun içi ad: maç sonu özetindeki isim (metinden maç eklerken bununla eşleşir). Boş → null.
  if (body.ingameName !== undefined) {
    const ingameName = typeof body.ingameName === 'string' ? body.ingameName.trim().replace(/\s+/g, ' ') : ''
    if (ingameName.length > 32) throw new HttpError(400, 'Oyun içi ad en fazla 32 karakter olabilir.')
    fields.ingame_name = ingameName || null
  }
  if (body.avatarUrl !== undefined) {
    if (body.avatarUrl !== null && !isBlobUrl(body.avatarUrl)) throw new HttpError(400, 'Geçersiz profil resmi adresi.')
    fields.avatar_url = body.avatarUrl
  }
  if (body.isActive !== undefined) {
    if (typeof body.isActive !== 'boolean') throw new HttpError(400, 'Geçersiz aktiflik değeri.')
    fields.is_active = body.isActive ? 1 : 0
  }
  return fields
}

// Aynı isimde (büyük/küçük harf fark etmeksizin) oyuncu varsa 409.
export async function assertUniqueName(gameName, exceptId = null) {
  const { rows } = await getDb().execute({
    sql: 'SELECT id FROM aram_players WHERE game_name = ? COLLATE NOCASE AND id IS NOT ?',
    args: [gameName, exceptId],
  })
  if (rows.length) throw new HttpError(409, `"${gameName}" adında bir oyuncu zaten var.`)
}

// Oyun içi ad başka bir oyuncunun oyun içi adı veya nick'i olamaz (metinden eklerken karışmasın).
export async function assertUniqueIngameName(ingameName, exceptId = null) {
  if (!ingameName) return
  const { rows } = await getDb().execute({
    sql: `SELECT game_name FROM aram_players
          WHERE (ingame_name = ?1 COLLATE NOCASE OR game_name = ?1 COLLATE NOCASE) AND id IS NOT ?2`,
    args: [ingameName, exceptId],
  })
  if (rows.length) throw new HttpError(409, `"${ingameName}" adı zaten ${rows[0].game_name} oyuncusunda kullanılıyor.`)
}

export async function insertPlayer(fields, createdBy = null) {
  await assertUniqueName(fields.game_name)
  await assertUniqueIngameName(fields.ingame_name)
  const result = await getDb().execute({
    sql: 'INSERT INTO aram_players (game_name, ingame_name, tag, avatar_url, created_by) VALUES (?, ?, ?, ?, ?)',
    args: [fields.game_name, fields.ingame_name ?? null, fields.tag ?? null, fields.avatar_url ?? null, createdBy],
  })
  return {
    id: Number(result.lastInsertRowid),
    gameName: fields.game_name,
    ingameName: fields.ingame_name ?? null,
    tag: fields.tag ?? null,
    avatarUrl: fields.avatar_url ?? null,
  }
}
