'use strict'

const crypto = require('node:crypto')
const fs = require('node:fs')
const fsp = fs.promises
const http = require('node:http')
const https = require('node:https')
const path = require('node:path')
const sharp = require('sharp')

// 加载本地 .env（无需额外 dotenv 依赖）
function loadEnvFile(envPath) {
  try {
    const raw = fs.readFileSync(envPath, 'utf8')
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim()
      if (!trimmed || trimmed.startsWith('#')) continue
      const eq = trimmed.indexOf('=')
      if (eq <= 0) continue
      const key = trimmed.slice(0, eq).trim()
      let val = trimmed.slice(eq + 1).trim()
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1)
      }
      if (!(key in process.env)) process.env[key] = val
    }
  } catch { /* ignore missing .env */ }
}

loadEnvFile(path.join(__dirname, '.env'))

const PORT = Number(process.env.PORT || 4178)
const HOST = process.env.HOST || '127.0.0.1'
const BASE_PATH = (process.env.BASE_PATH || '/pinhaomao-admin').replace(/\/+$/, '')
const WWW_ROOT = process.env.WWW_ROOT || '/var/www/pinhaomao'
const BACKUP_DIR = process.env.BACKUP_DIR || path.join(__dirname, 'backups')
const CDN_PUBLIC_BASE = (process.env.CDN_PUBLIC_BASE || 'https://cdn.louis2ufei.com/pinhaomao').replace(/\/+$/, '')
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || ''
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.createHash('sha256').update(ADMIN_PASSWORD || 'fallback').digest('hex')
const BUILTIN_MIN_LEVELS = 200
const MAX_BODY_BYTES = 28 * 1024 * 1024 // 28MB 单张原图 JSON 上限

if (!ADMIN_PASSWORD) {
  console.error('[pinhaomao-admin] FATAL: ADMIN_PASSWORD is required in .env or environment')
  process.exit(1)
}

const MANIFEST_PATH = path.join(WWW_ROOT, 'levels-manifest.json')
const PUZZLES_DIR = path.join(WWW_ROOT, 'puzzles')
const CARDS_DIR = path.join(WWW_ROOT, 'cards')
const COOKIE_NAME = 'phm_admin_session'
const INDEX_HTML_PATH = path.join(__dirname, 'index.html')
const AI_CONFIG_PATH = path.join(__dirname, 'ai-config.json')

// ── AI 看图自动起名配置与多厂商适配（支持 Gemini / 智谱 GLM-4V-Flash / 通义 / 豆包 / 硅基流动 / 任意 OpenAI 兼容） ──
const AI_PRESETS = {
  zhipu: {
    provider: 'openai',
    baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
    model: 'glm-4v-flash',
    label: '智谱 GLM-4V-Flash（免费）'
  },
  gemini: {
    provider: 'gemini',
    baseUrl: 'https://generativelanguage.googleapis.com',
    model: 'gemini-3.5-flash-lite',
    label: 'Google Gemini 3.5 Flash Lite（推荐 · 7 模型自动容灾）'
  },
  dashscope: {
    provider: 'openai',
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    model: 'qwen-vl-plus',
    label: '通义千问 Qwen-VL'
  },
  siliconflow: {
    provider: 'openai',
    baseUrl: 'https://api.siliconflow.cn/v1',
    model: 'Qwen/Qwen2.5-VL-7B-Instruct',
    label: '硅基流动 Qwen2.5-VL'
  },
  ark: {
    provider: 'openai',
    baseUrl: 'https://ark.cn-beijing.volces.com/api/v3',
    model: '',
    label: '火山方舟 / 豆包 Vision'
  },
  openai: {
    provider: 'openai',
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-4o-mini',
    label: 'OpenAI / 兼容中转站'
  }
}

function loadAiConfig() {
  const fromEnv = {
    preset: process.env.AI_VISION_PRESET || '',
    provider: process.env.AI_VISION_PROVIDER || '',
    baseUrl: process.env.AI_VISION_BASE_URL || '',
    model: process.env.AI_VISION_MODEL || '',
    apiKey: process.env.AI_VISION_API_KEY || ''
  }
  try {
    const raw = fs.readFileSync(AI_CONFIG_PATH, 'utf8')
    const saved = JSON.parse(raw)
    if (saved && typeof saved === 'object') {
      return {
        preset: String(saved.preset || fromEnv.preset || 'zhipu'),
        provider: String(saved.provider || fromEnv.provider || 'openai'),
        baseUrl: String(saved.baseUrl || fromEnv.baseUrl || ''),
        model: String(saved.model || fromEnv.model || ''),
        apiKey: String(saved.apiKey || fromEnv.apiKey || '')
      }
    }
  } catch { /* ignore missing ai-config.json */ }
  return {
    preset: fromEnv.preset || 'zhipu',
    provider: fromEnv.provider || (fromEnv.apiKey ? 'openai' : ''),
    baseUrl: fromEnv.baseUrl,
    model: fromEnv.model,
    apiKey: fromEnv.apiKey
  }
}

async function saveAiConfig(next) {
  const clean = {
    preset: String(next.preset || 'zhipu').trim().slice(0, 32),
    provider: next.provider === 'gemini' ? 'gemini' : 'openai',
    baseUrl: String(next.baseUrl || '').trim().replace(/\/+$/, '').slice(0, 240),
    model: String(next.model || '').trim().slice(0, 120),
    apiKey: String(next.apiKey || '').trim().slice(0, 256)
  }
  const tmp = `${AI_CONFIG_PATH}.tmp.${process.pid}.${Date.now()}`
  await fsp.writeFile(tmp, JSON.stringify(clean, null, 2) + '\n', { mode: 0o600 })
  await fsp.chmod(tmp, 0o600)
  await fsp.rename(tmp, AI_CONFIG_PATH)
  return clean
}

function maskKey(key) {
  if (!key) return ''
  if (key.length <= 8) return '****'
  return key.slice(0, 4) + '••••' + key.slice(-4)
}

// Node 16 兼容的 HTTPS/HTTP JSON POST 客户端
function httpJsonPost(urlStr, headers, bodyObj, timeoutMs = 25000) {
  return new Promise((resolve, reject) => {
    let parsed
    try {
      parsed = new URL(urlStr)
    } catch {
      reject(new Error('AI 接口地址格式无效'))
      return
    }
    const mod = parsed.protocol === 'http:' ? http : https
    const payload = Buffer.from(JSON.stringify(bodyObj), 'utf8')
    const req = mod.request(
      {
        protocol: parsed.protocol,
        hostname: parsed.hostname,
        port: parsed.port || (parsed.protocol === 'http:' ? 80 : 443),
        path: parsed.pathname + parsed.search,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': payload.length,
          ...headers
        },
        timeout: timeoutMs
      },
      res => {
        const chunks = []
        res.on('data', c => chunks.push(c))
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8')
          let json = null
          try { json = JSON.parse(text) } catch { /* raw text */ }
          if (res.statusCode < 200 || res.statusCode >= 300) {
            const detail = json?.error?.message || json?.message || text.slice(0, 180)
            reject(new Error(`AI 接口返回 HTTP ${res.statusCode}: ${detail}`))
            return
          }
          resolve(json || { raw: text })
        })
      }
    )
    req.on('timeout', () => {
      req.destroy()
      reject(new Error('AI 识图请求超时（25s），请稍后重试'))
    })
    req.on('error', err => reject(new Error('AI 识图连接失败: ' + err.message)))
    req.write(payload)
    req.end()
  })
}

function clampSideForStars(stars, side) {
  const st = Math.max(1, Math.min(5, Math.round(Number(stars) || 3)))
  let sd = Math.max(3, Math.min(9, Math.round(Number(side) || 7)))
  if (st === 5 && sd < 8) sd = 8
  if (st === 1 && sd > 5) sd = 4
  return { stars: st, side: sd }
}

function sanitizeLevelName(rawName, existingNames) {
  let s = String(rawName || '')
    .replace(/[\r\n\t]/g, '')
    .replace(/[《》「」『』【】"'`.,，。！？!?：:;；\-_—~·•\d]/g, '')
    .replace(/\s+/g, '')
    .trim()
  if (s.length > 8) s = s.slice(0, 8)
  if (s.length < 2) return ''
  if (!existingNames.has(s)) return s
  const suffixes = ['记', '日', '梦', '馆', '庭', '曲', '谣', '集', '居', '阁']
  for (const suf of suffixes) {
    const cand = (s.length >= 6 ? s.slice(0, 5) : s) + suf
    if (!existingNames.has(cand)) return cand
  }
  return s
}

const CORNER_WATERMARK_BOXES = {
  'bottom-right': [965, 816, 996, 992],
  'bottom-left': [965, 8, 996, 184],
  'top-right': [4, 816, 35, 992],
  'top-left': [4, 8, 35, 184]
}

function getPresetWatermarkBox(corner, span = 'normal') {
  const c = sanitizeWatermarkCorner(corner) === 'none' ? 'bottom-right' : sanitizeWatermarkCorner(corner)
  if (span === 'narrow') {
    if (c === 'bottom-right') return [968, 836, 995, 990]
    if (c === 'bottom-left') return [968, 10, 995, 164]
    if (c === 'top-right') return [5, 836, 32, 990]
    return [5, 10, 32, 164]
  }
  if (span === 'wide') {
    if (c === 'bottom-right') return [954, 770, 998, 996]
    if (c === 'bottom-left') return [954, 4, 998, 230]
    if (c === 'top-right') return [2, 770, 46, 996]
    return [2, 4, 46, 230]
  }
  return CORNER_WATERMARK_BOXES[c]
}

function sanitizeWatermarkCorner(rawCorner) {
  const c = String(rawCorner || '').trim().toLowerCase()
  if (c === 'bottom-right' || c === 'bottom-left' || c === 'top-right' || c === 'top-left') return c
  return 'none'
}

function sanitizeWatermarkBox(rawBox, corner, watermarkText = '') {
  if (!Array.isArray(rawBox) || rawBox.length !== 4) {
    return corner !== 'none' ? CORNER_WATERMARK_BOXES[corner] : null
  }
  const nums = rawBox.map(n => Math.round(Number(n)))
  if (nums.some(n => !Number.isFinite(n))) {
    return corner !== 'none' ? CORNER_WATERMARK_BOXES[corner] : null
  }
  let [ymin, xmin, ymax, xmax] = nums
  ymin = Math.max(0, Math.min(999, ymin))
  xmin = Math.max(0, Math.min(999, xmin))
  ymax = Math.max(ymin + 6, Math.min(1000, ymax))
  xmax = Math.max(xmin + 12, Math.min(1000, xmax))
  const bw = xmax - xmin
  const bh = ymax - ymin
  // 安全红线：仅允许四角小范围水印，绝不误伤画面主体
  if (bw > 440 || bh > 130 || (bw * bh) > 55000) {
    return corner !== 'none' ? CORNER_WATERMARK_BOXES[corner] : null
  }
  const cx = (xmin + xmax) / 2
  const cy = (ymin + ymax) / 2
  const inCornerBand = (cy >= 780 || cy <= 220) && (cx >= 520 || cx <= 480)
  if (!inCornerBand) {
    return corner !== 'none' ? CORNER_WATERMARK_BOXES[corner] : null
  }
  // 防止模型对「豆包 AI 生成」等 6 字角标只框出半截（导致左半「豆包」或右半「生成」残留）
  const isDoubaoLike = /豆包|ai|生成|即梦|可灵/i.test(String(watermarkText || ''))
  if (isDoubaoLike && corner === 'bottom-right' && bw < 168) {
    xmin = Math.min(xmin, 818)
    xmax = Math.max(xmax, 988)
    ymin = Math.min(ymin, 967)
    ymax = Math.max(ymax, 994)
  } else if (isDoubaoLike && corner === 'bottom-left' && bw < 168) {
    xmin = Math.min(xmin, 12)
    xmax = Math.max(xmax, 182)
    ymin = Math.min(ymin, 967)
    ymax = Math.max(ymax, 994)
  } else {
    // 常规轻微外扩，避免左右首尾字边缘漏切
    xmin = Math.max(0, xmin - 6)
    xmax = Math.min(1000, xmax + 6)
    ymin = Math.max(0, ymin - 3)
    ymax = Math.min(1000, ymax + 3)
  }
  return [ymin, xmin, ymax, xmax]
}

function parseAiCaptionText(text, existingNames) {
  const str = String(text || '').trim()
  const match = str.match(/\{[\s\S]*\}/)
  let obj = null
  if (match) {
    try { obj = JSON.parse(match[0]) } catch { /* fallback to regex */ }
  }
  if (!obj) {
    const clean = sanitizeLevelName(str.split(/\r?\n/)[0], existingNames)
    if (!clean) throw new Error('AI 未返回有效关卡名称')
    return {
      name: clean,
      stars: 3,
      side: 7,
      reason: 'AI 识图命名',
      watermarkCorner: 'none',
      watermarkText: '',
      watermarkBox: null
    }
  }
  const clean = sanitizeLevelName(obj.name || obj.title, existingNames)
  if (!clean) throw new Error('AI 返回的名称格式无效')
  const { stars, side } = clampSideForStars(obj.stars, obj.side)
  const reason = typeof obj.reason === 'string' ? obj.reason.trim().slice(0, 40) : 'AI 看图智能生成'
  const watermarkCorner = sanitizeWatermarkCorner(obj.watermarkCorner || obj.watermark)
  const watermarkText = watermarkCorner !== 'none' && typeof obj.watermarkText === 'string'
    ? obj.watermarkText.trim().slice(0, 32)
    : ''
  const watermarkBox = watermarkCorner !== 'none'
    ? sanitizeWatermarkBox(obj.watermarkBox, watermarkCorner, watermarkText)
    : null
  return { name: clean, stars, side, reason, watermarkCorner, watermarkText, watermarkBox }
}

const GEMINI_FALLBACK_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3.5-flash',
  'gemini-3.6-flash',
  'gemini-3.7-flash',
  'gemini-3.1-flash-lite',
  'gemini-flash-lite-latest',
  'gemini-flash-latest'
]

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms))
}

