import { requireAdmin } from '../../lib/auth.js'
import { handle } from '../../lib/http.js'
import { handleUpload } from '../../lib/upload.js'

export const POST = handle(async (request) => {
  await requireAdmin(request)
  return handleUpload(request)
})
