import { handleChibiRequest } from '../server/chibiService.js'

export const config = {
  maxDuration: 300,
}

export default async function handler(req, res) {
  const result = await handleChibiRequest({
    method: req.method,
    body: req.body,
    env: process.env,
  })

  res.statusCode = result.status
  for (const [key, value] of Object.entries(result.headers || {})) {
    res.setHeader(key, value)
  }
  if (result.body == null) {
    res.end()
    return
  }
  res.end(JSON.stringify(result.body))
}
