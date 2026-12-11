import { canAdoptFree, currentCat, DOLLHOUSE_FLOORS, floorRoom } from '../core/catCare'
import type { Cat, Point, RoomSlot, Save } from '../core/types'
import { breeds, floorTheme, items, type Item } from '../data/cats'
import { catBodyPose, catFace, drawCat, hitTestCat, isQuadrupedPose, itemArt, motionDuration, STATUS_MOTION_MS, type CatMotion } from './catArt'
import { drawMiniCatEars, drawQuickActionBtn, drawRibbonToast, drawSpeechBubble, drawStatPopBubble, type BubbleMood } from './catBubbles'
import { box, guideHand, heart, icon, inside, label, oval, roundedPath, sparkle, spotlight, type Ctx, type Rect } from './drawUtils'
import { enamel, raised } from './storybook'
import { CatRoam, depthScale, ease, mix, type RoamStage, type RoomSpot } from './catRoam'
import { CatTowerRoam } from './catTowerRoam'
import { roomArt, wallMotif } from './roomArt'
import { macaron, theme as t } from './theme'

export type HomeViewMode = 'overview' | 'floor'
export type PanelMode = 'none' | 'decor' | 'interact'
export type InteractTab = 'snack' | 'toy' | 'wearable'
export type DecorFilter = 'all' | 'owned' | 'unowned'
export type QuickTrayMode = 'none' | 'feed' | 'play'
export type TreehouseAsset = 'house-bg' | 'room-1f' | 'room-2f' | 'room-3f' | 'room-4f'

export interface CatStatusReaction {
  motion: CatMotion
  moodTheme: BubbleMood
  line: string
  subText?: string
  needsFeed: boolean
  needsPlay: boolean
  usedToggle: boolean
}

export function resolveCatStatusReaction(cat: Cat, toggleCount = 0): CatStatusReaction {
  const hungry = cat.hunger <= 60
  const emo = cat.mood <= 60
  const needsFeed = cat.hunger < 100
  const needsPlay = cat.mood < 100
  if (hungry) {
    return {
      motion: 'hungry',
      moodTheme: 'hungry',
      line: '主人，我太饿啦~',
      subText: emo ? '肚子咕噜噜，也想主人陪我玩~' : '肚子咕噜噜，想吃小零食~',
      needsFeed,
      needsPlay,
      usedToggle: false
    }
  }
  if (emo) {
    return {
      motion: 'coax',
      moodTheme: 'emo',
      line: '主人，我 emo 了，陪我玩会吧~',
      subText: '蹭蹭主人，快来逗逗我呀~',
      needsFeed,
      needsPlay,
      usedToggle: false
    }
  }
  if (toggleCount % 2 === 0) {
    return {
      motion: 'roll',
      moodTheme: 'happy',
      line: '主人，我今天很开心~',
      subText: '肚肚饱饱的，打个滚给你看！',
      needsFeed,
      needsPlay,
      usedToggle: true
    }
  }
  return {
    motion: 'happy',
    moodTheme: 'happy',
    line: '主人，我很饱~',
    subText: '今天超级开心，原地蹦蹦跳！',
    needsFeed,
    needsPlay,
    usedToggle: true
  }
}

export const TREEHOUSE_ASSETS: ReadonlyArray<{ id: TreehouseAsset; path: string }> = [
  { id: 'house-bg', path: 'cats/cat-house-4f-bg.jpg' },
  { id: 'room-1f', path: 'cats/sub/room-1f.jpg' },
  { id: 'room-2f', path: 'cats/sub/room-2f.jpg' },
  { id: 'room-3f', path: 'cats/sub/room-3f.jpg' },
  { id: 'room-4f', path: 'cats/sub/room-4f.jpg' }
]

const FLOOR_ROOM_ASSETS: readonly TreehouseAsset[] = ['room-1f', 'room-2f', 'room-3f', 'room-4f']

const treehouseImages = new Map<TreehouseAsset, HTMLImageElement>()

export function setTreehouseAsset(id: TreehouseAsset, img: HTMLImageElement) {
  treehouseImages.set(id, img)
}
export function getTreehouseAsset(id: TreehouseAsset): HTMLImageElement | undefined {
  const img = treehouseImages.get(id)
  if (!img) return undefined
  const w = img.naturalWidth || img.width || 0
  const h = img.naturalHeight || img.height || 0
  if (id === 'house-bg') {
    // 真实 9:16 竖版四层小屋背景图（720×1280）；排除单测 540×960 假图。
    return w >= 600 && h >= 1000 ? img : undefined
  }
  // 真实宽幅楼层室内背景图（1152×720 或 720×720）；排除单测 540×960 竖版假图。
  return w >= 500 && h >= 500 && w >= h * 0.92 ? img : undefined
}
export function clearTreehouseAssets() {
  treehouseImages.clear()
}

const INTERACT_TABS: ReadonlyArray<{
  kind: InteractTab
  title: string
  top: string
  bottom: string
  rim: string
}> = [
  { kind: 'snack', title: '喂食', top: macaron.peachLight, bottom: macaron.peach, rim: '#D69084' },
  { kind: 'toy', title: '逗猫', top: macaron.mintLight, bottom: macaron.mint, rim: '#7BAE76' },
  { kind: 'wearable', title: '穿搭', top: '#FFE5EC', bottom: macaron.rose, rim: '#D28B9F' }
]

const DECOR_FILTERS: ReadonlyArray<{ id: DecorFilter; title: string }> = [
  { id: 'all', title: '全部' },
  { id: 'owned', title: '已拥有' },
  { id: 'unowned', title: '可购买' }
]

// 顶部轻盈图标优先胶囊栏（左右对称 10px 留白，回主页/回全景纯图标零文字堆砌）
const backBtn: Rect = { x: 10, y: 10, w: 38, h: 34 }
const centerPill: Rect = { x: 56, y: 10, w: 176, h: 34 }
const floorPrevBtn: Rect = { x: 56, y: 10, w: 34, h: 34 }
const floorNextBtn: Rect = { x: 198, y: 10, w: 34, h: 34 }
const coinsPill: Rect = { x: 240, y: 10, w: 94, h: 34 }
const soundBtn: Rect = { x: 342, y: 10, w: 38, h: 34 }
const guideSkip: Rect = { x: 309, y: 10, w: 70, h: 36 }

// 单层非装扮态次行：二合一极简可视化猫咪状态条（头像改名 + 可点击饥饿/开心数值条，零文字冗余）
const catStatusBar: Rect = { x: 10, y: 52, w: 252, h: 34 }
const catNameBtn: Rect = { x: 10, y: 52, w: 106, h: 34 }
const catHungerBtn: Rect = { x: 117, y: 52, w: 72, h: 34 }
const catMoodBtn: Rect = { x: 189, y: 52, w: 73, h: 34 }

// 单层左侧常驻「装扮 / 互动」双入口 + 多猫快速切换；右侧仅保留领养中心与晒猫（全景页清爽无背包！）
const decorBtnRect: Rect = { x: 8, y: 92, w: 58, h: 56 }
const interactBtnRect: Rect = { x: 8, y: 154, w: 58, h: 56 }
const portraitRect = (i: number): Rect => ({ x: 16, y: 218 + i * 44, w: 40, h: 40 })
const adoptionBtnRect: Rect = { x: 322, y: 54, w: 60, h: 54 }
const recordBtnRect = (hasAdoption: boolean): Rect => ({ x: 324, y: hasAdoption ? 114 : 54, w: 56, h: 54 })

// 单层房间底部左侧紧凑镜头缩放条（背包在底部展开时自动上浮至背包左上方，随时缩放视野！）
export const ROOM_ZOOM_MIN = 0.55
export const ROOM_ZOOM_MAX = 1.60
export const ROOM_ZOOM_STEP = 0.20
const zoomOutBtn = (y: number): Rect => ({ x: 10, y, w: 32, h: 30 })
const zoomResetBtn = (y: number): Rect => ({ x: 42, y, w: 48, h: 30 })
const zoomInBtn = (y: number): Rect => ({ x: 90, y, w: 32, h: 30 })

// 全景四层梦幻猫耳树屋（cat-house-4f-bg.jpg）精确楼层区段（归一化 0..1 坐标）
export const OVERVIEW_TOP = 50
const BACKPACK_COLS = 3
const BACKPACK_CARD_H = 92
const BACKPACK_CARD_GAP = 8
const FLOOR_ZONES = [
  // 1F（底楼生活层，楼梯在右）
  { ceilNy: 0.725, backNy: 0.808, walkNy: 0.836, bottomNy: 0.862, stairSide: 'right' as const },
  // 2F（二楼玩耍层，楼梯在左）
  { ceilNy: 0.588, backNy: 0.678, walkNy: 0.702, bottomNy: 0.725, stairSide: 'left' as const },
  // 3F（三楼休息层，楼梯在右）
  { ceilNy: 0.448, backNy: 0.548, walkNy: 0.566, bottomNy: 0.588, stairSide: 'right' as const },
  // 4F（顶楼阁楼观景层，楼梯入口在右）
  { ceilNy: 0.345, backNy: 0.415, walkNy: 0.432, bottomNy: 0.448, stairSide: 'right' as const }
] as const

const guidePages = [
  ['四层主题猫咪小屋', '1F生活、2F玩耍、3F休息、4F观景，', '猫咪会上下楼梯串门，点任意楼层即可进房！'],
  ['左侧装扮与互动', '进房后点左侧「装扮」一键布置本层精美家具，', '点「互动」随时喂零食、逗猫、换可爱穿搭！'],
  ['缩放视野与互动', '进房后可双指或点左下角 +/- 放大缩小视野，', '左右滑动逛房间，点小猫或家具随时亲密互动！']
]

interface SlotAnchor {
  x: number
  y: number
}

interface RoomLayout {
  roomW: number
  wy: number
  wh: number
  windowX: number
  treeX: number
  treeY: number
  treeScale: number
  basketX: number
  basketY: number
  basketScale: number
  slots: Record<RoomSlot, SlotAnchor>
  spots: RoomSpot[]
  tapTargets: Array<{ spot: RoomSpot; rect: Rect; hit?: (wp: Point) => boolean }>
}

const FLOOR_WINDOW_NX = [0.50, 0.67, 0.36, 0.50] as const
const FLOOR_SUN_WINDOWS: readonly (readonly number[])[] = [[0.50], [0.33, 0.67], [0.36], [0.50]]
// 各层原画真实踢脚线比例（1F/4F=0.715，2F=0.722，3F=0.762）；无原画矢量兜底统一使用 0.715 基线。
const FLOOR_BASEBOARD_RATIO = [0.715, 0.722, 0.762, 0.715] as const
// 各层木地板真实梯形透视左右边界（归一化 X，后窄前宽，自动避开立柱、拱门与上下楼木梯）
const FLOOR_TRAPEZOID = [
  { backL: 0.235, backR: 0.705, frontL: 0.075, frontR: 0.925 }, // 1F：避开左侧粉拱门/立柱与右侧木梯
  { backL: 0.245, backR: 0.825, frontL: 0.075, frontR: 0.925 }, // 2F：避开左侧木梯与右侧树干立柱
  { backL: 0.175, backR: 0.715, frontL: 0.075, frontR: 0.925 }, // 3F：避开左侧树干立柱与右侧木梯
  { backL: 0.205, backR: 0.710, frontL: 0.075, frontR: 0.925 }  // 4F：避开左侧立柱与右侧楼梯护栏
] as const

interface StandingDecorSpec {
  baseScale: number
  footOff: number
  shadowRx: number
  shadowRy: number
  shadowDx?: number
  hanging?: boolean
}

function isWallDecor(slot: RoomSlot, name?: string): boolean {
  return slot === 'wallArt' || (slot === 'decor' && name !== '花架绿植')
}

function floorTrapezoidX(floorIndex: number, depth: number, roomW: number, pad = 42): { minX: number; maxX: number } {
  const fIdx = Math.max(0, Math.min(3, floorIndex))
  const t = FLOOR_TRAPEZOID[fIdx]
  const d = Math.max(0, Math.min(1, depth))
  const left = Math.round(roomW * mix(t.backL, t.frontL, d)) + pad
  const right = Math.round(roomW * mix(t.backR, t.frontR, d)) - pad
  if (left > right) {
    const mid = Math.round((left + right) * 0.5)
    return { minX: mid, maxX: mid }
  }
  return { minX: left, maxX: right }
}

function floorDepthRatio(y: number, floor: number, bottom: number): number {
  const span = Math.max(80, bottom - floor)
  return Math.max(0, Math.min(1, (y - floor) / span))
}

function floorDepthScale(y: number, floor: number, bottom: number): number {
  const depth = floorDepthRatio(y, floor, bottom)
  // 真实 2.5D 透视近大远小曲线：靠踢脚线远小 0.80，靠前景近大 1.18
  const curved = depth * (0.85 + 0.15 * depth)
  return mix(0.80, 1.18, curved)
}

function standingDecorSpec(slot: RoomSlot, name: string): StandingDecorSpec {
  if (slot === 'cabinet') {
    if (name === '陶瓷食盆') return { baseScale: 1.05, footOff: 25, shadowRx: 40, shadowRy: 11 }
    if (name === '立式逗猫棒架') return { baseScale: 1.15, footOff: 44, shadowRx: 26, shadowRy: 9.5, shadowDx: 12 }
    return { baseScale: 1.24, footOff: 52, shadowRx: 50, shadowRy: 14 }
  }
  if (slot === 'furniture') {
    if (name === '原木猫爬架') return { baseScale: 1.52, footOff: 64, shadowRx: 54, shadowRy: 15 }
    if (name === '木质猫爬架') return { baseScale: 1.26, footOff: 51, shadowRx: 50, shadowRy: 14 }
    if (name === '观星望远镜') return { baseScale: 1.22, footOff: 50, shadowRx: 36, shadowRy: 12 }
    if (name === '猫粮收纳推车') return { baseScale: 1.22, footOff: 50, shadowRx: 46, shadowRy: 13.5 }
    if (name === '编织吊床') return { baseScale: 1.26, footOff: 58, shadowRx: 48, shadowRy: 12, hanging: true }
    return { baseScale: 1.18, footOff: 56, shadowRx: 44, shadowRy: 11.5, hanging: true }
  }
  if (slot === 'table') {
    if (name === '原木猫咪跑轮') return { baseScale: 1.28, footOff: 52, shadowRx: 46, shadowRy: 13 }
    if (name === '自动饮水机') return { baseScale: 1.04, footOff: 38, shadowRx: 44, shadowRy: 13 }
    if (name === '香薰床头小几') return { baseScale: 1.14, footOff: 47, shadowRx: 38, shadowRy: 12 }
    return { baseScale: 1.14, footOff: 44, shadowRx: 46, shadowRy: 13.5 }
  }
  if (slot === 'lamp') {
    if (name === '星球玻璃夜灯') return { baseScale: 1.06, footOff: 45, shadowRx: 30, shadowRy: 10 }
    if (name === '月亮暖光小夜灯') return { baseScale: 1.26, footOff: 54, shadowRx: 30, shadowRy: 10, shadowDx: -14 }
    if (name === '彩球氛围落地灯') return { baseScale: 1.26, footOff: 54, shadowRx: 28, shadowRy: 9.5 }
    return { baseScale: 1.26, footOff: 54, shadowRx: 34, shadowRy: 11 }
  }
  if (slot === 'decor' && name === '花架绿植') {
    return { baseScale: 0.96, footOff: 40, shadowRx: 38, shadowRy: 11.5 }
  }
  if (slot === 'plant') {
    if (name === '多肉星空花盆') return { baseScale: 1.08, footOff: 43, shadowRx: 34, shadowRy: 11 }
    return { baseScale: 1.08, footOff: 42, shadowRx: 32, shadowRy: 11 }
  }
  if (slot === 'bed') {
    if (name === '毛绒钻钻隧道') return { baseScale: 1.10, footOff: 36, shadowRx: 50, shadowRy: 14.5 }
    return { baseScale: 1.10, footOff: 38, shadowRx: 48, shadowRy: 15 }
  }
  if (name === '毛线球花篮') return { baseScale: 1.06, footOff: 37, shadowRx: 42, shadowRy: 13 }
  if (name === '猫抓板沙发') return { baseScale: 1.06, footOff: 35, shadowRx: 48, shadowRy: 14 }
  return { baseScale: 1.06, footOff: 34, shadowRx: 42, shadowRy: 13 }
}

function decorGroundY(slot: RoomSlot, name: string | undefined, y: number): number {
  if (slot === 'rug' || isWallDecor(slot, name)) return y
  return y + standingDecorSpec(slot, name ?? '').footOff
}

function decorDepthScale(slot: RoomSlot, name: string | undefined, y: number, floor: number, bottom: number): number {
  return floorDepthScale(decorGroundY(slot, name, y), floor, bottom)
}

function rugDimensions(y: number, floor: number, bottom: number) {
  const span = Math.max(80, bottom - floor)
  const d = floorDepthRatio(y, floor, bottom)
  const scale = floorDepthScale(y, floor, bottom)
  // 越靠踢脚线透视压扁越明显，越靠前景越舒展铺平在木地板上
  const perspFlat = mix(0.76, 1.05, d)
  const baseRw = Math.min(176, 112 + span * 0.28)
  const baseRh = Math.min(34, 18 + span * 0.075)
  const rw = baseRw * scale
  const rh = baseRh * scale * perspFlat
  return { rw, rh, scale, halfW: rw, halfH: rh }
}

function solveStandingY(
  slot: RoomSlot,
  name: string | undefined,
  targetFootY: number,
  floor: number,
  bottom: number
): number {
  const spec = standingDecorSpec(slot, name ?? '')
  const clampedFoot = Math.max(floor + 12, Math.min(bottom - 8, Math.round(targetFootY)))
  let y = Math.round(clampedFoot - spec.footOff * floorDepthScale(clampedFoot, floor, bottom))
  for (let i = 0; i < 3; i++) {
    const d = decorDepthScale(slot, name, y, floor, bottom)
    y = Math.round(clampedFoot - spec.footOff * d)
  }
  return y
}

function clampDecorPos(
  slot: RoomSlot,
  name: string | undefined,
  x: number,
  y: number,
  roomW: number,
  h: number,
  floor: number,
  bottom: number,
  floorIndex: number
): SlotAnchor {
  if (isWallDecor(slot, name)) {
    const isCeilingLight = slot === 'decor' && (name === '彩旗吊灯' || name === '暖黄星星灯')
    const minY = isCeilingLight ? Math.max(96, Math.round(h * 0.12)) : Math.max(112, Math.round(h * 0.15))
    const maxY = isCeilingLight ? Math.min(floor - 110, Math.round(h * 0.34)) : Math.max(minY + 40, floor - 52)
    const minX = Math.round(roomW * 0.08)
    const maxX = Math.round(roomW * 0.92)
    return { x: Math.max(minX, Math.min(maxX, Math.round(x))), y: Math.max(minY, Math.min(maxY, Math.round(y))) }
  }
  if (slot === 'rug') {
    const midY = Math.round((floor + bottom) * 0.5)
    let cy = Math.max(floor + 34, Math.min(bottom - 28, Math.round(y)))
    for (let i = 0; i < 3; i++) {
      const { halfH } = rugDimensions(cy, floor, bottom)
      const minY = floor + Math.max(30, Math.ceil(halfH) + 2)
      const maxY = bottom - Math.max(26, Math.ceil(halfH) + 2)
      cy = minY <= maxY ? Math.max(minY, Math.min(maxY, Math.round(y))) : midY
    }
    const { halfW } = rugDimensions(cy, floor, bottom)
    const d = floorDepthRatio(cy, floor, bottom)
    const xPad = Math.max(36, Math.min(74, Math.round(halfW * 0.6)))
    const { minX, maxX } = floorTrapezoidX(floorIndex, d, roomW, xPad)
    return { x: Math.max(minX, Math.min(maxX, Math.round(x))), y: cy }
  }
  // 严格按家具真实底座脚底夹紧于木地板（floor+12 ~ bottom-8），杜绝悬空或穿墙
  const minY = solveStandingY(slot, name, floor + 12, floor, bottom)
  const maxY = Math.max(minY, solveStandingY(slot, name, bottom - 8, floor, bottom))
  const cy = Math.max(minY, Math.min(maxY, Math.round(y)))
  const footY = decorFootY(slot, name ?? '', cy, floor, bottom)
  const footDepth = floorDepthRatio(footY, floor, bottom)
  const { minX, maxX } = floorTrapezoidX(floorIndex, footDepth, roomW, 44)
  return { x: Math.max(minX, Math.min(maxX, Math.round(x))), y: cy }
}

function drawSoftEllipseGradient(
  c: Ctx,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  innerColor: string,
  midColor: string,
  outerColor: string
) {
  if (rx <= 0.5 || ry <= 0.5) return
  c.save()
  c.translate(cx, cy)
  c.scale(rx, ry)
  const g = c.createRadialGradient(0, 0, 0.06, 0, 0, 1)
  g.addColorStop(0, innerColor)
  g.addColorStop(0.58, midColor)
  g.addColorStop(1, outerColor)
  c.beginPath()
  c.arc(0, 0, 1, 0, Math.PI * 2)
  c.fillStyle = g
  c.fill()
  c.restore()
}

function drawGroundedShadow(c: Ctx, x: number, y: number, rx: number, ry: number, lifted = 0) {
  const lift = Math.max(0, lifted)
  const grow = 1 + lift * 0.016
  const diffuseAlpha = Math.max(0.32, 1 - lift * 0.032)
  const coreAlpha = Math.max(0, 1 - lift * 0.065)
  // 1) 外层暖木漫射影：顺窗外暖阳方向微微偏移，柔和融进木地板纹理
  drawSoftEllipseGradient(
    c,
    x + 4 + lift * 0.35,
    y + 2.5 + lift * 0.52,
    rx * 1.26 * grow,
    ry * 1.20 * grow,
    `rgba(104,64,34,${(0.24 * diffuseAlpha).toFixed(3)})`,
    `rgba(116,74,40,${(0.11 * diffuseAlpha).toFixed(3)})`,
    'rgba(116,74,40,0)'
  )
  // 2) 内层深柔核心接触影（AO）：紧贴底座/猫爪接触点，消除 2D 悬空贴纸感
  if (coreAlpha > 0.05) {
    const coreShrink = Math.max(0.75, 1 - lift * 0.012)
    drawSoftEllipseGradient(
      c,
      x + 0.6,
      y + 0.6 + lift * 0.2,
      rx * 0.80 * coreShrink,
      ry * 0.56 * coreShrink,
      `rgba(56,30,14,${(0.38 * coreAlpha).toFixed(3)})`,
      `rgba(68,38,20,${(0.16 * coreAlpha).toFixed(3)})`,
      'rgba(68,38,20,0)'
    )
  }
}

function drawWallShadow(c: Ctx, x: number, y: number, rx: number, ry: number, lifted = 0) {
  const alpha = lifted > 0 ? 0.16 : 0.22
  drawSoftEllipseGradient(
    c,
    x + 4 + lifted * 0.35,
    y + 7 + lifted * 0.55,
    rx * 1.12,
    ry * 1.12,
    `rgba(98,66,42,${alpha.toFixed(3)})`,
    `rgba(108,74,48,${(alpha * 0.45).toFixed(3)})`,
    'rgba(108,74,48,0)'
  )
}

