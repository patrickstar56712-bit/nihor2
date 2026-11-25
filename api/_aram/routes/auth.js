import bcrypt from 'bcryptjs'
import { clearedCookie, requireAdmin, sessionCookie } from '../lib/auth.js'
import { getDb } from '../lib/db.js'
import { HttpError, handle, json, readJson } from '../lib/http.js'

// Giriş işlemleri tek fonksiyonda (Vercel Hobby planında en fazla 12 fonksiyon):
//  GET                     → oturumdaki moderatör
//  POST ?action=login      → giriş
//  POST ?action=logout     → çıkış
const NO_STORE = { 'Cache-Control': 'no-store' }

export const GET = handle(async (request) => json(await requireAdmin(request), { headers: NO_STORE }))

// Kullanıcı yoksa da bir hash ile karşılaştırılır; böylece yanıt süresinden kullanıcı adının varlığı anlaşılmaz.
let dummyHash
const getDummyHash = async () => (dummyHash ??= await bcrypt.hash('aram-arena-dummy-password', 12))

async function login(request) {
  const { username, password } = await readJson(request)
  if (typeof username !== 'string' || typeof password !== 'string' || !username.trim() || !password) {
    throw new HttpError(400, 'Kullanıcı adı ve şifre gerekli.')
  }

  const { rows } = await getDb().execute({
    sql: 'SELECT id, username, password_hash FROM aram_admins WHERE username = ?',
    args: [username.trim()],
  })
  const admin = rows[0]
  const valid = await bcrypt.compare(password, admin?.password_hash ?? (await getDummyHash()))
  if (!admin || !valid) throw new HttpError(401, 'Kullanıcı adı veya şifre hatalı.')

  return json(
    { id: admin.id, username: admin.username },
    { headers: { 'Set-Cookie': await sessionCookie(request, admin), ...NO_STORE } },
  )
}

export const POST = handle(async (request) => {
  const action = new URL(request.url).searchParams.get('action')
  if (action === 'login') return login(request)
  if (action === 'logout') return json({ ok: true }, { headers: { 'Set-Cookie': clearedCookie(request), ...NO_STORE } })
  throw new HttpError(404, 'Bilinmeyen işlem.')
})