function isFatalAuthError(msg) {
  return /HTTP 401|HTTP 403|API_KEY_INVALID|invalid api key|permission denied|unauthorized/i.test(String(msg || ''))
}

function isRetryableAiError(msg) {
  return /HTTP 404|HTTP 408|HTTP 429|HTTP 500|HTTP 502|HTTP 503|HTTP 504|high demand|overloaded|unavailable|resource_exhausted|rate limit|not found|no longer available|超时|连接失败|timeout|ECONNRESET|ETIMEDOUT|socket hang up/i.test(String(msg || ''))
}

function splitModelCandidates(rawModel, fallbackList = []) {
  const explicit = String(rawModel || '')
    .split(/[,，\s]+/)
    .map(s => s.trim())
    .filter(Boolean)
  return [...new Set([...explicit, ...fallbackList].filter(Boolean))]
}

async function requestGeminiVisionOnce(base, model, apiKey, prompt, b64) {
  const url = `${base}/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`
  const resp = await httpJsonPost(url, {}, {
    contents: [{
      parts: [
        { text: prompt },
        { inline_data: { mime_type: 'image/jpeg', data: b64 } }
      ]
    }],
    generationConfig: { temperature: 0.6, maxOutputTokens: 512, responseMimeType: 'application/json' }
  }, 22000)
  const replyText = resp?.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('') || ''
  if (!replyText.trim()) throw new Error(`模型 ${model} 返回内容为空`)
  return replyText
}

async function requestOpenAiVisionOnce(url, model, apiKey, prompt, b64) {
  const resp = await httpJsonPost(
    url,
    { Authorization: `Bearer ${apiKey}` },
    {
      model,
      temperature: 0.75,
      max_tokens: 256,
      messages: [{
        role: 'user',
        content: [
          { type: 'text', text: prompt },
          { type: 'image_url', image_url: { url: `data:image/jpeg;base64,${b64}` } }
        ]
      }]
    },
    22000
  )
  const msgContent = resp?.choices?.[0]?.message?.content
  const replyText = Array.isArray(msgContent)
    ? msgContent.map(x => x?.text || '').join('')
    : String(msgContent || '')
  if (!replyText.trim()) throw new Error(`模型 ${model} 返回内容为空`)
  return replyText
}

async function callVisionAiCaption(rawBuf, existingNames, avoidName = '') {
  const cfg = loadAiConfig()
  if (!cfg.apiKey) return null

  const thumbBuf = await sharp(rawBuf)
    .rotate()
    .resize(1024, 1024, { fit: 'inside', withoutEnlargement: true })
    .flatten({ background: { r: 255, g: 249, b: 244 } })
    .toColorspace('srgb')
    .jpeg({ quality: 86, chromaSubsampling: '4:2:0', progressive: false })
    .toBuffer()
  const b64 = thumbBuf.toString('base64')

  const avoidList = [...existingNames].slice(-40)
  if (avoidName) avoidList.push(avoidName)
  const prompt = [
    '你是手绘猫咪拼图游戏《拼好猫》的资深美术与关卡策划。',
    '请仔细观察这张插画中【最醒目的具体场景、建筑、道具、食物、季节天气或猫咪动作】，起一个 4–6 个中文字、一眼对应画面内容的生动可爱关卡名。',
    '好名字示例（紧扣画面具体元素）：雨夜猫咪书店、樱花猫庭、草莓奶油宴、星河观测台、暖灯麻将桌、庭院披萨窑、海崖落日、冰沙小摊、旋转茶杯夜、可颂烘焙坊、雪人庭院、夹猫娃娃机。',
    '严禁起空洞敷衍的万能套话（严禁出现「拾光、流光、绘本、喵庭、喵居、喵梦、小筑、猫舍、猫轩」等看不出画面的词）！',
    '格式要求：纯中文 4–6 字，不要任何标点、空格、数字、书名号。',
    avoidList.length ? `请勿与以下已有名称重复：${avoidList.join('、')}。` : '',
    '同时按画面细节纹理的拼图混淆度评估星级 stars（1–5整数）和网格 side（3–9整数，必须遵守：5星必为8或9，1星必为3到5）。',
    '此外请【重点放大检查图片四个角落，尤其是右下角最底端 5% 区域】，查看是否存在半透明白色或灰色的平台/AI 水印文字（如「豆包 AI 生成」「豆包AI生成」「即梦AI」「可灵AI」「AI生成」等，哪怕背景是亮黄稻草、水面、花丛或地毯也务必仔细辨认，框选务必覆盖整行全部文字不要只框半截；同时不要把纯景物误判为水印）：',
    '如有水印，填写 watermarkCorner（bottom-right / bottom-left / top-right / top-left）、watermarkText（看到的文字）与紧贴整行水印文字四周的归一化坐标 watermarkBox: [ymin, xmin, ymax, xmax]（0–1000整数，[0,0]左上，[1000,1000]右下）；如无水印，watermarkCorner 填 "none"，watermarkText 填 ""，watermarkBox 填 null。',
    '严格只输出一行 JSON，不要 Markdown 代码块或任何多余文字：{"name":"四到六字精准名","stars":3,"side":7,"reason":"列出看到的2个具体画面元素","watermarkCorner":"none","watermarkText":"","watermarkBox":null}'
  ].filter(Boolean).join('\n')

  let replyText = ''
  let usedModel = cfg.model || cfg.provider
  const triedModels = []

  if (cfg.provider === 'gemini') {
    const base = (cfg.baseUrl || AI_PRESETS.gemini.baseUrl).replace(/\/+$/, '')
    const candidates = splitModelCandidates(cfg.model || AI_PRESETS.gemini.model, GEMINI_FALLBACK_MODELS)
    // 第一轮快速穿越全部可用模型（遇到 503/429/404 立刻切下一备用模型）；若全部瞬时繁忙，再退避 1.2s 复试主力双模型
    const attemptPlan = [
      ...candidates.map((m, idx) => ({ model: m, delayMs: idx === 0 ? 0 : 450 })),
      ...candidates.slice(0, 2).map(m => ({ model: m, delayMs: 1200 }))
    ]
    let lastErr = null
    for (const step of attemptPlan) {
      if (step.delayMs > 0) await sleep(step.delayMs)
      triedModels.push(step.model)
      try {
        replyText = await requestGeminiVisionOnce(base, step.model, cfg.apiKey, prompt, b64)
        usedModel = step.model
        lastErr = null
        break
      } catch (err) {
        lastErr = err
        const msg = err instanceof Error ? err.message : String(err)
        console.warn(`[pinhaomao-admin] Gemini model ${step.model} failed:`, msg)
        if (isFatalAuthError(msg) || !isRetryableAiError(msg)) throw err
      }
    }
    if (lastErr) throw lastErr
  } else {
    const base = (cfg.baseUrl || AI_PRESETS.zhipu.baseUrl).replace(/\/+$/, '')
    const url = base.endsWith('/chat/completions') ? base : `${base}/chat/completions`
    const candidates = splitModelCandidates(cfg.model || AI_PRESETS.zhipu.model)
    if (!candidates.length) throw new Error('请在 AI 识图设置中填写模型名称（Model / Endpoint ID）')
    const attemptPlan = candidates.length > 1
      ? [...candidates.map((m, idx) => ({ model: m, delayMs: idx === 0 ? 0 : 500 })), { model: candidates[0], delayMs: 1200 }]
      : [{ model: candidates[0], delayMs: 0 }, { model: candidates[0], delayMs: 800 }, { model: candidates[0], delayMs: 1600 }]
    let lastErr = null
    for (const step of attemptPlan) {
      if (step.delayMs > 0) await sleep(step.delayMs)
      triedModels.push(step.model)
      try {
        replyText = await requestOpenAiVisionOnce(url, step.model, cfg.apiKey, prompt, b64)
        usedModel = step.model
        lastErr = null
        break
      } catch (err) {
        lastErr = err
        const msg = err instanceof Error ? err.message : String(err)
        console.warn(`[pinhaomao-admin] Vision model ${step.model} failed:`, msg)
        if (isFatalAuthError(msg) || !isRetryableAiError(msg)) throw err
      }
    }
    if (lastErr) throw lastErr
  }

  const parsed = parseAiCaptionText(replyText, existingNames)
  return {
    ...parsed,
    mode: 'ai',
    model: usedModel,
    triedModels: [...new Set(triedModels)],
    fallbackUsed: triedModels.length > 1 && usedModel !== triedModels[0]
  }
}

