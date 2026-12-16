import { affectionProgress } from '../core/catCare'
import { canCheckIn, checkInRewards } from '../core/checkIn'
import { todayKey } from '../core/douyinGrowth'
import { formatHeartCountdown, MAX_HEARTS } from '../core/stamina'
import { effectiveUnlockAllAds, formatUnlockAllCountdown, isAllLevelsUnlocked, isLevelAccessible, UNLOCK_ALL_REQUIRED_ADS } from '../core/unlockAll'
import type { Level, Point, Save } from '../core/types'
import { breeds } from '../data/cats'
import { levelCardImage, levelStars, levels, type LevelStars } from '../data/levels'
import type { OffscreenCanvasLike } from '../platform/adapter'
import { catFace } from './catArt'
import { box, enableCrispSampling, heart, icon, inside, label, oval, sparkle, type Ctx, type Rect } from './drawUtils'
import { enamel, raised } from './storybook'
import { macaron } from './theme'
import { badge, candyCard, checkSeal, cocoa, currencyPill, gradientBox, hitBox, jelly, popupButton, popupShell, popupText } from './popupStyle'
import { fillGradient, peekingCat, popupIcon } from './popupIcons'
import { rewardPose, type PopupFrame, type RewardFlight } from './popupMotion'

type Panel = 'stamina' | 'welfare' | 'checkIn' | 'notice' | 'settings' | 'unlockAll'
// 活动窗给顶饰留出安全距离，设置和来信仍使用原来的关闭位置。
function panelClose(panel: Panel, h: number): Rect {
  if (panel === 'settings' || panel === 'notice') return { x: 306, y: h / 2 - 146, w: 44, h: 44 }
  const cy = { checkIn: -145, unlockAll: -145, welfare: -114, stamina: -124 }[panel]
  return { x: panel === 'stamina' ? 304 : 310, y: h / 2 + cy - 24, w: 48, h: 48 }
}

const checkInColors = [
  ['#D7F0D1', '#BCE5AC', '#6FA972', '#77B97A'],
  ['#FCDDE6', '#FFC5D4', '#D8859A', '#E892A7'],
  ['#FDF0C0', '#FFDF8D', '#CFA04A', '#E5B552'],
  ['#FFDFE6', '#FFB4C5', '#CB617C', '#F586A1']
]
// 以未领取时的原画中心为起点，领完后图标会略上移，为底部徽章留位。
const checkInIconY = 56

function welfareRow(kind: RewardFlight['kind'], h: number): Rect {
  return { x: 36, y: h / 2 + (kind === 'fish' ? 1 : 86), w: 318, h: 72 }
}

function checkInCell(i: number, h: number): Rect {
  // 末日占双列，向上下各伸展一小段，保留上排徽章与下方按钮的间距。
  if (i === 6) return { x: 199, y: h / 2 + 58, w: 154, h: 123 }
  return { x: 37 + (i % 4) * 81, y: h / 2 + (i < 4 ? -66 : 65), w: 73, h: 109 }
}

const navigation = ['album', 'map', 'home'] as const

// 顶栏收紧至 50px 内并严格避让抖音右上角胶囊（右端 <= 250），顺序：设置钮 -> 精力(爱心) -> 金钱(小鱼干)。
const settingsBtn: Rect = { x: 12, y: 8, w: 36, h: 36 }
const stamina: Rect = { x: 54, y: 9, w: 112, h: 34 }
const coinsPill: Rect = { x: 172, y: 9, w: 78, h: 34 }

// 一体化无缝手绘水彩树卷轴几何参数（每幅 390×572 卷轴含 4 根手绘枝桠，第 1 关在最底部，向上攀升至第 100 关）。
export const HOME_BG_IMAGE = 'ui/home-bg.jpg'
export const HOME_BOTTOM_ICONS_IMAGE = 'ui/home-bottom-icons.png'
export const HOME_CAT_IMAGES = [
  'ui/tree-cat-1.png',
  'ui/tree-cat-2.png',
  'ui/tree-cat-3.png',
  'ui/tree-cat-4.png',
  'ui/tree-cat-5.png',
  'ui/tree-cat-6.png',
  'ui/tree-cat-7.png',
  'ui/tree-cat-8.png'
] as const

// 8 只树干小猫 3×2（6 帧）透明雪碧图的单帧原始比例尺寸与逐帧节奏（frameMs 越小动作越轻快）。
const TREE_CAT_SHEET_COLS = 3
const TREE_CAT_SHEET_ROWS = 2
const TREE_CAT_SHEET_FRAMES = TREE_CAT_SHEET_COLS * TREE_CAT_SHEET_ROWS

const TREE_CAT_SPECS: readonly { w: number; h: number; grounded: boolean; frameMs: number }[] = [
  { w: 68, h: 72, grounded: true, frameMs: 180 },   // 1: 纸箱橘猫（探头/摆尾/眨眼/拍箱）
  { w: 76, h: 65, grounded: false, frameMs: 165 },  // 2: 毛线球三花（抬爪拨球/眨眼/甩尾）
  { w: 73, h: 71, grounded: false, frameMs: 170 },  // 3: 蝴蝶白猫（扑蝶/蝴蝶振翅/眨眼）
  { w: 78, h: 63, grounded: false, frameMs: 185 },  // 4: 伸懒腰灰虎斑（伸懒腰/眨眼/前爪小扑）
  { w: 68, h: 72, grounded: false, frameMs: 175 },  // 5: 红领巾暹罗（招手/眨眼/摆尾）
  { w: 66, h: 72, grounded: false, frameMs: 185 },  // 6: 抱鲷鱼烧橘白（舔嘴/抱鱼眨眼/竖耳）
  { w: 80, h: 62, grounded: false, frameMs: 160 },  // 7: 翻肚皮银渐层（四爪交替蹬蹬/打滚）
  { w: 82, h: 60, grounded: true, frameMs: 230 }    // 8: 抱枕打盹奶牛（肚子呼吸/抖耳/摇尾尖）
]

type TreeCatPlacement = {
  spriteIndex: number
  x: number
  offsetY: number
  w: number
  h: number
  flipX: boolean
  phase: number
}

// 每次启动按随机种子为树枝地图生成错落自然的 8 只小猫排布：
// 同一局滑动过程中位置稳定不跳动；每次重进位置、朝向、大小与出现猫咪均随机，且相邻不重复、绝不遮挡星级与邻卡。
function buildRandomTreeCatPlan(count: number, seed: number): (TreeCatPlacement | null)[] {
  let state = (seed >>> 0) || 1
  const nextRand = () => {
    state = (state + 0x6D2B79F5) >>> 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }

  let bag: number[] = []
  let lastSprite = -1
  const drawSprite = () => {
    if (!bag.length) {
      bag = Array.from({ length: HOME_CAT_IMAGES.length }, (_, idx) => idx)
      for (let k = bag.length - 1; k > 0; k--) {
        const j = Math.floor(nextRand() * (k + 1))
        ;[bag[k], bag[j]] = [bag[j], bag[k]]
      }
      if (bag[0] === lastSprite && bag.length > 1) {
        ;[bag[0], bag[1]] = [bag[1], bag[0]]
      }
    }
    const picked = bag.shift()!
    lastSprite = picked
    return picked
  }

  const plan: (TreeCatPlacement | null)[] = []
  let emptyStreak = 0
  let filledStreak = 0
  for (let i = 0; i < count; i++) {
    const mustPlace = emptyStreak >= 2
    const mustSkip = filledStreak >= 3
    const place = mustPlace ? true : mustSkip ? false : nextRand() < 0.68
    if (!place) {
      plan.push(null)
      emptyStreak++
      filledStreak = 0
      continue
    }
    emptyStreak = 0
    filledStreak++

    const spriteIndex = drawSprite()
    const spec = TREE_CAT_SPECS[spriteIndex]
    const scale = 0.90 + nextRand() * 0.16
    const w = Math.round(spec.w * scale)
    const h = Math.round(spec.h * scale)
    const right = i % 2 === 1
    // 严格落在对应左右卡片上方的洁净视区（左卡 x: 14..174-w，右卡 x: 216..376-w），杜绝越界或撞到对侧卡片
    const minX = right ? 216 : 14
    const maxX = Math.max(minX, (right ? 376 : 174) - w)
    const x = Math.round(minX + nextRand() * (maxX - minX))
    // 约 68% 稳稳贴坐于卡片顶沿，约 32%（非纸箱/抱枕类）轻盈点缀于卡顶上方留白空域（安全高度 <= 122px）
    const elevated = !spec.grounded && nextRand() < 0.34
    const offsetY = elevated
      ? Math.round(-h - (16 + nextRand() * 24))
      : Math.round(-h + 5 + nextRand() * 4)
    const flipX = nextRand() < 0.5
    const phase = nextRand() * Math.PI * 2
    plan.push({ spriteIndex, x, offsetY, w, h, flipX, phase })
  }
  return plan
}
export const MAP_VIEW_TOP = 50
export const MAP_NAV_H = 66
export const ALBUM_VIEW_TOP = 100
const ALBUM_BOTTOM_GAP = 16
const ALBUM_PAGER_H = 34
// 翻页条位于 h - 134（底沿 h - 100），距离底部猫头导航顶沿（h - 78）留足 22px 呼吸空隙，彻底消除误触！
const albumPagerY = (h: number) => h - MAP_NAV_H - ALBUM_BOTTOM_GAP - ALBUM_PAGER_H - 6
const albumPagerRect = (next: boolean, h: number): Rect => ({ x: next ? 244 : 68, y: albumPagerY(h), w: 78, h: ALBUM_PAGER_H })
const albumFastPagerRect = (next: boolean, h: number): Rect => ({ x: next ? 328 : 18, y: albumPagerY(h), w: 44, h: ALBUM_PAGER_H })
const albumCardRectAt = (i: number, h: number): Rect => {
  const gridBot = albumPagerY(h) - 10
  const step = Math.max(110, (gridBot - ALBUM_VIEW_TOP) / 3)
  return { x: i % 2 === 0 ? 20 : 202, y: ALBUM_VIEW_TOP + 2 + Math.floor(i / 2) * step, w: 168, h: step - 10 }
}
const albumCatRowRectAt = (i: number, h: number): Rect => {
  const avail = Math.max(260, h - MAP_NAV_H - ALBUM_BOTTOM_GAP - ALBUM_VIEW_TOP)
  const step = Math.min(104, avail / breeds.length)
  return { x: 20, y: ALBUM_VIEW_TOP + 4 + i * step, w: 350, h: Math.max(66, step - 10) }
}
const TREE_TILE_H = 572
const CARD_W = 148
const CARD_H = 124
const BOTTOM_PAD = 34
const TOP_PAD = 96
// 4 根手绘枝桠在单幅无缝水彩卷轴（390×572）内精确标定的卡片底沿与枝干交接点锚点（左0、右1、左2、右3）。
const BRANCH_SLOTS = [
  { x: 18, shelfRatio: 0.916, jx: 183, jyRatio: 0.948 },
  { x: 224, shelfRatio: 0.656, jx: 213, jyRatio: 0.706 },
  { x: 18, shelfRatio: 0.432, jx: 192, jyRatio: 0.486 },
  { x: 224, shelfRatio: 0.179, jx: 208, jyRatio: 0.222 }
] as const

// 确定性伪随机半径表，让树枝与树干交接处的猫爪大小错落自然、绝不千篇一律（r 范围 9.4..16.4）。
const JUNCTION_PAW_RADII = [11.6, 15.2, 9.8, 14.0, 16.4, 10.6, 13.4, 9.4, 15.8, 12.2, 14.6] as const

// 单幅无缝手绘水彩卷轴（390×572）内实测树干左右轮廓采样点（u=0 与 u=1 首尾无缝闭合）。
const TRUNK_SAMPLES: readonly (readonly [number, number, number])[] = [
  [0.000, 176.5, 212.5],
  [0.084, 178.0, 209.5],
  [0.168, 181.0, 212.0],
  [0.252, 184.5, 216.0],
  [0.336, 188.0, 218.5],
  [0.420, 190.5, 221.5],
  [0.503, 190.2, 223.2],
  [0.587, 190.0, 223.0],
  [0.671, 189.0, 223.0],
  [0.755, 186.0, 221.5],
  [0.839, 183.0, 218.5],
  [0.923, 177.5, 214.5],
  [1.000, 176.5, 212.5]
]

// 4 根手绘枝桠在单幅卷轴内从树干分叉口（t=0）延伸至枝梢嫩叶（t=1）的精确中心线与半粗度采样（[x, yRatio, halfH]）。
const BRANCH_CURVES: readonly (readonly (readonly [number, number, number])[])[] = [
  // Slot 0: 左下枝
  [[184, 0.958, 13.5], [166, 0.949, 11.4], [140, 0.929, 8.8], [108, 0.921, 5.8], [78, 0.917, 4.8], [58, 0.912, 3.4]],
  // Slot 1: 右下枝
  [[216, 0.713, 13.5], [238, 0.695, 11.4], [264, 0.669, 8.8], [294, 0.659, 5.6], [320, 0.653, 4.6], [336, 0.646, 3.2]],
  // Slot 2: 左上枝
  [[196, 0.493, 13.5], [172, 0.478, 11.6], [144, 0.450, 9.0], [112, 0.437, 5.8], [82, 0.438, 4.6], [60, 0.431, 3.2]],
  // Slot 3: 右上枝
  [[208, 0.224, 12.6], [230, 0.206, 10.2], [256, 0.184, 7.2], [286, 0.179, 5.0], [314, 0.178, 4.1], [330, 0.170, 2.8]]
]

// 树干螺旋灯带 6 圈/卷轴背面穿行时正面留出的 6 个洁净木纹窗口（错落点缀压花猫爪与小爱心，永不被灯线横切）。
const TRUNK_ORNAMENTS: readonly { u: number; kind: 'paw' | 'heart' }[] = [
  { u: 0.102, kind: 'paw' },
  { u: 0.268, kind: 'heart' },
  { u: 0.435, kind: 'paw' },
  { u: 0.602, kind: 'heart' },
  { u: 0.768, kind: 'paw' },
  { u: 0.935, kind: 'heart' }
]

const TRUNK_HELIX_TURNS = 6
const TRUNK_HELIX_PHASE = -0.22 * Math.PI

function trunkProfileAt(uRaw: number): { cx: number; halfW: number; left: number; right: number } {
  const u = ((uRaw % 1) + 1) % 1
  for (let i = 0; i < TRUNK_SAMPLES.length - 1; i++) {
    const [u0, l0, r0] = TRUNK_SAMPLES[i]
    const [u1, l1, r1] = TRUNK_SAMPLES[i + 1]
    if (u >= u0 && u <= u1) {
      const t = (u - u0) / (u1 - u0)
      const s = t * t * (3 - 2 * t)
      const left = l0 + (l1 - l0) * s
      const right = r0 + (r1 - r0) * s
      return { cx: (left + right) / 2, halfW: (right - left) / 2, left, right }
    }
  }
  return { cx: 194.5, halfW: 18.0, left: 176.5, right: 212.5 }
}

function branchPointAt(slotIdx: number, tRaw: number, tileTop: number): { x: number; y: number; halfH: number; nx: number; ny: number } {
  const pts = BRANCH_CURVES[slotIdx]
  const n = pts.length - 1
  const evalPos = (tVal: number) => {
    const f = Math.max(0, Math.min(1, tVal)) * n
    const i = Math.min(n - 1, Math.floor(f))
    const u = f - i
    const s = u * u * (3 - 2 * u)
    const p0 = pts[i]
    const p1 = pts[i + 1]
    return {
      x: p0[0] + (p1[0] - p0[0]) * u,
      y: tileTop + (p0[1] + (p1[1] - p0[1]) * s) * TREE_TILE_H,
      halfH: p0[2] + (p1[2] - p0[2]) * u
    }
  }
  const t = Math.max(0, Math.min(1, tRaw))
  const cur = evalPos(t)
  const prev = evalPos(Math.max(0, t - 0.015))
  const next = evalPos(Math.min(1, t + 0.015))
  const dx = next.x - prev.x
  const dy = next.y - prev.y
  const len = Math.hypot(dx, dy) || 1
  let nx = -dy / len
  let ny = dx / len
  // 统一法向量朝下（ny >= 0），便于精确区分枝桠上沿与下沿。
  if (ny < 0) {
    nx = -nx
    ny = -ny
  }
  return { x: cur.x, y: cur.y, halfH: cur.halfH, nx, ny }
}

const pages = (count: number) => Math.ceil(levels.length / count)
// 图鉴页顶部猫耳分段胶囊标签与收藏进度/筛选条。
const tab = (cats: boolean): Rect => ({ x: cats ? 197 : 26, y: 22, w: 167, h: 34 })
const albumFilterRect = (collectedOnly: boolean): Rect => (
  collectedOnly ? { x: 314, y: 64, w: 58, h: 28 } : { x: 258, y: 64, w: 54, h: 28 }
)
// 「当前」可爱软萌猫掌定位钮：高悬于右下角猫屋猫耳与 Zz 上方，零重叠误触。
const locatePillRect = (h: number): Rect => ({ x: 304, y: h - MAP_NAV_H - 94, w: 72, h: 74 })
const homeMusicSwitch = (h: number): Rect => ({ x: 208, y: h / 2 - 58, w: 94, h: 40 })
const homeSfxSwitch = (h: number): Rect => ({ x: 208, y: h / 2 + 18, w: 94, h: 40 })

function innerHighlight(c: Ctx, r: Rect, radius: number, inset = 3) {
  box(c, r.x + inset, r.y + inset, r.w - inset * 2, r.h - inset * 2, Math.max(2, radius - inset), '', 'rgba(255,255,255,.72)', 1.2)
}

function macaronButton(c: Ctx, r: Rect, title: string, active = true, tone: 'mint' | 'peach' | 'sky' | 'taro' = 'mint') {
  const palette = {
    mint: { top: macaron.mintLight, bottom: macaron.mint, rim: '#76AC78', ink: '#2F5239' },
    peach: { top: macaron.lemonLight, bottom: macaron.peach, rim: '#D98F82', ink: macaron.ink },
    sky: { top: macaron.skyLight, bottom: macaron.sky, rim: '#70A3C9', ink: '#2C4962' },
    taro: { top: macaron.taroLight, bottom: macaron.taro, rim: '#A584B8', ink: macaron.ink }
  }[tone]
  raised(
    c,
    r,
    13,
    active ? palette.top : '#FCF4F1',
    active ? palette.bottom : '#F2E3E4',
    active ? palette.rim : '#D7B9C2',
    2.5
  )
  innerHighlight(c, r, 13, 3)
  label(c, title, r.x + r.w / 2, r.y + r.h / 2, 15, active ? palette.ink : '#9E818B', true, 'center', r.w - 12)
}

function drawBloom(c: Ctx, x: number, y: number, r: number, color: string, alpha: number) {
  c.save()
  c.globalAlpha = alpha
  const g = c.createRadialGradient(x, y, r * 0.08, x, y, r)
  g.addColorStop(0, color)
  g.addColorStop(1, 'rgba(255,255,255,0)')
  c.fillStyle = g
  c.beginPath()
  c.arc(x, y, r, 0, Math.PI * 2)
  c.fill()
  c.restore()
}

function drawPetal(c: Ctx, x: number, y: number, r: number, angle: number, color = '#FAD0DC', flip = 1) {
  c.save()
  c.translate(x, y)
  c.rotate(angle)
  c.scale(1, flip)
  c.beginPath()
  c.moveTo(-r, 0)
  c.quadraticCurveTo(0, -r * 0.95, r, 0)
  c.quadraticCurveTo(0, r * 0.72, -r, 0)
  c.closePath()
  c.fillStyle = color
  c.fill()
  c.strokeStyle = 'rgba(232,148,166,.46)'
  c.lineWidth = 0.8
  c.stroke()
  c.restore()
}

// 手绘水彩感飘落绿叶（呼应手绘树梢嫩叶配色，含叶脉与轻盈翻转感）。
function drawWatercolorLeaf(c: Ctx, x: number, y: number, len: number, angle: number, flip: number, tint = 0) {
  const fills = ['#CCE6B4', '#BEDFA8', '#D7ECC0'] as const
  c.save()
  c.translate(x, y)
  c.rotate(angle)
  c.scale(1, flip)
  c.beginPath()
  c.moveTo(-len, 0)
  c.quadraticCurveTo(-len * 0.15, -len * 0.62, len, 0)
  c.quadraticCurveTo(-len * 0.15, len * 0.62, -len, 0)
  c.closePath()
  c.fillStyle = fills[tint % fills.length]
  c.fill()
  c.strokeStyle = 'rgba(118,156,102,.56)'
  c.lineWidth = 0.9
  c.stroke()
  // 中央柔嫩叶脉
  c.beginPath()
  c.moveTo(-len * 0.82, 0)
  c.quadraticCurveTo(0, -len * 0.08, len * 0.74, 0)
  c.strokeStyle = 'rgba(255,254,244,.65)'
  c.lineWidth = 0.75
  c.stroke()
  c.restore()
}

