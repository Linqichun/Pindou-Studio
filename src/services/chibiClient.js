import { DEFAULT_CHIBI_PROMPT } from '../../shared/chibi.js'
import { heicToPngBlob } from '../utils/imageFormats'
import { isHeicFile } from '../utils/imageGuard'

const MAX_SOURCE_BYTES = 20 * 1024 * 1024
const MAX_DATA_URL_LENGTH = 3_500_000
const ACCEPTED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])

export { DEFAULT_CHIBI_PROMPT }

export function validateChibiFile(file) {
  if (!file) return '请先选择一张照片。'
  if (!ACCEPTED_TYPES.has(file.type) && !isHeicFile(file)) {
    return '目前支持 JPG、PNG、WebP 和 HEIC 图片。'
  }
  if (file.size > MAX_SOURCE_BYTES) return '原图不能超过 20 MB。'
  return ''
}

function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const image = new Image()
    image.onload = () => {
      URL.revokeObjectURL(url)
      resolve(image)
    }
    image.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('图片无法读取，请换一张照片。'))
    }
    image.src = url
  })
}

function paintToDataUrl(image, maxSide, quality) {
  const scale = Math.min(1, maxSide / Math.max(image.naturalWidth, image.naturalHeight))
  const width = Math.max(1, Math.round(image.naturalWidth * scale))
  const height = Math.max(1, Math.round(image.naturalHeight * scale))
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('浏览器无法处理这张图片。')
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, width, height)
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(image, 0, 0, width, height)
  return canvas.toDataURL('image/jpeg', quality)
}

export async function compressChibiImage(file) {
  const error = validateChibiFile(file)
  if (error) throw new Error(error)

  let source = file
  if (isHeicFile(file)) {
    try {
      source = await heicToPngBlob(file)
    } catch {
      throw new Error('HEIC 照片无法读取，请换一张 JPG 或 PNG 图片。')
    }
  }
  const image = await loadImage(source)
  const attempts = [
    [1536, 0.84],
    [1536, 0.74],
    [1280, 0.78],
    [1120, 0.72],
  ]
  for (const [maxSide, quality] of attempts) {
    const dataUrl = paintToDataUrl(image, maxSide, quality)
    if (dataUrl.length <= MAX_DATA_URL_LENGTH) return dataUrl
  }
  throw new Error('图片压缩后仍然过大，请换一张尺寸更小的照片。')
}

export async function generateChibi({ file, prompt, ratio, resolution, qLevel, preserveFraming }) {
  const imageDataUrl = await compressChibiImage(file)
  const response = await fetch('/api/chibi', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      imageDataUrl,
      prompt,
      ratio,
      resolution,
      qLevel,
      preserveFraming,
    }),
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    throw new Error(data.error || `生成失败（HTTP ${response.status}），请稍后重试。`)
  }
  if (!data.imageUrl) throw new Error('云端没有返回生成图片，请重试。')
  return data
}

export async function fetchGeneratedImageAsFile(imageUrl) {
  const response = await fetch(imageUrl)
  if (!response.ok) throw new Error('无法读取生成图片，请先打开原图再手动上传。')
  const blob = await response.blob()
  const extension = blob.type.includes('webp') ? 'webp' : 'png'
  return new File([blob], `q-chibi.${extension}`, {
    type: blob.type || 'image/png',
  })
}
