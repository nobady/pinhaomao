import { affectionProgress } from '../core/catCare'
import { canCheckIn, checkInRewards } from '../core/checkIn'
import { todayKey } from '../core/douyinGrowth'
import { formatHeartCountdown, MAX_HEARTS } from '../core/stamina'
import type { Level, Point, Save } from '../core/types'
import { breeds } from '../data/cats'
import { levels } from '../data/levels'
import { catFace } from './catArt'
import { box, heart, icon, inside, label, oval, sparkle, type Ctx, type Rect } from './drawUtils'
import { enamel, raised } from './storybook'
import { macaron } from './theme'

type Panel = 'stamina' | 'welfare' | 'checkIn' | 'notice' | 'settings'
const navigation = ['album', 'map', 'home'] as const

// 顶栏收紧至 50px 内并严格避让抖音右上角胶囊（右端 <= 250），顺序：设置钮 -> 精力(爱心) -> 金钱(小鱼干)。
const settingsBtn: Rect = { x: 12, y: 8, w: 36, h: 36 }
const stamina: Rect = { x: 54, y: 9, w: 112, h: 34 }
const coinsPill: Rect = { x: 172, y: 9, w: 78, h: 34 }

// 一体化无缝手绘水彩树卷轴几何参数（每幅 390×572 卷轴含 4 根手绘枝桠，第 1 关在最底部，向上攀升至第 100 关）。
export const HOME_BG_IMAGE = 'ui/home-bg.jpg'
export const HOME_CAT_IMAGES = [
  'ui/tree-cat-1.png',
  'ui/tree-cat-2.png',
  'ui/tree-cat-3.png'
] as const
export const MAP_VIEW_TOP = 50
export const MAP_NAV_H = 92
const TREE_TILE_H = 572
const CARD_W = 148
const CARD_H = 124
const BOTTOM_PAD = 34
const TOP_PAD = 96
// 4 根手绘枝桠在单幅无缝水彩卷轴（390×572）内精确标定的卡片底沿、枝干交接点及灯带挂点锚点（左0、右1、左2、右3）。
const BRANCH_SLOTS = [
  { x: 18, shelfRatio: 0.916, jx: 183, jyRatio: 0.948, gx0: 165, gy0Ratio: 0.938, gx1: 76, gy1Ratio: 0.922 },
  { x: 224, shelfRatio: 0.656, jx: 213, jyRatio: 0.706, gx0: 232, gy0Ratio: 0.692, gx1: 319, gy1Ratio: 0.663 },
  { x: 18, shelfRatio: 0.432, jx: 192, jyRatio: 0.486, gx0: 171, gy0Ratio: 0.474, gx1: 76, gy1Ratio: 0.436 },
  { x: 224, shelfRatio: 0.179, jx: 208, jyRatio: 0.222, gx0: 228, gy0Ratio: 0.211, gx1: 316, gy1Ratio: 0.181 }
] as const

// 确定性伪随机半径表，让树枝与树干交接处的猫爪大小错落自然、绝不千篇一律（r 范围 9.4..16.4）。
const JUNCTION_PAW_RADII = [11.6, 15.2, 9.8, 14.0, 16.4, 10.6, 13.4, 9.4, 15.8, 12.2, 14.6] as const

// 单幅卷轴（390×572）内树干四段留白区的精确中心坐标（位于各枝干交接点之间，用于点缀压花小猫爪、小爱心与缠绕灯带）。
const TRUNK_BAYS = [
  { cx: 195, pawY: 0.115, heartY: 0.055, wrapY0: 0.068, wrapY1: 0.155, halfW: 15.5 },
  { cx: 201, pawY: 0.312, heartY: 0.392, wrapY0: 0.282, wrapY1: 0.415, halfW: 16.5 },
  { cx: 203, pawY: 0.568, heartY: 0.638, wrapY0: 0.548, wrapY1: 0.652, halfW: 16.5 },
  { cx: 199, pawY: 0.788, heartY: 0.868, wrapY0: 0.768, wrapY1: 0.882, halfW: 16.5 }
] as const

const pages = (count: number) => Math.ceil(levels.length / count)
const pager = (next: boolean, h: number): Rect => ({ x: next ? 242 : 66, y: h - 115, w: 82, h: 34 })
const fastPager = (next: boolean, h: number): Rect => ({ x: next ? 330 : 14, y: h - 115, w: 46, h: 34 })
// 图鉴页顶部不显示设置/精力/金币，标签上提至顶部清爽区。
const tab = (cats: boolean): Rect => ({ x: cats ? 198 : 25, y: 14, w: 166, h: 39 })
const catRow = (i: number, h: number): Rect => {
  const gap = Math.min(96, (h - 144) / 5)
  return { x: 22, y: 66 + i * gap, w: 346, h: gap - 8 }
}
const albumCard = (i: number, h: number): Rect => {
  const step = (h - 196) / 3
  return { x: 20 + (i % 2) * 179, y: 66 + Math.floor(i / 2) * step, w: 170, h: step - 12 }
}
const locatePillRect = (h: number): Rect => ({ x: 278, y: h - 114, w: 100, h: 34 })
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
    active ? palette.top : '#EFE8F1',
    active ? palette.bottom : '#DFD5E3',
    active ? palette.rim : '#B7A9BF',
    2.5
  )
  innerHighlight(c, r, 13, 3)
  label(c, title, r.x + r.w / 2, r.y + r.h / 2, 15, active ? palette.ink : '#8F7F96', true, 'center', r.w - 12)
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

