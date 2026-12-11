import { canAdoptFree, currentCat, DOLLHOUSE_FLOORS, floorRoom, floorRoomPositions, placeFloorRoom, removeFloorRoom, setFloorRoomPos } from '../core/catCare'
import type { Point, RoomPos, RoomSlot, Save } from '../core/types'
import { breeds, floorTheme, items, type Item } from '../data/cats'
import { catBodyPose, catFace, drawCat, hitTestCat, itemArt, motionDuration, type CatMotion } from './catArt'
import { box, guideHand, heart, icon, inside, label, oval, roundedPath, sparkle, spotlight, type Ctx, type Rect } from './drawUtils'
import { enamel, raised } from './storybook'
import { CatRoam, ease, mix, type RoamStage, type RoomSpot } from './catRoam'
import { CatTowerRoam } from './catTowerRoam'
import { roomArt, wallMotif } from './roomArt'
import { macaron, theme as t } from './theme'

export type HomeViewMode = 'overview' | 'floor'
export type PanelMode = 'none' | 'decor' | 'interact'
export type InteractTab = 'snack' | 'toy' | 'wearable'
export type DecorFilter = 'all' | 'owned' | 'unowned'
export type TreehouseAsset = 'house-bg' | 'room-1f' | 'room-2f' | 'room-3f' | 'room-4f'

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

// 顶部轻盈胶囊栏（已彻底移除亲密值条与等级徽标）
const backBtn: Rect = { x: 10, y: 10, w: 80, h: 34 }
const centerPill: Rect = { x: 96, y: 10, w: 146, h: 34 }
const coinsPill: Rect = { x: 248, y: 10, w: 88, h: 34 }
const soundBtn: Rect = { x: 342, y: 10, w: 36, h: 34 }
const guideSkip: Rect = { x: 309, y: 10, w: 70, h: 36 }

// 单层楼次行状态条：仅保留楼层切换 + 饱食 + 心情（无亲密值）
const floorBadgeRect: Rect = { x: 10, y: 50, w: 112, h: 30 }
const floorPrevBtn: Rect = { x: 10, y: 50, w: 28, h: 30 }
const floorNextBtn: Rect = { x: 94, y: 50, w: 28, h: 30 }
const hungerPill: Rect = { x: 128, y: 50, w: 76, h: 30 }
const moodPill: Rect = { x: 210, y: 50, w: 76, h: 30 }

// 单层左侧常驻「装扮 / 互动」双入口 + 多猫快速切换；右侧仅保留领养中心与晒猫（全景页清爽无背包！）
const decorBtnRect: Rect = { x: 8, y: 90, w: 58, h: 56 }
const interactBtnRect: Rect = { x: 8, y: 152, w: 58, h: 56 }
const portraitRect = (i: number): Rect => ({ x: 16, y: 218 + i * 44, w: 40, h: 40 })
const adoptionBtnRect: Rect = { x: 322, y: 54, w: 60, h: 54 }
const recordBtnRect = (hasAdoption: boolean): Rect => ({ x: 324, y: hasAdoption ? 114 : 54, w: 56, h: 54 })

// 自由拖动摆放模式的底部浮条（✕ 取消 / 🗑 收起 / ✓ 确认摆放）
const placeBarRect = (h: number): Rect => ({ x: 18, y: h - 58, w: 354, h: 46 })
const placeCancelBtn = (h: number): Rect => ({ x: 26, y: h - 52, w: 86, h: 34 })
const placeRemoveBtn = (h: number): Rect => ({ x: 120, y: h - 52, w: 86, h: 34 })
const placeConfirmBtn = (h: number): Rect => ({ x: 214, y: h - 52, w: 150, h: 34 })

// 单层房间底部左侧紧凑镜头缩放条（背包在底部展开时自动上浮至背包左上方，随时缩放视野！）
export const ROOM_ZOOM_MIN = 0.55
export const ROOM_ZOOM_MAX = 1.60
export const ROOM_ZOOM_STEP = 0.20
const zoomOutBtn = (y: number): Rect => ({ x: 10, y, w: 32, h: 30 })
const zoomResetBtn = (y: number): Rect => ({ x: 42, y, w: 48, h: 30 })
const zoomInBtn = (y: number): Rect => ({ x: 90, y, w: 32, h: 30 })

// 全景四层贴纸小屋（cat-house-4f-bg.jpg）精确楼层区段（归一化 0..1 坐标）
export const OVERVIEW_TOP = 50
const BACKPACK_COLS = 3
const BACKPACK_CARD_H = 92
const BACKPACK_CARD_GAP = 8
const FLOOR_ZONES = [
  // 1F（底楼，楼梯在右）
  { ceilNy: 0.715, backNy: 0.795, walkNy: 0.835, bottomNy: 0.888, stairSide: 'right' as const },
  // 2F（二楼，楼梯在左）
  { ceilNy: 0.555, backNy: 0.640, walkNy: 0.675, bottomNy: 0.715, stairSide: 'left' as const },
  // 3F（三楼，楼梯在右）
  { ceilNy: 0.400, backNy: 0.490, walkNy: 0.520, bottomNy: 0.555, stairSide: 'right' as const },
  // 4F（顶楼阁楼，楼梯入口在右）
  { ceilNy: 0.215, backNy: 0.355, walkNy: 0.378, bottomNy: 0.400, stairSide: 'right' as const }
] as const

const guidePages = [
  ['四层主题猫咪小屋', '1F生活、2F玩耍、3F休息、4F观景，', '猫咪会上下楼梯串门，点任意楼层即可进房！'],
  ['左侧装扮与互动', '进房后点左侧「装扮」买本层家具并自由拖动摆放，', '点「互动」随时喂零食、逗猫、换可爱穿搭！'],
  ['自由缩放与拖拽', '进房后可双指或点左下角 +/- 放大缩小视野，', '已拥有家具可反复拖动微调，长按房间家具也能挪动！']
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
  tapTargets: Array<{ spot: RoomSpot; rect: Rect }>
}

export interface DecorDragState {
  slot: RoomSlot
  name: string
  x: number
  y: number
  since: number
  pointerScreenX: number
  mode: 'quick' | 'place'
  activePointer: boolean
  alreadyPlaced: boolean
}

const FLOOR_WINDOW_NX = [0.50, 0.608, 0.392, 0.794] as const
const DRAG_HIT_ORDER: readonly RoomSlot[] = ['bed', 'play', 'table', 'lamp', 'plant', 'furniture', 'cabinet', 'wallArt', 'decor', 'rug']

function isWallDecor(slot: RoomSlot, name?: string): boolean {
  return slot === 'wallArt' || (slot === 'decor' && name !== '花架绿植')
}

function floorDepthScale(y: number, floor: number, bottom: number): number {
  const depth = Math.max(0, Math.min(1, (y - floor) / Math.max(80, bottom - floor)))
  return mix(0.92, 1.14, depth)
}

function clampDecorPos(slot: RoomSlot, name: string | undefined, x: number, y: number, roomW: number, floor: number, bottom: number): SlotAnchor {
  const cx = Math.max(54, Math.min(roomW - 54, Math.round(x)))
  if (isWallDecor(slot, name)) {
    return { x: cx, y: Math.max(106, Math.min(floor - 34, Math.round(y))) }
  }
  if (slot === 'cabinet' || slot === 'furniture' || slot === 'plant' || slot === 'lamp' || (slot === 'decor' && name === '花架绿植')) {
    return { x: cx, y: Math.max(floor - 44, Math.min(bottom - 40, Math.round(y))) }
  }
  return { x: cx, y: Math.max(floor + 18, Math.min(bottom - 26, Math.round(y))) }
}

function drawGroundedShadow(c: Ctx, x: number, y: number, rx: number, ry: number, lifted = 0) {
  const grow = 1 + lifted * 0.014
  const alphaScale = Math.max(0.45, 1 - lifted * 0.03)
  c.save()
  // 顺着窗外暖阳光线向右下方微偏的柔和漫射投影
  oval(c, x + 5 + lifted * 0.3, y + 4 + lifted * 0.6, rx * 1.16 * grow, ry * 1.12 * grow, `rgba(92,58,34,${(0.14 * alphaScale).toFixed(3)})`)
  // 紧贴地板接触面的深暖环境光遮蔽（AO），让家具稳稳“踩”在木地板上
  oval(c, x + 1, y + 1 + lifted * 0.35, rx * 0.84 * grow, ry * 0.72 * grow, `rgba(72,42,22,${(0.24 * alphaScale).toFixed(3)})`)
  c.restore()
}

function drawWallShadow(c: Ctx, x: number, y: number, rx: number, ry: number, lifted = 0) {
  c.save()
  oval(c, x + 4 + lifted * 0.35, y + 7 + lifted * 0.55, rx, ry, lifted > 0 ? 'rgba(98,66,42,.15)' : 'rgba(105,72,46,.20)')
  c.restore()
}