// 1F~4F 全部 10 个槽位固定美学排布表：按真实建筑结构避让楼梯、1F粉拱门与窗玻璃，
// 后排靠墙（lamp/plant/cabinet/furniture/花架绿植）、中景（rug/table/食盆）、前景左右（bed/play）错落有层次，满装 10 槽零遮挡零悬空。
function fixedSlotAnchor(
  fIdx: number,
  slot: RoomSlot,
  name: string | undefined,
  roomW: number,
  h: number,
  floor: number,
  bottom: number
): SlotAnchor {
  if (slot === 'wallpaper') {
    return { x: Math.round(roomW * 0.5), y: Math.round(floor * 0.5) }
  }
  const floorSpan = Math.max(80, bottom - floor)
  const atFloor = (nx: number, depth: number): SlotAnchor => {
    const footY = floor + floorSpan * depth
    const y = slot === 'rug' ? Math.round(footY) : solveStandingY(slot, name, footY, floor, bottom)
    return clampDecorPos(slot, name, Math.round(roomW * nx), y, roomW, h, floor, bottom, fIdx)
  }
  const atWall = (nx: number, ny: number): SlotAnchor =>
    clampDecorPos(slot, name, Math.round(roomW * nx), Math.round(h * ny), roomW, h, floor, bottom, fIdx)

  if (slot === 'rug') {
    const rugSpec = [
      { nx: 0.48, depth: 0.50 }, // 1F：客厅中轴阳光地毯
      { nx: 0.52, depth: 0.50 }, // 2F：双窗正中游乐地毯
      { nx: 0.50, depth: 0.50 }, // 3F：樱花卧室中心地毯
      { nx: 0.50, depth: 0.52 }  // 4F：猫耳大窗月光地毯
    ][fIdx]
    return atFloor(rugSpec.nx, rugSpec.depth)
  }

  if (slot === 'lamp') {
    const lampSpec = [
      { nx: 0.265, depth: 0.12 }, // 1F：左柱旁迎宾玄关暖灯
      { nx: 0.785, depth: 0.12 }, // 2F：右角柱旁氛围落地灯
      { nx: 0.215, depth: 0.14 }, // 3F：左侧木柱旁月亮小夜灯
      { nx: 0.240, depth: 0.14 }  // 4F：左后角星球玻璃夜灯
    ][fIdx]
    return atFloor(lampSpec.nx, lampSpec.depth)
  }

  if (slot === 'plant') {
    const plantSpec = [
      { nx: 0.355, depth: 0.15 }, // 1F：窗帘左侧小盆栽
      { nx: 0.295, depth: 0.14 }, // 2F：左窗下绿植（避让左侧木梯）
      { nx: 0.420, depth: 0.14 }, // 3F：樱花窗右侧垂吊绿萝架
      { nx: 0.360, depth: 0.15 }  // 4F：猫耳窗左弧下多肉星空花盆
    ][fIdx]
    return atFloor(plantSpec.nx, plantSpec.depth)
  }

  if (slot === 'cabinet') {
    if (name === '陶瓷食盆') {
      const bowlSpec = [
        { nx: 0.425, depth: 0.36 },
        { nx: 0.400, depth: 0.36 },
        { nx: 0.450, depth: 0.36 },
        { nx: 0.450, depth: 0.36 }
      ][fIdx]
      return atFloor(bowlSpec.nx, bowlSpec.depth)
    }
    if (name === '立式逗猫棒架') {
      const standSpec = [
        { nx: 0.525, depth: 0.15 },
        { nx: 0.435, depth: 0.16 },
        { nx: 0.530, depth: 0.15 },
        { nx: 0.500, depth: 0.15 }
      ][fIdx]
      return atFloor(standSpec.nx, standSpec.depth)
    }
    const cabSpec = [
      { nx: 0.525, depth: 0.12 }, // 1F：中央阳光窗下喂食柜/小吧台
      { nx: 0.460, depth: 0.12 }, // 2F：双窗正中实墙前原木小书架
      { nx: 0.530, depth: 0.13 }, // 3F：淡紫实墙前助眠留声机柜
      { nx: 0.500, depth: 0.13 }  // 4F：猫耳大窗正中下星象地球仪柜
    ][fIdx]
    return atFloor(cabSpec.nx, cabSpec.depth)
  }

  if (slot === 'furniture') {
    const furnSpec = [
      { nx: 0.645, depth: 0.14 }, // 1F：窗右侧、木梯左前猫粮推车/爬架
      { nx: 0.670, depth: 0.14 }, // 2F：右窗阳光区原木猫爬架
      { nx: 0.650, depth: 0.15 }, // 3F：右实墙靠窗光编织吊床/暖阳吊篮
      { nx: 0.635, depth: 0.14 }  // 4F：窗右侧、避让楼梯护栏的观星望远镜
    ][fIdx]
    return atFloor(furnSpec.nx, furnSpec.depth)
  }

  if (slot === 'table') {
    const tableSpec = [
      { nx: 0.635, depth: 0.40 }, // 1F：右侧中景自动饮水机
      { nx: 0.635, depth: 0.42 }, // 2F：右中景原木猫咪跑轮
      { nx: 0.360, depth: 0.40 }, // 3F：左中景香薰床头小几
      { nx: 0.375, depth: 0.42 }  // 4F：左中景观星小茶几
    ][fIdx]
    return atFloor(tableSpec.nx, tableSpec.depth)
  }

  if (slot === 'bed') {
    const bedSpec = [
      { nx: 0.240, depth: 0.68 }, // 1F：前左舒适猫窝区（避让粉拱门）
      { nx: 0.300, depth: 0.68 }, // 2F：前左毛绒钻钻隧道（避让左木梯）
      { nx: 0.240, depth: 0.68 }, // 3F：前左云朵/草莓猫窝
      { nx: 0.240, depth: 0.68 }  // 4F：前左云朵/吐司观星窝
    ][fIdx]
    return atFloor(bedSpec.nx, bedSpec.depth)
  }

  if (slot === 'play') {
    if (name === '猫咪小水碗') {
      const waterSpec = [
        { nx: 0.720, depth: 0.64 },
        { nx: 0.740, depth: 0.64 },
        { nx: 0.700, depth: 0.64 },
        { nx: 0.690, depth: 0.68 }
      ][fIdx]
      return atFloor(waterSpec.nx, waterSpec.depth)
    }
    const playSpec = [
      { nx: 0.740, depth: 0.70 }, // 1F：前右游乐角（避让右侧楼梯柱）
      { nx: 0.780, depth: 0.70 }, // 2F：前右毛线球花篮/猫抓板沙发
      { nx: 0.740, depth: 0.70 }, // 3F：前右软糯抱枕堆
      { nx: 0.700, depth: 0.72 }  // 4F：前右安全地板区（避让护栏）
    ][fIdx]
    return atFloor(playSpec.nx, playSpec.depth)
  }

  if (slot === 'wallArt') {
    const wallSpec = [
      { nx: 0.310, ny: 0.39 }, // 1F：左柱与中央窗之间实墙（不遮窗）
      { nx: 0.500, ny: 0.39 }, // 2F：双窗正中实墙（墙面猫咪跳板）
      { nx: 0.560, ny: 0.37 }, // 3F：樱花窗右侧淡紫实墙（羽毛捕梦网）
      { nx: 0.255, ny: 0.46 }  // 4F：左柱与猫耳大窗之间墙面（星月挂毯）
    ][fIdx]
    return atWall(wallSpec.nx, wallSpec.ny)
  }

  // slot === 'decor'：按落地花架 / 顶梁吊灯 / 门饰 / 墙饰分别归位
  if (name === '花架绿植') {
    const standPlantSpec = [
      { nx: 0.420, depth: 0.13 },
      { nx: 0.560, depth: 0.14 },
      { nx: 0.315, depth: 0.14 }, // 3F：左灯(0.215)与绿萝(0.420)正中
      { nx: 0.430, depth: 0.14 }
    ][fIdx]
    return atFloor(standPlantSpec.nx, standPlantSpec.depth)
  }
  if (name === '彩旗吊灯' || name === '暖黄星星灯') {
    return atWall(0.50, fIdx === 3 ? 0.165 : 0.16)
  }
  if (name === '小门花环') {
    return fIdx === 0 ? atWall(0.125, 0.43) : atWall(fIdx === 1 ? 0.89 : fIdx === 2 ? 0.655 : 0.745, 0.42)
  }
  const wallDecorSpec = [
    { nx: 0.665, ny: 0.37 }, // 1F：中央窗右侧、楼梯上方墙面
    { nx: 0.890, ny: 0.38 }, // 2F：右侧斜墙面（避让双窗）
    { nx: 0.655, ny: 0.38 }, // 3F：右侧实墙区
    { nx: 0.745, ny: 0.45 }  // 4F：猫耳大窗右侧墙面（猫爪小挂钟/搁板）
  ][fIdx]
  return atWall(wallDecorSpec.nx, wallDecorSpec.ny)
}

function buildRoomLayout(
  h: number,
  floor: number,
  bottom: number,
  roomW: number,
  decor: Save['room'],
  floorIndex: number
): RoomLayout {
  const fIdx = Math.max(0, Math.min(3, floorIndex))
  // 对齐新版 1F~4F 水彩原画真实窗户上沿与窗台位置
  const wy = Math.max(118, Math.round(h * 0.265))
  const sillY = Math.round(h * (fIdx >= 2 ? 0.615 : 0.588))
  const wh = Math.max(84, sillY - wy)
  const windowX = Math.round(roomW * FLOOR_WINDOW_NX[fIdx])

  // 全部 10 个槽位始终使用各楼层固定合理位置，彻底屏蔽老存档的随机偏移/旋转/翻转
  const resolveSlot = (slot: RoomSlot): SlotAnchor =>
    fixedSlotAnchor(fIdx, slot, decor[slot], roomW, h, floor, bottom)

  const slots: Record<RoomSlot, SlotAnchor> = {
    wallpaper: resolveSlot('wallpaper'),
    rug: resolveSlot('rug'),
    bed: resolveSlot('bed'),
    furniture: resolveSlot('furniture'),
    cabinet: resolveSlot('cabinet'),
    play: resolveSlot('play'),
    plant: resolveSlot('plant'),
    decor: resolveSlot('decor'),
    table: resolveSlot('table'),
    lamp: resolveSlot('lamp'),
    wallArt: resolveSlot('wallArt')
  }

  const furnitureAnchor = slots.furniture
  const furnDepth = decorDepthScale('furniture', decor.furniture, furnitureAnchor.y, floor, bottom)
  const treeScale = (decor.furniture === '原木猫爬架' ? 1.52 : 1.26) * furnDepth
  const basketScale = (decor.furniture === '编织吊床' ? 1.26 : 1.18) * furnDepth

  const spots: RoomSpot[] = []
  const tapTargets: Array<{ spot: RoomSpot; rect: Rect; hit?: (wp: Point) => boolean }> = []
  const clampFloorSpotY = (rawY: number) => Math.max(floor + 16, Math.min(bottom - 16, Math.round(rawY)))

  const windowSpot: RoomSpot = {
    id: 'window',
    kind: 'window',
    x: windowX,
    y: sillY + 2,
    scale: 0.56,
    preferPose: 'perch',
    launchX: windowX,
    launchDepth: 0.08
  }
  spots.push(windowSpot)
  tapTargets.push({ spot: windowSpot, rect: { x: windowX - 72, y: wy, w: 144, h: wh + 18 } })

  if (decor.furniture === '木质猫爬架' || decor.furniture === '原木猫爬架') {
    const isAtlasTree = decor.furniture === '原木猫爬架'
    const fx = furnitureAnchor.x, fy = furnitureAnchor.y
    const footY = decorFootY('furniture', decor.furniture, fy, floor, bottom)
    const treeSpot: RoomSpot = {
      id: 'tree',
      kind: 'tree',
      x: isAtlasTree ? fx - 10 * furnDepth : fx - 13.5 * treeScale,
      y: isAtlasTree ? fy - 46 * furnDepth : fy - 38 * treeScale + 2,
      scale: 0.54,
      preferPose: 'perch',
      launchX: fx - 44 * furnDepth,
      launchDepth: Math.max(0.08, Math.min(0.85, floorDepthRatio(footY, floor, bottom))),
      midX: isAtlasTree ? fx + 18 * furnDepth : fx + 14 * treeScale,
      midY: isAtlasTree ? fy - 10 * furnDepth : fy - 9 * treeScale + 2,
      midScale: 0.58
    }
    spots.push(treeSpot)
    tapTargets.unshift({ spot: treeSpot, rect: decorHitRect('furniture', decor.furniture, furnitureAnchor, roomW, floor, bottom) })
  }

  if (decor.furniture === '暖阳吊篮' || decor.furniture === '编织吊床') {
    const fx = furnitureAnchor.x, fy = furnitureAnchor.y
    const basketSpot: RoomSpot = {
      id: 'basket',
      kind: 'basket',
      x: fx,
      y: fy + 10 * furnDepth,
      scale: 0.54,
      preferPose: 'nap',
      launchX: fx - 18,
      launchDepth: Math.max(0.12, Math.min(0.82, floorDepthRatio(fy + 58 * furnDepth, floor, bottom)))
    }
    spots.push(basketSpot)
    tapTargets.unshift({ spot: basketSpot, rect: decorHitRect('furniture', decor.furniture, furnitureAnchor, roomW, floor, bottom) })
  }

  if (decor.furniture === '观星望远镜') {
    const fx = furnitureAnchor.x, fy = furnitureAnchor.y
    const sy = clampFloorSpotY(decorFootY('furniture', decor.furniture, fy, floor, bottom) + 2)
    const scopeDepth = floorDepthRatio(sy, floor, bottom)
    const scopeSpot: RoomSpot = {
      id: 'telescope',
      kind: 'window',
      x: fx - 46 * furnDepth,
      y: sy,
      scale: depthScale(scopeDepth),
      preferPose: 'stargaze',
      approach: 'walk',
      faceDir: 1,
      launchX: fx - 54 * furnDepth,
      launchDepth: scopeDepth
    }
    spots.push(scopeSpot)
    tapTargets.unshift({ spot: scopeSpot, rect: decorHitRect('furniture', decor.furniture, furnitureAnchor, roomW, floor, bottom) })
  }

  if (decor.furniture === '猫粮收纳推车') {
    const fx = furnitureAnchor.x, fy = furnitureAnchor.y
    const sy = clampFloorSpotY(decorFootY('furniture', decor.furniture, fy, floor, bottom) + 2)
    const cartDepth = floorDepthRatio(sy, floor, bottom)
    const cartSpot: RoomSpot = {
      id: 'cart',
      kind: 'play',
      x: fx - 48 * furnDepth,
      y: sy,
      scale: depthScale(cartDepth),
      preferPose: 'eat',
      approach: 'walk',
      faceDir: 1,
      launchX: fx - 54 * furnDepth,
      launchDepth: cartDepth
    }
    spots.push(cartSpot)
    tapTargets.unshift({ spot: cartSpot, rect: decorHitRect('furniture', decor.furniture, furnitureAnchor, roomW, floor, bottom) })
  }

  if (decor.cabinet) {
    const cx = slots.cabinet.x, cy = slots.cabinet.y
    const cd = decorDepthScale('cabinet', decor.cabinet, cy, floor, bottom)
    const sy = clampFloorSpotY(decorFootY('cabinet', decor.cabinet, cy, floor, bottom) + 2)
    const cabDepth = floorDepthRatio(sy, floor, bottom)
    const cabPose = decor.cabinet === '助眠留声机柜' ? 'relax'
      : decor.cabinet === '星象地球仪柜' ? 'stargaze'
      : decor.cabinet === '立式逗猫棒架' ? 'play'
      : 'eat'
    const cabSpot: RoomSpot = {
      id: 'cabinet',
      kind: 'play',
      x: cx - 50 * cd,
      y: sy,
      scale: depthScale(cabDepth),
      preferPose: cabPose,
      approach: 'walk',
      faceDir: 1,
      launchX: cx - 56 * cd,
      launchDepth: cabDepth
    }
    spots.push(cabSpot)
    tapTargets.unshift({ spot: cabSpot, rect: decorHitRect('cabinet', decor.cabinet, slots.cabinet, roomW, floor, bottom) })
  }

  if (decor.table) {
    const tx = slots.table.x, ty = slots.table.y
    const td = decorDepthScale('table', decor.table, ty, floor, bottom)
    const footY = decorFootY('table', decor.table, ty, floor, bottom)
    const isWheel = decor.table === '原木猫咪跑轮'
    const isFountain = decor.table === '自动饮水机'
    const isAroma = decor.table === '香薰床头小几'
    const sy = clampFloorSpotY(isWheel ? footY - 8 * td : footY + 2)
    const tableDepth = floorDepthRatio(sy, floor, bottom)
    const tableSpot: RoomSpot = {
      id: 'table',
      kind: 'play',
      x: isWheel ? tx + 2 : tx - 50 * td,
      y: sy,
      scale: depthScale(tableDepth),
      preferPose: isFountain ? 'drink' : isWheel ? 'run' : isAroma ? 'relax' : 'stargaze',
      approach: 'walk',
      faceDir: 1,
      launchX: tx - 54 * td,
      launchDepth: tableDepth
    }
    spots.push(tableSpot)
    tapTargets.unshift({ spot: tableSpot, rect: decorHitRect('table', decor.table, slots.table, roomW, floor, bottom) })
  }

  if (decor.bed) {
    const bx = slots.bed.x, by = slots.bed.y
    const bd = decorDepthScale('bed', decor.bed, by, floor, bottom)
    const footY = decorFootY('bed', decor.bed, by, floor, bottom)
    const isTunnel = decor.bed === '毛绒钻钻隧道'
    const sy = clampFloorSpotY(isTunnel ? footY - 4 * bd : by + 10 * bd)
    const bedDepth = floorDepthRatio(footY, floor, bottom)
    const bedSpot: RoomSpot = {
      id: 'bed',
      kind: 'bed',
      x: isTunnel ? bx - 30 * bd : bx,
      y: sy,
      scale: depthScale(bedDepth),
      preferPose: isTunnel ? 'peek' : 'nap',
      approach: isTunnel ? 'walk' : 'jump',
      faceDir: 1,
      launchX: bx + 46 * bd,
      launchDepth: bedDepth
    }
    spots.push(bedSpot)
    tapTargets.unshift({ spot: bedSpot, rect: decorHitRect('bed', decor.bed, slots.bed, roomW, floor, bottom) })
  }

  if (decor.play) {
    const px = slots.play.x, py = slots.play.y
    const pd = decorDepthScale('play', decor.play, py, floor, bottom)
    const footY = decorFootY('play', decor.play, py, floor, bottom)
    const isWater = decor.play === '猫咪小水碗'
    const isPillows = decor.play === '软糯抱枕堆'
    const sy = clampFloorSpotY(isPillows ? py + 10 * pd : footY + 2)
    const playDepth = floorDepthRatio(footY, floor, bottom)
    const playSpot: RoomSpot = {
      id: 'play',
      kind: 'play',
      x: isPillows ? px : px - 48 * pd,
      y: sy,
      scale: depthScale(playDepth),
      preferPose: isWater ? 'drink' : isPillows ? 'nap' : 'play',
      approach: isPillows ? 'jump' : 'walk',
      faceDir: 1,
      launchX: px - 48 * pd,
      launchDepth: playDepth
    }
    spots.push(playSpot)
    tapTargets.unshift({ spot: playSpot, rect: decorHitRect('play', decor.play, slots.play, roomW, floor, bottom) })
  }

  const rugDepth = floorDepthRatio(slots.rug.y, floor, bottom)
  const rugSpot: RoomSpot = {
    id: 'rug',
    kind: 'rug',
    x: slots.rug.x,
    y: clampFloorSpotY(slots.rug.y + 4),
    scale: depthScale(rugDepth),
    preferPose: 'roll',
    approach: 'walk',
    faceDir: 1,
    launchX: slots.rug.x,
    launchDepth: rugDepth
  }
  spots.push(rugSpot)
  const rugName = decor.rug ?? '猫爪圆地毯'
  tapTargets.push({
    spot: rugSpot,
    rect: decorHitRect('rug', rugName, slots.rug, roomW, floor, bottom),
    hit: wp => hitTestDecor(wp, 'rug', rugName, slots.rug, roomW, floor, bottom)
  })

  return {
    roomW,
    wy,
    wh,
    windowX,
    treeX: furnitureAnchor.x,
    treeY: furnitureAnchor.y,
    treeScale,
    basketX: furnitureAnchor.x,
    basketY: furnitureAnchor.y,
    basketScale,
    slots,
    spots,
    tapTargets
  }
}

function drawBasketFrontLip(c: Ctx, x: number, y: number, scale: number) {
  c.save(); c.translate(x, y); c.scale(scale, scale)
  c.beginPath()
  c.moveTo(-31, 4); c.quadraticCurveTo(0, 16, 31, 4)
  c.bezierCurveTo(27, 34, -27, 34, -31, 4)
  c.fillStyle = '#DBB17F'; c.fill()
  c.strokeStyle = '#B98F66'; c.lineWidth = 1.4
  for (let i = -21; i <= 21; i += 7) {
    c.beginPath(); c.moveTo(i, 9); c.quadraticCurveTo(i + 4, 15, i * .7, 22); c.stroke()
  }
  c.beginPath(); c.moveTo(-27, 13); c.quadraticCurveTo(0, 26, 27, 13)
  c.strokeStyle = '#BE9368'; c.lineWidth = 2; c.stroke()
  c.restore()
}

function drawButterfly(c: Ctx, x: number, y: number, now: number) {
  const flap = Math.sin(now / 75)
  const w = 4.2 + 2.4 * Math.abs(flap)
  c.save(); c.translate(x, y); c.rotate(Math.sin(now / 260) * .22)
  oval(c, 0, 0, 12, 12, 'rgba(255,238,166,.26)')
  oval(c, -w * .75, -2.2, w, 4.2, '#F7D27D')
  oval(c, w * .75, -2.2, w, 4.2, '#F7D27D')
  oval(c, -w * .55, 2.6, w * .7, 3, '#F4A9A8')
  oval(c, w * .55, 2.6, w * .7, 3, '#F4A9A8')
  oval(c, 0, 0, 1.3, 4.2, '#6A4C41')
  sparkle(c, -w, -6, 2.6, '#FFF7D2')
  c.restore()
}

function innerGloss(c: Ctx, r: Rect, radius: number, inset = 2.2) {
  box(c, r.x + inset, r.y + inset, r.w - inset * 2, r.h - inset * 2, Math.max(2, radius - inset), '', 'rgba(255,255,255,.78)', 1.1)
}

function drawHomeIcon(c: Ctx, cx: number, cy: number) {
  c.save()
  c.translate(cx, cy)
  c.lineJoin = 'round'
  c.lineCap = 'round'
  // 奶油小屋主体
  box(c, -6.5, -0.5, 13, 9.2, 2.4, '#FFFDFB', '#6E3C4A', 1.45)
  // 珊瑚粉小尖顶屋檐
  c.beginPath()
  c.moveTo(-9.2, 0.4)
  c.lineTo(0, -8.2)
  c.lineTo(9.2, 0.4)
  c.closePath()
  c.fillStyle = '#F07C98'
  c.fill()
  c.strokeStyle = '#6E3C4A'
  c.lineWidth = 1.45
  c.stroke()
  // 暖杏色拱形小门
  box(c, -2.5, 3.0, 5, 5.7, 2.2, '#F7C882', '#8D5844', 1.0)
  c.restore()
}

function drawBackArrowIcon(c: Ctx, cx: number, cy: number) {
  c.save()
  c.translate(cx, cy)
  c.strokeStyle = '#6E3C4A'
  c.lineWidth = 2.4
  c.lineCap = 'round'
  c.lineJoin = 'round'
  c.beginPath()
  c.moveTo(2.5, -6.2)
  c.lineTo(-4.2, 0)
  c.lineTo(2.5, 6.2)
  c.stroke()
  c.beginPath()
  c.moveTo(-3.4, 0)
  c.lineTo(6.2, 0)
  c.stroke()
  c.restore()
}

function drawFloorChevron(c: Ctx, cx: number, cy: number, dir: -1 | 1) {
  c.save()
  c.translate(cx, cy)
  c.strokeStyle = '#966BA6'
  c.lineWidth = 2.1
  c.lineCap = 'round'
  c.lineJoin = 'round'
  c.beginPath()
  c.moveTo(-dir * 2.4, -4.6)
  c.lineTo(dir * 2.6, 0)
  c.lineTo(-dir * 2.4, 4.6)
  c.stroke()
  c.restore()
}

function drawCornerPawDot(c: Ctx, cx: number, cy: number, r = 5.4) {
  oval(c, cx, cy, r, r, '#FFFDFB')
  c.beginPath()
  c.arc(cx, cy, r, 0, Math.PI * 2)
  c.strokeStyle = '#EBA8B8'
  c.lineWidth = 1.1
  c.stroke()
  icon(c, 'paw', cx, cy + 0.25, r * 1.35, '#EC7B97')
}

function miniBowl(c: Ctx, x: number, y: number) {
  c.save(); c.translate(x, y)
  oval(c, 0, -2.5, 6.5, 2.6, '#D98664')
  c.beginPath(); c.moveTo(-7, -2); c.lineTo(-5.5, 5); c.quadraticCurveTo(0, 7, 5.5, 5); c.lineTo(7, -2); c.closePath()
  c.fillStyle = '#F2A484'; c.fill(); c.strokeStyle = '#A86250'; c.lineWidth = 1.2; c.stroke()
  oval(c, -1.5, -3, 1.8, 1.1, '#FFE7BE'); oval(c, 2, -2.7, 1.6, 1, '#FFE7BE')
  c.restore()
}

function miniSmiley(c: Ctx, x: number, y: number) {
  c.save(); c.translate(x, y)
  oval(c, 0, 0, 7, 7, '#8CC89C')
  oval(c, 0, -.3, 6.2, 6.2, '#E5F7EA')
  c.strokeStyle = '#477C59'; c.lineWidth = 1.2; c.beginPath(); c.arc(0, 0, 6.5, 0, Math.PI * 2); c.stroke()
  oval(c, -2.3, -1.2, 1, 1.2, '#477C59'); oval(c, 2.3, -1.2, 1, 1.2, '#477C59')
  c.beginPath(); c.moveTo(-2.6, 1.6); c.quadraticCurveTo(0, 4.2, 2.6, 1.6); c.stroke()
  c.restore()
}

function drawDecorIcon(c: Ctx, cx: number, cy: number) {
  c.save(); c.translate(cx, cy)
  // 可爱小屋屋顶 + 暖黄小门 + 星星点缀
  c.beginPath()
  c.moveTo(-11, -1); c.lineTo(0, -11); c.lineTo(11, -1); c.closePath()
  c.fillStyle = '#F296A4'; c.fill()
  c.strokeStyle = '#7E546B'; c.lineWidth = 1.6; c.stroke()
  box(c, -8.5, -1, 17, 12, 3, '#FFFDFB', '#7E546B', 1.5)
  box(c, -3, 3.5, 6, 7.5, 2.5, '#F8CE82', '#9A6B52', 1.1)
  sparkle(c, 8.5, -8, 3.2, '#FFF1A8')
  c.restore()
}

function drawInteractIcon(c: Ctx, cx: number, cy: number) {
  c.save(); c.translate(cx, cy)
  // 软萌粉色猫爪 + 暖心点缀
  oval(c, -1, 3.5, 6.2, 5, '#FFFDFB')
  oval(c, -1, 3.5, 4.6, 3.6, '#EC7F99')
  for (const [dx, dy] of [[-7.2, -2.5], [-2.8, -6.2], [2.2, -5.8], [6.2, -1.8]]) {
    oval(c, dx, dy, 2.6, 3.1, '#FFFDFB')
    oval(c, dx, dy, 1.7, 2.2, '#EC7F99')
  }
  heart(c, 8.5, -7, 4.2, '#F2748E')
  c.restore()
}