// 图鉴页专属可爱绘本猫咪背景：柔和奶油粉紫渐变 + 顶部微光小彩灯弧线 + 猫爪/小鱼干暗纹 + 柔焦水彩花瓣。
function drawAlbumSky(c: Ctx, bounds: Rect, h: number) {
  const { x, y, w, h: bh } = bounds
  const g = c.createLinearGradient(0, 0, 0, h)
  g.addColorStop(0, '#FDEBF2')
  g.addColorStop(0.28, '#F7ECFA')
  g.addColorStop(0.64, '#FFF7EF')
  g.addColorStop(1, '#FCE3ED')
  c.fillStyle = g
  c.fillRect(x, y, w, bh)

  // 柔和奶油光晕与角落云团
  drawBloom(c, 58, 92, 148, 'rgba(255,252,248,.88)', 0.56)
  drawBloom(c, 338, 170, 140, '#EFE4FA', 0.44)
  drawBloom(c, 74, h * 0.62, 152, '#FFE8D8', 0.40)
  drawBloom(c, 326, h * 0.82, 156, '#FCDCEB', 0.46)

  // 顶部柔和弧形小彩灯串（呼应首页树干暖光氛围，极轻不抢画面）
  c.save()
  c.beginPath()
  c.moveTo(0, 6)
  c.quadraticCurveTo(96, 22, 195, 10)
  c.quadraticCurveTo(294, 22, 390, 6)
  c.strokeStyle = 'rgba(229,176,192,.36)'
  c.lineWidth = 1.1
  c.stroke()
  const fairyDots = [
    [28, 11.5, '#FFE8A3'], [78, 15.5, '#FFD0DF'], [134, 14.5, '#FFEFC2'],
    [256, 14.5, '#FFEFC2'], [312, 15.5, '#FFD0DF'], [362, 11.5, '#FFE8A3']
  ] as const
  for (const [fx, fy, col] of fairyDots) {
    oval(c, fx, fy, 4.8, 4.8, 'rgba(255,244,208,.40)')
    oval(c, fx, fy, 2.3, 2.3, col)
  }
  c.restore()

  // 可爱背景猫咪元素：淡粉猫爪印 + 迷你小鱼干暗纹 + 奶油星点
  const paws = [
    [34, 134, -0.26, 16], [358, 224, 0.24, 15], [26, 368, 0.18, 14],
    [362, 468, -0.22, 16], [38, 608, -0.18, 15], [354, 678, 0.25, 14]
  ] as const
  for (const [px, py, rot, sz] of paws) {
    if (py > h - MAP_NAV_H - 12) continue
    c.save()
    c.translate(px, py)
    c.rotate(rot)
    icon(c, 'paw', 0, 0, sz, 'rgba(225,168,190,.16)')
    c.restore()
  }

  // 迷你暖橘小鱼干轮廓暗纹
  const fishes = [
    [352, 128, -0.28], [30, 266, 0.22], [356, 566, -0.20]
  ] as const
  for (const [fx, fy, rot] of fishes) {
    if (fy > h - MAP_NAV_H - 18) continue
    c.save()
    c.translate(fx, fy)
    c.rotate(rot)
    c.fillStyle = 'rgba(241,182,158,.15)'
    c.beginPath()
    c.ellipse(0, 0, 9.5, 5.2, 0, 0, Math.PI * 2)
    c.fill()
    c.beginPath()
    c.moveTo(8, 0)
    c.lineTo(14.5, -4.6)
    c.lineTo(13.2, 0)
    c.lineTo(14.5, 4.6)
    c.closePath()
    c.fill()
    c.restore()
  }

  // 零散粉樱小花瓣与暖星
  drawPetal(c, 16, 186, 5.2, 0.4, 'rgba(250,206,220,.55)', 1)
  drawPetal(c, 374, 332, 5.6, -0.5, 'rgba(250,206,220,.52)', -1)
  drawPetal(c, 18, 514, 4.8, 0.7, 'rgba(250,206,220,.50)', 1)
  sparkle(c, 370, 174, 4.2, 'rgba(255,232,174,.78)')
  sparkle(c, 18, 434, 3.8, 'rgba(255,232,174,.72)')
}

// 趴在图鉴顶栏右上角探头的软萌奶油小猫贴饰（纯矢量高清绘制，不遮挡按钮且呼应首页猫咪质感）。
function drawAlbumPeekingKitten(c: Ctx, cx: number, baseY: number, now: number, scale = 0.80) {
  const bob = Math.sin(now / 920) * 1.0
  c.save()
  c.translate(cx, baseY + bob)
  c.scale(scale, scale)

  // 圆滚滚小猫头与双猫耳
  for (const side of [-1, 1]) {
    c.beginPath()
    c.moveTo(side * 6, -13)
    c.quadraticCurveTo(side * 16.5, -26, side * 18.5, -8)
    c.closePath()
    c.fillStyle = '#FFF7EE'
    c.fill()
    c.strokeStyle = '#C99888'
    c.lineWidth = 1.4
    c.stroke()

    c.beginPath()
    c.moveTo(side * 8.2, -12.5)
    c.quadraticCurveTo(side * 14.2, -21, side * 15.4, -10)
    c.closePath()
    c.fillStyle = '#FAC5D4'
    c.fill()
  }

  // 脸蛋
  c.beginPath()
  c.ellipse(0, -6.5, 17.5, 13.5, 0, Math.PI * 0.92, Math.PI * 2.08)
  c.quadraticCurveTo(16, 1.5, 0, 1.5)
  c.quadraticCurveTo(-16, 1.5, -17.3, -3.5)
  c.closePath()
  c.fillStyle = '#FFF9F2'
  c.fill()
  c.strokeStyle = '#C99888'
  c.lineWidth = 1.4
  c.stroke()

  // 额头淡橘小花纹
  c.fillStyle = 'rgba(242,178,126,.55)'
  c.beginPath()
  c.ellipse(0, -16.8, 2.2, 4.2, 0, 0, Math.PI * 2)
  c.ellipse(-5.2, -16, 1.7, 3.4, -0.28, 0, Math.PI * 2)
  c.ellipse(5.2, -16, 1.7, 3.4, 0.28, 0, Math.PI * 2)
  c.fill()

  // 弯弯笑眼与腮红
  c.strokeStyle = '#6D4B4A'
  c.lineWidth = 1.45
  c.lineCap = 'round'
  for (const side of [-1, 1]) {
    c.beginPath()
    c.arc(side * 6.5, -6.5, 2.6, Math.PI * 1.15, Math.PI * 1.85)
    c.stroke()
    oval(c, side * 10.2, -3.6, 3.1, 1.8, 'rgba(247,164,186,.52)')
  }
  // 小粉鼻与猫咪嘴
  oval(c, 0, -4.6, 1.9, 1.3, '#EE93A8')
  c.beginPath()
  c.moveTo(-2.6, -2.5)
  c.quadraticCurveTo(-1.1, -0.8, 0, -2.4)
  c.quadraticCurveTo(1.1, -0.8, 2.6, -2.5)
  c.strokeStyle = '#8A605E'
  c.lineWidth = 1.1
  c.stroke()

  // 搭在边缘上的两只软萌小肉爪
  for (const side of [-1, 1]) {
    c.beginPath()
    c.ellipse(side * 10.5, 1.2, 5.2, 3.6, side * 0.12, 0, Math.PI * 2)
    c.fillStyle = '#FFF9F2'
    c.fill()
    c.strokeStyle = '#C99888'
    c.lineWidth = 1.25
    c.stroke()
  }
  c.restore()
}

// 暖系宫崎骏粉/奶油/浅紫柔和渐变兜底背景（原画加载中、加载失败、宽屏留白共用）。
function drawFallbackSky(c: Ctx, bounds: Rect, h: number, album = false) {
  if (album) {
    drawAlbumSky(c, bounds, h)
    return
  }
  const { x, y, w, h: bh } = bounds
  const g = c.createLinearGradient(0, 0, 0, h)
  if (album) {
    g.addColorStop(0, '#FBEBF1')
    g.addColorStop(0.32, '#F4ECFA')
    g.addColorStop(0.68, '#FFF6EE')
    g.addColorStop(1, '#FCE4EE')
  } else {
    g.addColorStop(0, '#FAE7EE')
    g.addColorStop(0.28, '#F5ECF9')
    g.addColorStop(0.62, '#FFF5EA')
    g.addColorStop(0.86, '#FCE0EB')
    g.addColorStop(1, '#F9D3E2')
  }
  c.fillStyle = g
  c.fillRect(x, y, w, bh)

  drawBloom(c, 68, 122, 152, 'rgba(255,252,248,.82)', 0.44)
  drawBloom(c, 330, h * 0.36, 148, '#EFE6FA', 0.42)
  drawBloom(c, 92, h * 0.78, 160, '#FDE0EC', 0.4)

  // 极淡猫爪暗纹（零干扰、零虚线）
  for (let i = 0; i < 4; i++) {
    const px = 44 + ((i * 127) % 302)
    const py = 112 + ((i * 151) % Math.max(220, h - 200))
    c.save()
    c.translate(px, py)
    c.rotate(i % 2 === 0 ? -0.22 : 0.2)
    icon(c, 'paw', 0, 0, 17, 'rgba(222,174,196,.13)')
    c.restore()
  }
}

function imageSize(img: HTMLImageElement | undefined): { w: number; h: number } | undefined {
  if (!img) return undefined
  const w = img.naturalWidth || img.width || 0
  const h = img.naturalHeight || img.height || 0
  return w > 0 && h > 0 ? { w, h } : undefined
}

// 天空 + 树干 + 枝桠 + 串灯 + 猫耳徽章一体化无缝水彩卷轴绘制（随 scrollY 1:1 无限平滑拼接）。
function drawUnifiedTreeScroll(
  c: Ctx,
  img: HTMLImageElement,
  bounds: Rect,
  tile0BottomY: number
) {
  const size = imageSize(img)
  if (!size) return
  const iw = size.w
  const ih = size.h

  const topEdge = bounds.y
  const botEdge = bounds.y + bounds.h
  const minTile = Math.floor((tile0BottomY - botEdge) / TREE_TILE_H) - 1
  const maxTile = Math.ceil((tile0BottomY - topEdge) / TREE_TILE_H)

  for (let k = minTile; k <= maxTile; k++) {
    const rawTop = tile0BottomY - (k + 1) * TREE_TILE_H
    if (rawTop + TREE_TILE_H <= topEdge || rawTop >= botEdge) continue
    // 保持与关卡卡完全一致的浮点亚像素坐标（仅两端各微扩 0.25px 防接缝细线），杜绝 floor/ceil 取整导致的树干上下跳动。
    c.drawImage(img, 0, 0, iw, ih, 0, rawTop - 0.25, 390, TREE_TILE_H + 0.5)
  }

  // 宽屏桌面左右微羽化融入粉紫水彩底色，竖屏手机（390px）满幅直出无羽化且零多余裁剪。
  if (bounds.w > 394) {
    const feather = 26
    const leftFade = c.createLinearGradient(0, 0, feather, 0)
    leftFade.addColorStop(0, 'rgba(251,234,242,.92)')
    leftFade.addColorStop(1, 'rgba(251,234,242,0)')
    c.fillStyle = leftFade
    c.fillRect(0, bounds.y, feather, bounds.h)

    const rightFade = c.createLinearGradient(390 - feather, 0, 390, 0)
    rightFade.addColorStop(0, 'rgba(251,234,242,0)')
    rightFade.addColorStop(1, 'rgba(251,234,242,.92)')
    c.fillStyle = rightFade
    c.fillRect(390 - feather, bounds.y, feather, bounds.h)
  }
}

// 首帧冷启动 / 原画解码期间或降级时的手绘水彩风矢量树干与枝桠（与 home-bg.jpg 像素级 1:1 对齐，彻底杜绝开屏只有关卡不见树）。
function drawFallbackTreeScroll(c: Ctx, bounds: Rect, tile0BottomY: number) {
  const topEdge = bounds.y
  const botEdge = bounds.y + bounds.h
  const minTile = Math.floor((tile0BottomY - botEdge) / TREE_TILE_H) - 1
  const maxTile = Math.ceil((tile0BottomY - topEdge) / TREE_TILE_H)

  c.save()
  c.beginPath()
  c.rect(bounds.x, bounds.y, bounds.w, bounds.h)
  c.clip()

  const trunkGrad = c.createLinearGradient(174, 0, 224, 0)
  trunkGrad.addColorStop(0, '#E8B5A4')
  trunkGrad.addColorStop(0.24, '#FFF2E8')
  trunkGrad.addColorStop(0.56, '#F8D6C3')
  trunkGrad.addColorStop(0.86, '#E8B39F')
  trunkGrad.addColorStop(1, '#D69B8C')

  for (let k = minTile; k <= maxTile; k++) {
    const tileTop = tile0BottomY - (k + 1) * TREE_TILE_H
    if (tileTop + TREE_TILE_H < topEdge - 20 || tileTop > botEdge + 20) continue

    // 1) 主干柔和水彩柱体
    const steps = 28
    const leftPts: [number, number][] = []
    const rightPts: [number, number][] = []
    for (let s = 0; s <= steps; s++) {
      const u = s / steps
      const p = trunkProfileAt(u)
      const y = tileTop + u * TREE_TILE_H
      leftPts.push([p.left, y])
      rightPts.push([p.right, y])
    }
    c.beginPath()
    c.moveTo(leftPts[0][0], leftPts[0][1])
    for (let s = 1; s < leftPts.length; s++) c.lineTo(leftPts[s][0], leftPts[s][1])
    for (let s = rightPts.length - 1; s >= 0; s--) c.lineTo(rightPts[s][0], rightPts[s][1])
    c.closePath()
    c.fillStyle = trunkGrad
    c.fill()

    // 2) 四根贴合原画轮廓的柔和水彩枝桠与枝梢嫩叶
    for (let si = 0; si < BRANCH_CURVES.length; si++) {
      const bSteps = 18
      const topPts: [number, number][] = []
      const botPts: [number, number][] = []
      let minY = Infinity
      let maxY = -Infinity
      for (let s = 0; s <= bSteps; s++) {
        const bp = branchPointAt(si, s / bSteps, tileTop)
        const tx = bp.x - bp.nx * bp.halfH
        const ty = bp.y - bp.ny * bp.halfH
        const bx = bp.x + bp.nx * bp.halfH
        const by = bp.y + bp.ny * bp.halfH
        topPts.push([tx, ty])
        botPts.push([bx, by])
        if (ty < minY) minY = ty
        if (by > maxY) maxY = by
      }
      const bGrad = c.createLinearGradient(0, minY, 0, maxY)
      bGrad.addColorStop(0, '#FFF1E6')
      bGrad.addColorStop(0.5, '#F7D3C0')
      bGrad.addColorStop(1, '#E3AC99')

      c.beginPath()
      c.moveTo(topPts[0][0], topPts[0][1])
      for (let s = 1; s < topPts.length; s++) c.lineTo(topPts[s][0], topPts[s][1])
      for (let s = botPts.length - 1; s >= 0; s--) c.lineTo(botPts[s][0], botPts[s][1])
      c.closePath()
      c.fillStyle = bGrad
      c.fill()

      // 枝桠外沿柔细水彩描边（从树干外缘起笔，避免交接处出现生硬接缝线）
      c.strokeStyle = 'rgba(196,136,124,.74)'
      c.lineWidth = 1.25
      c.lineCap = 'round'
      c.beginPath()
      c.moveTo(topPts[2][0], topPts[2][1])
      for (let s = 3; s < topPts.length; s++) c.lineTo(topPts[s][0], topPts[s][1])
      c.stroke()
      c.beginPath()
      c.moveTo(botPts[2][0], botPts[2][1])
      for (let s = 3; s < botPts.length; s++) c.lineTo(botPts[s][0], botPts[s][1])
      c.stroke()

      // 枝梢小分叉与嫩绿水彩嫩叶
      const tip = branchPointAt(si, 1, tileTop)
      const dir = si % 2 === 0 ? -1 : 1
      c.beginPath()
      c.moveTo(tip.x, tip.y)
      c.lineTo(tip.x + dir * 13, tip.y - 10)
      c.moveTo(tip.x, tip.y)
      c.lineTo(tip.x + dir * 12, tip.y + 6)
      c.strokeStyle = 'rgba(196,136,124,.76)'
      c.lineWidth = 1.15
      c.stroke()
      drawWatercolorLeaf(c, tip.x + dir * 16, tip.y - 14, 7.5, dir > 0 ? -0.75 : -2.35, 1, si)
      drawWatercolorLeaf(c, tip.x + dir * 15, tip.y + 8, 6.4, dir > 0 ? 0.55 : 2.55, -1, si + 1)
    }

    // 3) 树干左右柔细水彩轮廓与高光筋
    c.strokeStyle = 'rgba(196,136,124,.72)'
    c.lineWidth = 1.3
    c.beginPath()
    c.moveTo(leftPts[0][0], leftPts[0][1])
    for (let s = 1; s < leftPts.length; s++) c.lineTo(leftPts[s][0], leftPts[s][1])
    c.stroke()
    c.beginPath()
    c.moveTo(rightPts[0][0], rightPts[0][1])
    for (let s = 1; s < rightPts.length; s++) c.lineTo(rightPts[s][0], rightPts[s][1])
    c.stroke()

    c.strokeStyle = 'rgba(255,250,245,.58)'
    c.lineWidth = 3.2
    c.beginPath()
    for (let s = 0; s <= steps; s++) {
      const u = s / steps
      const p = trunkProfileAt(u)
      const hx = p.left + (p.right - p.left) * 0.28
      const hy = tileTop + u * TREE_TILE_H
      if (s === 0) c.moveTo(hx, hy)
      else c.lineTo(hx, hy)
    }
    c.stroke()
  }

  c.restore()
}

// 逐帧播放 3×2（6 帧）透明猫咪雪碧图（真正的猫咪眨眼/招手/摆尾/扑蝶/拨球/打滚/呼吸动作，搭配轻点撸猫冒爱心互动）。
function drawAnimatedTreeCat(
  c: Ctx,
  img: HTMLImageElement | undefined,
  spriteIndex: number,
  x: number,
  y: number,
  w: number,
  h: number,
  flipX: boolean,
  now: number,
  phase: number,
  pettedAt?: number
) {
  const size = imageSize(img)
  if (!img || !size) return
  const spec = TREE_CAT_SPECS[spriteIndex] ?? TREE_CAT_SPECS[0]
  const dir = flipX ? -1 : 1
  const t = now / 1000

  // 轻点撸猫反馈：短促开心小蹦 + 播快动作节奏 + 飘出粉嫩爱心与金星；平时不做整图摇晃，完全展示真实的逐帧猫咪动作！
  let petProgress = -1
  let ty = 0
  let rot = 0
  let sx = 1
  let sy = 1
  if (pettedAt !== undefined) {
    const u = (now - pettedAt) / 760
    if (u >= 0 && u <= 1) {
      petProgress = u
      const hop = u < 0.56 ? Math.sin((u / 0.56) * Math.PI) : Math.sin(((u - 0.56) / 0.44) * Math.PI) * 0.25
      ty = -hop * 11.5
      const damp = 1 - u
      rot = Math.sin(u * Math.PI * 4) * damp * 0.11
      sy = 1 + Math.sin(u * Math.PI * 2.5) * damp * 0.10
      sx = 1 - Math.sin(u * Math.PI * 2.5) * damp * 0.07
    }
  }

  // 计算当前播放帧（错开相位避免满屏猫咪同步眨眼；被撸时动作略微加快显兴奋）
  const stepMs = petProgress >= 0 ? Math.max(95, spec.frameMs * 0.65) : spec.frameMs
  const frameOffset = Math.floor((phase / (Math.PI * 2)) * TREE_CAT_SHEET_FRAMES)
  const frameIdx = (Math.floor(Math.max(0, now) / stepMs) + frameOffset) % TREE_CAT_SHEET_FRAMES
  const col = frameIdx % TREE_CAT_SHEET_COLS
  const row = Math.floor(frameIdx / TREE_CAT_SHEET_COLS)
  const sw = size.w / TREE_CAT_SHEET_COLS
  const sh = size.h / TREE_CAT_SHEET_ROWS

  const pivotRatio = 0.90
  const px = x + w / 2
  const py = y + h * pivotRatio + ty
  c.save()
  c.translate(px, py)
  if (rot !== 0) c.rotate(rot * dir)
  c.scale(dir * sx, sy)
  c.drawImage(img, col * sw, row * sh, sw, sh, -w / 2, -h * pivotRatio, w, h)
  c.restore()

  // 打盹奶牛猫头顶保留轻盈飘升的矢量 z / Z 睡梦气泡（零 fillText 开销）
  if (spriteIndex === 7) {
    for (let k = 0; k < 2; k++) {
      const zt = (t * 0.42 + phase * 0.3 + k * 0.5) % 1
      const alpha = Math.sin(zt * Math.PI) * 0.82
      if (alpha <= 0.04) continue
      const zx = x + w * (flipX ? 0.28 : 0.72) + Math.sin(zt * Math.PI * 2) * 3.5 * dir
      const zy = y + 6 - zt * 20
      const sz = (k === 0 ? 3.2 : 4.2) + zt * 1.4
      c.save()
      c.globalAlpha = alpha
      c.strokeStyle = '#A57E92'
      c.lineWidth = 1.65
      c.lineCap = 'round'
      c.lineJoin = 'round'
      c.beginPath()
      c.moveTo(zx - sz, zy - sz)
      c.lineTo(zx + sz, zy - sz)
      c.lineTo(zx - sz, zy + sz)
      c.lineTo(zx + sz, zy + sz)
      c.stroke()
      c.restore()
    }
  }

  // 轻点撸猫飘散的 3 颗粉嫩爱心 + 2 颗金星
  if (petProgress >= 0) {
    const fade = 1 - petProgress * petProgress
    c.save()
    c.globalAlpha = Math.max(0, fade)
    const rise = petProgress * 26
    const cx = x + w / 2
    heart(c, cx - 14 - petProgress * 7, y + 6 - rise, 5.2, '#F37A97')
    heart(c, cx + 2, y - 2 - rise * 1.25, 6.2, '#FF8FA8')
    heart(c, cx + 15 + petProgress * 6, y + 8 - rise * 0.9, 4.8, '#F698AD')
    sparkle(c, cx - 22 - petProgress * 5, y + 12 - rise * 0.75, 4.2 * fade, '#FFD452')
    sparkle(c, cx + 22 + petProgress * 5, y + 6 - rise * 1.1, 4.5 * fade, '#FFD452')
    c.restore()
  }
}

