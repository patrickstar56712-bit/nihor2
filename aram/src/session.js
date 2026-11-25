import { getJson } from './api.js'

// Moderatör oturumu (navbar'daki Giriş/Panel yazısı için). Bir kez sorulur, giriş/çıkışta sıfırlanır.
let session = null

export function getSession() {
  session ??= getJson('/api/auth').catch(() => null)
  return session
}

export function resetSession() {
  session = null
}
