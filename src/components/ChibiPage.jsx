import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertCircle,
  ArrowRight,
  Download,
  ImagePlus,
  LoaderCircle,
  RotateCcw,
  Sparkles,
  Upload,
  WandSparkles,
} from 'lucide-react'
import {
  DEFAULT_CHIBI_PROMPT,
  fetchGeneratedImageAsFile,
  generateChibi,
  validateChibiFile,
} from '../services/chibiClient'
import './ChibiPage.css'

const PROMPT_STORAGE_KEY = 'pindou-chibi-prompt'

const LEVELS = [
  {
    id: 'soft',
    title: '软萌',
    desc: '头身更圆、眼睛更大',
  },
  {
    id: 'standard',
    title: '标准 Q',
    desc: '可爱与辨识度平衡',
  },
  {
    id: 'light',
    title: '轻 Q',
    desc: '保留更多成人比例',
  },
]

const RATIOS = ['1:1', '3:4', '4:5', '16:9', '9:16']
const RESOLUTIONS = ['1.5K', '2K']

function readSavedPrompt() {
  try {
    return localStorage.getItem(PROMPT_STORAGE_KEY) || DEFAULT_CHIBI_PROMPT
  } catch {
    return DEFAULT_CHIBI_PROMPT
  }
}

export default function ChibiPage({ onUseInQuantizer }) {
  const inputRef = useRef(null)
  const [file, setFile] = useState(null)
  const [previewUrl, setPreviewUrl] = useState('')
  const [prompt, setPrompt] = useState(readSavedPrompt)
  const [qLevel, setQLevel] = useState('standard')
  const [ratio, setRatio] = useState('1:1')
  const [resolution, setResolution] = useState('2K')
  const [preserveFraming, setPreserveFraming] = useState(true)
  const [dragActive, setDragActive] = useState(false)
  const [phase, setPhase] = useState('idle')
  const [error, setError] = useState('')
  const [result, setResult] = useState(null)
  const [serviceStatus, setServiceStatus] = useState(null)
  const [transferError, setTransferError] = useState('')
  const [transferring, setTransferring] = useState(false)

  const activeLevel = useMemo(
    () => LEVELS.find(level => level.id === qLevel) || LEVELS[1],
    [qLevel]
  )

  useEffect(() => {
    try {
      localStorage.setItem(PROMPT_STORAGE_KEY, prompt)
    } catch {
      // 浏览器禁用本地存储时仍可正常生成，只是不记住提示词。
    }
  }, [prompt])

  useEffect(() => {
    let cancelled = false
    fetch('/api/chibi')
      .then(response => {
        if (!response.ok) throw new Error('CHIBI_STATUS_UNAVAILABLE')
        return response.json()
      })
      .then(data => {
        if (!cancelled) setServiceStatus(data)
      })
      .catch(() => {
        if (!cancelled) setServiceStatus({ configured: false })
      })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(
    () => () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl)
    },
    [previewUrl]
  )

  const chooseFile = nextFile => {
    const fileError = validateChibiFile(nextFile)
    if (fileError) {
      setError(fileError)
      return
    }
    if (previewUrl) URL.revokeObjectURL(previewUrl)
    setFile(nextFile)
    setPreviewUrl(URL.createObjectURL(nextFile))
    setResult(null)
    setError('')
    setTransferError('')
    setPhase('idle')
  }

  const handleDrop = event => {
    event.preventDefault()
    setDragActive(false)
    chooseFile(event.dataTransfer.files?.[0])
  }

  const handleGenerate = async () => {
    if (!file || phase === 'generating') return
    setPhase('generating')
    setError('')
    setTransferError('')
    try {
      const data = await generateChibi({
        file,
        prompt,
        ratio,
        resolution,
        qLevel,
        preserveFraming,
      })
      setResult(data)
      setPhase('success')
    } catch (generationError) {
      setError(generationError.message || '生成失败，请稍后重试。')
      setPhase('error')
    }
  }

  const handleUseInQuantizer = async () => {
    if (!result?.imageUrl || !onUseInQuantizer || transferring) return
    setTransferError('')
    setTransferring(true)
    try {
      const generatedFile = await fetchGeneratedImageAsFile(result.imageUrl)
      onUseInQuantizer(generatedFile)
    } catch (transferFailure) {
      setTransferError(
        transferFailure.message || '无法自动带入，请先打开原图保存，再手动上传到图片转拼豆。'
      )
    } finally {
      setTransferring(false)
    }
  }

  return (
    <main className="chibi-page">
      <header className="chibi-hero">
        <div>
          <span className="chibi-kicker">
            <Sparkles size={14} aria-hidden="true" />
            AI CHARACTER STUDIO
          </span>
          <h1>真人照片变 Q 版</h1>
          <p>保留人物特征，生成可爱漫画形象；成品可直接接着转换成拼豆图纸。</p>
        </div>
        <div className="chibi-model-badge">
          <span>云端模型</span>
          <strong>Seedream 5.5</strong>
          <small>最高 2K · 密钥仅服务端使用</small>
        </div>
      </header>

      {serviceStatus?.configured === false && (
        <div className="chibi-service-note" role="status">
          <AlertCircle size={16} aria-hidden="true" />
          <span>
            生成服务尚未配置。请在项目的环境变量中添加 <code>ARK_API_KEY</code>，重启后再试。
          </span>
        </div>
      )}

      <div className="chibi-workspace">
        <section className="chibi-panel chibi-controls" aria-label="Q 版生成设置">
          <div className="chibi-panel-heading">
            <span>01</span>
            <div>
              <h2>上传人物照片</h2>
              <p>正脸、半身照的效果通常最好</p>
            </div>
          </div>

          <input
            ref={inputRef}
            className="chibi-file-input"
            type="file"
            accept="image/jpeg,image/png,image/webp,.heic,.heif"
            onChange={event => chooseFile(event.target.files?.[0])}
          />
          {previewUrl ? (
            <div className="chibi-upload-preview">
              <img src={previewUrl} alt="待转换的人物照片" />
              <div className="chibi-file-meta">
                <span>{file?.name}</span>
                <button type="button" onClick={() => inputRef.current?.click()}>
                  更换照片
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              className={`chibi-dropzone${dragActive ? ' is-dragging' : ''}`}
              onClick={() => inputRef.current?.click()}
              onDragEnter={() => setDragActive(true)}
              onDragOver={event => event.preventDefault()}
              onDragLeave={() => setDragActive(false)}
              onDrop={handleDrop}
            >
              <span className="chibi-upload-icon">
                <ImagePlus size={25} aria-hidden="true" />
              </span>
              <strong>点击选择，或把照片拖到这里</strong>
              <small>JPG / PNG / WebP / HEIC，最大 20 MB</small>
            </button>
          )}

          <div className="chibi-field">
            <div className="chibi-label-row">
              <label htmlFor="chibi-prompt">画面提示词</label>
              <button
                type="button"
                className="chibi-text-button"
                onClick={() => setPrompt(DEFAULT_CHIBI_PROMPT)}
              >
                <RotateCcw size={13} aria-hidden="true" />
                恢复默认
              </button>
            </div>
            <textarea
              id="chibi-prompt"
              value={prompt}
              maxLength={1200}
              onChange={event => setPrompt(event.target.value)}
            />
            <div className="chibi-prompt-meta">
              <span>会保留人物身份特征，并自动加入所选 Q 版程度。</span>
              <span>{prompt.length} / 1200</span>
            </div>
          </div>

          <fieldset className="chibi-field chibi-fieldset">
            <legend>Q 版程度</legend>
            <div className="chibi-level-grid">
              {LEVELS.map(level => (
                <button
                  key={level.id}
                  type="button"
                  className={`chibi-choice ${qLevel === level.id ? 'is-selected' : ''}`}
                  onClick={() => setQLevel(level.id)}
                  aria-pressed={qLevel === level.id}
                >
                  <strong>{level.title}</strong>
                  <span>{level.desc}</span>
                </button>
              ))}
            </div>
          </fieldset>

          <div className="chibi-setting-row">
            <fieldset className="chibi-field chibi-fieldset">
              <legend>画面比例</legend>
              <div className="chibi-segment chibi-ratio-grid">
                {RATIOS.map(value => (
                  <button
                    key={value}
                    type="button"
                    className={ratio === value ? 'is-selected' : ''}
                    onClick={() => setRatio(value)}
                    aria-pressed={ratio === value}
                  >
                    {value}
                  </button>
                ))}
              </div>
            </fieldset>
            <fieldset className="chibi-field chibi-fieldset">
              <legend>清晰度</legend>
              <div className="chibi-segment">
                {RESOLUTIONS.map(value => (
                  <button
                    key={value}
                    type="button"
                    className={resolution === value ? 'is-selected' : ''}
                    onClick={() => setResolution(value)}
                    aria-pressed={resolution === value}
                  >
                    {value}
                  </button>
                ))}
              </div>
            </fieldset>
          </div>

          <label className="chibi-switch-row">
            <span>
              <strong>尽量保留原图构图</strong>
              <small>保留人物姿态、镜头角度与场景关系</small>
            </span>
            <input
              type="checkbox"
              checked={preserveFraming}
              onChange={event => setPreserveFraming(event.target.checked)}
            />
            <i aria-hidden="true" />
          </label>

          {error && phase !== 'error' && (
            <p className="chibi-inline-error">
              <AlertCircle size={15} aria-hidden="true" />
              {error}
            </p>
          )}

          <button
            type="button"
            className="chibi-generate"
            onClick={handleGenerate}
            disabled={!file || phase === 'generating'}
          >
            {phase === 'generating' ? (
              <LoaderCircle className="chibi-spin" size={19} aria-hidden="true" />
            ) : (
              <WandSparkles size={19} aria-hidden="true" />
            )}
            {phase === 'generating' ? '正在画 Q 版…' : `生成 ${activeLevel.title} 形象`}
          </button>
          <p className="chibi-cost-hint">每次生成会调用一次云端图片模型。</p>
        </section>

        <section className="chibi-panel chibi-result-panel" aria-live="polite">
          <div className="chibi-panel-heading chibi-result-heading">
            <span>02</span>
            <div>
              <h2>预览与导出</h2>
              <p>{result ? `${result.size} 高清 Q 版图` : '生成结果会显示在这里'}</p>
            </div>
          </div>

          <div className={`chibi-canvas is-${phase}`}>
            {phase === 'generating' && (
              <div className="chibi-generating">
                <span className="chibi-orbit">
                  <Sparkles size={27} aria-hidden="true" />
                </span>
                <strong>正在画 Q 版…</strong>
                <p>云端通常需要几十秒，请保持页面打开</p>
                <span className="chibi-progress-line" />
              </div>
            )}

            {phase === 'success' && result && (
              <img className="chibi-result-image" src={result.imageUrl} alt="生成的 Q 版人物" />
            )}

            {phase === 'error' && (
              <div className="chibi-error-state">
                <span>
                  <AlertCircle size={25} aria-hidden="true" />
                </span>
                <strong>这次没有画出来</strong>
                <p>{error}</p>
                <button type="button" onClick={handleGenerate}>
                  再试一次
                </button>
              </div>
            )}

            {phase === 'idle' && (
              <div className="chibi-empty-state">
                <div className="chibi-demo-frame">
                  <img src="/chibi-demo.jpg" alt="Q 版人物效果示例" />
                  <span>效果示例</span>
                </div>
                <div>
                  <strong>上传照片，开始你的 Q 版形象</strong>
                  <p>提示词可以随时修改，也会自动记住你的版本。</p>
                </div>
              </div>
            )}
          </div>

          {phase === 'success' && result && (
            <div className="chibi-result-actions">
              <a
                className="chibi-secondary-action"
                href={result.imageUrl}
                target="_blank"
                rel="noreferrer"
                download={result.imageUrl.startsWith('data:') ? 'q-chibi.png' : undefined}
              >
                <Download size={17} aria-hidden="true" />
                打开并下载原图
              </a>
              <button
                type="button"
                className="chibi-primary-action"
                onClick={handleUseInQuantizer}
                disabled={transferring}
              >
                {transferring ? (
                  <LoaderCircle className="chibi-spin" size={17} aria-hidden="true" />
                ) : (
                  <ArrowRight size={17} aria-hidden="true" />
                )}
                {transferring ? '正在带入…' : '继续转成拼豆图纸'}
              </button>
            </div>
          )}
          {transferError && <p className="chibi-transfer-error">{transferError}</p>}

          <div className="chibi-privacy-note">
            <Upload size={15} aria-hidden="true" />
            照片只用于本次云端生成；本功能不会把原图保存到浏览器或拼豆作品库。
          </div>
        </section>
      </div>
    </main>
  )
}