// 树干表面柔和压花感迷你猫爪印（随机大小与微倾角，自然融进手绘奶桃木纹）。
function drawTrunkEmbossedPaw(c: Ctx, cx: number, cy: number, scale: number, tilt: number) {
  c.save()
  c.translate(cx, cy)
  c.rotate(tilt)
  c.scale(scale, scale)
  const fill = 'rgba(255,244,238,.66)'
  const stroke = 'rgba(198,136,124,.58)'
  const drawPad = (x: number, y: number, rx: number, ry: number, rot = 0) => {
    c.save()
    c.translate(x, y)
    c.rotate(rot)
    c.beginPath()
    c.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2)
    c.fillStyle = fill
    c.fill()
    c.strokeStyle = stroke
    c.lineWidth = 0.9
    c.stroke()
    c.restore()
  }
  drawPad(0, 2.4, 4.0, 3.1, 0)
  drawPad(-4.7, -1.6, 1.6, 2.05, -0.34)
  drawPad(-1.7, -3.5, 1.6, 2.1, -0.1)
  drawPad(1.7, -3.5, 1.6, 2.1, 0.1)
  drawPad(4.7, -1.6, 1.6, 2.05, 0.34)
  c.restore()
}

// 树干表面柔和压花感小桃心（暖粉/杏桃淡染 + 柔白高光点）。
function drawTrunkEmbossedHeart(c: Ctx, cx: number, cy: number, scale: number, tilt: number, blush: boolean) {
  c.save()
  c.translate(cx, cy)
  c.rotate(tilt)
  c.scale(scale, scale)
  c.beginPath()
  c.moveTo(0, 4.6)
  c.bezierCurveTo(-5.8, 0.8, -6.2, -4.4, -2.6, -4.8)
  c.bezierCurveTo(-0.8, -5.0, 0, -3.3, 0, -2.5)
  c.bezierCurveTo(0, -3.3, 0.8, -5.0, 2.6, -4.8)
  c.bezierCurveTo(6.2, -4.4, 5.8, 0.8, 0, 4.6)
  c.closePath()
  c.fillStyle = blush ? 'rgba(250,192,208,.76)' : 'rgba(252,206,184,.80)'
  c.fill()
  c.strokeStyle = 'rgba(198,136,126,.58)'
  c.lineWidth = 0.9
  c.stroke()
  oval(c, -1.8, -2.0, 1.0, 0.7, 'rgba(255,255,255,.72)')
  c.restore()
}

// 绘制单颗暖金露珠小灯泡（双层柔光晕替代每帧 createRadialGradient，兼顾梦幻暖晕与零分配 60fps）。
function drawFairyBulb(c: Ctx, x: number, y: number, scale: number, pulse: number) {
  const r = 2.35 * scale
  c.beginPath()
  c.arc(x, y, 8.6 * scale, 0, Math.PI * 2)
  c.fillStyle = `rgba(255,229,144,${(0.14 * pulse).toFixed(3)})`
  c.fill()
  c.beginPath()
  c.arc(x, y, 4.7 * scale, 0, Math.PI * 2)
  c.fillStyle = `rgba(255,238,168,${(0.30 * pulse).toFixed(3)})`
  c.fill()
  oval(c, x, y, r, r, '#FFF6C4')
  c.beginPath()
  c.arc(x, y, r, 0, Math.PI * 2)
  c.strokeStyle = 'rgba(212,158,88,.56)'
  c.lineWidth = 0.55
  c.stroke()
  oval(c, x - 0.52 * scale, y - 0.58 * scale, 0.88 * scale, 0.88 * scale, '#FFFFFF')
}

interface HelixPoint {
  readonly x: number
  readonly y: number
  readonly depth: number
}

interface CachedHelixSeg {
  readonly pts: readonly HelixPoint[]
  readonly minY: number
  readonly maxY: number
  readonly bulbs: readonly HelixPoint[]
}

interface CachedBranchCoils {
  readonly segs: readonly CachedHelixSeg[]
  readonly ax: number
  readonly ay: number
  readonly bx: number
  readonly by: number
}

// 模块启动时一次性预计算树干与四根枝桠的 3D 螺旋贴木采样点（卷轴局部坐标 0..572），滑屏期间零三角函数计算与零对象分配。
const TRUNK_HELIX_CACHE: readonly CachedHelixSeg[] = (() => {
  const steps = 120
  const rawSegs: HelixPoint[][] = []
  let current: HelixPoint[] = []
  for (let s = 0; s <= steps; s++) {
    const u = s / steps
    const y = u * TREE_TILE_H
    const theta = 2 * Math.PI * TRUNK_HELIX_TURNS * u + TRUNK_HELIX_PHASE
    const ct = Math.cos(theta)
    if (ct >= 0) {
      const prof = trunkProfileAt(u)
      const st = Math.sin(theta)
      const x = prof.cx + st * (prof.halfW + 0.5)
      const sag = 3.2 * Math.pow(ct, 0.85)
      current.push({ x, y: y + sag, depth: ct })
    } else if (current.length > 0) {
      if (current.length >= 3) rawSegs.push(current)
      current = []
    }
  }
  if (current.length >= 3) rawSegs.push(current)
  const bulbFracs = [0.24, 0.52, 0.78] as const
  return rawSegs.map(pts => ({
    pts,
    minY: pts[0].y,
    maxY: pts[pts.length - 1].y,
    bulbs: bulbFracs.map(f => pts[Math.min(pts.length - 1, Math.floor(f * (pts.length - 1)))])
  }))
})()

const BRANCH_COIL_CACHE: readonly CachedBranchCoils[] = BRANCH_CURVES.map((_, slotIdx) => {
  const turns = 3.25
  const steps = 68
  const rawSegs: HelixPoint[][] = []
  let current: HelixPoint[] = []
  for (let s = 0; s <= steps; s++) {
    const frac = s / steps
    const bt = 0.04 + 0.90 * frac
    const bp = branchPointAt(slotIdx, bt, 0)
    const phi = 2 * Math.PI * turns * frac + 0.30 * Math.PI
    const cp = Math.cos(phi)
    if (cp >= 0) {
      const sp = Math.sin(phi)
      const slack = 1.55 * cp * (sp > 0 ? 1.0 : 0.35)
      const rOff = sp * (bp.halfH + 0.45) + slack
      current.push({ x: bp.x + bp.nx * rOff, y: bp.y + bp.ny * rOff, depth: cp })
    } else if (current.length > 0) {
      if (current.length >= 3) rawSegs.push(current)
      current = []
    }
  }
  if (current.length >= 3) rawSegs.push(current)
  const bulbFracs = [0.42, 0.84] as const
  const segs: CachedHelixSeg[] = rawSegs.map(pts => ({
    pts,
    minY: Math.min(pts[0].y, pts[pts.length - 1].y),
    maxY: Math.max(pts[0].y, pts[pts.length - 1].y),
    bulbs: bulbFracs.map(f => pts[Math.min(pts.length - 1, Math.floor(f * (pts.length - 1)))])
  }))
  const pA = branchPointAt(slotIdx, 0.14, 0)
  const pB = branchPointAt(slotIdx, 0.56, 0)
  return {
    segs,
    ax: pA.x + pA.nx * (pA.halfH + 0.35),
    ay: pA.y + pA.ny * (pA.halfH + 0.35),
    bx: pB.x + pB.nx * (pB.halfH + 0.35),
    by: pB.y + pB.ny * (pB.halfH + 0.35)
  }
})

// 预计算树干压花装饰的卷轴局部坐标（避免每帧重复插值 trunkProfileAt）。
const TRUNK_ORNAMENT_CACHE = TRUNK_ORNAMENTS.map(item => ({
  ...item,
  cx: trunkProfileAt(item.u).cx,
  localY: item.u * TREE_TILE_H
}))

// 绘制单段紧贴树皮曲面的灯丝（树皮接触投影 + 暖金光晕 + 纤细金丝 + 中心柔白高光 + 边缘隐入收口）。
function strokeWrappedFilament(
  c: Ctx,
  pts: readonly HelixPoint[],
  wireWidth: number,
  shadowOffsetY: number
) {
  if (pts.length < 2) return
  c.save()
  c.lineCap = 'round'
  c.lineJoin = 'round'

  // 1) 紧贴树皮的暖棕柔影（仅正面中段，令灯带真正“压”在树皮上而非悬浮）
  let inShadow = false
  c.beginPath()
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i]
    if (p.depth > 0.12) {
      if (!inShadow) {
        c.moveTo(p.x, p.y + shadowOffsetY)
        inShadow = true
      } else {
        c.lineTo(p.x, p.y + shadowOffsetY)
      }
    } else {
      inShadow = false
    }
  }
  c.strokeStyle = 'rgba(148,86,66,.22)'
  c.lineWidth = wireWidth * 1.95
  c.stroke()

  // 2) 柔金外晕 + 3) 主暖金细丝（复用同一路径）
  c.beginPath()
  c.moveTo(pts[0].x, pts[0].y)
  for (let i = 1; i < pts.length; i++) c.lineTo(pts[i].x, pts[i].y)
  c.strokeStyle = 'rgba(255,226,150,.38)'
  c.lineWidth = wireWidth * 2.6
  c.stroke()
  c.strokeStyle = 'rgba(216,158,92,.88)'
  c.lineWidth = wireWidth
  c.stroke()

  // 4) 正面中段奶白高光丝，增强圆柱立体感
  let inHi = false
  c.beginPath()
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i]
    if (p.depth > 0.34) {
      if (!inHi) {
        c.moveTo(p.x, p.y - 0.35)
        inHi = true
      } else {
        c.lineTo(p.x, p.y - 0.35)
      }
    } else {
      inHi = false
    }
  }
  c.strokeStyle = 'rgba(255,248,218,.76)'
  c.lineWidth = wireWidth * 0.54
  c.stroke()

  // 5) 左右转入树背处的柔暗折角微点，体现线缆绕到树干/枝桠背面
  const first = pts[0]
  const last = pts[pts.length - 1]
  oval(c, first.x, first.y, 1.05, 1.05, 'rgba(184,122,72,.64)')
  oval(c, last.x, last.y, 1.05, 1.05, 'rgba(184,122,72,.64)')
  c.restore()
}

// 连续无缝螺旋缠绕在树干圆柱表面的暖金小灯带（直接复用预计算路径，零滑屏计算开销）。
function drawTrunkHelixLights(
  c: Ctx,
  tileTop: number,
  tileIdx: number,
  viewTop: number,
  viewBottom: number,
  now: number
) {
  const t = now / 1000
  c.save()
  c.translate(0, tileTop)
  for (let si = 0; si < TRUNK_HELIX_CACHE.length; si++) {
    const seg = TRUNK_HELIX_CACHE[si]
    if (tileTop + seg.maxY < viewTop - 24 || tileTop + seg.minY > viewBottom + 24) continue

    strokeWrappedFilament(c, seg.pts, 1.2, 1.85)

    for (let b = 0; b < seg.bulbs.length; b++) {
      const p = seg.bulbs[b]
      const pulse = 0.68 + 0.32 * Math.sin(t * 2.25 + (tileIdx * 7 + si) * 1.45 + b * 2.05)
      drawFairyBulb(c, p.x, p.y + 1.05, 0.8 + 0.24 * p.depth, pulse)
    }
  }
  c.restore()
}

// 从树干分叉口顺势缠绕至树枝梢头的立体螺旋灯带（复用预计算贴木线圈 + 枝下轻柔小灯弧）。
function drawBranchWrappedLights(
  c: Ctx,
  slotIdx: number,
  tileTop: number,
  now: number,
  levelIndex: number
) {
  const t = now / 1000
  const cached = BRANCH_COIL_CACHE[slotIdx]

  c.save()
  c.translate(0, tileTop)
  for (let si = 0; si < cached.segs.length; si++) {
    const seg = cached.segs[si]
    strokeWrappedFilament(c, seg.pts, 1.08, 1.45)

    for (let b = 0; b < seg.bulbs.length; b++) {
      const p = seg.bulbs[b]
      const pulse = 0.68 + 0.32 * Math.sin(t * 2.35 + levelIndex * 1.35 + si * 1.7 + b * 2.1)
      drawFairyBulb(c, p.x, p.y + 0.85, 0.82 + 0.20 * p.depth, pulse)
    }
  }

  // 枝干斜臂下方极轻柔的 8px 小灯弧（紧挨树枝底缘，微风只做 1.2px 柔和呼吸，既灵动又绝不割裂）
  const { ax, ay, bx, by } = cached
  const breezeX = Math.sin(t * 1.65 + levelIndex * 1.15) * 1.4
  const breezeY = Math.cos(t * 1.4 + levelIndex * 1.4) * 1.0
  const mx = (ax + bx) / 2 + breezeX
  const my = Math.max(ay, by) + 8.2 + breezeY

  c.lineCap = 'round'
  c.beginPath()
  c.moveTo(ax, ay)
  c.quadraticCurveTo(mx, my, bx, by)
  c.strokeStyle = 'rgba(255,228,154,.36)'
  c.lineWidth = 2.4
  c.stroke()
  c.strokeStyle = 'rgba(218,164,98,.80)'
  c.lineWidth = 0.95
  c.stroke()

  const drapeStops = [0.32, 0.68] as const
  for (let b = 0; b < drapeStops.length; b++) {
    const u = drapeStops[b]
    const inv = 1 - u
    const qx = inv * inv * ax + 2 * inv * u * mx + u * u * bx
    const qy = inv * inv * ay + 2 * inv * u * my + u * u * by
    const pulse = 0.70 + 0.30 * Math.sin(t * 2.4 + levelIndex * 1.2 + b * 2.0)
    drawFairyBulb(c, qx, qy + 1.4, 0.9, pulse)
  }
  c.restore()
}

// 位于树枝与树干交接处的柔和手绘水彩风猫耳猫爪徽章（每关随机错落大小 + 轻微自然倾角）。
function drawJunctionPawMedallion(c: Ctx, cx: number, cy: number, r: number, tilt: number) {
  c.save()
  c.translate(cx, cy)
  c.rotate(tilt)

  // 柔和奶桃漫反射投影（双层半透圆替代模糊滤镜，滑屏零模糊开销）
  oval(c, 0, 2.2, r + 2.2, r + 2.2, 'rgba(196,134,122,.14)')
  oval(c, 0, 1.3, r + 0.8, r + 0.8, 'rgba(196,134,122,.18)')

  // 顶部两枚圆润水彩猫耳
  for (const side of [-1, 1]) {
    c.beginPath()
    c.moveTo(side * (r * 0.18), -r * 0.86)
    c.quadraticCurveTo(side * (r * 0.72), -r * 1.44, side * (r * 0.90), -r * 0.40)
    c.closePath()
    c.fillStyle = '#FEF3EB'
    c.fill()
    c.strokeStyle = '#D3A091'
    c.lineWidth = Math.max(0.95, r * 0.095)
    c.stroke()
    c.beginPath()
    c.moveTo(side * (r * 0.34), -r * 0.80)
    c.quadraticCurveTo(side * (r * 0.64), -r * 1.16, side * (r * 0.74), -r * 0.52)
    c.closePath()
    c.fillStyle = '#FAD3DD'
    c.fill()
  }

  // 主体柔光奶桃圆徽章
  c.beginPath()
  c.arc(0, 0, r, 0, Math.PI * 2)
  c.fillStyle = enamel(c, -r, r * 2, '#FFFBF8', '#FBE2D9')
  c.fill()
  c.strokeStyle = '#D3A091'
  c.lineWidth = Math.max(1.0, r * 0.1)
  c.stroke()

  // 内环微柔白高光
  c.beginPath()
  c.arc(0, 0, Math.max(2, r - 2.1), 0, Math.PI * 2)
  c.strokeStyle = 'rgba(255,255,255,.78)'
  c.lineWidth = 0.95
  c.stroke()

  // 中央柔嫩手绘粉猫爪肉垫（随 r 等比缩放）
  const padStroke = 'rgba(218,136,158,.72)'
  const padFill = '#F8BFD0'
  const pad = (px: number, py: number, rx: number, ry: number, rot = 0) => {
    c.save()
    c.translate(px, py)
    c.rotate(rot)
    c.beginPath()
    c.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2)
    c.fillStyle = padFill
    c.fill()
    c.strokeStyle = padStroke
    c.lineWidth = Math.max(0.55, r * 0.055)
    c.stroke()
    c.restore()
  }
  pad(0, r * 0.22, r * 0.34, r * 0.26, 0)
  pad(-r * 0.38, -r * 0.12, r * 0.13, r * 0.17, -0.34)
  pad(-r * 0.14, -r * 0.29, r * 0.13, r * 0.175, -0.1)
  pad(r * 0.14, -r * 0.29, r * 0.13, r * 0.175, 0.1)
  pad(r * 0.38, -r * 0.12, r * 0.13, r * 0.17, 0.34)
  oval(c, -r * 0.08, r * 0.16, r * 0.08, r * 0.05, 'rgba(255,255,255,.68)')
  c.restore()
}

// 持续随风往下飘落的水彩绿叶、樱花瓣与微闪星光（含速度分层、风摆与轻盈翻转）。
function drawAmbientDrift(c: Ctx, h: number, now: number, scrollY: number, overPhoto: boolean) {
  const spanY = Math.max(240, h - MAP_VIEW_TOP - MAP_NAV_H + 36)
  const t = now / 1000

  // 1) 轻盈微闪星光（单次 save/restore 批量切换透明度）
  const starCount = overPhoto ? 5 : 6
  c.save()
  for (let i = 0; i < starCount; i++) {
    const px = ((i * 101 + 24) % 348) + 20 + 2.2 * Math.sin(t * 0.9 + i)
    const py = MAP_VIEW_TOP + 18 + ((i * 89 + 38 + scrollY * 0.11) % Math.max(200, spanY - 40))
    c.globalAlpha = (overPhoto ? 0.54 : 0.66) + 0.34 * Math.sin(t * 2.1 + i * 1.9)
    oval(c, px, py, 2.0, 2.0, 'rgba(255,253,246,.52)')
    sparkle(c, px, py, 2.5 + (i % 3) * 0.75, i % 3 === 0 ? '#FDE79B' : 'rgba(255,255,255,.94)')
  }
  c.restore()

  // 2) 随风持续向下飘落的水彩嫩绿树叶（精简数量兼顾梦幻感与 60fps 滑屏流畅度）
  const leafCount = overPhoto ? 6 : 4
  for (let i = 0; i < leafCount; i++) {
    const speed = 26 + (i % 5) * 6.5 // 26..52 px/s 柔和自然下落
    const rawY = (t * speed + i * 87 + scrollY * 0.16) % spanY
    const prog = rawY / spanY
    const fade = prog < 0.09 ? prog / 0.09 : prog > 0.87 ? (1 - prog) / 0.13 : 1
    const baseX = ((i * 79 + 32) % 336) + 26
    const sway = Math.sin(t * (1.15 + (i % 4) * 0.22) + i * 1.7) * (14 + (i % 3) * 6)
    const px = baseX + sway
    const py = MAP_VIEW_TOP - 14 + rawY
    const angle = (i % 2 === 0 ? 0.4 : -0.4) + Math.sin(t * 1.65 + i * 2.1) * 0.62 + prog * (i % 2 === 0 ? 1.4 : -1.2)
    const flip = 0.56 + 0.44 * Math.abs(Math.cos(t * 1.45 + i * 1.5))
    const size = 5.4 + (i % 4) * 1.15
    c.save()
    c.globalAlpha = Math.max(0, Math.min(1, fade)) * (overPhoto ? 0.88 : 0.72)
    drawWatercolorLeaf(c, px, py, size, angle, flip, i)
    c.restore()
  }

  // 3) 随风持续向下飘落的淡粉樱花瓣
  const petalCount = overPhoto ? 5 : 4
  for (let i = 0; i < petalCount; i++) {
    const speed = 21 + (i % 4) * 5.5
    const rawY = (t * speed + i * 113 + 42 + scrollY * 0.14) % spanY
    const prog = rawY / spanY
    const fade = prog < 0.09 ? prog / 0.09 : prog > 0.87 ? (1 - prog) / 0.13 : 1
    const baseX = ((i * 93 + 22) % 344) + 22
    const sway = Math.sin(t * (1.0 + (i % 3) * 0.25) + i * 2.1) * (12 + (i % 3) * 5)
    const px = baseX + sway
    const py = MAP_VIEW_TOP - 10 + rawY
    const angle = 0.45 * i + Math.sin(t * 1.4 + i) * 0.55 + prog * 1.6
    const flip = 0.62 + 0.38 * Math.abs(Math.cos(t * 1.3 + i * 1.8))
    c.save()
    c.globalAlpha = Math.max(0, Math.min(1, fade)) * (overPhoto ? 0.82 : 0.78)
    drawPetal(c, px, py, 3.8 + (i % 3) * 0.65, angle, i % 2 === 0 ? '#FAD2E0' : '#FCE4ED', flip)
    c.restore()
  }
}

// 底部三按钮与猫掌图集（720×180，4×1 格：0=图鉴翻开画册、1=主页抱粉屋枕头小橘猫、2=猫屋睡猫粉顶小屋、3=软萌粉猫掌）
const BOTTOM_ICON_CELL = 180
const BOTTOM_ICON_BOUNDS: readonly [number, number, number, number][] = [
  [10, 46, 170, 133],
  [6, 11, 174, 168],
  [6, 22, 174, 158],
  [8, 6, 172, 174]
]

function drawBottomAtlasCell(
  c: Ctx,
  atlas: HTMLImageElement | undefined,
  cellIdx: 0 | 1 | 2 | 3,
  cx: number,
  cy: number,
  maxW: number,
  maxH: number,
  anchorBottom = false
): boolean {
  const sz = imageSize(atlas)
  if (!atlas || !sz || sz.w < BOTTOM_ICON_CELL * 4 || sz.h < BOTTOM_ICON_CELL) return false
  const [l, t, r, b] = BOTTOM_ICON_BOUNDS[cellIdx]
  const sw = r - l, sh = b - t
  const scale = Math.min(maxW / sw, maxH / sh)
  const dw = sw * scale, dh = sh * scale
  enableCrispSampling(c)
  const drawY = anchorBottom ? cy - dh : cy - dh / 2
  c.drawImage(atlas, cellIdx * BOTTOM_ICON_CELL + l, t, sw, sh, cx - dw / 2, drawY, dw, dh)
  return true
}

