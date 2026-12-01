export const DEFAULT_CHIBI_PROMPT =
  '请将参考照片中的主体完整重绘为原创Q版日系漫画角色。人物约2.4–2.8头身，大头、圆脸短下巴、大眼、小鼻、小手足；保留发型轮廓、发色、肤色、眼镜或面部标记、服装主色和关键配饰。表情自然可爱，姿态与构图尽量参考原图；背景清晰时以简化Q版方式保留场景和重要道具，杂乱时改为干净柔和背景。使用精细线稿、平涂赛璐璐、少量高光、柔和不脏的色彩；五官可爱但不要幼童化。保持人物身份特征，避免写实照片感、普通成人比例、畸形手指、多余肢体、重复人物、文字、水印和边框。'

export const CHIBI_LEVELS = {
  soft: 'Q版程度再加强：约2.2–2.5头身，轮廓更圆润软萌，眼睛略大，但仍要保留原人物最容易识别的五官、发型和配饰。',
  standard: 'Q版程度适中：约2.4–2.8头身，可爱但不过分幼态，保留自然头身比例与人物气质。',
  light: '采用轻Q版：约3–3.5头身，适度放大头部和眼睛、简化四肢，整体仍保持漫画角色的自然感。',
}

export const CHIBI_ASPECTS = {
  '1:1': {
    '1.5K': [1536, 1536],
    '2K': [2048, 2048],
  },
  '3:4': {
    '1.5K': [1344, 1792],
    '2K': [1728, 2304],
  },
  '4:5': {
    '1.5K': [1408, 1760],
    '2K': [1824, 2272],
  },
  '16:9': {
    '1.5K': [2048, 1152],
    '2K': [2720, 1536],
  },
  '9:16': {
    '1.5K': [1152, 2048],
    '2K': [1536, 2720],
  },
}

export const CHIBI_RATIOS = Object.keys(CHIBI_ASPECTS)
export const CHIBI_RESOLUTIONS = ['1.5K', '2K']

export function resolveChibiSize(ratio = '1:1', resolution = '2K') {
  const size = CHIBI_ASPECTS[ratio]?.[resolution]
  return size ? `${size[0]}x${size[1]}` : null
}

export function buildChibiPrompt(basePrompt, qLevel = 'standard', preserveFraming = true) {
  const prompt = String(basePrompt || '').trim()
  const level = CHIBI_LEVELS[qLevel] || CHIBI_LEVELS.standard
  const framing = preserveFraming
    ? '请尽量沿用原图的构图、镜头角度和人物姿态。'
    : '可适度重新构图，让人物或主体更突出。'
  return [prompt, level, framing].filter(Boolean).join('\n')
}
