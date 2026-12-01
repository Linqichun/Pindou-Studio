import { describe, expect, it, vi } from 'vitest'
import { handleChibiRequest } from './chibiService.js'

const IMAGE = 'data:image/jpeg;base64,/9j/2Q=='

describe('chibi service', () => {
  it('does not expose the API key in status responses', async () => {
    const result = await handleChibiRequest({
      method: 'GET',
      env: { ARK_API_KEY: 'secret-key' },
    })
    expect(result.status).toBe(200)
    expect(result.body).toEqual({
      configured: true,
      model: 'doubao-seedream-5-5-261028',
    })
    expect(JSON.stringify(result.body)).not.toContain('secret-key')
  })

  it('calls Ark with a server-side key and normalized options', async () => {
    const fetchImpl = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ data: [{ url: 'https://example.com/result.png' }] }),
    })
    const result = await handleChibiRequest({
      method: 'POST',
      env: { ARK_API_KEY: 'secret-key' },
      fetchImpl,
      body: {
        imageDataUrl: IMAGE,
        prompt: '画成可爱的Q版。',
        qLevel: 'soft',
        ratio: '3:4',
        resolution: '2K',
        preserveFraming: true,
      },
    })

    expect(result.status).toBe(200)
    expect(result.body.imageUrl).toBe('https://example.com/result.png')
    expect(fetchImpl).toHaveBeenCalledTimes(1)
    const [url, options] = fetchImpl.mock.calls[0]
    expect(url).toBe('https://ark.cn-beijing.volces.com/api/v3/images/generations')
    expect(options.headers.Authorization).toBe('Bearer secret-key')
    const payload = JSON.parse(options.body)
    expect(payload.model).toBe('doubao-seedream-5-5-261028')
    expect(payload.size).toBe('1728x2304')
    expect(payload.prompt).toContain('约2.2–2.5头身')
    expect(payload.prompt).toContain('沿用原图的构图')
  })

  it('rejects unsupported request sizes before calling upstream', async () => {
    const fetchImpl = vi.fn()
    const result = await handleChibiRequest({
      method: 'POST',
      env: { ARK_API_KEY: 'secret-key' },
      fetchImpl,
      body: {
        imageDataUrl: IMAGE,
        prompt: 'Q版',
        ratio: '2:1',
        resolution: '2K',
      },
    })
    expect(result.status).toBe(400)
    expect(fetchImpl).not.toHaveBeenCalled()
  })
})