// 未配置外部 AI Key 时的本地画面氛围 + 细节熵智能分析兜底
async function analyzeImageLocalFallback(rawBuf, existingNames, avoidName = '') {
  const { data, info } = await sharp(rawBuf)
    .rotate()
    .resize(96, 160, { fit: 'cover', position: 'centre' })
    .removeAlpha()
    .toColorspace('srgb')
    .raw()
    .toBuffer({ resolveWithObject: true })

  const w = info.width
  const h = info.height
  const total = w * h
  let rSum = 0, gSum = 0, bSum = 0, satSum = 0, lumSum = 0, edgeSum = 0
  let topLum = 0, topBlue = 0, topCount = 0
  let pinkPx = 0, greenPx = 0, bluePx = 0, warmPx = 0, darkPx = 0, brightPx = 0

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 3
      const r = data[idx], g = data[idx + 1], b = data[idx + 2]
      const mx = Math.max(r, g, b), mn = Math.min(r, g, b)
      const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255
      const sat = mx === 0 ? 0 : (mx - mn) / mx
      rSum += r; gSum += g; bSum += b; satSum += sat; lumSum += lum
      if (y < h * 0.45) { topLum += lum; topBlue += b - r; topCount++ }
      if (lum < 0.28) darkPx++
      if (lum > 0.80) brightPx++
      if (r > 185 && b > 150 && r > g + 18) pinkPx++
      if (g > r + 14 && g > b + 10) greenPx++
      if (b > r + 18 && b > g) bluePx++
      if (r > 170 && g > 110 && r > b + 28) warmPx++
      if (x + 1 < w && y + 1 < h) {
        const rx = idx + 3
        const dy = idx + w * 3
        edgeSum += (Math.abs(r - data[rx]) + Math.abs(g - data[rx + 1]) + Math.abs(b - data[rx + 2]) +
          Math.abs(r - data[dy]) + Math.abs(g - data[dy + 1]) + Math.abs(b - data[dy + 2])) / (6 * 255)
      }
    }
  }

  const avgLum = lumSum / total
  const avgSat = satSum / total
  const avgEdge = edgeSum / total
  const darkRatio = darkPx / total
  const brightRatio = brightPx / total
  const pinkRatio = pinkPx / total
  const greenRatio = greenPx / total
  const blueRatio = bluePx / total
  const warmRatio = warmPx / total
  const topAvgLum = topLum / Math.max(1, topCount)
  const topAvgBlue = topBlue / Math.max(1, topCount)

  const pools = {
    night: ['星夜喵影', '月光猫巷', '夜色猫庭', '星火喵梦', '晚星猫窗', '静夜喵居', '月畔猫歌', '暮蓝猫阁'],
    sakura: ['粉云喵庭', '樱风猫语', '花影暖猫', '桃雾喵居', '春樱猫梦', '蔷薇喵院', '花间小猫', '浅粉猫诗'],
    forest: ['青林喵踪', '绿荫猫庭', '森屿暖猫', '草坡喵趣', '翠叶猫径', '青苔喵屋', '林间猫旅', '清风猫谷'],
    sea: ['晴空猫屿', '碧海喵港', '微风猫岸', '蓝湾喵影', '云海猫亭', '蔚蓝喵旅', '水色猫轩', '澄空猫梦'],
    snow: ['初雪暖猫', '霜晨喵影', '雪窗猫居', '白羽喵庭', '晴雪猫屋', '云朵喵梦', '冬晴猫院', '柔光猫室'],
    warm: ['暖阳猫舍', '蜜光喵屋', '午后猫庭', '橘光喵巷', '金阳猫窗', '暖茶喵馆', '落日猫居', '煦风喵院'],
    cozy: ['拾光猫舍', '绘本喵庭', '童话猫巷', '绒球喵居', '软糖猫屋', '晴日喵梦', '流光猫轩', '小筑喵趣']
  }

  let theme = 'cozy'
  let themeDesc = '暖调插画'
  if (darkRatio > 0.32 || (avgLum < 0.42 && blueRatio > 0.16)) {
    theme = 'night'; themeDesc = '深蓝夜色氛围'
  } else if (pinkRatio > 0.16) {
    theme = 'sakura'; themeDesc = '粉彩花影氛围'
  } else if (greenRatio > 0.22) {
    theme = 'forest'; themeDesc = '翠绿自然氛围'
  } else if (blueRatio > 0.20 || (topAvgBlue > 18 && topAvgLum > 0.55)) {
    theme = 'sea'; themeDesc = '晴空水色氛围'
  } else if (brightRatio > 0.40 && avgSat < 0.28) {
    theme = 'snow'; themeDesc = '明净浅色氛围'
  } else if (warmRatio > 0.26) {
    theme = 'warm'; themeDesc = '金橘暖阳氛围'
  }

  const hashNum = parseInt(sha256Hex(rawBuf).slice(0, 8), 16)
  const list = [...pools[theme], ...pools.cozy]
  let chosen = ''
  for (let offset = 0; offset < list.length; offset++) {
    const cand = list[(hashNum + offset) % list.length]
    if (!existingNames.has(cand) && cand !== avoidName) {
      chosen = cand
      break
    }
  }
  if (!chosen) chosen = sanitizeLevelName(list[hashNum % list.length], existingNames) || '拾光新猫'

  // 根据画面细节复杂度估算星级和网格
  let stars = 3, side = 7
  if (avgEdge > 0.095) { stars = 5; side = 8 }
  else if (avgEdge > 0.072) { stars = 4; side = 8 }
  else if (avgEdge > 0.052) { stars = 3; side = 7 }
  else if (avgEdge > 0.036) { stars = 2; side = 6 }
  else { stars = 2; side = 5 }

  return {
    name: chosen,
    stars,
    side,
    mode: 'local',
    reason: `本地色彩分析（${themeDesc}）· 配置 AI 识图 Key 可按画面物体精准命名`
  }
}

// 简易单 IP 登录防爆破限流（每分钟最多 10 次失败）
const loginFailures = new Map()
function checkRateLimit(ip) {
  const now = Date.now()
  const rec = loginFailures.get(ip)
  if (!rec || now - rec.since > 60_000) return true
  return rec.count < 10
}
function recordLoginFailure(ip) {
  const now = Date.now()
  const rec = loginFailures.get(ip)
  if (!rec || now - rec.since > 60_000) {
    loginFailures.set(ip, { since: now, count: 1 })
  } else {
    rec.count++
  }
}

function sha256Hex(bufOrStr) {
  return crypto.createHash('sha256').update(bufOrStr).digest('hex')
}

function safeEqualPassword(input, expected) {
  const a = crypto.createHash('sha256').update(String(input)).digest()
  const b = crypto.createHash('sha256').update(String(expected)).digest()
  return crypto.timingSafeEqual(a, b)
}

function signSession(expMs) {
  const payload = Buffer.from(JSON.stringify({ exp: expMs, v: 1 })).toString('base64url')
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('hex')
  return `${payload}.${sig}`
}

function verifySession(token) {
  if (!token || typeof token !== 'string') return false
  const dot = token.indexOf('.')
  if (dot <= 0) return false
  const payload = token.slice(0, dot)
  const sig = token.slice(dot + 1)
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('hex')
  if (sig.length !== expectedSig.length) return false
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expectedSig))) return false
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'))
    return typeof parsed.exp === 'number' && parsed.exp > Date.now()
  } catch {
    return false
  }
}

function parseCookies(req) {
  const header = req.headers.cookie || ''
  const out = {}
  for (const part of header.split(';')) {
    const eq = part.indexOf('=')
    if (eq <= 0) continue
    out[part.slice(0, eq).trim()] = decodeURIComponent(part.slice(eq + 1).trim())
  }
  return out
}

function isAuthed(req) {
  const cookies = parseCookies(req)
  return verifySession(cookies[COOKIE_NAME])
}

function getClientIp(req) {
  const fwd = req.headers['x-forwarded-for']
  if (typeof fwd === 'string' && fwd.trim()) return fwd.split(',')[0].trim()
  return req.socket.remoteAddress || 'unknown'
}

function sendJson(res, status, data, extraHeaders = {}) {
  const body = JSON.stringify(data)
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders
  })
  res.end(body)
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let total = 0
    req.on('data', chunk => {
      total += chunk.length
      if (total > MAX_BODY_BYTES) {
        reject(new Error('上传文件过大（单张请控制在 20MB 以内）'))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8')
        resolve(raw ? JSON.parse(raw) : {})
      } catch {
        reject(new Error('请求体不是合法的 JSON'))
      }
    })
    req.on('error', reject)
  })
}

// 严格解析 JPEG SOF0 头并校验尺寸与标准 4:2:0 色度采样 [(1,2,2),(2,1,1),(3,1,1)]，严防鸿蒙/移动端拒解
function verifyJpeg420(buf, expectedW, expectedH) {
  if (!Buffer.isBuffer(buf) || buf.length < 24 || buf[0] !== 0xff || buf[1] !== 0xd8) {
    throw new Error('输出不是有效的 JPEG 文件')
  }
  let i = 2
  while (i + 4 < buf.length) {
    if (buf[i] !== 0xff) break
    while (i < buf.length && buf[i] === 0xff) i++
    const marker = buf[i++]
    if (marker === 0xd9 || marker === 0xda) break
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue
    const segLen = buf.readUInt16BE(i)
    if (marker === 0xc0 || marker === 0xc2) {
      if (marker !== 0xc0) throw new Error('禁止渐进式 JPEG（必须为标准基线 SOF0）')
      const precision = buf[i + 2]
      const h = buf.readUInt16BE(i + 3)
      const w = buf.readUInt16BE(i + 5)
      const numComps = buf[i + 7]
      const comps = []
      for (let k = 0; k < numComps; k++) {
        const id = buf[i + 8 + k * 3]
        const hv = buf[i + 9 + k * 3]
        comps.push([id, hv >> 4, hv & 0x0f])
      }
      if (precision !== 8) throw new Error(`色深异常: ${precision}-bit`)
      if (w !== expectedW || h !== expectedH) throw new Error(`输出尺寸不符: ${w}x${h} !== ${expectedW}x${expectedH}`)
      const ok420 =
        comps.length === 3 &&
        comps[0][1] === 2 && comps[0][2] === 2 &&
        comps[1][1] === 1 && comps[1][2] === 1 &&
        comps[2][1] === 1 && comps[2][2] === 1
      if (!ok420) throw new Error(`色度采样非标准 4:2:0: ${JSON.stringify(comps)}`)
      return { width: w, height: h, sampling: '4:2:0' }
    }
    i += segLen
  }
  throw new Error('未找到 JPEG SOF0 帧头')
}

function decodeDataUrl(dataUrl) {
  if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) {
    throw new Error('请上传有效的图片文件（JPG / PNG / WebP）')
  }
  const comma = dataUrl.indexOf(',')
  if (comma < 0) throw new Error('图片数据格式错误')
  const meta = dataUrl.slice(0, comma)
  if (!meta.includes(';base64')) throw new Error('仅支持 Base64 编码图片上传')
  const buf = Buffer.from(dataUrl.slice(comma + 1), 'base64')
  if (buf.length < 128) throw new Error('图片文件内容为空或损坏')
  return buf
}

function clampNum(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v
}

