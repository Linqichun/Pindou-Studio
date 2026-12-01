import {
  DEFAULT_CHIBI_PROMPT,
  buildChibiPrompt,
  resolveChibiSize,
} from '../shared/chibi.js'

export const DEFAULT_MODEL = 'doubao-seedream-5-5-261028'
export const DEFAULT_API_BASE_URL = 'https://ark.cn-beijing.volces.com/api/v3'

const MAX_PROMPT_LENGTH = 1200
// Vercel 的请求体有固定上限。前端会把照片压到该范围以内，服务端再做一次硬校验。
const MAX_IMAGE_DATA_URL_LENGTH = 3_600_000
const IMAGE_DATA_URL_RE = /^data:image\/(?:jpeg|png|webp);base64,[a-z0-9+/=\s]+$/i

function json(status, body, extraHeaders = {}) {
  return {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...extraHeaders,
    },
    body,
  }
}

function parseBody(body) {
  if (!body) return {}
  if (typeof body === 'object') return body
  try {
    return JSON.parse(body)
  } catch {
    return null
  }
}

export function getChibiConfig(env = process.env) {
  return {
    configured: Boolean(env.ARK_API_KEY),
    model: env.ARK_IMAGE_MODEL || DEFAULT_MODEL,
  }
}

export async function handleChibiRequest({
  method = 'GET',
  body,
  env = process.env,
  fetchImpl = globalThis.fetch,
} = {}) {
  if (method === 'OPTIONS') {
    return { status: 204, headers: { Allow: 'GET, POST, OPTIONS' }, body: null }
  }

  if (method === 'GET') {
    return json(200, getChibiConfig(env))
  }

  if (method !== 'POST') {
    return json(405, { error: '只支持 GET 和 POST 请求。' }, { Allow: 'GET, POST, OPTIONS' })
  }

  const payload = parseBody(body)
  if (!payload) return json(400, { error: '请求内容不是有效的 JSON。' })

  const apiKey = env.ARK_API_KEY
  if (!apiKey) {
    return json(503, {
      error: '服务端尚未配置 ARK_API_KEY，请先在环境变量中添加火山方舟 API Key。',
      code: 'ARK_API_KEY_MISSING',
    })
  }

  const imageDataUrl = String(payload.imageDataUrl || '').trim()
  if (!imageDataUrl || !IMAGE_DATA_URL_RE.test(imageDataUrl)) {
    return json(400, { error: '请上传 JPG、PNG 或 WebP 图片。' })
  }
  if (imageDataUrl.length > MAX_IMAGE_DATA_URL_LENGTH) {
    return json(413, { error: '图片压缩后仍然过大，请换一张尺寸更小的照片。' })
  }

  const basePrompt = String(payload.prompt || DEFAULT_CHIBI_PROMPT).trim()
  if (!basePrompt) return json(400, { error: '提示词不能为空。' })
  if (basePrompt.length > MAX_PROMPT_LENGTH) {
    return json(400, { error: `提示词不能超过 ${MAX_PROMPT_LENGTH} 个字符。` })
  }

  const qLevel = ['soft', 'standard', 'light'].includes(payload.qLevel)
    ? payload.qLevel
    : 'standard'
  const ratio = String(payload.ratio || '1:1')
  const resolution = String(payload.resolution || '2K')
  const size = resolveChibiSize(ratio, resolution)
  if (!size) return json(400, { error: '不支持的图片比例或清晰度。' })

  const prompt = buildChibiPrompt(basePrompt, qLevel, payload.preserveFraming !== false)
  const apiBaseUrl = (env.ARK_API_BASE_URL || DEFAULT_API_BASE_URL).replace(/\/+$/, '')
  const model = env.ARK_IMAGE_MODEL || DEFAULT_MODEL

  let upstream
  try {
    upstream = await fetchImpl(`${apiBaseUrl}/images/generations`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        prompt,
        image: imageDataUrl,
        size,
        output_format: 'png',
        background: 'opaque',
        response_format: 'url',
        watermark: false,
      }),
      signal:
        typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
          ? AbortSignal.timeout(270_000)
          : undefined,
    })
  } catch (error) {
    const timedOut = error?.name === 'TimeoutError' || error?.name === 'AbortError'
    return json(timedOut ? 504 : 502, {
      error: timedOut
        ? '云端画图超时，请稍后重试。'
        : '暂时无法连接云端画图服务，请稍后重试。',
      code: timedOut ? 'ARK_TIMEOUT' : 'ARK_NETWORK_ERROR',
    })
  }

  let data
  try {
    data = await upstream.json()
  } catch {
    return json(502, { error: '云端服务返回了无法识别的结果。', code: 'ARK_BAD_RESPONSE' })
  }

  if (!upstream.ok) {
    const upstreamMessage =
      data?.error?.message || data?.message || `云端画图失败（HTTP ${upstream.status}）。`
    return json(upstream.status === 429 ? 429 : 502, {
      error:
        upstream.status === 401 || upstream.status === 403
          ? '火山方舟 API Key 无效或没有图片生成权限。'
          : upstreamMessage,
      code: 'ARK_GENERATION_FAILED',
    })
  }

  const generated = data?.data?.[0]
  const imageUrl = generated?.url || ''
  const imageData = generated?.b64_json
    ? `data:image/png;base64,${generated.b64_json}`
    : ''
  if (!imageUrl && !imageData) {
    return json(502, { error: '云端没有返回生成图片，请重试。', code: 'ARK_EMPTY_RESULT' })
  }

  return json(200, {
    imageUrl: imageUrl || imageData,
    model,
    size,
    expiresInSeconds: imageUrl ? 24 * 60 * 60 : null,
  })
}
