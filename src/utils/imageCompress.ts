// Makes phone photos smaller before upload: at most 1920px on the longer side, saved as JPEG.
// Small images (under 1 MB and not oversized) are sent as they are, so screenshots stay sharp.

const MAX_SIDE = 1920
const QUALITY = 0.85

export async function compressImage(file: File): Promise<File> {
  if (!file.type.startsWith('image/'))
    return file

  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file)
  }
  catch {
    return file // not readable here; the server will check it
  }

  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height))
  if (scale === 1 && file.size < 1024 * 1024) {
    bitmap.close()

    return file
  }

  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)

  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#ffffff' // transparent parts of a PNG become white instead of black
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()

  const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', QUALITY))
  if (!blob || blob.size >= file.size)
    return file // keep the original if it was already smaller

  const name = file.name.replace(/\.[^.]+$/, '') || 'photo'

  return new File([blob], `${name}.jpg`, { type: 'image/jpeg' })
}

export function formatSize(bytes: number): string {
  return bytes < 1024 * 1024 ? `${Math.round(bytes / 1024)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`
}