// 首页底栏圆润枕形按钮（中间「主页」专用：选中暖奶油鹅黄，未选中温润奶白，1:1 还原示例图饱满双层描边）
function drawPillowNavButton(c: Ctx, r: Rect, active: boolean) {
  const radius = Math.min(30, r.h / 2)
  // 1) 底部柔和实体影 + 立体厚边
  box(c, r.x - 1, r.y + (active ? 4.4 : 3.2), r.w + 2, r.h + 1, radius + 1, active ? 'rgba(176,108,92,.22)' : 'rgba(176,122,114,.16)')
  box(c, r.x, r.y + (active ? 3.2 : 1.8), r.w, r.h, radius, active ? '#B57062' : '#CFA094')
  // 2) 外层暖奶白包边 + 暖可可棕手绘描边
  box(c, r.x, r.y, r.w, r.h, radius, active ? '#FFF8DB' : '#FFFDFB', active ? '#9D5E51' : '#A46D61', active ? 2.25 : 2.0)
  // 3) 内层鼓鼓渐变枕面（先实色铺底再叠渐变，严格兼容 Helium）
  const pad = 3.0
  const ix = r.x + pad, iy = r.y + pad, iw = r.w - pad * 2, ih = r.h - pad * 2
  const grad = c.createLinearGradient(0, iy, 0, iy + ih)
  if (active) {
    grad.addColorStop(0, '#FFFDF0')
    grad.addColorStop(0.45, '#FFEA9F')
    grad.addColorStop(1, '#FFD371')
  } else {
    grad.addColorStop(0, '#FFFFFF')
    grad.addColorStop(0.65, '#FFFBF6')
    grad.addColorStop(1, '#F8ECE3')
  }
  box(c, ix, iy, iw, ih, Math.max(8, radius - pad), '')
  fillGradient(c, active ? '#FFEFA9' : '#FFFBF6', grad)
  // 顶部柔光奶油高光丝边
  box(c, ix + 1.4, iy + 1.2, iw - 2.8, ih - 2.8, Math.max(7, radius - pad - 1), '', active ? 'rgba(255,255,255,.76)' : 'rgba(255,255,255,.88)', 1.25)
}

// 左右猫头轮廓路径（1:1 还原示例图「图鉴」「猫屋」圆润猫脸 + 顶耳造型）
function catHeadNavPath(c: Ctx, cx: number, bottomY: number, halfW: number, bodyH: number, earH: number, dy = 0) {
  const by = bottomY + dy
  const topY = by - bodyH
  const earTipY = topY - earH
  c.beginPath()
  // 从两耳之间额头正中微凹处起笔，顺时针闭合
  c.moveTo(cx, topY + 2)
  // 右耳内侧斜升 -> 圆润右耳尖 -> 右耳外侧顺滑连入右脸颊
  c.quadraticCurveTo(cx + halfW * 0.28, topY + 1, cx + halfW * 0.44, earTipY + 4)
  c.quadraticCurveTo(cx + halfW * 0.68, earTipY - 4, cx + halfW * 0.80, earTipY + 11)
  c.bezierCurveTo(cx + halfW * 0.90, topY + 8, cx + halfW * 1.03, topY + bodyH * 0.42, cx + halfW, by - bodyH * 0.34)
  // 右下圆润脸颊 -> 饱满微平下巴 -> 左下脸颊
  c.bezierCurveTo(cx + halfW * 0.97, by - 4, cx + halfW * 0.56, by + 1, cx, by + 1)
  c.bezierCurveTo(cx - halfW * 0.56, by + 1, cx - halfW * 0.97, by - 4, cx - halfW, by - bodyH * 0.34)
  // 左耳外侧 -> 圆润左耳尖 -> 回到额头正中
  c.bezierCurveTo(cx - halfW * 1.03, topY + bodyH * 0.42, cx - halfW * 0.90, topY + 8, cx - halfW * 0.80, earTipY + 11)
  c.quadraticCurveTo(cx - halfW * 0.68, earTipY - 4, cx - halfW * 0.44, earTipY + 4)
  c.quadraticCurveTo(cx - halfW * 0.28, topY + 1, cx, topY + 2)
  c.closePath()
}

// 左右猫头形底部按钮（左侧「图鉴」配奶油橘猫额头色块，右侧「猫屋」纯白猫头 + 右上淡紫 Zz，均配 4 根可可胡须）
function drawCatHeadNavButton(
  c: Ctx,
  cx: number,
  bottomY: number,
  kind: 'album' | 'home',
  active: boolean
) {
  const halfW = active ? 42 : 41
  const bodyH = active ? 49 : 47
  const earH = 14
  const topY = bottomY - bodyH
  const earTipY = topY - earH
  const strokeCol = active ? '#9D5E51' : '#A56F63'

  c.save()
  c.lineJoin = 'round'
  c.lineCap = 'round'

  // 1) 柔和底影与实体厚边
  catHeadNavPath(c, cx, bottomY, halfW + 0.5, bodyH, earH, 3.6)
  c.fillStyle = active ? 'rgba(176,108,92,.22)' : 'rgba(176,122,114,.16)'
  c.fill()

  catHeadNavPath(c, cx, bottomY, halfW, bodyH, earH, active ? 2.4 : 1.6)
  c.fillStyle = active ? '#B57062' : '#CFA094'
  c.fill()

  // 2) 主猫头底色（先实色铺底再叠渐变，严格兼容 Helium）
  catHeadNavPath(c, cx, bottomY, halfW, bodyH, earH, 0)
  const bodyGrad = c.createLinearGradient(0, earTipY, 0, bottomY)
  if (active) {
    bodyGrad.addColorStop(0, '#FFFDF0')
    bodyGrad.addColorStop(0.48, '#FFEA9F')
    bodyGrad.addColorStop(1, '#FFD371')
  } else {
    bodyGrad.addColorStop(0, '#FFFFFF')
    bodyGrad.addColorStop(0.68, '#FFFDF9')
    bodyGrad.addColorStop(1, '#F9ECE4')
  }
  fillGradient(c, active ? '#FFEFA9' : '#FFFDF9', bodyGrad)

  // 3) 左侧「图鉴」专属奶油蜜桃橘额头猫斑（与示例图 1:1 一致，限制在猫头轮廓内）
  if (kind === 'album') {
    c.save()
    catHeadNavPath(c, cx, bottomY, halfW - 1.5, bodyH - 1, earH - 1, 0)
    c.clip()
    c.beginPath()
    c.moveTo(cx - halfW - 4, earTipY - 4)
    c.lineTo(cx + halfW + 4, earTipY - 4)
    c.lineTo(cx + halfW + 4, topY + 21)
    c.quadraticCurveTo(cx + halfW * 0.45, topY + 14, cx, topY + 17)
    c.quadraticCurveTo(cx - halfW * 0.45, topY + 14, cx - halfW - 4, topY + 21)
    c.closePath()
    const hoodGrad = c.createLinearGradient(0, earTipY, 0, topY + 21)
    if (active) {
      hoodGrad.addColorStop(0, '#FFE0A4')
      hoodGrad.addColorStop(1, '#FFD18A')
    } else {
      hoodGrad.addColorStop(0, '#FFE8C4')
      hoodGrad.addColorStop(1, '#FCDCB0')
    }
    fillGradient(c, active ? '#FFD894' : '#FDE2BA', hoodGrad)
    c.restore()
  }

  // 4) 粉嫩软萌内耳小三角
  for (const side of [-1, 1]) {
    c.beginPath()
    c.moveTo(cx + side * (halfW * 0.43), topY - 1.5)
    c.quadraticCurveTo(cx + side * (halfW * 0.61), earTipY + 3.5, cx + side * (halfW * 0.69), earTipY + 10)
    c.quadraticCurveTo(cx + side * (halfW * 0.72), topY + 3, cx + side * (halfW * 0.62), topY + 5.5)
    c.quadraticCurveTo(cx + side * (halfW * 0.50), topY + 3, cx + side * (halfW * 0.43), topY - 1.5)
    c.closePath()
    c.fillStyle = '#FBC3CA'
    c.fill()
  }

  // 5) 内层暖白高光描边 + 外层暖可可棕主轮廓描边
  catHeadNavPath(c, cx, bottomY - 1.3, halfW - 2.2, bodyH - 2.8, earH - 2.2, 0)
  c.strokeStyle = active ? 'rgba(255,255,255,.74)' : 'rgba(255,255,255,.88)'
  c.lineWidth = 1.4
  c.stroke()

  catHeadNavPath(c, cx, bottomY, halfW, bodyH, earH, 0)
  c.strokeStyle = strokeCol
  c.lineWidth = active ? 2.1 : 1.9
  c.stroke()

  // 6) 两侧各两根俏皮可可棕小胡须（1:1 还原示例图脸颊胡须）
  c.strokeStyle = strokeCol
  c.lineWidth = 1.7
  const wy = bottomY - 21
  for (const side of [-1, 1]) {
    const wx = cx + side * (halfW - 2.5)
    c.beginPath()
    c.moveTo(wx, wy - 2.5)
    c.quadraticCurveTo(wx + side * 5, wy - 3.8, wx + side * 10, wy - 3.2)
    c.moveTo(wx, wy + 2.8)
    c.quadraticCurveTo(wx + side * 5, wy + 4.2, wx + side * 9.5, wy + 4.8)
    c.stroke()
  }

  // 7) 右侧「猫屋」右上漂浮淡紫 Zz 睡眠小字（1:1 呼应睡猫小屋）
  if (kind === 'home') {
    const drawZ = (zx: number, zy: number, sz: number, col: string, lw: number) => {
      c.beginPath()
      c.moveTo(zx - sz * 0.5, zy - sz * 0.55)
      c.lineTo(zx + sz * 0.5, zy - sz * 0.55)
      c.lineTo(zx - sz * 0.5, zy + sz * 0.55)
      c.lineTo(zx + sz * 0.5, zy + sz * 0.55)
      c.strokeStyle = col
      c.lineWidth = lw
      c.stroke()
    }
    drawZ(cx + 9, earTipY - 1.5, 6.2, 'rgba(167,138,176,.85)', 1.7)
    drawZ(cx + 3.5, earTipY - 10, 8.6, 'rgba(186,160,194,.62)', 1.9)
  }

  c.restore()
}

// 矢量兜底猫掌（仅在贴图尚未加载或单测无图环境使用）
function drawFallbackCutePaw(c: Ctx, r: Rect) {
  const cx = r.x + r.w / 2
  const cy = r.y + r.h / 2
  c.save()
  // 顶部四枚圆润肉垫趾瓣
  const toes: readonly [number, number, number, number, number][] = [
    [cx - 23, cy - 8, 9.5, 13, -0.28],
    [cx - 9, cy - 20, 10, 14, -0.10],
    [cx + 9, cy - 20, 10, 14, 0.10],
    [cx + 23, cy - 8, 9.5, 13, 0.28]
  ]
  // 外圈奶白粉晕掌轮廓
  oval(c, cx, cy + 8, 30, 24, '#FFF2EE')
  c.beginPath(); c.ellipse(cx, cy + 8, 30, 24, 0, 0, Math.PI * 2)
  c.strokeStyle = '#B86E77'; c.lineWidth = 1.9; c.stroke()
  for (const [tx, ty, rx, ry, rot] of toes) {
    c.save(); c.translate(tx, ty); c.rotate(rot)
    c.beginPath(); c.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2)
    c.fillStyle = '#FFF2EE'; c.fill()
    c.strokeStyle = '#B86E77'; c.lineWidth = 1.8; c.stroke()
    c.beginPath(); c.ellipse(0, 0.5, rx * 0.62, ry * 0.64, 0, 0, Math.PI * 2)
    c.fillStyle = '#F7AAB9'; c.fill()
    c.strokeStyle = '#C97A88'; c.lineWidth = 1.1; c.stroke()
    c.restore()
  }
  // 饱满粉红心形主肉垫
  c.beginPath()
  c.ellipse(cx, cy + 12, 20.5, 15.5, 0, 0, Math.PI * 2)
  const pg = c.createLinearGradient(0, cy - 4, 0, cy + 28)
  pg.addColorStop(0, '#FCC1CE')
  pg.addColorStop(1, '#F393A7')
  c.fillStyle = pg
  c.fill()
  c.strokeStyle = '#C47382'
  c.lineWidth = 1.4
  c.stroke()
  c.restore()
}

// 底部导航简洁治愈图标（仅在萌猫插画图集尚未解码时兜底显示）。
function drawNavCatIcon(c: Ctx, kind: 'album' | 'map' | 'home', cx: number, cy: number, active: boolean) {
  const stroke = active ? '#8E4855' : '#73535D'
  c.save()
  c.translate(cx, cy)
  c.lineJoin = 'round'
  c.lineCap = 'round'

  if (kind === 'album') {
    box(c, -10.5, -8, 21, 16, 3.8, active ? '#FFF1EC' : '#FFFDFB', stroke, 1.6)
    c.beginPath()
    c.moveTo(-7.6, 5.0)
    c.lineTo(-2.4, -0.5)
    c.lineTo(1.7, 3.5)
    c.lineTo(4.9, 0.7)
    c.lineTo(8.0, 5.0)
    c.strokeStyle = stroke
    c.lineWidth = 1.5
    c.stroke()
    oval(c, 4.7, -3.7, 1.8, 1.8, active ? '#E87E8B' : '#E997A2')
  } else if (kind === 'map') {
    // 呼应参考图中央按钮的圆润珊瑚粉画册/书签图标
    const frameCol = active ? '#DF6F75' : '#C97B80'
    box(c, -9.2, -9.2, 18.4, 18.4, 4.2, active ? '#FFE8E4' : '#FFF7F4', frameCol, 1.75)
    c.beginPath()
    c.moveTo(-2.0, -9.2)
    c.lineTo(-2.0, 9.2)
    c.strokeStyle = frameCol
    c.lineWidth = 1.55
    c.stroke()
    c.beginPath()
    c.moveTo(1.8, -3.5)
    c.lineTo(5.8, -3.5)
    c.moveTo(1.8, 0.8)
    c.lineTo(5.8, 0.8)
    c.strokeStyle = frameCol
    c.lineWidth = 1.35
    c.stroke()
  } else {
    // 呼应参考图右侧按钮的饱满软萌粉嫩猫爪
    const padFill = active ? '#F5A1AF' : '#F8B9C4'
    const padStroke = active ? '#CE7182' : '#DF92A0'
    const pad = (px: number, py: number, rx: number, ry: number, rot = 0) => {
      c.save()
      c.translate(px, py)
      c.rotate(rot)
      c.beginPath()
      c.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2)
      c.fillStyle = padFill
      c.fill()
      c.strokeStyle = padStroke
      c.lineWidth = 1.15
      c.stroke()
      c.restore()
    }
    pad(0, 3.6, 6.4, 4.9, 0)
    pad(-7.1, -2.5, 2.35, 3.05, -0.35)
    pad(-2.5, -5.8, 2.35, 3.15, -0.1)
    pad(2.5, -5.8, 2.35, 3.15, 0.1)
    pad(7.1, -2.5, 2.35, 3.05, 0.35)
  }
  c.restore()
}

// 底部波浪托盘上的镂空淡桃小猫爪印与暖奶毛线球点缀（呼应参考图底栏背景装饰）。
function drawSoftDockPaw(c: Ctx, x: number, y: number, scale = 1, rot = 0) {
  c.save()
  c.translate(x, y); c.rotate(rot); c.scale(scale, scale)
  const fill = 'rgba(247,209,200,.42)', stroke = 'rgba(218,166,156,.58)'
  const dot = (px: number, py: number, rx: number, ry: number, a = 0) => {
    c.save(); c.translate(px, py); c.rotate(a)
    c.beginPath(); c.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2)
    c.fillStyle = fill; c.fill()
    c.strokeStyle = stroke; c.lineWidth = 1; c.stroke()
    c.restore()
  }
  dot(0, 2.6, 4.8, 3.7, 0)
  dot(-5.4, -2.0, 1.8, 2.3, -0.35)
  dot(-1.9, -4.4, 1.8, 2.4, -0.1)
  dot(1.9, -4.4, 1.8, 2.4, 0.1)
  dot(5.4, -2.0, 1.8, 2.3, 0.35)
  c.restore()
}

function drawMiniPaw(c: Ctx, x: number, y: number, rx = 9, ry = 6.5) {
  c.save(); c.translate(x, y)
  c.beginPath(); c.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2)
  c.fillStyle = '#FFF9F2'; c.fill()
  c.strokeStyle = '#8A6A72'; c.lineWidth = 1.4; c.stroke()
  oval(c, 0, 1.1, rx * 0.34, ry * 0.36, macaron.coralSoft)
  oval(c, -rx * 0.36, -ry * 0.22, 1.8, 1.5, macaron.coralSoft)
  oval(c, 0, -ry * 0.38, 1.8, 1.5, macaron.coralSoft)
  oval(c, rx * 0.36, -ry * 0.22, 1.8, 1.5, macaron.coralSoft)
  c.restore()
}

function drawPawSwitch(c: Ctx, r: Rect, on: boolean) {
  const trackGrad = enamel(c, r.y + 3, r.h - 6, on ? macaron.mint : '#E2D7E6', on ? '#89C98E' : '#CFC2D8')
  box(c, r.x, r.y + 3, r.w, r.h - 6, 17, trackGrad, on ? '#6EAE77' : '#B5A6BF', 1.6)
  box(c, r.x + 2, r.y + 4.5, r.w - 4, r.h - 9, 15, '', 'rgba(255,255,255,.45)', 1)
  if (on) sparkle(c, r.x + 19, r.y + r.h / 2, 4.5, 'rgba(255,255,255,.88)')
  else oval(c, r.x + r.w - 19, r.y + r.h / 2, 3.5, 3.5, 'rgba(255,255,255,.48)')
  const kx = on ? r.x + r.w - 20 : r.x + 20, cy = r.y + r.h / 2
  oval(c, kx, cy + 1.8, 16.5, 16.5, on ? 'rgba(89,145,98,.36)' : 'rgba(128,110,138,.26)')
  oval(c, kx, cy, 16, 16, macaron.white)
  box(c, kx - 14.5, cy - 14.5, 29, 29, 14.5, '', on ? '#98D49E' : '#CFC2D8', 1.2)
  icon(c, 'paw', kx, cy + 0.5, 15, on ? '#6EAE77' : '#B2A3BC')
}

function thumbnail(c: Ctx, img: HTMLImageElement | undefined, r: Rect, radius = 9) {
  c.save()
  box(c, r.x, r.y, r.w, r.h, radius, '#F3E7EE')
  c.clip()
  const size = imageSize(img)
  if (!img || !size) {
    icon(c, 'paw', r.x + r.w / 2, r.y + r.h / 2, 24, '#CDB8C6')
    c.restore()
    return
  }
  const scale = Math.max(r.w / size.w, r.h / size.h)
  const sw = r.w / scale
  const sh = r.h / scale
  enableCrispSampling(c)
  c.drawImage(img, (size.w - sw) / 2, (size.h - sh) / 2, sw, sh, r.x, r.y, r.w, r.h)
  c.restore()
}

export type OffscreenFactory = (width: number, height: number) => OffscreenCanvasLike | undefined

const CACHE_DPR = 3
// 首页无缝水彩树底图原生分辨率为 780×1144（390×572 的 2×），树干卷轴烘焙维持 2× 省显存，卡片/顶栏/底栏 3× 超清烘焙彻底消除 3x 屏偏软。
const TREE_CACHE_DPR = 2
const CARD_PAD = 5
const CARD_CACHE_W = CARD_W + CARD_PAD * 2
const CARD_CACHE_H = CARD_H + CARD_PAD * 2 + 4
const MAX_CARD_CACHE = 12
const HUD_CACHE_TOP = -8
const HUD_CACHE_H = 186
const NAV_CACHE_H = 134
const BAKED_PAW_RADII = [13.8, 11.4, 15.0, 12.2] as const

// 预收集每幅 390×572 卷轴上需要做呼吸微闪的精选灯泡坐标（约 12 颗，轻量叠加在烘焙卷轴之上）。
const TWINKLE_BULB_ANCHORS: readonly { x: number; y: number; phase: number }[] = (() => {
  const list: { x: number; y: number; phase: number }[] = []
  TRUNK_HELIX_CACHE.forEach((seg, si) => {
    const mid = seg.bulbs[1]
    if (mid) list.push({ x: mid.x, y: mid.y + 1.05, phase: si * 1.45 + 2.05 })
  })
  BRANCH_COIL_CACHE.forEach((bc, si) => {
    const mx = (bc.ax + bc.bx) / 2
    const my = Math.max(bc.ay, bc.by) + 8.2
    const u = 0.5
    const qx = 0.25 * bc.ax + 0.5 * mx + 0.25 * bc.bx
    const qy = 0.25 * bc.ay + 0.5 * my + 0.25 * bc.by + 1.4
    list.push({ x: qx, y: qy, phase: si * 1.9 + u })
  })
  return list
})()

// 绘制标准圆润五角星（纯矢量绘制，跨平台零字体差异）。
function drawFivePointStar(c: Ctx, cx: number, cy: number, outerR: number, innerR: number, fill: string, stroke = '', lineWidth = 0.6) {
  c.beginPath()
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outerR : innerR
    const a = -Math.PI / 2 + (i * Math.PI) / 5
    const px = cx + Math.cos(a) * r
    const py = cy + Math.sin(a) * r
    if (i === 0) c.moveTo(px, py)
    else c.lineTo(px, py)
  }
  c.closePath()
  c.fillStyle = fill
  c.fill()
  if (stroke) {
    c.strokeStyle = stroke
    c.lineWidth = lineWidth
    c.stroke()
  }
}