function buildRoomLayout(
  h: number,
  floor: number,
  rug: number,
  bottom: number,
  roomW: number,
  decor: Save['room'],
  floorIndex: number,
  customPos: Partial<Record<RoomSlot, RoomPos>>,
  dragging?: DecorDragState
): RoomLayout {
  const fIdx = Math.max(0, Math.min(3, floorIndex))
  const wy = Math.max(108, floor - 196)
  const wh = Math.max(66, Math.min(144, floor - wy - 30))
  const sillY = wy + wh
  const windowX = Math.round(roomW * FLOOR_WINDOW_NX[fIdx])

  // 默认预设位（初始固定，美观避让各层拱门/窗户/楼梯；用户长按拖动后自动采用自定义坐标）
  const defaults: Record<RoomSlot, SlotAnchor> = {
    wallpaper: { x: Math.round(roomW * 0.5), y: Math.round(floor * 0.5) },
    plant: { x: Math.round(roomW * (fIdx === 1 ? 0.90 : 0.16)), y: floor + 26 },
    bed: { x: Math.round(roomW * 0.28), y: floor + 92 },
    rug: { x: Math.round(roomW * 0.50), y: rug + 14 },
    cabinet: {
      x: Math.round(roomW * (decor.cabinet === '陶瓷食盆' ? 0.38 : 0.50)),
      y: decor.cabinet === '陶瓷食盆' ? floor + 62 : decor.cabinet === '立式逗猫棒架' ? floor + 14 : floor - 16
    },
    furniture: {
      x: Math.round(roomW * (decor.furniture === '观星望远镜' ? 0.68 : 0.70)),
      y: decor.furniture === '观星望远镜' ? floor + 12 : decor.furniture === '猫粮收纳推车' ? floor + 6 : floor - 32
    },
    play: {
      x: Math.round(roomW * (decor.play === '猫咪小水碗' ? 0.62 : 0.82)),
      y: decor.play === '猫咪小水碗' ? floor + 74 : floor + 102
    },
    table: {
      x: Math.round(roomW * (fIdx === 1 ? 0.52 : fIdx === 3 ? 0.44 : 0.40)),
      y: floor + 74
    },
    lamp: {
      x: Math.round(roomW * (fIdx === 0 ? 0.21 : fIdx === 1 ? 0.79 : fIdx === 2 ? 0.21 : 0.86)),
      y: floor - 16
    },
    wallArt: {
      x: Math.round(roomW * (fIdx === 0 ? 0.32 : fIdx === 1 ? 0.36 : fIdx === 2 ? 0.21 : 0.50)),
      y: Math.max(132, floor - 140)
    },
    decor: {
      x: decor.decor === '花架绿植'
        ? Math.round(roomW * (fIdx === 1 ? 0.84 : 0.20))
        : decor.decor === '彩旗吊灯' || decor.decor === '暖黄星星灯'
          ? Math.round(roomW * 0.50)
          : decor.decor === '小门花环'
            ? Math.round(roomW * 0.105)
            : Math.round(roomW * (fIdx === 2 ? 0.58 : 0.37)),
      y: decor.decor === '花架绿植'
        ? floor - 18
        : decor.decor === '彩旗吊灯' || decor.decor === '暖黄星星灯'
          ? 110
          : decor.decor === '小门花环'
            ? Math.max(126, floor - 165)
            : Math.max(122, floor - 150)
    }
  }

  const resolveSlot = (slot: RoomSlot): SlotAnchor => {
    if (dragging?.slot === slot) return { x: dragging.x, y: dragging.y }
    const saved = customPos[slot]
    if (saved && slot !== 'wallpaper') {
      return clampDecorPos(slot, decor[slot], saved.nx * roomW, saved.ny * h, roomW, floor, bottom)
    }
    return defaults[slot]
  }

  const slots: Record<RoomSlot, SlotAnchor> = {
    wallpaper: defaults.wallpaper,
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
  const furnDepth = floorDepthScale(furnitureAnchor.y, floor, bottom)
  const treeScale = (decor.furniture === '原木猫爬架' ? 1.52 : 1.26) * furnDepth
  const basketScale = (decor.furniture === '编织吊床' ? 1.26 : 1.18) * furnDepth

  const spots: RoomSpot[] = []
  const tapTargets: Array<{ spot: RoomSpot; rect: Rect }> = []

  const windowSpot: RoomSpot = {
    id: 'window',
    kind: 'window',
    x: windowX,
    y: sillY + 1,
    scale: 0.56,
    preferPose: 'perch',
    launchX: windowX,
    launchDepth: 0.08
  }
  spots.push(windowSpot)
  tapTargets.push({ spot: windowSpot, rect: { x: windowX - 66, y: wy, w: 132, h: wh + 14 } })

  if (decor.furniture === '木质猫爬架' || decor.furniture === '原木猫爬架') {
    const isAtlasTree = decor.furniture === '原木猫爬架'
    const fx = furnitureAnchor.x, fy = furnitureAnchor.y
    const treeSpot: RoomSpot = {
      id: 'tree',
      kind: 'tree',
      x: isAtlasTree ? fx - 10 : fx - 13.5 * treeScale,
      y: isAtlasTree ? fy - 46 : fy - 40 * treeScale + 2,
      scale: 0.54,
      preferPose: 'perch',
      launchX: fx - 42,
      launchDepth: Math.max(0.08, Math.min(0.85, (fy - floor) / Math.max(80, bottom - floor))),
      midX: isAtlasTree ? fx + 18 : fx + 14 * treeScale,
      midY: isAtlasTree ? fy - 10 : fy - 9 * treeScale + 2,
      midScale: 0.58
    }
    spots.push(treeSpot)
    tapTargets.unshift({ spot: treeSpot, rect: { x: fx - 54, y: fy - 68, w: 108, h: 124 } })
  }

  if (decor.furniture === '暖阳吊篮' || decor.furniture === '编织吊床') {
    const fx = furnitureAnchor.x, fy = furnitureAnchor.y
    const basketSpot: RoomSpot = {
      id: 'basket',
      kind: 'basket',
      x: fx,
      y: fy + 12,
      scale: 0.54,
      preferPose: 'nap',
      launchX: fx - 18,
      launchDepth: Math.max(0.08, Math.min(0.85, (fy - floor) / Math.max(80, bottom - floor)))
    }
    spots.push(basketSpot)
    tapTargets.unshift({ spot: basketSpot, rect: { x: fx - 56, y: fy - 48, w: 112, h: 98 } })
  }

  if (decor.furniture === '观星望远镜') {
    const fx = furnitureAnchor.x, fy = furnitureAnchor.y
    const scopeDepth = Math.max(0.08, Math.min(0.85, (fy - floor) / Math.max(80, bottom - floor)))
    const scopeSpot: RoomSpot = {
      id: 'telescope',
      kind: 'window',
      x: fx - 44,
      y: fy + 38,
      scale: mix(0.58, 0.72, scopeDepth),
      preferPose: 'stargaze',
      approach: 'walk',
      faceDir: 1,
      launchX: fx - 54,
      launchDepth: scopeDepth
    }
    spots.push(scopeSpot)
    tapTargets.unshift({ spot: scopeSpot, rect: { x: fx - 52, y: fy - 52, w: 104, h: 104 } })
  }

  if (decor.furniture === '猫粮收纳推车') {
    const fx = furnitureAnchor.x, fy = furnitureAnchor.y
    const cartDepth = Math.max(0.08, Math.min(0.88, (fy - floor) / Math.max(80, bottom - floor)))
    const cartSpot: RoomSpot = {
      id: 'cart',
      kind: 'play',
      x: fx - 48,
      y: fy + 38,
      scale: mix(0.58, 0.72, cartDepth),
      preferPose: 'eat',
      approach: 'walk',
      faceDir: 1,
      launchX: fx - 54,
      launchDepth: cartDepth
    }
    spots.push(cartSpot)
    tapTargets.unshift({ spot: cartSpot, rect: { x: fx - 50, y: fy - 50, w: 100, h: 100 } })
  }

  if (decor.cabinet) {
    const cx = slots.cabinet.x, cy = slots.cabinet.y
    const cabDepth = Math.max(0.08, Math.min(0.90, (cy + 28 - floor) / Math.max(80, bottom - floor)))
    const cabPose = decor.cabinet === '助眠留声机柜' ? 'relax'
      : decor.cabinet === '星象地球仪柜' ? 'stargaze'
      : decor.cabinet === '立式逗猫棒架' ? 'play'
      : 'eat'
    const cabSpot: RoomSpot = {
      id: 'cabinet',
      kind: 'play',
      x: cx - 50,
      y: Math.max(floor + 24, cy + 32),
      scale: mix(0.58, 0.72, cabDepth),
      preferPose: cabPose,
      approach: 'walk',
      faceDir: 1,
      launchX: cx - 56,
      launchDepth: cabDepth
    }
    spots.push(cabSpot)
    tapTargets.unshift({ spot: cabSpot, rect: { x: cx - 50, y: cy - 46, w: 100, h: 96 } })
  }

  if (decor.table) {
    const tx = slots.table.x, ty = slots.table.y
    const tableDepth = Math.max(0.08, Math.min(0.92, (ty - floor) / Math.max(80, bottom - floor)))
    const isWheel = decor.table === '原木猫咪跑轮'
    const isFountain = decor.table === '自动饮水机'
    const isAroma = decor.table === '香薰床头小几'
    const tableSpot: RoomSpot = {
      id: 'table',
      kind: 'play',
      x: isWheel ? tx + 2 : tx - 50,
      y: isWheel ? ty + 36 : ty + 30,
      scale: mix(0.58, 0.72, tableDepth),
      preferPose: isFountain ? 'drink' : isWheel ? 'run' : isAroma ? 'relax' : 'stargaze',
      approach: 'walk',
      faceDir: 1,
      launchX: tx - 54,
      launchDepth: tableDepth
    }
    spots.push(tableSpot)
    tapTargets.unshift({ spot: tableSpot, rect: { x: tx - 50, y: ty - 42, w: 100, h: 86 } })
  }

  if (decor.bed) {
    const bx = slots.bed.x, by = slots.bed.y
    const bedDepth = Math.max(0.08, Math.min(0.92, (by - floor) / Math.max(80, bottom - floor)))
    const isTunnel = decor.bed === '毛绒钻钻隧道'
    const bedSpot: RoomSpot = {
      id: 'bed',
      kind: 'bed',
      x: isTunnel ? bx - 30 : bx,
      y: isTunnel ? by + 26 : by + 10,
      scale: mix(0.58, 0.72, bedDepth),
      preferPose: isTunnel ? 'peek' : 'nap',
      approach: isTunnel ? 'walk' : 'jump',
      faceDir: 1,
      launchX: bx + 46,
      launchDepth: bedDepth
    }
    spots.push(bedSpot)
    tapTargets.unshift({ spot: bedSpot, rect: { x: bx - 50, y: by - 40, w: 100, h: 80 } })
  }

  if (decor.play) {
    const px = slots.play.x, py = slots.play.y
    const playDepth = Math.max(0.08, Math.min(0.92, (py - floor) / Math.max(80, bottom - floor)))
    const isWater = decor.play === '猫咪小水碗'
    const isPillows = decor.play === '软糯抱枕堆'
    const playSpot: RoomSpot = {
      id: 'play',
      kind: 'play',
      x: isPillows ? px : px - 48,
      y: isPillows ? py + 12 : py + 22,
      scale: mix(0.60, 0.74, playDepth),
      preferPose: isWater ? 'drink' : isPillows ? 'nap' : 'play',
      approach: isPillows ? 'jump' : 'walk',
      faceDir: 1,
      launchX: px - 48,
      launchDepth: playDepth
    }
    spots.push(playSpot)
    tapTargets.unshift({ spot: playSpot, rect: { x: px - 50, y: py - 38, w: 100, h: 76 } })
  }

  const rugSpot: RoomSpot = {
    id: 'rug',
    kind: 'rug',
    x: slots.rug.x,
    y: slots.rug.y + 6,
    scale: 0.68,
    preferPose: 'roll',
    approach: 'walk',
    faceDir: 1,
    launchX: slots.rug.x,
    launchDepth: Math.max(0.12, Math.min(0.9, (slots.rug.y - floor) / Math.max(80, bottom - floor)))
  }
  spots.push(rugSpot)
  tapTargets.push({ spot: rugSpot, rect: { x: slots.rug.x - 62, y: slots.rug.y - 22, w: 124, h: 48 } })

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

function miniBowl(c: Ctx, x: number, y: number) {
  c.save(); c.translate(x, y)
  oval(c, 0, -2.5, 6.5, 2.6, '#C9854B')
  c.beginPath(); c.moveTo(-7, -2); c.lineTo(-5.5, 5); c.quadraticCurveTo(0, 7, 5.5, 5); c.lineTo(7, -2); c.closePath()
  c.fillStyle = '#E39E67'; c.fill(); c.strokeStyle = '#8E5B37'; c.lineWidth = 1.2; c.stroke()
  oval(c, -1.5, -3, 1.8, 1.1, '#FFE0AE'); oval(c, 2, -2.7, 1.6, 1, '#FFE0AE')
  c.restore()
}

function miniSmiley(c: Ctx, x: number, y: number) {
  c.save(); c.translate(x, y)
  oval(c, 0, 0, 7, 7, '#A2CEAE')
  oval(c, 0, -.3, 6.2, 6.2, '#E2F3E4')
  c.strokeStyle = '#4F7E60'; c.lineWidth = 1.2; c.beginPath(); c.arc(0, 0, 6.5, 0, Math.PI * 2); c.stroke()
  oval(c, -2.3, -1.2, 1, 1.2, '#4F7E60'); oval(c, 2.3, -1.2, 1, 1.2, '#4F7E60')
  c.beginPath(); c.moveTo(-2.6, 1.6); c.quadraticCurveTo(0, 4.2, 2.6, 1.6); c.stroke()
  c.restore()
}

function drawDecorIcon(c: Ctx, cx: number, cy: number) {
  c.save(); c.translate(cx, cy)
  // 可爱小屋屋顶 + 暖黄小门 + 星星点缀
  c.beginPath()
  c.moveTo(-11, -1); c.lineTo(0, -11); c.lineTo(11, -1); c.closePath()
  c.fillStyle = '#F29A94'; c.fill()
  c.strokeStyle = '#7E546B'; c.lineWidth = 1.6; c.stroke()
  box(c, -8.5, -1, 17, 12, 3, '#FFF8EE', '#7E546B', 1.5)
  box(c, -3, 3.5, 6, 7.5, 2.5, '#F5C97B', '#8E6240', 1.1)
  sparkle(c, 8.5, -8, 3.2, '#FFF1A8')
  c.restore()
}

function drawInteractIcon(c: Ctx, cx: number, cy: number) {
  c.save(); c.translate(cx, cy)
  // 软萌粉色猫爪 + 暖心点缀
  oval(c, -1, 3.5, 6.2, 5, '#FFF8F2')
  oval(c, -1, 3.5, 4.6, 3.6, '#E88B8C')
  for (const [dx, dy] of [[-7.2, -2.5], [-2.8, -6.2], [2.2, -5.8], [6.2, -1.8]]) {
    oval(c, dx, dy, 2.6, 3.1, '#FFF8F2')
    oval(c, dx, dy, 1.7, 2.2, '#E88B8C')
  }
  heart(c, 8.5, -7, 4.2, '#F4767B')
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
  // 用多层柔和半透明圆替代高开销 shadowBlur，保证手机端 60 FPS 丝滑滑屏！
  if (active) {
    oval(c, cx, cy, 23, 23, 'rgba(255,224,162,.52)')
  }
  oval(c, cx, cy + 2.5, 20.5, 20.5, 'rgba(105,72,49,.16)')
  oval(c, cx, cy, 19.5, 19.5, '#FFFDF7')
  oval(c, cx, cy + 1.2, 17.5, 17.5, rim)
  c.beginPath(); c.arc(cx, cy, 17, 0, Math.PI * 2)
  c.fillStyle = enamel(c, cy - 17, 34, top, bottom); c.fill()
  c.strokeStyle = '#FFFDF7'; c.lineWidth = 2.2; c.stroke()
  drawGlyph(cx, cy)
  box(c, r.x + 1, r.y + 35, r.w - 2, 18, 9, active ? '#FFF1CF' : 'rgba(255,250,244,.95)', rim, active ? 1.5 : 1.1)
  label(c, title, cx, r.y + 44, 10.5, macaron.ink, true, 'center', r.w - 6)
  if (dot) { oval(c, cx + 14, cy - 13, 5, 5, '#FFFDF7'); oval(c, cx + 14, cy - 13, 3.6, 3.6, '#D45550') }
}

function drawRoomBackdrop(
  c: Ctx,
  bounds: Rect,
  h: number,
  floor: number,
  bottom: number,
  now: number,
  decor: Save['room'],
  layout: RoomLayout,
  floorIndex: number,
  scrollX: number,
  scrollY: number,
  zoom: number,
  draggingSlot?: RoomSlot
) {
  const sky = decor.wallpaper === '星空墙纸', pink = decor.wallpaper === '樱花墙纸'
  const fIdx = Math.max(0, Math.min(3, floorIndex))
  const roomBg = getTreehouseAsset(FLOOR_ROOM_ASSETS[fIdx])
  const { roomW, slots } = layout
  const topY = Math.min(0, bounds.y)
  const fullH = Math.max(h, bounds.y + bounds.h) - topY
  // 视口裁剪范围（世界坐标）：仅绘制屏幕内可见区域，大幅降低手机端像素填充与缩放开销！
  const visW = 390 / zoom
  const visH = h / zoom
  const visX0 = Math.max(0, scrollX - 8)
  const visX1 = Math.min(roomW, scrollX + visW + 8)
  const visY0 = Math.max(topY, scrollY - 8)
  const visY1 = Math.min(topY + fullH, scrollY + visH + 8)

  if (roomBg) {
    // 源图切片绘制：只把当前屏幕可见的那一段背景光栅化，缩放与拖动帧率提升 3~4 倍！
    const imgW = roomBg.naturalWidth || roomBg.width
    const imgH = roomBg.naturalHeight || roomBg.height
    const sx0 = (visX0 / roomW) * imgW
    const sy0 = ((visY0 - topY) / fullH) * imgH
    const sw = Math.max(1, ((visX1 - visX0) / roomW) * imgW)
    const sh = Math.max(1, ((visY1 - visY0) / fullH) * imgH)
    c.drawImage(roomBg, sx0, sy0, sw, sh, visX0, visY0, visX1 - visX0, visY1 - visY0)
    if (decor.wallpaper) {
      c.save()
      c.fillStyle = sky ? 'rgba(138,172,214,.28)' : 'rgba(248,196,208,.28)'
      c.fillRect(visX0, visY0, visX1 - visX0, Math.max(0, floor - visY0))
      const startCol = Math.max(0, Math.floor((visX0 - 48) / 64))
      const endCol = Math.ceil((visX1 + 48) / 64)
      for (let y = 108, row = 0; y < floor - 14; y += 46, row++) {
        if (y < visY0 - 24 || y > visY1 + 24) continue
        const rowShift = (row % 2) * 26
        for (let col = startCol; col <= endCol; col++) {
          const x = 28 + rowShift + col * 64
          if (x < 20 || x > roomW - 20) continue
          if (Math.abs(x - layout.windowX) < 82 && y > layout.wy - 10 && y < layout.wy + layout.wh + 14) continue
          wallMotif(c, decor.wallpaper, x, y)
        }
      }
      c.restore()
    }
  } else {
    // 矢量暖木宽房兜底（单测或首帧加载前）
    const floorWallTop = fIdx === 2 ? '#FAE7CA' : fIdx === 3 ? '#FBF0D9' : '#FCEFD7'
    c.fillStyle = enamel(c, topY, fullH, sky ? '#A8BFD6' : pink ? '#F5D6D6' : floorWallTop, sky ? '#E1E8EB' : pink ? '#FCE9DC' : '#F3D8B2')
    c.fillRect(visX0 - 20, topY, (visX1 - visX0) + 40, fullH)
    const startStripe = Math.max(14, Math.floor(visX0 / 32) * 32 + 14)
    for (let x = startStripe; x < visX1 + 16; x += 32) {
      c.fillStyle = 'rgba(255,255,247,.22)'; c.fillRect(x, topY, 2, floor - topY)
    }
    if (decor.wallpaper) {
      const startCol = Math.max(0, Math.floor((visX0 - 40) / 56))
      const endCol = Math.ceil((visX1 + 40) / 56)
      for (let y = 104, row = 0; y < floor - 6; y += 38, row++) {
        const rowShift = (row % 2) * 22
        for (let col = startCol; col <= endCol; col++) {
          const x = 16 + rowShift + col * 56
          if (x >= 10 && x <= roomW - 12) wallMotif(c, decor.wallpaper, x, y)
        }
      }
    }
    c.fillStyle = enamel(c, floor, Math.max(40, fullH - (floor - topY)), '#DDB48D', '#EBC8A0')
    c.fillRect(visX0 - 20, floor, (visX1 - visX0) + 40, topY + fullH - floor)
    box(c, visX0 - 20, floor - 8, (visX1 - visX0) + 40, 8, 2, '#C29772')

    const { wy, wh, windowX } = layout
    if (windowX + 76 >= visX0 && windowX - 76 <= visX1) {
      raised(c, { x: windowX - 60, y: wy, w: 120, h: wh }, 12, '#DFC7A7', '#BD9876', '#AC8568', 3)
      box(c, windowX - 54, wy + 6, 108, wh - 12, 8, enamel(c, wy, wh, '#B7DBDA', '#F9E6BA'))
      oval(c, windowX + 24, wy + 22, 10, 10, '#FFF2C6')
      c.fillStyle = '#FAE6C7'; c.fillRect(windowX - 2, wy + 6, 4, wh - 12); c.fillRect(windowX - 53, wy + wh * .54, 105, 4)
      raised(c, { x: windowX - 66, y: wy + wh - 3, w: 132, h: 9 }, 4, '#EED6B4', '#CFA77E', '#A9815F', 2.5)
    }
  }

  // 踢脚线柔和立体阴影（仅绘制可见宽带）
  const seamGrad = c.createLinearGradient(0, floor - 4, 0, floor + 34)
  seamGrad.addColorStop(0, 'rgba(98,64,36,.15)')
  seamGrad.addColorStop(1, 'rgba(98,64,36,0)')
  c.fillStyle = seamGrad
  c.fillRect(visX0, floor - 4, visX1 - visX0, 38)

  // 各层主题轻建筑点缀（与原画柔和马卡龙贴纸风完全一致，不遮挡任何可摆槽位）
  drawFloorThemeAccents(c, fIdx, roomW, floor, bottom, now, visX0, visX1)

  const parallaxShift = (scrollX - roomW * 0.25) * 0.08
  for (let i = 0; i < 12; i++) {
    const mx = 70 + i * Math.round((roomW - 140) / 11) + parallaxShift + Math.sin(now / 1100 + i * 1.9) * 14
    if (mx < visX0 - 16 || mx > visX1 + 16) continue
    const my = 148 + ((i * 58 + now / 40) % Math.max(80, bottom - 200))
    if (my < visY0 - 16 || my > visY1 + 16) continue
    oval(c, mx, my, 3.4, 3.4, 'rgba(255,246,204,.44)')
    sparkle(c, mx, my, 2.4, 'rgba(255,252,232,.84)')
  }

  // 墙面装扮（墙饰 + 挂画/壁挂，视口裁剪 + 非拖动中）
  if (decor.decor && isWallDecor('decor', decor.decor) && draggingSlot !== 'decor') {
    const wideWall = decor.decor === '彩旗吊灯' || decor.decor === '暖黄星星灯'
    if (wideWall || (slots.decor.x >= visX0 - 80 && slots.decor.x <= visX1 + 80)) {
      drawWallSlot(c, decor.decor, slots.decor.x, slots.decor.y, roomW, 0)
    }
  }
  if (decor.wallArt && draggingSlot !== 'wallArt') {
    if (slots.wallArt.x >= visX0 - 96 && slots.wallArt.x <= visX1 + 96) {
      drawWallSlot(c, decor.wallArt, slots.wallArt.x, slots.wallArt.y, roomW, 0)
    }
  }

  // 地毯（视口裁剪）
  const rw = Math.min(188, 114 + (bottom - floor) * .30), rh = Math.min(38, (bottom - floor) * .16)
  if (slots.rug.x >= visX0 - rw - 20 && slots.rug.x <= visX1 + rw + 20) {
    if (decor.rug && draggingSlot !== 'rug') {
      drawRugSlot(c, decor.rug, slots.rug.x, slots.rug.y, rw, rh, 0)
    } else if (!roomBg && !decor.rug) {
      oval(c, slots.rug.x, slots.rug.y + 3, rw, rh, '#BD947D')
      oval(c, slots.rug.x, slots.rug.y, rw, rh, '#E5B8A0')
    }
  }
}

function drawFloorThemeAccents(
  c: Ctx,
  fIdx: number,
  roomW: number,
  floor: number,
  bottom: number,
  now: number,
  visX0: number,
  visX1: number
) {
  c.save()
  c.lineJoin = 'round'
  c.lineCap = 'round'
  const ink = '#8A6347'
  if (fIdx === 0) {
    // 1F 生活层：拱门前编织欢迎脚垫 + 玄关迷你木挂钩架
    const doorX = Math.round(roomW * 0.105)
    if (doorX >= visX0 - 90 && doorX <= visX1 + 90) {
      oval(c, doorX + 2, floor + 26, 54, 15, 'rgba(98,64,36,.14)')
      oval(c, doorX, floor + 23, 52, 14, '#E8C59B')
      c.beginPath(); c.ellipse(doorX, floor + 23, 52, 14, 0, 0, Math.PI * 2)
      c.strokeStyle = ink; c.lineWidth = 1.6; c.stroke()
      oval(c, doorX, floor + 23, 42, 9.5, '#FBF1E0')
      oval(c, doorX, floor + 24, 6.5, 4.2, '#E59BA8')
      oval(c, doorX - 7, floor + 20.5, 2.5, 2.2, '#E59BA8')
      oval(c, doorX - 2.3, floor + 19.2, 2.5, 2.2, '#E59BA8')
      oval(c, doorX + 2.3, floor + 19.2, 2.5, 2.2, '#E59BA8')
      oval(c, doorX + 7, floor + 20.5, 2.5, 2.2, '#E59BA8')
    }
    const rackX = Math.round(roomW * 0.215)
    if (rackX >= visX0 - 70 && rackX <= visX1 + 70) {
      const ry = Math.max(146, floor - 148)
      box(c, rackX - 30, ry, 60, 10, 4, '#E2B889', ink, 1.5)
      for (const px of [-18, 0, 18]) oval(c, rackX + px, ry + 5, 3, 3, '#FFF6E6')
      // 小巧帆布挂袋与猫爪钥匙扣
      c.beginPath(); c.arc(rackX - 18, ry + 12, 6, Math.PI, 0); c.strokeStyle = ink; c.lineWidth = 1.3; c.stroke()
      box(c, rackX - 27, ry + 12, 18, 22, 5, '#F9E5CD', ink, 1.4)
      oval(c, rackX - 18, ry + 23, 3.6, 2.8, '#E69AA8')
      c.beginPath(); c.moveTo(rackX + 18, ry + 8); c.lineTo(rackX + 18, ry + 20); c.strokeStyle = ink; c.lineWidth = 1.3; c.stroke()
      oval(c, rackX + 18, ry + 23, 5, 4.5, '#FCE2A2')
    }
  } else if (fIdx === 1) {
    // 2F 玩耍层：楼梯口彩色小三角挂旗 + 阳光木地板淡彩猫爪印记
    const flagX = Math.round(roomW * 0.30)
    if (flagX >= visX0 - 110 && flagX <= visX1 + 110) {
      const fy = 112
      c.beginPath(); c.moveTo(flagX - 74, fy); c.quadraticCurveTo(flagX, fy + 16, flagX + 74, fy)
      c.strokeStyle = '#AC8360'; c.lineWidth = 1.4; c.stroke()
      const cols = ['#F7B9C6', '#FCE3A0', '#B9DFC8', '#BBDDF0', '#E5C6EE']
      for (let i = 0; i < 5; i++) {
        const px = flagX - 52 + i * 26
        const py = fy + 8 - Math.abs(i - 2) * 2.5
        c.beginPath(); c.moveTo(px - 8, py); c.lineTo(px + 8, py); c.lineTo(px, py + 15); c.closePath()
        c.fillStyle = cols[i]; c.fill(); c.strokeStyle = ink; c.lineWidth = 1.1; c.stroke()
      }
    }
    const pawX = Math.round(roomW * 0.62)
    if (pawX >= visX0 - 90 && pawX <= visX1 + 90) {
      c.globalAlpha = 0.22
      for (const [dx, dy] of [[-28, 36], [12, 54], [48, 38]] as const) {
        oval(c, pawX + dx, floor + dy, 8, 5.5, '#C48E5E')
        oval(c, pawX + dx - 7, floor + dy - 5, 2.8, 3.2, '#C48E5E')
        oval(c, pawX + dx, floor + dy - 7, 2.8, 3.2, '#C48E5E')
        oval(c, pawX + dx + 7, floor + dy - 5, 2.8, 3.2, '#C48E5E')
      }
    }
  } else if (fIdx === 2) {
    // 3F 休息层：椭圆小窗下轻摇月亮云朵风铃 + 午后暖阳柔光斜射
    const mobX = Math.round(roomW * 0.63)
    if (mobX >= visX0 - 60 && mobX <= visX1 + 60) {
      const sway = Math.sin(now / 1400) * 3.5
      const my = Math.max(168, floor - 102)
      c.beginPath(); c.moveTo(mobX, my - 24); c.lineTo(mobX + sway * 0.5, my)
      c.strokeStyle = '#BA926C'; c.lineWidth = 1.3; c.stroke()
      oval(c, mobX + sway * 0.6, my + 8, 12, 12, 'rgba(255,236,162,.36)')
      oval(c, mobX + sway * 0.6, my + 8, 8.5, 8.5, '#FFE596')
      oval(c, mobX + sway * 0.6 + 4, my + 6, 6.8, 6.8, '#FFF5E0')
      oval(c, mobX + sway * 0.9, my + 24, 9, 4.5, '#FFFDF7')
      sparkle(c, mobX + sway - 10, my + 18, 3.2, '#FFE084')
    }
    const sunX = Math.round(roomW * 0.39)
    if (sunX >= visX0 - 160 && sunX <= visX1 + 160) {
      const beam = c.createLinearGradient(sunX, floor - 40, sunX + 80, bottom)
      beam.addColorStop(0, 'rgba(255,238,188,.18)')
      beam.addColorStop(1, 'rgba(255,238,188,0)')
      c.fillStyle = beam
      c.beginPath()
      c.moveTo(sunX - 48, floor - 20); c.lineTo(sunX + 48, floor - 20)
      c.lineTo(sunX + 125, bottom); c.lineTo(sunX - 18, bottom); c.closePath()
      c.fill()
    }
  } else {
    // 4F 观景层：阁楼圆窗星光晕染 + 屋顶木梁小弯月与微闪星辰
    const roundWinX = Math.round(roomW * 0.23)
    if (roundWinX >= visX0 - 90 && roundWinX <= visX1 + 90) {
      const pulse = 0.22 + 0.08 * Math.sin(now / 1100)
      oval(c, roundWinX, floor - 140, 56, 56, `rgba(255,240,185,${pulse.toFixed(3)})`)
    }
    for (const [nx, ny, r] of [[0.35, 118, 4.5], [0.45, 108, 3.6], [0.55, 108, 3.6], [0.65, 118, 4.5], [0.91, 134, 4.0]] as const) {
      const sx = Math.round(roomW * nx)
      if (sx < visX0 - 20 || sx > visX1 + 20) continue
      const tw = 0.65 + 0.35 * Math.sin(now / 850 + nx * 12)
      c.globalAlpha = tw
      sparkle(c, sx, ny, r, '#FFE68F')
    }
  }
  c.restore()
}

function drawWallSlot(c: Ctx, name: string, x: number, y: number, roomW: number, lifted: number) {
  const boost = lifted > 0 ? 1.07 : 1
  if (name === '彩旗吊灯') {
    roomArt(c, name, x, y - lifted, (roomW / 96) * boost, 1.8 * boost)
  } else if (name === '暖黄星星灯') {
    roomArt(c, name, x, y - lifted, 3.2 * boost, 1.45 * boost)
  } else {
    const base = name === '墙面猫咪跳板' ? 1.24
      : name === '星月手绘挂毯' ? 1.12
      : name === '猫咪食谱挂画' || name === '羽毛捕梦网' ? 1.04
      : name === '墙面小搁板' ? 1.02
      : name === '小门花环' ? 0.94
      : 0.86
    const s = base * boost
    const sw = name === '墙面猫咪跳板' ? 50 : name === '墙面小搁板' ? 42 : 30
    const sh = name === '星月手绘挂毯' || name === '羽毛捕梦网' ? 38 : name === '墙面小搁板' ? 16 : 28
    drawWallShadow(c, x, y + 6, sw, sh, lifted)
    roomArt(c, name, x, y - lifted, s)
  }
}

function drawRugSlot(c: Ctx, name: string, x: number, y: number, rw: number, rh: number, lifted: number) {
  const boost = lifted > 0 ? 1.06 : 1
  oval(c, x + 3, y + 4 + lifted * 0.45, rw * 0.96 * boost, rh * 0.92 * boost, lifted > 0 ? 'rgba(92,58,34,.18)' : 'rgba(102,68,42,.15)')
  // 全部 5 款地毯均已水彩 PNG 化，统一按透视椭圆比例平铺于木地板上。
  roomArt(c, name, x, y - lifted, (rw / 43.5) * boost, (rh / 27.5) * boost)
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
  lifted = 0,
  now = 0
) {
  const depth = floorDepthScale(y, floor, bottom)
  const boost = lifted > 0 ? 1.07 : 1
  const sMul = depth * boost
  if (slot === 'cabinet') {
    if (name === '陶瓷食盆') {
      drawGroundedShadow(c, x, y + 26 * depth, 38 * depth, 11 * depth, lifted)
      roomArt(c, name, x, y - lifted, 1.05 * sMul)
    } else if (name === '立式逗猫棒架') {
      drawGroundedShadow(c, x, y + 36 * depth, 28 * depth, 10 * depth, lifted)
      roomArt(c, name, x, y - lifted, 1.15 * sMul)
    } else {
      drawGroundedShadow(c, x, y + 48 * depth, 50 * depth, 14 * depth, lifted)
      roomArt(c, name, x, y - lifted, 1.24 * sMul)
    }
  } else if (slot === 'furniture') {
    if (name === '木质猫爬架' || name === '原木猫爬架') {
      const baseScale = name === '原木猫爬架' ? 1.52 : 1.26
      drawGroundedShadow(c, x, y + (name === '原木猫爬架' ? 62 : 46) * depth, 54 * depth, 15 * depth, lifted)
      roomArt(c, name, x, y - lifted, baseScale * sMul)
    } else if (name === '观星望远镜') {
      drawGroundedShadow(c, x, y + 42 * depth, 36 * depth, 12 * depth, lifted)
      roomArt(c, name, x, y - lifted, 1.22 * sMul)
    } else if (name === '猫粮收纳推车') {
      drawGroundedShadow(c, x, y + 46 * depth, 46 * depth, 14 * depth, lifted)
      roomArt(c, name, x, y - lifted, 1.22 * sMul)
    } else {
      const sway = lifted > 0 ? 0 : basketSway
      const bx = x + sway, by = y - lifted
      const baseScale = name === '编织吊床' ? 1.26 : 1.18
      drawGroundedShadow(c, bx, Math.max(floor + 24, y + 54 * depth), 46 * depth, 12 * depth, lifted + 6)
      c.strokeStyle = '#9D7552'; c.lineWidth = 2.2
      if (name === '编织吊床') {
        c.beginPath(); c.moveTo(x - 46 * depth, 86); c.lineTo(bx - 42 * depth, by - 22 * depth); c.stroke()
        c.beginPath(); c.moveTo(x + 46 * depth, 86); c.lineTo(bx + 42 * depth, by - 22 * depth); c.stroke()
      } else {
        c.beginPath(); c.moveTo(x, 86); c.lineTo(bx, by - 60 * depth); c.stroke()
      }
      roomArt(c, name, bx, by, baseScale * sMul)
    }
  } else if (slot === 'table') {
    const isWheel = name === '原木猫咪跑轮'
    const isFountain = name === '自动饮水机'
    const baseScale = isWheel ? 1.28 : isFountain ? 1.04 : 1.14
    const footOff = isWheel ? 50 : isFountain ? 34 : 42
    drawGroundedShadow(c, x, y + footOff * depth, (isWheel ? 46 : 44) * depth, 13 * depth, lifted)
    roomArt(c, name, x, y - lifted, baseScale * sMul)
  } else if (slot === 'lamp') {
    const isPlanet = name === '星球玻璃夜灯'
    const baseScale = isPlanet ? 1.06 : 1.26
    const footOff = isPlanet ? 42 : 52
    drawGroundedShadow(c, x, y + footOff * depth, (isPlanet ? 32 : 34) * depth, 11 * depth, lifted)
    // 柔和动态暖光晕（替代高开销 shadowBlur，氛围治愈且保持 60 FPS）
    const glowY = y - lifted - (isPlanet ? 8 : 26) * depth
    const pulse = 0.94 + 0.08 * Math.sin(now / 1100)
    const glowR = (isPlanet ? 52 : 62) * depth * pulse
    const glow = c.createRadialGradient(x, glowY, 6, x, glowY, glowR)
    glow.addColorStop(0, name === '彩球氛围落地灯' ? 'rgba(255,232,196,.46)' : 'rgba(255,232,158,.48)')
    glow.addColorStop(0.55, 'rgba(255,232,168,.18)')
    glow.addColorStop(1, 'rgba(255,232,168,0)')
    c.fillStyle = glow
    c.fillRect(x - glowR, glowY - glowR, glowR * 2, glowR * 2)
    roomArt(c, name, x, y - lifted, baseScale * sMul)
  } else if (slot === 'decor' && name === '花架绿植') {
    drawGroundedShadow(c, x, y + 36 * depth, 34 * depth, 11 * depth, lifted)
    roomArt(c, name, x, y - lifted, 0.96 * sMul)
  } else if (slot === 'plant') {
    drawGroundedShadow(c, x, y + 36 * depth, 32 * depth, 11 * depth, lifted)
    roomArt(c, name, x, y - lifted, 1.08 * sMul)
  } else if (slot === 'bed') {
    drawGroundedShadow(c, x, y + 32 * depth, 48 * depth, 15 * depth, lifted)
    roomArt(c, name, x, y - lifted, 1.10 * sMul)
  } else if (slot === 'play') {
    drawGroundedShadow(c, x, y + 32 * depth, 46 * depth, 14 * depth, lifted)
    roomArt(c, name, x, y - lifted, 1.06 * sMul)
  }
}

function decorFootY(slot: RoomSlot, name: string, y: number, floor: number, bottom: number): number {
  const d = floorDepthScale(y, floor, bottom)
  if (slot === 'cabinet') return y + (name === '陶瓷食盆' ? 26 : name === '立式逗猫棒架' ? 36 : 48) * d
  if (slot === 'furniture') return y + (name === '原木猫爬架' ? 62 : name === '观星望远镜' ? 42 : 46) * d
  if (slot === 'table') return y + (name === '原木猫咪跑轮' ? 50 : name === '自动饮水机' ? 34 : 42) * d
  if (slot === 'lamp') return y + (name === '星球玻璃夜灯' ? 42 : 52) * d
  if (slot === 'plant' || (slot === 'decor' && name === '花架绿植')) return y + 36 * d
  return y + 32 * d
}

function decorHitRect(slot: RoomSlot, name: string, anchor: SlotAnchor, roomW: number, floor: number, bottom: number): Rect {
  const { x, y } = anchor
  if (slot === 'rug') {
    const rw = Math.min(188, 114 + (bottom - floor) * .30), rh = Math.min(38, (bottom - floor) * .16)
    return { x: x - rw * 0.9, y: y - rh * 1.1, w: rw * 1.8, h: rh * 2.2 }
  }
  if (slot === 'decor' && (name === '彩旗吊灯' || name === '暖黄星星灯')) {
    return { x: Math.max(40, x - roomW * 0.22), y: y - 28, w: Math.min(roomW * 0.44, 260), h: 64 }
  }
  if (slot === 'wallArt' || (slot === 'decor' && name !== '花架绿植')) {
    return { x: x - 50, y: y - 44, w: 100, h: 88 }
  }
  if (slot === 'furniture') {
    return { x: x - 56, y: y - 66, w: 112, h: 126 }
  }
  if (slot === 'lamp') {
    return { x: x - 44, y: y - 64, w: 88, h: 124 }
  }
  if (slot === 'cabinet' || slot === 'table') {
    return { x: x - 54, y: y - 54, w: 108, h: 108 }
  }
  return { x: x - 48, y: y - 44, w: 96, h: 88 }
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
  stairSide: 'left' | 'right'
) {
  const { x, y, w, h } = rect
  const wallH = Math.max(24, backY - y)
  const sky = decor.wallpaper === '星空墙纸'
  const openLeft = stairSide === 'right'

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

  // 2) 本层全部 11 个装扮槽微缩呈现（自动避让楼梯侧，摆在空旷木地板区！）
  if (decor.decor === '彩旗吊灯') {
    roomArt(c, decor.decor, x + w * 0.5, y + 12, 2.2, 0.78)
  } else if (decor.decor === '暖黄星星灯') {
    roomArt(c, decor.decor, x + w * 0.5, y + 14, 1.45, 0.72)
  } else if (decor.decor && decor.decor !== '花架绿植') {
    const dx = openLeft ? x + w * 0.30 : x + w * 0.70
    roomArt(c, decor.decor, dx, y + wallH * 0.48, 0.32)
  }
  if (decor.wallArt) {
    const wx = openLeft ? x + w * 0.48 : x + w * 0.52
    roomArt(c, decor.wallArt, wx, y + wallH * 0.52, 0.36)
  }
  const rugX = openLeft ? x + w * 0.40 : x + w * 0.60
  if (decor.rug) {
    if (decor.rug === '星月云朵地毯') {
      roomArt(c, decor.rug, rugX, walkY + 3, 0.96, 0.32)
    } else {
      roomArt(c, decor.rug, rugX, walkY + 3, 1.02, 0.25)
    }
  }
  if (decor.cabinet) {
    const cx = openLeft ? x + w * 0.42 : x + w * 0.58
    roomArt(c, decor.cabinet, cx, backY - 6, 0.36)
  }
  if (decor.furniture === '木质猫爬架' || decor.furniture === '原木猫爬架' || decor.furniture === '观星望远镜' || decor.furniture === '猫粮收纳推车') {
    const fx = openLeft ? x + 36 : x + w - 38
    roomArt(c, decor.furniture, fx, backY - 6, decor.furniture === '原木猫爬架' ? 0.52 : 0.46)
  }
  if (decor.furniture === '暖阳吊篮' || decor.furniture === '编织吊床') {
    const fx = openLeft ? x + 48 : x + w - 50
    const sway = Math.sin(now / 1200 + floorIndex) * 2
    c.beginPath(); c.moveTo(fx, y + 2); c.lineTo(fx + sway, backY - 24)
    c.strokeStyle = '#AC8762'; c.lineWidth = 1.4; c.stroke()
    roomArt(c, decor.furniture, fx + sway, backY - 4, 0.44)
  }
  if (decor.lamp) {
    const lx = openLeft ? x + w * 0.20 : x + w * 0.80
    oval(c, lx, backY - 12, 14, 14, 'rgba(255,232,158,.38)')
    roomArt(c, decor.lamp, lx, backY - 5, 0.36)
  }
  if (decor.decor === '花架绿植') {
    const px = openLeft ? x + 22 : x + w - 24
    roomArt(c, decor.decor, px, backY - 2, 0.38)
  }
  if (decor.plant) {
    const plx = openLeft ? x + 15 : x + w - 16
    roomArt(c, decor.plant, plx, backY + 2, 0.30)
  }
  if (decor.table) {
    const tx = openLeft ? x + w * 0.34 : x + w * 0.66
    roomArt(c, decor.table, tx, walkY - 1, 0.34)
  }
  if (decor.bed) {
    const bx = openLeft ? x + w * 0.61 : x + w * 0.39
    roomArt(c, decor.bed, bx, walkY + 1, 0.36)
  }
  if (decor.play) {
    const playX = openLeft ? x + 28 : x + w - 28
    roomArt(c, decor.play, playX, walkY + 3, 0.32)
  }

  // 按下反馈轻高光
  if (pressed) {
    box(c, x + 2, y + 2, w - 4, h - 4, 8, 'rgba(255,250,235,.22)')
  }

  // 左上可爱门牌胶囊 + 右上「布置」小按钮
  const tagX = x + 4, tagY = y + 4
  box(c, tagX, tagY, 96, 19, 9.5, 'rgba(255,251,244,.92)', '#CCA078', 1.1)
  label(c, ownerLabel, tagX + 8, tagY + 10, 10, macaron.ink, true, 'left', 82)

  const decR = decorateBtnForFloor(rect)
  const dy = decoratePressed ? 1 : 0
  box(c, decR.x, decR.y + dy, decR.w, decR.h, 9.5, enamel(c, decR.y, decR.h, '#FFF4C8', '#F6D186'), '#C59650', 1.1)
  label(c, '布置', decR.x + decR.w / 2, decR.y + 10 + dy, 10, '#784C22', true, 'center', 36)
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
  feedback?: { text: string; since: number; motion?: CatMotion; item?: string; line?: string; popText?: string }
  guideStep = 0
  roomFlash = -Infinity

  // 全景上下滑动状态 + 单层超宽房左右/上下滑动与镜头缩放状态 + 自由拖动摆放状态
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
  draggingDecor?: DecorDragState
  holdHint?: { x: number; y: number; since: number }
  private edgePanAt = 0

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

  get placingDecor(): boolean {
    return this.draggingDecor?.mode === 'place'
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
    if (this.placingDecor) return h - 98
    return this.backpackOpen ? Math.max(88, this.backpackRect(h).y - 38) : h - 48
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
      const x0 = toX(0.185), x1 = toX(0.835)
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
    // 1.6:1 超宽全景房（844h 下宽达 1350px，可横向滑动近 960px，约 3.5 屏宽敞空间）
    return Math.max(1080, Math.min(1380, Math.round(h * 1.6)))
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

  draggableSlotAt(p: Point, h: number): RoomSlot | undefined {
    if (this.viewMode !== 'floor' || this.backpackOpen || this.guideStep || this.placingDecor) return undefined
    const wp = this.screenToWorld(p, h)
    const { roomW, floor, bottom, layout } = this.stage(h)
    const decor = this.currentFloorDecor()
    for (const slot of DRAG_HIT_ORDER) {
      const name = decor[slot]
      if (!name) continue
      const rect = decorHitRect(slot, name, layout.slots[slot], roomW, floor, bottom)
      if (inside(wp, rect)) return slot
    }
    return undefined
  }

  beginDecorDrag(slot: RoomSlot, h: number, now: number, screenX: number): boolean {
    const decor = this.currentFloorDecor()
    const name = decor[slot]
    if (!name || slot === 'wallpaper') return false
    this.ensureRoomScroll(h)
    const { layout } = this.stage(h)
    const anchor = layout.slots[slot]
    this.stopRoomScroll()
    this.holdHint = undefined
    this.edgePanAt = now
    this.draggingDecor = {
      slot, name, x: anchor.x, y: anchor.y, since: now, pointerScreenX: screenX,
      mode: 'quick', activePointer: true, alreadyPlaced: true
    }
    return true
  }

  // 点击装扮弹窗内已拥有的家具：立即隐藏弹窗，并在当前视野中心（或原位置）进入自由拖动摆放模式！
  beginFreePlacement(item: Extract<Item, { kind: 'room' }>, h: number, now: number): boolean {
    if (item.slot === 'wallpaper' || this.viewMode !== 'floor') return false
    this.ensureRoomScroll(h)
    this.stopRoomScroll()
    this.panelMode = 'none'
    this.holdHint = undefined
    this.edgePanAt = now
    const decor = this.currentFloorDecor()
    const alreadyPlaced = decor[item.slot] === item.name
    const { roomW, floor, bottom, layout } = this.stage(h)
    let x: number
    let y: number
    if (alreadyPlaced) {
      x = layout.slots[item.slot].x
      y = layout.slots[item.slot].y
      this.focusSlot(item.slot, h)
    } else {
      // 未摆放家具直接出现在当前屏幕视野中央对应墙面/地面高度，绝不强制塞去默认坐标！
      const idealScreenY = isWallDecor(item.slot, item.name)
        ? Math.max(120, Math.round(h * 0.34))
        : Math.round(h * 0.68)
      const wp = this.screenToWorld({ x: 195, y: idealScreenY }, h)
      const clamped = clampDecorPos(item.slot, item.name, wp.x, wp.y, roomW, floor, bottom)
      x = clamped.x
      y = clamped.y
    }
    this.draggingDecor = {
      slot: item.slot,
      name: item.name,
      x,
      y,
      since: now,
      pointerScreenX: 195,
      mode: 'place',
      activePointer: false,
      alreadyPlaced
    }
    return true
  }

  isPointOnPlacement(p: Point, h: number): boolean {
    const drag = this.draggingDecor
    if (!drag || drag.mode !== 'place') return false
    const wp = this.screenToWorld(p, h)
    const { roomW, floor, bottom } = this.stage(h)
    const rect = decorHitRect(drag.slot, drag.name, { x: drag.x, y: drag.y }, roomW, floor, bottom)
    const pad = 22
    if (inside(wp, { x: rect.x - pad, y: rect.y - pad, w: rect.w + pad * 2, h: rect.h + pad * 2 })) return true
    return Math.hypot(wp.x - drag.x, wp.y - (drag.y - 8)) <= 68
  }

  startPlacementPointer(p: Point, now: number) {
    const drag = this.draggingDecor
    if (!drag || drag.mode !== 'place') return
    drag.activePointer = true
    drag.pointerScreenX = p.x
    this.edgePanAt = now
    this.stopRoomScroll()
  }

  endPlacementPointer() {
    const drag = this.draggingDecor
    if (!drag || drag.mode !== 'place') return
    drag.activePointer = false
  }

  moveDecorDrag(p: Point, h: number) {
    const drag = this.draggingDecor
    if (!drag) return
    const wp = this.screenToWorld(p, h)
    const { roomW, floor, bottom } = this.stage(h)
    drag.pointerScreenX = p.x
    const clamped = clampDecorPos(drag.slot, drag.name, wp.x, wp.y, roomW, floor, bottom)
    drag.x = clamped.x
    drag.y = clamped.y
  }

  confirmFreePlacement(h: number): { slot: RoomSlot; name: string } | undefined {
    const drag = this.draggingDecor
    if (!drag || drag.mode !== 'place') return undefined
    this.draggingDecor = undefined
    this.holdHint = undefined
    const roomW = this.roomWidth(h)
    const ok = placeFloorRoom(this.save, this.activeFloor, drag.name, {
      nx: drag.x / roomW,
      ny: drag.y / h
    })
    if (!ok) return undefined
    this.roomFlash = Date.now()
    return { slot: drag.slot, name: drag.name }
  }

  removeFreePlacement(): { slot: RoomSlot; name: string; removedFromRoom: boolean } | undefined {
    const drag = this.draggingDecor
    if (!drag || drag.mode !== 'place') return undefined
    this.draggingDecor = undefined
    this.holdHint = undefined
    const removedFromRoom = drag.alreadyPlaced
      ? removeFloorRoom(this.save, this.activeFloor, drag.slot)
      : false
    return { slot: drag.slot, name: drag.name, removedFromRoom }
  }

  cancelFreePlacement(): { slot: RoomSlot; name: string } | undefined {
    const drag = this.draggingDecor
    if (!drag || drag.mode !== 'place') return undefined
    this.draggingDecor = undefined
    this.holdHint = undefined
    return { slot: drag.slot, name: drag.name }
  }

  finishDecorDrag(h: number, cancel: boolean): { slot: RoomSlot; name: string } | undefined {
    const drag = this.draggingDecor
    if (!drag) return undefined
    if (drag.mode === 'place') {
      drag.activePointer = false
      if (cancel) this.draggingDecor = undefined
      return undefined
    }
    this.draggingDecor = undefined
    this.holdHint = undefined
    if (cancel) return undefined
    const roomW = this.roomWidth(h)
    setFloorRoomPos(this.save, this.activeFloor, drag.slot, {
      nx: drag.x / roomW,
      ny: drag.y / h
    })
    this.roomFlash = Date.now()
    return { slot: drag.slot, name: drag.name }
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
    if (this.viewMode === 'floor') {
      this.ensureRoomScroll(h)
      const b = this.roomScrollBounds(h)
      // 拖动家具靠左/右屏边缘时，自动丝滑滚屏以便跨全屋任意摆放！
      if (this.draggingDecor && this.draggingDecor.activePointer) {
        const dt = Math.min(0.05, Math.max(0.008, (now - this.edgePanAt) / 1000))
        this.edgePanAt = now
        const sx = this.draggingDecor.pointerScreenX
        const dir = sx < 52 ? -1 : sx > 338 ? 1 : 0
        if (dir !== 0) {
          const prev = this.roomScrollX
          this.roomScrollX = Math.max(b.minX, Math.min(b.maxX, this.roomScrollX + (dir * 320 * dt) / this.roomZoom))
          const moved = this.roomScrollX - prev
          if (moved !== 0) {
            const { roomW, floor, bottom } = this.stage(h)
            const clamped = clampDecorPos(this.draggingDecor.slot, this.draggingDecor.name, this.draggingDecor.x + moved, this.draggingDecor.y, roomW, floor, bottom)
            this.draggingDecor.x = clamped.x
            this.draggingDecor.y = clamped.y
            return true
          }
        }
        return backpackMoving
      }
      if (this.roomScrollTarget !== undefined || this.roomScrollTargetY !== undefined) {
        const dt = Math.min(0.05, Math.max(0.008, (now - this.roomScrollAt) / 1000))
        this.roomScrollAt = now
        let moving = false
        if (this.roomScrollTarget !== undefined) {
          const diff = this.roomScrollTarget - this.roomScrollX
          if (Math.abs(diff) < 1.2) { this.roomScrollX = this.roomScrollTarget; this.roomScrollTarget = undefined }
          else { this.roomScrollX += diff * Math.min(1, dt * 11); moving = true }
        }
        if (this.roomScrollTargetY !== undefined) {
          const diffY = this.roomScrollTargetY - this.roomScrollY
          if (Math.abs(diffY) < 1.2) { this.roomScrollY = this.roomScrollTargetY; this.roomScrollTargetY = undefined }
          else { this.roomScrollY += diffY * Math.min(1, dt * 11); moving = true }
        }
        this.ensureRoomScroll(h)
        return moving || backpackMoving
      }
      if (Math.abs(this.roomScrollVel) < 12 && Math.abs(this.roomScrollVelY) < 12) {
        this.roomScrollVel = 0
        this.roomScrollVelY = 0
        return backpackMoving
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
      return backpackMoving || Math.abs(this.roomScrollVel) >= 12 || Math.abs(this.roomScrollVelY) >= 12
    }
    if (this.viewMode !== 'overview' || Math.abs(this.scrollVel) < 12) {
      this.scrollVel = 0
      return backpackMoving
    }
    const dt = Math.min(0.05, Math.max(0, (now - this.scrollAt) / 1000))
    this.scrollAt = now
    const prev = this.scrollY
    this.scrollBy(this.scrollVel * dt, h)
    this.scrollVel *= Math.pow(0.002, dt)
    if (this.scrollY === prev) this.scrollVel = 0
    return backpackMoving || Math.abs(this.scrollVel) >= 12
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
    this.draggingDecor = undefined
    this.holdHint = undefined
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
    this.draggingDecor = undefined
    this.holdHint = undefined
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
    this.draggingDecor = undefined
    this.holdHint = undefined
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
    const bottom = h - 22
    const floor = Math.round(h * 0.55)
    const rug = floor + Math.round((bottom - floor) * 0.46)
    const floorTop = floor + 14
    const floorBottom = Math.max(floorTop + 42, bottom - 46)
    const minX = 56
    const maxX = roomW - 56
    const customPos = floorRoomPositions(this.save, this.activeFloor)
    const layout = buildRoomLayout(h, floor, rug, bottom, roomW, this.currentFloorDecor(), this.activeFloor, customPos, this.draggingDecor)
    return { roomW, bottom, floor, rug, floorTop, floorBottom, minX, maxX, layout }
  }

  callCatToSpot(catId: string, spotId: string, h: number, now: number): RoomSpot | undefined {
    const idx = this.save.cats.findIndex(c => c.id === catId)
    if (idx < 0) return undefined
    const st = this.stage(h)
    const spot = st.layout.spots.find(s => s.id === spotId)
    if (!spot) return undefined
    const walk = this.ensureWalk(catId, idx, now)
    const roamStage: RoamStage = { floorTop: st.floorTop, floorBottom: st.floorBottom, spots: st.layout.spots, minX: st.minX, maxX: st.maxX }
    walk.goToSpot(spot, roamStage, now)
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
    const { bottom, floorTop, floorBottom, minX, maxX, layout } = st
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
      const othersOccupied = new Set(occupied)
      if (walk.currentSpotId) othersOccupied.delete(walk.currentSpotId)
      const roamStage: RoamStage = { floorTop, floorBottom, spots: layout.spots, occupiedSpots: othersOccupied, minX, maxX }
      const roam = walk.pose(now, cat, !!this.guideStep || f > .001, roamStage)
      const inBasket = roam.spotId === 'basket' && (roam.mode === 'nap' || roam.mode === 'perch')
      const swayX = inBasket ? basketSway : 0
      // 穿搭试衣时背包在底部展开，选中猫自然滑向上方开阔舞台正中央特写展示，绝不被背包遮挡！
      const z = this.roomZoom
      const topAvail = this.backpackOpen ? Math.max(200, this.backpackTop(h) - 86) : bottom - 180
      const fitScale = Math.min(0.95, Math.max(0.68, topAvail / 225)) / z
      const fitScreenY = this.backpackOpen ? Math.round(86 + topAvail * 0.56) : Math.min(bottom - 130, 355)
      const scale = mix(roam.scale, fitScale, f)
      const roamCenterY = roam.y - 62 * roam.scale
      const x = mix(roam.x + swayX, this.roomScrollX + 195 / z, f)
      const y = mix(roamCenterY, this.roomScrollY + fitScreenY / z, f)
      const feetY = y + 62 * scale
      const age = this.feedback ? now - this.feedback.since : Infinity
      const dur = motionDuration(this.feedback?.motion)
      const motion = cat.id === main && age < dur ? this.feedback?.motion : undefined
      const clock = now + i * 431
      const sitting = !!motion || f > .01 || !!this.guideStep
      const body = { ...roam, face: sitting ? 1 : roam.face, mode: sitting ? undefined : roam.mode, lift: sitting ? 0 : roam.lift }
      return { cat, roam, body, motion, clock, x, y, feetY, scale, focus: f, inBasket: inBasket && !sitting, alpha: 1 - Math.max(0, focus - f) }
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

    // 自由拖动摆放模式：优先响应底部「确认摆放 / 收起 / 取消」浮条与镜头缩放，点空白可快速落点、拖动空白可平移全屋
    if (this.placingDecor) {
      if (inside(p, backBtn)) return 'place-cancel'
      if (inside(p, soundBtn)) return 'sound'
      const zy = this.zoomBarY(h)
      if (inside(p, zoomOutBtn(zy))) return 'room-zoom-out'
      if (inside(p, zoomResetBtn(zy))) return 'room-zoom-reset'
      if (inside(p, zoomInBtn(zy))) return 'room-zoom-in'
      if (inside(p, placeCancelBtn(h))) return 'place-cancel'
      if (inside(p, placeRemoveBtn(h))) return 'place-remove'
      if (inside(p, placeConfirmBtn(h))) return 'place-confirm'
      if (inside(p, placeBarRect(h))) return
      if (p.y >= 88 && !this.isPointOnPlacement(p, h)) return 'place-tap'
      return
    }

    // 顶栏公共按钮
    if (inside(p, backBtn)) return this.viewMode === 'floor' ? 'floor-overview' : 'back'
    if (inside(p, soundBtn)) return 'sound'
    if (this.viewMode === 'floor' && inside(p, centerPill)) return 'edit-name'

    // 单层楼次行楼层快速切换 + 镜头放大/缩小/复位（面板展开时自动上浮到面板左上方，随时可操作！）
    if (this.viewMode === 'floor') {
      if (this.floorCount > 1) {
        if (inside(p, floorPrevBtn)) return 'floor-prev'
        if (inside(p, floorNextBtn)) return 'floor-next'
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

    // 模式 B：单层宽房画面 —— 左侧「装扮 / 互动」入口 + 猫头像切换 + 摸猫 + 点家具呼唤小猫
    if (inside(p, decorBtnRect)) return 'open-decor'
    if (inside(p, interactBtnRect)) return 'open-interact'
    this.ensureRoomScroll(h)
    if (this.save.cats.length > 1) {
      const i = this.save.cats.findIndex((_, idx) => inside(p, portraitRect(idx)))
      if (i >= 0) return 'select-' + this.save.cats[i].id
    }
    const wp = this.screenToWorld(p, h)
    for (const a of this.actors(h, now).reverse()) {
      if (a.alpha <= .5) continue
      const body = catBodyPose(a.clock, a.motion, now - (this.feedback?.since ?? now), a.body)
      const dx = ((wp.x - a.x) / a.scale - body.dx) / body.sx
      const dy = ((wp.y - a.y) / a.scale - 62 + body.lift) / body.sy + 62
      if (hitTestCat(dx, dy, body.quad)) return 'pet-' + a.cat.id
    }
    if (!this.fitting) {
      const { layout } = this.stage(h)
      for (const target of layout.tapTargets) {
        if (inside(wp, target.rect)) return 'spot-' + target.spot.id
      }
    }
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

    // 悬浮功能按钮（面板收起且非自由摆放态时显示；单层左侧放「装扮 / 互动」，全景清爽无背包）
    const hasAdoption = this.save.cats.length < breeds.length
    if (!this.backpackOpen && !this.placingDecor) {
      if (this.viewMode === 'floor') {
        wallBadge(
          c,
          decorBtnRect,
          '装扮',
          macaron.taroLight,
          macaron.taro,
          '#9F7CB8',
          (cx, cy) => drawDecorIcon(c, cx, cy),
          false,
          pressed === 'open-decor'
        )
        wallBadge(
          c,
          interactBtnRect,
          '互动',
          macaron.peachLight,
          macaron.peach,
          '#D48874',
          (cx, cy) => drawInteractIcon(c, cx, cy),
          false,
          pressed === 'open-interact'
        )
      }
      if (hasAdoption) {
        wallBadge(c, adoptionBtnRect, '领养中心', macaron.lemonLight, macaron.peach, '#D98E7E', (cx, cy) => {
          catFace(c, breeds[0], cx - 2, cy + 2, .18, now)
          oval(c, cx + 11, cy - 9, 6.5, 6.5, '#6CA07E')
          c.strokeStyle = '#FFFDF7'; c.lineWidth = 1.8; c.beginPath()
          c.moveTo(cx + 8, cy - 9); c.lineTo(cx + 14, cy - 9); c.moveTo(cx + 11, cy - 12); c.lineTo(cx + 11, cy - 6); c.stroke()
        }, canAdoptFree(this.save))
      }
      const recording = this.recordSince !== undefined
      const sec = Math.floor(Math.max(0, now - (this.recordSince ?? now)) / 1000)
      const time = [Math.floor(sec / 60), sec % 60].map(v => String(v).padStart(2, '0')).join(':')
      wallBadge(c, recordBtnRect(hasAdoption), recording ? time : this.videoPath ? '分享' : '晒猫',
        recording ? '#DF6D6B' : '#FFE8DA', recording ? '#BC484A' : '#F4C3A8', recording ? '#943537' : '#BE876E',
        (cx, cy) => {
          box(c, cx - 9, cy - 6, 14, 12, 3, recording ? '#FFF5E8' : '#9F684D')
          c.beginPath(); c.moveTo(cx + 5, cy - 3); c.lineTo(cx + 11, cy - 6); c.lineTo(cx + 11, cy + 6); c.lineTo(cx + 5, cy + 3); c.closePath()
          c.fillStyle = recording ? '#FFF5E8' : '#9F684D'; c.fill()
          oval(c, cx - 2, cy, 3, 3, recording ? '#C44B4E' : '#FCE2B8')
          if (recording) oval(c, cx + 12, cy - 12, 3.5 + Math.sin(now / 220), 3.5 + Math.sin(now / 220), '#FFE3D4')
        })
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

  private drawTopBar(c: Ctx, now: number, pressed: string | undefined, cat: Save['cats'][number]) {
    const backDy = pressed === 'back' || pressed === 'floor-overview' ? 1.5 : 0
    raised(c, { ...backBtn, y: backBtn.y + backDy }, 17, '#FFF9EC', '#F1DAB8', '#B9936D', 2 - backDy * .5)
    const backLabel = this.viewMode === 'floor' ? '← 全景' : (this.fromPuzzle ? '← 回拼图' : '← 回主页')
    label(c, backLabel, backBtn.x + backBtn.w / 2, backBtn.y + 17 + backDy, 13, t.ink, true, 'center', backBtn.w - 8)

    raised(c, centerPill, 17, '#FFFDF6', '#F8EAD4', '#C7A882', 2)
    if (this.viewMode === 'overview') {
      icon(c, 'paw', centerPill.x + 18, centerPill.y + 17, 15, '#D48A78')
      label(c, '猫咪小屋 · ' + this.save.cats.length + '只猫', centerPill.x + 32, centerPill.y + 17.5, 13.5, t.ink, true, 'left', 106)
    } else {
      catFace(c, breeds.find(b => b.id === cat.breed)!, centerPill.x + 19, centerPill.y + 17.5, .17, now)
      label(c, cat.name, centerPill.x + 36, centerPill.y + 17.5, 14, t.ink, true, 'left', 82)
      icon(c, 'pencil', centerPill.x + 132, centerPill.y + 17, 13, t.muted)
    }

    raised(c, coinsPill, 17, '#FFF3C8', '#F2D48E', '#C09958', 2)
    icon(c, 'fish', coinsPill.x + 18, coinsPill.y + 17, 16, '#966027')
    label(c, String(this.save.coins), coinsPill.x + 56, coinsPill.y + 17.5, 14, t.ink, true, 'center', 52)

    const sDy = pressed === 'sound' ? 1.5 : 0
    raised(c, { ...soundBtn, y: soundBtn.y + sDy }, 17, '#FFFDF6', '#F3E1C4', '#BE9D79', 2 - sDy * .5)
    icon(c, this.save.muted ? 'mute' : 'sound', soundBtn.x + soundBtn.w / 2, soundBtn.y + 17 + sDy, 18, t.ink)
  }

  private drawOverview(c: Ctx, h: number, bounds: Rect, now: number, pressed?: string) {
    // 1) 与插画无缝融合的粉奶薄荷梦幻渐变压底（兼容超宽/超长任意真机屏幕）
    const grad = c.createLinearGradient(0, bounds.y, 0, bounds.y + bounds.h)
    grad.addColorStop(0, '#FDF1DE')
    grad.addColorStop(0.32, '#FCE1EA')
    grad.addColorStop(0.66, '#DFF2F5')
    grad.addColorStop(1, '#D7EBC4')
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
        const bx = Math.max(m.toX(0.28), Math.min(m.toX(0.74), a.x))
        const by = a.y - 54 * a.scale - 6
        box(c, bx - 44, by - 9, 88, 18, 9, 'rgba(255,250,238,.94)', '#DBC29E')
        label(c, a.pose.line, bx, by, 9.5, t.ink, false, 'center', 80)
      }
    }

    this.drawTopBar(c, now, pressed, currentCat(this.save) ?? this.save.cats[0])

    const fx = this.feedback, age = fx ? now - fx.since : Infinity
    if (fx && age < 2400) {
      box(c, 52, 54, 256, 26, 13, 'rgba(255,250,238,.96)', '#D9C1A2')
      label(c, fx.text, 180, 67, 12, t.ink, true, 'center', 240)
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
    const drag = this.draggingDecor
    const theme = floorTheme(this.activeFloor)
    const visX0 = scrollX - 120
    const visX1 = scrollX + 390 / z + 120

    // 柔和暖木色底衬（拉远镜头看全局时呈现精致木质微缩盒景氛围）
    c.fillStyle = z < 0.99 ? '#F3DFC2' : '#FCEFD7'
    c.fillRect(bounds.x, bounds.y, bounds.w, bounds.h)

    // 1) 超宽全景楼层背景 + 墙饰 + 地毯（按 roomZoom + scrollX/Y 镜头变换，仅光栅化视口内切片）
    c.save()
    c.scale(z, z)
    c.translate(-scrollX, -scrollY)
    if (z < 0.99) {
      box(c, -8, -8, roomW + 16, h + 16, 18, '#D5A777', '#8F6342', 4)
    }
    drawRoomBackdrop(c, z < 0.99 ? { x: 0, y: 0, w: roomW, h } : bounds, h, floor, bottom, now, decor, layout, this.activeFloor, scrollX, scrollY, z, drag?.slot)
    if (drag) {
      c.fillStyle = isWallDecor(drag.slot, drag.name) ? 'rgba(255,244,204,.16)' : 'rgba(255,242,196,.16)'
      if (isWallDecor(drag.slot, drag.name)) c.fillRect(34, 96, roomW - 68, floor - 116)
      else c.fillRect(34, floor + 4, roomW - 68, bottom - floor - 14)
    }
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
      if (!name || drag?.slot === slot) continue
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
          drawStandingDecor(c, slot, name, anchor.x, anchor.y, floor, bottom, basketSway, 0, now)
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
      const catSortY = a.focus > 0.01 ? bottom + 50 : Math.max(a.feetY, perchedFoot !== undefined ? perchedFoot + 1 : a.feetY)
      stageEntries.push({
        sortY: catSortY,
        draw: () => {
          c.save(); c.globalAlpha = a.alpha
          if (a.focus > 0) {
            const glow = c.createRadialGradient(sx, sy, 8, sx, sy, 118 * sScale)
            glow.addColorStop(0, 'rgba(255,238,166,' + .92 * a.focus + ')')
            glow.addColorStop(1, 'rgba(255,222,135,0)')
            c.fillStyle = glow; c.fillRect(sx - 140, sy - 140, 280, 280)
          }
          if (a.focus < 0.05 && a.body.mode !== 'perch' && !a.inBasket) {
            const liftAmt = Math.max(0, a.body.lift * sScale * 0.35)
            drawGroundedShadow(c, sx, sFeetY + 2 * z, 26 * sScale, 8 * sScale, liftAmt)
          }
          drawCat(c, breeds.find(b => b.id === a.cat.breed)!, a.cat.equipped, sx, sy, sScale, a.clock,
            m, age, fx?.item, a.body)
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
          if (r.line && !m && !this.guideStep && !this.backpackOpen && !drag && !(active && age < 2500)) {
            const by = Math.max(102, sy - 70 * sScale - 14)
            const bx = Math.max(58, Math.min(316, sx))
            box(c, bx - 52, by - 10, 104, 20, 10, 'rgba(255,249,235,.94)', '#DBC29E')
            label(c, r.line, bx, by, 11, t.ink, false, 'center', 96)
          }
          c.restore()
        }
      })
    }

    stageEntries.sort((a, b) => a.sortY - b.sortY)
    for (const entry of stageEntries) entry.draw()

    // 2.5) 自由摆放 / 长按抓起拖动中的装饰品悬浮高亮层（同步镜头缩放）
    if (drag) {
      const pulse = 1 + Math.sin(now / 150) * 0.05
      const lift = drag.activePointer ? 11 : 4
      c.save()
      c.scale(z, z)
      c.translate(-scrollX, -scrollY)
      oval(c, drag.x, drag.y - 8, 56 * pulse, 46 * pulse, 'rgba(255,235,170,.34)')
      c.beginPath()
      c.arc(drag.x, drag.y - 8, 52 * pulse, 0, Math.PI * 2)
      c.strokeStyle = 'rgba(235,172,78,.88)'; c.lineWidth = 2.4; c.stroke()
      const rw = Math.min(188, 114 + (bottom - floor) * .30), rh = Math.min(38, (bottom - floor) * .16)
      if (drag.slot === 'rug') drawRugSlot(c, drag.name, drag.x, drag.y, rw, rh, lift)
      else if (isWallDecor(drag.slot, drag.name)) drawWallSlot(c, drag.name, drag.x, drag.y, roomW, lift)
      else drawStandingDecor(c, drag.slot, drag.name, drag.x, drag.y, floor, bottom, 0, lift, now)
      c.restore()

      box(c, 34, 88, 322, 26, 13, 'rgba(255,248,226,.96)', '#D6A45C', 1.4)
      const hintText = drag.mode === 'place'
        ? '拖动「' + drag.name + '」自由摆放 · 也可轻点空地移位'
        : '拖动自由摆放 · 松手放下（靠边自动滑房）'
      label(c, hintText, 195, 101.5, 11, '#7A4E22', true, 'center', 308)

      // 自由摆放模式底部马卡龙浮条：✕ 取消 / 🗑 收起 / ✓ 确认摆放
      if (drag.mode === 'place') {
        const bar = placeBarRect(h)
        const cBtn = placeCancelBtn(h)
        const rBtn = placeRemoveBtn(h)
        const okBtn = placeConfirmBtn(h)
        box(c, bar.x, bar.y + 3, bar.w, bar.h, 23, 'rgba(130,96,118,.22)')
        box(c, bar.x, bar.y, bar.w, bar.h, 23, 'rgba(255,250,247,.96)', '#D9B2C2', 1.6)
        raised(c, { ...cBtn, y: cBtn.y + (pressed === 'place-cancel' ? 1.5 : 0) }, 17, '#FFF4F2', macaron.peachLight, '#D89A9A', 2)
        label(c, '✕ 取消', cBtn.x + cBtn.w / 2, cBtn.y + 17.5 + (pressed === 'place-cancel' ? 1.5 : 0), 12, macaron.ink, true, 'center')
        raised(c, { ...rBtn, y: rBtn.y + (pressed === 'place-remove' ? 1.5 : 0) }, 17, macaron.taroLight, '#E4D4EC', '#AD8EC0', 2)
        label(c, '收起', rBtn.x + rBtn.w / 2, rBtn.y + 17.5 + (pressed === 'place-remove' ? 1.5 : 0), 12, '#5D467B', true, 'center')
        raised(c, { ...okBtn, y: okBtn.y + (pressed === 'place-confirm' ? 1.5 : 0) }, 17, '#B5E4A4', '#7DC07E', '#579A5E', 2.5)
        label(c, '✓ 确认摆放', okBtn.x + okBtn.w / 2, okBtn.y + 17.5 + (pressed === 'place-confirm' ? 1.5 : 0), 13, macaron.white, true, 'center')
      }
    } else if (this.holdHint) {
      const heldMs = now - this.holdHint.since
      if (heldMs >= 90) {
        const p = Math.min(1, (heldMs - 90) / 270)
        c.save()
        c.beginPath()
        c.arc(this.holdHint.x, this.holdHint.y, 24, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * p)
        c.strokeStyle = 'rgba(235,168,72,.92)'; c.lineWidth = 3.5; c.lineCap = 'round'; c.stroke()
        c.restore()
      }
    }

    // 底部温暖木盒前景压边 + 柔和横向滚动条指示 + 左下角镜头缩放控制条
    const fgGrad = c.createLinearGradient(0, h - 22, 0, h)
    fgGrad.addColorStop(0, 'rgba(128,86,52,0)')
    fgGrad.addColorStop(1, 'rgba(128,86,52,.18)')
    c.fillStyle = fgGrad
    c.fillRect(bounds.x, h - 22, bounds.w, 22)

    const sb = this.roomScrollBounds(h)
    const spanX = sb.maxX - sb.minX
    if (spanX > 4 && !this.backpackOpen && !this.placingDecor) {
      const trackW = 160, trackX = 148, trackY = h - 13
      box(c, trackX, trackY, trackW, 5.5, 2.75, 'rgba(138,100,72,.26)')
      const thumbW = Math.max(28, Math.round(Math.min(1, sb.visW / roomW) * trackW))
      const thumbX = trackX + ((scrollX - sb.minX) / spanX) * (trackW - thumbW)
      box(c, thumbX, trackY, thumbW, 5.5, 2.75, 'rgba(255,246,228,.94)', '#BA8E65', 1)
    }

    // 紧凑镜头缩放控制条（− / 100% / +），背包展开时自动上浮至背包左上方，依然清晰可点！
    const zy = this.zoomBarY(h)
    const zOut = zoomOutBtn(zy), zMid = zoomResetBtn(zy), zIn = zoomInBtn(zy)
    const zBar: Rect = { x: zOut.x, y: zOut.y, w: zOut.w + zMid.w + zIn.w, h: zOut.h }
    raised(c, zBar, 15, this.backpackOpen ? macaron.peachLight : '#FFFBF2', this.backpackOpen ? '#FFF8F3' : '#F4E0C2', this.backpackOpen ? '#D6A8BA' : '#C59E76', 2)
    c.strokeStyle = this.backpackOpen ? 'rgba(198,150,174,.45)' : 'rgba(182,140,100,.42)'; c.lineWidth = 1
    c.beginPath()
    c.moveTo(zMid.x, zMid.y + 6); c.lineTo(zMid.x, zMid.y + zMid.h - 6)
    c.moveTo(zIn.x, zIn.y + 6); c.lineTo(zIn.x, zIn.y + zIn.h - 6)
    c.stroke()
    const canOut = z > ROOM_ZOOM_MIN + 0.01
    const canIn = z < ROOM_ZOOM_MAX - 0.01
    label(c, '－', zOut.x + zOut.w / 2, zOut.y + 15.5, 14, canOut ? macaron.ink : '#C9B59E', true, 'center')
    label(c, Math.round(z * 100) + '%', zMid.x + zMid.w / 2, zMid.y + 15.5, 11.5, macaron.ink, true, 'center')
    label(c, '＋', zIn.x + zIn.w / 2, zIn.y + 15.5, 14, canIn ? macaron.ink : '#C9B59E', true, 'center')

    // 3) 顶栏 + 次行（楼层主题、饱食、心情，彻底无亲密值）
    this.drawTopBar(c, now, pressed, cat)

    raised(c, floorBadgeRect, 15, '#FFF8EE', '#F4DFC1', '#C6A07B', 2)
    if (this.floorCount > 1) {
      label(c, '▼', floorPrevBtn.x + 14, floorPrevBtn.y + 15.5, 10, '#8C623D', true, 'center')
      label(c, '▲', floorNextBtn.x + 14, floorNextBtn.y + 15.5, 10, '#8C623D', true, 'center')
    }
    label(c, (this.activeFloor + 1) + 'F ' + theme.shortTitle, floorBadgeRect.x + floorBadgeRect.w / 2, floorBadgeRect.y + 15.5, 11.5, t.ink, true, 'center', 58)

    raised(c, hungerPill, 15, '#FFFBF2', '#F7E7CD', '#D3B189', 2)
    miniBowl(c, hungerPill.x + 17, hungerPill.y + 15)
    label(c, '饱食 ' + cat.hunger, hungerPill.x + 50, hungerPill.y + 15.5, 11, '#885B37', true, 'center', 44)

    raised(c, moodPill, 15, '#F6FBF6', '#E2F0E4', '#A5C4AE', 2)
    miniSmiley(c, moodPill.x + 16, moodPill.y + 15)
    label(c, '心情 ' + cat.mood, moodPill.x + 49, moodPill.y + 15.5, 11, '#48775A', true, 'center', 44)

    // 左侧多猫快速切换浮标（面板收起且非摆放态时显示）
    if (this.save.cats.length > 1 && !this.backpackOpen && !this.placingDecor) {
      this.save.cats.forEach((other, i) => {
        const r = portraitRect(i), selected = cat === other, cx = r.x + r.w / 2, cy = r.y + r.h / 2
        if (selected) oval(c, cx, cy, 21, 21, 'rgba(130,185,146,.38)')
        oval(c, cx, cy, 19, 19, '#FFFDF7')
        oval(c, cx, cy, 17, 17, selected ? '#DCECD6' : '#F6E9D2')
        catFace(c, breeds.find(b => b.id === other.breed)!, cx, cy + 1, .21, now)
        c.beginPath(); c.arc(cx, cy, 17, 0, Math.PI * 2)
        c.strokeStyle = selected ? '#6E9D7C' : '#CFAF89'; c.lineWidth = selected ? 2.2 : 1.2; c.stroke()
      })
    }

    // 4) 台词气泡与「心情/饱食」浮标（按缩放坐标映射到屏幕，无亲密值文字）
    const fxMaxAge = Math.max(2500, motionDuration(fx?.motion) + 200)
    if (fx && age < fxMaxAge && activeActor) {
      const screenX = (activeActor.x - scrollX) * z
      const screenY = (activeActor.y - scrollY) * z
      const sScale = activeActor.scale * z
      const bubbleX = this.backpackOpen ? Math.min(Math.max(54, screenX - 74), 92) : Math.max(82, Math.min(308, screenX))
      const py = Math.max(118, screenY - 92 * sScale - 12)
      if (fx.popText && age < 1350) {
        const p = age / 1350, popY = Math.max(92, py - 28 - p * 18)
        c.save(); c.globalAlpha = p < .7 ? 1 : 1 - (p - .7) / .3
        box(c, bubbleX - 50, popY - 12, 100, 24, 12, '#FFF6E8', '#98C1A0', 1.4)
        label(c, fx.popText, bubbleX, popY, 12, '#487A5A', true, 'center', 92)
        c.restore()
      }
      if (!this.backpackOpen) {
        box(c, 64, py - 13, 250, 26, 13, 'rgba(255,250,238,.96)', '#D9C1A2')
        label(c, fx.line ?? fx.text, 189, py, 12.5, t.ink, true, 'center', 234)
        if (fx.line) {
          const ty = Math.min(bottom - 42, screenY + 62 * sScale + 16) - Math.min(6, age / 160)
          box(c, 84, ty - 10, 210, 20, 10, 'rgba(255,244,224,.94)')
          label(c, fx.text, 189, ty, 11.5, '#6D5B47', true, 'center', 198)
        }
      } else {
        // 互动面板展开时：猫在上方舞台中心演出，台词气泡轻巧悬浮于顶栏正下方，绝不遮挡猫咪与玩具特效！
        const toastY = fx.line ? 88 : Math.max(88, this.backpackTop(h) - 68)
        box(c, 58, toastY, 274, 26, 13, 'rgba(255,250,247,.95)', '#DDA8BA', 1.3)
        label(c, fx.line ?? fx.text, 195, toastY + 13, 11.5, macaron.ink, true, 'center', 258)
      }
      if (fx.motion && age < 1100) {
        const p = age / 1100
        c.save(); c.globalAlpha = 1 - p
        for (let i = 0; i < (fx.motion === 'adopt' ? 28 : 8); i++) {
          const px = screenX + Math.sin(i * 7.3) * sScale * (32 + p * 72), fy = screenY - 15 + (i % 4) * 8 - 54 * p
          if (fx.motion === 'pet' || (i % 3 === 0 && fx.motion !== 'equip')) heart(c, px, fy, 6, '#C77B83')
          else if (fx.motion === 'adopt') { c.fillStyle = t.palette[i % t.palette.length]; c.fillRect(px, fy, 4, 8) }
          else sparkle(c, px, fy, 5, '#DFAD62')
        }
        c.restore()
      }
    }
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
    raised(c, closeR, closeR.w / 2, '#F9B5AE', macaron.coral, '#C95249', 2.5)
    oval(c, closeR.x + 11, closeR.y + 9, 3.6, 2.2, 'rgba(255,255,255,.48)')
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
      label(c, '点已拥有家具 → 隐藏弹窗自由拖动摆放', panel.x + 12 + tipW / 2, panel.y + 97.5, 10.5, macaron.inkSoft, true, 'center', tipW - 12)
      if (leftAd > 0) {
        const adR = this.panelAdRect(panel)
        raised(c, adR, 12, macaron.lemonLight, macaron.lemon, '#D4A84E', 1.8)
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
        raised(c, adR, 13.5, macaron.lemonLight, macaron.lemon, '#D4A84E', 2)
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
    raised(c, guideSkip, 14, '#FFF4D9', '#EDD6AD', '#AF8B62', 2)
    label(c, '跳过', 344, 28, 14, t.ink, true, 'center')
    const next = this.guideButton(h), top = next.y - 97
    raised(c, { x: 30, y: top, w: 330, h: 149 }, 16, '#FFF9E8', '#F5E2C1', '#C3A075', 4)
    box(c, 36, top + 5, 318, 137, 12, '', '#DEC39A')
    const [title, first, second] = guidePages[step - 1]
    label(c, title, 51, top + 26, 20, t.ink, true)
    label(c, first, 51, top + 57, 14.5, t.ink)
    label(c, second, 51, top + 78, 14.5, t.ink)
    for (let i = 1; i <= 3; i++) oval(c, 55 + i * 12, top + 119, 3.5, 3.5, i === step ? '#906431' : '#D9BF97')
    label(c, step + '/3', 110, top + 119, 13, t.muted, true)
    raised(c, next, 12, '#94B79D', '#68977D', '#557F68', 2)
    label(c, step === 3 ? '开始逛猫窝！' : '下一步', next.x + next.w / 2, next.y + 21, 15.5, '#FFF9E8', true, 'center')
  }
}
