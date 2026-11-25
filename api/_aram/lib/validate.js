import { getDb } from './db.js'
import { HttpError } from './http.js'

export const TEAM_SIZE = 5
export const TEAMS = ['blue', 'red']
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/

export function int(value, min, max, label) {
  if (!Number.isInteger(value) || value < min || value > max) throw new HttpError(400, `${label} ${min}-${max} arası tam sayı olmalı.`)
  return value
}

export function parseId(value, label = 'kayıt') {
  const id = Number(value)
  if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, `Geçersiz ${label}.`)
  return id
}

export function parseDate(value) {
  const date = typeof value === 'string' ? value : ''
  if (!DATE_PATTERN.test(date) || Number.isNaN(Date.parse(date))) throw new HttpError(400, 'Geçerli bir tarih gir.')
  return date
}

// Şampiyon: Data Dragon id'si (ör. "Ahri", "MonkeyKing") veya boş.
export function parseChampion(value) {
  if (value === null || value === undefined || value === '') return null
  if (typeof value !== 'string' || !/^[A-Za-z0-9]{1,40}$/.test(value)) throw new HttpError(400, 'Geçersiz şampiyon.')
  return value
}

// 10 oyuncu, her takımda 5, hepsi farklı. statsRequired=false ise K/D/A boş (null) olabilir.
export function parseLines(players, { statsRequired }) {
  if (!Array.isArray(players) || players.length !== TEAM_SIZE * 2) {
    throw new HttpError(400, `Maçta ${TEAM_SIZE * 2} oyuncu olmalı (her takımda ${TEAM_SIZE}).`)
  }
  const stat = (value, label) => (!statsRequired && (value === null || value === undefined) ? null : int(value, 0, 99, label))
  const lines = players.map((line) => {
    if (!TEAMS.includes(line?.team)) throw new HttpError(400, 'Her oyuncunun takımı Mavi veya Kırmızı olmalı.')
    const parsed = {
      playerId: parseId(line.playerId, 'oyuncu'),
      team: line.team,
      champion: parseChampion(line.champion),
      kills: stat(line.kills, 'Kill'),
      deaths: stat(line.deaths, 'Ölüm'),
      assists: stat(line.assists, 'Asist'),
    }
    const filled = [parsed.kills, parsed.deaths, parsed.assists].filter((value) => value !== null).length
    if (filled !== 0 && filled !== 3) throw new HttpError(400, 'Bir oyuncunun K / D / A değerlerinin üçü birden girilmeli veya üçü de boş bırakılmalı.')
    return parsed
  })
  for (const team of TEAMS) {
    if (lines.filter((line) => line.team === team).length !== TEAM_SIZE) throw new HttpError(400, `Her takımda tam ${TEAM_SIZE} oyuncu olmalı.`)
  }
  if (new Set(lines.map((line) => line.playerId)).size !== lines.length) throw new HttpError(400, 'Aynı oyuncu iki kez seçilemez.')
  return lines
}

// Oyuncular DB'de var mı, aktif mi? allowedInactive: sonradan pasifleşmiş ama maçta zaten olan oyuncular.
export async function assertPlayersExist(ids, allowedInactive = new Set()) {
  const { rows } = await getDb().execute({
    sql: `SELECT id, is_active FROM aram_players WHERE id IN (${ids.map(() => '?').join(', ')})`,
    args: ids,
  })
  if (rows.length !== ids.length) throw new HttpError(400, 'Seçilen oyunculardan biri bulunamadı.')
  if (rows.some((row) => row.is_active !== 1 && !allowedInactive.has(row.id))) throw new HttpError(400, 'Pasif oyuncu yeni maça eklenemez.')
}