// 首页每张关卡卡左上角的五星难度条（纯图形无文字，直接烘焙入离屏卡片缓存，滑屏零开销）。
function drawDifficultyStars(c: Ctx, x: number, y: number, stars: LevelStars) {
  const w = 62
  const h = 16
  const cy = y + h / 2
  const pillFill = stars === 5
    ? 'rgba(102,44,136,.74)'
    : stars === 4
      ? 'rgba(148,66,54,.66)'
      : 'rgba(82,58,72,.50)'
  const pillRim = stars === 5
    ? '#FCD87A'
    : stars === 4
      ? 'rgba(255,222,182,.90)'
      : 'rgba(255,248,242,.78)'

  c.save()
  box(c, x, y + 1, w, h, 8, 'rgba(64,38,54,.20)')
  box(c, x, y, w, h, 8, pillFill, pillRim, stars === 5 ? 1.15 : 0.9)

  const startX = x + 9
  const stepX = 11
  for (let i = 0; i < 5; i++) {
    const sx = startX + i * stepX
    const filled = i < stars
    if (filled) {
      drawFivePointStar(
        c,
        sx,
        cy,
        4.6,
        2.15,
        stars === 5 ? '#FFE270' : '#FFD65A',
        stars === 5 ? '#D48A1E' : '#C98224',
        0.55
      )
    } else {
      drawFivePointStar(c, sx, cy, 4.1, 1.9, 'rgba(255,245,238,.24)', 'rgba(255,240,232,.42)', 0.5)
    }
  }
  c.restore()
}

export class HomeMapScene {
  section: 'map' | 'album' = 'map'
  albumPage = 1
  cats = false
  albumOnlyCollected = false
  artwork?: Level
  artworkFailed = false
  panel?: Panel
  message = ''
  pendingLevel?: number

  // 树枝猫爬架连续竖向滚动状态（scrollY = 0 对应第 1 关在最底部，增大 scrollY 向上攀升至最后一关）。
  scrollY = 0
  viewportH = 844
  private velocity = 0
  private lastStepAt = 0
  private smoothTarget?: { from: number; to: number; start: number; duration: number }
  private userScrolled = false

  // 四层离屏位图缓存：整幅树干+枝桠+螺旋灯带卷轴、关卡卡 LRU、顶栏 HUD+快捷入口、底部导航栏。
  private treeTileCache?: { key: string; canvas: OffscreenCanvasLike }
  private cardCache = new Map<number, { key: string; canvas: OffscreenCanvasLike }>()
  private cardCacheDpr = CACHE_DPR
  private flight?: RewardFlight
  private topHudCache?: { key: string; canvas: OffscreenCanvasLike }
  private bottomNavCache?: { key: string; canvas: OffscreenCanvasLike }

  // 每次进入首页随机生成的树干小猫错落排布表（单次会话内滑动稳定不跳动；热更扩关时可平滑延展）。
  private treeCatPlan: readonly (TreeCatPlacement | null)[]
  // 记录被玩家轻点抚摸的小猫触发时间，播放 760ms 开心蹦跳冒爱心动效。
  private readonly pettedCats = new Map<number, number>()

  constructor(readonly save: Save, private readonly createCanvas?: OffscreenFactory) {
    this.treeCatPlan = buildRandomTreeCatPlan(levels.length, Math.floor(Math.random() * 0x7fffffff))
    this.locate(save.unlockedLevel, this.viewportH)
  }

  // 首页可能已经缓存首帧的系统字和矢量图标，只重绘受弹窗资源影响的两层。
  refreshPopupAssets() {
    this.topHudCache = undefined
    this.bottomNavCache = undefined
  }

  // 远端热更关卡合入后平滑扩展树干小猫排布与滚动范围，不打断当前浏览位置。
  refreshLevels() {
    if (levels.length > this.treeCatPlan.length) {
      const next = buildRandomTreeCatPlan(levels.length, Math.floor(Math.random() * 0x7fffffff))
      this.treeCatPlan = [...this.treeCatPlan, ...next.slice(this.treeCatPlan.length)]
    }
    this.clampScroll(this.viewportH)
    this.bottomNavCache = undefined
  }

  petTreeCat(levelIndex: number, now = Date.now()) {
    if (levelIndex < 0 || levelIndex >= this.treeCatPlan.length || !this.treeCatPlan[levelIndex]) return
    this.pettedCats.set(levelIndex, now)
  }

  private viewBottom(h: number) {
    return h - MAP_NAV_H
  }

  get albumItems(): Level[] {
    if (!this.albumOnlyCollected) return levels
    return levels.filter(l => this.save.completedLevels.includes(l.id))
  }

  get albumTotalPages(): number {
    return Math.max(1, Math.ceil(this.albumItems.length / 6))
  }

  setAlbumTab(cats: boolean) {
    this.cats = cats
  }

  setAlbumFilter(onlyCollected: boolean) {
    if (this.albumOnlyCollected === onlyCollected) return
    this.albumOnlyCollected = onlyCollected
    this.albumPage = 1
  }

  /** 按屏幕真实像素缩放比（dpr * scale）自适应调整卡片离屏烘焙倍率，消除非 390px 宽真机的二次缩放发虚。 */
  setRenderDpr(effectiveDpr: number) {
    if (!Number.isFinite(effectiveDpr) || effectiveDpr <= 0) return
    const next = Math.max(2, Math.min(4, Math.round(effectiveDpr * 4) / 4))
    if (next === this.cardCacheDpr) return
    this.cardCacheDpr = next
    this.cardCache.clear()
  }

  private tile0BottomBase(h: number): number {
    return this.viewBottom(h) - BOTTOM_PAD + (1 - BRANCH_SLOTS[0].shelfRatio) * TREE_TILE_H
  }

  private levelCardBaseY(index: number, h: number): number {
    const tileIdx = Math.floor(index / 4)
    const slot = index % 4
    const tileTop = this.tile0BottomBase(h) - (tileIdx + 1) * TREE_TILE_H
    return tileTop + BRANCH_SLOTS[slot].shelfRatio * TREE_TILE_H - CARD_H
  }

  maxScroll(h = this.viewportH): number {
    return Math.max(0, MAP_VIEW_TOP + TOP_PAD - this.levelCardBaseY(levels.length - 1, h))
  }

  private clampScroll(value: number, h = this.viewportH): number {
    return Math.max(0, Math.min(this.maxScroll(h), value))
  }

  levelCardY(index: number, h = this.viewportH): number {
    return this.levelCardBaseY(index, h) + this.scrollY
  }

  levelCardRect(index: number, h = this.viewportH): Rect {
    return { x: BRANCH_SLOTS[index % 4].x, y: this.levelCardY(index, h), w: CARD_W, h: CARD_H }
  }

  targetScrollFor(levelId: number, h = this.viewportH): number {
    const i = Math.max(0, Math.min(levels.length - 1, levelId - 1))
    const viewH = Math.max(120, this.viewBottom(h) - MAP_VIEW_TOP)
    const desiredY = MAP_VIEW_TOP + (viewH - CARD_H) * 0.54
    return this.clampScroll(desiredY - this.levelCardBaseY(i, h), h)
  }

  setViewport(h: number) {
    if (h === this.viewportH) return
    this.viewportH = h
    if (!this.userScrolled) {
      this.locate(this.save.unlockedLevel, h)
    } else {
      this.scrollY = this.clampScroll(this.scrollY, h)
    }
  }

  locate(id: number, h = this.viewportH) {
    this.viewportH = h
    this.velocity = 0
    this.lastStepAt = 0
    this.smoothTarget = undefined
    this.userScrolled = false
    this.scrollY = this.targetScrollFor(id, h)
  }

  stopScroll() {
    this.velocity = 0
    this.lastStepAt = 0
    this.smoothTarget = undefined
  }

  scrollBy(dy: number, h = this.viewportH) {
    this.viewportH = h
    this.userScrolled = true
    this.velocity = 0
    this.lastStepAt = 0
    this.smoothTarget = undefined
    this.scrollY = this.clampScroll(this.scrollY + dy, h)
  }

  fling(velocity: number, now = Date.now()) {
    if (Math.abs(velocity) < 48) {
      this.velocity = 0
      return
    }
    this.userScrolled = true
    this.smoothTarget = undefined
    this.velocity = Math.max(-2600, Math.min(2600, velocity))
    // 直接记录抬手时间戳，首帧惯性立即接管滑动，消除松手后 1 帧卡顿。
    this.lastStepAt = now
  }

  scrollToLevel(id: number, h = this.viewportH, now = Date.now()) {
    this.viewportH = h
    this.velocity = 0
    this.lastStepAt = 0
    const to = this.targetScrollFor(id, h)
    if (Math.abs(to - this.scrollY) < 1) {
      this.scrollY = to
      this.smoothTarget = undefined
      return
    }
    this.smoothTarget = { from: this.scrollY, to, start: now, duration: 380 }
  }

  get scrollVelocity(): number {
    return this.velocity
  }

  get isScrolling(): boolean {
    return Math.abs(this.velocity) >= 8 || this.smoothTarget !== undefined
  }

  stepScroll(now: number, h = this.viewportH): boolean {
    this.viewportH = h
    const prev = this.scrollY
    if (this.smoothTarget) {
      const t = Math.max(0, Math.min(1, (now - this.smoothTarget.start) / this.smoothTarget.duration))
      const easeOut = 1 - (1 - t) ** 3
      this.scrollY = this.clampScroll(
        this.smoothTarget.from + (this.smoothTarget.to - this.smoothTarget.from) * easeOut,
        h
      )
      if (t >= 1) this.smoothTarget = undefined
      return Math.abs(this.scrollY - prev) > 0.05 || this.smoothTarget !== undefined
    }
    if (Math.abs(this.velocity) >= 8) {
      if (!this.lastStepAt) {
        this.lastStepAt = now
        return true
      }
      const dt = Math.min(0.05, Math.max(0, (now - this.lastStepAt) / 1000))
      this.lastStepAt = now
      const next = this.scrollY + this.velocity * dt
      const clamped = this.clampScroll(next, h)
      this.scrollY = clamped
      if (clamped !== next) {
        this.velocity = 0
      } else {
        this.velocity *= Math.exp(-dt * 4.4)
        if (Math.abs(this.velocity) < 8) this.velocity = 0
      }
      return Math.abs(this.scrollY - prev) > 0.05 || Math.abs(this.velocity) >= 8
    }
    return false
  }

  get mapPage(): number {
    const h = this.viewportH
    const midY = (MAP_VIEW_TOP + this.viewBottom(h)) / 2
    let bestIdx = 0
    let bestDist = Infinity
    for (let i = 0; i < levels.length; i++) {
      const dist = Math.abs(this.levelCardY(i, h) + CARD_H / 2 - midY)
      if (dist < bestDist) {
        bestDist = dist
        bestIdx = i
      }
    }
    return Math.max(1, Math.min(pages(4), Math.ceil((bestIdx + 1) / 4)))
  }

  get visibleLevels(): Level[] {
    if (this.section === 'album') {
      if (this.cats) return []
      const items = this.albumItems
      const total = this.albumTotalPages
      const page = Math.max(1, Math.min(total, this.albumPage))
      const start = (page - 1) * 6
      return items.slice(start, start + 6)
    }
    const h = this.viewportH
    const topY = MAP_VIEW_TOP - 80
    const botY = this.viewBottom(h) + 130
    // O(1) 定位可视卷轴窗口，避免每帧线性扫描全部关卡。
    const tile0BottomY = this.tile0BottomBase(h) + this.scrollY
    const minTile = Math.max(0, Math.floor((tile0BottomY - botY - CARD_H) / TREE_TILE_H) - 1)
    const maxTile = Math.min(Math.ceil(levels.length / 4) - 1, Math.ceil((tile0BottomY - topY + CARD_H) / TREE_TILE_H))
    const startIdx = minTile * 4
    const endIdx = Math.min(levels.length - 1, (maxTile + 1) * 4 - 1)
    const list: Level[] = []
    for (let i = startIdx; i <= endIdx; i++) {
      const y = this.levelCardY(i, h)
      if (y + CARD_H >= topY && y <= botY) list.push(levels[i])
    }
    return list
  }

  /** 按当前滚动方向返回视口前方 1–2 屏的待预热关卡（由近及远排序，排除已在 visibleLevels 内的关卡）。 */
  lookaheadLevels(screensAhead = 2, dir: -1 | 0 | 1 = 1): Level[] {
    if (this.section === 'album') {
      if (this.cats) return []
      const items = this.albumItems
      const total = this.albumTotalPages
      const page = Math.max(1, Math.min(total, this.albumPage))
      const nextPages = dir < 0 ? [page - 1, page + 1] : [page + 1, page - 1]
      const out: Level[] = []
      for (const p of nextPages) {
        if (p < 1 || p > total) continue
        const start = (p - 1) * 6
        out.push(...items.slice(start, start + 6))
      }
      return out
    }
    const h = this.viewportH
    const viewH = Math.max(400, this.viewBottom(h) - MAP_VIEW_TOP)
    const aheadPx = Math.max(1, screensAhead) * viewH
    const trailPx = 0.45 * viewH
    const visTop = MAP_VIEW_TOP - 80
    const visBot = this.viewBottom(h) + 130
    // 向上攀爬（dir >= 0，高关在上方 y 更小）优先预热上方 2 屏；向下回看（dir < 0）优先预热下方 2 屏。
    const topY = visTop - (dir >= 0 ? aheadPx : trailPx)
    const botY = visBot + (dir < 0 ? aheadPx : trailPx)
    const tile0BottomY = this.tile0BottomBase(h) + this.scrollY
    const minTile = Math.max(0, Math.floor((tile0BottomY - botY - CARD_H) / TREE_TILE_H) - 1)
    const maxTile = Math.min(Math.ceil(levels.length / 4) - 1, Math.ceil((tile0BottomY - topY + CARD_H) / TREE_TILE_H))
    const startIdx = minTile * 4
    const endIdx = Math.min(levels.length - 1, (maxTile + 1) * 4 - 1)
    const midY = (MAP_VIEW_TOP + this.viewBottom(h)) / 2
    const list: Array<{ lv: Level; dist: number }> = []
    for (let i = startIdx; i <= endIdx; i++) {
      const y = this.levelCardY(i, h)
      if (y + CARD_H >= visTop && y <= visBot) continue
      if (y + CARD_H >= topY && y <= botY) {
        const dist = Math.abs(y + CARD_H / 2 - midY)
        list.push({ lv: levels[i], dist })
      }
    }
    list.sort((a, b) => a.dist - b.dist)
    return list.map(entry => entry.lv)
  }

  turn(delta: number) {
    if (this.section === 'album') {
      this.albumPage = Math.max(1, Math.min(this.albumTotalPages, this.albumPage + delta))
    }
  }

  open(panel: Panel, message = '') {
    this.panel = panel
    this.message = message
  }

  close() {
    this.panel = undefined
    this.pendingLevel = undefined
    this.message = ''
  }

  private showLocatePill(h: number) {
    return this.section === 'map' && Math.abs(this.scrollY - this.targetScrollFor(this.save.unlockedLevel, h)) > 220
  }

  private shortcuts() {
    return [
      { action: 'checkIn', title: '七日签到', x: 10, y: 56 },
      { action: 'welfare', title: '福利礼包', x: 322, y: 56 },
      { action: 'unlockAll', title: '解锁全部', x: 322, y: 118 }
    ] as const
  }

  private panelButtons(h: number, now: number, panel = this.panel) {
    const buttons: { action: string; title: string; r: Rect; enabled: boolean }[] = []
    const add = (action: string, title: string, y: number, enabled = true) =>
      buttons.push({ action, title, r: { x: 52, y: h / 2 + y, w: 286, h: 40 }, enabled })
    const room = this.save.stamina.hearts < MAX_HEARTS
    const quota = this.save.daily.shopAdCount < 3
    if (panel === 'settings') {
      add('panel-close', '完成设置', 86, true)
      return buttons
    }
    if (panel === 'unlockAll') {
      const unlocked = isAllLevelsUnlocked(this.save, now)
      const lit = effectiveUnlockAllAds(this.save, now)
      // 只有最后一次观看可立即解锁，到期后恢复第一只的提示。
      const title = unlocked ? '去畅玩全部关卡'
        : lit + 1 >= UNLOCK_ALL_REQUIRED_ADS ? '看广告立即解锁' : `看广告点亮第 ${lit + 1} 只`
      buttons.push({ action: unlocked ? 'panel-close' : 'unlock-all-ad', title,
        r: { x: 48, y: h / 2 + 104, w: 294, h: 50 }, enabled: true })
      return buttons
    }
    if (panel === 'checkIn') {
      const ready = canCheckIn(this.save, todayKey(now))
      buttons.push({
        action: 'claim-checkIn',
        title: ready ? '领取今日奖励' : this.save.checkIn.claimedDays === 7 ? '七日奖励已领完' : '今日已领取',
        r: { x: 83, y: h / 2 + 193, w: 224, h: 51 },
        enabled: ready
      })
    } else if (panel === 'welfare') {
      buttons.push({ action: 'shop-ad', title: '看广告领 +30 鱼干', r: welfareRow('fish', h), enabled: quota })
      buttons.push({ action: 'heart-ad', title: '看广告恢复 +1 爱心', r: welfareRow('heart', h), enabled: quota && room })
    } else if (panel === 'stamina') {
      // 救急恢复后直接进关；普通入口受小店的每日额度限制。
      const enter = !!this.pendingLevel && this.save.stamina.hearts > 0
      const action = enter ? 'pending-start' : this.pendingLevel ? 'entry-heart-ad' : 'heart-ad'
      const title = enter ? '进入关卡' : !room ? '爱心已满' : '看广告免费 +1 爱心'
      buttons.push({ action, title, r: { x: 63, y: h / 2 + 126, w: 264, h: 51 },
        enabled: enter || (room && (!!this.pendingLevel || quota)) })
    } else {
      add('panel-close', '知道啦', 68, true)
    }
    return buttons
  }

  actionAt(p: Point, h: number, now: number): string | undefined {
    this.viewportH = h
    if (this.panel) {
      if (inside(p, panelClose(this.panel, h))) return 'panel-close'
      if (this.panel === 'settings') {
        if (inside(p, hitBox(homeMusicSwitch(h)))) return 'toggle-music'
        if (inside(p, hitBox(homeSfxSwitch(h)))) return 'toggle-sfx'
      }
      return this.panelButtons(h, now).find(b => b.enabled && inside(p, hitBox(b.r)))?.action
    }
    if (this.artwork) {
      if (this.artworkFailed && inside(p, { x: 65, y: h / 2 - 42, w: 260, h: 84 })) return 'art-retry'
      return 'art-close'
    }
    if (p.y >= h - MAP_NAV_H && p.y <= h && p.x >= 0 && p.x < 390) return navigation[Math.floor(p.x / 130)]

    const album = this.section === 'album'
    if (album) {
      // 图鉴页面顶部不显示也不响应设置、精力、金币；翻页栏上提至底栏上方 >= 22px 处，彻底避免误触底栏。
      if (inside(p, tab(false))) return 'art-tab'
      if (inside(p, tab(true))) return 'cat-tab'
      if (this.cats) {
        const i = breeds.findIndex((_, idx) => inside(p, albumCatRowRectAt(idx, h)))
        return i < 0 ? undefined : 'breed-home-' + breeds[i].id
      }
      if (inside(p, albumFilterRect(false))) return 'album-filter-all'
      if (inside(p, albumFilterRect(true))) return 'album-filter-collected'
      const total = this.albumTotalPages
      const page = Math.max(1, Math.min(total, this.albumPage))
      if (inside(p, albumFastPagerRect(false, h)) && page > 1) return 'page-prev-5'
      if (inside(p, albumPagerRect(false, h)) && page > 1) return 'page-prev'
      if (inside(p, albumPagerRect(true, h)) && page < total) return 'page-next'
      if (inside(p, albumFastPagerRect(true, h)) && page < total) return 'page-next-5'
      const level = this.visibleLevels.find((_, i) => inside(p, albumCardRectAt(i, h)))
      if (level) return 'art-' + level.id
      return
    }

    // 首页地图顶部栏：左设置齿轮按钮 + 精力胶囊。
    if (inside(p, hitBox(settingsBtn))) return 'home-settings'
    if (inside(p, hitBox(stamina))) return 'stamina'

    // 地图模式：先检查悬浮快捷入口与定位胶囊，再在裁剪可视区内命中树枝关卡卡。
    const quick = this.shortcuts().find(q => inside(p, { x: q.x, y: q.y, w: 58, h: 52 }))
    if (quick) return quick.action
    if (this.showLocatePill(h) && inside(p, locatePillRect(h))) return 'locate-current'
    if (p.y < MAP_VIEW_TOP || p.y > this.viewBottom(h)) return
    for (const level of this.visibleLevels) {
      if (inside(p, this.levelCardRect(level.id - 1, h))) return 'level-' + level.id
    }
    // 未点中关卡卡时，检查是否轻点到了树干/卡顶上的可爱小猫（抚摸蹦跳 + 冒爱心 + 呼噜声）
    for (const level of this.visibleLevels) {
      const idx = level.id - 1
      const spot = this.treeCatPlan[idx]
      if (!spot) continue
      const cardY = this.levelCardY(idx, h)
      const catRect: Rect = { x: spot.x, y: cardY + spot.offsetY, w: spot.w, h: spot.h }
      if (inside(p, catRect)) return 'pet-cat-' + idx
    }
  }