function wallBadge(
  c: Ctx,
  r: Rect,
  title: string,
  top: string,
  bottom: string,
  rim: string,
  drawGlyph: (cx: number, cy: number) => void,
  dot = false,
  active = false
) {
  const cx = r.x + r.w / 2, cy = r.y + 19
  // 与主页侧边「七日签到 / 福利礼包 / 解锁全部」统一：软粉投影 + 迷你小猫耳 + 白边马卡龙瓷徽章 + 奶油描边标签
  if (active) {
    oval(c, cx, cy, 23, 23, 'rgba(251,196,214,.48)')
  }
  oval(c, cx, cy + 2.4, 20, 20, 'rgba(182,126,154,.18)')
  drawMiniCatEars(c, cx - 10.5, cx + 10.5, cy - 13.5, rim, '#FFFDFB', '#FAC5D5', 0.6)
  oval(c, cx, cy, 19, 19, '#FFFDFB')
  c.beginPath(); c.arc(cx, cy, 16.8, 0, Math.PI * 2)
  c.fillStyle = enamel(c, cy - 16.8, 33.6, top, bottom); c.fill()
  c.strokeStyle = rim; c.lineWidth = 1.4; c.stroke()
  c.beginPath(); c.arc(cx, cy, 15.2, 0, Math.PI * 2)
  c.strokeStyle = 'rgba(255,255,255,.68)'; c.lineWidth = 1; c.stroke()
  drawGlyph(cx, cy)
  box(c, r.x + 1, r.y + 34, r.w - 2, 18.5, 9.2, active ? '#FDE6EE' : 'rgba(255,252,254,.96)', rim, active ? 1.5 : 1.2)
  label(c, title, cx, r.y + 43.5, 10.8, '#6E3C4A', true, 'center', r.w - 6)
  if (dot) { oval(c, cx + 14, cy - 13, 5, 5, '#FFFDFB'); oval(c, cx + 14, cy - 13, 3.6, 3.6, macaron.coral) }
}

function drawRoomBackdrop(
  c: Ctx,
  worldVis: Rect,
  h: number,
  floor: number,
  bottom: number,
  now: number,
  decor: Save['room'],
  layout: RoomLayout,
  floorIndex: number,
  scrollX: number,
  _scrollY: number,
  _zoom: number,
  bgCoverBounds?: Rect
) {
  const sky = decor.wallpaper === '星空墙纸', pink = decor.wallpaper === '樱花墙纸'
  const fIdx = Math.max(0, Math.min(3, floorIndex))
  const roomBg = getTreehouseAsset(FLOOR_ROOM_ASSETS[fIdx])
  const { roomW, slots } = layout

  // 严格限制在房间基准框 (0..roomW, 0..h) 内的可见切片，绝不做上下/左右镜像拉伸
  const visX0 = Math.max(0, worldVis.x - 10)
  const visX1 = Math.min(roomW, worldVis.x + worldVis.w + 10)
  const visY0 = Math.max(0, worldVis.y - 10)
  const visY1 = Math.min(h, worldVis.y + worldVis.h + 10)

  if (roomBg) {
    // 缩放出框时严格锁定在 (0..roomW, 0..h)；满屏态遇刘海/安全区外扩时以踢脚线为锚点等比 cover 放大覆盖全屏，绝无拉伸或镜像。
    const imgW = roomBg.naturalWidth || roomBg.width
    const imgH = roomBg.naturalHeight || roomBg.height
    let bgX = 0, bgY = 0, bgW = roomW, bgH = h
    if (bgCoverBounds && imgW > 0 && imgH > 0) {
      const baseRatio = FLOOR_BASEBOARD_RATIO[fIdx]
      const anchorY = h * baseRatio
      const aspect = imgW / imgH
      const reachX0 = bgCoverBounds.x
      const reachX1 = bgCoverBounds.x + bgCoverBounds.w
      const reachY0 = bgCoverBounds.y
      const reachY1 = bgCoverBounds.y + bgCoverBounds.h
      const needH = Math.max(h, (anchorY - reachY0) / baseRatio, (reachY1 - anchorY) / (1 - baseRatio))
      const needW = Math.max(roomW, reachX1 - reachX0)
      bgH = Math.max(needH, needW / aspect)
      bgW = bgH * aspect
      bgY = anchorY - baseRatio * bgH
      bgX = Math.max(reachX1 - bgW, Math.min(reachX0, (roomW - bgW) * 0.5))
    }
    const drawX0 = Math.max(bgX, worldVis.x - 10)
    const drawX1 = Math.min(bgX + bgW, worldVis.x + worldVis.w + 10)
    const drawY0 = Math.max(bgY, worldVis.y - 10)
    const drawY1 = Math.min(bgY + bgH, worldVis.y + worldVis.h + 10)
    if (drawX1 > drawX0 && drawY1 > drawY0) {
      const sx0 = ((drawX0 - bgX) / bgW) * imgW
      const sw = Math.min(imgW - sx0, ((drawX1 - drawX0) / bgW) * imgW)
      const sy0 = ((drawY0 - bgY) / bgH) * imgH
      const sh = Math.min(imgH - sy0, ((drawY1 - drawY0) / bgH) * imgH)
      if (sw > 0 && sh > 0) {
        c.drawImage(roomBg, sx0, sy0, sw, sh, drawX0, drawY0, drawX1 - drawX0, drawY1 - drawY0)
      }
    }

    if (decor.wallpaper && visX1 > visX0) {
      c.save()
      c.fillStyle = sky ? 'rgba(138,172,214,.26)' : 'rgba(248,196,208,.26)'
      c.fillRect(visX0, visY0, visX1 - visX0, Math.max(0, floor - visY0))
      const startCol = Math.max(0, Math.floor((visX0 - 48) / 64))
      const endCol = Math.ceil((visX1 + 48) / 64)
      for (let y = 118, row = 0; y < floor - 18; y += 46, row++) {
        if (y < visY0 - 24 || y > visY1 + 24) continue
        const rowShift = (row % 2) * 26
        for (let col = startCol; col <= endCol; col++) {
          const x = 28 + rowShift + col * 64
          if (x < 20 || x > roomW - 20) continue
          if (Math.abs(x - layout.windowX) < 88 && y > layout.wy - 10 && y < layout.wy + layout.wh + 14) continue
          wallMotif(c, decor.wallpaper, x, y)
        }
      }
      c.restore()
    }
  } else {
    // 矢量暖木宽房兜底（单测或首帧加载前，同样严格锁定在 0..roomW, 0..h 画框内）
    const floorWallTop = fIdx === 2 ? '#FAE7CA' : fIdx === 3 ? '#FBF0D9' : '#FCEFD7'
    c.fillStyle = enamel(c, 0, floor, sky ? '#A8BFD6' : pink ? '#F5D6D6' : floorWallTop, sky ? '#E1E8EB' : pink ? '#FCE9DC' : '#F3D8B2')
    c.fillRect(0, 0, roomW, floor)
    const startStripe = Math.max(14, Math.floor(visX0 / 32) * 32 + 14)
    for (let x = startStripe; x < Math.min(roomW, visX1 + 16); x += 32) {
      c.fillStyle = 'rgba(255,255,247,.22)'; c.fillRect(x, 0, 2, floor)
    }
    if (decor.wallpaper) {
      const startCol = Math.max(0, Math.floor((visX0 - 40) / 56))
      const endCol = Math.ceil((visX1 + 40) / 56)
      for (let y = 114, row = 0; y < floor - 10; y += 38, row++) {
        const rowShift = (row % 2) * 22
        for (let col = startCol; col <= endCol; col++) {
          const x = 16 + rowShift + col * 56
          if (x >= 10 && x <= roomW - 12) wallMotif(c, decor.wallpaper, x, y)
        }
      }
    }
    c.fillStyle = enamel(c, floor, Math.max(40, h - floor), '#DFB68B', '#EBC9A2')
    c.fillRect(0, floor, roomW, h - floor)
    box(c, 0, floor - 8, roomW, 8, 2, '#C29772')

    // 仅无原画矢量兜底时绘制踢脚线接触影；真实水彩原画自带自然踢脚线阴影，避免横穿楼梯栏杆产生生硬横带
    if (visX1 > visX0) {
      const seamGrad = c.createLinearGradient(0, floor - 3, 0, floor + 26)
      seamGrad.addColorStop(0, 'rgba(84,52,28,.18)')
      seamGrad.addColorStop(0.45, 'rgba(98,64,36,.07)')
      seamGrad.addColorStop(1, 'rgba(98,64,36,0)')
      c.fillStyle = seamGrad
      c.fillRect(visX0, floor - 3, visX1 - visX0, 29)
    }

    const { wy, wh, windowX } = layout
    if (windowX + 76 >= visX0 && windowX - 76 <= visX1) {
      raised(c, { x: windowX - 60, y: wy, w: 120, h: wh }, 12, '#DFC7A7', '#BD9876', '#AC8568', 3)
      box(c, windowX - 54, wy + 6, 108, wh - 12, 8, enamel(c, wy, wh, '#B7DBDA', '#F9E6BA'))
      oval(c, windowX + 24, wy + 22, 10, 10, '#FFF2C6')
      c.fillStyle = '#FAE6C7'; c.fillRect(windowX - 2, wy + 6, 4, wh - 12); c.fillRect(windowX - 53, wy + wh * .54, 105, 4)
      raised(c, { x: windowX - 66, y: wy + wh - 3, w: 132, h: 9 }, 4, '#EED6B4', '#CFA77E', '#A9815F', 2.5)
    }
  }

  // 2.5D 景深微视差氛围层（窗外体积光束 + 顶梁轻影 + 双层微光浮尘；完全零 shadowBlur，保持 60 FPS）
  drawFloorThemeAccents(c, fIdx, roomW, h, floor, bottom, now, visX0, visX1, visY0, visY1, scrollX, !!roomBg)

  // 墙面装扮（墙饰 + 挂画/壁挂，视口裁剪）
  if (decor.decor && isWallDecor('decor', decor.decor)) {
    const wideWall = decor.decor === '彩旗吊灯' || decor.decor === '暖黄星星灯'
    if (wideWall || (slots.decor.x >= visX0 - 80 && slots.decor.x <= visX1 + 80)) {
      drawWallSlot(c, decor.decor, slots.decor.x, slots.decor.y, roomW)
    }
  }
  if (decor.wallArt) {
    if (slots.wallArt.x >= visX0 - 96 && slots.wallArt.x <= visX1 + 96) {
      drawWallSlot(c, decor.wallArt, slots.wallArt.x, slots.wallArt.y, roomW)
    }
  }

  // 地毯（随纵深透视缩放与压扁 + 边缘贴地接触影，视口裁剪）
  const { rw, rh, halfW } = rugDimensions(slots.rug.y, floor, bottom)
  if (slots.rug.x >= visX0 - halfW - 20 && slots.rug.x <= visX1 + halfW + 20) {
    if (decor.rug) {
      drawRugSlot(c, decor.rug, slots.rug.x, slots.rug.y, rw, rh)
    } else if (!roomBg) {
      oval(c, slots.rug.x, slots.rug.y + 3, rw, rh, '#BD947D')
      oval(c, slots.rug.x, slots.rug.y, rw, rh, '#E5B8A0')
    }
  }
}

function drawFloorThemeAccents(
  c: Ctx,
  fIdx: number,
  roomW: number,
  h: number,
  floor: number,
  bottom: number,
  now: number,
  visX0: number,
  visX1: number,
  visY0: number,
  visY1: number,
  scrollX: number,
  hasRoomBg: boolean
) {
  c.save()
  c.lineJoin = 'round'
  c.lineCap = 'round'
  const camOffset = scrollX - roomW * 0.35
  const beamParallax = camOffset * 0.055
  const midDustParallax = camOffset * 0.095
  const nearParallax = -camOffset * 0.045
  const breath = 0.88 + 0.12 * Math.sin(now / 2400 + fIdx)

  // 1) 窗外远景柔和体积光束（横向滑房时产生轻微 2.5D 景深视差，不偏移任何家具/猫咪坐标）
  const winList = FLOOR_SUN_WINDOWS[fIdx] ?? FLOOR_SUN_WINDOWS[0]
  const isNight = fIdx === 3
  const isSakura = fIdx === 2
  const beamTopY = Math.round(h * 0.36)
  const beamBotY = Math.min(h, bottom + 14)
  for (const wnx of winList) {
    const wx = Math.round(roomW * wnx) + beamParallax
    if (wx < visX0 - 220 || wx > visX1 + 220) continue
    const slant = fIdx === 1 ? 36 : fIdx === 2 ? 54 : fIdx === 3 ? 16 : 24
    const topHalf = isNight ? 112 : 68
    const botHalf = isNight ? 176 : 128
    const beam = c.createLinearGradient(wx, beamTopY, wx + slant, beamBotY)
    if (isNight) {
      beam.addColorStop(0, `rgba(218,224,255,${(0.13 * breath).toFixed(3)})`)
      beam.addColorStop(0.55, `rgba(255,244,214,${(0.08 * breath).toFixed(3)})`)
      beam.addColorStop(1, 'rgba(255,244,214,0)')
    } else if (isSakura) {
      beam.addColorStop(0, `rgba(255,232,226,${(0.16 * breath).toFixed(3)})`)
      beam.addColorStop(0.58, `rgba(255,240,204,${(0.09 * breath).toFixed(3)})`)
      beam.addColorStop(1, 'rgba(255,240,204,0)')
    } else {
      beam.addColorStop(0, `rgba(255,244,202,${(0.17 * breath).toFixed(3)})`)
      beam.addColorStop(0.60, `rgba(255,240,192,${(0.08 * breath).toFixed(3)})`)
      beam.addColorStop(1, 'rgba(255,240,192,0)')
    }
    c.fillStyle = beam
    c.beginPath()
    c.moveTo(wx - topHalf, beamTopY)
    c.lineTo(wx + topHalf, beamTopY)
    c.lineTo(wx + slant + botHalf, beamBotY)
    c.lineTo(wx + slant - botHalf, beamBotY)
    c.closePath()
    c.fill()
  }

  // 2) 顶梁近景暖木柔影（微反向视差，增强室内挑高立体感）
  const beamShadeH = Math.max(28, Math.round(h * 0.055))
  const topGrad = c.createLinearGradient(0, 0, 0, beamShadeH)
  topGrad.addColorStop(0, 'rgba(92,58,34,.14)')
  topGrad.addColorStop(1, 'rgba(92,58,34,0)')
  c.fillStyle = topGrad
  c.fillRect(visX0, 0, visX1 - visX0, beamShadeH)

  // 3) 4F 星空顶梁微闪星辰 + 3F 飘落淡樱柔光点
  if (isNight) {
    for (const [nx, nyRatio, r] of [[0.35, 0.14, 4.2], [0.45, 0.125, 3.4], [0.55, 0.125, 3.4], [0.65, 0.14, 4.2], [0.84, 0.18, 3.8]] as const) {
      const sx = Math.round(roomW * nx) + nearParallax * 0.45
      if (sx < visX0 - 20 || sx > visX1 + 20) continue
      const sy = Math.round(h * nyRatio)
      const tw = 0.55 + 0.45 * Math.sin(now / 850 + nx * 12)
      c.globalAlpha = tw
      sparkle(c, sx, sy, r, '#FFE89B')
    }
    c.globalAlpha = 1
  }

  // 4) 中景与前景双层阳光浮尘（不同视差速率，营造通透空气感）
  const dustSpanY = Math.max(120, bottom - Math.round(h * 0.22))
  for (let i = 0; i < 12; i++) {
    const isNear = i % 3 === 0
    const pShift = isNear ? nearParallax : midDustParallax
    const mx = 74 + i * Math.round((roomW - 148) / 11) + pShift + Math.sin(now / (isNear ? 960 : 1240) + i * 1.9) * (isNear ? 16 : 11)
    if (mx < visX0 - 16 || mx > visX1 + 16) continue
    const my = Math.round(h * 0.18) + ((i * 62 + now / (isNear ? 34 : 46)) % dustSpanY)
    if (my < visY0 - 16 || my > visY1 + 16) continue
    const r = isNear ? 3.8 : 2.8
    oval(c, mx, my, r, r, isSakura && isNear ? 'rgba(255,222,232,.46)' : 'rgba(255,246,204,.42)')
    sparkle(c, mx, my, r * 0.72, isNight ? 'rgba(232,240,255,.82)' : 'rgba(255,252,232,.80)')
  }

  // 兜底无原画时保留轻微地面装饰点缀
  if (!hasRoomBg && fIdx === 0) {
    const doorX = Math.round(roomW * 0.14)
    if (doorX >= visX0 - 70 && doorX <= visX1 + 70) {
      oval(c, doorX + 2, floor + 26, 48, 13, 'rgba(98,64,36,.14)')
      oval(c, doorX, floor + 23, 46, 12, '#E8C59B')
    }
  }
  c.restore()
}

function drawWallSlot(c: Ctx, name: string, x: number, y: number, roomW: number) {
  if (name === '彩旗吊灯') {
    roomArt(c, name, x, y, roomW / 96, 1.8)
  } else if (name === '暖黄星星灯') {
    roomArt(c, name, x, y, 3.2, 1.45)
  } else {
    const s = name === '墙面猫咪跳板' ? 1.24
      : name === '星月手绘挂毯' ? 1.12
      : name === '猫咪食谱挂画' || name === '羽毛捕梦网' ? 1.04
      : name === '墙面小搁板' ? 1.02
      : name === '小门花环' ? 0.94
      : 0.86
    const sw = name === '墙面猫咪跳板' ? 50 : name === '墙面小搁板' ? 42 : 30
    const sh = name === '星月手绘挂毯' || name === '羽毛捕梦网' ? 38 : name === '墙面小搁板' ? 16 : 28
    drawWallShadow(c, x, y + 6, sw, sh, 0)
    roomArt(c, name, x, y, s, s)
  }
}

function drawRugSlot(c: Ctx, name: string, x: number, y: number, rw: number, rh: number) {
  c.save()
  c.translate(x + 1.5, y + 2.6)
  // 双层贴地边缘接触影：紧贴地毯外轮廓与底部，平铺木地板零浮空感
  drawSoftEllipseGradient(
    c,
    0,
    0,
    rw * 1.01,
    rh * 0.98,
    'rgba(84,52,28,.22)',
    'rgba(98,64,36,.12)',
    'rgba(98,64,36,0)'
  )
  drawSoftEllipseGradient(
    c,
    0,
    0.8,
    rw * 0.94,
    rh * 0.88,
    'rgba(62,36,18,.18)',
    'rgba(62,36,18,.08)',
    'rgba(62,36,18,0)'
  )
  c.restore()
  // 全部 5 款地毯均已水彩 PNG 化，按真实 2.5D 透视压扁比例平铺于木地板上
  roomArt(c, name, x, y, rw / 42.5, rh / 31.5)
}

function drawStandingDecor(
  c: Ctx,
  slot: RoomSlot,
  name: string,
  x: number,
  y: number,
  floor: number,
  bottom: number,
  basketSway: number,
  now = 0
) {
  const spec = standingDecorSpec(slot, name)
  const depth = decorDepthScale(slot, name, y, floor, bottom)
  const shadowDx = (spec.shadowDx ?? 0) * depth

  if (spec.hanging) {
    const bx = x + basketSway, by = y
    const beamY = Math.round(floor * 0.19)
    drawGroundedShadow(c, bx, Math.max(floor + 24, y + spec.footOff * depth), spec.shadowRx * depth, spec.shadowRy * depth, 6)
    c.strokeStyle = '#9D7552'; c.lineWidth = 2.2
    if (name === '编织吊床') {
      c.beginPath(); c.moveTo(x - 46 * depth, beamY); c.lineTo(bx - 42 * depth, by - 22 * depth); c.stroke()
      c.beginPath(); c.moveTo(x + 46 * depth, beamY); c.lineTo(bx + 42 * depth, by - 22 * depth); c.stroke()
    } else {
      c.beginPath(); c.moveTo(x, beamY); c.lineTo(bx, by - 58 * depth); c.stroke()
    }
    roomArt(c, name, bx, by, spec.baseScale * depth, spec.baseScale * depth)
    return
  }

  const scale = spec.baseScale * depth
  drawGroundedShadow(c, x + shadowDx, y + spec.footOff * depth, spec.shadowRx * depth, spec.shadowRy * depth, 0)

  if (slot === 'lamp') {
    const isPlanet = name === '星球玻璃夜灯'
    // 柔和动态暖光晕（替代高开销 shadowBlur，氛围治愈且保持 60 FPS）
    const glowY = y - (isPlanet ? 8 : 26) * depth
    const pulse = 0.94 + 0.08 * Math.sin(now / 1100)
    const glowR = (isPlanet ? 52 : 62) * depth * pulse
    const glow = c.createRadialGradient(x, glowY, 6, x, glowY, glowR)
    glow.addColorStop(0, name === '彩球氛围落地灯' ? 'rgba(255,232,196,.46)' : 'rgba(255,232,158,.48)')
    glow.addColorStop(0.55, 'rgba(255,232,168,.18)')
    glow.addColorStop(1, 'rgba(255,232,168,0)')
    c.fillStyle = glow
    c.fillRect(x - glowR, glowY - glowR, glowR * 2, glowR * 2)
  }

  roomArt(c, name, x, y, scale, scale)
}

function decorFootY(slot: RoomSlot, name: string, y: number, floor: number, bottom: number): number {
  const spec = standingDecorSpec(slot, name)
  const d = decorDepthScale(slot, name, y, floor, bottom)
  return y + spec.footOff * d
}

function decorHitRect(slot: RoomSlot, name: string, anchor: SlotAnchor, roomW: number, floor: number, bottom: number): Rect {
  const { x, y } = anchor
  if (slot === 'rug') {
    const { halfW, halfH } = rugDimensions(y, floor, bottom)
    return { x: x - halfW * 0.96, y: y - halfH * 1.12, w: halfW * 1.92, h: halfH * 2.24 }
  }
  if (slot === 'decor' && (name === '彩旗吊灯' || name === '暖黄星星灯')) {
    return { x: Math.max(40, x - roomW * 0.22), y: y - 30, w: Math.min(roomW * 0.44, 260), h: 66 }
  }
  if (isWallDecor(slot, name)) {
    return { x: x - 50, y: y - 44, w: 100, h: 88 }
  }
  const d = decorDepthScale(slot, name, y, floor, bottom)
  if (slot === 'furniture') {
    return { x: x - 56 * d, y: y - 66 * d, w: 112 * d, h: 130 * d }
  }
  if (slot === 'lamp') {
    return { x: x - 44 * d, y: y - 64 * d, w: 88 * d, h: 124 * d }
  }
  if (slot === 'cabinet' || slot === 'table') {
    return { x: x - 54 * d, y: y - 54 * d, w: 108 * d, h: 108 * d }
  }
  return { x: x - 48 * d, y: y - 44 * d, w: 96 * d, h: 88 * d }
}

function hitTestDecor(
  wp: Point,
  slot: RoomSlot,
  name: string,
  anchor: SlotAnchor,
  roomW: number,
  floor: number,
  bottom: number,
  pad = 0
): boolean {
  const lx = wp.x - anchor.x
  const ly = wp.y - anchor.y

  if (slot === 'rug') {
    const { rw, rh } = rugDimensions(anchor.y, floor, bottom)
    if (name === '彩虹编织毯') {
      const rx = rw * 1.02 + pad
      const ry = rh * 1.16 + pad
      return Math.abs(lx) <= rx && Math.abs(ly) <= ry
    }
    const rx = rw * 1.04 + pad
    const ry = rh * (name === '向日葵毯' ? 1.32 : 1.18) + pad
    return (lx * lx) / (rx * rx) + (ly * ly) / (ry * ry) <= 1
  }

  const rect = decorHitRect(slot, name, anchor, roomW, floor, bottom)
  return inside(wp, { x: rect.x - pad, y: rect.y - pad, w: rect.w + pad * 2, h: rect.h + pad * 2 })
}

function decorateBtnForFloor(rect: Rect): Rect {
  return { x: rect.x + rect.w - 48, y: rect.y + 4, w: 42, h: 19 }
}