// 纯 JS 色彩对齐 Criminisi 补丁修复（支持 full 强力全区域无痕修补 & stroke 精细笔画修复）
function inpaintWatermarkRgb(rgb, W, H, boxNorm, mode = 'full') {
  const [yminN, xminN, ymaxN, xmaxN] = boxNorm
  const rawX1 = Math.floor((xminN / 1000) * W)
  const rawY1 = Math.floor((yminN / 1000) * H)
  const rawX2 = Math.ceil((xmaxN / 1000) * W)
  const rawY2 = Math.ceil((ymaxN / 1000) * H)
  const bw = Math.max(8, rawX2 - rawX1)
  const bh = Math.max(8, rawY2 - rawY1)

  const padX = Math.max(5, Math.round(bw * 0.05))
  const padY = Math.max(4, Math.round(bh * 0.14))
  const tx1 = clampNum(rawX1 - padX, 0, W - 1)
  const ty1 = clampNum(rawY1 - padY, 0, H - 1)
  const tx2 = clampNum(rawX2 + padX, tx1 + 4, W)
  const ty2 = clampNum(rawY2 + padY, ty1 + 4, H)

  const margin = clampNum(Math.round(Math.max(bh * 1.8, 42)), 32, 76)
  const rx1 = clampNum(tx1 - margin, 0, W - 1)
  const ry1 = clampNum(ty1 - margin, 0, H - 1)
  const rx2 = clampNum(tx2 + margin, rx1 + 16, W)
  const ry2 = clampNum(ty2 + margin, ry1 + 16, H)
  const rw = rx2 - rx1
  const rh = ry2 - ry1

  const roi = new Uint8Array(rw * rh * 3)
  const lum = new Float32Array(rw * rh)
  const satArr = new Float32Array(rw * rh)
  for (let y = 0; y < rh; y++) {
    const srcOff = ((ry1 + y) * W + rx1) * 3
    const dstOff = y * rw * 3
    roi.set(rgb.subarray(srcOff, srcOff + rw * 3), dstOff)
    for (let x = 0; x < rw; x++) {
      const p = dstOff + x * 3
      const r = roi[p], g = roi[p + 1], b = roi[p + 2]
      lum[y * rw + x] = 0.299 * r + 0.587 * g + 0.114 * b
      const mx = Math.max(r, g, b), mn = Math.min(r, g, b)
      satArr[y * rw + x] = mx > 0 ? (mx - mn) / mx : 0
    }
  }

  const lx1 = tx1 - rx1, ly1 = ty1 - ry1
  const lx2 = tx2 - rx1, ly2 = ty2 - ry1
  const origMask = new Uint8Array(rw * rh)

  if (mode === 'full') {
    // 强力全区域模式：直接完整覆盖紧贴水印文字的圆角条带，攻克亮黄稻草/水面/复杂地毯上的白字残留
    const rx = Math.max(4, Math.round((lx2 - lx1) * 0.04))
    const ry = Math.max(3, Math.round((ly2 - ly1) * 0.10))
    for (let y = ly1 + 1; y < ly2 - 1; y++) {
      for (let x = lx1 + 1; x < lx2 - 1; x++) {
        const dx = Math.min(x - lx1, lx2 - 1 - x)
        const dy = Math.min(y - ly1, ly2 - 1 - y)
        if (dx < rx && dy < ry && (rx - dx) * (rx - dx) / (rx * rx) + (ry - dy) * (ry - dy) / (ry * ry) > 1.2) continue
        origMask[y * rw + x] = 1
      }
    }
  } else {
    // 精细笔画模式：结合局部亮度抬升 + 局部饱和度骤降，精准抠出半透明白字与浅底暗影笔画
    const winR = clampNum(Math.round(bh * 0.26), 5, 11)
    const stroke = new Uint8Array(rw * rh)
    const lumBuf = []
    const satBuf = []
    let strokeCount = 0
    for (let y = ly1; y < ly2; y++) {
      for (let x = lx1; x < lx2; x++) {
        lumBuf.length = 0; satBuf.length = 0
        const sy0 = Math.max(0, y - winR), sy1 = Math.min(rh - 1, y + winR)
        const sx0 = Math.max(0, x - winR), sx1 = Math.min(rw - 1, x + winR)
        for (let sy = sy0; sy <= sy1; sy += 2) {
          const rowOff = sy * rw
          for (let sx = sx0; sx <= sx1; sx += 2) {
            lumBuf.push(lum[rowOff + sx])
            satBuf.push(satArr[rowOff + sx])
          }
        }
        lumBuf.sort((a, b) => a - b)
        satBuf.sort((a, b) => a - b)
        const p25 = lumBuf[Math.floor(lumBuf.length * 0.25)]
        const p75 = lumBuf[Math.floor(lumBuf.length * 0.75)]
        const satP70 = satBuf[Math.floor(satBuf.length * 0.70)]
        const cur = lum[y * rw + x]
        const curSat = satArr[y * rw + x]
        const isWhiteStroke = (cur - p25 > 12 && (cur > 100 || cur - p25 > 18)) || (cur - p25 > 8 && curSat < 0.26)
        const isDesatBright = (satP70 - curSat > 0.14 && cur > 145 && cur >= p25 - 4)
        const isDarkOnBright = (p75 > 212 && (p75 - cur > 13))
        if (isWhiteStroke || isDesatBright || isDarkOnBright) {
          stroke[y * rw + x] = 1
          strokeCount++
        }
      }
    }

    const boxArea = Math.max(1, (lx2 - lx1) * (ly2 - ly1))
    if (strokeCount / boxArea < 0.04) {
      for (let y = ly1 + 2; y < ly2 - 2; y++) {
        for (let x = lx1 + 2; x < lx2 - 2; x++) origMask[y * rw + x] = 1
      }
    } else {
      const dilR = clampNum(Math.round(bh * 0.095), 2, 4)
      for (let y = ly1; y < ly2; y++) {
        for (let x = lx1; x < lx2; x++) {
          if (!stroke[y * rw + x]) continue
          let nb = 0
          for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
              const ny = y + dy, nx = x + dx
              if (ny >= 0 && ny < rh && nx >= 0 && nx < rw && stroke[ny * rw + nx]) nb++
            }
          }
          if (nb < 3) continue
          const y0 = Math.max(0, y - dilR), y1 = Math.min(rh - 1, y + dilR)
          const x0 = Math.max(0, x - dilR), x1 = Math.min(rw - 1, x + dilR)
          for (let ny = y0; ny <= y1; ny++) {
            const dy = ny - y
            for (let nx = x0; nx <= x1; nx++) {
              const dx = nx - x
              if (dx * dx + dy * dy <= dilR * dilR + 1) origMask[ny * rw + nx] = 1
            }
          }
        }
      }
    }
  }

  // 2. 色彩均值对齐的 Criminisi 优先级补丁修复（延续木纹/草地/地板斜线，不产生硬色块）
  const known = new Uint8Array(rw * rh)
  const conf = new Float32Array(rw * rh)
  let remaining = 0
  for (let i = 0; i < rw * rh; i++) {
    if (origMask[i]) { known[i] = 0; conf[i] = 0; remaining++ }
    else { known[i] = 1; conf[i] = 1 }
  }
  const maskPixels = remaining
  if (maskPixels === 0) return { maskPixels: 0 }

  const pRad = mode === 'full' ? clampNum(Math.round(bh * 0.14), 4, 6) : clampNum(Math.round(bh * 0.11), 3, 5)
  const pSize = pRad * 2 + 1
  const validSources = []
  const srcStep = bh > 24 ? 2 : 1
  for (let sy = pRad; sy < rh - pRad; sy += srcStep) {
    for (let sx = pRad; sx < rw - pRad; sx += srcStep) {
      let clean = true
      for (let dy = -pRad; dy <= pRad && clean; dy++) {
        const off = (sy + dy) * rw + sx
        for (let dx = -pRad; dx <= pRad; dx++) {
          if (origMask[off + dx]) { clean = false; break }
        }
      }
      if (clean) validSources.push(sx, sy)
    }
  }

  const out = new Uint8Array(roi)
  const searchRad = Math.max(bh * 1.8, 46)
  const maxIter = 4000
  let iter = 0

  while (remaining > 0 && iter < maxIter && validSources.length >= 2) {
    iter++
    let bestP = -1, bestPri = -1
    for (let y = pRad; y < rh - pRad; y++) {
      const row = y * rw
      for (let x = pRad; x < rw - pRad; x++) {
        const idx = row + x
        if (known[idx]) continue
        if (!(known[idx - 1] || known[idx + 1] || known[idx - rw] || known[idx + rw])) continue
        let cSum = 0
        for (let dy = -pRad; dy <= pRad; dy++) {
          const rOff = (y + dy) * rw + x
          for (let dx = -pRad; dx <= pRad; dx++) if (known[rOff + dx]) cSum += conf[rOff + dx]
        }
        const C = cSum / (pSize * pSize)
        let gx = 0, gy = 0
        if (known[idx - 1] && known[idx + 1]) {
          const pL = (idx - 1) * 3, pR = (idx + 1) * 3
          gx = ((out[pR] - out[pL]) + (out[pR + 1] - out[pL + 1]) + (out[pR + 2] - out[pL + 2])) / 3
        }
        if (known[idx - rw] && known[idx + rw]) {
          const pU = (idx - rw) * 3, pD = (idx + rw) * 3
          gy = ((out[pD] - out[pU]) + (out[pD + 1] - out[pU + 1]) + (out[pD + 2] - out[pU + 2])) / 3
        }
        const pri = C * (0.18 + Math.hypot(gx, gy) / 255)
        if (pri > bestPri) { bestPri = pri; bestP = idx }
      }
    }
    if (bestP < 0) break

    const px = bestP % rw
    const py = Math.floor(bestP / rw)
    const knownOffsets = []
    let meanTr = 0, meanTg = 0, meanTb = 0
    for (let dy = -pRad; dy <= pRad; dy++) {
      for (let dx = -pRad; dx <= pRad; dx++) {
        const nIdx = (py + dy) * rw + (px + dx)
        if (known[nIdx]) {
          const p = nIdx * 3
          knownOffsets.push(dx, dy, out[p], out[p + 1], out[p + 2])
          meanTr += out[p]; meanTg += out[p + 1]; meanTb += out[p + 2]
        }
      }
    }
    const kCnt = knownOffsets.length / 5
    meanTr /= kCnt; meanTg /= kCnt; meanTb /= kCnt

    let bestSsd = Infinity
    let bestSx = validSources[0], bestSy = validSources[1]
    let bestDr = 0, bestDg = 0, bestDb = 0

    for (let s = 0; s < validSources.length; s += 2) {
      const sx = validSources[s], sy = validSources[s + 1]
      const adx = sx > px ? sx - px : px - sx
      const ady = sy > py ? sy - py : py - sy
      if (adx > searchRad || ady > searchRad) continue
      const dist = Math.hypot(adx, ady)
      if (dist > searchRad) continue

      let meanSr = 0, meanSg = 0, meanSb = 0
      for (let k = 0; k < knownOffsets.length; k += 5) {
        const idx3 = ((sy + knownOffsets[k + 1]) * rw + (sx + knownOffsets[k])) * 3
        meanSr += roi[idx3]; meanSg += roi[idx3 + 1]; meanSb += roi[idx3 + 2]
      }
      meanSr /= kCnt; meanSg /= kCnt; meanSb /= kCnt
      const dMr = meanTr - meanSr, dMg = meanTg - meanSg, dMb = meanTb - meanSb
      const colorShiftSq = dMr * dMr + dMg * dMg + dMb * dMb
      if (colorShiftSq > 1400) continue

      let ssd = dist * 8 + colorShiftSq * kCnt * 0.30
      for (let k = 0; k < knownOffsets.length; k += 5) {
        const idx3 = ((sy + knownOffsets[k + 1]) * rw + (sx + knownOffsets[k])) * 3
        const dr = (roi[idx3] + dMr) - knownOffsets[k + 2]
        const dg = (roi[idx3 + 1] + dMg) - knownOffsets[k + 3]
        const db = (roi[idx3 + 2] + dMb) - knownOffsets[k + 4]
        ssd += dr * dr + dg * dg + db * db
        if (ssd >= bestSsd) break
      }
      if (ssd < bestSsd) {
        bestSsd = ssd; bestSx = sx; bestSy = sy
        bestDr = dMr * 0.65; bestDg = dMg * 0.65; bestDb = dMb * 0.65
      }
    }

    const newConf = bestPri > 0 ? Math.min(1, bestPri) : 0.5
    for (let dy = -pRad; dy <= pRad; dy++) {
      for (let dx = -pRad; dx <= pRad; dx++) {
        const tIdx = (py + dy) * rw + (px + dx)
        if (known[tIdx]) continue
        const sIdx3 = ((bestSy + dy) * rw + (bestSx + dx)) * 3
        const tIdx3 = tIdx * 3
        out[tIdx3] = clampNum(Math.round(roi[sIdx3] + bestDr), 0, 255)
        out[tIdx3 + 1] = clampNum(Math.round(roi[sIdx3 + 1] + bestDg), 0, 255)
        out[tIdx3 + 2] = clampNum(Math.round(roi[sIdx3 + 2] + bestDb), 0, 255)
        known[tIdx] = 1
        conf[tIdx] = newConf
        remaining--
      }
    }
  }

  // 边界残余像素邻域补齐
  if (remaining > 0) {
    for (let pass = 0; pass < 18 && remaining > 0; pass++) {
      for (let y = 0; y < rh; y++) {
        for (let x = 0; x < rw; x++) {
          const idx = y * rw + x
          if (known[idx]) continue
          let sr = 0, sg = 0, sb = 0, cnt = 0
          for (let dy = -2; dy <= 2; dy++) {
            for (let dx = -2; dx <= 2; dx++) {
              const ny = y + dy, nx = x + dx
              if (ny >= 0 && ny < rh && nx >= 0 && nx < rw && known[ny * rw + nx]) {
                const p = (ny * rw + nx) * 3
                sr += out[p]; sg += out[p + 1]; sb += out[p + 2]; cnt++
              }
            }
          }
          if (cnt > 0) {
            const p = idx * 3
            out[p] = Math.round(sr / cnt); out[p + 1] = Math.round(sg / cnt); out[p + 2] = Math.round(sb / cnt)
            known[idx] = 1; remaining--
          }
        }
      }
    }
  }

  // 3. 异常亮点抑制 + 2 轮轻微泊松羽化
  let curBuf = out
  let nxtBuf = new Uint8Array(out)
  const nbVals = []
  for (let y = 2; y < rh - 2; y++) {
    for (let x = 2; x < rw - 2; x++) {
      const idx = y * rw + x
      if (!origMask[idx]) continue
      const p = idx * 3
      const curL = 0.299 * curBuf[p] + 0.587 * curBuf[p + 1] + 0.114 * curBuf[p + 2]
      nbVals.length = 0
      let sr = 0, sg = 0, sb = 0, cnt = 0
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          if (dx === 0 && dy === 0) continue
          const np = ((y + dy) * rw + (x + dx)) * 3
          nbVals.push(0.299 * curBuf[np] + 0.587 * curBuf[np + 1] + 0.114 * curBuf[np + 2])
          sr += curBuf[np]; sg += curBuf[np + 1]; sb += curBuf[np + 2]; cnt++
        }
      }
      nbVals.sort((a, b) => a - b)
      const medL = nbVals[nbVals.length >> 1]
      if (Math.abs(curL - medL) > 28) {
        nxtBuf[p] = Math.round(sr / cnt)
        nxtBuf[p + 1] = Math.round(sg / cnt)
        nxtBuf[p + 2] = Math.round(sb / cnt)
      }
    }
  }
  curBuf.set(nxtBuf)

  for (let pass = 0; pass < 2; pass++) {
    nxtBuf.set(curBuf)
    for (let y = 1; y < rh - 1; y++) {
      for (let x = 1; x < rw - 1; x++) {
        const idx = y * rw + x
        if (!origMask[idx]) continue
        for (let c = 0; c < 3; c++) {
          const p = idx * 3 + c
          nxtBuf[p] = Math.round((curBuf[p] * 4 + curBuf[p - 3] + curBuf[p + 3] + curBuf[p - rw * 3] + curBuf[p + rw * 3]) / 8)
        }
      }
    }
    const tmp = curBuf; curBuf = nxtBuf; nxtBuf = tmp
  }

  for (let y = 0; y < rh; y++) {
    const dstOff = ((ry1 + y) * W + rx1) * 3
    const srcOff = y * rw * 3
    rgb.set(curBuf.subarray(srcOff, srcOff + rw * 3), dstOff)
  }
  return { maskPixels }
}