  private drawTopHud(c: Ctx, now: number) {
    // 顶部猫爪主题装饰边框（x=6..256 <= 258，y=4..48 <= MAP_VIEW_TOP，严格避让抖音右上角胶囊）
    const frame: Rect = { x: 6, y: 4, w: 250, h: 44 }

    // 边框顶角两枚微圆小猫耳装饰（柔和探出约 3px，稳居安全区内）
    for (const [ex, dir] of [[frame.x + 22, -1], [frame.x + frame.w - 22, 1]] as const) {
      c.save()
      c.beginPath()
      c.moveTo(ex - 9, frame.y + 3)
      c.quadraticCurveTo(ex + dir * 2, frame.y - 9, ex + 9, frame.y + 3)
      c.closePath()
      c.fillStyle = '#FFF7FA'
      c.fill()
      c.strokeStyle = '#EBA8B8'
      c.lineWidth = 1.4
      c.stroke()
      c.beginPath()
      c.moveTo(ex - 4.8, frame.y + 3.2)
      c.quadraticCurveTo(ex + dir * 1.2, frame.y - 4.8, ex + 4.8, frame.y + 3.2)
      c.closePath()
      c.fillStyle = '#FAD0DF'
      c.fill()
      c.restore()
    }

    // 外框先铺奶白底，避免投影的透明度串入渐变。
    box(c, frame.x - 1, frame.y + 2.2, frame.w + 2, frame.h + 1, 22, 'rgba(222,150,174,.18)')
    gradientBox(c, frame, 22, '#FFFDFF', '#FDECF3', '#EBA8B8', 1.6)
    innerHighlight(c, frame, 22, 2.2)

    // 边框内隐约小猫爪装饰底纹
    icon(c, 'paw', frame.x + 169, frame.y + 10, 8.5, 'rgba(235,168,184,.28)')
    icon(c, 'paw', frame.x + 51, frame.y + 41, 8.5, 'rgba(235,168,184,.26)')

    // 外观仍在 50px 顶栏内，向上下留白扩展点击高度。
    raised(c, settingsBtn, 18, '#F6EAFD', '#DFC4EC', '#B692CC', 2)
    innerHighlight(c, settingsBtn, 18, 2.2)
    icon(c, 'gear', settingsBtn.x + 18, settingsBtn.y + 18, 18.5, macaron.white)
    oval(c, settingsBtn.x + 18, settingsBtn.y + 18, 2.6, 2.6, '#B895CF')
    currencyPill(c, stamina, 'heart', this.save.stamina.hearts, formatHeartCountdown(this.save.stamina, now))
    currencyPill(c, coinsPill, 'fish', this.save.coins)

    // 边框左下与右上精致迷你猫爪徽章点缀（右端严格 <= 258）
    const cornerPaws: readonly [number, number, number][] = [
      [frame.x + 4, frame.y + frame.h - 4, 5.6],
      [frame.x + frame.w - 5, frame.y + 5, 6.0]
    ]
    for (const [px, py, pr] of cornerPaws) {
      oval(c, px, py, pr, pr, '#FFFDFB')
      c.beginPath()
      c.arc(px, py, pr, 0, Math.PI * 2)
      c.strokeStyle = '#EBA8B8'
      c.lineWidth = 1.15
      c.stroke()
      icon(c, 'paw', px, py + 0.3, pr * 1.35, '#E995AC')
    }
  }

  private drawShortcuts(c: Ctx, now: number) {
    const unlockAllActive = isAllLevelsUnlocked(this.save, now)
    const unlockAllLit = effectiveUnlockAllAds(this.save, now)
    this.shortcuts().forEach(q => {
      const cx = q.x + 29
      const cy = q.y + 18
      const isCheckIn = q.action === 'checkIn'
      const isUnlockAll = q.action === 'unlockAll'
      oval(c, cx, cy + 2.2, 19.5, 19.5, 'rgba(182,126,154,.18)')
      oval(c, cx, cy, 18.5, 18.5, macaron.white)
      c.beginPath()
      c.arc(cx, cy, 16.5, 0, Math.PI * 2)
      const gradTop = isCheckIn ? '#F3E8FB' : isUnlockAll ? (unlockAllActive ? '#EBF9EF' : '#FFF4FB') : macaron.lemonLight
      const gradBot = isCheckIn ? '#FCDDE8' : isUnlockAll ? (unlockAllActive ? '#FFEFA8' : '#FBD6EC') : macaron.peachLight
      const rim = isCheckIn ? '#C89ED4' : isUnlockAll ? (unlockAllActive ? '#7DB88B' : '#DF8EB8') : '#E6A0B0'
      fillGradient(c, gradTop, enamel(c, cy - 16.5, 33, gradTop, gradBot))
      c.strokeStyle = rim
      c.lineWidth = 1.4
      c.stroke()
      popupIcon(c, isCheckIn ? 'calendar' : isUnlockAll ? 'lock' : 'gift', cx, cy, 23,
        unlockAllActive && isUnlockAll ? '#5A9B6D' : undefined)
      const pillBorder = isCheckIn ? '#D4B0DB' : isUnlockAll ? (unlockAllActive ? '#7DB88B' : '#DF95B8') : '#EBA8B8'
      const pillTitle = isUnlockAll && unlockAllActive ? '全关畅玩' : q.title
      box(c, q.x, q.y + 31, 58, 18.5, 9.2, 'rgba(255,252,254,.96)', pillBorder, 1.2)
      popupText(c, pillTitle, cx, q.y + 40.5, 11.5, isUnlockAll && unlockAllActive ? '#3D7850' : cocoa.title, true, 54)
      if (isCheckIn && canCheckIn(this.save, todayKey(now))) {
        oval(c, cx + 13, cy - 12, 4.8, 4.8, macaron.white)
        oval(c, cx + 13, cy - 12, 3.4, 3.4, macaron.coral)
      }
      if (isUnlockAll && !unlockAllActive && unlockAllLit > 0) {
        box(c, cx + 4, cy - 19, 22, 13, 6.5, '#EE7D9A', macaron.white, 1.1)
        popupText(c, `${unlockAllLit}/3`, cx + 15, cy - 12.2, 10, '#FFFFFF', true, 20)
      }
    })
  }

  private drawTopHudCached(c: Ctx, now: number) {
    if (!this.createCanvas) {
      this.drawTopHud(c, now)
      this.drawShortcuts(c, now)
      return
    }
    const countdown = formatHeartCountdown(this.save.stamina, now)
    const checkInReady = canCheckIn(this.save, todayKey(now)) ? 1 : 0
    const unlockAllKey = `${isAllLevelsUnlocked(this.save, now) ? 1 : 0}:${effectiveUnlockAllAds(this.save, now)}`
    const key = `${this.save.stamina.hearts}:${countdown}:${this.save.coins}:${checkInReady}:${unlockAllKey}`
    if (!this.topHudCache || this.topHudCache.key !== key) {
      const off = this.topHudCache?.canvas ?? this.createCanvas(390 * CACHE_DPR, HUD_CACHE_H * CACHE_DPR)
      const oc = off?.getContext('2d')
      if (off && oc) {
        oc.setTransform(1, 0, 0, 1, 0, 0)
        oc.clearRect(0, 0, off.width, off.height)
        oc.setTransform(CACHE_DPR, 0, 0, CACHE_DPR, 0, -HUD_CACHE_TOP * CACHE_DPR)
        this.drawTopHud(oc, now)
        this.drawShortcuts(oc, now)
        this.topHudCache = { key, canvas: off }
      } else {
        this.drawTopHud(c, now)
        this.drawShortcuts(c, now)
        return
      }
    }
    c.drawImage(this.topHudCache.canvas as unknown as CanvasImageSource, 0, HUD_CACHE_TOP, 390, HUD_CACHE_H)
  }

  private getBakedTreeTile(homeBg: HTMLImageElement | undefined, hasHomeBg: boolean): OffscreenCanvasLike | undefined {
    if (!this.createCanvas) return undefined
    const key = hasHomeBg ? 'bg' : 'fallback'
    if (this.treeTileCache && this.treeTileCache.key === key) return this.treeTileCache.canvas
    const off = this.treeTileCache?.canvas ?? this.createCanvas(390 * TREE_CACHE_DPR, TREE_TILE_H * TREE_CACHE_DPR)
    const oc = off?.getContext('2d')
    if (!off || !oc) return undefined

    oc.setTransform(1, 0, 0, 1, 0, 0)
    oc.clearRect(0, 0, off.width, off.height)
    oc.setTransform(TREE_CACHE_DPR, 0, 0, TREE_CACHE_DPR, 0, 0)

    const tileRect: Rect = { x: 0, y: 0, w: 390, h: TREE_TILE_H }
    const bgSize = hasHomeBg ? imageSize(homeBg) : undefined
    if (hasHomeBg && homeBg && bgSize) {
      try {
        oc.drawImage(homeBg, 0, 0, bgSize.w, bgSize.h, 0, 0, 390, TREE_TILE_H)
      } catch {
        this.treeTileCache = undefined
        return undefined
      }
    } else {
      drawFallbackSky(oc, tileRect, TREE_TILE_H, false)
      drawFallbackTreeScroll(oc, tileRect, TREE_TILE_H)
    }

    // 1) 压花猫爪与桃心（一次性烘焙入树干卷轴）
    for (let b = 0; b < TRUNK_ORNAMENT_CACHE.length; b++) {
      const item = TRUNK_ORNAMENT_CACHE[b]
      const seed = b * 3 + 5
      const jitterX = ((seed % 3) - 1) * 1.0
      if (item.kind === 'paw') {
        drawTrunkEmbossedPaw(oc, item.cx + jitterX, item.localY, 0.82 + (b % 3) * 0.08, (b % 2 === 0 ? -1 : 1) * 0.08)
      } else {
        drawTrunkEmbossedHeart(oc, item.cx + jitterX, item.localY, 0.88 + (b % 2) * 0.1, (b % 2 === 0 ? 1 : -1) * 0.09, b % 2 === 0)
      }
    }

    // 2) 树干螺旋缠绕灯带与暖金灯泡（一次性烘焙）
    drawTrunkHelixLights(oc, 0, 0, 0, TREE_TILE_H, 0)

    // 3) 四根枝桠贴木盘绕灯带与分叉口猫耳徽章（一次性烘焙）
    for (let si = 0; si < BRANCH_SLOTS.length; si++) {
      const slot = BRANCH_SLOTS[si]
      drawBranchWrappedLights(oc, si, 0, 0, si)
      const right = si % 2 === 1
      drawJunctionPawMedallion(oc, slot.jx, slot.jyRatio * TREE_TILE_H, BAKED_PAW_RADII[si], right ? 0.08 : -0.08)
    }

    this.treeTileCache = { key, canvas: off }
    return off
  }

  private drawCardBody(
    c: Ctx,
    l: Level,
    r: Rect,
    img: HTMLImageElement | undefined,
    done: boolean,
    current: boolean,
    locked: boolean
  ) {
    if (!current) {
      box(c, r.x - 1.5, r.y + 3.5, r.w + 3, r.h + 1.5, 15, 'rgba(156,112,120,.10)')
      box(c, r.x, r.y + 2.2, r.w, r.h + 0.8, 14, 'rgba(156,112,120,.14)')
    }

    const stars = levelStars(l)
    const isBoss = stars === 5
    const topCol = current ? '#FFF9FB' : done ? '#FFFDFE' : isBoss ? '#FBF5FF' : '#FCF9FE'
    const botCol = current ? '#FDE4EE' : done ? '#FCEFF4' : isBoss ? '#F4E6FA' : '#F4EEF8'
    const rimCol = current ? '#E28BA6' : isBoss ? '#C68BD6' : done ? '#DEB3C2' : '#D2C2DC'
    raised(c, r, 14, topCol, botCol, rimCol, 2.4)
    innerHighlight(c, r, 14, 2.2)

    const photo: Rect = { x: r.x + 6, y: r.y + 6, w: r.w - 12, h: r.h - 33 }
    thumbnail(c, img, photo, 9)
    if (locked) {
      box(c, photo.x, photo.y, photo.w, photo.h, 9, 'rgba(248,244,253,.48)')
    }

    // 纯图形五星难度角标（固定左上角，零文字，与右上角当前/已通/锁标完全错开）
    drawDifficultyStars(c, r.x + 8, r.y + 8, stars)

    // 底部标签：关卡N 胶囊 + 关名
    const base = r.y + r.h - 14
    const pillCol = current ? '#EC7B97' : done ? '#72B585' : isBoss ? '#9D62C2' : '#A996B8'
    box(c, r.x + 6, base - 9, 50, 18, 9, pillCol)
    label(c, '关卡' + l.id, r.x + 31, base + 0.5, 11, macaron.white, true, 'center', 44)
    label(c, l.name, r.x + r.w - 7, base + 0.5, 12.5, locked ? '#8B7D96' : macaron.ink, true, 'right', r.w - 66)

    // 状态徽标：已通关薄荷绿对勾 / 当前关粉桃「当前」胶囊 / 未解锁精致小锁（固定右上角避让左上星级）
    if (done) {
      oval(c, r.x + r.w - 14, r.y + 14, 12, 12, macaron.white)
      oval(c, r.x + r.w - 14, r.y + 14, 10, 10, '#72B582')
      icon(c, 'check', r.x + r.w - 14, r.y + 14, 14, macaron.white)
    } else if (current) {
      const tagX = r.x + r.w - 46
      box(c, tagX, r.y + 8, 38, 17, 8.5, '#EC7B97', macaron.white, 1.2)
      label(c, '当前', tagX + 19, r.y + 16.5, 10.5, macaron.white, true, 'center')
    } else if (locked) {
      oval(c, r.x + r.w - 16, r.y + 16, 11.5, 11.5, 'rgba(255,252,255,.94)')
      icon(c, 'lock', r.x + r.w - 16, r.y + 16, 15, '#9B87A8')
    }
  }

  private getBakedCard(
    l: Level,
    img: HTMLImageElement | undefined,
    done: boolean,
    current: boolean,
    locked: boolean
  ): OffscreenCanvasLike | undefined {
    if (!this.createCanvas) return undefined
    const size = imageSize(img)
    const validImg = size ? img : undefined
    const dpr = this.cardCacheDpr
    const key = `${done ? 1 : 0}:${current ? 1 : 0}:${locked ? 1 : 0}:${dpr}:${size ? `${size.w}x${size.h}` : '0'}`
    const existing = this.cardCache.get(l.id)
    if (existing && existing.key === key) {
      // LRU 保鲜：移到 Map 尾部
      this.cardCache.delete(l.id)
      this.cardCache.set(l.id, existing)
      return existing.canvas
    }
    const targetW = Math.round(CARD_CACHE_W * dpr)
    const targetH = Math.round(CARD_CACHE_H * dpr)
    let off = existing?.canvas && existing.canvas.width === targetW && existing.canvas.height === targetH ? existing.canvas : undefined
    if (!off) {
      if (this.cardCache.size >= MAX_CARD_CACHE) {
        const oldestKey = this.cardCache.keys().next().value
        if (oldestKey !== undefined) {
          const recycled = this.cardCache.get(oldestKey)?.canvas
          if (recycled && recycled.width === targetW && recycled.height === targetH) off = recycled
          this.cardCache.delete(oldestKey)
        }
      }
      off ??= this.createCanvas(targetW, targetH)
    }
    const oc = off?.getContext('2d')
    if (!off || !oc) return undefined

    try {
      oc.setTransform(1, 0, 0, 1, 0, 0)
      oc.clearRect(0, 0, off.width, off.height)
      oc.setTransform(dpr, 0, 0, dpr, 0, 0)
      enableCrispSampling(oc)
      this.drawCardBody(oc, l, { x: CARD_PAD, y: CARD_PAD, w: CARD_W, h: CARD_H }, validImg, done, current, locked)
      this.cardCache.set(l.id, { key, canvas: off })
      return off
    } catch {
      // 部分小游戏真机离屏画布绘制远程图失败时，自动放弃脏缓存并回退主画布直绘。
      this.cardCache.delete(l.id)
      return undefined
    }
  }

  private drawTreeMap(c: Ctx, h: number, now: number, images: ReadonlyMap<string, HTMLImageElement>, bakedTree: boolean) {
    const viewBottom = this.viewBottom(h)
    const viewH = viewBottom - MAP_VIEW_TOP

    // 严格裁剪在顶栏与底栏之间，滚动卡片与小猫绝不遮挡顶栏 HUD 和底部导航栏。
    c.save()
    c.beginPath()
    c.rect(0, MAP_VIEW_TOP, 390, viewH)
    c.clip()

    const tile0BottomY = this.tile0BottomBase(h) + this.scrollY
    const minTile = Math.floor((tile0BottomY - viewBottom) / TREE_TILE_H) - 1
    const maxTile = Math.ceil((tile0BottomY - MAP_VIEW_TOP) / TREE_TILE_H)

    if (bakedTree) {
      // 树干/枝桠/灯带/猫爪已烘焙进卷轴缓存，每帧仅叠加极轻量呼吸微闪光点（~12 个圆）
      const t = now / 1000
      for (let k = minTile; k <= maxTile; k++) {
        const tileTop = tile0BottomY - (k + 1) * TREE_TILE_H
        if (tileTop + TREE_TILE_H < MAP_VIEW_TOP - 20 || tileTop > viewBottom + 20) continue
        for (let a = 0; a < TWINKLE_BULB_ANCHORS.length; a++) {
          const b = TWINKLE_BULB_ANCHORS[a]
          const by = tileTop + b.y
          if (by < MAP_VIEW_TOP - 12 || by > viewBottom + 12) continue
          const pulse = 0.5 + 0.5 * Math.sin(t * 2.4 + b.phase + k * 1.7)
          if (pulse < 0.25) continue
          c.beginPath()
          c.arc(b.x, by, 5.2 + pulse * 3.0, 0, Math.PI * 2)
          c.fillStyle = `rgba(255,244,186,${(0.24 * pulse).toFixed(2)})`
          c.fill()
        }
      }
    } else {
      // 无离屏画布环境（如单测）：走直接绘制路径
      for (let k = minTile; k <= maxTile; k++) {
        const tileTop = tile0BottomY - (k + 1) * TREE_TILE_H
        if (tileTop + TREE_TILE_H < MAP_VIEW_TOP - 30 || tileTop > viewBottom + 30) continue

        for (let b = 0; b < TRUNK_ORNAMENT_CACHE.length; b++) {
          const item = TRUNK_ORNAMENT_CACHE[b]
          const oy = tileTop + item.localY
          if (oy < MAP_VIEW_TOP - 24 || oy > viewBottom + 24) continue
          const seed = Math.abs(k * 7 + b * 3 + 5)
          const jitterX = ((seed % 3) - 1) * 1.1
          if (item.kind === 'paw') {
            const pawScale = 0.74 + ((seed * 13) % 9) * 0.044
            const pawTilt = (((seed * 17) % 9) - 4) * 0.048
            drawTrunkEmbossedPaw(c, item.cx + jitterX, oy, pawScale, pawTilt)
          } else {
            const heartScale = 0.80 + ((seed * 11) % 8) * 0.042
            const heartTilt = (((seed * 23) % 7) - 3) * 0.05
            drawTrunkEmbossedHeart(c, item.cx + jitterX, oy, heartScale, heartTilt, seed % 2 === 0)
          }
        }

        drawTrunkHelixLights(c, tileTop, k, MAP_VIEW_TOP, viewBottom, now)
      }
    }

    // 关卡卡片与 8 只手绘软萌小猫精灵（卡片优先命中离屏 LRU 缓存，每张卡仅 1 次 drawImage）
    const catSprites = HOME_CAT_IMAGES.map(src => images.get(src))

    for (const l of this.visibleLevels) {
      const i = l.id - 1
      const r = this.levelCardRect(i, h)
      if (r.y + r.h < MAP_VIEW_TOP - 90 || r.y > viewBottom + 130) continue

      const right = i % 2 === 1

      if (!bakedTree) {
        const tileIdx = Math.floor(i / 4)
        const slotIdx = i % 4
        const slot = BRANCH_SLOTS[slotIdx]
        const tileTop = tile0BottomY - (tileIdx + 1) * TREE_TILE_H
        drawBranchWrappedLights(c, slotIdx, tileTop, now, i)
        const pawRadius = JUNCTION_PAW_RADII[(i * 3 + Math.floor(i / 4)) % JUNCTION_PAW_RADII.length]
        const pawTilt = (right ? 0.08 : -0.08) + (((i * 19 + 5) % 7) - 3) * 0.025
        drawJunctionPawMedallion(c, slot.jx, tileTop + slot.jyRatio * TREE_TILE_H, pawRadius, pawTilt)
      }

      const done = this.save.completedLevels.includes(l.id)
      const current = !done && l.id === this.save.unlockedLevel
      const locked = !isLevelAccessible(this.save, l.id, now)

      // 卡片底部轻柔贴枝阴影与当前关呼吸粉晕
      oval(c, r.x + r.w / 2, r.y + r.h + 1.5, r.w * 0.42, 4.2, 'rgba(154,104,98,.16)')
      if (current) {
        const pulse = 0.5 + 0.5 * Math.sin(now / 440)
        const pad = 4.5 + pulse * 2.5
        box(c, r.x - pad, r.y - pad, r.w + pad * 2, r.h + pad * 2, 18, `rgba(242,152,184,${(0.18 + pulse * 0.10).toFixed(3)})`)
        box(c, r.x - 2.5, r.y - 2.5, r.w + 5, r.h + 5, 16, 'rgba(252,202,220,.56)')
      }

      const img = images.get(l.image) ?? images.get(levelCardImage(l))
      const bakedCard = this.getBakedCard(l, img, done, current, locked)
      if (bakedCard) {
        try {
          c.drawImage(bakedCard as unknown as CanvasImageSource, r.x - CARD_PAD, r.y - CARD_PAD, CARD_CACHE_W, CARD_CACHE_H)
        } catch {
          this.cardCache.delete(l.id)
          this.drawCardBody(c, l, r, img, done, current, locked)
        }
      } else {
        this.drawCardBody(c, l, r, img, done, current, locked)
      }

      // 随机错落排布的 8 只动态小猫精灵（专属性格 60fps 动效 + 轻点撸猫开心蹦跳，滑屏稳定不跳动）
      const spot = this.treeCatPlan[i]
      if (spot) {
        const petAt = this.pettedCats.get(i)
        if (petAt !== undefined && now - petAt > 780) this.pettedCats.delete(i)
        drawAnimatedTreeCat(
          c,
          catSprites[spot.spriteIndex],
          spot.spriteIndex,
          spot.x,
          r.y + spot.offsetY,
          spot.w,
          spot.h,
          spot.flipX,
          now,
          spot.phase,
          petAt
        )
      }
    }

    c.restore()

    // 6) 滑离当前最高解锁关时显示软萌粉嫩猫掌「当前」悬浮定位钮（高悬于右下角猫屋按钮上方，零重叠）
    if (this.showLocatePill(h)) {
      const base = locatePillRect(h)
      const bob = Math.sin(now / 520) * 1.8
      const r: Rect = { x: base.x, y: base.y + bob, w: base.w, h: base.h }
      const target = this.targetScrollFor(this.save.unlockedLevel, h)
      const arrow = target > this.scrollY ? '↑' : '↓'
      const cx = r.x + r.w / 2
      const cy = r.y + r.h / 2

      // 柔和悬浮投影
      oval(c, cx, base.y + base.h - 2, r.w * 0.36, 4.8, 'rgba(168,104,116,.18)')

      const bottomIcons = images.get(HOME_BOTTOM_ICONS_IMAGE)
      if (!drawBottomAtlasCell(c, bottomIcons, 3, cx, cy, r.w, r.h)) {
        drawFallbackCutePaw(c, r)
      }

      // 饱满粉红主肉垫中央清晰绘制动态方向箭头 + 「当前」两行文案
      const padCy = r.y + r.h * 0.65
      label(c, arrow, cx, padCy - 7.5, 13.5, '#6B343B', true, 'center', 34)
      label(c, '当前', cx, padCy + 7.5, 13.5, '#6B343B', true, 'center', 40)
    }
  }