// 暖系宫崎骏粉/奶油/浅紫柔和渐变兜底背景（原画加载中、加载失败、宽屏留白及图鉴页共用）。
function drawFallbackSky(c: Ctx, bounds: Rect, h: number, album = false) {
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

// 天空 + 树干 + 枝桠 + 串灯 + 猫耳徽章一体化无缝水彩卷轴绘制（随 scrollY 1:1 无限平滑拼接）。
function drawUnifiedTreeScroll(
  c: Ctx,
  img: HTMLImageElement,
  bounds: Rect,
  tile0BottomY: number
) {
  const iw = img.width
  const ih = img.height
  if (!(iw > 0 && ih > 0)) return

  const topEdge = bounds.y
  const botEdge = bounds.y + bounds.h
  const minTile = Math.floor((tile0BottomY - botEdge) / TREE_TILE_H) - 1
  const maxTile = Math.ceil((tile0BottomY - topEdge) / TREE_TILE_H)

  c.save()
  c.beginPath()
  c.rect(bounds.x, bounds.y, bounds.w, bounds.h)
  c.clip()

  for (let k = minTile; k <= maxTile; k++) {
    const rawTop = tile0BottomY - (k + 1) * TREE_TILE_H
    const y0 = Math.floor(rawTop)
    const y1 = Math.ceil(rawTop + TREE_TILE_H)
    if (y1 <= topEdge || y0 >= botEdge) continue
    c.drawImage(img, 0, 0, iw, ih, 0, y0, 390, y1 - y0)
  }

  // 宽屏桌面左右微羽化融入粉紫水彩底色，竖屏手机（390px）满幅直出无羽化。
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

  c.restore()
}

// 绘制透明手绘水彩小猫精灵（与整体手绘树枝卷轴 1:1 滚动联动，自然呼吸感）。
function drawWatercolorKitten(
  c: Ctx,
  img: HTMLImageElement | undefined,
  x: number,
  y: number,
  w: number,
  h: number,
  flipX: boolean,
  now: number,
  phase: number
) {
  if (!img || !(img.width > 0 && img.height > 0)) return
  const bob = Math.sin(now / 1500 + phase) * 1.1
  c.save()
  c.translate(x + w / 2, y + h / 2 + bob)
  if (flipX) c.scale(-1, 1)
  c.drawImage(img, -w / 2, -h / 2, w, h)
  c.restore()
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

// 缠绕在手绘树干上的暖金微闪小灯带（贴合树干曲面斜绕，随微风轻幅呼吸闪烁）。
function drawTrunkFairyWrap(
  c: Ctx,
  cx: number,
  y0: number,
  y1: number,
  halfW: number,
  dir: 1 | -1,
  now: number,
  seed: number
) {
  const t = now / 1000
  const sway = Math.sin(t * 1.7 + seed * 1.35) * 2.2
  const xStart = cx - dir * (halfW - 0.5)
  const xEnd = cx + dir * (halfW - 0.5)
  const midX = cx + dir * 2.5 + sway
  const midY = (y0 + y1) / 2 + 7.5 + Math.cos(t * 1.5 + seed) * 1.4

  c.save()
  // 极柔金光底晕 + 纤细暖金丝线
  c.beginPath()
  c.moveTo(xStart, y0)
  c.quadraticCurveTo(midX, midY, xEnd, y1)
  c.strokeStyle = 'rgba(255,232,168,.38)'
  c.lineWidth = 2.4
  c.lineCap = 'round'
  c.stroke()

  c.beginPath()
  c.moveTo(xStart, y0)
  c.quadraticCurveTo(midX, midY, xEnd, y1)
  c.strokeStyle = 'rgba(222,174,114,.74)'
  c.lineWidth = 1.0
  c.stroke()

  // 3 颗沿树干灯带柔和闪烁的迷你暖金小灯泡
  const stops = [0.22, 0.52, 0.80] as const
  for (let b = 0; b < stops.length; b++) {
    const u = stops[b]
    const inv = 1 - u
    const bx = inv * inv * xStart + 2 * inv * u * midX + u * u * xEnd
    const by = inv * inv * y0 + 2 * inv * u * midY + u * u * y1 + 1.8
    const pulse = 0.65 + 0.35 * Math.sin(t * 2.3 + seed * 1.7 + b * 2.1)
    drawBloom(c, bx, by, 8.2, '#FFE89B', 0.52 * pulse)
    oval(c, bx, by, 2.3, 2.3, '#FFF3B6')
    c.beginPath()
    c.arc(bx, by, 2.3, 0, Math.PI * 2)
    c.strokeStyle = 'rgba(220,172,102,.52)'
    c.lineWidth = 0.6
    c.stroke()
    oval(c, bx - 0.5, by - 0.6, 0.95, 0.95, '#FFFFFF')
  }
  c.restore()
}

// 挂在手绘枝桠下方的随风轻摆暖金灯带（两端锚定于手绘枝桠，悬链与灯泡随微风波浪自然摇曳）。
function drawSwayingGarland(
  c: Ctx,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  now: number,
  levelIndex: number
) {
  const t = now / 1000
  const gust = Math.sin(t * 1.85 + levelIndex * 1.15) * 7.8 + Math.sin(t * 3.15 + levelIndex * 2.2) * 2.8
  const lift = Math.cos(t * 1.55 + levelIndex * 1.45) * 3.4
  const ctrlX = (x0 + x1) / 2 + gust
  const ctrlY = Math.max(y0, y1) + 27 + lift

  c.save()
  // 柔金微光底层线 + 纤细暖金灯丝
  c.beginPath()
  c.moveTo(x0, y0)
  c.quadraticCurveTo(ctrlX, ctrlY, x1, y1)
  c.strokeStyle = 'rgba(255,232,168,.38)'
  c.lineWidth = 2.6
  c.lineCap = 'round'
  c.stroke()

  c.beginPath()
  c.moveTo(x0, y0)
  c.quadraticCurveTo(ctrlX, ctrlY, x1, y1)
  c.strokeStyle = 'rgba(222,174,114,.74)'
  c.lineWidth = 1.05
  c.stroke()

  // 4 颗随风小幅摆动、呼吸闪烁的暖金水彩小灯泡
  const stops = [0.20, 0.42, 0.64, 0.84] as const
  for (let b = 0; b < stops.length; b++) {
    const u = stops[b]
    const inv = 1 - u
    const wx = inv * inv * x0 + 2 * inv * u * ctrlX + u * u * x1
    const wy = inv * inv * y0 + 2 * inv * u * ctrlY + u * u * y1
    const pendSway = (gust * 0.34 + Math.sin(t * 2.7 + levelIndex + b * 1.4) * 1.6) * Math.sin(u * Math.PI)
    const bx = wx + pendSway
    const by = wy + 3.8 + Math.abs(pendSway) * 0.08
    const pulse = 0.68 + 0.32 * Math.sin(t * 2.4 + levelIndex * 1.3 + b * 1.9)

    c.beginPath()
    c.moveTo(wx, wy)
    c.lineTo(bx, by - 2.0)
    c.strokeStyle = 'rgba(220,172,112,.72)'
    c.lineWidth = 0.8
    c.stroke()

    drawBloom(c, bx, by, 10.5, '#FFE89B', 0.56 * pulse)
    oval(c, bx, by, 2.8, 2.8, '#FFF3B6')
    c.beginPath()
    c.arc(bx, by, 2.8, 0, Math.PI * 2)
    c.strokeStyle = 'rgba(222,174,104,.55)'
    c.lineWidth = 0.65
    c.stroke()
    oval(c, bx - 0.6, by - 0.7, 1.15, 1.15, '#FFFFFF')
  }
  c.restore()
}

// 位于树枝与树干交接处的柔和手绘水彩风猫耳猫爪徽章（每关随机错落大小 + 轻微自然倾角）。
function drawJunctionPawMedallion(c: Ctx, cx: number, cy: number, r: number, tilt: number) {
  c.save()
  c.translate(cx, cy)
  c.rotate(tilt)

  // 柔和奶桃漫反射投影，自然融进树干水彩笔触
  c.save()
  c.shadowColor = 'rgba(196,134,122,.28)'
  c.shadowBlur = 7
  c.shadowOffsetY = 1.8
  c.beginPath()
  c.arc(0, 0, r, 0, Math.PI * 2)
  c.fillStyle = '#FFF8F3'
  c.fill()
  c.restore()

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

  // 1) 轻盈微闪星光
  const starCount = overPhoto ? 7 : 8
  for (let i = 0; i < starCount; i++) {
    const px = ((i * 101 + 24) % 348) + 20 + 2.2 * Math.sin(t * 0.9 + i)
    const py = MAP_VIEW_TOP + 18 + ((i * 89 + 38 + scrollY * 0.11) % Math.max(200, spanY - 40))
    const twinkle = (overPhoto ? 0.54 : 0.66) + 0.34 * Math.sin(t * 2.1 + i * 1.9)
    c.save()
    c.globalAlpha = twinkle
    oval(c, px, py, 2.0, 2.0, 'rgba(255,253,246,.52)')
    sparkle(c, px, py, 2.5 + (i % 3) * 0.75, i % 3 === 0 ? '#FDE79B' : 'rgba(255,255,255,.94)')
    c.restore()
  }

  // 2) 随风持续向下飘落的水彩嫩绿树叶（仅在树地图主屏及图鉴轻盈飘落）
  const leafCount = overPhoto ? 10 : 5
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
  const petalCount = overPhoto ? 8 : 6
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

// 底部导航「参考图同款立体双层香槟奶油猫头按钮」：
// 左右（图鉴/猫窝）为圆鼓鼓软萌猫头剪影（宽颊 + 自然一体圆耳 + 厚实香槟奶油外圈 + 奶白粉晕内枕）；
// 中间（主页）为同款厚实双层香槟奶油圆枕胶囊（顶部带柔和圆弧小拱丘，完整复刻参考图立体糖果质感）。
function traceCatHeadSilhouette(c: Ctx, x: number, y: number, w: number, h: number) {
  // 坐标系 u=0..1（左到右）, v=0..1（耳尖顶到下巴底），严格复刻参考图猫头胖圆脸颊与圆润双耳比例。
  const px = (u: number) => x + w * u
  const py = (v: number) => y + h * v
  c.beginPath()
  // 从左耳尖顺时针绕行：左耳顶 -> 眉心微凹 -> 右耳顶 -> 右胖颊 -> 柔弧下巴 -> 左胖颊 -> 回左耳顶
  c.moveTo(px(0.22), py(0.03))
  c.bezierCurveTo(px(0.30), py(0.01), px(0.36), py(0.11), px(0.50), py(0.12))
  c.bezierCurveTo(px(0.64), py(0.11), px(0.70), py(0.01), px(0.78), py(0.03))
  c.bezierCurveTo(px(0.86), py(0.05), px(0.88), py(0.20), px(0.92), py(0.30))
  c.bezierCurveTo(px(1.01), py(0.44), px(1.02), py(0.72), px(0.91), py(0.86))
  c.bezierCurveTo(px(0.82), py(0.98), px(0.66), py(1.00), px(0.50), py(1.00))
  c.bezierCurveTo(px(0.34), py(1.00), px(0.18), py(0.98), px(0.09), py(0.86))
  c.bezierCurveTo(px(-0.02), py(0.72), px(-0.01), py(0.44), px(0.08), py(0.30))
  c.bezierCurveTo(px(0.12), py(0.20), px(0.14), py(0.05), px(0.22), py(0.03))
  c.closePath()
}

function traceCenterPillSilhouette(c: Ctx, x: number, y: number, w: number, h: number) {
  // 参考图中央「主页」按钮：宽厚圆角软枕，顶部居中带一枚柔和弧丘，与两侧猫耳呼应。
  const px = (u: number) => x + w * u
  const py = (v: number) => y + h * v
  c.beginPath()
  c.moveTo(px(0.18), py(0.13))
  c.lineTo(px(0.34), py(0.13))
  c.bezierCurveTo(px(0.41), py(0.13), px(0.44), py(0.02), px(0.50), py(0.02))
  c.bezierCurveTo(px(0.56), py(0.02), px(0.59), py(0.13), px(0.66), py(0.13))
  c.lineTo(px(0.82), py(0.13))
  c.bezierCurveTo(px(0.96), py(0.13), px(1.00), py(0.27), px(1.00), py(0.56))
  c.bezierCurveTo(px(1.00), py(0.86), px(0.94), py(1.00), px(0.80), py(1.00))
  c.lineTo(px(0.20), py(1.00))
  c.bezierCurveTo(px(0.06), py(1.00), px(0.00), py(0.86), px(0.00), py(0.56))
  c.bezierCurveTo(px(0.00), py(0.27), px(0.04), py(0.13), px(0.18), py(0.13))
  c.closePath()
}

function drawCatEarNavButton(c: Ctx, r: Rect, withEars: boolean, active: boolean) {
  const trace = (bx: number, by: number, bw: number, bh: number) => {
    if (withEars) traceCatHeadSilhouette(c, bx, by, bw, bh)
    else traceCenterPillSilhouette(c, bx, by, bw, bh)
  }

  // 1) 外层立体香槟奶油厚圈 + 柔和桃粉投影（复刻参考图饼干般软糯厚边）
  c.save()
  c.shadowColor = active ? 'rgba(218,136,128,.34)' : 'rgba(198,144,132,.24)'
  c.shadowBlur = active ? 13 : 9
  c.shadowOffsetY = active ? 4.5 : 3.5
  trace(r.x, r.y, r.w, r.h)
  const bezelGrad = c.createLinearGradient(0, r.y, 0, r.y + r.h)
  bezelGrad.addColorStop(0, '#FFF8F0')
  bezelGrad.addColorStop(.52, active ? '#FBE0C9' : '#F9E4CF')
  bezelGrad.addColorStop(1, active ? '#F0C7A8' : '#F0CEB3')
  c.fillStyle = bezelGrad
  c.fill()
  c.restore()

  // 外廓清晰暖焦糖柔线描边
  trace(r.x, r.y, r.w, r.h)
  c.strokeStyle = active ? '#D49482' : '#D9AA98'
  c.lineWidth = active ? 1.55 : 1.3
  c.stroke()

  // 2) 内嵌鼓鼓奶白粉晕软枕芯（均匀内缩 4.2px，完整跟随猫头/圆枕廓形）
  const padX = 4.2, padY = 4.0
  const ix = r.x + padX, iy = r.y + padY, iw = r.w - padX * 2, ih = r.h - padY * 2
  trace(ix, iy, iw, ih)
  const faceGrad = c.createLinearGradient(0, iy, 0, iy + ih)
  faceGrad.addColorStop(0, '#FFFFFF')
  faceGrad.addColorStop(.58, active ? '#FFF7F4' : '#FFFBF8')
  faceGrad.addColorStop(1, active ? '#FBE3DF' : '#FCECE7')
  c.fillStyle = faceGrad
  c.fill()

  // 顶部柔光高光与精致内嵌细描边
  trace(ix, iy, iw, ih)
  c.strokeStyle = active ? 'rgba(229,165,152,.78)' : 'rgba(229,186,172,.70)'
  c.lineWidth = 1.05
  c.stroke()
}

// 底部导航简洁治愈图标（暖咖图鉴画框 / 珊瑚粉主页画册书签 / 软萌粉嫩猫爪）。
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

function drawDockYarnBall(c: Ctx, x: number, y: number) {
  c.save()
  c.translate(x, y)
  c.beginPath()
  c.moveTo(8, 6); c.quadraticCurveTo(17, 9, 23, 5)
  c.strokeStyle = 'rgba(222,175,148,.68)'; c.lineWidth = 1.6; c.lineCap = 'round'; c.stroke()
  oval(c, 0, 0, 9.5, 9.5, '#FBE2CE')
  c.beginPath(); c.arc(0, 0, 9.5, 0, Math.PI * 2)
  c.strokeStyle = 'rgba(210,162,138,.72)'; c.lineWidth = 1.2; c.stroke()
  c.save()
  c.beginPath(); c.arc(0, 0, 9.2, 0, Math.PI * 2); c.clip()
  c.strokeStyle = 'rgba(216,166,138,.55)'; c.lineWidth = 1
  for (const dy of [-4, 0, 4]) {
    c.beginPath(); c.ellipse(0, dy, 10, 3.2, -0.35, 0, Math.PI * 2); c.stroke()
  }
  c.restore()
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
  if (!img) {
    icon(c, 'paw', r.x + r.w / 2, r.y + r.h / 2, 24, '#CDB8C6')
    c.restore()
    return
  }
  const scale = Math.max(r.w / img.width, r.h / img.height)
  const sw = r.w / scale
  const sh = r.h / scale
  c.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, r.x, r.y, r.w, r.h)
  c.restore()
}

export class HomeMapScene {
  section: 'map' | 'album' = 'map'
  albumPage = 1
  cats = false
  artwork?: Level
  panel?: Panel
  message = ''
  pendingLevel?: number

  // 树枝猫爬架连续竖向滚动状态（scrollY = 0 对应第 1 关在最底部，增大 scrollY 向上攀升至第 100 关）。
  scrollY = 0
  viewportH = 844
  private velocity = 0
  private lastStepAt = 0
  private smoothTarget?: { from: number; to: number; start: number; duration: number }
  private userScrolled = false

  constructor(readonly save: Save) {
    this.locate(save.unlockedLevel, this.viewportH)
  }

  private viewBottom(h: number) {
    return h - MAP_NAV_H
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

  fling(velocity: number) {
    if (Math.abs(velocity) < 60) {
      this.velocity = 0
      return
    }
    this.userScrolled = true
    this.smoothTarget = undefined
    this.velocity = Math.max(-2200, Math.min(2200, velocity))
    this.lastStepAt = 0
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

  get isScrolling(): boolean {
    return Math.abs(this.velocity) >= 12 || this.smoothTarget !== undefined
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
    if (Math.abs(this.velocity) >= 12) {
      if (!this.lastStepAt) {
        this.lastStepAt = now
        return true
      }
      const dt = Math.min(0.06, Math.max(0, (now - this.lastStepAt) / 1000))
      this.lastStepAt = now
      const next = this.scrollY + this.velocity * dt
      const clamped = this.clampScroll(next, h)
      this.scrollY = clamped
      if (clamped !== next) {
        this.velocity = 0
      } else {
        this.velocity *= Math.exp(-dt * 5.8)
        if (Math.abs(this.velocity) < 12) this.velocity = 0
      }
      return Math.abs(this.scrollY - prev) > 0.05 || Math.abs(this.velocity) >= 12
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
      const start = (this.albumPage - 1) * 6
      return levels.slice(start, start + 6)
    }
    const h = this.viewportH
    const topY = MAP_VIEW_TOP - 80
    const botY = this.viewBottom(h) + 80
    const list: Level[] = []
    for (let i = 0; i < levels.length; i++) {
      const y = this.levelCardY(i, h)
      if (y + CARD_H >= topY && y <= botY) list.push(levels[i])
    }
    return list
  }

  turn(delta: number) {
    if (this.section === 'album') {
      this.albumPage = Math.max(1, Math.min(pages(6), this.albumPage + delta))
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
      { action: 'welfare', title: '福利礼包', x: 322, y: 56 }
    ] as const
  }

  private panelButtons(h: number, now: number) {
    const buttons: { action: string; title: string; r: Rect; enabled: boolean; tone: 'mint' | 'peach' | 'sky' | 'taro' }[] = []
    const add = (action: string, title: string, y: number, enabled = true, tone: 'mint' | 'peach' | 'sky' | 'taro' = 'mint') =>
      buttons.push({ action, title, r: { x: 52, y: h / 2 + y, w: 286, h: 40 }, enabled, tone })
    const room = this.save.stamina.hearts < MAX_HEARTS
    const quota = this.save.daily.shopAdCount < 3
    if (this.panel === 'settings') {
      add('panel-close', '完成设置', 86, true, 'peach')
      return buttons
    }
    if (this.panel === 'checkIn') {
      const ready = canCheckIn(this.save, todayKey(now))
      add('claim-checkIn', ready ? '领取今日奖励' : this.save.checkIn.claimedDays === 7 ? '七日奖励已领完' : '今日已领取', 76, ready, 'peach')
    } else if (this.panel === 'welfare') {
      add('shop-ad', '🎬 看广告领 +30 鱼干', 10, quota, 'peach')
      add('heart-ad', '🎬 看广告恢复 +1 爱心', 62, quota && room, 'mint')
    } else if (this.panel === 'stamina') {
      if (this.pendingLevel && this.save.stamina.hearts > 0) add('pending-start', '进入关卡', 68, true, 'peach')
      else add(this.pendingLevel ? 'entry-heart-ad' : 'heart-ad', '🎬 看广告恢复 +1 爱心', 68, room && (!!this.pendingLevel || quota), 'mint')
    } else {
      add('panel-close', '知道啦', 68, true, 'sky')
    }
    return buttons
  }

  actionAt(p: Point, h: number, now: number): string | undefined {
    this.viewportH = h
    if (this.panel) {
      if (inside(p, { x: 306, y: h / 2 - 146, w: 44, h: 44 })) return 'panel-close'
      if (this.panel === 'settings') {
        if (inside(p, homeMusicSwitch(h))) return 'toggle-music'
        if (inside(p, homeSfxSwitch(h))) return 'toggle-sfx'
      }
      return this.panelButtons(h, now).find(b => b.enabled && inside(p, b.r))?.action
    }
    if (this.artwork) return 'art-close'
    if (p.y >= h - MAP_NAV_H && p.y <= h && p.x >= 0 && p.x < 390) return navigation[Math.floor(p.x / 130)]

    const album = this.section === 'album'
    if (album) {
      // 图鉴页面顶部不显示也不响应设置、精力、金币。
      if (inside(p, tab(false))) return 'art-tab'
      if (inside(p, tab(true))) return 'cat-tab'
      if (this.cats) {
        const i = breeds.findIndex((_, idx) => inside(p, catRow(idx, h)))
        return i < 0 ? undefined : 'breed-home-' + breeds[i].id
      }
      const page = this.albumPage
      const total = pages(6)
      if (inside(p, fastPager(false, h)) && page > 1) return 'page-prev-5'
      if (inside(p, pager(false, h)) && page > 1) return 'page-prev'
      if (inside(p, pager(true, h)) && page < total) return 'page-next'
      if (inside(p, fastPager(true, h)) && page < total) return 'page-next-5'
      const level = this.visibleLevels.find((_, i) => inside(p, albumCard(i, h)))
      if (level) return 'art-' + level.id
      return
    }

    // 首页地图顶部栏：左设置齿轮按钮 + 精力胶囊。
    if (inside(p, settingsBtn)) return 'home-settings'
    if (inside(p, stamina)) return 'stamina'

    // 地图模式：先检查悬浮快捷入口与定位胶囊，再在裁剪可视区内命中树枝关卡卡。
    const quick = this.shortcuts().find(q => inside(p, { x: q.x, y: q.y, w: 58, h: 52 }))
    if (quick) return quick.action
    if (this.showLocatePill(h) && inside(p, locatePillRect(h))) return 'locate-current'
    if (p.y < MAP_VIEW_TOP || p.y > this.viewBottom(h)) return
    for (const level of this.visibleLevels) {
      if (inside(p, this.levelCardRect(level.id - 1, h))) return 'level-' + level.id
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

    // 柔和半透奶白淡粉外框 + 粉色细描边 #EBA8B8
    c.save()
    c.shadowColor = 'rgba(222,150,174,.22)'
    c.shadowBlur = 8
    c.shadowOffsetY = 2
    box(c, frame.x, frame.y, frame.w, frame.h, 22, enamel(c, frame.y, frame.h, 'rgba(255,253,255,.92)', 'rgba(253,236,243,.90)'), '#EBA8B8', 1.6)
    c.restore()
    innerHighlight(c, frame, 22, 2.2)

    // 边框内隐约小猫爪装饰底纹
    icon(c, 'paw', frame.x + 169, frame.y + 10, 8.5, 'rgba(235,168,184,.28)')
    icon(c, 'paw', frame.x + 51, frame.y + 41, 8.5, 'rgba(235,168,184,.26)')

    // 1) 左猫耳香芋设置齿轮按钮（热区 {x:12, y:8, w:36, h:36} 保持不变）
    raised(c, settingsBtn, 18, '#F6EAFD', '#DFC4EC', '#B692CC', 2)
    innerHighlight(c, settingsBtn, 18, 2.2)
    icon(c, 'gear', settingsBtn.x + settingsBtn.w / 2, settingsBtn.y + settingsBtn.h / 2, 18.5, macaron.white)
    oval(c, settingsBtn.x + settingsBtn.w / 2, settingsBtn.y + settingsBtn.h / 2, 2.6, 2.6, '#B895CF')

    // 2) 精力/爱心胶囊在前（热区 {x:54, y:9, w:112, h:34} 保持不变）
    raised(c, stamina, 17, '#FFF9FB', '#FCE3EC', '#E59BB0', 2)
    innerHighlight(c, stamina, 17, 2)
    heart(c, stamina.x + 19, stamina.y + 18, 12.5, macaron.coral)
    label(c, String(this.save.stamina.hearts), stamina.x + 19, stamina.y + 17, 13, macaron.white, true, 'center')
    label(c, formatHeartCountdown(this.save.stamina, now), stamina.x + 71, stamina.y + 17.5, 13, macaron.ink, true, 'center', 70)

    // 3) 金钱/小鱼干胶囊在后（热区 {x:172, y:9, w:78, h:34} 保持不变）
    raised(c, coinsPill, 17, macaron.lemonLight, macaron.lemon, '#D6B768', 2)
    innerHighlight(c, coinsPill, 17, 2)
    oval(c, coinsPill.x + 18, coinsPill.y + 17, 10.5, 10.5, '#F5C45D')
    icon(c, 'fish', coinsPill.x + 18, coinsPill.y + 17, 15, macaron.ink)
    label(c, String(this.save.coins), coinsPill.x + 51, coinsPill.y + 17.5, 14, macaron.ink, true, 'center', 44)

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

  private drawTreeMap(c: Ctx, h: number, now: number, images: ReadonlyMap<string, HTMLImageElement>) {
    const viewBottom = this.viewBottom(h)
    const viewH = viewBottom - MAP_VIEW_TOP

    // 严格裁剪在顶栏与底栏之间，滚动卡片与小猫绝不遮挡顶栏 HUD 和底部导航栏。
    c.save()
    c.beginPath()
    c.rect(0, MAP_VIEW_TOP, 390, viewH)
    c.clip()

    // 0) 树干表面丰富细节：压花随机小猫爪、压花暖桃小爱心与斜绕树干的暖金小灯带（1:1 严格随卷轴滚动）
    const tile0BottomY = this.tile0BottomBase(h) + this.scrollY
    const minTile = Math.floor((tile0BottomY - viewBottom) / TREE_TILE_H) - 1
    const maxTile = Math.ceil((tile0BottomY - MAP_VIEW_TOP) / TREE_TILE_H)
    for (let k = minTile; k <= maxTile; k++) {
      const tileTop = tile0BottomY - (k + 1) * TREE_TILE_H
      for (let b = 0; b < TRUNK_BAYS.length; b++) {
        const bay = TRUNK_BAYS[b]
        const seed = Math.abs(k * 7 + b * 3 + 5)
        const wy0 = tileTop + bay.wrapY0 * TREE_TILE_H
        const wy1 = tileTop + bay.wrapY1 * TREE_TILE_H
        if (wy1 < MAP_VIEW_TOP - 30 || wy0 > viewBottom + 30) continue

        const pawY = tileTop + bay.pawY * TREE_TILE_H
        const pawScale = 0.72 + ((seed * 13) % 9) * 0.048 // 0.72..1.10 随机错落
        const pawTilt = (((seed * 17) % 9) - 4) * 0.05
        drawTrunkEmbossedPaw(c, bay.cx + (((seed % 3) - 1) * 1.4), pawY, pawScale, pawTilt)

        const heartY = tileTop + bay.heartY * TREE_TILE_H
        const heartScale = 0.80 + ((seed * 11) % 8) * 0.045 // 0.80..1.12 随机错落
        const heartTilt = (((seed * 23) % 7) - 3) * 0.055
        drawTrunkEmbossedHeart(c, bay.cx + ((((seed + 1) % 3) - 1) * 1.4), heartY, heartScale, heartTilt, seed % 2 === 0)

        const dir: 1 | -1 = (k + b) % 2 === 0 ? 1 : -1
        drawTrunkFairyWrap(c, bay.cx, wy0, wy1, bay.halfW, dir, now, seed)
      }
    }

    // 关卡卡片与 3 张手绘水彩小猫精灵（直接精准停靠在一幅整体无缝手绘水彩大树的枝桠上，零生硬矢量线条）
    const catLounging = images.get(HOME_CAT_IMAGES[0])
    const catSitting = images.get(HOME_CAT_IMAGES[1])
    const catStepping = images.get(HOME_CAT_IMAGES[2])

    for (const l of this.visibleLevels) {
      const i = l.id - 1
      const r = this.levelCardRect(i, h)
      if (r.y + r.h < MAP_VIEW_TOP - 90 || r.y > viewBottom + 90) continue

      const tileIdx = Math.floor(i / 4)
      const slot = BRANCH_SLOTS[i % 4]
      const tileTop = this.tile0BottomBase(h) + this.scrollY - (tileIdx + 1) * TREE_TILE_H
      const right = i % 2 === 1

      // 1) 挂在每根手绘树枝下方的随风摆动暖金灯带（1:1 严格锁死枝桠，随风波浪轻摇）
      drawSwayingGarland(
        c,
        slot.gx0,
        tileTop + slot.gy0Ratio * TREE_TILE_H,
        slot.gx1,
        tileTop + slot.gy1Ratio * TREE_TILE_H,
        now,
        i
      )

      // 2) 位于每个树枝与树干交接处的随机错落大小猫耳猫爪徽章（1:1 锁定枝干分叉口）
      const pawRadius = JUNCTION_PAW_RADII[(i * 3 + Math.floor(i / 4)) % JUNCTION_PAW_RADII.length]
      const pawTilt = (right ? 0.08 : -0.08) + (((i * 19 + 5) % 7) - 3) * 0.025
      drawJunctionPawMedallion(c, slot.jx, tileTop + slot.jyRatio * TREE_TILE_H, pawRadius, pawTilt)

      const done = this.save.completedLevels.includes(l.id)
      const current = !done && l.id === this.save.unlockedLevel
      const locked = l.id > this.save.unlockedLevel

      // 卡片底部轻柔贴枝阴影，让卡片自然坐落在手绘水彩枝桠上
      oval(c, r.x + r.w / 2, r.y + r.h + 1.5, r.w * 0.42, 4.2, 'rgba(154,104,98,.16)')

      if (current) {
        c.save()
        c.shadowColor = 'rgba(235,126,162,.44)'
        c.shadowBlur = 14 + 4 * Math.sin(now / 440)
        box(c, r.x - 2, r.y - 2, r.w + 4, r.h + 4, 16, 'rgba(252,202,220,.58)')
        c.restore()
      } else {
        c.save()
        c.shadowColor = 'rgba(156,112,120,.18)'
        c.shadowBlur = 10
        c.shadowOffsetY = 3
        box(c, r.x, r.y, r.w, r.h, 14, 'rgba(255,253,254,.92)')
        c.restore()
      }

      const topCol = current ? '#FFF9FB' : done ? '#FFFDFE' : '#FCF9FE'
      const botCol = current ? '#FDE4EE' : done ? '#FCEFF4' : '#F4EEF8'
      const rimCol = current ? '#E28BA6' : done ? '#DEB3C2' : '#D2C2DC'
      raised(c, r, 14, topCol, botCol, rimCol, 2.4)
      innerHighlight(c, r, 14, 2.2)

      const photo: Rect = { x: r.x + 6, y: r.y + 6, w: r.w - 12, h: r.h - 33 }
      thumbnail(c, images.get(l.image), photo, 9)
      if (locked) {
        box(c, photo.x, photo.y, photo.w, photo.h, 9, 'rgba(248,244,253,.48)')
      }

      // 底部标签：关卡N 胶囊 + 关名
      const base = r.y + r.h - 14
      const pillCol = current ? '#EC7B97' : done ? '#72B585' : '#A996B8'
      box(c, r.x + 6, base - 9, 50, 18, 9, pillCol)
      label(c, '关卡' + l.id, r.x + 31, base + 0.5, 11, macaron.white, true, 'center', 44)
      label(c, l.name, r.x + r.w - 7, base + 0.5, 12.5, locked ? '#8B7D96' : macaron.ink, true, 'right', r.w - 66)

      // 状态徽标：已通关薄荷绿对勾 / 当前关粉桃「当前」胶囊 / 未解锁精致小锁
      if (done) {
        oval(c, r.x + r.w - 14, r.y + 14, 12, 12, macaron.white)
        oval(c, r.x + r.w - 14, r.y + 14, 10, 10, '#72B582')
        icon(c, 'check', r.x + r.w - 14, r.y + 14, 14, macaron.white)
      } else if (current) {
        const tagX = right ? r.x + 8 : r.x + r.w - 46
        box(c, tagX, r.y + 8, 38, 17, 8.5, '#EC7B97', macaron.white, 1.2)
        label(c, '当前', tagX + 19, r.y + 16.5, 10.5, macaron.white, true, 'center')
      } else if (locked) {
        oval(c, r.x + r.w - 16, r.y + 16, 11.5, 11.5, 'rgba(255,252,255,.94)')
        icon(c, 'lock', r.x + r.w - 16, r.y + 16, 15, '#9B87A8')
      }

      // 真实宫崎骏手绘水彩软萌小猫贴图（1:1 精准锁定卡片顶沿与树侧留白）
      if (right) {
        const useLounging = Math.floor(i / 2) % 2 === 1
        if (useLounging) {
          drawWatercolorKitten(c, catLounging, r.x + 8, r.y - 47, 80, 55, false, now, i * 1.1)
        } else {
          drawWatercolorKitten(c, catSitting, r.x + 20, r.y - 68, 55, 76, false, now, i * 1.1)
        }
      } else if (i % 4 === 0) {
        const stepX = 96
        const stepY = r.y - 96
        drawWatercolorKitten(c, catStepping, stepX, stepY, 72, 72, false, now, i * 0.9)
      }
    }

    c.restore()

    // 5) 轻量马卡龙悬浮快捷图标（仅保留「七日签到」与「福利礼包」）
    this.shortcuts().forEach(q => {
      const cx = q.x + 29
      const cy = q.y + 18
      const isCheckIn = q.action === 'checkIn'
      c.save()
      c.shadowColor = 'rgba(182,126,154,.22)'
      c.shadowBlur = 7
      c.shadowOffsetY = 2
      oval(c, cx, cy, 18.5, 18.5, macaron.white)
      c.restore()
      c.beginPath()
      c.arc(cx, cy, 16.5, 0, Math.PI * 2)
      c.fillStyle = enamel(c, cy - 16.5, 33, isCheckIn ? '#F3E8FB' : macaron.lemonLight, isCheckIn ? '#FCDDE8' : macaron.peachLight)
      c.fill()
      c.strokeStyle = isCheckIn ? '#C89ED4' : '#E6A0B0'
      c.lineWidth = 1.4
      c.stroke()

      if (isCheckIn) {
        box(c, cx - 9.5, cy - 9.5, 19, 19, 4, '#FFFDFB', '#9D7B9B', 1.2)
        box(c, cx - 9.5, cy - 9.5, 19, 6, 3, macaron.coralSoft)
        icon(c, 'check', cx, cy + 3, 13, '#5A9B6D')
      } else {
        box(c, cx - 9.5, cy - 3.5, 19, 13, 3, macaron.coralSoft, '#C4645B', 1.2)
        box(c, cx - 11.5, cy - 7, 23, 5, 2.5, macaron.coral)
        box(c, cx - 2, cy - 7, 4, 16.5, 1, macaron.lemonLight)
        oval(c, cx - 3.5, cy - 9.5, 4, 2.4, macaron.starGold)
        oval(c, cx + 3.5, cy - 9.5, 4, 2.4, macaron.starGold)
      }
      box(c, q.x, q.y + 31, 58, 18.5, 9.2, 'rgba(255,252,254,.96)', isCheckIn ? '#D4B0DB' : '#EBA8B8', 1.2)
      label(c, q.title, cx, q.y + 40.5, 11.5, macaron.ink, true, 'center', 54)
      if (isCheckIn && canCheckIn(this.save, todayKey(now))) {
        oval(c, cx + 13, cy - 12, 4.8, 4.8, macaron.white)
        oval(c, cx + 13, cy - 12, 3.4, 3.4, macaron.coral)
      }
    })

    // 6) 滑离当前最高解锁关时显示小巧可爱的「当前关」定位胶囊
    if (this.showLocatePill(h)) {
      const r = locatePillRect(h)
      const target = this.targetScrollFor(this.save.unlockedLevel, h)
      const arrow = target > this.scrollY ? '↑ ' : '↓ '
      raised(c, r, 17, '#FFF7FA', '#FCDCE8', '#E497AE', 2.5)
      innerHighlight(c, r, 17, 2.5)
      icon(c, 'paw', r.x + 17, r.y + r.h / 2, 13, '#EC7B97')
      label(c, arrow + '当前关', r.x + 59, r.y + r.h / 2 + 0.5, 13, macaron.ink, true, 'center', 68)
    }
  }

  private drawAlbum(c: Ctx, h: number, now: number, images: ReadonlyMap<string, HTMLImageElement>) {
    macaronButton(c, tab(false), '画作图鉴', !this.cats, 'peach')
    macaronButton(c, tab(true), '猫咪图鉴', this.cats, 'taro')

    if (this.cats) {
      breeds.forEach((b, i) => {
        const r = catRow(i, h)
        const cy = r.y + r.h / 2
        const cat = this.save.cats.find(item => item.breed === b.id)
        raised(c, r, 15, '#FFFDFB', cat ? macaron.mintLight : macaron.peachLight, cat ? '#92BE9B' : '#DFB4BF', 2.5)
        innerHighlight(c, r, 15, 2.5)
        catFace(c, b, 62, cy, 0.38, now)
        label(c, b.title, 99, cy - 10, 17, macaron.ink, true)
        label(c, cat ? cat.name + ' · 亲密 Lv.' + affectionProgress(cat.affection).level : '尚未领养', 99, cy + 12, 13, macaron.inkSoft)
        label(c, cat ? '去猫窝 ›' : '去领养 ›', 338, cy, 14, cat ? '#457F59' : '#B95F66', true, 'right')
      })
      return
    }

    this.visibleLevels.forEach((l, i) => {
      const r = albumCard(i, h)
      const done = this.save.completedLevels.includes(l.id)
      const locked = !done
      raised(c, r, 13, '#FFFDFB', done ? '#FBEFF3' : '#EFE9F4', done ? '#D6B1C2' : '#C8BCD2', 2.5)
      innerHighlight(c, r, 13, 2.5)
      const photo: Rect = { x: r.x + 6, y: r.y + 6, w: r.w - 12, h: r.h - 34 }
      thumbnail(c, images.get(l.image), photo, 8)
      if (locked) box(c, photo.x, photo.y, photo.w, photo.h, 8, 'rgba(246,240,250,.60)')
      const base = r.y + r.h - 14
      box(c, r.x + 7, base - 9, 54, 18, 9, done ? '#6DA97D' : '#9B89A8')
      label(c, '关卡' + l.id, r.x + 34, base + 0.5, 11.5, macaron.white, true, 'center', 48)
      label(c, l.name, r.x + r.w - 8, base + 0.5, 13, locked ? '#887A92' : macaron.ink, true, 'right', r.w - 74)
      if (locked) {
        oval(c, r.x + r.w - 16, r.y + 16, 11.5, 11.5, 'rgba(255,252,255,.90)')
        icon(c, 'lock', r.x + r.w - 16, r.y + 16, 15, '#9B87A8')
      }
    })

    const page = this.albumPage
    const total = pages(6)
    macaronButton(c, fastPager(false, h), '«5', page > 1, 'sky')
    macaronButton(c, pager(false, h), '上一页', page > 1, 'sky')
    macaronButton(c, pager(true, h), '下一页', page < total, 'sky')
    macaronButton(c, fastPager(true, h), '5»', page < total, 'sky')
    label(c, page + ' / ' + total, 195, h - 98, 16, macaron.ink, true, 'center', 86)
  }

  private drawBottomNav(c: Ctx, h: number, bounds: Rect) {
    const navTop = h - MAP_NAV_H
    // 抬高后的粉桃奶油底托：顶沿在 h - 74，两侧轻轻上扬，底部留足 26px 展示毛线球与小猫爪印（严格对标参考图）
    const shelfY = h - 74
    const leftX = Math.min(0, bounds.x)
    const rightX = Math.max(390, bounds.x + bounds.w)

    c.save()
    c.beginPath()
    c.moveTo(leftX, shelfY - 6)
    c.quadraticCurveTo(22, shelfY + 1, 56, shelfY)
    c.lineTo(334, shelfY)
    c.quadraticCurveTo(368, shelfY + 1, rightX, shelfY - 6)
    c.lineTo(rightX, bounds.y + bounds.h)
    c.lineTo(leftX, bounds.y + bounds.h)
    c.closePath()
    const dockGrad = c.createLinearGradient(0, shelfY - 6, 0, h)
    dockGrad.addColorStop(0, 'rgba(255,239,240,.94)')
    dockGrad.addColorStop(.55, 'rgba(255,227,230,.97)')
    dockGrad.addColorStop(1, 'rgba(253,217,223,.99)')
    c.fillStyle = dockGrad
    c.fill()
    // 顶部柔和白光丝边 + 淡桃粉细边线
    c.beginPath()
    c.moveTo(leftX, shelfY - 6)
    c.quadraticCurveTo(22, shelfY + 1, 56, shelfY)
    c.lineTo(334, shelfY)
    c.quadraticCurveTo(368, shelfY + 1, rightX, shelfY - 6)
    c.strokeStyle = 'rgba(255,255,255,.94)'
    c.lineWidth = 2.6
    c.stroke()
    c.strokeStyle = 'rgba(229,182,175,.55)'
    c.lineWidth = 1.0
    c.stroke()
    c.restore()

    // 底栏下方留白区的装饰周边：左下暖奶毛线球 + 居中对称双淡桃猫爪 + 两侧小星光
    drawDockYarnBall(c, 26, h - 13)
    drawSoftDockPaw(c, 117, h - 13, 1.08, -0.08)
    drawSoftDockPaw(c, 273, h - 13, 1.08, 0.08)
    sparkle(c, 10, h - 25, 4.2, 'rgba(255,244,210,.92)')
    sparkle(c, 379, h - 15, 4.6, 'rgba(255,244,210,.92)')
    oval(c, 355, h - 24, 2.2, 2.2, 'rgba(255,255,255,.78)')

    // 三枚抬高后的立体双层香槟奶油按钮（耳尖探出底托顶沿，底部高于屏底 26px，热区保持 0..130 / 130..260 / 260..390）
    const baseRects: readonly Rect[] = [
      { x: 18, y: navTop + 2, w: 96, h: 64 },
      { x: 136, y: navTop + 1, w: 118, h: 64 },
      { x: 276, y: navTop + 2, w: 96, h: 64 }
    ]
    const titles = ['图鉴', '主页', '猫窝'] as const
    navigation.forEach((name, i) => {
      const active = name === this.section
      const base = baseRects[i]
      const r: Rect = active ? { x: base.x, y: base.y - 2, w: base.w, h: base.h } : base
      drawCatEarNavButton(c, r, i !== 1, active)
      const cx = r.x + r.w / 2
      drawNavCatIcon(c, name, cx, r.y + (i === 1 ? 26 : 25.5), active)
      label(c, titles[i], cx, r.y + (i === 1 ? 47.5 : 46.5), i === 1 ? 15 : 14.5, active ? '#6F3D49' : '#71515B', true, 'center')
    })
  }

  draw(c: Ctx, h: number, bounds: Rect, now: number, images: ReadonlyMap<string, HTMLImageElement>) {
    this.viewportH = h
    const isAlbum = this.section === 'album'
    drawFallbackSky(c, bounds, h, isAlbum)

    if (isAlbum) {
      drawAmbientDrift(c, h, now, 0, false)
      this.drawAlbum(c, h, now, images)
    } else {
      const homeBg = images.get(HOME_BG_IMAGE)
      const hasHomeBg = !!(homeBg && homeBg.width > 0 && homeBg.height > 0)
      if (hasHomeBg) {
        drawUnifiedTreeScroll(c, homeBg, bounds, this.tile0BottomBase(h) + this.scrollY)
      }
      drawAmbientDrift(c, h, now, this.scrollY, hasHomeBg)
      this.drawTreeMap(c, h, now, images)
      this.drawTopHud(c, now)
    }

    this.drawBottomNav(c, h, bounds)

    if (this.artwork) {
      const l = this.artwork
      const img = images.get(l.image)
      const bg = c.createLinearGradient(bounds.x, bounds.y, bounds.x, bounds.y + bounds.h)
      bg.addColorStop(0, '#FFF8F4')
      bg.addColorStop(0.5, macaron.peachLight)
      bg.addColorStop(1, macaron.taroLight)
      c.fillStyle = bg
      c.fillRect(bounds.x, bounds.y, bounds.w, bounds.h)
      label(c, l.name, 195, 34, 21, macaron.ink, true, 'center')
      if (img) {
        const scale = Math.min(340 / img.width, (h - 138) / img.height)
        const w = img.width * scale
        const height = img.height * scale
        const r = { x: (390 - w) / 2, y: (h - height) / 2, w, h: height }
        c.save()
        c.shadowColor = 'rgba(88,63,75,.28)'
        c.shadowBlur = 18
        c.shadowOffsetY = 7
        box(c, r.x, r.y, w, height, 12, '#FFFFFF')
        c.restore()
        c.save()
        box(c, r.x, r.y, w, height, 12, '')
        c.clip()
        c.drawImage(img, r.x, r.y, w, height)
        c.restore()
        box(c, r.x, r.y, w, height, 12, '', 'rgba(255,255,255,.72)', 1.4)
      }
      label(c, '轻点返回图鉴', 195, h - 30, 15, macaron.inkSoft, false, 'center')
    }
  }

  drawPanel(c: Ctx, h: number, bounds: Rect, now: number) {
    const y = h / 2
    const s = this.save
    const panel = this.panel
    c.fillStyle = 'rgba(76,56,88,.54)'
    c.fillRect(bounds.x, bounds.y, bounds.w, bounds.h)

    if (panel === 'settings') {
      const cardRect: Rect = { x: 27, y: y - 148, w: 336, h: 300 }
      // 马卡龙猫耳设置卡片 + 探头小猫与双肉垫
      for (const side of [-1, 1]) {
        c.save()
        c.translate(195 + side * 98, cardRect.y + 4)
        c.beginPath()
        c.moveTo(-22, 12); c.quadraticCurveTo(side * 6, -24, 22, 12); c.closePath()
        c.fillStyle = macaron.peachLight; c.fill()
        c.strokeStyle = '#D8B0C0'; c.lineWidth = 1.6; c.stroke()
        c.beginPath()
        c.moveTo(-12, 9); c.quadraticCurveTo(side * 4, -12, 12, 9); c.closePath()
        c.fillStyle = macaron.peach; c.fill()
        c.restore()
      }
      c.save()
      c.shadowColor = 'rgba(78,56,92,.24)'
      c.shadowBlur = 18; c.shadowOffsetY = 8
      box(c, cardRect.x, cardRect.y, cardRect.w, cardRect.h, 24, '#FFF9F5')
      c.restore()
      c.save()
      box(c, cardRect.x, cardRect.y, cardRect.w, cardRect.h, 24, '')
      c.clip()
      const cardGrad = c.createLinearGradient(cardRect.x, cardRect.y, cardRect.x, cardRect.y + cardRect.h)
      cardGrad.addColorStop(0, macaron.peachLight)
      cardGrad.addColorStop(0.42, '#FFFBF8')
      cardGrad.addColorStop(0.75, macaron.taroLight)
      cardGrad.addColorStop(1, macaron.skyLight)
      c.fillStyle = cardGrad
      c.fillRect(cardRect.x, cardRect.y, cardRect.w, cardRect.h)
      drawBloom(c, cardRect.x + 48, cardRect.y + 52, 90, macaron.rose, 0.44)
      drawBloom(c, cardRect.x + cardRect.w - 40, cardRect.y + cardRect.h - 40, 100, macaron.mint, 0.42)
      c.restore()
      box(c, cardRect.x, cardRect.y, cardRect.w, cardRect.h, 24, '', '#D8B0C0', 1.8)
      innerHighlight(c, cardRect, 24, 3)

      catFace(c, breeds[0], 195, cardRect.y - 4, 0.40, now)
      drawMiniPaw(c, 168, cardRect.y + 11)
      drawMiniPaw(c, 222, cardRect.y + 11)

      const titlePill: Rect = { x: 118, y: cardRect.y + 28, w: 154, h: 34 }
      const pillGrad = c.createLinearGradient(titlePill.x, titlePill.y, titlePill.x + titlePill.w, titlePill.y)
      pillGrad.addColorStop(0, macaron.rose)
      pillGrad.addColorStop(0.5, macaron.peachLight)
      pillGrad.addColorStop(1, macaron.taroLight)
      box(c, titlePill.x, titlePill.y, titlePill.w, titlePill.h, 17, pillGrad, '#DDA2B2', 1.3)
      label(c, '游戏设置', 195, titlePill.y + 17.5, 19, macaron.ink, true, 'center')
      icon(c, 'close', 328, y - 124, 18, macaron.inkSoft)

      const mSw = homeMusicSwitch(h)
      const sSw = homeSfxSwitch(h)
      // 音乐行
      box(c, 58, mSw.y - 10, 274, 60, 18, 'rgba(255,255,255,.80)', '#EAD6E2', 1.3)
      oval(c, 92, mSw.y + 20, 18, 18, macaron.peachLight)
      icon(c, 'music', 92, mSw.y + 20, 20, macaron.ink)
      label(c, '音乐', 148, mSw.y + 20.5, 19, macaron.ink, true, 'center')
      drawPawSwitch(c, mSw, !s.musicMuted)

      // 音效行
      box(c, 58, sSw.y - 10, 274, 60, 18, 'rgba(255,255,255,.80)', '#D8E5EE', 1.3)
      oval(c, 92, sSw.y + 20, 18, 18, macaron.skyLight)
      icon(c, s.sfxMuted ? 'mute' : 'sound', 92, sSw.y + 20, 20, macaron.ink)
      label(c, '音效', 148, sSw.y + 20.5, 19, macaron.ink, true, 'center')
      drawPawSwitch(c, sSw, !s.sfxMuted)

      this.panelButtons(h, now).forEach(b => macaronButton(c, b.r, b.title, b.enabled, b.tone))
      return
    }

    const cardRect: Rect = { x: 27, y: y - 148, w: 336, h: 300 }
    raised(c, cardRect, 22, '#FFF9F5', macaron.taroLight, '#C8A3BA', 5)
    innerHighlight(c, cardRect, 22, 4)

    const title =
      panel === 'checkIn'
        ? '七日签到'
        : panel === 'welfare'
          ? '福利礼包'
          : panel === 'notice'
            ? '小猫来信'
            : this.pendingLevel && !s.stamina.hearts
              ? '爱心不足'
              : '爱心补充'
    label(c, title, 195, y - 118, 23, macaron.ink, true, 'center')
    icon(c, 'close', 328, y - 124, 18, macaron.inkSoft)

    if (panel === 'checkIn') {
      checkInRewards.forEach((reward, i) => {
        const x = 49 + (i % 4) * 74
        const top = y - 87 + Math.floor(i / 4) * 61
        const claimed = i < s.checkIn.claimedDays
        box(c, x, top, 67, 52, 10, claimed ? macaron.mintLight : '#FFFDFB', claimed ? '#85B988' : '#DFC2D0', 1.2)
        label(c, (claimed ? '✓ ' : '') + '第' + (i + 1) + '天', x + 33, top + 15, 12, claimed ? '#3B6E4A' : macaron.inkSoft, true, 'center')
        label(c, reward.label, x + 33, top + 36, 13, macaron.ink, true, 'center')
      })
    } else if (panel === 'stamina') {
      heart(c, 195, y - 57, 23, macaron.coral)
      label(c, String(s.stamina.hearts), 195, y - 58, 19, macaron.white, true, 'center')
      label(c, '每 2 小时恢复 1 颗，上限 5 颗', 195, y - 13, 16, macaron.ink, true, 'center')
      label(c, '恢复计时 · ' + formatHeartCountdown(s.stamina, now), 195, y + 17, 15, macaron.inkSoft, false, 'center')
    } else if (panel === 'welfare') {
      label(c, '今日可领 ' + (3 - s.daily.shopAdCount) + ' / 3 次', 195, y - 59, 18, '#3B6E4A', true, 'center')
      label(c, '与猫窝小店共享每日次数', 195, y - 29, 14, macaron.inkSoft, false, 'center')
    }
    const message = this.message || (panel === 'stamina' && !this.pendingLevel && s.daily.shopAdCount >= 3 ? '今日广告次数已用完' : '')
    if (message) label(c, message, 195, panel === 'notice' ? y : y + (panel === 'welfare' ? 126 : 49), 15, macaron.ink, true, 'center', 294)
    this.panelButtons(h, now).forEach(b => macaronButton(c, b.r, b.title, b.enabled, b.tone))
  }
}