const LAMA_MODEL_PATH = process.env.LAMA_MODEL_PATH || path.join(__dirname, 'models', 'lama_fp32.onnx')
const LAMA_THREADS = Math.max(1, Math.min(3, Number(process.env.LAMA_THREADS || 3)))
const LAMA_IDLE_TTL_MS = 20 * 60 * 1000
let ortModule = null
try { ortModule = require('onnxruntime-node') } catch { ortModule = null }

function isLamaAvailable() {
  return !!(ortModule && fs.existsSync(LAMA_MODEL_PATH))
}

let lamaSession = null
let lamaIdleTimer = null
let lamaQueue = Promise.resolve()

function withLamaLock(fn) {
  const next = lamaQueue.then(fn, fn)
  lamaQueue = next.catch(() => {})
  return next
}

function scheduleLamaUnload() {
  if (lamaIdleTimer) clearTimeout(lamaIdleTimer)
  lamaIdleTimer = setTimeout(async () => {
    const sess = lamaSession
    lamaSession = null
    lamaIdleTimer = null
    if (sess && typeof sess.release === 'function') {
      try {
        await sess.release()
        console.log('[pinhaomao-admin] LaMa session auto-released after idle to free RAM')
      } catch { /* ignore */ }
    }
  }, LAMA_IDLE_TTL_MS)
  if (typeof lamaIdleTimer.unref === 'function') lamaIdleTimer.unref()
}

async function getLamaSession() {
  if (!isLamaAvailable()) return null
  if (lamaSession) {
    scheduleLamaUnload()
    return lamaSession
  }
  const t0 = Date.now()
  // 使用 disabled 图优化（冷启动更快、峰值内存仅 ~690MB）且硬限制 <= 3 核，绝不影响同机其他服务
  lamaSession = await ortModule.InferenceSession.create(LAMA_MODEL_PATH, {
    executionProviders: ['cpu'],
    intraOpNumThreads: LAMA_THREADS,
    interOpNumThreads: 1,
    graphOptimizationLevel: 'disabled'
  })
  console.log(`[pinhaomao-admin] LaMa ONNX session ready in ${Date.now() - t0}ms (threads=${LAMA_THREADS})`)
  scheduleLamaUnload()
  return lamaSession
}

async function inpaintWatermarkLamaRgb(rgb, W, H, boxNorm, corner) {
  const sess = await getLamaSession()
  if (!sess) throw new Error('LaMa 模型未就绪')

  const [yminN, xminN, ymaxN, xmaxN] = boxNorm
  const rawX1 = Math.floor((xminN / 1000) * W)
  const rawY1 = Math.floor((yminN / 1000) * H)
  const rawX2 = Math.ceil((xmaxN / 1000) * W)
  const rawY2 = Math.ceil((ymaxN / 1000) * H)
  const bw = Math.max(8, rawX2 - rawX1)
  const bh = Math.max(8, rawY2 - rawY1)

  const padX = Math.max(6, Math.round(bw * 0.05))
  const padY = Math.max(5, Math.round(bh * 0.14))
  const mx1 = clampNum(rawX1 - padX, 0, W - 1)
  const my1 = clampNum(rawY1 - padY, 0, H - 1)
  const mx2 = clampNum(rawX2 + padX, mx1 + 4, W)
  const my2 = clampNum(rawY2 + padY, my1 + 4, H)

  // 选取包含水印且带充足周边语境的方形裁剪框（常规 1080×1920 直接 512×512 1:1 零缩放推理！）
  const desiredCrop = Math.max(512, Math.round((mx2 - mx1) * 2.1), Math.round((my2 - my1) * 6))
  const cropSize = Math.min(W, H, Math.max(256, desiredCrop))
  const safeCorner = sanitizeWatermarkCorner(corner) === 'none' ? 'bottom-right' : sanitizeWatermarkCorner(corner)
  let cx = safeCorner.endsWith('right') ? W - cropSize : 0
  let cy = safeCorner.startsWith('bottom') ? H - cropSize : 0
  if (mx1 < cx + 16) cx = clampNum(mx1 - 32, 0, W - cropSize)
  if (mx2 > cx + cropSize - 16) cx = clampNum(mx2 + 32 - cropSize, 0, W - cropSize)
  if (my1 < cy + 16) cy = clampNum(my1 - 32, 0, H - cropSize)
  if (my2 > cy + cropSize - 16) cy = clampNum(my2 + 32 - cropSize, 0, H - cropSize)

  const cropRaw = Buffer.allocUnsafe(cropSize * cropSize * 3)
  for (let y = 0; y < cropSize; y++) {
    const srcOff = ((cy + y) * W + cx) * 3
    rgb.copy(cropRaw, y * cropSize * 3, srcOff, srcOff + cropSize * 3)
  }

  let patch512
  if (cropSize === 512) {
    patch512 = cropRaw
  } else {
    patch512 = await sharp(cropRaw, { raw: { width: cropSize, height: cropSize, channels: 3 } })
      .resize(512, 512, { kernel: sharp.kernel.lanczos3 })
      .raw()
      .toBuffer()
  }

  const scaleTo512 = 512 / cropSize
  const lx1 = clampNum(Math.floor((mx1 - cx) * scaleTo512), 0, 511)
  const ly1 = clampNum(Math.floor((my1 - cy) * scaleTo512), 0, 511)
  const lx2 = clampNum(Math.ceil((mx2 - cx) * scaleTo512), lx1 + 2, 512)
  const ly2 = clampNum(Math.ceil((my2 - cy) * scaleTo512), ly1 + 2, 512)

  const plane = 512 * 512
  const imgTensor = new Float32Array(3 * plane)
  const maskTensor = new Float32Array(plane)
  for (let y = 0; y < 512; y++) {
    const row = y * 512
    const inY = y >= ly1 && y < ly2
    for (let x = 0; x < 512; x++) {
      const idx = row + x
      const p = idx * 3
      imgTensor[idx] = patch512[p] / 255.0
      imgTensor[plane + idx] = patch512[p + 1] / 255.0
      imgTensor[2 * plane + idx] = patch512[p + 2] / 255.0
      if (inY && x >= lx1 && x < lx2) maskTensor[idx] = 1.0
    }
  }

  const feeds = {}
  feeds[sess.inputNames[0]] = new ortModule.Tensor('float32', imgTensor, [1, 3, 512, 512])
  feeds[sess.inputNames[1]] = new ortModule.Tensor('float32', maskTensor, [1, 1, 512, 512])
  const outMap = await sess.run(feeds)
  scheduleLamaUnload()

  const outData = outMap[sess.outputNames[0]].data
  let maxV = 0
  for (let i = 0; i < outData.length; i += 64) {
    if (outData[i] > maxV) maxV = outData[i]
  }
  const outScale = maxV <= 2.0 ? 255.0 : 1.0

  const out512 = Buffer.allocUnsafe(plane * 3)
  for (let i = 0; i < plane; i++) {
    const p = i * 3
    out512[p] = clampNum(Math.round(outData[i] * outScale), 0, 255)
    out512[p + 1] = clampNum(Math.round(outData[plane + i] * outScale), 0, 255)
    out512[p + 2] = clampNum(Math.round(outData[2 * plane + i] * outScale), 0, 255)
  }

  let repairedCrop
  if (cropSize === 512) {
    repairedCrop = out512
  } else {
    repairedCrop = await sharp(out512, { raw: { width: 512, height: 512, channels: 3 } })
      .resize(cropSize, cropSize, { kernel: sharp.kernel.lanczos3 })
      .raw()
      .toBuffer()
  }

  // 仅把水印掩码区（+ 3px 边缘平滑羽化）回贴到原图，其余 99% 像素 100% 保持原样无损！
  const feather = 3
  const yStart = clampNum(my1 - feather, cy, cy + cropSize - 1)
  const yEnd = clampNum(my2 + feather, cy + 1, cy + cropSize)
  const xStart = clampNum(mx1 - feather, cx, cx + cropSize - 1)
  const xEnd = clampNum(mx2 + feather, cx + 1, cx + cropSize)
  let maskPixels = 0
  for (let y = yStart; y < yEnd; y++) {
    const dy = y < my1 ? my1 - y : y >= my2 ? (y - my2 + 1) : 0
    for (let x = xStart; x < xEnd; x++) {
      const dx = x < mx1 ? mx1 - x : x >= mx2 ? (x - mx2 + 1) : 0
      const dist = Math.hypot(dx, dy)
      if (dist > feather) continue
      const alpha = dist === 0 ? 1.0 : Math.max(0, 1 - dist / (feather + 0.5))
      const dstOff = (y * W + x) * 3
      const srcOff = ((y - cy) * cropSize + (x - cx)) * 3
      if (alpha >= 0.999) {
        rgb[dstOff] = repairedCrop[srcOff]
        rgb[dstOff + 1] = repairedCrop[srcOff + 1]
        rgb[dstOff + 2] = repairedCrop[srcOff + 2]
        maskPixels++
      } else {
        const inv = 1 - alpha
        rgb[dstOff] = Math.round(rgb[dstOff] * inv + repairedCrop[srcOff] * alpha)
        rgb[dstOff + 1] = Math.round(rgb[dstOff + 1] * inv + repairedCrop[srcOff + 1] * alpha)
        rgb[dstOff + 2] = Math.round(rgb[dstOff + 2] * inv + repairedCrop[srcOff + 2] * alpha)
      }
    }
  }
  return { maskPixels }
}

