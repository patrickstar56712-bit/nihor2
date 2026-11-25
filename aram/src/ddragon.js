import { escapeHtml } from './ui.js'

// Riot Data Dragon: LoL şampiyon ve eşya verileri (Türkçe). Her yeni yamada otomatik güncellenir.
const DDRAGON = 'https://ddragon.leagueoflegends.com'
const LANG = 'tr_TR'

let versionPromise
let version = null // ilk yüklemeden sonra senkron kullanım için (ikon adresleri)
let championsPromise
let itemsPromise

export function getVersion() {
  versionPromise ??= fetch(`${DDRAGON}/api/versions.json`)
    .then((response) => response.json())
    .then((versions) => (version = versions[0]))
    .catch((error) => {
      versionPromise = null // sonra tekrar denensin
      throw error
    })
  return versionPromise
}

// Sayfayı bekletmeden: en fazla `ms` kadar bekler; Data Dragon'a ulaşılamazsa ikonlar metinle gösterilir.
export function ddragonReady(ms = 1500) {
  const ready = Promise.all([getVersion(), getChampions()]).catch(() => null)
  return Promise.race([ready, new Promise((resolve) => setTimeout(resolve, ms))])
}

async function data(file) {
  const v = await getVersion()
  const response = await fetch(`${DDRAGON}/cdn/${v}/data/${LANG}/${file}.json`)
  if (!response.ok) throw new Error(`LoL verisi alınamadı (${file})`)
  return (await response.json()).data
}

// ---------- Şampiyonlar ----------

export function getChampions() {
  championsPromise ??= data('champion').then((champions) => {
    const list = Object.values(champions)
      .map((champion) => ({ id: champion.id, name: champion.name }))
      .sort((a, b) => a.name.localeCompare(b.name, 'tr'))
    championNames = new Map(list.map((champion) => [champion.id, champion.name]))
    return list
  })
  return championsPromise
}

let championNames = new Map()
export const championName = (id) => championNames.get(id) ?? id

// Metinden şampiyon bulmak için: sadece harf/rakam, küçük harf, Türkçe karakterler sadeleşmiş ("Kai'Sa" → "kaisa")
const championKey = (text) => String(text ?? '')
  .toLocaleLowerCase('tr').replace(/ı/g, 'i').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '')

let lookupPromise
// İsim → şampiyon id'si. Türkçe ad, İngilizce ad ve id'nin hepsiyle eşleşir (ör. "Wukong", "MonkeyKing", "Nunu ve Willump", "Nunu & Willump").
export function getChampionLookup() {
  lookupPromise ??= (async () => {
    const v = await getVersion()
    const [tr, en] = await Promise.all([
      getChampions(),
      fetch(`${DDRAGON}/cdn/${v}/data/en_US/champion.json`).then((response) => response.json()).then((json) => Object.values(json.data)).catch(() => []),
    ])
    const map = new Map()
    for (const champion of [...tr, ...en]) {
      map.set(championKey(champion.name), champion.id)
      map.set(championKey(champion.id), champion.id)
    }
    return (name) => map.get(championKey(name)) ?? null
  })()
  return lookupPromise
}

export function championIconUrl(id) {
  return version ? `${DDRAGON}/cdn/${version}/img/champion/${id}.png` : null
}

// Küçük şampiyon ikonu (sürüm bilinmiyorsa adın baş harfleri)
export function championIcon(id, className = '') {
  if (!id) return ''
  const url = championIconUrl(id)
  const title = escapeHtml(championName(id))
  return url
    ? `<img class="champ-icon ${className}" src="${url}" alt="${title}" title="${title}" loading="lazy">`
    : `<span class="champ-icon champ-icon-text ${className}" title="${title}">${escapeHtml(id.slice(0, 2))}</span>`
}

// ---------- Eşyalar ----------

// Admin listesinde gruplama için kategori
export const ITEM_CATEGORIES = [
  { key: 'boots', title: 'Botlar' },
  { key: 'completed', title: 'Tamamlanmış eşyalar' },
  { key: 'component', title: 'Ara eşyalar' },
  { key: 'starter', title: 'Başlangıç eşyaları' },
  { key: 'consumable', title: 'İksir / tüketilebilir / totem' },
  { key: 'mode', title: 'Diğer modlar (Arena vb.)' },
  { key: 'other', title: 'Satılmayan / özel eşyalar' },
]

function categoryOf(item) {
  const tags = item.tags ?? []
  // Sihirdar Vadisi (11) ve ARAM (12) dışındaki modlara özel eşyalar (ör. Arena)
  if (!item.maps?.['11'] && !item.maps?.['12']) return 'mode'
  if (tags.includes('Boots')) return 'boots'
  if (tags.includes('Consumable') || tags.includes('Trinket')) return 'consumable'
  if (!item.gold?.purchasable) return 'other'
  if (item.into?.length) return 'component'
  if (item.from?.length) return 'completed'
  return 'starter'
}

// Aynı isimli kopyalardan hangisi gösterilsin: önce Sihirdar Vadisi/ARAM'da satılan asıl eşya, Arena kopyası en son.
const itemScore = (item) => (item.maps?.['12'] ? 4 : 0) + (item.maps?.['11'] ? 2 : 0) + (item.gold?.purchasable ? 1 : 0)

// Riot listesindeki bütün eşyalar (aynı isimli tekrarlar tek sayılır).
export function getAllItems() {
  itemsPromise ??= data('item').then((items) => {
    const byName = new Map()
    for (const [id, item] of Object.entries(items)) {
      if (!item.name) continue
      const current = byName.get(item.name)
      if (!current || itemScore(item) > itemScore(current)) byName.set(item.name, { id, ...item })
    }
    return [...byName.values()]
      .map((item) => ({ id: item.id, name: item.name, gold: item.gold?.total ?? 0, category: categoryOf(item) }))
      .sort((a, b) => b.gold - a.gold || a.name.localeCompare(b.name, 'tr'))
  })
  return itemsPromise
}

// Kura havuzu: istenmeyen işaretlenmemiş her eşya. Bot slotu botlardan, diğer 5 slot geri kalanlardan.
export async function getItemPool(excludedIds = []) {
  const skip = new Set(excludedIds)
  const items = (await getAllItems()).filter((item) => !skip.has(item.id))
  return {
    boots: items.filter((item) => item.category === 'boots'),
    legendary: items.filter((item) => item.category !== 'boots'),
  }
}

export function itemIcon(item) {
  const url = version ? `${DDRAGON}/cdn/${version}/img/item/${item.id}.png` : null
  const title = escapeHtml(`${item.name} · ${item.gold} altın`)
  return url
    ? `<img class="item-icon" src="${url}" alt="${title}" title="${title}" loading="lazy">`
    : `<span class="item-icon item-icon-text" title="${title}">${escapeHtml(item.name.slice(0, 2))}</span>`
}
