import { put } from '@vercel/blob'
import { HttpError, json } from './http.js'

const TYPES = { 'image/webp': 'webp', 'image/png': 'png', 'image/jpeg': 'jpg' }
// Klasör → en büyük dosya boyutu (Vercel fonksiyon gövde sınırı 4.5 MB).
const FOLDERS = { avatars: 1024 * 1024, matches: 4 * 1024 * 1024 }

// multipart "file" alanındaki resmi Blob'a yükler, { url } döndürür.
export async function handleUpload(request) {
  const folder = new URL(request.url).searchParams.get('folder') ?? 'avatars'
  const maxSize = FOLDERS[folder]
  if (!maxSize) throw new HttpError(400, 'Geçersiz klasör.')

  let form
  try {
    form = await request.formData()
  } catch {
    throw new HttpError(400, 'Dosya bekleniyor.')
  }
  const file = form.get('file')
  if (!(file instanceof Blob) || !file.size) throw new HttpError(400, 'Dosya bekleniyor.')
  const extension = TYPES[file.type]
  if (!extension) throw new HttpError(415, 'Sadece PNG, JPG veya WebP yüklenebilir.')
  if (file.size > maxSize) throw new HttpError(413, `Dosya en fazla ${maxSize / 1024 / 1024} MB olabilir.`)

  const blob = await put(`${folder}/${crypto.randomUUID()}.${extension}`, file, { access: 'public', contentType: file.type })
  return json({ url: blob.url }, { status: 201, headers: { 'Cache-Control': 'no-store' } })
}