async function removeWatermarkFromBuffer(rawBuf, boxNorm, corner = 'bottom-right', mode = 'lama') {
  const t0 = Date.now()
  const safeCorner = sanitizeWatermarkCorner(corner) === 'none' ? 'bottom-right' : sanitizeWatermarkCorner(corner)
  const safeBox = sanitizeWatermarkBox(boxNorm, safeCorner) || CORNER_WATERMARK_BOXES[safeCorner]
  const requestedMode = mode === 'stroke' ? 'stroke' : mode === 'full' ? 'full' : 'lama'
  const { data, info } = await sharp(rawBuf)
    .rotate()
    .resize(2160, 2160, { fit: 'inside', withoutEnlargement: true })
    .flatten({ background: { r: 255, g: 249, b: 244 } })
    .toColorspace('srgb')
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })

  const copy = Buffer.from(data)
  let usedMode = requestedMode
  let stats = { maskPixels: 0 }

  if (requestedMode === 'lama' && isLamaAvailable()) {
    try {
      stats = await withLamaLock(() => inpaintWatermarkLamaRgb(copy, info.width, info.height, safeBox, safeCorner))
      usedMode = 'lama'
    } catch (err) {
      console.warn('[pinhaomao-admin] LaMa failed, falling back to patch inpaint:', err instanceof Error ? err.message : String(err))
      stats = inpaintWatermarkRgb(copy, info.width, info.height, safeBox, 'full')
      usedMode = 'full'
    }
  } else {
    const patchMode = requestedMode === 'stroke' ? 'stroke' : 'full'
    stats = inpaintWatermarkRgb(copy, info.width, info.height, safeBox, patchMode)
    usedMode = patchMode
  }

  const cleanedBuf = await sharp(copy, { raw: { width: info.width, height: info.height, channels: 3 } })
    .toColorspace('srgb')
    .jpeg({ quality: 95, chromaSubsampling: '4:2:0', progressive: false, optimiseCoding: true })
    .toBuffer()

  return {
    cleanedBuf,
    cleanedImageDataUrl: `data:image/jpeg;base64,${cleanedBuf.toString('base64')}`,
    width: info.width,
    height: info.height,
    box: safeBox,
    corner: safeCorner,
    mode: usedMode,
    maskPixels: stats.maskPixels,
    elapsedMs: Date.now() - t0
  }
}

async function cropCornerPreviewBuffer(rawBuf, corner = 'bottom-right') {
  const safeCorner = sanitizeWatermarkCorner(corner) === 'none' ? 'bottom-right' : sanitizeWatermarkCorner(corner)
  const rotated = await sharp(rawBuf).rotate().toBuffer()
  const meta = await sharp(rotated).metadata()
  const W = meta.width || 1080
  const H = meta.height || 1920
  const cw = Math.min(W, Math.max(160, Math.round(W * 0.30)))
  const ch = Math.min(H, Math.max(72, Math.round(H * 0.08)))
  const left = safeCorner.endsWith('right') ? W - cw : 0
  const top = safeCorner.startsWith('bottom') ? H - ch : 0
  return sharp(rotated)
    .extract({ left, top, width: cw, height: ch })
    .resize(360, 160, { fit: 'inside', withoutEnlargement: false })
    .png()
    .toBuffer()
}

// 编辑弹窗去水印预览缓存（15 分钟自动过期，最多 20 份，避免移动端反复传大图）
const wmPreviewCache = new Map()
function putWmPreviewCache(levelId, cleanedBuf, corner) {
  const now = Date.now()
  for (const [k, v] of wmPreviewCache.entries()) {
    if (now - v.ts > 15 * 60 * 1000) wmPreviewCache.delete(k)
  }
  while (wmPreviewCache.size >= 20) {
    const oldest = wmPreviewCache.keys().next().value
    if (oldest) wmPreviewCache.delete(oldest)
    else break
  }
  const token = crypto.randomBytes(12).toString('hex')
  wmPreviewCache.set(token, { levelId, cleanedBuf, corner, ts: now })
  return token
}
function getWmPreviewCache(token, levelId) {
  if (!token || typeof token !== 'string') return null
  const item = wmPreviewCache.get(token)
  if (!item) return null
  if (Date.now() - item.ts > 15 * 60 * 1000) {
    wmPreviewCache.delete(token)
    return null
  }
  if (levelId && item.levelId !== levelId) return null
  return item
}

async function processPuzzleImage(rawBuf) {
  const meta = await sharp(rawBuf).metadata()
  if (!meta.width || !meta.height) throw new Error('无法识别图片宽高')
  if (meta.width < 240 || meta.height < 240) {
    throw new Error(`图片分辨率过低（${meta.width}×${meta.height}），请上传高清竖图`)
  }
  const puzzleBuf = await sharp(rawBuf)
    .rotate()
    .resize(1080, 1920, { fit: 'cover', position: 'centre', kernel: sharp.kernel.lanczos3 })
    .flatten({ background: { r: 255, g: 249, b: 244 } })
    .toColorspace('srgb')
    .jpeg({ quality: 92, chromaSubsampling: '4:2:0', progressive: false, optimiseCoding: true })
    .toBuffer()

  const cardBuf = await sharp(puzzleBuf)
    .resize(405, 720, { fit: 'cover', position: 'centre', kernel: sharp.kernel.lanczos3 })
    .toColorspace('srgb')
    .jpeg({ quality: 84, chromaSubsampling: '4:2:0', progressive: false, optimiseCoding: true })
    .toBuffer()

  verifyJpeg420(puzzleBuf, 1080, 1920)
  verifyJpeg420(cardBuf, 405, 720)

  return {
    srcWidth: meta.width,
    srcHeight: meta.height,
    puzzleBuf,
    cardBuf,
    puzzleHash: sha256Hex(puzzleBuf).slice(0, 8),
    cardHash: sha256Hex(cardBuf).slice(0, 8)
  }
}

function validateLevelMeta(name, side, stars) {
  const cleanName = typeof name === 'string' ? name.trim() : ''
  if (!cleanName || cleanName.length > 24) throw new Error('关卡名称需为 1–24 个字符')
  const s = Number(side)
  const st = Number(stars)
  if (!Number.isInteger(s) || s < 3 || s > 9) throw new Error('网格尺寸须为 3×3 ~ 9×9 的整数')
  if (!Number.isInteger(st) || st < 1 || st > 5) throw new Error('难度星级须为 1 ~ 5 星')
  if (st === 5 && s < 8) throw new Error('星级铁律：5★ 超难关必须为 8×8 或 9×9')
  if (st === 1 && s > 5) throw new Error('星级铁律：1★ 简单关必须为 3×3 ~ 5×5')
  return { name: cleanName, side: s, stars: st }
}

function levelTimeLimitSec(side, stars) {
  if (stars <= 3) return 180
  if (side >= 9) return 270
  return 210
}

function levelRewardCoins(stars, side) {
  switch (stars) {
    case 1: return 30 + (side >= 7 ? 10 : side >= 5 ? 5 : 0)
    case 2: return 50 + (side >= 9 ? 20 : side === 8 ? 15 : side === 7 ? 10 : side === 6 ? 5 : 0)
    case 3: return 80 + (side >= 9 ? 25 : side === 8 ? 18 : side === 7 ? 12 : side === 6 ? 6 : 0)
    case 4: return 120 + (side >= 9 ? 30 : side === 8 ? 22 : side === 7 ? 14 : side === 6 ? 7 : 0)
    case 5: return 180 + (side >= 9 ? 40 : side === 8 ? 28 : side === 7 ? 16 : 8)
    default: return 80
  }
}

// 串行写队列，防止并发上传写坏 levels-manifest.json
let writeQueue = Promise.resolve()
function withWriteLock(fn) {
  const next = writeQueue.then(fn, fn)
  writeQueue = next.catch(() => {})
  return next
}

async function readManifest() {
  const raw = await fsp.readFile(MANIFEST_PATH, 'utf8')
  const data = JSON.parse(raw)
  if (!data || !Array.isArray(data.levels) || !Array.isArray(data.chapters)) {
    throw new Error('远端 levels-manifest.json 结构异常')
  }
  data.assetHashes = data.assetHashes && typeof data.assetHashes === 'object' ? data.assetHashes : {}
  return data
}

async function atomicWriteFile(filePath, content) {
  const tmp = `${filePath}.tmp.${process.pid}.${Date.now()}`
  await fsp.writeFile(tmp, content)
  await fsp.chmod(tmp, 0o644)
  await fsp.rename(tmp, filePath)
}

