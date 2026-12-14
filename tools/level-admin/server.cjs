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
    label: 'Google Gemini 3.5 Flash Lite（推荐 · 1秒精准识图）'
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
    return { name: clean, stars: 3, side: 7, reason: 'AI 识图命名' }
  }
  const clean = sanitizeLevelName(obj.name || obj.title, existingNames)
  if (!clean) throw new Error('AI 返回的名称格式无效')
  const { stars, side } = clampSideForStars(obj.stars, obj.side)
  const reason = typeof obj.reason === 'string' ? obj.reason.trim().slice(0, 40) : 'AI 看图智能生成'
  return { name: clean, stars, side, reason }
}

async function callVisionAiCaption(rawBuf, existingNames, avoidName = '') {
  const cfg = loadAiConfig()
  if (!cfg.apiKey) return null

  const thumbBuf = await sharp(rawBuf)
    .rotate()
    .resize(512, 512, { fit: 'inside', withoutEnlargement: true })
    .flatten({ background: { r: 255, g: 249, b: 244 } })
    .toColorspace('srgb')
    .jpeg({ quality: 82, chromaSubsampling: '4:2:0', progressive: false })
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
    '严格只输出一行 JSON，不要 Markdown 代码块或任何多余文字：{"name":"四到六字精准名","stars":3,"side":7,"reason":"列出看到的2个具体画面元素"}'
  ].filter(Boolean).join('\n')

  let replyText = ''
  let usedModel = cfg.model || cfg.provider
  if (cfg.provider === 'gemini') {
    const base = (cfg.baseUrl || AI_PRESETS.gemini.baseUrl).replace(/\/+$/, '')
    const candidates = [...new Set([
      cfg.model || AI_PRESETS.gemini.model,
      'gemini-3.5-flash-lite',
      'gemini-flash-lite-latest'
    ].filter(Boolean))]
    let lastErr = null
    for (const model of candidates) {
      const url = `${base}/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(cfg.apiKey)}`
      try {
        const resp = await httpJsonPost(url, {}, {
          contents: [{
            parts: [
              { text: prompt },
              { inline_data: { mime_type: 'image/jpeg', data: b64 } }
            ]
          }],
          generationConfig: { temperature: 0.6, maxOutputTokens: 512, responseMimeType: 'application/json' }
        })
        replyText = resp?.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('') || ''
        if (replyText.trim()) {
          usedModel = model
          lastErr = null
          break
        }
      } catch (err) {
        lastErr = err
        const msg = err instanceof Error ? err.message : String(err)
        if (!/HTTP 404|not found|no longer available/i.test(msg)) throw err
      }
    }
    if (lastErr) throw lastErr
  } else {
    const base = (cfg.baseUrl || AI_PRESETS.zhipu.baseUrl).replace(/\/+$/, '')
    const url = base.endsWith('/chat/completions') ? base : `${base}/chat/completions`
    const model = cfg.model || AI_PRESETS.zhipu.model
    if (!model) throw new Error('请在 AI 识图设置中填写模型名称（Model / Endpoint ID）')
    const resp = await httpJsonPost(
      url,
      { Authorization: `Bearer ${cfg.apiKey}` },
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
      }
    )
    const msgContent = resp?.choices?.[0]?.message?.content
    replyText = Array.isArray(msgContent)
      ? msgContent.map(x => x?.text || '').join('')
      : String(msgContent || '')
  }

  const parsed = parseAiCaptionText(replyText, existingNames)
  return { ...parsed, mode: 'ai', model: usedModel }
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
  if (stars <= 3) return 210
  if (side >= 9) return 300
  return 240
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
      sendJson(res, 200, { ok: true, time: new Date().toISOString() })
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
      sendJson(res, 200, { ok: true, ...result })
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
      const processed = body.imageDataUrl ? await processPuzzleImage(decodeDataUrl(body.imageDataUrl)) : null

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