  private drawAlbumPagerBtn(c: Ctx, r: Rect, title: string, enabled: boolean) {
    if (enabled) {
      box(c, r.x + 1, r.y + 2.5, r.w - 2, r.h, 15, 'rgba(170,114,132,.14)')
      raised(c, r, 15, '#FFFDFB', '#FDE2EC', '#E298AF', 1.9)
      innerHighlight(c, r, 15, 2.0)
      label(c, title, r.x + r.w / 2, r.y + r.h / 2 + 0.5, 13.5, '#6F3E4B', true, 'center', r.w - 8)
    } else {
      raised(c, r, 15, '#FAF3F6', '#F1E6EB', '#DBC8D1', 1.6)
      label(c, title, r.x + r.w / 2, r.y + r.h / 2 + 0.5, 13.5, '#B7A2AE', true, 'center', r.w - 8)
    }
  }

  private drawAlbum(c: Ctx, h: number, now: number, images: ReadonlyMap<string, HTMLImageElement>) {
    // 1) 顶部香槟奶油双层猫耳分段标签槽（与首页底栏猫头按钮完全同系）
    const tray: Rect = { x: 22, y: 19, w: 346, h: 40 }
    raised(c, tray, 20, '#FFF9FB', '#F9E6ED', '#DEB1C0', 2.0)
    innerHighlight(c, tray, 20, 2.2)

    // 趴在顶栏右上沿探头的软萌奶油小猫（位于 y=1..20，零遮挡任何按钮与文字）
    drawAlbumPeekingKitten(c, 342, tray.y + 1, now, 0.78)

    const tabs: readonly { isCat: boolean; title: string; rect: Rect; active: boolean }[] = [
      { isCat: false, title: '画作图鉴', rect: tab(false), active: !this.cats },
      { isCat: true, title: '猫咪图鉴', rect: tab(true), active: this.cats }
    ]
    for (const item of tabs) {
      const r = item.rect
      if (item.active) {
        // 选中标签顶部一对圆润小猫耳
        for (const [ex, dir] of [[r.x + 24, -1], [r.x + r.w - 24, 1]] as const) {
          c.save()
          c.beginPath()
          c.moveTo(ex - 8, r.y + 3)
          c.quadraticCurveTo(ex + dir * 2, r.y - 8, ex + 8, r.y + 3)
          c.closePath()
          c.fillStyle = '#FFFDFB'
          c.fill()
          c.strokeStyle = '#E292AA'
          c.lineWidth = 1.4
          c.stroke()
          c.beginPath()
          c.moveTo(ex - 4.2, r.y + 3.2)
          c.quadraticCurveTo(ex + dir * 1, r.y - 4.2, ex + 4.2, r.y + 3.2)
          c.closePath()
          c.fillStyle = '#FAC8D8'
          c.fill()
          c.restore()
        }
        raised(c, r, 17, '#FFFDFB', '#FDE2EC', '#E292AA', 2.0)
        innerHighlight(c, r, 17, 2.0)
      }
      const cx = r.x + r.w / 2
      const cy = r.y + r.h / 2
      if (item.isCat) icon(c, 'paw', cx - 42, cy, 13, item.active ? '#E87A98' : '#C39CAB')
      else heart(c, cx - 42, cy + 0.5, 6.2, item.active ? '#E87A98' : '#C39CAB')
      label(c, item.title, cx + 8, cy + 0.5, 15.5, item.active ? '#6E3E4B' : '#967887', true, 'center', 108)
    }

    // 2) 次级进度与筛选胶囊条（y=64..92）
    const collectedCount = this.save.completedLevels.length
    if (this.cats) {
      const bar: Rect = { x: 20, y: 64, w: 350, h: 28 }
      raised(c, bar, 14, '#FFFDFB', '#FCEEF3', '#DFB6C4', 1.8)
      icon(c, 'paw', bar.x + 18, bar.y + 14, 13, '#EC7B97')
      label(
        c,
        `已领养 ${this.save.cats.length} / ${breeds.length} 只猫咪 · 轻点查看或领养`,
        bar.x + 34,
        bar.y + 14.5,
        13,
        '#7A5563',
        true,
        'left',
        304
      )
      breeds.forEach((b, i) => {
        const r = albumCatRowRectAt(i, h)
        const cy = r.y + r.h / 2
        const cat = this.save.cats.find(item => item.breed === b.id)
        box(c, r.x + 1, r.y + 3, r.w - 2, r.h, 18, 'rgba(164,116,132,.11)')
        raised(c, r, 18, '#FFFDFB', cat ? '#EEF9F1' : '#FDF1F5', cat ? '#98C7A2' : '#E2B4C3', 2.2)
        innerHighlight(c, r, 18, 2.5)
        c.save()
        c.translate(r.x + r.w - 86, cy + 4)
        c.rotate(-0.18)
        icon(c, 'paw', 0, 0, 24, cat ? 'rgba(130,192,146,.14)' : 'rgba(232,164,184,.14)')
        c.restore()
        const faceR = Math.min(30, r.h * 0.36)
        oval(c, r.x + 45, cy, faceR + 2, faceR + 2, cat ? 'rgba(255,255,255,.92)' : 'rgba(255,250,252,.92)')
        oval(c, r.x + 45, cy, faceR, faceR, cat ? '#F3FBF5' : '#FFF4F7')
        catFace(c, b, r.x + 45, cy + 2, Math.min(0.37, r.h / 230), now)
        label(c, b.title, r.x + 88, cy - 11, 17, macaron.ink, true)
        label(c, cat ? cat.name + ' · 亲密 Lv.' + affectionProgress(cat.affection).level : '尚未领养 · 去猫屋遇见它', r.x + 88, cy + 12, 12.5, macaron.inkSoft, false, 'left', 162)
        const cta: Rect = { x: r.x + r.w - 92, y: cy - 16, w: 80, h: 32 }
        raised(c, cta, 16, '#FFFDFB', cat ? '#D8F2DF' : '#FDE0E9', cat ? '#7DB88B' : '#E397AE', 1.8)
        label(c, cat ? '去猫屋 ›' : '去领养 ›', cta.x + cta.w / 2, cy + 0.5, 13, cat ? '#3E7850' : '#B1546A', true, 'center', 72)
      })
      return
    }

    const prog: Rect = { x: 18, y: 64, w: 232, h: 28 }
    raised(c, prog, 14, '#FFFDFB', '#FCEEF3', '#DFB6C4', 1.8)
    const ratio = Math.max(0, Math.min(1, collectedCount / Math.max(1, levels.length)))
    if (ratio > 0) {
      const fillW = Math.max(20, (prog.w - 6) * ratio)
      const fg = c.createLinearGradient(prog.x + 3, prog.y, prog.x + 3 + fillW, prog.y)
      fg.addColorStop(0, 'rgba(255,214,228,.75)')
      fg.addColorStop(1, 'rgba(251,179,202,.65)')
      box(c, prog.x + 3, prog.y + 3, fillW, prog.h - 6, 11, fg)
    }
    icon(c, 'paw', prog.x + 17, prog.y + 14, 13, '#EC7B97')
    label(c, `已收藏 ${collectedCount} / ${levels.length}`, prog.x + 33, prog.y + 14.5, 13, '#6F4452', true, 'left', 132)
    label(c, '左右翻页', prog.x + prog.w - 10, prog.y + 14.5, 11, '#A47D8C', false, 'right', 64)

    const filterTray: Rect = { x: 256, y: 64, w: 118, h: 28 }
    raised(c, filterTray, 14, '#FFF9FB', '#F7E5EC', '#DFB6C4', 1.8)
    const allRect = albumFilterRect(false)
    const colRect = albumFilterRect(true)
    const activeRect = this.albumOnlyCollected ? colRect : allRect
    box(c, activeRect.x + 1, activeRect.y + 2, activeRect.w - 2, activeRect.h - 4, 12, '#F9C9D8', '#E28EA7', 1.3)
    label(c, '全部', allRect.x + allRect.w / 2, allRect.y + 14.5, 12, !this.albumOnlyCollected ? '#6B3B48' : '#9B7C8B', true, 'center', 48)
    label(c, '已收藏', colRect.x + colRect.w / 2, colRect.y + 14.5, 12, this.albumOnlyCollected ? '#6B3B48' : '#9B7C8B', true, 'center', 54)

    // 3) 3×2 绘本猫耳画作卡（底部止于翻页栏上方 10px，视觉清爽零拥挤）
    const list = this.visibleLevels
    if (!list.length) {
      const emptyCard: Rect = { x: 34, y: ALBUM_VIEW_TOP + 68, w: 322, h: 176 }
      raised(c, emptyCard, 22, '#FFFDFB', '#FCEEF4', '#E1B5C4', 2.2)
      innerHighlight(c, emptyCard, 22, 3)
      drawAlbumPeekingKitten(c, 195, emptyCard.y + 62, now, 1.05)
      label(c, '还没有已收藏的画作哦', 195, emptyCard.y + 98, 16.5, '#6F4452', true, 'center')
      label(c, '完成任意拼图关卡即可收入图鉴～', 195, emptyCard.y + 126, 13, '#987584', false, 'center')
    } else {
      list.forEach((l, i) => {
        const r = albumCardRectAt(i, h)
        const done = this.save.completedLevels.includes(l.id)
        const locked = !done

        box(c, r.x + 1, r.y + 3, r.w - 2, r.h, 15, 'rgba(156,112,126,.12)')
        if (done) {
          for (const [ex, dir] of [[r.x + 20, -1], [r.x + r.w - 20, 1]] as const) {
            c.save()
            c.beginPath()
            c.moveTo(ex - 7, r.y + 3)
            c.quadraticCurveTo(ex + dir * 2, r.y - 6.5, ex + 7, r.y + 3)
            c.closePath()
            c.fillStyle = '#FFF9FB'
            c.fill()
            c.strokeStyle = '#DFB0C0'
            c.lineWidth = 1.4
            c.stroke()
            c.beginPath()
            c.moveTo(ex - 3.6, r.y + 3.2)
            c.quadraticCurveTo(ex + dir * 1, r.y - 3.4, ex + 3.6, r.y + 3.2)
            c.closePath()
            c.fillStyle = '#FACBD9'
            c.fill()
            c.restore()
          }
        }
        raised(c, r, 14, '#FFFDFB', done ? '#FCEFF4' : '#F3EDF8', done ? '#DFB0C0' : '#D0C2DC', 2.2)
        innerHighlight(c, r, 14, 2.2)

        const photo: Rect = { x: r.x + 6, y: r.y + 6, w: r.w - 12, h: r.h - 35 }
        thumbnail(c, images.get(l.image) ?? images.get(levelCardImage(l)), photo, 9)
        if (locked) box(c, photo.x, photo.y, photo.w, photo.h, 9, 'rgba(248,243,253,.54)')

        if (done) {
          oval(c, r.x + r.w - 17, r.y + 17, 10.5, 10.5, 'rgba(255,250,252,.92)')
          heart(c, r.x + r.w - 17, r.y + 17.5, 6.0, '#EE7D9A')
        } else {
          oval(c, r.x + r.w - 17, r.y + 17, 10.5, 10.5, 'rgba(255,252,255,.90)')
          icon(c, 'lock', r.x + r.w - 17, r.y + 17, 14, '#9B87A8')
        }

        const base = r.y + r.h - 14.5
        box(c, r.x + 7, base - 9, 50, 18, 9, done ? '#72B585' : '#A996B8')
        label(c, '关卡' + l.id, r.x + 32, base + 0.5, 11, macaron.white, true, 'center', 46)
        label(c, l.name, r.x + r.w - 8, base + 0.5, 12.5, locked ? '#8A7B96' : macaron.ink, true, 'right', r.w - 68)
      })
    }

    // 4) 高安全距粉桃奶油翻页栏（y = h - 134 .. h - 100，距底栏顶沿与触区 >= 22px，彻底杜绝误触）
    const total = this.albumTotalPages
    const page = Math.max(1, Math.min(total, this.albumPage))
    const py = albumPagerY(h)
    this.drawAlbumPagerBtn(c, albumFastPagerRect(false, h), '«5', page > 1)
    this.drawAlbumPagerBtn(c, albumPagerRect(false, h), '上一页', page > 1)
    const badge: Rect = { x: 152, y: py, w: 86, h: ALBUM_PAGER_H }
    raised(c, badge, 15, '#FFFDFB', '#FCEEF4', '#DFB6C4', 1.8)
    label(c, page + ' / ' + total, 195, py + ALBUM_PAGER_H / 2 + 0.5, 14.5, '#6F4452', true, 'center', 78)
    this.drawAlbumPagerBtn(c, albumPagerRect(true, h), '下一页', page < total)
    this.drawAlbumPagerBtn(c, albumFastPagerRect(true, h), '5»', page < total)
  }

  private drawBottomNav(c: Ctx, h: number, bounds: Rect, images: ReadonlyMap<string, HTMLImageElement>) {
    const icons = images.get(HOME_BOTTOM_ICONS_IMAGE)
    const hasIcons = !!imageSize(icons)
    // 竖屏手机端通过离屏画布缓存整个底栏（3 个萌猫枕形钮 + 毛线球 + 猫爪 + 文本），每帧仅 1 次 drawImage！
    if (this.createCanvas && bounds.w <= 394) {
      const key = `${this.section}:${hasIcons ? 1 : 0}`
      if (!this.bottomNavCache || this.bottomNavCache.key !== key) {
        const off = this.bottomNavCache?.canvas ?? this.createCanvas(390 * CACHE_DPR, NAV_CACHE_H * CACHE_DPR)
        const oc = off?.getContext('2d')
        if (off && oc) {
          oc.setTransform(1, 0, 0, 1, 0, 0)
          oc.clearRect(0, 0, off.width, off.height)
          oc.setTransform(CACHE_DPR, 0, 0, CACHE_DPR, 0, 0)
          this.drawBottomNavDirect(oc, NAV_CACHE_H, { x: 0, y: 0, w: 390, h: NAV_CACHE_H }, icons)
          this.bottomNavCache = { key, canvas: off }
        }
      }
      if (this.bottomNavCache) {
        const bottomOverflow = bounds.y + bounds.h - h
        if (bottomOverflow > 0) {
          c.fillStyle = '#FDD9DF'
          c.fillRect(Math.min(0, bounds.x), h - 1, Math.max(390, bounds.w), bottomOverflow + 2)
        }
        c.drawImage(this.bottomNavCache.canvas as unknown as CanvasImageSource, 0, h - NAV_CACHE_H, 390, NAV_CACHE_H)
        return
      }
    }
    this.drawBottomNavDirect(c, h, bounds, icons)
  }

  private drawBottomNavDirect(c: Ctx, h: number, bounds: Rect, bottomIcons?: HTMLImageElement) {
    // 柔粉奶油波浪底托：整体紧凑低矮（顶沿 h - 44），为上方地图卡片留出更多视野空间
    const shelfY = h - 44
    const leftX = Math.min(0, bounds.x)
    const rightX = Math.max(390, bounds.x + bounds.w)

    c.save()
    c.beginPath()
    c.moveTo(leftX, shelfY - 4)
    c.quadraticCurveTo(28, shelfY + 1, 66, shelfY)
    c.lineTo(324, shelfY)
    c.quadraticCurveTo(362, shelfY + 1, rightX, shelfY - 4)
    c.lineTo(rightX, bounds.y + bounds.h)
    c.lineTo(leftX, bounds.y + bounds.h)
    c.closePath()
    const dockGrad = c.createLinearGradient(0, shelfY - 4, 0, h)
    dockGrad.addColorStop(0, 'rgba(255,239,242,.95)')
    dockGrad.addColorStop(.55, 'rgba(255,227,232,.98)')
    dockGrad.addColorStop(1, 'rgba(253,217,225,.99)')
    fillGradient(c, '#FFE9EE', dockGrad)
    // 顶部柔和白光丝边 + 玫瑰粉细边线
    c.beginPath()
    c.moveTo(leftX, shelfY - 4)
    c.quadraticCurveTo(28, shelfY + 1, 66, shelfY)
    c.lineTo(324, shelfY)
    c.quadraticCurveTo(362, shelfY + 1, rightX, shelfY - 4)
    c.strokeStyle = 'rgba(255,255,255,.92)'
    c.lineWidth = 2.4
    c.stroke()
    c.strokeStyle = 'rgba(222,140,155,.72)'
    c.lineWidth = 1.2
    c.stroke()
    c.restore()

    // 底栏周边装饰：按钮间隙对称双淡桃猫爪
    drawSoftDockPaw(c, 122, h - 10, 0.78, -0.06)
    drawSoftDockPaw(c, 268, h - 10, 0.78, 0.06)

    // 底部三按钮紧凑版（保留示例图 1:1 猫头与暖金胶囊造型，整体高度收紧约 20%）
    const centerRect: Rect = { x: 136, y: h - 52, w: 118, h: 45 }
    const catBottomY = h - 7
    const titles = ['图鉴', '主页', '猫屋'] as const

    navigation.forEach((name, i) => {
      const active = name === this.section
      c.save()
      if (name === 'map') {
        const r: Rect = active
          ? { x: centerRect.x - 1, y: centerRect.y - 3, w: centerRect.w + 2, h: centerRect.h + 3 }
          : centerRect
        drawPillowNavButton(c, r, active)
        const cx = r.x + r.w / 2
        const textY = r.y + r.h - 12.5
        // 小橘猫枕头底沿自然落在「主页」上方，猫耳适度探出且图文零重叠
        const iconBottomY = r.y + 24
        const drewMascot = drawBottomAtlasCell(c, bottomIcons, 1, cx, iconBottomY, 60, 55, true)
        if (!drewMascot) drawNavCatIcon(c, 'map', cx, iconBottomY - 15, active)
        popupText(c, titles[i], cx, textY, active ? 15 : 14.5, cocoa.title, true)
      } else {
        const isAlbum = name === 'album'
        const cx = isAlbum ? 64 : 326
        const bottomY = active ? catBottomY - 3 : catBottomY
        drawCatHeadNavButton(c, cx, bottomY, isAlbum ? 'album' : 'home', active)
        const textY = bottomY - 11.5
        const iconBottomY = bottomY - 21.5
        const [mw, mh] = isAlbum ? [46, 30] : [52, 41]
        const drewMascot = drawBottomAtlasCell(c, bottomIcons, isAlbum ? 0 : 2, cx, iconBottomY, mw, mh, true)
        if (!drewMascot) drawNavCatIcon(c, name, cx, iconBottomY - 15, active)
        popupText(c, titles[i], cx, textY, active ? 14.5 : 14, cocoa.title, true)
      }
      c.restore()
    })
  }

  draw(c: Ctx, h: number, bounds: Rect, now: number, images: ReadonlyMap<string, HTMLImageElement>) {
    this.viewportH = h
    const isAlbum = this.section === 'album'
    if (isAlbum) {
      drawFallbackSky(c, bounds, h, true)
      drawAmbientDrift(c, h, now, 0, false)
      this.drawAlbum(c, h, now, images)
    } else {
      const homeBg = images.get(HOME_BG_IMAGE)
      const hasHomeBg = !!imageSize(homeBg)
      const tile0BottomY = this.tile0BottomBase(h) + this.scrollY
      const bakedTile = this.getBakedTreeTile(homeBg, hasHomeBg)
      if (bakedTile) {
        if (bounds.w > 394) drawFallbackSky(c, bounds, h, false)
        drawUnifiedTreeScroll(c, bakedTile as unknown as HTMLImageElement, bounds, tile0BottomY)
      } else {
        if (!hasHomeBg || bounds.w > 394) {
          drawFallbackSky(c, bounds, h, false)
        }
        if (hasHomeBg && homeBg) {
          drawUnifiedTreeScroll(c, homeBg, bounds, tile0BottomY)
        } else {
          drawFallbackTreeScroll(c, bounds, tile0BottomY)
        }
      }
      drawAmbientDrift(c, h, now, this.scrollY, hasHomeBg || !!bakedTile)
      this.drawTreeMap(c, h, now, images, !!bakedTile)
      this.drawTopHudCached(c, now)
    }

    this.drawBottomNav(c, h, bounds, images)

    if (this.artwork) {
      const l = this.artwork
      const img = images.get(l.image) ?? images.get(levelCardImage(l))
      drawAlbumSky(c, bounds, h)
      // 顶部标题小胶囊
      const titlePill: Rect = { x: 86, y: 16, w: 218, h: 36 }
      raised(c, titlePill, 18, '#FFFDFB', '#FCEEF4', '#E2AEBF', 2.0)
      icon(c, 'paw', titlePill.x + 19, titlePill.y + 18, 13, '#EC7B97')
      label(c, `关卡${l.id} · ${l.name}`, titlePill.x + 116, titlePill.y + 18.5, 15.5, macaron.ink, true, 'center', 176)
      const artSize = imageSize(img)
      if (img && artSize) {
        const scale = Math.min(334 / artSize.w, (h - 144) / artSize.h)
        const w = artSize.w * scale
        const height = artSize.h * scale
        const r = { x: (390 - w) / 2, y: (h - height) / 2 + 2, w, h: height }
        // 猫耳画框外沿装饰
        for (const [ex, dir] of [[r.x + 26, -1], [r.x + r.w - 26, 1]] as const) {
          c.save()
          c.beginPath()
          c.moveTo(ex - 11, r.y + 2)
          c.quadraticCurveTo(ex + dir * 3, r.y - 13, ex + 11, r.y + 2)
          c.closePath()
          c.fillStyle = '#FFFDFB'
          c.fill()
          c.strokeStyle = '#E2AEBF'
          c.lineWidth = 1.6
          c.stroke()
          c.beginPath()
          c.moveTo(ex - 5.8, r.y + 2.2)
          c.quadraticCurveTo(ex + dir * 1.5, r.y - 6.8, ex + 5.8, r.y + 2.2)
          c.closePath()
          c.fillStyle = '#FAC7D6'
          c.fill()
          c.restore()
        }
        c.save()
        // 画册展开时也用偏移色层兼容小游戏画布。
        box(c, r.x - 6, r.y + 2, w + 12, height + 10, 16, 'rgba(130,84,102,.24)')
        box(c, r.x - 5, r.y - 5, w + 10, height + 10, 16, '#FFFDFB', '#E2AEBF', 2.0)
        c.restore()
        c.save()
        box(c, r.x, r.y, w, height, 11, '')
        c.clip()
        enableCrispSampling(c)
        c.drawImage(img, Math.round(r.x), Math.round(r.y), Math.round(w), Math.round(height))
        c.restore()
        box(c, r.x, r.y, w, height, 11, '', 'rgba(255,255,255,.78)', 1.4)
      } else {
        const statusCard: Rect = { x: 65, y: h / 2 - 42, w: 260, h: 84 }
        raised(c, statusCard, 18, '#FFFDFB', '#FCEEF4', '#E2AEBF', 2.0)
        label(
          c,
          this.artworkFailed ? '原画加载失败，轻点重试' : '正在加载超清原画…',
          195,
          h / 2,
          15,
          macaron.ink,
          true,
          'center',
          236
        )
      }
      const closePill: Rect = { x: 118, y: h - 46, w: 154, h: 30 }
      raised(c, closePill, 15, '#FFFDFB', '#FCEEF4', '#E2AEBF', 1.6)
      label(c, '轻点返回图鉴', 195, h - 30.5, 13.5, '#7D5867', true, 'center')
    }
  }