function drawHouseFloorDecor(
  c: Ctx,
  rect: Rect,
  floorIndex: number,
  ownerLabel: string,
  decor: Save['room'],
  now: number,
  pressed: boolean,
  decoratePressed: boolean,
  backY: number,
  walkY: number,
  _stairSide: 'left' | 'right'
) {
  const { x, y, w, h } = rect
  const wallH = Math.max(24, backY - y)
  const sky = decor.wallpaper === '星空墙纸'

  // 1) 本层独立墙纸柔光与花纹（裁剪在房间背墙内）
  if (decor.wallpaper) {
    c.save()
    c.beginPath()
    roundedPath(c, x + 6, y + 4, w - 12, wallH - 4, 6)
    c.clip()
    c.fillStyle = sky ? 'rgba(140,178,224,.30)' : 'rgba(250,192,206,.30)'
    c.fillRect(x + 6, y + 4, w - 12, wallH - 4)
    for (let wy = y + 14, row = 0; wy < backY - 6; wy += 24, row++) {
      for (let wx = x + 16 + (row % 2) * 16; wx < x + w - 14; wx += 36) {
        wallMotif(c, decor.wallpaper, wx, wy)
      }
    }
    c.restore()
  }

  // 2) 本层全部 11 个装扮槽微缩呈现（严格按四层树屋原画避让楼梯与地洞护栏，错落不重叠）
  const fIdx = Math.max(0, Math.min(3, floorIndex))
  const zone = [
    // 1F：右楼梯，左宽敞区 [0.08..0.55]
    { back: [0.10, 0.21, 0.34, 0.48], mid: [0.28, 0.44], front: [0.16, 0.50], wall: [0.22, 0.40] },
    // 2F：左楼梯 + 右前洞口护栏，中右区 [0.43..0.88]
    { back: [0.85, 0.46, 0.59, 0.74], mid: [0.56, 0.64], front: [0.47, 0.64], wall: [0.56, 0.74] },
    // 3F：左前洞口护栏 + 右楼梯，中后区 [0.14..0.57]
    { back: [0.12, 0.25, 0.40, 0.54], mid: [0.45, 0.37], front: [0.36, 0.53], wall: [0.30, 0.48] },
    // 4F：右洞口护栏 + 居中阁楼窗，左中区 [0.08..0.60]
    { back: [0.11, 0.23, 0.37, 0.53], mid: [0.35, 0.24], front: [0.16, 0.50], wall: [0.22, 0.60] }
  ][fIdx]

  if (decor.decor === '彩旗吊灯') {
    roomArt(c, decor.decor, x + w * 0.5, y + 12, 2.2, 0.78)
  } else if (decor.decor === '暖黄星星灯') {
    roomArt(c, decor.decor, x + w * 0.5, y + 14, 1.45, 0.72)
  } else if (decor.decor && decor.decor !== '花架绿植') {
    roomArt(c, decor.decor, x + w * zone.wall[0], y + wallH * 0.50, 0.30)
  }
  if (decor.wallArt) {
    roomArt(c, decor.wallArt, x + w * zone.wall[1], y + wallH * 0.50, 0.34)
  }
  if (decor.rug) {
    const rugX = x + w * zone.mid[0]
    if (decor.rug === '星月云朵地毯') {
      roomArt(c, decor.rug, rugX, walkY + 3, 0.90, 0.30)
    } else {
      roomArt(c, decor.rug, rugX, walkY + 3, 0.94, 0.24)
    }
  }
  if (decor.lamp) {
    const lx = x + w * zone.back[0]
    oval(c, lx, backY - 11, 13, 13, 'rgba(255,232,158,.38)')
    roomArt(c, decor.lamp, lx, backY - 5, 0.34)
  }
  if (decor.plant) {
    roomArt(c, decor.plant, x + w * zone.back[1], backY - 1, 0.28)
  }
  if (decor.decor === '花架绿植') {
    roomArt(c, decor.decor, x + w * ((zone.back[1] + zone.back[2]) * 0.5), backY - 2, 0.34)
  }
  if (decor.cabinet) {
    roomArt(c, decor.cabinet, x + w * zone.back[2], backY - 5, 0.34)
  }
  if (decor.furniture === '木质猫爬架' || decor.furniture === '原木猫爬架' || decor.furniture === '观星望远镜' || decor.furniture === '猫粮收纳推车') {
    roomArt(c, decor.furniture, x + w * zone.back[3], backY - 6, decor.furniture === '原木猫爬架' ? 0.48 : 0.42)
  }
  if (decor.furniture === '暖阳吊篮' || decor.furniture === '编织吊床') {
    const fx = x + w * zone.back[3]
    const sway = Math.sin(now / 1200 + floorIndex) * 2
    c.beginPath(); c.moveTo(fx, y + 2); c.lineTo(fx + sway, backY - 22)
    c.strokeStyle = '#AC8762'; c.lineWidth = 1.4; c.stroke()
    roomArt(c, decor.furniture, fx + sway, backY - 4, 0.40)
  }
  if (decor.table) {
    roomArt(c, decor.table, x + w * zone.mid[1], walkY - 2, 0.32)
  }
  if (decor.bed) {
    roomArt(c, decor.bed, x + w * zone.front[0], walkY + 2, 0.34)
  }
  if (decor.play) {
    roomArt(c, decor.play, x + w * zone.front[1], walkY + 3, 0.30)
  }

  // 按下反馈轻高光
  if (pressed) {
    box(c, x + 2, y + 2, w - 4, h - 4, 8, 'rgba(255,250,235,.22)')
  }

  // 左上绘本粉奶门牌胶囊 + 右上「布置」软萌猫耳糖果钮
  const tagX = x + 4, tagY = y + 4
  box(c, tagX, tagY + 1.2, 96, 19, 9.5, 'rgba(176,118,142,.14)')
  box(c, tagX, tagY, 96, 19, 9.5, 'rgba(255,251,253,.95)', '#DFA3B6', 1.2)
  box(c, tagX + 1.5, tagY + 1.5, 93, 16, 8, '', 'rgba(255,255,255,.78)', 0.9)
  label(c, ownerLabel, tagX + 8, tagY + 10, 10, '#6E3C4A', true, 'left', 82)

  const decR = decorateBtnForFloor(rect)
  const dy = decoratePressed ? 1 : 0
  drawMiniCatEars(c, decR.x + 11, decR.x + decR.w - 11, decR.y + dy + 1.5, '#E292AA', '#FFFDFB', '#FAC5D5', 0.46)
  box(c, decR.x, decR.y + dy + 1.4, decR.w, decR.h, 9.5, 'rgba(196,120,148,.18)')
  box(c, decR.x, decR.y + dy, decR.w, decR.h, 9.5, enamel(c, decR.y + dy, decR.h, '#FFFDFB', '#FCE0EB'), '#E292AA', 1.25)
  box(c, decR.x + 1.5, decR.y + dy + 1.5, decR.w - 3, decR.h - 3, 8, '', 'rgba(255,255,255,.80)', 0.9)
  label(c, '布置', decR.x + decR.w / 2, decR.y + 10 + dy, 10, '#6E3C4A', true, 'center', 36)
}

function drawMacaronBloom(c: Ctx, cx: number, cy: number, r: number, color: string, alpha: number) {
  c.save()
  c.globalAlpha = alpha
  const g = c.createRadialGradient(cx, cy, 2, cx, cy, r)
  g.addColorStop(0, color)
  g.addColorStop(0.55, color)
  g.addColorStop(1, 'rgba(255,255,255,0)')
  c.fillStyle = g
  c.fillRect(cx - r, cy - r, r * 2, r * 2)
  c.restore()
}

// 柔和梦幻粉奶香芋水彩纸纹渐变底衬（与主页图鉴/猫耳树屋统一，缩放露出画框留白时治愈通透）
function drawRoomCanvasBackdrop(c: Ctx, bounds: Rect, h: number) {
  const { x, y, w, h: bh } = bounds
  const g = c.createLinearGradient(0, y, 0, y + bh)
  g.addColorStop(0, '#FDEFF4')
  g.addColorStop(0.30, '#F7ECFA')
  g.addColorStop(0.65, '#FFF6EE')
  g.addColorStop(1, '#FCE7EE')
  c.fillStyle = g
  c.fillRect(x, y, w, bh)

  // 极淡柔焦水彩光晕
  drawMacaronBloom(c, x + w * 0.16, y + bh * 0.14, 152, '#FFFBF6', 0.56)
  drawMacaronBloom(c, x + w * 0.86, y + bh * 0.22, 146, '#EFE4FA', 0.44)
  drawMacaronBloom(c, x + w * 0.20, y + bh * 0.82, 156, '#FFEAD9', 0.42)
  drawMacaronBloom(c, x + w * 0.84, y + bh * 0.86, 160, '#FCDCEB', 0.46)

  // 几颗淡粉迷你猫爪印暗纹（落在上下留白与侧边，缩放露框时自然点缀）
  const paws = [
    [42, Math.max(66, h * 0.10), -0.24, 15],
    [346, Math.max(88, h * 0.13), 0.22, 14],
    [196, Math.max(118, h * 0.15), -0.14, 13],
    [46, h - Math.max(86, h * 0.12), 0.20, 15],
    [344, h - Math.max(76, h * 0.11), -0.22, 14],
    [214, h - Math.max(64, h * 0.08), 0.16, 13]
  ] as const
  for (const [px, py, rot, sz] of paws) {
    c.save()
    c.translate(px, py)
    c.rotate(rot)
    icon(c, 'paw', 0, 0, sz, 'rgba(225,168,190,.16)')
    c.restore()
  }

  // 柔光奶油白与淡金小星光点缀
  const stars = [
    [98, Math.max(74, h * 0.11), 3.6, true],
    [288, Math.max(68, h * 0.10), 3.2, false],
    [34, Math.round(h * 0.17), 2.8, false],
    [356, Math.round(h * 0.18), 3.0, true],
    [104, h - Math.max(72, h * 0.09), 3.2, false],
    [292, h - Math.max(92, h * 0.12), 3.8, true],
    [172, h - Math.max(106, h * 0.14), 2.8, false]
  ] as const
  for (const [sx, sy, sr, gold] of stars) {
    sparkle(c, sx, sy, sr, gold ? 'rgba(252,224,116,.58)' : 'rgba(255,255,255,.84)')
  }
}

function drawMiniPaw(c: Ctx, x: number, y: number, rx: number, ry: number) {
  oval(c, x, y + 1.2, rx + 1.1, ry + 1.1, '#D5B2BF')
  oval(c, x, y, rx, ry, '#FFF9F4')
  oval(c, x, y + 1, rx * 0.42, ry * 0.42, '#F7B7C1')
  for (const dx of [-rx * 0.42, 0, rx * 0.42]) oval(c, x + dx, y - ry * 0.34, rx * 0.16, ry * 0.24, '#F7B7C1')
}

export class CatHomeScene {
  viewMode: HomeViewMode = 'overview'
  activeFloor = 0
  panelMode: PanelMode = 'none'
  interactTab: InteractTab = 'snack'
  decorFilter: DecorFilter = 'all'
  backpackOpenedAt = 0
  backpackScrollY = 0
  private backpackScrollVel = 0
  private backpackScrollAt = 0

  recordSince?: number
  videoPath?: string
  feedback?: {
    text: string
    since: number
    motion?: CatMotion
    item?: string
    line?: string
    subText?: string
    popText?: string
    bubbleTheme?: BubbleMood
    sticky?: boolean
  }
  guideStep = 0
  roomFlash = -Infinity

  // 聚焦居中猫咪与底部快捷喂食/陪玩托盘状态
  quickTrayMode: QuickTrayMode = 'none'
  quickTrayOpenedAt = 0
  quickTrayScrollX = 0
  private quickTrayScrollVel = 0
  private quickTrayScrollAt = 0
  catSpotlight?: {
    catId: string
    since: number
    fromX: number
    fromFeetY: number
    fromScale: number
    targetX: number
    targetFeetY: number
    targetScale: number
    targetDepth: number
    active: boolean
  }
  private happyFullToggle = new Map<string, number>()

  // 全景上下滑动状态 + 单层超宽房左右/上下滑动与镜头缩放状态
  scrollY = 0
  private scrollVel = 0
  private scrollAt = 0
  roomZoom = 1
  roomScrollX = 0
  roomScrollY = 0
  private roomScrollVel = 0
  private roomScrollVelY = 0
  private roomScrollAt = 0
  private roomScrollTarget?: number
  private roomScrollTargetY?: number
  private roomNeedsCenter = true

  private walks = new Map<string, CatRoam>()
  private towerWalks = new Map<string, CatTowerRoam>()
  private cameraAt = 0
  private focusFrom = new Map<string, number>()

  constructor(readonly save: Save, private readonly enteredAt: number, readonly fromPuzzle = false) {
    if (!save.tutorials.homeGuideDone) this.guideStep = 1
    this.syncActiveFloor()
  }

  get backpackOpen(): boolean {
    return this.panelMode !== 'none'
  }

  get quickTrayOpen(): boolean {
    return this.viewMode === 'floor' && this.quickTrayMode !== 'none' && !this.backpackOpen
  }

  get floorCount(): number {
    return DOLLHOUSE_FLOORS
  }

  private get fitting(): boolean {
    return this.viewMode === 'floor' && this.panelMode === 'interact'
  }

  syncActiveFloor() {
    const maxIdx = this.floorCount - 1
    if (this.activeFloor > maxIdx) this.activeFloor = maxIdx
    if (this.activeFloor < 0) this.activeFloor = 0
  }

  private catalog(): Item[] {
    if (this.panelMode === 'interact') {
      return items.filter(i => i.kind === this.interactTab)
    }
    if (this.panelMode === 'decor') {
      // 装扮面板彻底只展示当前层专属可买 & 已拥有的家具（已摆 -> 已拥有 -> 可购买）
      const rec = floorTheme(this.activeFloor).recommended
      const decor = this.currentFloorDecor()
      const rank = (name: string) => {
        const idx = rec.indexOf(name)
        return idx >= 0 ? idx : 999
      }
      const floorItems = items.filter(i => i.kind === 'room' && rec.includes(i.name))
      const filtered = this.decorFilter === 'owned'
        ? floorItems.filter(i => (this.save.inventory[i.name] ?? 0) > 0)
        : this.decorFilter === 'unowned'
          ? floorItems.filter(i => !(this.save.inventory[i.name] > 0))
          : floorItems
      const group = (item: Item) => {
        if (item.kind === 'room' && decor[item.slot] === item.name) return 0
        if ((this.save.inventory[item.name] ?? 0) > 0) return 1
        return 2
      }
      return [...filtered].sort((a, b) => group(a) - group(b) || rank(a.name) - rank(b.name))
    }
    return []
  }

  backpackRect(h: number): Rect {
    const ph = Math.min(434, Math.max(318, Math.round(h * 0.515)))
    return { x: 10, y: h - ph - 8, w: 370, h: ph }
  }

  backpackTop(h: number): number {
    return this.backpackRect(h).y
  }

  private zoomBarY(h: number): number {
    if (this.backpackOpen) return Math.max(88, this.backpackRect(h).y - 38)
    if (this.quickTrayOpen) return Math.max(88, this.quickTrayRect(h).y - 38)
    return h - 48
  }

  private quickTraySlideY(now?: number): number {
    if (now === undefined) return 0
    return 96 * (1 - Math.min(1, Math.max(0, (now - this.quickTrayOpenedAt) / 180))) ** 2
  }

  quickTrayRect(h: number, now?: number): Rect {
    return { x: 10, y: h - 134 + this.quickTraySlideY(now), w: 370, h: 126 }
  }

  quickTrayCloseRect(tray: Rect): Rect {
    return { x: tray.x + tray.w - 30, y: tray.y - 10, w: 30, h: 30 }
  }

  quickTrayStripRect(h: number, now?: number): Rect {
    const tray = this.quickTrayRect(h, now)
    return { x: tray.x + 10, y: tray.y + 34, w: tray.w - 20, h: 84 }
  }

  private quickTrayShopBtnRect(h: number, now?: number): Rect {
    const strip = this.quickTrayStripRect(h, now)
    return { x: strip.x + strip.w / 2 - 74, y: strip.y + 45, w: 148, h: 30 }
  }

  quickTrayItems(): Item[] {
    if (this.quickTrayMode === 'none') return []
    const kind = this.quickTrayMode === 'feed' ? 'snack' : 'toy'
    return items.filter(i => i.kind === kind && (this.save.inventory[i.name] ?? 0) > 0)
  }

  private quickTrayMetrics(h: number, now?: number) {
    const strip = this.quickTrayStripRect(h, now)
    const list = this.quickTrayItems()
    const pad = 6
    const cardW = 76
    const cardH = 74
    const gap = 8
    const contentW = list.length > 0 ? pad * 2 + list.length * cardW + (list.length - 1) * gap : strip.w
    const maxScroll = Math.max(0, contentW - strip.w)
    return { strip, list, pad, cardW, cardH, gap, contentW, maxScroll }
  }

  maxQuickTrayScroll(h: number): number {
    return this.quickTrayMetrics(h).maxScroll
  }

  private clampQuickTrayScroll(h: number) {
    const max = this.maxQuickTrayScroll(h)
    this.quickTrayScrollX = Math.max(0, Math.min(max, this.quickTrayScrollX))
  }

  scrollQuickTrayBy(dx: number, h: number) {
    const max = this.maxQuickTrayScroll(h)
    this.quickTrayScrollX = Math.max(0, Math.min(max, this.quickTrayScrollX + dx))
  }

  stopQuickTrayScroll() {
    this.quickTrayScrollVel = 0
  }

  flingQuickTray(velocity: number) {
    this.quickTrayScrollVel = Math.max(-2200, Math.min(2200, velocity))
    this.quickTrayScrollAt = Date.now()
  }

  private quickTrayCardRect(i: number, strip: Rect, pad: number, cardW: number, cardH: number, gap: number): Rect {
    return {
      x: strip.x + pad + i * (cardW + gap) - this.quickTrayScrollX,
      y: strip.y + 4,
      w: cardW,
      h: cardH
    }
  }

  openQuickTray(mode: 'feed' | 'play', now: number) {
    if (this.viewMode !== 'floor') return
    if (this.quickTrayMode === mode) {
      this.closeQuickTray()
      return
    }
    this.quickTrayMode = mode
    this.quickTrayOpenedAt = now
    this.quickTrayScrollX = 0
    this.quickTrayScrollVel = 0
  }

  closeQuickTray() {
    this.quickTrayMode = 'none'
    this.quickTrayScrollX = 0
    this.quickTrayScrollVel = 0
  }

  clearCatFocus() {
    this.catSpotlight = undefined
    this.closeQuickTray()
    if (this.feedback?.sticky) {
      this.feedback = undefined
    }
  }

  private interactTabRect(i: number, panel: Rect): Rect {
    const gap = 8
    const innerW = panel.w - 24
    const w = (innerW - gap * 2) / 3
    return { x: panel.x + 12 + i * (w + gap), y: panel.y + 49, w, h: 31 }
  }

  backpackCloseRect(panel: Rect): Rect {
    return { x: panel.x + panel.w - 36, y: panel.y - 12, w: 34, h: 34 }
  }

  private panelAdRect(panel: Rect): Rect {
    if (this.panelMode === 'decor') {
      return { x: panel.x + panel.w - 92, y: panel.y + 85, w: 80, h: 24 }
    }
    return { x: panel.x + 12, y: panel.y + 86, w: panel.w - 24, h: 27 }
  }

  private decorFilterRect(i: number, panel: Rect): Rect {
    const w = 58, gap = 6
    const totalW = w * DECOR_FILTERS.length + gap * (DECOR_FILTERS.length - 1)
    const startX = panel.x + panel.w - 12 - totalW
    return { x: startX + i * (w + gap), y: panel.y + 52, w, h: 26 }
  }

  backpackGridRect(h: number): Rect {
    const panel = this.backpackRect(h)
    const topOffset = this.panelMode === 'decor' ? 115 : 119
    return {
      x: panel.x + 10,
      y: panel.y + topOffset,
      w: panel.w - 20,
      h: Math.max(120, panel.h - topOffset - 10)
    }
  }

  private backpackGridMetrics(h: number) {
    const well = this.backpackGridRect(h)
    const pad = 8
    const scrollBarReserve = 8
    const innerW = well.w - pad * 2 - scrollBarReserve
    const cardW = (innerW - BACKPACK_CARD_GAP * (BACKPACK_COLS - 1)) / BACKPACK_COLS
    const list = this.catalog()
    const rows = Math.ceil(list.length / BACKPACK_COLS)
    const contentH = rows > 0 ? pad * 2 + rows * BACKPACK_CARD_H + (rows - 1) * BACKPACK_CARD_GAP : well.h
    const maxScroll = Math.max(0, contentH - well.h)
    return { well, pad, cardW, rows, contentH, maxScroll, list }
  }

  maxBackpackScroll(h: number): number {
    return this.backpackGridMetrics(h).maxScroll
  }

  private clampBackpackScroll(h: number) {
    const max = this.maxBackpackScroll(h)
    this.backpackScrollY = Math.max(0, Math.min(max, this.backpackScrollY))
  }

  scrollBackpackBy(dy: number, h: number) {
    const max = this.maxBackpackScroll(h)
    this.backpackScrollY = Math.max(0, Math.min(max, this.backpackScrollY + dy))
  }

  stopBackpackScroll() {
    this.backpackScrollVel = 0
  }

  flingBackpack(velocity: number) {
    this.backpackScrollVel = Math.max(-2200, Math.min(2200, velocity))
    this.backpackScrollAt = Date.now()
  }

  setDecorFilter(filter: DecorFilter) {
    this.decorFilter = filter
    this.backpackScrollY = 0
    this.backpackScrollVel = 0
  }

  private backpackCardRect(i: number, well: Rect, pad: number, cardW: number): Rect {
    const col = i % BACKPACK_COLS
    const row = Math.floor(i / BACKPACK_COLS)
    return {
      x: well.x + pad + col * (cardW + BACKPACK_CARD_GAP),
      y: well.y + pad + row * (BACKPACK_CARD_H + BACKPACK_CARD_GAP) - this.backpackScrollY,
      w: cardW,
      h: BACKPACK_CARD_H
    }
  }

