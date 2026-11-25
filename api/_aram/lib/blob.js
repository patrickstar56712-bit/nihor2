import { del } from '@vercel/blob'

// Sadece kendi Blob depomuzdaki dosyalar kabul edilir (dışarıdan link verilemez).
export function isBlobUrl(value) {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && url.hostname.endsWith('.public.blob.vercel-storage.com')
  } catch {
    return false
  }
}

const DELETE_TIMEOUT_MS = 5000

// Artık kullanılmayan resmi siler; silinemezse veya Blob API yanıt vermezse işlemi bozmaz/bekletmez, sadece loglar.
export async function deleteBlob(url) {
  if (!url || !isBlobUrl(url)) return
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), DELETE_TIMEOUT_MS)
  try {
    await del(url, { abortSignal: controller.signal })
  } catch (error) {
    console.error('Resim silinemedi:', url, error.message)
  } finally {
    clearTimeout(timer)
  }
}
