// Kriptografik rastgelelikle 0..max-1 arası tam sayı (Math.random'dan daha adil).
function randomInt(max) {
  const limit = Math.floor(0x100000000 / max) * max // modulo yanlılığını önlemek için
  const buffer = new Uint32Array(1)
  do crypto.getRandomValues(buffer)
  while (buffer[0] >= limit)
  return buffer[0] % max
}

// Fisher–Yates karıştırma; orijinal diziyi değiştirmez.
export function shuffle(items) {
  const result = [...items]
  for (let i = result.length - 1; i > 0; i--) {
    const j = randomInt(i + 1)
    ;[result[i], result[j]] = [result[j], result[i]]
  }
  return result
}

// Rastgele eşya seti: 1 bot + `count` farklı efsanevi eşya. exclude: aynı maçta başka oyuncuya çıkan eşyalar (tekrar etmesin diye).
export function randomKit({ boots, legendary }, count = 5, exclude = new Set()) {
  const pool = legendary.filter((item) => !exclude.has(item.id))
  const source = pool.length >= count ? pool : legendary
  return [boots[randomInt(boots.length)], ...shuffle(source).slice(0, count)].filter(Boolean)
}

// n elemandan k'lı tüm kombinasyonların indeksleri
function combinations(n, k, start = 0, picked = [], out = []) {
  if (picked.length === k) out.push([...picked])
  else for (let i = start; i < n; i++) combinations(n, k, i + 1, [...picked, i], out)
  return out
}

// KDA'ya göre dengeli kura: takım KDA toplamları birbirine en yakın bölünmeler arasından rastgele biri seçilir
// (her basışta farklı ama hep dengeli sonuç). ratingOf(id) → oyuncunun KDA'sı.
export function drawBalancedTeams(playerIds, ratingOf, teamSize = 5) {
  if (playerIds.length !== teamSize * 2) throw new Error(`Kura için tam ${teamSize * 2} oyuncu gerekli.`)
  const ratings = playerIds.map(ratingOf)
  const total = ratings.reduce((sum, value) => sum + value, 0)
  const splits = combinations(playerIds.length, teamSize).map((indexes) => {
    const sum = indexes.reduce((acc, index) => acc + ratings[index], 0)
    return { indexes, diff: Math.abs(total - 2 * sum) }
  })
  const best = Math.min(...splits.map((split) => split.diff))
  // En iyiye çok yakın olanlar (KDA toplam farkı en fazla +0.5) arasından rastgele seç
  const candidates = splits.filter((split) => split.diff <= best + 0.5)
  const chosen = candidates[randomInt(candidates.length)].indexes
  const blue = shuffle(chosen.map((index) => playerIds[index]))
  const red = shuffle(playerIds.filter((_, index) => !chosen.includes(index)))
  return randomInt(2) ? { blue, red } : { blue: red, red: blue }
}

// 10 oyuncuyu tamamen rastgele 5'e 5 böler.
export function drawTeams(playerIds, teamSize = 5) {
  if (playerIds.length !== teamSize * 2) throw new Error(`Kura için tam ${teamSize * 2} oyuncu gerekli.`)
  const mixed = shuffle(playerIds)
  return { blue: mixed.slice(0, teamSize), red: mixed.slice(teamSize) }
}