async function saveManifestWithBackup(manifest) {
  await fsp.mkdir(BACKUP_DIR, { recursive: true })
  try {
    const oldRaw = await fsp.readFile(MANIFEST_PATH, 'utf8')
    const stamp = new Date().toISOString().replace(/[:.]/g, '-')
    await fsp.writeFile(path.join(BACKUP_DIR, `levels-manifest.${stamp}.json`), oldRaw)
    // 仅保留最近 30 份备份
    const files = (await fsp.readdir(BACKUP_DIR))
      .filter(f => f.startsWith('levels-manifest.') && f.endsWith('.json'))
      .sort()
    while (files.length > 30) {
      const old = files.shift()
      await fsp.unlink(path.join(BACKUP_DIR, old)).catch(() => {})
    }
  } catch { /* ignore first backup error */ }
  await atomicWriteFile(MANIFEST_PATH, JSON.stringify(manifest) + '\n')
}

function nextPictureNumber(manifest) {
  let maxPic = 0
  for (const row of manifest.levels) {
    if (Array.isArray(row) && typeof row[0] === 'number' && row[0] > maxPic) {
      maxPic = row[0]
    }
  }
  return maxPic + 1
}

function stripBasePath(pathname) {
  if (BASE_PATH && pathname === BASE_PATH) return '/'
  if (BASE_PATH && pathname.startsWith(BASE_PATH + '/')) return pathname.slice(BASE_PATH.length)
  return pathname
}