  // 设置与小猫来信保留原有猫耳外框。
  private drawStorybookModalShell(
    c: Ctx,
    cardRect: Rect,
    title: string,
    closeCenter: Point,
    now: number,
    opts?: { breedIndex?: number; titleW?: number; bloomColor?: string }
  ) {
    const earSpan = Math.round(cardRect.w * 0.295)
    for (const side of [-1, 1]) {
      c.save()
      c.translate(195 + side * earSpan, cardRect.y + 5)
      c.beginPath()
      c.moveTo(-22, 12); c.quadraticCurveTo(side * 6, -24, 22, 12); c.closePath()
      c.fillStyle = macaron.peachLight; c.fill()
      c.strokeStyle = '#DBA5B8'; c.lineWidth = 1.6; c.stroke()
      c.beginPath()
      c.moveTo(-12, 9); c.quadraticCurveTo(side * 4, -12, 12, 9); c.closePath()
      c.fillStyle = macaron.rose; c.fill()
      c.restore()
    }
    c.save()
    box(c, cardRect.x - 2, cardRect.y + 7, cardRect.w + 4, cardRect.h + 1, 26, 'rgba(84,54,82,.25)')
    box(c, cardRect.x, cardRect.y, cardRect.w, cardRect.h, 26, '#FFF9F7')
    c.restore()

    c.save()
    box(c, cardRect.x, cardRect.y, cardRect.w, cardRect.h, 26, '')
    c.clip()
    const cardGrad = c.createLinearGradient(cardRect.x, cardRect.y, cardRect.x, cardRect.y + cardRect.h)
    cardGrad.addColorStop(0, '#FFF1F6')
    cardGrad.addColorStop(0.42, '#FFFBF8')
    cardGrad.addColorStop(0.76, '#F7EEFB')
    cardGrad.addColorStop(1, '#FFF3E8')
    c.fillStyle = cardGrad
    c.fillRect(cardRect.x, cardRect.y, cardRect.w, cardRect.h)
    drawBloom(c, cardRect.x + 48, cardRect.y + 50, 92, '#FBD3E2', 0.48)
    drawBloom(c, cardRect.x + cardRect.w - 44, cardRect.y + cardRect.h - 46, 108, opts?.bloomColor ?? '#FDE9B6', 0.44)
    icon(c, 'paw', cardRect.x + 32, cardRect.y + cardRect.h - 68, 18, 'rgba(232,164,186,.16)')
    icon(c, 'paw', cardRect.x + cardRect.w - 32, cardRect.y + cardRect.h - 72, 18, 'rgba(232,164,186,.16)')
    sparkle(c, cardRect.x + 36, cardRect.y + 40, 4.4, 'rgba(255,214,90,.82)')
    sparkle(c, cardRect.x + cardRect.w - 64, cardRect.y + 40, 4.0, 'rgba(255,214,90,.74)')
    c.restore()

    box(c, cardRect.x, cardRect.y, cardRect.w, cardRect.h, 26, '', '#DDA5B9', 2.0)
    innerHighlight(c, cardRect, 26, 3)

    if (opts?.breedIndex !== undefined) {
      const bob = Math.sin(now / 520) * 1.4
      catFace(c, breeds[opts.breedIndex], 195, cardRect.y - 5 + bob, 0.36, now)
      drawMiniPaw(c, 169, cardRect.y + 9, 8.2, 5.8)
      drawMiniPaw(c, 221, cardRect.y + 9, 8.2, 5.8)
    }

    const pillW = opts?.titleW ?? 172
    const titleY = opts?.breedIndex !== undefined ? cardRect.y + 22 : cardRect.y + 18
    const titlePill: Rect = { x: 195 - pillW / 2, y: titleY, w: pillW, h: 35 }
    const pillGrad = c.createLinearGradient(titlePill.x, titlePill.y, titlePill.x + titlePill.w, titlePill.y)
    pillGrad.addColorStop(0, '#FCE0EA')
    pillGrad.addColorStop(0.5, '#FFF5EA')
    pillGrad.addColorStop(1, '#F3E5FA')
    box(c, titlePill.x, titlePill.y, titlePill.w, titlePill.h, 17.5, '#FCE0EA')
    box(c, titlePill.x, titlePill.y, titlePill.w, titlePill.h, 17.5, pillGrad, '#DF9DB4', 1.4)
    icon(c, 'paw', titlePill.x + 19, titlePill.y + 17.5, 13, '#EA7C9A')
    label(c, title, 195 + 7, titlePill.y + 18, 17.5, macaron.ink, true, 'center', pillW - 34)

    // 柔圆粉奶油关闭钮
    oval(c, closeCenter.x, closeCenter.y + 1, 14.5, 14.5, 'rgba(182,126,146,.18)')
    oval(c, closeCenter.x, closeCenter.y, 14, 14, '#FFF6F9')
    box(c, closeCenter.x - 14, closeCenter.y - 14, 28, 28, 14, '', '#E4B4C5', 1.3)
    icon(c, 'close', closeCenter.x, closeCenter.y, 14.5, '#9A6F7E')
  }

  drawPanel(c: Ctx, h: number, now: number, frame: PopupFrame, panel: Panel) {
    const y = h / 2
    const s = this.save

    if (panel === 'settings') {
      const cardRect: Rect = { x: 27, y: y - 148, w: 336, h: 300 }
      this.drawStorybookModalShell(c, cardRect, '游戏设置', { x: 328, y: y - 124 }, now, {
        breedIndex: 0,
        titleW: 158,
        bloomColor: macaron.mint
      })

      const mSw = homeMusicSwitch(h)
      const sSw = homeSfxSwitch(h)
      // 音乐行
      box(c, 58, mSw.y - 10, 274, 60, 18, 'rgba(255,255,255,.82)', '#EAD6E2', 1.3)
      oval(c, 92, mSw.y + 20, 18, 18, macaron.peachLight)
      icon(c, 'music', 92, mSw.y + 20, 20, macaron.ink)
      label(c, '音乐', 148, mSw.y + 20.5, 19, macaron.ink, true, 'center')
      drawPawSwitch(c, mSw, !s.musicMuted)

      // 音效行
      box(c, 58, sSw.y - 10, 274, 60, 18, 'rgba(255,255,255,.82)', '#D8E5EE', 1.3)
      oval(c, 92, sSw.y + 20, 18, 18, macaron.skyLight)
      icon(c, s.sfxMuted ? 'mute' : 'sound', 92, sSw.y + 20, 20, macaron.ink)
      label(c, '音效', 148, sSw.y + 20.5, 19, macaron.ink, true, 'center')
      drawPawSwitch(c, sSw, !s.sfxMuted)

      this.panelButtons(h, now, panel).forEach(b => macaronButton(c, b.r, b.title, b.enabled, 'peach'))
      return
    }

    if (panel === 'notice') {
      this.drawStorybookModalShell(c, { x: 27, y: y - 148, w: 336, h: 300 }, '小猫来信', { x: 328, y: y - 124 }, now,
        { breedIndex: 1, titleW: 158, bloomColor: '#FCDCE6' })
      label(c, this.message, 195, y + 6, 14.5, macaron.ink, true, 'center', 288)
      this.panelButtons(h, now, panel).forEach(b => macaronButton(c, b.r, b.title, b.enabled, 'sky'))
      return
    }

    // 面板向下错开，为最高的礼盒、入场位移及回弹预留离屏画布上沿。
    const layouts = {
      checkIn: { x: 18, y: y - 180, w: 354, h: 440 },
      unlockAll: { x: 20, y: y - 174, w: 350, h: 376 },
      welfare: { x: 19, y: y - 141, w: 352, h: 350 },
      stamina: { x: 36, y: y - 156, w: 318, h: 356 }
    }
    const r = layouts[panel]
    const title = {
      checkIn: '七日签到', welfare: '福利礼包', unlockAll: '解锁全部关卡',
      stamina: this.pendingLevel && !s.stamina.hearts ? '爱心不足' : '爱心补充'
    }
    const prop = { checkIn: 'calendar', welfare: 'gift', unlockAll: 'key', stamina: 'heart' } as const
    popupShell(c, r, title[panel], panelClose(panel, h), frame, panel)
    peekingCat(c, 195, r.y, prop[panel], frame.elapsed)
    // 绘制与点击共用同一份按钮定义，广告次数、是否满血和关卡入口仍由原有规则决定。
    const buttons = this.panelButtons(h, now, panel)
    const main = buttons[0]
    if (panel === 'unlockAll') {
      const unlocked = isAllLevelsUnlocked(s, now)
      const lit = effectiveUnlockAllAds(s, now)
      candyCard(c, { x: 38, y: y - 94, w: 314, h: 157 }, '#FFF4D4', '#FFE2A9', '#C48D48', 21)
      // 关卡数随热更变化；只承诺实际有效期，未集齐时显示还需点亮的猫咪。
      const benefits = [`点亮 ${UNLOCK_ALL_REQUIRED_ADS} 只小猫，解锁全部 ${levels.length} 关`, '任意关卡都可畅玩 24 小时']
      benefits.forEach((line, i) => {
        const cy = y - 72 + 26 * i
        checkSeal(c, 63, cy, 17)
        popupText(c, line, 211, cy, 16.5, cocoa.title, true, 253)
      })
      for (let i = 0; i < UNLOCK_ALL_REQUIRED_ADS; i++) {
        const cx = 96 + 99 * i
        const done = i < lit
        const ped = { x: cx - 43, y: y - 26, w: 86, h: 80 }
        if (done) candyCard(c, ped, '#FFFDF0', '#FFE7A1', '#DFA445')
        else candyCard(c, ped, '#F8F0FF', '#E6D4FA', '#AF8ECD')
        const bob = done ? Math.sin(now / 420 + i) * 1.6 : 0
        catFace(c, breeds[i], cx, ped.y + 29 + bob, .44, now, undefined, done ? 'happy' : i === lit ? 'sleepy' : 'sparkle')
        if (done) {
          sparkle(c, cx - 29, ped.y + 15, 5, '#FFB338')
          sparkle(c, cx + 28, ped.y + 23, 3.8, '#EFA04B')
        }
        badge(c, cx, ped.y + 65, 65, done ? '已点亮' : `第 ${i + 1} 只`, done ? 'green' : 'lilac')
      }
      const tip = unlocked ? `全部 ${levels.length} 关已解锁 · 剩余 ${formatUnlockAllCountdown(s, now)}`
        : `已点亮 ${lit} / ${UNLOCK_ALL_REQUIRED_ADS} 只小猫，还差 ${UNLOCK_ALL_REQUIRED_ADS - lit} 次广告`
      popupText(c, tip, 195, y + 83, 16, cocoa.title, true, 310)
      popupButton(c, main.r, frame, main.action, main.title, 'green', { icon: unlocked ? undefined : 'play' })
      popupText(c, this.message || '集齐后有效期 24 小时，到期可再次点亮', 195, y + 178, 13, cocoa.hint, true, 308)
      return
    }

    if (panel === 'checkIn') {
      const ready = canCheckIn(s, todayKey(now))
      const days = s.checkIn.claimedDays
      const subText = days >= checkInRewards.length ? '七日猫咪好礼已全部收入囊中啦～'
        : ready ? `今日可领第 ${days + 1} 天好礼，累计已签 ${days} / 7 天`
          : `今日已签到（已签 ${days} / 7 天），明天再来领好礼～`
      popupText(c, this.message || subText, 195, y - 91, 15, cocoa.title, true, 318)
      checkInRewards.forEach((reward, i) => {
        const cell = checkInCell(i, h)
        const claimed = i < days, current = ready && i === days
        const large = i === 6
        const cx = cell.x + cell.w / 2
        const [top, bottom, edge, cap] = checkInColors[i % 4]
        // 只叠加状态标记，不降低整卡透明度，未领的后几天仍展示完整原色。
        if (current) {
          box(c, cell.x - 5, cell.y - 5, cell.w + 10, cell.h + 11, 21, '#FFADBC')
          box(c, cell.x - 3, cell.y - 3, cell.w + 6, cell.h + 7, 19, '#FFE783')
        }
        candyCard(c, cell, top, bottom, edge)
        // 猫条两档使用猫脸和长条两种插画，奖励类型和数量始终来自签到表。
        const kind = reward.coins ? 'fish' : reward.hearts ? 'heart' : reward.snack ? (reward.snack === 1 ? 'snackCat' : 'snack') : 'hint'
        if (large) {
          popupIcon(c, kind, cx, cell.y + 30, 39)
          sparkle(c, cx - 48, cell.y + 27, 7.5, '#E4942F')
          sparkle(c, cx + 48, cell.y + 42, 5, '#FFFFFF')
          popupText(c, '第7天', cx, cell.y + 64, 18.5, cocoa.title, true)
          popupText(c, reward.label, cx, cell.y + 85, 16, cocoa.title, true)
          badge(c, cx, cell.y + 106, 78, claimed ? '已领取' : '终极大礼', claimed ? 'green' : 'yellow')
        } else {
          const labelY = cell.y + (current ? 23 : 17)
          box(c, cx - 24, labelY - 9.5, 48, 19, 9.5, cap)
          popupText(c, `第${i + 1}天`, cx, labelY, 13.5, cocoa.title, true)
          const iconW = kind === 'fish' ? 46 : kind === 'hint' ? 31 : 38
          popupIcon(c, kind, cx, cell.y + (claimed ? 50 : checkInIconY), iconW)
          popupText(c, reward.label, cx, cell.y + (claimed ? 77 : 89), 14.5, cocoa.title, true, 66)
          if (claimed) badge(c, cx, cell.y + 96, 53, '已领取', 'green')
        }
        if (claimed) checkSeal(c, cell.x + cell.w - 5, cell.y + 5, 16)
        if (current) {
          // 用路径绘制星标，避免依赖字体子集之外的符号。
          const bx = cell.x + cell.w - 23
          badge(c, bx, cell.y, 56, '可领', 'pink')
          for (const d of [-1, 1]) drawFivePointStar(c, bx + d * 19, cell.y, 4.3, 2.3, '#FFEF88')
        }
      })
      popupButton(c, main.r, frame, main.action, main.title, 'yellow', { enabled: main.enabled })
      return
    }

    if (panel === 'welfare') {
      const remain = Math.max(0, 3 - s.daily.shopAdCount)
      const full = s.stamina.hearts >= MAX_HEARTS
      const pill = { x: 59, y: y - 58, w: 272, h: 32 }
      jelly(c, pill, remain ? 'green' : 'muted', 16, 2.5)
      popupText(c, `今日可领 ${remain} / 3 次`, 156, pill.y + 16, 17, cocoa.title, true)
      for (let i = 0; i < 3; i++) {
        const cx = 264 + i * 22
        if (i < remain) checkSeal(c, cx, pill.y + 16, 16)
        else oval(c, cx, pill.y + 16, 8, 8, '#FFF5E7')
      }
      popupText(c, '与猫屋小店共享每日次数', 195, y - 11, 13.5, cocoa.body, true)
      buttons.forEach(b => {
        const fish = b.action === 'shop-ad'
        const sub = !fish && full ? '当前爱心已满，消耗后再来领哦' : !remain ? '今日福利次数已全部领完啦'
          : fish ? '领小鱼干去猫屋给猫咪买零食' : '立即恢复活力，继续拼猫咪'
        const status = b.enabled ? '去领取' : !fish && full ? '已满' : '已领完'
        // 右侧按钮与整行共用一个动作，广告额度受限时整行都不响应。
        const row = b.r
        candyCard(c, row, fish ? '#FDE9A8' : '#FDD4DF', fish ? '#F7D170' : '#F7AFC3', '#926044', 21)
        oval(c, 68, row.y + 36, 23.5, 23.5, fish ? '#DB994C' : '#D37784')
        oval(c, 68, row.y + 36, 22, 22, '#FFFAF2')
        popupIcon(c, fish ? 'fish' : 'heart', 68, row.y + 36, 36)
        popupText(c, b.title, 179, row.y + 25, 17.5, cocoa.title, true, 163, '#FFFDF6')
        popupText(c, sub, 179, row.y + 50, 12, cocoa.body, true, 165)
        popupButton(c, { x: 267, y: row.y + 15, w: 78, h: 39 }, frame, b.action, status, fish ? 'yellow' : 'pink',
          { enabled: b.enabled, size: 17 })
      })
      popupText(c, this.message || '每天 00:00 重置次数，记得常来领免费小鱼干～', 195, y + 183, 13,
        cocoa.body, true, 312)
      return
    }

    // 爱心数与倒计时直接读原体力模型；救急入口充满后保留进入关卡的动作。
    popupIcon(c, 'heart', 195, y - 12, 124)
    sparkle(c, 120, y - 43, 8, '#FFCA6C')
    sparkle(c, 272, y + 15, 6, '#FFBB52')
    sparkle(c, 268, y - 49, 4, '#F5A797')
    popupText(c, String(s.stamina.hearts), 195, y - 15, 48, '#FFFFFF', true, 58, '#9A3B48')
    popupText(c, `当前爱心：${s.stamina.hearts}/${MAX_HEARTS}`, 195, y + 57, 19, cocoa.title, true)
    popupText(c, '每 2 小时恢复 1 颗，上限 5 颗', 195, y + 81, 15.5, cocoa.body, true)
    // 次数耗尽或广告被取消时仍保留倒计时，零血玩家需知道何时可再次进入。
    const message = this.message || (!this.pendingLevel && s.daily.shopAdCount >= 3 ? '今日广告次数已用完' : '')
    popupText(c, '恢复计时 · ' + formatHeartCountdown(s.stamina, now), 195, y + 104, 14, cocoa.hint, true, 288)
    if (message) popupText(c, message, 195, y + 190, 12, cocoa.body, true, 266)
    popupButton(c, main.r, frame, main.action, main.title, 'pink', {
      enabled: main.enabled, icon: main.action === 'pending-start' ? undefined : 'play'
    })
  }

  flyReward(kind: RewardFlight['kind'], amount: number, now: number) {
    if (amount <= 0) return
    if (this.panel === 'checkIn') {
      // 存档已提交，领取天数减一才是刚才那张卡的下标。
      const cell = checkInCell(this.save.checkIn.claimedDays - 1, 0)
      this.flight = { kind, amount, start: now, x: cell.x + cell.w / 2, offsetY: cell.y + checkInIconY }
    } else if (this.panel === 'welfare') {
      const row = welfareRow(kind, 0)
      this.flight = { kind, amount, start: now, x: 68, offsetY: row.y + row.h / 2 }
    }
  }

  drawReward(c: Ctx, h: number, now: number): boolean {
    const f = this.flight
    if (!f) return false
    const hp = f.kind === 'heart'
    const target = hp ? stamina : coinsPill
    const pos = rewardPose(f, h, now, target.x + (hp ? 19 : 15), target.y + 17)
    if (pos.done || this.section !== 'map') {
      this.flight = undefined
      return false
    }
    // 奖励在遮罩之上。到达时只重画目标胶囊，不让放大状态污染静态顶栏缓存。
    if (pos.flying) {
      oval(c, pos.x, pos.y, 19, 19, '#FFFCED')
      popupIcon(c, f.kind, pos.x, pos.y, 31)
      sparkle(c, pos.x + 17, pos.y - 12, 6, '#FFD05B')
    } else {
      currencyPill(c, target, f.kind, hp ? this.save.stamina.hearts : this.save.coins, hp ? formatHeartCountdown(this.save.stamina, now) : '', pos.jump)
      c.save()
      c.globalAlpha = 1 - pos.pulse
      popupText(c, '+' + f.amount, pos.x, 62 - 10 * pos.pulse, 16, '#FFFFFF', true, 58, hp ? '#D96A8A' : '#B87228')
      c.restore()
    }
    return true
  }
}
