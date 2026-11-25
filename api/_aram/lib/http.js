export class HttpError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

export function json(data, init = {}) {
  return Response.json(data, init)
}

// Endpoint sarmalayıcı: HttpError → { error } yanıtı, beklenmeyen hatalar → 500 + log.
export function handle(fn) {
  return async (request) => {
    try {
      return await fn(request)
    } catch (error) {
      if (error instanceof HttpError) return json({ error: error.message }, { status: error.status })
      console.error(error)
      return json({ error: 'Sunucu hatası, tekrar dene.' }, { status: 500 })
    }
  }
}

export async function readJson(request) {
  if (!request.headers.get('content-type')?.includes('application/json')) throw new HttpError(415, 'JSON bekleniyor.')
  try {
    return await request.json()
  } catch {
    throw new HttpError(400, 'Geçersiz istek gövdesi.')
  }
}
