import { SignJWT, jwtVerify } from 'jose'
import { getDb } from './db.js'
import { HttpError } from './http.js'

const COOKIE = 'aram_session'
const MAX_AGE = 7 * 24 * 60 * 60

const secretKey = () => new TextEncoder().encode(process.env.ARAM_JWT_SECRET)

function cookie(request, value, maxAge) {
  const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : ''
  return `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`
}

function readCookie(request) {
  const header = request.headers.get('cookie') ?? ''
  const match = header.split(/;\s*/).find((part) => part.startsWith(`${COOKIE}=`))
  return match?.slice(COOKIE.length + 1)
}

export async function sessionCookie(request, admin) {
  const token = await new SignJWT({ username: admin.username })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(String(admin.id))
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE}s`)
    .sign(secretKey())
  return cookie(request, token, MAX_AGE)
}

export function clearedCookie(request) {
  return cookie(request, '', 0)
}

// Oturumdaki moderatörü döndürür; oturum yoksa, süresi dolduysa veya hesap silindiyse null.
export async function getAdmin(request) {
  const token = readCookie(request)
  if (!token) return null
  try {
    const { payload } = await jwtVerify(token, secretKey(), { algorithms: ['HS256'] })
    const { rows } = await getDb().execute({ sql: 'SELECT id, username FROM aram_admins WHERE id = ?', args: [Number(payload.sub)] })
    return rows[0] ? { id: rows[0].id, username: rows[0].username } : null
  } catch {
    return null
  }
}

export async function requireAdmin(request) {
  const admin = await getAdmin(request)
  if (!admin) throw new HttpError(401, 'Bu işlem için giriş yapmalısın.')
  return admin
}
