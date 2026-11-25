// Oturum yok/süresi doldu (401) durumunu ayırt etmek için.
export class AuthError extends Error {}

async function request(path, options = {}) {
  path = path.replace(/^\/api\//, '/api/aram/') // the ARAM API lives under /api/aram/*
  let response
  try {
    response = await fetch(path, { ...options, headers: { Accept: 'application/json', ...options.headers } })
  } catch {
    throw new Error('Sunucuya ulaşılamadı. İnternet bağlantını kontrol et.')
  }
  const data = await response.json().catch(() => null)
  if (response.status === 401) throw new AuthError(data?.error ?? 'Giriş yapmalısın.')
  if (!response.ok) throw new Error(data?.error ?? `İstek başarısız oldu (${response.status}).`)
  return data
}

// ---------- Tarayıcı içi önbellek (herkese açık veriler) ----------
// Bir kez gelen veri hafızada tutulur: sayfaya dönünce anında gösterilir, arka planda tazelenir.
// Tazelenen veri farklıysa dinleyicilere haber verilir (router sayfayı sessizce yeniden çizer).
const cache = new Map() // path → { data, at }
const inflight = new Map() // aynı anda aynı istek iki kez gitmesin
const listeners = new Set()
const FRESH_MS = 10_000 // bu süreden yeni veri tekrar sorulmaz

// Admin ve oturum istekleri hep sunucudan (önbelleksiz) alınır.
const isCacheable = (path) => !path.startsWith('/api/admin') && !path.startsWith('/api/auth')

function revalidate(path) {
  if (inflight.has(path)) return inflight.get(path)
  const promise = request(path)
    .then((data) => {
      const previous = cache.get(path)
      cache.set(path, { data, at: Date.now() })
      if (previous && JSON.stringify(previous.data) !== JSON.stringify(data)) listeners.forEach((listener) => listener(path))
      return data
    })
    .finally(() => inflight.delete(path))
  inflight.set(path, promise)
  return promise
}

export function getJson(path) {
  if (!isCacheable(path)) return request(path)
  const hit = cache.get(path)
  if (!hit) return revalidate(path)
  if (Date.now() - hit.at > FRESH_MS) revalidate(path).catch(() => {}) // arka planda tazele
  return Promise.resolve(hit.data)
}

// Veriyi önceden çek (ör. menü linkinin üzerine gelince).
export function prefetch(path) {
  const hit = cache.get(path)
  if (!hit || Date.now() - hit.at > FRESH_MS) revalidate(path).catch(() => {})
}

// Önbellekteki veri tazelenip değiştiğinde çağrılır.
export function onDataChange(listener) {
  listeners.add(listener)
}

// Bir şey değiştirildiğinde (maç/oyuncu eklendi vb.) önbellek temizlenir, sayfalar güncel veriyi çeker.
function invalidate() {
  cache.clear()
}

export async function sendJson(method, path, body) {
  const data = await request(path, { method, headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) })
  invalidate()
  return data
}

export async function uploadFile(path, file, filename) {
  const form = new FormData()
  form.append('file', file, filename)
  return request(path, { method: 'POST', body: form })
}
