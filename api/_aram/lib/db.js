import { createClient } from '@libsql/client'

let client

// Turso bağlantısı; aynı fonksiyon örneği içinde tekrar kullanılır.
export function getDb() {
  client ??= createClient({
    url: process.env.ARAM_TURSO_DATABASE_URL,
    authToken: process.env.ARAM_TURSO_AUTH_TOKEN,
  })
  return client
}

// SQLite CURRENT_TIMESTAMP ("2026-10-17 18:30:00", UTC) → ISO ("2026-10-17T18:30:00Z")
export function toIsoUtc(value) {
  return value ? `${String(value).replace(' ', 'T')}Z` : null
}