  // 四层贴纸小屋自适应取景框（兼顾 390×667 与 390×844，四层完整可见零裁切、无需滚动）
  private overviewMetrics(h: number) {
    const floors = this.floorCount
    const viewTop = OVERVIEW_TOP
    const viewBottom = h - 4
    const imgH = Math.min(h - 6, 780)
    const imgW = Math.min(436, imgH * (9 / 16))
    const finalH = imgW * (16 / 9)
    const imgX = (390 - imgW) / 2
    const imgY = Math.max(4, (h - finalH) / 2 + 12)
    const toX = (nx: number) => imgX + nx * imgW
    const toY = (ny: number) => imgY + ny * finalH
    const floorRect = (f: number): Rect => {
      const z = FLOOR_ZONES[f]
      const x0 = toX(0.232), x1 = toX(0.768)
      const y0 = toY(z.ceilNy), y1 = toY(z.bottomNy)
      return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }
    }
    return { floors, viewTop, viewBottom, maxScroll: 0, imgX, imgY, imgW, imgH: finalH, toX, toY, floorRect }
  }

  maxOverviewScroll(h: number): number {
    return this.overviewMetrics(h).maxScroll
  }

  scrollBy(dy: number, h: number) {
    const max = this.maxOverviewScroll(h)
    this.scrollY = Math.max(0, Math.min(max, this.scrollY + dy))
  }

  stopScroll() {
    this.scrollVel = 0
  }

  fling(velocity: number) {
    this.scrollVel = Math.max(-1800, Math.min(1800, velocity))
    this.scrollAt = Date.now()
  }

  roomWidth(h: number): number {
    // 严格保持 1152×720（1.6:1）原画横纵比（844h 下宽 1350px，任意逻辑高度零拉伸变形）
    return Math.round(h * (1152 / 720))
  }

  private roomScrollBounds(h: number, z = this.roomZoom) {
    const roomW = this.roomWidth(h)
    const visW = 390 / z
    const visH = h / z
    const minX = roomW <= visW ? -(visW - roomW) / 2 : 0
    const maxX = roomW <= visW ? minX : roomW - visW
    const minY = h <= visH ? -(visH - h) / 2 : 0
    const maxY = h <= visH ? minY : h - visH
    return { roomW, visW, visH, minX, maxX, minY, maxY }
  }

  maxRoomScrollX(h: number): number {
    const b = this.roomScrollBounds(h)
    return Math.max(0, b.maxX - b.minX)
  }

  private ensureRoomScroll(h: number) {
    if (this.roomNeedsCenter) {
      this.roomZoom = 1
      const b0 = this.roomScrollBounds(h, 1)
      // 进房默认落在左偏中区（约 14% 处），既能立即看到猫咪、猫窝与窗景，又左右留足超大探索空间。
      this.roomScrollX = Math.round(b0.maxX * 0.14)
      this.roomScrollY = 0
      this.roomNeedsCenter = false
    }
    const b = this.roomScrollBounds(h)
    this.roomScrollX = Math.max(b.minX, Math.min(b.maxX, this.roomScrollX))
    this.roomScrollY = Math.max(b.minY, Math.min(b.maxY, this.roomScrollY))
  }

  screenToWorld(p: Point, h: number): Point {
    this.ensureRoomScroll(h)
    return {
      x: p.x / this.roomZoom + this.roomScrollX,
      y: p.y / this.roomZoom + this.roomScrollY
    }
  }

  worldToScreen(wx: number, wy: number, h: number): Point {
    this.ensureRoomScroll(h)
    return {
      x: (wx - this.roomScrollX) * this.roomZoom,
      y: (wy - this.roomScrollY) * this.roomZoom
    }
  }

  setRoomZoom(nextZoom: number, h: number, focalScreenX = 195, focalScreenY = h * 0.52) {
    this.ensureRoomScroll(h)
    const oldZ = this.roomZoom
    const z = Math.max(ROOM_ZOOM_MIN, Math.min(ROOM_ZOOM_MAX, Math.round(nextZoom * 100) / 100))
    const wx = focalScreenX / oldZ + this.roomScrollX
    const wy = focalScreenY / oldZ + this.roomScrollY
    this.roomZoom = z
    this.roomScrollTarget = undefined
    this.roomScrollTargetY = undefined
    this.roomScrollVel = 0
    this.roomScrollVelY = 0
    this.roomScrollX = wx - focalScreenX / z
    this.roomScrollY = wy - focalScreenY / z
    this.ensureRoomScroll(h)
  }

  zoomRoomBy(delta: number, h: number) {
    const focalY = this.backpackOpen ? (84 + this.backpackTop(h)) * 0.5 : h * 0.52
    this.setRoomZoom(this.roomZoom + delta, h, 195, focalY)
  }

  scrollRoomBy(dx: number, h: number, dy = 0) {
    this.ensureRoomScroll(h)
    this.roomScrollTarget = undefined
    this.roomScrollTargetY = undefined
    const b = this.roomScrollBounds(h)
    this.roomScrollX = Math.max(b.minX, Math.min(b.maxX, this.roomScrollX + dx / this.roomZoom))
    this.roomScrollY = Math.max(b.minY, Math.min(b.maxY, this.roomScrollY + dy / this.roomZoom))
  }

  stopRoomScroll() {
    this.roomScrollVel = 0
    this.roomScrollVelY = 0
    this.roomScrollTarget = undefined
    this.roomScrollTargetY = undefined
  }

  flingRoom(velocityX: number, velocityY = 0) {
    this.roomScrollTarget = undefined
    this.roomScrollTargetY = undefined
    this.roomScrollVel = Math.max(-2200, Math.min(2200, velocityX / this.roomZoom))
    this.roomScrollVelY = Math.max(-1600, Math.min(1600, velocityY / this.roomZoom))
    this.roomScrollAt = Date.now()
  }

  focusSlot(slot: RoomSlot, h: number) {
    this.ensureRoomScroll(h)
    const { layout } = this.stage(h)
    const anchor = layout.slots[slot]
    const b = this.roomScrollBounds(h)
    // 背包在底部展开时将新摆放家具对准上方开阔舞台中央，方便边逛背包边实时看效果！
    const idealScreenY = this.backpackOpen ? Math.round((86 + this.backpackTop(h)) * 0.52) : h * 0.52
    this.roomScrollVel = 0
    this.roomScrollVelY = 0
    this.roomScrollTarget = Math.max(b.minX, Math.min(b.maxX, anchor.x - 195 / this.roomZoom))
    this.roomScrollTargetY = Math.max(b.minY, Math.min(b.maxY, anchor.y - idealScreenY / this.roomZoom))
    this.roomScrollAt = Date.now()
  }

  /** 只读查询某槽位在当前楼层的固定世界坐标与落脚几何，供布局验证与单测使用。 */
  slotGeometry(slot: RoomSlot, h: number) {
    const st = this.stage(h)
    const decor = this.currentFloorDecor()
    const name = decor[slot]
    const anchor = st.layout.slots[slot]
    const standing = slot !== 'wallpaper' && slot !== 'rug' && !isWallDecor(slot, name)
    const footY = standing ? decorFootY(slot, name ?? '', anchor.y, st.floor, st.bottom) : anchor.y
    const depth = floorDepthRatio(footY, st.floor, st.bottom)
    const trap = floorTrapezoidX(this.activeFloor, depth, st.roomW, 0)
    return {
      x: anchor.x,
      y: anchor.y,
      footY,
      floor: st.floor,
      bottom: st.bottom,
      roomW: st.roomW,
      trapMinX: trap.minX,
      trapMaxX: trap.maxX,
      standing
    }
  }

  stepScroll(now: number, h: number): boolean {
    let backpackMoving = false
    if (this.backpackOpen && Math.abs(this.backpackScrollVel) >= 12) {
      const dt = Math.min(0.05, Math.max(0, (now - this.backpackScrollAt) / 1000))
      this.backpackScrollAt = now
      const prev = this.backpackScrollY
      this.scrollBackpackBy(this.backpackScrollVel * dt, h)
      this.backpackScrollVel *= Math.pow(0.002, dt)
      if (this.backpackScrollY === prev) this.backpackScrollVel = 0
      backpackMoving = Math.abs(this.backpackScrollVel) >= 12
    } else if (Math.abs(this.backpackScrollVel) < 12) {
      this.backpackScrollVel = 0
    }
    let quickTrayMoving = false
    if (this.quickTrayOpen && Math.abs(this.quickTrayScrollVel) >= 12) {
      const dt = Math.min(0.05, Math.max(0, (now - this.quickTrayScrollAt) / 1000))
      this.quickTrayScrollAt = now
      const prev = this.quickTrayScrollX
      this.scrollQuickTrayBy(this.quickTrayScrollVel * dt, h)
      this.quickTrayScrollVel *= Math.pow(0.002, dt)
      if (this.quickTrayScrollX === prev) this.quickTrayScrollVel = 0
      quickTrayMoving = Math.abs(this.quickTrayScrollVel) >= 12
    } else if (Math.abs(this.quickTrayScrollVel) < 12) {
      this.quickTrayScrollVel = 0
    }
    const panelMoving = backpackMoving || quickTrayMoving
    if (this.viewMode === 'floor') {
      this.ensureRoomScroll(h)
      const b = this.roomScrollBounds(h)
      if (this.roomScrollTarget !== undefined || this.roomScrollTargetY !== undefined) {
        const elapsed = Math.max(0.008, (now - this.roomScrollAt) / 1000)
        const alpha = 1 - Math.exp(-15 * elapsed)
        this.roomScrollAt = now
        let moving = false
        if (this.roomScrollTarget !== undefined) {
          const diff = this.roomScrollTarget - this.roomScrollX
          if (Math.abs(diff) < 1.2 || Math.abs(diff * (1 - alpha)) < 0.35) {
            this.roomScrollX = this.roomScrollTarget
            this.roomScrollTarget = undefined
          } else {
            this.roomScrollX += diff * alpha
            moving = true
          }
        }
        if (this.roomScrollTargetY !== undefined) {
          const diffY = this.roomScrollTargetY - this.roomScrollY
          if (Math.abs(diffY) < 1.2 || Math.abs(diffY * (1 - alpha)) < 0.35) {
            this.roomScrollY = this.roomScrollTargetY
            this.roomScrollTargetY = undefined
          } else {
            this.roomScrollY += diffY * alpha
            moving = true
          }
        }
        this.ensureRoomScroll(h)
        return moving || panelMoving
      }
      if (Math.abs(this.roomScrollVel) < 12 && Math.abs(this.roomScrollVelY) < 12) {
        this.roomScrollVel = 0
        this.roomScrollVelY = 0
        return panelMoving
      }
      const dt = Math.min(0.05, Math.max(0, (now - this.roomScrollAt) / 1000))
      this.roomScrollAt = now
      const prevX = this.roomScrollX, prevY = this.roomScrollY
      this.roomScrollX = Math.max(b.minX, Math.min(b.maxX, this.roomScrollX + this.roomScrollVel * dt))
      this.roomScrollY = Math.max(b.minY, Math.min(b.maxY, this.roomScrollY + this.roomScrollVelY * dt))
      const decay = Math.pow(0.002, dt)
      this.roomScrollVel *= decay
      this.roomScrollVelY *= decay
      if (this.roomScrollX === prevX) this.roomScrollVel = 0
      if (this.roomScrollY === prevY) this.roomScrollVelY = 0
      return panelMoving || Math.abs(this.roomScrollVel) >= 12 || Math.abs(this.roomScrollVelY) >= 12
    }
    if (this.viewMode !== 'overview' || Math.abs(this.scrollVel) < 12) {
      this.scrollVel = 0
      return panelMoving
    }
    const dt = Math.min(0.05, Math.max(0, (now - this.scrollAt) / 1000))
    this.scrollAt = now
    const prev = this.scrollY
    this.scrollBy(this.scrollVel * dt, h)
    this.scrollVel *= Math.pow(0.002, dt)
    if (this.scrollY === prev) this.scrollVel = 0
    return panelMoving || Math.abs(this.scrollVel) >= 12
  }

  enterFloor(floorIndex: number, now: number) {
    this.syncActiveFloor()
    const idx = Math.max(0, Math.min(this.floorCount - 1, floorIndex))
    this.activeFloor = idx
    this.viewMode = 'floor'
    this.scrollVel = 0
    this.roomScrollVel = 0
    this.roomScrollTarget = undefined
    this.roomNeedsCenter = true
    this.clearCatFocus()
    this.feedback = undefined
    this.walks.clear()
    this.startTransition(now)
    // 优先选中正停留在这一层的猫；若本层暂无访客，则由该层住户猫咪出面迎接！
    const visiting = this.save.cats.find(c => this.towerWalks.get(c.id)?.currentFloor === idx)
    const resident = this.save.cats[idx] ?? this.save.cats[0]
    const target = visiting ?? resident
    if (target) this.save.selectedCatId = target.id
  }

  exitToOverview(now: number) {
    this.viewMode = 'overview'
    this.panelMode = 'none'
    this.clearCatFocus()
    this.feedback = undefined
    this.walks.clear()
    this.startTransition(now)
  }

  switchFloor(delta: number, now: number) {
    if (this.floorCount <= 1) return
    const next = (this.activeFloor + delta + this.floorCount) % this.floorCount
    this.enterFloor(next, now)
  }

  openPanel(mode: 'decor' | 'interact', now: number) {
    if (this.viewMode !== 'floor') return
    this.startTransition(now)
    this.clearCatFocus()
    this.panelMode = mode
    this.backpackOpenedAt = now
    this.backpackScrollY = 0
    this.backpackScrollVel = 0
  }

  closePanel(now: number) {
    if (this.panelMode === 'none') return
    this.startTransition(now)
    this.panelMode = 'none'
  }

  setInteractTab(kind: InteractTab, now: number) {
    this.startTransition(now)
    this.interactTab = kind
    this.backpackScrollY = 0
    this.backpackScrollVel = 0
  }

  private focus(id: string, now: number) {
    return mix(this.focusFrom.get(id) ?? 0, this.fitting && id === this.save.selectedCatId ? 1 : 0, ease((now - this.cameraAt) / 380))
  }

  startTransition(now: number) {
    this.focusFrom = new Map(this.save.cats.map(cat => [cat.id, this.focus(cat.id, now)]))
    this.cameraAt = now
  }

  hold(id: string, now: number, durationMs = 1050) {
    this.walks.get(id)?.hold(now, durationMs)
    this.towerWalks.get(id)?.hold(now, durationMs)
  }

  private ensureWalk(id: string, index: number, now: number) {
    let walk = this.walks.get(id)
    if (!walk) { walk = new CatRoam(index, now); this.walks.set(id, walk) }
    return walk
  }

  private ensureTowerWalk(id: string, index: number, now: number) {
    let tw = this.towerWalks.get(id)
    if (!tw) { tw = new CatTowerRoam(index, index, now); this.towerWalks.set(id, tw) }
    return tw
  }

  private currentFloorDecor() {
    return floorRoom(this.save, this.activeFloor)
  }

  private stage(h: number) {
    const roomW = this.roomWidth(h)
    const fIdx = Math.max(0, Math.min(3, this.activeFloor))
    const hasRoomBg = !!getTreehouseAsset(FLOOR_ROOM_ASSETS[fIdx])
    // 精准对齐新版 1F~4F 水彩原画真实墙脚踢脚线（3F 原画踢脚线略低于 71.5%，按实测 76.2% 校准；无原画兜底保持 71.5% 基线）
    const floor = Math.round(h * (hasRoomBg ? FLOOR_BASEBOARD_RATIO[fIdx] : 0.715))
    const bottom = Math.round(h * 0.96)
    const floorSpan = Math.max(80, bottom - floor)
    const rug = floor + Math.round(floorSpan * 0.50)
    const floorTop = floor + Math.round(floorSpan * 0.10)
    const floorBottom = Math.max(floorTop + 44, bottom - Math.round(floorSpan * 0.14))
    const { minX, maxX } = floorTrapezoidX(this.activeFloor, 0.5, roomW, 38)
    const layout = buildRoomLayout(h, floor, bottom, roomW, this.currentFloorDecor(), this.activeFloor)
    return { roomW, bottom, floor, rug, floorTop, floorBottom, minX, maxX, layout }
  }

  private roamStageFor(st: ReturnType<CatHomeScene['stage']>, occupiedSpots?: ReadonlySet<string>): RoamStage {
    return {
      floorTop: st.floorTop,
      floorBottom: st.floorBottom,
      spots: st.layout.spots,
      occupiedSpots,
      minX: st.minX,
      maxX: st.maxX,
      xBoundsAtDepth: (depth: number) => floorTrapezoidX(this.activeFloor, depth, st.roomW, 38)
    }
  }

  focusCat(catId: string, h: number, now: number, preserveFeedback = false): CatStatusReaction | undefined {
    const idx = this.save.cats.findIndex(c => c.id === catId)
    if (idx < 0 || this.viewMode !== 'floor') return undefined
    const cat = this.save.cats[idx]
    this.ensureRoomScroll(h)
    this.stopRoomScroll()
    const st = this.stage(h)
    const z = this.roomZoom

    const walk = this.ensureWalk(catId, idx, now)
    const roamStage = this.roamStageFor(st)
    let fromX: number
    let fromFeetY: number
    let fromScale: number
    if (this.catSpotlight?.active && this.catSpotlight.catId === catId) {
      const sp = this.catSpotlight
      const t = ease((now - sp.since) / 320)
      fromX = mix(sp.fromX, sp.targetX, t)
      fromFeetY = mix(sp.fromFeetY, sp.targetFeetY, t)
      fromScale = mix(sp.fromScale, sp.targetScale, t)
    } else {
      const curPose = walk.pose(now, cat, true, roamStage)
      fromX = curPose.x
      fromFeetY = curPose.y
      fromScale = curPose.scale
    }

    // 将聚焦主角猫平滑展示在屏幕中央：脚爪扎实落在原画真实木地板梯形内且完整高于底部 126px 快捷托盘
    const fIdx = Math.max(0, Math.min(3, this.activeFloor))
    const hasRoomBg = !!getTreehouseAsset(FLOOR_ROOM_ASSETS[fIdx])
    const wallRatio = hasRoomBg ? FLOOR_BASEBOARD_RATIO[fIdx] : 0.715
    const exactWallY = h * wallRatio
    const minFeetY = Math.ceil(exactWallY) + 1
    const trayTop = this.quickTrayRect(h).y
    const maxSafeFeetY = Math.max(minFeetY, Math.min(st.floorBottom, trayTop - 4))
    const targetFeetY = Math.max(
      minFeetY,
      Math.min(maxSafeFeetY, Math.round(exactWallY + Math.min(6, Math.max(2, (maxSafeFeetY - exactWallY) * 0.15))))
    )
    const physicalDepth = Math.max(0, Math.min(1, (targetFeetY / h - wallRatio) / (0.96 - wallRatio)))
    const floorSpan = Math.max(40, st.floorBottom - st.floorTop)
    const targetDepth = Math.max(0, Math.min(1, (targetFeetY - st.floorTop) / floorSpan))

    // 主角聚焦特写比例：令猫身视觉中心贴近屏幕中线 (195, h / 2)，同时保留头顶气泡与快捷钮避让顶栏
    const minCenterScale = (targetFeetY - h * 0.5) / 132 + 0.08
    const desiredScreenScale = Math.min(1.62, Math.max(1.18, minCenterScale))
    const targetScale = z < 1 ? desiredScreenScale : desiredScreenScale / z

    const { minX, maxX } = floorTrapezoidX(this.activeFloor, physicalDepth, st.roomW, 56)
    const viewCenterX = this.roomScrollX + 195 / z
    const targetX = Math.max(minX, Math.min(maxX, viewCenterX))

    // 若当前视口离木地板边缘过近或处于放大态，平滑调整镜头使猫咪稳稳锁定在画面中央
    const b = this.roomScrollBounds(h)
    const idealScrollX = Math.max(b.minX, Math.min(b.maxX, targetX - 195 / z))
    if (Math.abs(idealScrollX - this.roomScrollX) > 0.2) {
      this.roomScrollTarget = idealScrollX
      this.roomScrollAt = now
    }
    if (Math.abs(this.roomScrollY) > 0.2 || z > 1.02) {
      const idealScreenFeetY = Math.min(trayTop - 4, Math.max(260, targetFeetY))
      const idealScrollY = Math.max(b.minY, Math.min(b.maxY, targetFeetY - idealScreenFeetY / z))
      if (Math.abs(idealScrollY - this.roomScrollY) > 0.2) {
        this.roomScrollTargetY = idealScrollY
        this.roomScrollAt = now
      }
    }

    walk.placeAt(targetX, targetDepth, roamStage, now, STATUS_MOTION_MS)

    if (this.catSpotlight?.catId !== catId) {
      this.closeQuickTray()
    }

    this.catSpotlight = {
      catId,
      since: now,
      fromX,
      fromFeetY,
      fromScale,
      targetX,
      targetFeetY,
      targetScale,
      targetDepth,
      active: true
    }

    const toggleCount = this.happyFullToggle.get(catId) ?? 0
    const reaction = resolveCatStatusReaction(cat, toggleCount)
    if (!preserveFeedback) {
      if (reaction.usedToggle) {
        this.happyFullToggle.set(catId, toggleCount + 1)
      }
      this.feedback = {
        since: now,
        motion: reaction.motion,
        line: reaction.line,
        subText: reaction.subText,
        text: '',
        bubbleTheme: reaction.moodTheme,
        sticky: true
      }
    }
    return reaction
  }

  private quickActionButtons(
    h: number,
    now: number,
    activeActor?: { cat: Cat; x: number; y: number; scale: number }
  ): Array<{ kind: 'feed' | 'play'; action: 'quick-feed' | 'quick-play'; rect: Rect }> {
    if (this.viewMode !== 'floor' || this.backpackOpen || this.guideStep) return []
    if (!this.catSpotlight?.active || !activeActor || activeActor.cat.id !== this.catSpotlight.catId) return []
    const showFeed = activeActor.cat.hunger < 100
    const showPlay = activeActor.cat.mood < 100
    if (!showFeed && !showPlay) return []

    const z = this.roomZoom
    const screenX = (activeActor.x - this.roomScrollX) * z
    const screenY = (activeActor.y - this.roomScrollY) * z
    const sScale = activeActor.scale * z
    const fxAge = this.feedback ? now - this.feedback.since : Infinity
    const fxMaxAge = Math.max(2500, motionDuration(this.feedback?.motion) + 200)
    const fxActive = !!(this.feedback && (fxAge < fxMaxAge || this.feedback.sticky))
    const hasSub = fxActive ? !!this.feedback?.subText : true
    const bubbleH = hasSub ? 47 : 34
    const bubbleBottomY = Math.max(150 + bubbleH, Math.min(screenY - 70 * sScale - 8, h - 180))
    const bubbleTopY = bubbleBottomY - 8 - bubbleH
    const btnW = 102
    const btnH = 34
    const btnY = Math.max(94, Math.round(bubbleTopY - btnH - 10))
    const gap = 12
    const halfSpan = showFeed && showPlay ? btnW + gap / 2 : btnW / 2
    const cx = Math.max(68 + halfSpan, Math.min(320 - halfSpan, Math.round(screenX)))

    if (showFeed && showPlay) {
      return [
        { kind: 'feed', action: 'quick-feed', rect: { x: cx - btnW - gap / 2, y: btnY, w: btnW, h: btnH } },
        { kind: 'play', action: 'quick-play', rect: { x: cx + gap / 2, y: btnY, w: btnW, h: btnH } }
      ]
    }
    const kind = showFeed ? 'feed' : 'play'
    return [
      { kind, action: showFeed ? 'quick-feed' : 'quick-play', rect: { x: cx - btnW / 2, y: btnY, w: btnW, h: btnH } }
    ]
  }

  callCatToSpot(catId: string, spotId: string, h: number, now: number): RoomSpot | undefined {
    const idx = this.save.cats.findIndex(c => c.id === catId)
    if (idx < 0) return undefined
    const st = this.stage(h)
    const spot = st.layout.spots.find(s => s.id === spotId)
    if (!spot) return undefined
    this.clearCatFocus()
    const walk = this.ensureWalk(catId, idx, now)
    walk.goToSpot(spot, this.roamStageFor(st), now)
    return spot
  }

  private basketSway(now: number) {
    const occupied = this.save.cats.some(cat => this.walks.get(cat.id)?.currentSpotId === 'basket')
    return Math.sin(now / (occupied ? 920 : 1500)) * (occupied ? 5.2 : 1.4)
  }

  // 当前楼层可见的猫咪：包含正停留在这一层的串门猫 + 当前选中猫（确保总有猫互动）
  private catsOnActiveFloor(now: number) {
    const active = currentCat(this.save)
    const resident = this.save.cats[this.activeFloor]
    const list = this.save.cats.filter((cat, i) => {
      const tw = this.ensureTowerWalk(cat.id, i, now)
      return tw.currentFloor === this.activeFloor || cat === active || cat === resident
    })
    return list.length ? list : this.save.cats.slice(0, 1)
  }

  private actors(h: number, now: number, cachedStage?: ReturnType<CatHomeScene['stage']>) {
    this.ensureRoomScroll(h)
    const st = cachedStage ?? this.stage(h)
    const { bottom } = st
    const main = this.save.selectedCatId!
    const focus = this.focus(main, now)
    const visibleCats = this.catsOnActiveFloor(now)
    const occupied = new Set<string>()
    for (const cat of visibleCats) {
      const sid = this.walks.get(cat.id)?.currentSpotId
      if (sid) occupied.add(sid)
    }
    const basketSway = this.basketSway(now)
    return visibleCats.map(cat => {
      const i = this.save.cats.indexOf(cat)
      const walk = this.ensureWalk(cat.id, i, now)
      const f = this.focus(cat.id, now)
      const spotlight = this.catSpotlight?.active && this.catSpotlight.catId === cat.id ? this.catSpotlight : undefined
      const othersOccupied = new Set(occupied)
      if (walk.currentSpotId) othersOccupied.delete(walk.currentSpotId)
      const roam = walk.pose(now, cat, !!this.guideStep || f > .001 || !!spotlight, this.roamStageFor(st, othersOccupied))
      const inBasket = roam.spotId === 'basket' && (roam.mode === 'nap' || roam.mode === 'perch')
      const swayX = inBasket ? basketSway : 0
      // 穿搭试衣时背包在底部展开，选中猫自然滑向上方开阔舞台正中央特写展示，绝不被背包遮挡！
      const z = this.roomZoom
      const topAvail = this.backpackOpen ? Math.max(200, this.backpackTop(h) - 86) : bottom - 180
      const fitScale = Math.min(0.95, Math.max(0.68, topAvail / 225)) / z
      const fitScreenY = this.backpackOpen ? Math.round(86 + topAvail * 0.56) : Math.min(bottom - 130, 355)
      let scale = mix(roam.scale, fitScale, f)
      const roamCenterY = roam.y - 62 * roam.scale
      let x = mix(roam.x + swayX, this.roomScrollX + 195 / z, f)
      let y = mix(roamCenterY, this.roomScrollY + fitScreenY / z, f)
      let feetY = y + 62 * scale
      if (spotlight && f <= .001) {
        const spT = ease((now - spotlight.since) / 320)
        x = mix(spotlight.fromX, spotlight.targetX, spT)
        feetY = mix(spotlight.fromFeetY, spotlight.targetFeetY, spT)
        scale = mix(spotlight.fromScale, spotlight.targetScale, spT)
        y = feetY - 62 * scale
      }
      const age = this.feedback ? now - this.feedback.since : Infinity
      const dur = motionDuration(this.feedback?.motion)
      const motion = cat.id === main && age < dur ? this.feedback?.motion : undefined
      const clock = now + i * 431
      const sitting = !!motion || f > .01 || !!this.guideStep || !!spotlight
      const body = { ...roam, face: sitting ? 1 : roam.face, mode: sitting ? undefined : roam.mode, lift: sitting ? 0 : roam.lift }
      return { cat, roam, body, motion, clock, x, y, feetY, scale, focus: f, spotlighted: !!spotlight, inBasket: inBasket && !sitting, alpha: 1 - Math.max(0, focus - f) }
    }).sort((a, b) => a.focus - b.focus || a.feetY - b.feetY)
  }

  private guideButton(h: number): Rect {
    const top = Math.min(h - 178, this.guideStep === 1 ? 190 : this.guideStep === 2 ? 236 : 168)
    return { x: 185, y: top + 97, w: 154, h: 43 }
  }

  actionAt(p: Point, h: number, now: number): string | undefined {
    this.syncActiveFloor()
    if (this.guideStep) {
      if (inside(p, guideSkip)) return 'guide-skip'
      if (inside(p, this.guideButton(h))) return 'guide-next'
      return
    }

    // 顶栏公共按钮
    if (inside(p, backBtn)) return this.viewMode === 'floor' ? 'floor-overview' : 'back'
    if (inside(p, soundBtn)) return 'sound'

    // 单层楼顶栏楼层切换 + 非装扮态猫名/饥饿/开心点击 + 镜头放大/缩小/复位
    if (this.viewMode === 'floor') {
      if (this.floorCount > 1) {
        if (inside(p, floorPrevBtn)) return 'floor-prev'
        if (inside(p, floorNextBtn)) return 'floor-next'
      }
      if (!(this.backpackOpen && this.panelMode === 'decor')) {
        if (inside(p, catNameBtn)) return 'edit-name'
        if (inside(p, catHungerBtn)) return 'status-hunger'
        if (inside(p, catMoodBtn)) return 'status-mood'
      }
      const zy = this.zoomBarY(h)
      if (inside(p, zoomOutBtn(zy))) return 'room-zoom-out'
      if (inside(p, zoomResetBtn(zy))) return 'room-zoom-reset'
      if (inside(p, zoomInBtn(zy))) return 'room-zoom-in'
    }

    // 「装扮 / 互动」底部面板展开时优先拦截面板内点击（含顶部浮出的珊瑚粉关闭圆球）；点上方空白平滑收起
    if (this.backpackOpen) {
      const panel = this.backpackRect(h)
      if (inside(p, this.backpackCloseRect(panel))) return 'panel-close'
      if (inside(p, panel)) {
        if (this.panelMode === 'interact') {
          const tabIdx = INTERACT_TABS.findIndex((_, i) => inside(p, this.interactTabRect(i, panel)))
          if (tabIdx >= 0) return 'interact-tab-' + INTERACT_TABS[tabIdx].kind
          if (inside(p, this.panelAdRect(panel)) && this.save.daily.shopAdCount < 3) {
            return 'shop-ad'
          }
        } else if (this.panelMode === 'decor') {
          const dfIdx = DECOR_FILTERS.findIndex((_, i) => inside(p, this.decorFilterRect(i, panel)))
          if (dfIdx >= 0) return 'decor-filter-' + DECOR_FILTERS[dfIdx].id
          if (inside(p, this.panelAdRect(panel)) && this.save.daily.shopAdCount < 3) {
            return 'shop-ad'
          }
        }
        const m = this.backpackGridMetrics(h)
        this.clampBackpackScroll(h)
        if (inside(p, m.well)) {
          for (let i = 0; i < m.list.length; i++) {
            const card = this.backpackCardRect(i, m.well, m.pad, m.cardW)
            if (card.y + card.h < m.well.y || card.y > m.well.y + m.well.h) continue
            if (inside(p, card)) return 'item-' + m.list[i].name
          }
        }
        return
      }
      // 面板展开时，点上方舞台的小猫仍可抚摸；短点空白收起面板（拖动则平移上方房间）
      if (this.viewMode === 'floor') {
        const wp = this.screenToWorld(p, h)
        for (const a of this.actors(h, now).reverse()) {
          if (a.alpha <= .5) continue
          const body = catBodyPose(a.clock, a.motion, now - (this.feedback?.since ?? now), a.body)
          const dx = ((wp.x - a.x) / a.scale - body.dx) / body.sx
          const dy = ((wp.y - a.y) / a.scale - 62 + body.lift) / body.sy + 62
          if (hitTestCat(dx, dy, body.quad)) return 'pet-' + a.cat.id
        }
      }
      return 'panel-close'
    }

    // 右侧悬浮功能键（仅保留领养中心 + 晒猫，全景页不再放置背包！）
    const hasAdoption = this.save.cats.length < breeds.length
    if (hasAdoption && inside(p, adoptionBtnRect)) return 'adoption'
    if (inside(p, recordBtnRect(hasAdoption))) return 'record'

    // 模式 A：全景树屋 —— 点击「布置」直接进房开本层装扮；点击楼层任意处进房玩耍
    if (this.viewMode === 'overview') {
      const m = this.overviewMetrics(h)
      if (p.y >= m.viewTop && p.y <= m.viewBottom) {
        for (let f = m.floors - 1; f >= 0; f--) {
          const r = m.floorRect(f)
          if (inside(p, decorateBtnForFloor(r))) return 'floor-decorate-' + f
          if (inside(p, r)) return 'floor-enter-' + f
        }
      }
      return
    }

    // 模式 B：单层宽房画面 —— 底部快捷喂食/陪玩托盘 -> 头顶快捷钮 -> 左侧「装扮 / 互动」与猫头像 -> 摸猫 -> 家具互动
    if (this.quickTrayOpen) {
      const tray = this.quickTrayRect(h, now)
      if (inside(p, this.quickTrayCloseRect(tray))) return 'quick-tray-close'
      if (inside(p, tray)) {
        const m = this.quickTrayMetrics(h, now)
        this.clampQuickTrayScroll(h)
        if (m.list.length === 0) {
          if (inside(p, this.quickTrayShopBtnRect(h, now))) return 'quick-go-shop'
          return
        }
        if (inside(p, m.strip)) {
          for (let i = 0; i < m.list.length; i++) {
            const card = this.quickTrayCardRect(i, m.strip, m.pad, m.cardW, m.cardH, m.gap)
            if (card.x + card.w < m.strip.x || card.x > m.strip.x + m.strip.w) continue
            if (inside(p, card)) return 'quick-item-' + m.list[i].name
          }
        }
        return
      }
    }

    if (inside(p, decorBtnRect)) return 'open-decor'
    if (inside(p, interactBtnRect)) return 'open-interact'
    this.ensureRoomScroll(h)
    if (this.save.cats.length > 0) {
      const i = this.save.cats.findIndex((_, idx) => inside(p, portraitRect(idx)))
      if (i >= 0) return 'select-' + this.save.cats[i].id
    }

    const actors = this.actors(h, now)
    const activeCat = currentCat(this.save) ?? this.save.cats[0]
    const activeActor = actors.find(a => a.cat === activeCat) ?? actors[0]
    for (const qbtn of this.quickActionButtons(h, now, activeActor)) {
      const hitRect: Rect = { x: qbtn.rect.x - 2, y: qbtn.rect.y - 3, w: qbtn.rect.w + 4, h: qbtn.rect.h + 6 }
      if (inside(p, hitRect)) return qbtn.action
    }

    const wp = this.screenToWorld(p, h)
    for (const a of [...actors].reverse()) {
      if (a.alpha <= .5) continue
      const body = catBodyPose(a.clock, a.motion, now - (this.feedback?.since ?? now), a.body, this.feedback?.item)
      const dx = ((wp.x - a.x) / a.scale - body.dx) / body.sx
      const dy = ((wp.y - a.y) / a.scale - 62 + body.lift) / body.sy + 62
      if (hitTestCat(dx, dy, body.quad)) return 'pet-' + a.cat.id
    }
    if (!this.fitting) {
      const { layout } = this.stage(h)
      for (const target of layout.tapTargets) {
        if (target.hit ? target.hit(wp) : inside(wp, target.rect)) return 'spot-' + target.spot.id
      }
    }
    if (this.quickTrayOpen) return 'quick-tray-close'
    if (this.catSpotlight?.active) return 'spotlight-clear'
  }

  draw(c: Ctx, h: number, bounds: Rect, now: number, pressed?: string) {
    this.syncActiveFloor()
    const cat = currentCat(this.save) ?? this.save.cats[0]
    if (!cat) return

    if (this.viewMode === 'overview') {
      this.drawOverview(c, h, bounds, now, pressed)
    } else {
      this.drawFloorDetail(c, h, bounds, now, pressed, cat)
    }

    // 悬浮功能按钮（面板收起时显示；单层左侧放「装扮 / 互动」，全景清爽无背包）
    const hasAdoption = this.save.cats.length < breeds.length
    if (!this.backpackOpen) {
      if (this.viewMode === 'floor') {
        wallBadge(
          c,
          decorBtnRect,
          '装扮',
          '#F5EBFC',
          '#E3C8F3',
          '#BE94D2',
          (cx, cy) => drawDecorIcon(c, cx, cy),
          false,
          pressed === 'open-decor'
        )
        wallBadge(
          c,
          interactBtnRect,
          '互动',
          '#FFF3F6',
          '#FCD4E1',
          '#E292AA',
          (cx, cy) => drawInteractIcon(c, cx, cy),
          false,
          pressed === 'open-interact'
        )
      }
      if (hasAdoption) {
        wallBadge(c, adoptionBtnRect, '领养中心', macaron.lemonLight, '#FDE0D2', '#E49B8C', (cx, cy) => {
          catFace(c, breeds[0], cx - 2, cy + 2, .18, now)
          oval(c, cx + 11, cy - 9, 6.5, 6.5, '#72B585')
          c.strokeStyle = '#FFFDFB'; c.lineWidth = 1.8; c.beginPath()
          c.moveTo(cx + 8, cy - 9); c.lineTo(cx + 14, cy - 9); c.moveTo(cx + 11, cy - 12); c.lineTo(cx + 11, cy - 6); c.stroke()
        }, canAdoptFree(this.save))
      }
      const recording = this.recordSince !== undefined
      const sec = Math.floor(Math.max(0, now - (this.recordSince ?? now)) / 1000)
      const time = [Math.floor(sec / 60), sec % 60].map(v => String(v).padStart(2, '0')).join(':')
      wallBadge(c, recordBtnRect(hasAdoption), recording ? time : this.videoPath ? '分享' : '晒猫',
        recording ? '#F27C88' : '#FFF2F7', recording ? '#CE5160' : '#FBD1DF', recording ? '#A93C4B' : '#DF8EA8',
        (cx, cy) => {
          box(c, cx - 9, cy - 6, 14, 12, 3.2, recording ? '#FFF8F9' : '#9B566E')
          c.beginPath(); c.moveTo(cx + 5, cy - 3); c.lineTo(cx + 11, cy - 6); c.lineTo(cx + 11, cy + 6); c.lineTo(cx + 5, cy + 3); c.closePath()
          c.fillStyle = recording ? '#FFF8F9' : '#9B566E'; c.fill()
          oval(c, cx - 2, cy, 3, 3, recording ? '#D15362' : '#FFE7EE')
          if (recording) oval(c, cx + 12, cy - 12, 3.5 + Math.sin(now / 220), 3.5 + Math.sin(now / 220), '#FFE3EA')
        })
    }

    // 底部轻巧快捷喂食/陪玩托盘（不遮挡居中猫咪）
    if (this.quickTrayOpen) {
      this.drawQuickTray(c, h, now, pressed)
    }

    // 底部展开的「装扮 / 互动」马卡龙猫耳面板
    if (this.backpackOpen) {
      this.drawBackpackPanel(c, h, now)
    }

    // 入场轻暖光淡入
    const fade = 1 - Math.min(1, Math.max(0, (now - this.enteredAt) / 200))
    if (fade > 0) {
      c.save(); c.globalAlpha = fade * .72; c.fillStyle = '#FFF4DE'
      c.fillRect(bounds.x, bounds.y, bounds.w, bounds.h); c.restore()
    }
    if (this.guideStep) this.drawGuide(c, h, bounds, now)
  }

  private drawTopBar(c: Ctx, _now: number, pressed: string | undefined, _cat: Save['cats'][number]) {
    // 1) 左上返回图标钮（全景回主页用可爱小屋图标，回拼图/回全景用圆润返回箭头，零多余文字）
    const backDy = pressed === 'back' || pressed === 'floor-overview' ? 1.5 : 0
    const backR: Rect = { ...backBtn, y: backBtn.y + backDy }
    drawMiniCatEars(c, backR.x + 11, backR.x + backR.w - 11, backR.y + 1, '#E292AA', '#FFFDFB', '#FAC5D5', 0.54)
    raised(c, backR, 17, '#FFFDFB', '#FCE0EB', '#E292AA', 2 - backDy * .5)
    innerGloss(c, backR, 17, 2)
    if (this.viewMode === 'overview' && !this.fromPuzzle) {
      drawHomeIcon(c, backR.x + backR.w / 2, backR.y + 17.5)
    } else {
      drawBackArrowIcon(c, backR.x + backR.w / 2, backR.y + 17)
    }

    // 2) 中央标题 / 楼层切换主胶囊（全景展示小屋总览；进入楼层后直接升级为极简楼层切换栏！）
    if (this.viewMode === 'overview') {
      raised(c, centerPill, 17, '#FFFDFB', '#F9EBF4', '#DFA6BC', 2)
      innerGloss(c, centerPill, 17, 2)
      oval(c, centerPill.x + 20, centerPill.y + 17, 10.5, 10.5, '#FFF5F8')
      icon(c, 'paw', centerPill.x + 20, centerPill.y + 17.2, 13.5, '#EC7494')
      label(c, '猫咪小屋 · ' + this.save.cats.length + '只猫', centerPill.x + 36, centerPill.y + 17.5, 13.5, '#6E3C4A', true, 'left', 132)
    } else {
      const theme = floorTheme(this.activeFloor)
      raised(c, centerPill, 17, '#FFFDFB', '#F3E7FA', '#C7A0D8', 2)
      innerGloss(c, centerPill, 17, 2)
      if (this.floorCount > 1) {
        drawFloorChevron(c, floorPrevBtn.x + 16, floorPrevBtn.y + 17, -1)
        drawFloorChevron(c, floorNextBtn.x + floorNextBtn.w - 16, floorNextBtn.y + 17, 1)
      }
      label(c, (this.activeFloor + 1) + 'F ' + theme.shortTitle, centerPill.x + centerPill.w / 2, centerPill.y + 17.5, 13.5, '#6E3C4A', true, 'center', 108)
    }

    // 3) 小鱼干胶囊（与首页顶栏小鱼干胶囊 100% 同源配色 + 角落迷你猫爪点缀）
    raised(c, coinsPill, 17, macaron.lemonLight, macaron.lemon, '#D6B768', 2)
    innerGloss(c, coinsPill, 17, 2)
    oval(c, coinsPill.x + 18, coinsPill.y + 17, 10.2, 10.2, '#F5C45D')
    icon(c, 'fish', coinsPill.x + 18, coinsPill.y + 17, 14.5, macaron.ink)
    label(c, String(this.save.coins), coinsPill.x + 58, coinsPill.y + 17.5, 14, macaron.ink, true, 'center', 56)
    drawCornerPawDot(c, coinsPill.x + coinsPill.w - 4, coinsPill.y + 3, 5.2)

    // 4) 声音开关圆钮（与首页左上香芋紫陶瓷圆钮同款质感）
    const sDy = pressed === 'sound' ? 1.5 : 0
    const soundR: Rect = { ...soundBtn, y: soundBtn.y + sDy }
    raised(c, soundR, 17, '#F6EAFD', '#DFC4EC', '#B692CC', 2 - sDy * .5)
    innerGloss(c, soundR, 17, 2)
    icon(c, this.save.muted ? 'mute' : 'sound', soundR.x + soundR.w / 2, soundR.y + 17, 17.5, this.save.muted ? '#8D6CA4' : macaron.white)
  }

  private drawOverview(c: Ctx, h: number, bounds: Rect, now: number, pressed?: string) {
    // 1) 与新猫耳树屋插画无缝融合的樱粉暖奶草地渐变压底（兼容超宽/超长任意真机屏幕）
    const grad = c.createLinearGradient(0, bounds.y, 0, bounds.y + bounds.h)
    grad.addColorStop(0, '#FDE4E6')
    grad.addColorStop(0.28, '#FEF1EC')
    grad.addColorStop(0.72, '#FFF7EC')
    grad.addColorStop(1, '#D5E9BE')
    c.fillStyle = grad
    c.fillRect(bounds.x, bounds.y, bounds.w, bounds.h)

    const m = this.overviewMetrics(h)
    const houseImg = getTreehouseAsset('house-bg')

    // 2) 贴纸绘本风四层木质猫咪小屋整图铺设
    if (houseImg) {
      c.drawImage(houseImg, m.imgX, m.imgY, m.imgW, m.imgH)
    } else {
      // 兜底可爱四层小屋轮廓（单测或首帧加载前）
      const bx = m.toX(0.16), bw = m.toX(0.86) - bx
      const topY = m.toY(0.21), botY = m.toY(0.89)
      box(c, bx, topY, bw, botY - topY, 16, '#FFF7EA', '#B48862', 2.4)
      for (let f = 0; f < m.floors; f++) {
        const r = m.floorRect(f)
        box(c, r.x, r.y + r.h - 6, r.w, 6, 3, '#DFB689', '#A87D59', 1.2)
      }
    }

    // 3) 固定 4 层主题楼层门牌 + 每层独立装扮微缩呈现 + 「布置」按钮
    for (let f = 0; f < m.floors; f++) {
      const z = FLOOR_ZONES[f]
      const rect = m.floorRect(f)
      const theme = floorTheme(f)
      drawHouseFloorDecor(
        c,
        rect,
        f,
        theme.title,
        floorRoom(this.save, f),
        now,
        pressed === 'floor-enter-' + f,
        pressed === 'floor-decorate-' + f,
        m.toY(z.backNy),
        m.toY(z.walkNy),
        z.stairSide
      )
    }

    // 4) 全景 4 层间自由漫步、沿画中双段木梯上下爬楼的 4 帧迈步猫咪们
    const catScale = Math.max(0.32, Math.min(0.42, m.imgW / 1060))
    const poses = this.save.cats.map((cat, i) => {
      const tw = this.ensureTowerWalk(cat.id, i, now)
      const pose = tw.pose(now, m.floors, !!this.guideStep)
      const x = m.toX(pose.nx)
      const feetY = m.toY(pose.ny)
      const y = feetY - 62 * catScale
      return { cat, i, pose, x, y, feetY, scale: catScale }
    }).sort((a, b) => a.feetY - b.feetY)

    for (const a of poses) {
      const profile = breeds.find(b => b.id === a.cat.breed)!
      const clock = now + a.i * 397
      drawCat(c, profile, a.cat.equipped, a.x, a.y, a.scale, clock, undefined, 0, '', {
        face: a.pose.face,
        stride: a.pose.stride,
        stridePhase: a.pose.stridePhase,
        hopPhase: a.pose.hopPhase,
        squash: a.pose.squash,
        lift: a.pose.lift,
        mode: a.pose.mode,
        play: a.pose.play
      })
      if (a.pose.mode === 'selfPlay') {
        if (a.pose.playProp === 'butterfly') {
          drawButterfly(c, a.x + a.pose.face * (44 + 12 * a.pose.play) * a.scale, a.y + (2 - 18 * a.pose.play) * a.scale, clock)
        } else {
          const bx = a.x + a.pose.face * (44 + 14 * a.pose.play) * a.scale
          const by = a.y + 46 * a.scale
          c.save(); c.translate(bx, by); c.rotate(a.pose.face * a.pose.play * 2.4); itemArt(c, '毛线球', 0, 0, .40); c.restore()
        }
      }
      if (a.pose.mode === 'nap') {
        const zPhase = (clock % 2200) / 2200
        c.save(); c.globalAlpha = (1 - zPhase) * .85
        label(c, 'z', a.x + 22 * a.scale, a.y - 28 * a.scale - zPhase * 12, 9.5, '#96735B', true, 'center')
        label(c, 'Z', a.x + 30 * a.scale, a.y - 38 * a.scale - zPhase * 15, 11, '#96735B', true, 'center')
        c.restore()
      }
      if (a.pose.line && !this.guideStep && !this.backpackOpen) {
        drawSpeechBubble(c, {
          cx: a.x,
          bottomY: a.y - 50 * a.scale,
          text: a.pose.line,
          mood: 'neutral',
          now,
          ageMs: 300,
          tailTargetX: a.x,
          minX: m.toX(0.24),
          maxX: m.toX(0.76),
          compact: true
        })
      }
    }

    this.drawTopBar(c, now, pressed, currentCat(this.save) ?? this.save.cats[0])

    const fx = this.feedback, age = fx ? now - fx.since : Infinity
    if (fx && age < 2400 && fx.text) {
      drawRibbonToast(c, 180, 67, fx.text, 256, now, age)
    }
  }

  private drawFloorDetail(c: Ctx, h: number, bounds: Rect, now: number, pressed: string | undefined, cat: Save['cats'][number]) {
    this.ensureRoomScroll(h)
    const st = this.stage(h)
    const { roomW, floor, bottom, layout } = st
    const decor = this.currentFloorDecor()
    const actors = this.actors(h, now, st)
    const basketSway = this.basketSway(now)
    const z = this.roomZoom
    const scrollX = this.roomScrollX
    const scrollY = this.roomScrollY
    const visX0 = scrollX - 120
    const visX1 = scrollX + 390 / z + 120

    // 柔和梦幻粉奶香芋水彩纸纹渐变底衬（替代上下左右镜像拉伸，缩放时呈现精致绘本留白）
    drawRoomCanvasBackdrop(c, bounds, h)

    // 房间在屏幕坐标系下的真实 1:1 原始比例画幅 (0..roomW, 0..h)
    const roomLeft = -scrollX * z
    const roomTop = -scrollY * z
    const roomScreenW = roomW * z
    const roomScreenH = h * z
    const showRoomFrame = z < 0.995
    const frameRadius = Math.min(18, roomScreenW * 0.5, roomScreenH * 0.5)

    // 缩放到露出房间边界时：绘制柔和绘本双层圆角画框外层投影与奶油白内衬边，并用 roundedPath 裁剪房间内容
    if (showRoomFrame) {
      const mat = 5
      box(c, roomLeft - 8, roomTop + 4, roomScreenW + 16, roomScreenH + 14, frameRadius + 8, 'rgba(186,124,148,.10)')
      box(c, roomLeft - 5, roomTop + 3, roomScreenW + 10, roomScreenH + 10, frameRadius + 5, 'rgba(176,112,138,.14)')
      box(c, roomLeft - 2.5, roomTop + 1.5, roomScreenW + 5, roomScreenH + 5, frameRadius + 3, 'rgba(162,98,124,.12)')
      box(c, roomLeft - mat, roomTop - mat, roomScreenW + mat * 2, roomScreenH + mat * 2, frameRadius + mat, '#FFFDFB', '#DFB0C0', 1.6)
      box(c, roomLeft - mat + 2, roomTop - mat + 2, roomScreenW + (mat - 2) * 2, roomScreenH + (mat - 2) * 2, frameRadius + mat - 2, '', 'rgba(255,255,255,.86)', 1)
      c.save()
      c.beginPath()
      roundedPath(c, roomLeft, roomTop, roomScreenW, roomScreenH, frameRadius)
      c.clip()
    }

    // 1) 超宽全景楼层背景 + 墙饰 + 地毯（严格 1:1 原始比例按 roomZoom + scrollX/Y 镜头变换）
    const worldVis: Rect = {
      x: scrollX + bounds.x / z,
      y: scrollY + bounds.y / z,
      w: bounds.w / z,
      h: bounds.h / z
    }
    let bgCoverBounds: Rect | undefined
    if (!showRoomFrame) {
      const sb = this.roomScrollBounds(h, z)
      const reachX0 = Math.min(0, sb.minX + bounds.x / z, worldVis.x)
      const reachX1 = Math.max(roomW, sb.maxX + (bounds.x + bounds.w) / z, worldVis.x + worldVis.w)
      const reachY0 = Math.min(0, sb.minY + bounds.y / z, worldVis.y)
      const reachY1 = Math.max(h, sb.maxY + (bounds.y + bounds.h) / z, worldVis.y + worldVis.h)
      if (reachX0 < 0 || reachX1 > roomW || reachY0 < 0 || reachY1 > h) {
        bgCoverBounds = { x: reachX0, y: reachY0, w: reachX1 - reachX0, h: reachY1 - reachY0 }
      }
    }
    c.save()
    c.scale(z, z)
    c.translate(-scrollX, -scrollY)
    drawRoomBackdrop(c, worldVis, h, floor, bottom, now, decor, layout, this.activeFloor, scrollX, scrollY, z, bgCoverBounds)
    if (now - this.roomFlash < 800) {
      const p = (now - this.roomFlash) / 800
      c.save(); c.globalAlpha = 1 - p
      for (let i = 0; i < 32; i++) {
        const sx = 24 + i * ((roomW - 48) / 31)
        if (sx < visX0 || sx > visX1) continue
        sparkle(c, sx, floor + Math.sin(i * 9) * 64 - p * 35, 3 + i % 4, '#FFDC82')
      }
      c.restore()
    }
    c.restore()

    // 2) 真 2.5D 深度排序舞台（视口裁剪 + 落地家具与小猫按脚底 Y 交错前后遮挡！）
    const fx = this.feedback, age = fx ? now - fx.since : Infinity
    const activeActor = actors.find(a => a.cat === cat) ?? actors[0]
    const standingSlots: RoomSlot[] = ['cabinet', 'furniture', 'plant', 'lamp', 'table', 'bed', 'play']
    if (decor.decor === '花架绿植') standingSlots.push('decor')

    const furnitureFootMap = new Map<string, number>()
    const stageEntries: Array<{ sortY: number; draw: () => void }> = []

    for (const slot of standingSlots) {
      const name = decor[slot]
      if (!name) continue
      const anchor = layout.slots[slot]
      const footY = decorFootY(slot, name, anchor.y, floor, bottom)
      if (slot === 'furniture') {
        furnitureFootMap.set('tree', footY)
        furnitureFootMap.set('basket', footY)
        furnitureFootMap.set('telescope', footY)
        furnitureFootMap.set('cart', footY)
      } else {
        furnitureFootMap.set(slot, footY)
      }
      // 离屏家具直接跳过绘制，滑屏与双指缩放大幅提速！
      if (anchor.x < visX0 || anchor.x > visX1) continue
      stageEntries.push({
        sortY: footY,
        draw: () => {
          c.save()
          c.scale(z, z)
          c.translate(-scrollX, -scrollY)
          drawStandingDecor(c, slot, name, anchor.x, anchor.y, floor, bottom, basketSway, now)
          c.restore()
        }
      })
    }

    for (const a of actors) {
      if (a.alpha <= 0) continue
      if (a.focus < 0.01 && (a.x < visX0 || a.x > visX1)) continue
      const active = a.cat === cat, m = a.motion
      const { roam: r } = a
      const sx = (a.x - scrollX) * z
      const sy = (a.y - scrollY) * z
      const sScale = a.scale * z
      const sFeetY = (a.feetY - scrollY) * z
      const perchedFoot = r.spotId ? furnitureFootMap.get(r.spotId) : undefined
      const catSortY = a.focus > 0.01 ? bottom + 50 : a.spotlighted ? Math.max(a.feetY, bottom - 2) : Math.max(a.feetY, perchedFoot !== undefined ? perchedFoot + 1 : a.feetY)
      stageEntries.push({
        sortY: catSortY,
        draw: () => {
          c.save(); c.globalAlpha = a.alpha
          if (a.focus > 0) {
            const glow = c.createRadialGradient(sx, sy, 8, sx, sy, 118 * sScale)
            glow.addColorStop(0, 'rgba(255,238,166,' + .92 * a.focus + ')')
            glow.addColorStop(1, 'rgba(255,222,135,0)')
            c.fillStyle = glow; c.fillRect(sx - 140, sy - 140, 280, 280)
          } else if (a.spotlighted) {
            // 居中聚焦柔和暖光光晕（脚底暖金地面柔光 + 身后暖桃光环，纯径向渐变零 shadowBlur）
            const spPulse = 0.94 + 0.06 * Math.sin(now / 720)
            drawSoftEllipseGradient(
              c,
              sx,
              sFeetY + 2 * sScale,
              76 * sScale * spPulse,
              21 * sScale * spPulse,
              'rgba(255,236,176,.56)',
              'rgba(255,216,178,.24)',
              'rgba(255,216,178,0)'
            )
            const haloR = 104 * sScale * spPulse
            const halo = c.createRadialGradient(sx, sy + 4 * sScale, 10, sx, sy + 4 * sScale, haloR)
            halo.addColorStop(0, 'rgba(255,244,204,.58)')
            halo.addColorStop(0.55, 'rgba(255,224,196,.24)')
            halo.addColorStop(1, 'rgba(255,224,196,0)')
            c.fillStyle = halo
            c.fillRect(sx - haloR, sy + 4 * sScale - haloR, haloR * 2, haloR * 2)
          }
          const useStageShadow = a.focus < 0.05 && a.body.mode !== 'perch' && !a.inBasket
          if (useStageShadow) {
            const liftAmt = Math.max(0, a.body.lift * 0.45)
            const widePose = a.body.mode === 'nap' || a.body.mode === 'roll' || m === 'hungry' || m === 'roll'
            const catShadowRx = (widePose ? 48 : isQuadrupedPose(m, a.body) ? 44 : 42) * sScale
            const catShadowRy = (widePose ? 10.5 : 9.2) * sScale
            drawGroundedShadow(c, sx, sFeetY + 1.2 * sScale, catShadowRx, catShadowRy, liftAmt)
          }
          drawCat(c, breeds.find(b => b.id === a.cat.breed)!, a.cat.equipped, sx, sy, sScale, a.clock,
            m, age, fx?.item, a.body, !useStageShadow)
          if (a.inBasket && decor.furniture === '暖阳吊篮') {
            drawBasketFrontLip(c, (layout.basketX + basketSway - scrollX) * z, (layout.basketY - scrollY) * z, layout.basketScale * z)
          }
          if (a.body.mode === 'selfPlay') {
            if (r.playProp === 'butterfly') {
              drawButterfly(c, sx + r.face * (46 + 14 * r.play) * sScale, sy + (4 - 20 * r.play) * sScale, a.clock)
            } else {
              const bx = sx + r.face * (46 + 16 * r.play) * sScale, by = sy + 48 * sScale
              c.save(); c.translate(bx, by); c.rotate(r.face * r.play * 2.6); itemArt(c, '毛线球', 0, 0, .62 * z); c.restore()
            }
          } else if (a.body.mode === 'drink') {
            // 喝水动作专属视觉：水波纹扩散 + 跳跃小水滴 + 清凉星光
            const wp = (a.clock % 640) / 640
            const mx = sx + r.face * 44 * sScale
            const my = sy + 36 * sScale
            c.save()
            c.globalAlpha = a.alpha * (1 - wp) * 0.85
            c.beginPath(); c.ellipse(mx, my + 8 * sScale, (6 + wp * 16) * sScale, (2.5 + wp * 5.5) * sScale, 0, 0, Math.PI * 2)
            c.strokeStyle = '#7EC8F2'; c.lineWidth = 1.6 * z; c.stroke()
            c.globalAlpha = a.alpha * Math.sin(wp * Math.PI)
            oval(c, mx - 6 * sScale, my - wp * 14 * sScale, 2.8 * z, 3.8 * z, '#A8E0FF')
            oval(c, mx + 7 * sScale, my - 4 * sScale - wp * 10 * sScale, 2.2 * z, 3.0 * z, '#D4F3FF')
            sparkle(c, mx + 2 * sScale, my - 12 * sScale, 3.5 * z, '#FFFFFF')
            c.restore()
          } else if (a.body.mode === 'eat') {
            // 干饭/嗅粮动作专属视觉：欢快小鱼干碎屑与开心微光
            const ep = (a.clock % 520) / 520
            const mx = sx + r.face * 42 * sScale
            const my = sy + 32 * sScale
            c.save()
            c.globalAlpha = a.alpha * Math.sin(ep * Math.PI)
            oval(c, mx - 5 * sScale, my - ep * 12 * sScale, 2.6 * z, 2.2 * z, '#F2BE78')
            oval(c, mx + 6 * sScale, my - 4 * sScale - ep * 10 * sScale, 2.2 * z, 2.0 * z, '#FFE2A6')
            sparkle(c, mx, my - 14 * sScale, 3.8 * z, '#FCE074')
            c.restore()
          } else if (a.body.mode === 'run') {
            // 跑轮欢快奔跑动作专属视觉：身后轻盈速度弧线与元气星光
            const rp = (a.clock % 420) / 420
            const bx = sx - r.face * 36 * sScale
            const by = sy + 36 * sScale
            c.save()
            c.globalAlpha = a.alpha * (1 - rp) * 0.8
            c.strokeStyle = '#E8B872'; c.lineWidth = 1.8 * z
            c.beginPath(); c.arc(bx, by, (10 + rp * 12) * sScale, Math.PI * 0.65, Math.PI * 1.25); c.stroke()
            sparkle(c, bx - 6 * sScale, by - 14 * sScale, 3.8 * z, '#FFE084')
            c.restore()
          } else if (a.body.mode === 'stargaze') {
            // 观星眺望动作专属视觉：头顶漂浮闪亮小星星
            const sp = (a.clock % 1400) / 1400
            c.save()
            c.globalAlpha = a.alpha * Math.sin(sp * Math.PI)
            sparkle(c, sx + r.face * 24 * sScale, sy - 42 * sScale - sp * 14 * sScale, 4.5 * z, macaron.starGold)
            sparkle(c, sx + r.face * 38 * sScale, sy - 30 * sScale - sp * 10 * sScale, 3.2 * z, '#B8E0FF')
            c.restore()
          } else if (a.body.mode === 'peek') {
            // 隧道探头拍绒球视觉
            const pp = (a.clock % 720) / 720
            c.save()
            c.globalAlpha = a.alpha * Math.sin(pp * Math.PI)
            sparkle(c, sx + r.face * 32 * sScale, sy + 4 * sScale, 4.2 * z, '#F8B6C8')
            c.restore()
          } else if (a.body.mode === 'relax') {
            // 香薰/留声机治愈小憩：漂浮温柔音符与香薰微雾
            const mp = (a.clock % 1900) / 1900
            c.save()
            c.globalAlpha = a.alpha * Math.sin(mp * Math.PI) * 0.88
            label(c, '♪', sx + 28 * sScale + Math.sin(mp * Math.PI * 2) * 5, sy - 34 * sScale - mp * 20 * sScale, 12.5, '#A984BA', true, 'center')
            oval(c, sx + 16 * sScale, sy - 20 * sScale - mp * 14 * sScale, 4 * z, 4 * z, 'rgba(249,197,176,.55)')
            c.restore()
          }
          if (a.body.mode === 'hop' || a.body.mode === 'jump') {
            sparkle(c, sx - r.face * 36 * sScale, sy - 20 * sScale - r.lift * sScale, 3 + Math.min(4, r.lift / 14), '#E4AA52')
          }
          if (a.body.mode === 'nap') {
            const zPhase = (a.clock % 2200) / 2200
            c.save(); c.globalAlpha = a.alpha * (1 - zPhase) * .85
            label(c, 'z', sx + 32 * sScale, sy - 34 * sScale - zPhase * 16, 11, '#96735B', true, 'center')
            label(c, 'Z', sx + 41 * sScale, sy - 46 * sScale - zPhase * 20, 13, '#96735B', true, 'center')
            c.restore()
          }
          if (r.line && !m && !this.guideStep && !this.backpackOpen && !a.spotlighted && !(active && age < 2500)) {
            drawSpeechBubble(c, {
              cx: sx,
              bottomY: Math.max(120, sy - 66 * sScale),
              text: r.line,
              mood: 'neutral',
              now,
              ageMs: 300,
              tailTargetX: sx,
              minX: 68,
              maxX: 322,
              compact: true
            })
          }
          c.restore()
        }
      })
    }

    stageEntries.sort((a, b) => a.sortY - b.sortY)
    for (const entry of stageEntries) entry.draw()

    // 结束画框裁剪并补绘温柔玫瑰木内细边，确保家具/地毯/光效均优雅收在画框内
    if (showRoomFrame) {
      c.restore()
      box(c, roomLeft, roomTop, roomScreenW, roomScreenH, frameRadius, '', 'rgba(223,176,192,.78)', 1.2)
    }

    // 底部柔和粉奶前景压边 + 横向滚动条指示 + 左下角镜头缩放控制条
    const fgGrad = c.createLinearGradient(0, h - 22, 0, h)
    fgGrad.addColorStop(0, 'rgba(164,116,136,0)')
    fgGrad.addColorStop(1, 'rgba(164,116,136,.16)')
    c.fillStyle = fgGrad
    c.fillRect(bounds.x, h - 22, bounds.w, 22)

    const sb = this.roomScrollBounds(h)
    const spanX = sb.maxX - sb.minX
    if (spanX > 4 && !this.backpackOpen && !this.quickTrayOpen) {
      const trackW = 160, trackX = 148, trackY = h - 13
      box(c, trackX, trackY, trackW, 5.5, 2.75, 'rgba(182,130,156,.26)')
      const thumbW = Math.max(28, Math.round(Math.min(1, sb.visW / roomW) * trackW))
      const thumbX = trackX + ((scrollX - sb.minX) / spanX) * (trackW - thumbW)
      box(c, thumbX, trackY, thumbW, 5.5, 2.75, 'rgba(255,250,253,.96)', '#DF9FB3', 1)
    }

    // 紧凑镜头缩放控制条（− / 100% / +），背包展开时自动上浮至背包左上方，统一粉奶绘本胶囊质感
    const zy = this.zoomBarY(h)
    const zOut = zoomOutBtn(zy), zMid = zoomResetBtn(zy), zIn = zoomInBtn(zy)
    const zBar: Rect = { x: zOut.x, y: zOut.y, w: zOut.w + zMid.w + zIn.w, h: zOut.h }
    raised(c, zBar, 15, '#FFFDFB', '#FCEBF1', '#DF9FB3', 2)
    innerGloss(c, zBar, 15, 2)
    c.strokeStyle = 'rgba(223,159,179,.46)'; c.lineWidth = 1
    c.beginPath()
    c.moveTo(zMid.x, zMid.y + 6); c.lineTo(zMid.x, zMid.y + zMid.h - 6)
    c.moveTo(zIn.x, zIn.y + 6); c.lineTo(zIn.x, zIn.y + zIn.h - 6)
    c.stroke()
    const canOut = z > ROOM_ZOOM_MIN + 0.01
    const canIn = z < ROOM_ZOOM_MAX - 0.01
    label(c, '－', zOut.x + zOut.w / 2, zOut.y + 15.5, 14, canOut ? '#6E3C4A' : '#CCB2BE', true, 'center')
    label(c, Math.round(z * 100) + '%', zMid.x + zMid.w / 2, zMid.y + 15.5, 11.5, '#6E3C4A', true, 'center')
    label(c, '＋', zIn.x + zIn.w / 2, zIn.y + 15.5, 14, canIn ? '#6E3C4A' : '#CCB2BE', true, 'center')

    // 3) 顶栏（纯图标返回 + 楼层切换 + 小鱼干 + 静音）
    //    次行仅在非装扮面板且非摆放态时展示一枚极简可视化猫咪状态胶囊（头像改名 + 饱食/心情迷你进度条，零文字堆砌！）
    this.drawTopBar(c, now, pressed, cat)

    const hideStatusBar = this.backpackOpen && this.panelMode === 'decor'
    if (!hideStatusBar) {
      raised(c, catStatusBar, 17, '#FFFDFB', '#FCEFF4', '#DFB0C0', 2)
      innerGloss(c, catStatusBar, 17, 2)

      // 数值 < 100 时为饥饿/开心分段添加柔和可点击高光底色与角标圆点，提示可直接点击互动
      const hungerTap = cat.hunger < 100
      const moodTap = cat.mood < 100
      if (hungerTap) {
        box(
          c,
          catHungerBtn.x + 2,
          catHungerBtn.y + 3,
          catHungerBtn.w - 4,
          catHungerBtn.h - 6,
          12,
          pressed === 'status-hunger' ? 'rgba(252,204,180,.72)' : 'rgba(254,226,210,.48)'
        )
      }
      if (moodTap) {
        box(
          c,
          catMoodBtn.x + 2,
          catMoodBtn.y + 3,
          catMoodBtn.w - 5,
          catMoodBtn.h - 6,
          12,
          pressed === 'status-mood' ? 'rgba(196,236,210,.76)' : 'rgba(218,245,228,.52)'
        )
      }

      // 左侧：小猫头像 + 昵称 + 迷你改名笔
      oval(c, catNameBtn.x + 17, catNameBtn.y + 17, 11, 11, '#FFF6F9')
      catFace(c, breeds.find(b => b.id === cat.breed)!, catNameBtn.x + 17, catNameBtn.y + 17.5, .165, now)
      label(c, cat.name, catNameBtn.x + 33, catNameBtn.y + 17.5, 12.5, '#6E3C4A', true, 'left', 54)
      icon(c, 'pencil', catNameBtn.x + 96, catNameBtn.y + 17, 11.5, '#A87C8F')

      // 柔粉竖分隔线
      c.strokeStyle = 'rgba(223,176,192,.55)'; c.lineWidth = 1
      c.beginPath()
      c.moveTo(catStatusBar.x + 107, catStatusBar.y + 7); c.lineTo(catStatusBar.x + 107, catStatusBar.y + catStatusBar.h - 7)
      c.moveTo(catStatusBar.x + 179, catStatusBar.y + 7); c.lineTo(catStatusBar.x + 179, catStatusBar.y + catStatusBar.h - 7)
      c.stroke()

      // 中段：饱食/饥饿图标 + 数值 + 奶桃进度条
      const hRatio = Math.max(0, Math.min(1, cat.hunger / 100))
      miniBowl(c, catStatusBar.x + 120, catStatusBar.y + 17)
      label(c, String(cat.hunger), catStatusBar.x + 151, catStatusBar.y + 11.5, 10.5, '#8A4E42', true, 'center', 36)
      box(c, catStatusBar.x + 132, catStatusBar.y + 20.5, 38, 5.5, 2.75, '#F7E3DB')
      if (hRatio > 0) {
        box(c, catStatusBar.x + 132, catStatusBar.y + 20.5, Math.max(5.5, 38 * hRatio), 5.5, 2.75, '#F29A7A')
      }
      if (hungerTap) {
        oval(c, catHungerBtn.x + catHungerBtn.w - 6, catHungerBtn.y + 7, 3.2, 3.2, '#FFFDFB')
        oval(c, catHungerBtn.x + catHungerBtn.w - 6, catHungerBtn.y + 7, 2.2, 2.2, '#EE8A62')
      }

      // 右段：心情/开心图标 + 数值 + 薄荷进度条
      const mRatio = Math.max(0, Math.min(1, cat.mood / 100))
      miniSmiley(c, catStatusBar.x + 192, catStatusBar.y + 17)
      label(c, String(cat.mood), catStatusBar.x + 223, catStatusBar.y + 11.5, 10.5, '#3C7250', true, 'center', 36)
      box(c, catStatusBar.x + 204, catStatusBar.y + 20.5, 38, 5.5, 2.75, '#DFF2E4')
      if (mRatio > 0) {
        box(c, catStatusBar.x + 204, catStatusBar.y + 20.5, Math.max(5.5, 38 * mRatio), 5.5, 2.75, '#74BC88')
      }
      if (moodTap) {
        oval(c, catMoodBtn.x + catMoodBtn.w - 7, catMoodBtn.y + 7, 3.2, 3.2, '#FFFDFB')
        oval(c, catMoodBtn.x + catMoodBtn.w - 7, catMoodBtn.y + 7, 2.2, 2.2, '#6CB884')
      }
    }

    // 左侧猫咪头像快捷聚焦浮标（单猫与多猫均常驻可见，点击即可居中查看状态与快捷互动）
    if (this.save.cats.length > 0 && !this.backpackOpen) {
      this.save.cats.forEach((other, i) => {
        const r = portraitRect(i), selected = cat === other, cx = r.x + r.w / 2, cy = r.y + r.h / 2
        const spotlighted = this.catSpotlight?.active && this.catSpotlight.catId === other.id
        if (selected || spotlighted) {
          oval(c, cx, cy, 22, 22, spotlighted ? 'rgba(250,186,158,.46)' : 'rgba(130,196,148,.38)')
        }
        oval(c, cx, cy + 1.8, 19.2, 19.2, 'rgba(182,126,154,.16)')
        oval(c, cx, cy, 19, 19, '#FFFDFB')
        oval(c, cx, cy, 17, 17, spotlighted ? '#FFF1E4' : selected ? '#E2F5E7' : '#FCECF2')
        catFace(c, breeds.find(b => b.id === other.breed)!, cx, cy + 1, .21, now)
        c.beginPath(); c.arc(cx, cy, 17, 0, Math.PI * 2)
        c.strokeStyle = spotlighted ? '#E4907B' : selected ? '#74B686' : '#DFABC0'
        c.lineWidth = selected || spotlighted ? 2.2 : 1.3; c.stroke()
        // 饿了或 emo 时在头像右上角亮起迷你状态提示圆点
        if (other.hunger <= 60 || other.mood <= 60) {
          oval(c, cx + 13, cy - 13, 5.2, 5.2, '#FFFDFB')
          oval(c, cx + 13, cy - 13, 3.7, 3.7, other.hunger <= 60 ? '#F29A6E' : '#9B9FE0')
        }
      })
    }

    // 4) 绘本萌猫多情绪主题台词气泡、头顶「喂食/陪玩」快捷按钮、属性飘字与粒子演出
    const fxMaxAge = Math.max(2500, motionDuration(fx?.motion) + 200)
    const spotlightActive = !!(this.catSpotlight?.active && activeActor && activeActor.cat.id === this.catSpotlight.catId)
    const showFx = !!(fx && activeActor && (age < fxMaxAge || (fx.sticky && spotlightActive)))
    const qBtns = this.quickActionButtons(h, now, activeActor)

    if (activeActor && !this.guideStep) {
      const screenX = (activeActor.x - scrollX) * z
      const screenY = (activeActor.y - scrollY) * z
      const sScale = activeActor.scale * z
      let bubbleTopY = Math.max(124, screenY - 96 * sScale)

      if (showFx && fx) {
        if (!this.backpackOpen) {
          if (fx.line) {
            const hasSub = !!fx.subText
            const bubbleH = hasSub ? 47 : 34
            const bubbleBottomY = spotlightActive
              ? Math.max(150 + bubbleH, Math.min(screenY - 70 * sScale - 8, h - 180))
              : Math.max(138, Math.min(screenY - 70 * sScale - 8, h - 160))
            const bubbleRect = drawSpeechBubble(c, {
              cx: screenX,
              bottomY: bubbleBottomY,
              text: fx.line,
              subText: fx.subText,
              mood: fx.bubbleTheme ?? (fx.motion === 'hungry' ? 'hungry' : fx.motion === 'coax' ? 'emo' : 'happy'),
              now,
              ageMs: age,
              tailTargetX: screenX,
              minX: 70,
              maxX: 320
            })
            bubbleTopY = bubbleRect.y
            if (fx.text && age < 2400) {
              const toastAlpha = age < 1900 ? 1 : Math.max(0, 1 - (age - 1900) / 500)
              const ty = this.quickTrayOpen
                ? Math.min(this.quickTrayRect(h).y - 20, Math.max(106, screenY + 62 * sScale + 16))
                : Math.min(bottom - 42, screenY + 62 * sScale + 20) - Math.min(6, age / 160)
              c.save()
              c.globalAlpha = toastAlpha
              drawRibbonToast(c, 195, ty, fx.text, 224, now, age)
              c.restore()
            }
          } else if (fx.text && age < 2400) {
            const toastAlpha = age < 1900 ? 1 : Math.max(0, 1 - (age - 1900) / 500)
            c.save()
            c.globalAlpha = toastAlpha
            drawRibbonToast(c, 195, 108, fx.text, 276, now, age)
            c.restore()
            bubbleTopY = 94
          }
        } else {
          // 互动/装扮大面板展开时：猫耳粉奶丝带 Toast 轻巧悬浮于顶栏正下方，绝不遮挡猫咪与玩具特效
          const toastY = fx.line ? 102 : Math.max(102, this.backpackTop(h) - 54)
          drawRibbonToast(c, 195, toastY, fx.line ?? fx.text, 282, now, age)
          bubbleTopY = toastY - 14
        }

        if (fx.popText && age < 1350) {
          const p = age / 1350
          const popAnchorY = qBtns.length ? qBtns[0].rect.y - 18 : bubbleTopY - 16
          const popY = Math.max(96, popAnchorY - p * 18)
          const popX = this.backpackOpen ? Math.min(Math.max(80, screenX - 66), 120) : Math.max(94, Math.min(296, screenX))
          drawStatPopBubble(c, popX, popY, fx.popText, age)
        }

        // 状态动作与互动专属粒子演出（撒娇飘小爱心 / 开心打滚飘小星星 / 太饿了飘小水滴）
        if (fx.motion) {
          const fxDur = fx.motion === 'coax' || fx.motion === 'happy' || fx.motion === 'roll' || fx.motion === 'hungry'
            ? STATUS_MOTION_MS
            : 1100
          if (age < fxDur) {
            const p = age / fxDur
            c.save()
            if (fx.motion === 'coax') {
              // 撒娇动作：温柔飘起粉色小爱心
              for (let i = 0; i < 6; i++) {
                const lp = ((age + i * 320) % 1300) / 1300
                c.globalAlpha = Math.sin(lp * Math.PI) * 0.9
                const px = screenX + Math.sin(i * 2.1 + lp * 4) * 34 * sScale + (i % 2 === 0 ? -18 : 18) * sScale
                const fy = screenY - 14 * sScale - lp * 54 * sScale
                heart(c, px, fy, (4.5 + (i % 2) * 1.5) * Math.max(0.75, sScale), i % 2 === 0 ? '#F27B9B' : '#FAA4BC')
              }
            } else if (fx.motion === 'happy') {
              // 吃饱开心动作：欢快飘起闪亮金星
              for (let i = 0; i < 8; i++) {
                const lp = ((age + i * 260) % 1200) / 1200
                c.globalAlpha = Math.sin(lp * Math.PI) * 0.92
                const ang = i * (Math.PI / 4) + lp * 0.8
                const rad = (28 + lp * 36) * sScale
                const px = screenX + Math.cos(ang) * rad
                const fy = screenY - 12 * sScale + Math.sin(ang) * rad * 0.55 - lp * 22 * sScale
                sparkle(c, px, fy, (4.4 + (i % 3)) * Math.max(0.75, sScale), i % 2 === 0 ? macaron.starGold : '#FFF4BD')
              }
            } else if (fx.motion === 'roll') {
              // 打滚动作：俏皮交替小星星与小爱心
              for (let i = 0; i < 7; i++) {
                const lp = ((age + i * 290) % 1250) / 1250
                c.globalAlpha = Math.sin(lp * Math.PI) * 0.88
                const px = screenX + Math.sin(i * 3.2 + lp * 3.5) * 44 * sScale
                const fy = screenY - 6 * sScale - lp * 44 * sScale
                if (i % 2 === 0) sparkle(c, px, fy, 4.6 * Math.max(0.75, sScale), macaron.starGold)
                else heart(c, px, fy, 4.6 * Math.max(0.75, sScale), '#F48CA8')
              }
            } else if (fx.motion === 'hungry') {
              // 饿了趴着动作：轻飘委屈小水滴与迷你小鱼气泡
              for (let i = 0; i < 3; i++) {
                const lp = ((age + i * 480) % 1500) / 1500
                c.globalAlpha = Math.sin(lp * Math.PI) * 0.8
                const px = screenX + (i === 0 ? -30 : i === 1 ? 32 : 18) * sScale
                const fy = screenY - 22 * sScale - lp * 28 * sScale
                if (i === 1) {
                  icon(c, 'fish', px, fy, 11 * Math.max(0.8, sScale), '#DF8F58')
                } else {
                  c.beginPath()
                  c.moveTo(px, fy - 4)
                  c.quadraticCurveTo(px + 3.6, fy + 1, px, fy + 4)
                  c.quadraticCurveTo(px - 3.6, fy + 1, px, fy - 4)
                  c.closePath()
                  c.fillStyle = '#92C2F0'
                  c.fill()
                }
              }
            } else {
              c.globalAlpha = 1 - p
              for (let i = 0; i < (fx.motion === 'adopt' ? 28 : 8); i++) {
                const px = screenX + Math.sin(i * 7.3) * sScale * (32 + p * 72), fy = screenY - 15 + (i % 4) * 8 - 54 * p
                if (fx.motion === 'pet' || (i % 3 === 0 && fx.motion !== 'equip')) heart(c, px, fy, 6, '#C77B83')
                else if (fx.motion === 'adopt') { c.fillStyle = t.palette[i % t.palette.length]; c.fillRect(px, fy, 4, 8) }
                else sparkle(c, px, fy, 5, '#DFAD62')
              }
            }
            c.restore()
          }
        }
      } else if (spotlightActive && qBtns.length > 0 && !this.backpackOpen) {
        // 聚焦状态持续期间，若短提示已过期且猫咪仍饥饿/emo，保留柔和常驻情绪气泡配头顶快捷钮
        const fallback = resolveCatStatusReaction(activeActor.cat, 0)
        const bubbleH = fallback.subText ? 47 : 34
        const bubbleBottomY = Math.max(150 + bubbleH, Math.min(screenY - 70 * sScale - 8, h - 180))
        drawSpeechBubble(c, {
          cx: screenX,
          bottomY: bubbleBottomY,
          text: fallback.line,
          subText: fallback.subText,
          mood: fallback.moodTheme,
          now,
          ageMs: 300,
          tailTargetX: screenX,
          minX: 70,
          maxX: 320
        })
      }

      // 聚焦猫咪头顶的轻盈呼吸弹跳快捷按钮（「喂食」/「陪玩」，并排展示互不遮挡）
      for (const qbtn of qBtns) {
        drawQuickActionBtn(c, qbtn.rect, qbtn.kind, now, this.quickTrayMode === qbtn.kind, pressed === qbtn.action)
      }
    }
  }

  private drawQuickTray(c: Ctx, h: number, now: number, pressed?: string) {
    const tray = this.quickTrayRect(h, now)
    const isFeed = this.quickTrayMode === 'feed'
    const m = this.quickTrayMetrics(h, now)
    this.clampQuickTrayScroll(h)

    c.save()

    // 1) 顶部一对软萌小猫耳 + 柔和投影 + 马卡龙水彩渐变底卡
    drawMiniCatEars(
      c,
      tray.x + 34,
      tray.x + tray.w - 34,
      tray.y + 3,
      isFeed ? '#DF9D8C' : '#9AA4D6',
      isFeed ? '#FFF7F2' : '#F4F7FF',
      isFeed ? '#FBC5BA' : '#CCD6FA',
      0.78
    )
    box(c, tray.x, tray.y + 4, tray.w, tray.h, 20, isFeed ? 'rgba(196,126,104,.22)' : 'rgba(126,136,192,.22)')
    const cardGrad = c.createLinearGradient(tray.x, tray.y, tray.x, tray.y + tray.h)
    if (isFeed) {
      cardGrad.addColorStop(0, '#FFFDF9')
      cardGrad.addColorStop(0.5, '#FFF1E8')
      cardGrad.addColorStop(1, '#FDE0D4')
    } else {
      cardGrad.addColorStop(0, '#FBFDFF')
      cardGrad.addColorStop(0.5, '#EFF2FE')
      cardGrad.addColorStop(1, '#E2ECFC')
    }
    box(c, tray.x, tray.y, tray.w, tray.h, 20, cardGrad, isFeed ? '#E2A190' : '#9DA8DA', 1.6)
    innerGloss(c, tray, 20, 2.2)

    // 2) 顶栏小标题与已拥有数量角标
    const activeCat = currentCat(this.save) ?? this.save.cats[0]
    const titlePill: Rect = { x: tray.x + 12, y: tray.y + 7, w: 124, h: 22 }
    box(
      c, titlePill.x, titlePill.y, titlePill.w, titlePill.h, 11,
      'rgba(255,255,255,.86)',
      isFeed ? '#E5A898' : '#A6B0DE',
      1.1
    )
    if (isFeed) {
      miniBowl(c, titlePill.x + 16, titlePill.y + 11)
    } else {
      icon(c, 'paw', titlePill.x + 16, titlePill.y + 11, 12, '#7D8CCE')
    }
    label(c, isFeed ? '快捷喂食' : '快捷陪玩', titlePill.x + 70, titlePill.y + 11.5, 11.5, macaron.ink, true, 'center', 88)

    const statHint = isFeed
      ? (m.list.length > 0 ? '已拥有 ' + m.list.length + ' 种零食 · 轻点喂 ' + (activeCat?.name ?? '小猫') : '零食背包空空啦')
      : (m.list.length > 0 ? '已拥有 ' + m.list.length + ' 种玩具 · 轻点陪玩' : '玩具背包空空啦')
    label(c, statHint, tray.x + 144, tray.y + 18.5, 10.5, macaron.inkSoft, false, 'left', 190)

    // 3) 右上柔和草莓粉圆形关闭钮
    const closeR = this.quickTrayCloseRect(tray)
    const cDy = pressed === 'quick-tray-close' ? 1.2 : 0
    const cr: Rect = { ...closeR, y: closeR.y + cDy }
    raised(c, cr, cr.w / 2, '#FBB7C5', '#EA7C96', '#CE627D', 2.2 - cDy * 0.5)
    innerGloss(c, cr, cr.w / 2, 1.8)
    oval(c, cr.x + 10, cr.y + 8, 3.2, 2.0, 'rgba(255,255,255,.52)')
    icon(c, 'close', cr.x + cr.w / 2, cr.y + cr.h / 2, 12.5, macaron.white)

    // 4) 中部横向可滑动「已拥有物品」托盘（空库存时展示可爱提示 + 「去小店挑一挑 ›」按钮）
    box(c, m.strip.x, m.strip.y, m.strip.w, m.strip.h, 14, 'rgba(255,255,255,.62)', isFeed ? 'rgba(226,174,158,.55)' : 'rgba(166,178,224,.55)', 1.1)

    c.save()
    c.beginPath()
    roundedPath(c, m.strip.x + 2, m.strip.y + 2, m.strip.w - 4, m.strip.h - 4, 12)
    c.clip()

    if (m.list.length === 0) {
      const emptyMsg = isFeed ? '背包里还没有零食啦~' : '还没有逗猫玩具哦~'
      label(c, emptyMsg, m.strip.x + m.strip.w / 2, m.strip.y + 24, 12, macaron.inkSoft, true, 'center', m.strip.w - 24)
      const shopBtn = this.quickTrayShopBtnRect(h, now)
      const sDy = pressed === 'quick-go-shop' ? 1.2 : 0
      const sb: Rect = { ...shopBtn, y: shopBtn.y + sDy }
      raised(
        c,
        sb,
        sb.h / 2,
        isFeed ? macaron.lemonLight : '#EEFBF4',
        isFeed ? macaron.peach : macaron.mint,
        isFeed ? '#DB8E7C' : '#73B182',
        2.2 - sDy * 0.5
      )
      innerGloss(c, sb, sb.h / 2, 1.8)
      label(c, isFeed ? '去小店买零食 ›' : '去小店买玩具 ›', sb.x + sb.w / 2, sb.y + sb.h / 2 + 0.5, 11.5, macaron.ink, true, 'center', sb.w - 14)
    } else {
      for (let i = 0; i < m.list.length; i++) {
        const item = m.list[i]
        const card = this.quickTrayCardRect(i, m.strip, m.pad, m.cardW, m.cardH, m.gap)
        if (card.x + card.w < m.strip.x - 4 || card.x > m.strip.x + m.strip.w + 4) continue
        const isPressed = pressed === 'quick-item-' + item.name
        const cy = card.y + (isPressed ? 1.5 : 0)
        box(c, card.x, cy + 2, card.w, card.h, 13, isFeed ? 'rgba(208,150,132,.20)' : 'rgba(146,158,208,.20)')
        box(
          c,
          card.x,
          cy,
          card.w,
          card.h,
          13,
          enamel(c, cy, card.h, '#FFFFFF', isFeed ? '#FFF7F2' : '#F6F9FF'),
          isFeed ? '#E7BFB2' : '#BAC4E8',
          1.2
        )
        box(c, card.x + 1.8, cy + 1.5, card.w - 3.6, card.h - 3, 11.2, '', 'rgba(255,255,255,.82)', 0.9)

        // 使用新接入的水彩图集绘制零食 / 玩具
        itemArt(c, item.name, card.x + card.w / 2, cy + 31, 0.84)
        label(c, item.name, card.x + card.w / 2, cy + card.h - 11.5, 10.2, macaron.ink, true, 'center', card.w - 6)

        if (isFeed) {
          const count = this.save.inventory[item.name] ?? 0
          const bx = card.x + card.w - 3, by = cy + 3
          box(c, bx - 26, by, 26, 15, 7.5, enamel(c, by, 15, macaron.peachLight, macaron.peach), '#D69084', 0.95)
          label(c, '×' + count, bx - 13, by + 8, 9.2, macaron.ink, true, 'center', 22)
        } else {
          sparkle(c, card.x + card.w - 9, cy + 9, 3.2, macaron.starGold)
        }
      }
    }
    c.restore()

    // 5) 横向滚动进度指示条（物品超出可视宽度时显示）
    if (m.maxScroll > 4) {
      const trackX = m.strip.x + 16
      const trackY = tray.y + tray.h - 6.5
      const trackW = m.strip.w - 32
      box(c, trackX, trackY, trackW, 3.6, 1.8, 'rgba(195,168,190,.28)')
      const thumbW = Math.max(28, Math.round((m.strip.w / m.contentW) * trackW))
      const thumbX = trackX + (this.quickTrayScrollX / m.maxScroll) * (trackW - thumbW)
      box(c, thumbX, trackY, thumbW, 3.6, 1.8, isFeed ? '#E89B84' : '#96A4DF')
    }

    c.restore()
  }

  private drawBackpackPanel(c: Ctx, h: number, now: number) {
    const panel = this.backpackRect(h)
    const slide = 150 * (1 - Math.min(1, Math.max(0, (now - this.backpackOpenedAt) / 190))) ** 2
    const activeCat = currentCat(this.save) ?? this.save.cats[0]
    const mascot = breeds.find(b => b.id === activeCat?.breed) ?? breeds[0]
    c.save()
    c.translate(0, slide)

    // 1) 参考「游戏设置」弹窗风格：卡片顶部左右猫耳轮廓顶饰
    for (const side of [-1, 1]) {
      const ex = 195 + side * 108
      const baseY = panel.y + 8
      c.save()
      c.beginPath()
      c.moveTo(ex - side * 24, baseY)
      c.quadraticCurveTo(ex - side * 6, baseY - 26, ex + side * 6, baseY - 23)
      c.quadraticCurveTo(ex + side * 19, baseY - 19, ex + side * 20, baseY)
      c.closePath()
      c.fillStyle = enamel(c, baseY - 26, 26, macaron.peachLight, macaron.peach); c.fill()
      c.strokeStyle = '#D8A6B6'; c.lineWidth = 1.8; c.stroke()
      c.beginPath()
      c.moveTo(ex - side * 14, baseY - 2)
      c.quadraticCurveTo(ex - side * 3, baseY - 17, ex + side * 4, baseY - 15)
      c.quadraticCurveTo(ex + side * 11, baseY - 13, ex + side * 11, baseY - 2)
      c.closePath()
      c.fillStyle = macaron.rose; c.fill()
      c.restore()
    }

    // 2) 五色马卡龙水墨渐变主卡片（奶桃粉 -> 奶油白 -> 香芋紫 -> 海盐蓝微晕）
    box(c, panel.x, panel.y + 5, panel.w, panel.h, 24, '#C7A4B6')
    const cardGrad = c.createLinearGradient(panel.x, panel.y, panel.x, panel.y + panel.h)
    cardGrad.addColorStop(0, macaron.peachLight)
    cardGrad.addColorStop(0.32, '#FFF8F3')
    cardGrad.addColorStop(0.72, macaron.taroLight)
    cardGrad.addColorStop(1, macaron.skyLight)
    box(c, panel.x, panel.y, panel.w, panel.h, 24, cardGrad)

    // 卡片内部水彩晕染圆斑、淡雅猫爪暗纹与白/金星光点（完全复刻设置页可爱治愈质感）
    c.save()
    box(c, panel.x, panel.y, panel.w, panel.h, 24, '')
    c.clip()
    drawMacaronBloom(c, panel.x + 56, panel.y + 42, 115, macaron.peach, 0.36)
    drawMacaronBloom(c, panel.x + panel.w - 48, panel.y + 92, 112, macaron.taro, 0.30)
    drawMacaronBloom(c, panel.x + 76, panel.y + panel.h - 46, 122, macaron.mint, 0.32)
    drawMacaronBloom(c, panel.x + panel.w - 64, panel.y + panel.h - 40, 118, macaron.sky, 0.34)
    drawMacaronBloom(c, 195, panel.y + 72, 102, macaron.lemonLight, 0.42)
    for (const [px, py, rot, sz] of [
      [panel.x + 34, panel.y + 34, -0.26, 22],
      [panel.x + panel.w - 46, panel.y + 36, 0.30, 22],
      [panel.x + 30, panel.y + panel.h - 24, 0.22, 22],
      [panel.x + panel.w - 32, panel.y + panel.h - 22, -0.24, 24]
    ]) {
      c.save(); c.translate(px, py); c.rotate(rot)
      icon(c, 'paw', 0, 0, sz, 'rgba(155,118,145,.11)')
      c.restore()
    }
    for (const [sx, sy, sr, gold] of [
      [panel.x + 72, panel.y + 24, 3.6, false],
      [panel.x + panel.w - 76, panel.y + 22, 3.8, true],
      [panel.x + 22, panel.y + 104, 3.0, true],
      [panel.x + panel.w - 22, panel.y + 108, 3.2, false]
    ] as const) {
      sparkle(c, sx, sy, sr, gold ? macaron.starGold : macaron.white)
    }
    c.restore()
    box(c, panel.x, panel.y, panel.w, panel.h, 24, '', '#D8B0C0', 1.8)
    box(c, panel.x + 2.5, panel.y + 2.5, panel.w - 5, panel.h - 5, 22, '', 'rgba(255,255,255,.82)', 1.4)

    // 3) 扒在背包顶沿探头的软萌当前猫咪 + 两只粉嫩小肉垫
    catFace(c, mascot, 195, panel.y - 10, 0.34, now)
    drawMiniPaw(c, 169, panel.y + 3, 8.2, 5.8)
    drawMiniPaw(c, 221, panel.y + 3, 8.2, 5.8)

    // 4) 草莓香芋渐变圆胶囊标题（「XF 主题 · 装扮」或「和 XXX 互动」）+ 顶部右侧珊瑚粉果冻圆球关闭键
    const isDecor = this.panelMode === 'decor'
    const theme = floorTheme(this.activeFloor)
    const panelTitle = isDecor ? ((this.activeFloor + 1) + 'F ' + theme.shortTitle + ' · 装扮') : ('和 ' + (activeCat?.name ?? '小猫') + ' 互动')
    const titlePill: Rect = { x: 102, y: panel.y + 12, w: 186, h: 30 }
    const pillGrad = c.createLinearGradient(titlePill.x, titlePill.y, titlePill.x + titlePill.w, titlePill.y)
    pillGrad.addColorStop(0, isDecor ? macaron.taroLight : macaron.rose)
    pillGrad.addColorStop(0.5, macaron.peachLight)
    pillGrad.addColorStop(1, isDecor ? macaron.skyLight : macaron.taroLight)
    box(c, titlePill.x, titlePill.y, titlePill.w, titlePill.h, 15, pillGrad, '#DDA2B2', 1.3)
    box(c, titlePill.x + 2, titlePill.y + 1.5, titlePill.w - 4, titlePill.h - 3, 13.5, '', 'rgba(255,255,255,.78)', 1)
    icon(c, 'paw', titlePill.x + 15, titlePill.y + 15, 11, 'rgba(238,108,97,.48)')
    icon(c, 'paw', titlePill.x + titlePill.w - 15, titlePill.y + 15, 11, 'rgba(176,133,194,.54)')
    label(c, panelTitle, 195, titlePill.y + 15.5, 14.5, macaron.ink, true, 'center', 140)

    const closeR = this.backpackCloseRect(panel)
    raised(c, closeR, closeR.w / 2, '#FBB7C5', '#EA7C96', '#CE627D', 2.4)
    innerGloss(c, closeR, closeR.w / 2, 2)
    oval(c, closeR.x + 11, closeR.y + 9, 3.6, 2.2, 'rgba(255,255,255,.52)')
    icon(c, 'close', closeR.x + closeR.w / 2, closeR.y + closeR.h / 2, 14, macaron.white)

    // 5) 顶部筛选 / 分类栏 + 快捷提示
    const leftAd = 3 - this.save.daily.shopAdCount
    if (isDecor) {
      const placedCount = Object.keys(this.currentFloorDecor()).length
      const filterTotalW = 58 * DECOR_FILTERS.length + 6 * (DECOR_FILTERS.length - 1)
      const badgeW = panel.w - 24 - filterTotalW - 8
      box(c, panel.x + 12, panel.y + 52, badgeW, 26, 13, 'rgba(255,255,255,.82)', '#D2BBE0', 1.2)
      label(c, '本层已摆 ' + placedCount + '/11', panel.x + 12 + badgeW / 2, panel.y + 65.5, 11, '#5D467B', true, 'center', badgeW - 10)
      DECOR_FILTERS.forEach((f, i) => {
        const r = this.decorFilterRect(i, panel)
        const active = this.decorFilter === f.id
        box(
          c, r.x, r.y, r.w, r.h, 12,
          active ? enamel(c, r.y, r.h, macaron.taroLight, macaron.taro) : 'rgba(255,255,255,.74)',
          active ? '#9E78B6' : 'rgba(210,178,198,.55)',
          active ? 1.5 : 1
        )
        label(c, f.title, r.x + r.w / 2, r.y + r.h / 2 + 0.5, 11, active ? macaron.ink : macaron.inkSoft, active, 'center', r.w - 4)
      })
      const tipW = leftAd > 0 ? panel.w - 24 - 86 : panel.w - 24
      box(c, panel.x + 12, panel.y + 85, tipW, 24, 12, 'rgba(255,255,255,.76)', 'rgba(220,185,205,.55)', 1.1)
      label(c, '轻点家具一键装上/收起 · 整齐摆放', panel.x + 12 + tipW / 2, panel.y + 97.5, 10.5, macaron.inkSoft, true, 'center', tipW - 12)
      if (leftAd > 0) {
        const adR = this.panelAdRect(panel)
        raised(c, adR, 12, macaron.lemonLight, macaron.lemon, '#D6B768', 1.8)
        innerGloss(c, adR, 12, 1.8)
        label(c, '+30鱼干', adR.x + adR.w / 2, adR.y + 12.5, 10.5, macaron.ink, true, 'center', adR.w - 8)
      }
    } else {
      INTERACT_TABS.forEach((tab, i) => {
        const r = this.interactTabRect(i, panel)
        const active = this.interactTab === tab.kind
        if (active) {
          raised(c, { x: r.x, y: r.y - 1.5, w: r.w, h: r.h }, 13, tab.top, tab.bottom, tab.rim, 2.5)
          box(c, r.x + 2.5, r.y + 1, r.w - 5, r.h - 5, 10.5, '', 'rgba(255,255,255,.72)', 1)
        } else {
          box(c, r.x, r.y + 1, r.w, r.h - 2, 12, 'rgba(255,255,255,.74)', 'rgba(210,178,198,.58)', 1.1)
        }
        label(c, tab.title, r.x + r.w / 2, r.y + r.h / 2 + (active ? -0.5 : 0.5), 13, active ? macaron.ink : macaron.inkSoft, active, 'center', r.w - 8)
      })
      const adR = this.panelAdRect(panel)
      if (leftAd > 0) {
        raised(c, adR, 13.5, macaron.lemonLight, macaron.lemon, '#D6B768', 2)
        innerGloss(c, adR, 13.5, 1.8)
        box(c, adR.x + 12, adR.y + 6.5, 16, 13, 3.5, macaron.white)
        c.beginPath()
        c.moveTo(adR.x + 17.5, adR.y + 9.5); c.lineTo(adR.x + 23.5, adR.y + 13); c.lineTo(adR.x + 17.5, adR.y + 16.5)
        c.closePath(); c.fillStyle = '#5E9A5B'; c.fill()
        label(c, '看广告免费领 +30 鱼干 (' + leftAd + '/3)', adR.x + adR.w / 2 + 8, adR.y + 14, 11.5, macaron.ink, true, 'center', adR.w - 36)
      } else {
        const tipText = this.interactTab === 'snack'
          ? '轻点零食喂给 ' + (activeCat?.name ?? '小猫') + ' · 饱食 ' + (activeCat?.hunger ?? 0) + '/100'
          : this.interactTab === 'toy'
            ? '轻点玩具陪 ' + (activeCat?.name ?? '小猫') + ' 玩耍 · 心情 ' + (activeCat?.mood ?? 0) + '/100'
            : '轻点饰品给 ' + (activeCat?.name ?? '小猫') + ' 试穿 · 上方实时预览'
        box(c, adR.x, adR.y, adR.w, adR.h, 12, 'rgba(255,255,255,.76)', 'rgba(220,185,205,.55)', 1.1)
        label(c, tipText, adR.x + adR.w / 2, adR.y + 14, 11, macaron.inkSoft, true, 'center', adR.w - 16)
      }
    }

    // 7) 磨砂奶油三列顺滑纵向滚动托盘（支持手指拖动惯性滑动 + 鼠标滚轮）
    const m = this.backpackGridMetrics(h)
    this.clampBackpackScroll(h)
    box(c, m.well.x, m.well.y, m.well.w, m.well.h, 16, 'rgba(255,255,255,.56)', 'rgba(220,185,205,.55)', 1.2)

    c.save()
    c.beginPath()
    roundedPath(c, m.well.x + 2, m.well.y + 2, m.well.w - 4, m.well.h - 4, 14)
    c.clip()
    if (m.list.length === 0) {
      const emptyMsg = isDecor
        ? (this.decorFilter === 'owned' ? '本层还没有已拥有的家具，切到「可购买」挑几件吧~' : '本层专属家具已全部集齐啦！')
        : '这里还没有物品哦~'
      label(c, emptyMsg, m.well.x + m.well.w / 2, m.well.y + m.well.h / 2, 11.5, macaron.inkSoft, false, 'center', m.well.w - 24)
    } else {
      for (let i = 0; i < m.list.length; i++) {
        const card = this.backpackCardRect(i, m.well, m.pad, m.cardW)
        if (card.y + card.h < m.well.y - 4 || card.y > m.well.y + m.well.h + 4) continue
        this.drawBackpackCard(c, m.list[i], card)
      }
    }
    c.restore()

    // 右侧柔和马卡龙滚动条指示器
    if (m.maxScroll > 4) {
      const trackX = m.well.x + m.well.w - 8
      const trackY = m.well.y + 8
      const trackH = m.well.h - 16
      box(c, trackX, trackY, 4.5, trackH, 2.25, 'rgba(205,176,196,.28)')
      const thumbH = Math.max(26, Math.round((m.well.h / m.contentH) * trackH))
      const thumbY = trackY + (this.backpackScrollY / m.maxScroll) * (trackH - thumbH)
      box(c, trackX, thumbY, 4.5, thumbH, 2.25, enamel(c, thumbY, thumbH, macaron.peach, macaron.taro))
    }

    c.restore()
  }

  private drawBackpackCard(c: Ctx, item: Item, r: Rect) {
    const n = this.save.inventory[item.name] ?? 0
    const decor = this.currentFloorDecor()
    const equipped = item.kind === 'room'
      ? decor[item.slot] === item.name
      : item.kind === 'wearable' && currentCat(this.save)?.equipped[item.slot] === item.name
    const showPrice = !n
    const affordable = this.save.coins >= item.price

    // 可爱磨砂马卡龙圆角物品卡片（已装备呈现清新薄荷果冻高光）
    box(
      c, r.x, r.y + 2, r.w, r.h, 15,
      equipped ? 'rgba(130,185,134,.28)' : 'rgba(195,164,186,.22)'
    )
    box(
      c, r.x, r.y, r.w, r.h, 15,
      equipped ? enamel(c, r.y, r.h, '#F2FBF0', macaron.mintLight) : enamel(c, r.y, r.h, '#FFFFFF', '#FFF8F4'),
      equipped ? '#7BB67D' : '#E3C8D4',
      equipped ? 1.8 : 1.15
    )
    box(c, r.x + 2, r.y + 1.5, r.w - 4, r.h - 3, 13, '', 'rgba(255,255,255,.78)', 0.9)

    // 道具图标
    if (item.kind === 'room') roomArt(c, item.name, r.x + r.w / 2, r.y + r.h * 0.44, 0.45)
    else itemArt(c, item.name, r.x + r.w / 2, r.y + r.h * 0.43, 0.90)
    label(c, item.name, r.x + r.w / 2, r.y + r.h - 13, 11, macaron.ink, true, 'center', r.w - 8)

    const bx = r.x + r.w - 4, by = r.y + 4
    if (equipped) {
      box(c, bx - 32, by, 32, 17, 8.5, enamel(c, by, 17, '#94CC8E', '#6FB372'))
      label(c, item.kind === 'room' ? '已摆' : '已穿', bx - 16, by + 9, 9.5, macaron.white, true, 'center')
    } else if (showPrice) {
      box(
        c, bx - 40, by, 40, 17, 8.5,
        affordable ? enamel(c, by, 17, macaron.lemonLight, macaron.lemon) : '#EFE7F0',
        affordable ? '#D6AE52' : '#C8B9CC',
        1
      )
      icon(c, 'fish', bx - 31, by + 8.5, 9.5, affordable ? '#8F5B24' : '#96879B')
      label(c, String(item.price), bx - 14, by + 9, 9.5, affordable ? macaron.ink : '#8C7D92', true, 'center', 22)
    } else if (item.kind === 'snack') {
      box(c, bx - 28, by, 28, 17, 8.5, enamel(c, by, 17, macaron.peachLight, macaron.peach), '#D69084', 0.95)
      label(c, '×' + n, bx - 14, by + 9, 9.5, macaron.ink, true, 'center')
    } else {
      box(c, bx - 32, by, 32, 17, 8.5, macaron.mintLight, '#9BC899', 0.95)
      label(c, '已有', bx - 16, by + 9, 9.5, '#3A6B45', true, 'center')
    }
  }

  private drawGuide(c: Ctx, h: number, bounds: Rect, now: number) {
    const step = this.guideStep
    const m = this.overviewMetrics(h)
    const targets = step === 1
      ? [m.floorRect(0)]
      : step === 2
        ? [decorateBtnForFloor(m.floorRect(0))]
        : [backBtn]
    spotlight(c, bounds, targets, now)
    for (const r of targets) guideHand(c, r.x + r.w * .6, r.y + r.h * .68 + 4 * Math.sin(now / 220))
    raised(c, guideSkip, 18, '#FFFDFB', '#FCE0EB', '#E292AA', 2)
    innerGloss(c, guideSkip, 18, 2)
    label(c, '跳过', 344, 28, 14, '#6E3C4A', true, 'center')

    const next = this.guideButton(h), top = next.y - 97
    const card: Rect = { x: 30, y: top, w: 330, h: 149 }
    drawMiniCatEars(c, card.x + 54, card.x + card.w - 54, card.y + 2, '#DDA5B9', '#FFF5F1', '#FAC3D3', 1.35)
    raised(c, card, 20, '#FFFDFB', '#FCEEF4', '#DDA5B9', 4)
    innerGloss(c, card, 20, 3.2)
    const [title, first, second] = guidePages[step - 1]
    icon(c, 'paw', 48, top + 26, 13, '#EC7B97')
    label(c, title, 60, top + 26, 19.5, '#6E3C4A', true)
    label(c, first, 51, top + 57, 14.2, '#7D5161')
    label(c, second, 51, top + 78, 14.2, '#7D5161')
    for (let i = 1; i <= 3; i++) oval(c, 55 + i * 12, top + 119, 3.8, 3.8, i === step ? '#EC7B97' : '#E6C9D4')
    label(c, step + '/3', 110, top + 119, 13, '#9E7484', true)
    raised(c, next, 15, macaron.lemonLight, macaron.peach, '#DF9386', 2.4)
    innerGloss(c, next, 15, 2.2)
    label(c, step === 3 ? '开始逛猫窝！' : '下一步', next.x + next.w / 2, next.y + 21, 15.5, '#6E3C4A', true, 'center')
  }
}
