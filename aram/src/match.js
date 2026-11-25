// Maç verisiyle ilgili ortak sabitler ve biçimlendiriciler (admin formu, maç geçmişi, maç detayı).
export const TEAM_SIZE = 5

export const TEAMS = [
  { key: 'blue', name: 'Mavi Takım', short: 'Mavi' },
  { key: 'red', name: 'Kırmızı Takım', short: 'Kırmızı' },
]

export const teamOf = (key) => TEAMS.find((team) => team.key === key)

export function formatMatchDate(playedAt, options = { day: '2-digit', month: 'short', year: 'numeric' }) {
  return new Date(`${String(playedAt).slice(0, 10)}T00:00`).toLocaleDateString('tr-TR', options)
}