const server = http.createServer(async (req, res) => {
  try {
    const urlObj = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`)
    const route = stripBasePath(urlObj.pathname)
    const method = (req.method || 'GET').toUpperCase()

    if (method === 'GET' && (route === '/' || route === '/index.html')) {
      const html = await fsp.readFile(INDEX_HTML_PATH, 'utf8')
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store'
      })
      res.end(html.replace(/__BASE_PATH__/g, BASE_PATH))
      return
    }

    if (method === 'GET' && route === '/api/health') {
      sendJson(res, 200, { ok: true, lamaAvailable: isLamaAvailable(), time: new Date().toISOString() })
      return
    }

    if (method === 'GET' && route === '/api/auth') {
      sendJson(res, 200, { authed: isAuthed(req) })
      return
    }

    if (method === 'POST' && route === '/api/login') {
      const ip = getClientIp(req)
      if (!checkRateLimit(ip)) {
        sendJson(res, 429, { error: '密码尝试次数过多，请 1 分钟后再试' })
        return
      }
      const body = await readJsonBody(req)
      if (!safeEqualPassword(body.password || '', ADMIN_PASSWORD)) {
        recordLoginFailure(ip)
        sendJson(res, 401, { error: '管理密码错误' })
        return
      }
      const token = signSession(Date.now() + 7 * 24 * 3600 * 1000)
      const isHttps = req.headers['x-forwarded-proto'] === 'https'
      const cookie = `${COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; Path=${BASE_PATH || '/'}; SameSite=Lax; Max-Age=604800${isHttps ? '; Secure' : ''}`
      sendJson(res, 200, { ok: true }, { 'Set-Cookie': cookie })
      return
    }

    if (method === 'POST' && route === '/api/logout') {
      const isHttps = req.headers['x-forwarded-proto'] === 'https'
      const cookie = `${COOKIE_NAME}=; HttpOnly; Path=${BASE_PATH || '/'}; SameSite=Lax; Max-Age=0${isHttps ? '; Secure' : ''}`
      sendJson(res, 200, { ok: true }, { 'Set-Cookie': cookie })
      return
    }

    // 以下全部管理接口必须校验已登录 Cookie
    if (!isAuthed(req)) {
      sendJson(res, 401, { error: '请先登录管理后台' })
      return
    }

    if (method === 'GET' && route === '/api/ai/config') {
      const cfg = loadAiConfig()
      sendJson(res, 200, {
        ok: true,
        configured: !!cfg.apiKey,
        preset: cfg.preset || 'zhipu',
        provider: cfg.provider || 'openai',
        baseUrl: cfg.baseUrl || (AI_PRESETS[cfg.preset]?.baseUrl || ''),
        model: cfg.model || (AI_PRESETS[cfg.preset]?.model || ''),
        maskedKey: maskKey(cfg.apiKey),
        presets: AI_PRESETS
      })
      return
    }

    if (method === 'POST' && route === '/api/ai/config') {
      const body = await readJsonBody(req)
      const prev = loadAiConfig()
      const clearKey = body.clearKey === true
      const nextKey = clearKey
        ? ''
        : (typeof body.apiKey === 'string' && body.apiKey.trim() ? body.apiKey.trim() : prev.apiKey)
      const saved = await saveAiConfig({
        preset: body.preset || prev.preset || 'zhipu',
        provider: body.provider || prev.provider || 'openai',
        baseUrl: body.baseUrl !== undefined ? body.baseUrl : prev.baseUrl,
        model: body.model !== undefined ? body.model : prev.model,
        apiKey: nextKey
      })
      sendJson(res, 200, {
        ok: true,
        configured: !!saved.apiKey,
        preset: saved.preset,
        provider: saved.provider,
        baseUrl: saved.baseUrl,
        model: saved.model,
        maskedKey: maskKey(saved.apiKey)
      })
      return
    }

    if (method === 'POST' && route === '/api/ai/test') {
      const cfg = loadAiConfig()
      if (!cfg.apiKey) {
        sendJson(res, 400, { error: '尚未配置 API Key，请先填写并保存' })
        return
      }
      const t0 = Date.now()
      // 生成极小纯色测试图验证真实视觉识图链路与容灾模型可用性
      const probeBuf = await sharp({
        create: { width: 64, height: 64, channels: 3, background: { r: 255, g: 224, b: 196 } }
      }).jpeg({ quality: 80 }).toBuffer()
      const resAi = await callVisionAiCaption(probeBuf, new Set(), '')
      sendJson(res, 200, {
        ok: true,
        model: resAi.model,
        fallbackUsed: !!resAi.fallbackUsed,
        triedModels: resAi.triedModels || [resAi.model],
        elapsedMs: Date.now() - t0
      })
      return
    }

    if (method === 'POST' && route === '/api/ai/caption') {
      const body = await readJsonBody(req)
      const manifest = await readManifest()
      const existingNames = new Set(manifest.levels.map(r => String(r[1] || '')))
      if (Array.isArray(body.extraAvoidNames)) {
        for (const n of body.extraAvoidNames) {
          if (typeof n === 'string' && n.trim()) existingNames.add(n.trim())
        }
      }
      const avoidName = typeof body.avoidName === 'string' ? body.avoidName.trim() : ''
      let rawBuf
      if (body.imageDataUrl) {
        rawBuf = decodeDataUrl(body.imageDataUrl)
      } else if (Number.isInteger(Number(body.levelId)) && Number(body.levelId) >= 1) {
        const lv = manifest.levels[Number(body.levelId) - 1]
        if (!lv) throw new Error('关卡不存在')
        const file = `level-${String(lv[0]).padStart(2, '0')}.jpg`
        const pPath = path.join(PUZZLES_DIR, file)
        const cPath = path.join(CARDS_DIR, file)
        rawBuf = await fsp.readFile(fs.existsSync(cPath) ? cPath : pPath)
      } else {
        throw new Error('请提供图片或关卡号')
      }

      let aiErrMsg = ''
      let result = null
      try {
        result = await callVisionAiCaption(rawBuf, existingNames, avoidName)
      } catch (err) {
        aiErrMsg = err instanceof Error ? err.message : String(err)
        console.warn('[pinhaomao-admin] AI caption fallback:', aiErrMsg)
      }
      if (!result) {
        result = await analyzeImageLocalFallback(rawBuf, existingNames, avoidName)
        if (aiErrMsg) result.aiError = aiErrMsg
      }

      // 识别到四角 AI 水印（如「豆包 AI 生成」）且未关闭自动去水印时，优先使用 LaMa 神经网络无痕修复
      const wantClean = body.autoRemoveWatermark !== false && !!body.imageDataUrl
      if (wantClean && result.watermarkCorner && result.watermarkCorner !== 'none' && result.watermarkBox) {
        try {
          const cleaned = await removeWatermarkFromBuffer(rawBuf, result.watermarkBox, result.watermarkCorner, 'lama')
          result.watermarkRemoved = true
          result.watermarkEngine = cleaned.mode
          result.cleanedImageDataUrl = cleaned.cleanedImageDataUrl
          result.watermarkElapsedMs = cleaned.elapsedMs
          console.log(`[pinhaomao-admin] auto-removed watermark (${result.watermarkText || result.watermarkCorner}) via ${cleaned.mode} in ${cleaned.elapsedMs}ms`)
        } catch (wmErr) {
          console.warn('[pinhaomao-admin] watermark auto-remove failed:', wmErr instanceof Error ? wmErr.message : String(wmErr))
          result.watermarkRemoved = false
        }
      } else {
        result.watermarkRemoved = false
      }
      sendJson(res, 200, { ok: true, ...result })
      return
    }

    if (method === 'POST' && route === '/api/image/remove-watermark') {
      const body = await readJsonBody(req)
      if (!body.imageDataUrl) throw new Error('请提供需要去水印的图片')
      const rawBuf = decodeDataUrl(body.imageDataUrl)
      const corner = sanitizeWatermarkCorner(body.corner) === 'none' ? 'bottom-right' : sanitizeWatermarkCorner(body.corner)
      const span = body.span === 'narrow' || body.span === 'wide' ? body.span : 'normal'
      const mode = body.mode === 'stroke' || body.mode === 'full' ? body.mode : 'lama'
      const box = body.box ? sanitizeWatermarkBox(body.box, corner) : getPresetWatermarkBox(corner, span)
      const cleaned = await removeWatermarkFromBuffer(rawBuf, box, corner, mode)
      sendJson(res, 200, {
        ok: true,
        cleanedImageDataUrl: cleaned.cleanedImageDataUrl,
        corner: cleaned.corner,
        box: cleaned.box,
        mode: cleaned.mode,
        width: cleaned.width,
        height: cleaned.height,
        elapsedMs: cleaned.elapsedMs
      })
      return
    }

    if (method === 'GET' && route === '/api/levels/corner-preview') {
      const levelId = Number(urlObj.searchParams.get('levelId'))
      const corner = sanitizeWatermarkCorner(urlObj.searchParams.get('corner')) === 'none'
        ? 'bottom-right'
        : sanitizeWatermarkCorner(urlObj.searchParams.get('corner'))
      if (!Number.isInteger(levelId) || levelId < 1) {
        sendJson(res, 400, { error: '无效的关卡号' })
        return
      }
      const manifest = await readManifest()
      const lv = manifest.levels[levelId - 1]
      if (!lv) {
        sendJson(res, 404, { error: '关卡不存在' })
        return
      }
      const file = `level-${String(lv[0]).padStart(2, '0')}.jpg`
      const pPath = path.join(PUZZLES_DIR, file)
      if (!fs.existsSync(pPath)) {
        sendJson(res, 404, { error: '原画文件不存在（第 1–10 关位于本地主包）' })
        return
      }
      const rawBuf = await fsp.readFile(pPath)
      const pngBuf = await cropCornerPreviewBuffer(rawBuf, corner)
      res.writeHead(200, {
        'Content-Type': 'image/png',
        'Cache-Control': 'no-store'
      })
      res.end(pngBuf)
      return
    }

    if (method === 'POST' && route === '/api/levels/remove-watermark-preview') {
      const body = await readJsonBody(req)
      const levelId = Number(body.levelId)
      if (!Number.isInteger(levelId) || levelId < 1) throw new Error('无效的关卡号')
      const manifest = await readManifest()
      const lv = manifest.levels[levelId - 1]
      if (!lv) throw new Error('关卡不存在')
      const picture = lv[0]
      if (picture <= 10) throw new Error('第 1–10 号原画位于小游戏本地主包，无法通过远端 CDN 修改')

      let sourceBuf
      if (body.imageDataUrl) {
        sourceBuf = decodeDataUrl(body.imageDataUrl)
      } else if (body.basePreviewToken) {
        const cached = getWmPreviewCache(body.basePreviewToken, levelId)
        if (!cached) throw new Error('上次预览已过期，请直接基于原图重新去水印')
        sourceBuf = cached.cleanedBuf
      } else {
        const file = `level-${String(picture).padStart(2, '0')}.jpg`
        const pPath = path.join(PUZZLES_DIR, file)
        if (!fs.existsSync(pPath)) throw new Error('远端原画文件不存在')
        sourceBuf = await fsp.readFile(pPath)
      }

      const mode = body.mode === 'stroke' || body.mode === 'full' ? body.mode : 'lama'
      const span = body.span === 'narrow' || body.span === 'wide' ? body.span : 'normal'
      let corner = body.corner === 'auto' ? 'auto' : sanitizeWatermarkCorner(body.corner)
      let box = null
      let watermarkText = ''

      if (corner === 'auto') {
        try {
          const aiRes = await callVisionAiCaption(sourceBuf, new Set(), '')
          if (aiRes && aiRes.watermarkCorner && aiRes.watermarkCorner !== 'none' && aiRes.watermarkBox) {
            corner = aiRes.watermarkCorner
            box = aiRes.watermarkBox
            watermarkText = aiRes.watermarkText || ''
          }
        } catch (err) {
          console.warn('[pinhaomao-admin] edit AI watermark detect fallback:', err instanceof Error ? err.message : String(err))
        }
        if (corner === 'auto') {
          // AI 未定位到具体角标时，回退至豆包标准右下角区域
          corner = 'bottom-right'
          box = getPresetWatermarkBox('bottom-right', span)
          watermarkText = '右下角默认区（AI 未检出角标，已按默认豆包区修补）'
        }
      } else {
        if (corner === 'none') corner = 'bottom-right'
        box = getPresetWatermarkBox(corner, span)
      }

      const cleaned = await removeWatermarkFromBuffer(sourceBuf, box, corner, mode)
      const origCornerBuf = await cropCornerPreviewBuffer(sourceBuf, corner)
      const cleanCornerBuf = await cropCornerPreviewBuffer(cleaned.cleanedBuf, corner)
      const previewToken = putWmPreviewCache(levelId, cleaned.cleanedBuf, corner)

      sendJson(res, 200, {
        ok: true,
        previewToken,
        corner: cleaned.corner,
        box: cleaned.box,
        mode: cleaned.mode,
        watermarkText,
        elapsedMs: cleaned.elapsedMs,
        origCornerDataUrl: `data:image/png;base64,${origCornerBuf.toString('base64')}`,
        cleanedCornerDataUrl: `data:image/png;base64,${cleanCornerBuf.toString('base64')}`
      })
      return
    }

    if (method === 'GET' && route === '/api/manifest') {
      const manifest = await readManifest()
      const enriched = manifest.levels.map(([picture, name, side, stars], idx) => {
        const file = `level-${String(picture).padStart(2, '0')}.jpg`
        const pKey = `puzzles/${file}`
        const cKey = `cards/${file}`
        const pHash = manifest.assetHashes[pKey]
        const cHash = manifest.assetHashes[cKey]
        const puzzleUrl = `${CDN_PUBLIC_BASE}/${pKey}${pHash ? `?v=${pHash}` : ''}`
        const cardUrl = picture <= 10
          ? puzzleUrl
          : `${CDN_PUBLIC_BASE}/${cKey}${cHash ? `?v=${cHash}` : ''}`
        return {
          id: idx + 1,
          picture,
          name,
          side,
          stars,
          chapterIndex: Math.floor(idx / 10),
          chapterName: manifest.chapters[Math.floor(idx / 10)] || `第 ${Math.floor(idx / 10) + 1} 章`,
          timeLimitSec: levelTimeLimitSec(side, stars),
          rewardCoins: levelRewardCoins(stars, side),
          puzzleUrl,
          cardUrl,
          isHotAdded: idx + 1 > BUILTIN_MIN_LEVELS
        }
      })
      sendJson(res, 200, {
        ok: true,
        version: manifest.version,
        total: enriched.length,
        builtinMinLevels: BUILTIN_MIN_LEVELS,
        nextPicture: nextPictureNumber(manifest),
        chapters: manifest.chapters,
        levels: enriched,
        manifestUrl: `${CDN_PUBLIC_BASE}/levels-manifest.json`
      })
      return
    }

    if (method === 'POST' && route === '/api/levels/add') {
      const body = await readJsonBody(req)
      const meta = validateLevelMeta(body.name, body.side, body.stars)
      const rawBuf = decodeDataUrl(body.imageDataUrl)
      const processed = await processPuzzleImage(rawBuf)

      const result = await withWriteLock(async () => {
        const manifest = await readManifest()
        const picture = nextPictureNumber(manifest)
        const file = `level-${String(picture).padStart(2, '0')}.jpg`
        const pKey = `puzzles/${file}`
        const cKey = `cards/${file}`

        await fsp.mkdir(PUZZLES_DIR, { recursive: true })
        await fsp.mkdir(CARDS_DIR, { recursive: true })
        await atomicWriteFile(path.join(PUZZLES_DIR, file), processed.puzzleBuf)
        await atomicWriteFile(path.join(CARDS_DIR, file), processed.cardBuf)

        manifest.levels.push([picture, meta.name, meta.side, meta.stars])
        const neededChapters = Math.ceil(manifest.levels.length / 10)
        while (manifest.chapters.length < neededChapters) {
          const custom = typeof body.chapterName === 'string' && body.chapterName.trim()
            ? body.chapterName.trim().slice(0, 16)
            : `新篇拾光 ${manifest.chapters.length + 1}`
          manifest.chapters.push(custom)
        }
        manifest.assetHashes[pKey] = processed.puzzleHash
        manifest.assetHashes[cKey] = processed.cardHash
        manifest.version = Number(manifest.version || manifest.levels.length) + 1

        await saveManifestWithBackup(manifest)
        return {
          ok: true,
          levelId: manifest.levels.length,
          picture,
          name: meta.name,
          side: meta.side,
          stars: meta.stars,
          chapterName: manifest.chapters[Math.floor((manifest.levels.length - 1) / 10)],
          srcWidth: processed.srcWidth,
          srcHeight: processed.srcHeight,
          puzzleBytes: processed.puzzleBuf.length,
          cardBytes: processed.cardBuf.length,
          puzzleHash: processed.puzzleHash,
          cardHash: processed.cardHash,
          puzzleUrl: `${CDN_PUBLIC_BASE}/${pKey}?v=${processed.puzzleHash}`,
          cardUrl: `${CDN_PUBLIC_BASE}/${cKey}?v=${processed.cardHash}`,
          manifestVersion: manifest.version,
          total: manifest.levels.length
        }
      })

      sendJson(res, 200, result)
      return
    }

    if (method === 'POST' && route === '/api/levels/update') {
      const body = await readJsonBody(req)
      const levelId = Number(body.levelId)
      if (!Number.isInteger(levelId) || levelId < 1) {
        sendJson(res, 400, { error: '无效的关卡号' })
        return
      }
      const meta = validateLevelMeta(body.name, body.side, body.stars)
      let rawReplaceBuf = null
      if (body.wmPreviewToken) {
        const cached = getWmPreviewCache(body.wmPreviewToken, levelId)
        if (!cached) {
          sendJson(res, 400, { error: '去水印预览已过期，请重新点击「预览去水印」后再保存' })
          return
        }
        rawReplaceBuf = cached.cleanedBuf
      } else if (body.imageDataUrl) {
        rawReplaceBuf = decodeDataUrl(body.imageDataUrl)
      }
      const processed = rawReplaceBuf ? await processPuzzleImage(rawReplaceBuf) : null

      const result = await withWriteLock(async () => {
        const manifest = await readManifest()
        if (levelId > manifest.levels.length) throw new Error(`关卡 ${levelId} 不存在`)
        const existing = manifest.levels[levelId - 1]
        const picture = existing[0]
        if (processed && picture <= 10) {
          throw new Error('第 1–10 号原画位于小游戏本地主包，无法仅通过远端 CDN 替换')
        }
        const file = `level-${String(picture).padStart(2, '0')}.jpg`
        const pKey = `puzzles/${file}`
        const cKey = `cards/${file}`
        if (processed) {
          await atomicWriteFile(path.join(PUZZLES_DIR, file), processed.puzzleBuf)
          await atomicWriteFile(path.join(CARDS_DIR, file), processed.cardBuf)
          manifest.assetHashes[pKey] = processed.puzzleHash
          manifest.assetHashes[cKey] = processed.cardHash
        }
        manifest.levels[levelId - 1] = [picture, meta.name, meta.side, meta.stars]
        if (typeof body.chapterName === 'string' && body.chapterName.trim()) {
          const chIdx = Math.floor((levelId - 1) / 10)
          manifest.chapters[chIdx] = body.chapterName.trim().slice(0, 16)
        }
        manifest.version = Number(manifest.version || manifest.levels.length) + 1
        await saveManifestWithBackup(manifest)
        return {
          ok: true,
          levelId,
          picture,
          name: meta.name,
          side: meta.side,
          stars: meta.stars,
          replacedImage: !!processed,
          manifestVersion: manifest.version
        }
      })

      sendJson(res, 200, result)
      return
    }

    if (method === 'POST' && route === '/api/levels/delete-last') {
      const result = await withWriteLock(async () => {
        const manifest = await readManifest()
        if (manifest.levels.length <= BUILTIN_MIN_LEVELS) {
          throw new Error(`内置前 ${BUILTIN_MIN_LEVELS} 关受保护不可删除，仅支持撤回热更新增的末尾关卡`)
        }
        const removed = manifest.levels.pop()
        const picture = removed[0]
        const file = `level-${String(picture).padStart(2, '0')}.jpg`
        delete manifest.assetHashes[`puzzles/${file}`]
        delete manifest.assetHashes[`cards/${file}`]
        const neededChapters = Math.ceil(manifest.levels.length / 10)
        if (manifest.chapters.length > neededChapters) {
          manifest.chapters.length = neededChapters
        }
        manifest.version = Number(manifest.version || manifest.levels.length) + 1
        await saveManifestWithBackup(manifest)
        await fsp.unlink(path.join(PUZZLES_DIR, file)).catch(() => {})
        await fsp.unlink(path.join(CARDS_DIR, file)).catch(() => {})
        return {
          ok: true,
          removedLevelId: manifest.levels.length + 1,
          removedName: removed[1],
          removedPicture: picture,
          total: manifest.levels.length,
          manifestVersion: manifest.version
        }
      })

      sendJson(res, 200, result)
      return
    }

    sendJson(res, 404, { error: 'Not Found' })
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    console.error('[pinhaomao-admin] Error:', msg)
    sendJson(res, 400, { error: msg })
  }
})

server.listen(PORT, HOST, () => {
  console.log(`[pinhaomao-admin] listening on http://${HOST}:${PORT}${BASE_PATH}`)
})
