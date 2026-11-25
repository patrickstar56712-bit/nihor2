import { handle } from '../lib/http.js'
import { rateLimit } from '../lib/ratelimit.js'
import { handleUpload } from '../lib/upload.js'

// Herkese açık resim yükleme (Grup Kurası: oyuncu profil resmi, maç ekran görüntüsü).
export const POST = handle(async (request) => {
  await rateLimit(request, 'upload', 20)
  return handleUpload(request)
})
