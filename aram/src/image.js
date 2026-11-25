async function loadBitmap(file) {
  if (!file.type.startsWith('image/')) throw new Error('Lütfen bir resim dosyası seç.')
  try {
    return await createImageBitmap(file)
  } catch {
    throw new Error('Resim okunamadı, başka bir dosya dene.')
  }
}

// WebP desteklemeyen tarayıcılar PNG döndürür; sunucu ikisini de kabul eder.
async function canvasToBlob(canvas) {
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', 0.85))
  if (!blob) throw new Error('Resim işlenemedi.')
  return blob
}

// Profil resmini yüklemeden önce ortadan kare kırpar ve küçültür (yuvarlak avatara uygun, küçük dosya).
export async function toSquareAvatar(file, size = 512) {
  const bitmap = await loadBitmap(file)
  const side = Math.min(bitmap.width, bitmap.height)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = Math.min(size, side)
  canvas.getContext('2d').drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return canvasToBlob(canvas)
}

// Maç ekran görüntüsünü oranını koruyarak küçültür (yükleme sınırının altında kalsın, hızlı açılsın).
export async function compressImage(file, maxWidth = 1920) {
  const bitmap = await loadBitmap(file)
  const scale = Math.min(1, maxWidth / bitmap.width)
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return canvasToBlob(canvas)
}
