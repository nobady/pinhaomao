import { canAdoptFree, currentCat, DOLLHOUSE_FLOORS, floorRoom } from '../core/catCare'
import type { PlatformAdapter } from '../platform/adapter'
import type { Cat, Point, RoomSlot, Save } from '../core/types'
import { breeds, floorTheme, getFurnitureInteraction, items, type Item } from '../data/cats'
import { catBodyPose, catFace, drawCat, hitTestCat, isQuadrupedPose, itemArt, motionDuration, STATUS_MOTION_MS, type CatMotion } from './catArt'
import { drawMiniCatEars, drawQuickActionBtn, drawRibbonToast, drawSpeechBubble, drawStatPopBubble, type BubbleMood } from './catBubbles'
import { drawFurnitureInteractionFx } from './catFurnitureFx'
import { box, guideHand, heart, icon, inside, label, oval, roundedPath, sparkle, spotlight, type Ctx, type Rect } from './drawUtils'
import { enamel, raised } from './storybook'
import { cocoa, currencyPill, popupText } from './popupStyle'
import { CatRoam, depthScale, ease, mix, type RoamStage, type RoomSpot } from './catRoam'
import { CatTowerRoam, ELEVATOR_NX, FLOOR_WALK_NY, PULLEY_CENTER, TowerElevator, type TowerFurnitureSpot } from './catTowerRoam'
import { dioramaRect, ISO_FLOOR_SPECS, isoBoundsAtDepth, isoToWorld, roomStageWidth, wideRoomRect, type IsoDiamond } from './isoDiorama'
import { hitIsoFurnitureMask } from './isoFurnitureData'
import { drawIsoFurniture, hasFurnitureAtlas, roomArt, roomArtSize } from './roomArt'
import { placeFurniture, type PlacedFurniture } from './roomLayout'
import { macaron, theme as t } from './theme'

export type HomeViewMode = 'overview' | 'floor'
export type PanelMode = 'none' | 'decor' | 'interact'
export type InteractTab = 'snack' | 'toy' | 'wearable'
export type DecorFilter = 'all' | 'owned' | 'unowned'
export type QuickTrayMode = 'none' | 'feed' | 'play'
export type TreehouseAsset = 'house-bg' | 'room-1f' | 'room-2f' | 'room-3f' | 'room-4f' | 'basket-back' | 'basket-front'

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
  // 满屏实景 45° 固定视角宽幅室内空房原画（960×1280 3:4 宽幅，支持左右刚性微环顾平移，全部 28 件家具走同光源独立静态分层贴图）。
  { id: 'room-1f', path: 'cats/sub/room-1f.jpg' },
  { id: 'room-2f', path: 'cats/sub/room-2f.jpg' },
  { id: 'room-3f', path: 'cats/sub/room-3f.jpg' },
  { id: 'room-4f', path: 'cats/sub/room-4f.jpg' },
  { id: 'basket-back', path: 'cats/cat-basket.png' },
  { id: 'basket-front', path: 'cats/cat-basket-front.png' }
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
  if (id === 'basket-back' || id === 'basket-front') {
    return w >= 80 && h >= 80 ? img : undefined
  }
  // 真实竖版四层猫屋 / 45° 宽幅实景空房原画（960×1280，同时兼容单测 720×1280）；排除单测 540×960 占位假图。
  return w >= 600 && h >= 1000 ? img : undefined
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

// 单层房间严格固定 45° 宽幅满屏实景室内展示（零旋转、零俯仰、零缩放，仅支持纯水平刚性微环顾平移）
export const ROOM_DEFAULT_ZOOM = 1
export const ROOM_ZOOM_MIN = 1
export const ROOM_ZOOM_MAX = 1
export const ROOM_ZOOM_STEP = 0.20

// 全景四层梦幻猫耳树屋（cat-house-4f-bg.jpg）精确楼层区段（归一化 0..1 坐标）
export const OVERVIEW_TOP = 50
const BACKPACK_COLS = 3
const BACKPACK_CARD_H = 92
const BACKPACK_CARD_GAP = 8
const FLOOR_ZONES = [
  // 1F（底楼生活层，2.5D 加高猫屋：左外梯 + 右吊篮，室内全宽通透）
  { ceilNy: 0.720, backNy: 0.814, walkNy: FLOOR_WALK_NY[0], bottomNy: 0.856, stairSide: 'left' as const },
  // 2F（二楼玩耍层，左外梯 + 右阳台吊篮）
  { ceilNy: 0.566, backNy: 0.671, walkNy: FLOOR_WALK_NY[1], bottomNy: 0.708, stairSide: 'left' as const },
  // 3F（三楼休息层，左外梯直通 4F + 右阳台吊篮）
  { ceilNy: 0.412, backNy: 0.520, walkNy: FLOOR_WALK_NY[2], bottomNy: 0.556, stairSide: 'left' as const },
  // 4F（顶楼阁楼观景层，左外梯直达 + 右阳台吊篮）
  { ceilNy: 0.258, backNy: 0.374, walkNy: FLOOR_WALK_NY[3], bottomNy: 0.402, stairSide: 'left' as const }
] as const

const guidePages = [
  ['四层主题猫屋', '1F生活、2F玩耍、3F休息、4F观景，', '猫咪会爬左外梯、坐右吊篮上下串门，点任意楼层即可进房！'],
  ['左侧装扮与互动', '进房后点左侧「装扮」一键布置本层精美家具，', '点「互动」随时喂零食、逗猫、换可爱穿搭！'],
  ['固定 45° 实景猫屋', '每层都是满屏温馨的 45° 固定视角室内房间，', '家具贴墙贴地稳稳摆放，点小猫或家具即可亲密互动！']
]

function floorDepthRatio(y: number, floor: number, bottom: number): number {
  const span = Math.max(80, bottom - floor)
  return Math.max(0, Math.min(1, (y - floor) / span))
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

function furnitureSpot(
  f: PlacedFurniture,
  floor: number,
  bottom: number,
  diorama?: { x: number; y: number; w: number; h: number },
  diamond?: IsoDiamond
): RoomSpot {
  const { item, x, y, w, h } = f
  const tree = item.name === '多层实木猫爬架'
  const basket = item.name === '编织猫吊床'
  const wallShelves = item.name === '壁挂猫跳台'
  const daybed = item.name === '观景软榻卧椅'

  // 固定 45° 等距立体微缩盒景：使用经 28 件全审定零重叠校验的专属 (spotU, spotV, spotLift, spotFace) 落位。
  if (f.iso && diorama && diamond) {
    const pt = isoToWorld(diamond, f.iso.spotU, f.iso.spotV, diorama.w, diorama.h)
    const liftPx = f.iso.spotLift * diorama.h
    const jump = f.iso.spotLift > 0.02 || basket || item.pose === 'perch'
    const spotX = diorama.x + pt.x
    const spotY = diorama.y + pt.y - liftPx
    const launchU = Math.max(0.14, Math.min(0.86, f.iso.spotU + 0.08))
    const launchV = Math.max(0.14, Math.min(0.86, f.iso.spotV + 0.08))
    const launchPt = isoToWorld(diamond, launchU, launchV, diorama.w, diorama.h)
    const launchDepth = Math.max(0.08, Math.min(0.92, (launchU + launchV) * 0.5))
    const finalDepth = Math.max(0, Math.min(1, (f.iso.spotU + f.iso.spotV) * 0.5))
    const finalScale = jump
      ? 0.42
      : (item.name === '猫耳造型猫砂盆' || item.name === '猫头保暖睡窝')
        ? 0.36
        : (item.pose === 'nap' || (item.pose === 'peek' && item.name !== '储物木箱' && item.name !== '趣味穿行猫隧道'))
          ? Math.min(depthScale(finalDepth) * 0.86, Math.max(0.36, w / 155))
          : depthScale(finalDepth) * 0.86
    const spot: RoomSpot = {
      id: item.name,
      line: item.line,
      kind: tree ? 'tree' : basket ? 'basket' : item.pose === 'nap' ? 'bed' : item.slot === 'rug' ? 'rug' : 'play',
      preferPose: item.pose,
      approach: jump ? 'jump' : 'walk',
      faceDir: f.iso.spotFace,
      x: spotX,
      y: spotY,
      scale: finalScale,
      launchX: diorama.x + launchPt.x,
      launchDepth
    }
    if (tree) {
      spot.midX = x + w * 0.14
      spot.midY = y + h * 0.04
    } else if (wallShelves) {
      spot.midX = x - w * 0.18
      spot.midY = y + h * 0.24
    }
    return spot
  }

  const depth = floorDepthRatio(f.groundY, floor, bottom)
  const jump = basket || item.pose === 'perch'
  const scale = depthScale(depth)
  const catReach = 46 * scale
  let spotX = x
  let spotY = f.groundY
  let faceDir: 1 | -1 = 1
  const launchX = x - w * 0.42
  const launchDepth = depth

  if (jump) {
    spotY = tree ? y - h * 0.46 : basket ? y + h * 0.35 : wallShelves ? y - h * 0.02 : daybed ? y + h * 0.06 : y + h * 0.08
    if (tree) spotX = x - w * 0.15
    if (wallShelves) spotX = x + w * 0.10
  } else if (item.pose === 'nap' || item.pose === 'peek') {
    if (item.name === '趣味穿行猫隧道') {
      spotX = x - w * 0.5 - catReach * 0.35
      spotY = f.footY - 4
      faceDir = -1
    } else if (item.name === '储物木箱') {
      spotX = x + w * 0.5 + catReach * 1.02
      spotY = f.footY - 4
      faceDir = -1
    } else {
      spotY = f.footY - h * 0.12
    }
  }
  const clampedSpotY = jump ? spotY : Math.max(floor + 6, Math.min(bottom - 4, spotY))
  const finalDepth = floorDepthRatio(clampedSpotY, floor, bottom)
  const finalScale = jump
    ? 0.46
    : (item.pose === 'nap' || (item.pose === 'peek' && item.name !== '储物木箱' && item.name !== '趣味穿行猫隧道'))
      ? Math.min(depthScale(finalDepth), w / 140)
      : depthScale(finalDepth)

  const spot: RoomSpot = {
    id: item.name,
    line: item.line,
    kind: tree ? 'tree' : basket ? 'basket' : item.pose === 'nap' ? 'bed' : item.slot === 'rug' ? 'rug' : 'play',
    preferPose: item.pose,
    approach: jump ? 'jump' : 'walk',
    faceDir,
    x: spotX,
    y: clampedSpotY,
    scale: finalScale,
    launchX,
    launchDepth
  }
  if (tree) {
    spot.midX = x + w * 0.18
    spot.midY = y + h * 0.08
  }
  return spot
}

function buildRoomLayout(h: number, floor: number, bottom: number, roomW: number, decor: Save['room'], fIdx: number) {
  const safeFloor = Math.max(0, Math.min(3, fIdx))
  const diorama = dioramaRect(roomW, h)
  const spec = ISO_FLOOR_SPECS[safeFloor]
  const furniture = placeFurniture(decor, safeFloor, roomW, h, floor, bottom, 'room')
  const spots = furniture.map(f => furnitureSpot(f, floor, bottom, diorama, spec.diamond))
  const ws = spec.windowSpot
  if (ws) {
    // 仅 4F 观景层可跃上左后墙猫耳月光窗台观景，寻路仍在地面完成。
    const pt = isoToWorld(spec.diamond, ws.u, ws.v, diorama.w, diorama.h)
    const launch = isoToWorld(spec.diamond, ws.u + 0.16, Math.min(0.82, ws.v + 0.12), diorama.w, diorama.h)
    spots.unshift({
      id: 'window',
      kind: 'window',
      x: diorama.x + pt.x,
      y: diorama.y + pt.y - diorama.h * 0.122,
      scale: 0.42,
      preferPose: 'perch',
      approach: 'jump',
      faceDir: 1,
      launchX: diorama.x + launch.x,
      launchDepth: 0.28
    })
  }
  // 只收集当前楼层已摆落地实体，地毯与壁挂无需绕行；单摆落地的桌面件（如 4F 下午茶点心盘）补有效避障半径 0.115，
  // 确保 CatRoam 实际屏幕插值轨迹全程零擦边穿过 0.09 避障区。
  const obstacles = furniture.flatMap(f => {
    if (f.support !== 'floor' || !f.iso) return []
    const radius = f.iso.radius > 0 ? f.iso.radius : 0.115
    return [radius === f.iso.radius ? f.iso : { ...f.iso, radius }]
  })
  const floorMap = {
    diamond: spec.diamond,
    box: diorama,
    obstacles,
    key: [safeFloor, h, ...obstacles.map(o => `${o.name}:${o.radius}`)].join('/')
  }
  return { diorama, spec, furniture, spots, floorMap }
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

function drawFloorChevron(c: Ctx, cx: number, cy: number, dir: -1 | 1, color = '#966BA6') {
  c.save()
  c.translate(cx, cy)
  c.strokeStyle = color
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

// 全景与单层共用静止的家具原画，互动反馈只附着在猫或独立的星光上。
function drawFurniture(c: Ctx, f: PlacedFurniture, roomH: number) {
  const { item, w, h, x, y } = f
  const vines = item.name === '悬挂藤蔓与盆栽'
  if (f.support === 'floor' || f.support === 'rug') {
    drawGroundedShadow(c, x, f.footY, w * 0.42, Math.min(h * 0.09, w * 0.12))
  } else if (f.support === 'wall') {
    drawWallShadow(c, x, y, w * 0.44, h * 0.4)
  }
  if (f.support === 'beam' || vines) {
    const beamY = roomH * (vines ? 0.25 : item.slot === 'lamp' ? 0.035 : 0.15)
    c.strokeStyle = '#A48664'
    c.lineWidth = Math.max(0.65, roomH * 0.0024)
    const ends = vines ? [-0.25, 0.26] : [0]
    for (const dx of ends) {
      c.beginPath(); c.moveTo(f.x + w * dx, beamY); c.lineTo(x + w * dx, y - h / 2 + 1); c.stroke()
    }
  }
  if (item.slot === 'lamp' || vines || item.name === '编织猫吊床') {
    const lamp = item.slot === 'lamp'
    drawSoftEllipseGradient(c, x, y + h * 0.12, w * 0.9, h * 0.67,
      lamp ? 'rgba(255,219,134,.62)' : 'rgba(255,224,165,.16)', 'rgba(255,231,168,.09)', 'rgba(255,231,168,0)')
  }
  const source = roomArtSize(item.name)
  roomArt(c, item.name, x, y, w / source.w, h / source.h)
}

function decorateBtnForFloor(rect: Rect): Rect {
  return { x: rect.x + rect.w - 48, y: rect.y + 4, w: 42, h: 19 }
}

function drawHouseFloorLabel(c: Ctx, rect: Rect, ownerLabel: string, pressed: boolean, decoratePressed: boolean) {
  const { x, y, w, h } = rect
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

  // 聚焦居中猫咪与底部快捷喂食/陪玩托盘状态
  quickTrayMode: QuickTrayMode = 'none'
  quickTrayOpenedAt = 0
  quickTrayScrollX = 0
  private quickTrayScrollVel = 0
  private quickTrayScrollAt = 0
  catSpotlight?: {
    catId: string
    since: number
    fromScale: number
    targetScale: number
    active: boolean
  }
  private happyFullToggle = new Map<string, number>()

  // 全景独立上下滚动；单层严格固定 45° 宽幅镜头（仅纯水平刚性平移，零旋转/俯仰/缩放，家具 100% 焊死墙地）。
  scrollY = 0
  private scrollVel = 0
  private scrollAt = 0
  roomZoom = ROOM_DEFAULT_ZOOM
  roomScrollX = 0
  roomScrollY = 0
  private roomScrollVelX = 0
  private roomScrollAt = 0
  private roomPanTargetX?: number
  private roomPanStartX = 0
  private roomPanSince = 0
  private camera = { z: 1, x: 0, y: 0 }
  private roomNeedsCenter = true
  private placementSpark?: { slot: RoomSlot; since: number }
  /** 方案 1A：cathome 分包仍在下载/解码时置为 true，全景页展示温馨绘本加载过渡态而非裸露占位方块。 */
  catHomeLoading = false

  private walks = new Map<string, CatRoam>()
  private towerWalks = new Map<string, CatTowerRoam>()
  private towerElevator = new TowerElevator()
  private cameraAt = 0
  private focusFrom = new Map<string, number>()

  constructor(readonly save: Save, private readonly enteredAt: number, readonly fromPuzzle = false,
    _createCanvas?: PlatformAdapter['createCanvas']) {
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

  // 2.5D 加高四层猫屋自适应取景框（兼顾 390×667 与 390×844，左侧外梯与右侧滑轮吊篮 100% 完整可见零裁切）
  private overviewMetrics(h: number) {
    const floors = this.floorCount
    const viewTop = OVERVIEW_TOP
    const viewBottom = h - 4
    const imgH = Math.min(h - 14, 738)
    const imgW = Math.min(410, imgH * (9 / 16))
    const finalH = imgW * (16 / 9)
    const imgX = (390 - imgW) / 2
    const imgY = Math.max(4, Math.min(42, (h - finalH) * 0.52))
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
    // 方案 2A：按屏高自适应等比 Cover 铺满整屏与上下安全区（h=600 -> 520px，h=844 -> 705px，h=880 -> 732px），
    // 彻底消灭超长全面屏上下 V 字镜像假倒影，同时扩大左右微环顾平移视野。
    return roomStageWidth(h)
  }

  private roomScrollBounds(h: number, z = this.roomZoom) {
    const roomW = this.roomWidth(h)
    const visW = 390 / z
    const visH = h / z
    const minX = roomW < visW ? -(visW - roomW) / 2 : 0
    const maxX = roomW <= visW ? minX : roomW - visW
    const minY = h < visH ? -(visH - h) / 2 : 0
    const maxY = h <= visH ? minY : h - visH
    return { roomW, visW, visH, minX, maxX, minY, maxY }
  }

  maxRoomScrollX(h: number): number {
    const b = this.roomScrollBounds(h)
    return Math.max(0, b.maxX - b.minX)
  }

  private ensureRoomScroll(h: number) {
    if (this.roomNeedsCenter) {
      this.roomZoom = ROOM_DEFAULT_ZOOM
      const b0 = this.roomScrollBounds(h, ROOM_DEFAULT_ZOOM)
      // 进房默认居中（roomScrollX = 65），首帧呈现完整中央 9:16 核心构图与全部 7 件家具。
      this.roomScrollX = Math.round((b0.minX + b0.maxX) * 0.5)
      this.roomScrollY = b0.minY
      this.roomScrollVelX = 0
      this.roomPanTargetX = undefined
      this.roomNeedsCenter = false
    }
    const b = this.roomScrollBounds(h)
    this.roomScrollX = Math.max(b.minX, Math.min(b.maxX, this.roomScrollX))
    this.roomScrollY = Math.max(b.minY, Math.min(b.maxY, this.roomScrollY))
    this.camera = { z: this.roomZoom, x: this.roomScrollX, y: this.roomScrollY }
  }

  screenToWorld(p: Point, h: number): Point {
    this.ensureRoomScroll(h)
    return {
      x: p.x / this.camera.z + this.camera.x,
      y: p.y / this.camera.z + this.camera.y
    }
  }

  worldToScreen(wx: number, wy: number, h: number): Point {
    this.ensureRoomScroll(h)
    return {
      x: (wx - this.camera.x) * this.camera.z,
      y: (wy - this.camera.y) * this.camera.z
    }
  }

  setRoomZoom(nextZoom: number, h: number, focalScreenX = 195, focalScreenY = h * 0.52) {
    this.ensureRoomScroll(h)
    const oldZ = this.roomZoom
    const z = Math.max(ROOM_ZOOM_MIN, Math.min(ROOM_ZOOM_MAX, Math.round(nextZoom * 100) / 100))
    const wx = focalScreenX / oldZ + this.roomScrollX
    const wy = focalScreenY / oldZ + this.roomScrollY
    this.roomZoom = z
    this.roomScrollX = wx - focalScreenX / z
    this.roomScrollY = wy - focalScreenY / z
    this.ensureRoomScroll(h)
  }

  zoomRoomBy(delta: number, h: number) {
    const focalY = this.backpackOpen ? (84 + this.backpackTop(h)) * 0.5 : h * 0.52
    this.setRoomZoom(this.roomZoom + delta, h, 195, focalY)
  }

  scrollRoomBy(dx: number, h: number, _dy = 0) {
    // 严格仅做纯水平刚性平移（roomScrollX ∈ [0, 130]），绝不修改 roomScrollY，零旋转/零俯仰/零缩放。
    this.ensureRoomScroll(h)
    const b = this.roomScrollBounds(h)
    this.roomScrollX = Math.max(b.minX, Math.min(b.maxX, this.roomScrollX + dx))
    this.roomScrollVelX = 0
    this.roomPanTargetX = undefined
    this.camera = { z: this.roomZoom, x: this.roomScrollX, y: this.roomScrollY }
  }

  stopRoomScroll() {
    this.roomScrollVelX = 0
    this.roomPanTargetX = undefined
  }

  flingRoom(velocityX: number, _velocityY = 0) {
    this.roomPanTargetX = undefined
    this.roomScrollVelX = Math.max(-1400, Math.min(1400, velocityX))
    this.roomScrollAt = Date.now()
  }

  highlightSlot(slot: RoomSlot, now: number) {
    // 事件和绘制共用游戏时钟。固定视口下只点亮新摆放的家具，不移动镜头。
    this.placementSpark = { slot, since: now }
  }

  /** 查询当前镜头下的槽位与脚点；floor、bottom 和 trap 边界仍用于等距寻路。 */
  slotGeometry(slot: RoomSlot, h: number) {
    const st = this.stage(h)
    const f = st.layout.furniture.find(piece => piece.item.slot === slot)
    if (!f) return undefined
    const depth = floorDepthRatio(f.groundY, st.floor, st.bottom)
    const bnd = isoBoundsAtDepth(st.layout.spec.diamond, depth, st.layout.diorama.w, st.layout.diorama.h, 0.04)
    return {
      ...f,
      floor: st.floor,
      bottom: st.bottom,
      roomW: st.roomW,
      trapMinX: st.layout.diorama.x + bnd.minX,
      trapMaxX: st.layout.diorama.x + bnd.maxX
    }
  }

  /** 查询当前楼层等距寻路图与地面避障列表（供单测及路径校验只读访问）。 */
  roomFloorMap(h: number) {
    return this.stage(h).layout.floorMap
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
      let roomMoving = false
      const b = this.roomScrollBounds(h)
      if (this.roomPanTargetX !== undefined) {
        const target = Math.max(b.minX, Math.min(b.maxX, this.roomPanTargetX))
        const dur = 260
        const t = Math.min(1, Math.max(0, (now - this.roomPanSince) / dur))
        const eased = 1 - Math.pow(1 - t, 3)
        this.roomScrollX = this.roomPanStartX + (target - this.roomPanStartX) * eased
        if (t >= 1 || Math.abs(target - this.roomScrollX) < 0.25) {
          this.roomScrollX = target
          this.roomPanTargetX = undefined
        } else {
          roomMoving = true
        }
        this.camera = { z: this.roomZoom, x: this.roomScrollX, y: this.roomScrollY }
      } else if (Math.abs(this.roomScrollVelX) >= 12) {
        if (this.roomScrollAt === 0 || now < this.roomScrollAt) this.roomScrollAt = now - 16
        const dt = Math.min(0.05, Math.max(0, (now - this.roomScrollAt) / 1000))
        this.roomScrollAt = now
        const prev = this.roomScrollX
        this.roomScrollX = Math.max(b.minX, Math.min(b.maxX, this.roomScrollX + this.roomScrollVelX * dt))
        this.camera = { z: this.roomZoom, x: this.roomScrollX, y: this.roomScrollY }
        this.roomScrollVelX *= Math.pow(0.002, dt)
        if (
          dt > 0 &&
          (this.roomScrollX === prev ||
            (this.roomScrollX <= b.minX && this.roomScrollVelX < 0) ||
            (this.roomScrollX >= b.maxX && this.roomScrollVelX > 0))
        ) {
          this.roomScrollVelX = 0
        }
        roomMoving = Math.abs(this.roomScrollVelX) >= 12
      } else if (this.roomScrollVelX !== 0) {
        this.roomScrollVelX = 0
      }
      return panelMoving || roomMoving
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
    this.placementSpark = undefined
    this.camera = { z: 1, x: 0, y: 0 }
    this.scrollVel = 0
    this.roomScrollVelX = 0
    this.roomPanTargetX = undefined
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
    this.roomScrollVelX = 0
    this.roomPanTargetX = undefined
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
    if (!tw) { tw = new CatTowerRoam(index, index, now, id); this.towerWalks.set(id, tw) }
    return tw
  }

  private currentFloorDecor() {
    return floorRoom(this.save, this.activeFloor)
  }

  private stage(h: number) {
    const roomW = this.roomWidth(h)
    const fIdx = Math.max(0, Math.min(3, this.activeFloor))
    const diorama = dioramaRect(roomW, h)
    const spec = ISO_FLOOR_SPECS[fIdx]
    const floor = Math.round(diorama.y + spec.diamond.top.y * diorama.h)
    const bottom = Math.round(diorama.y + spec.diamond.bottom.y * diorama.h)
    const floorSpan = Math.max(80, bottom - floor)
    const rug = floor + Math.round(floorSpan * 0.50)
    const floorTop = floor + Math.round(floorSpan * 0.14)
    const floorBottom = Math.max(floorTop + 44, bottom - Math.round(floorSpan * 0.10))
    const mid = isoBoundsAtDepth(spec.diamond, 0.5, diorama.w, diorama.h, 0.14)
    const minX = diorama.x + mid.minX
    const maxX = diorama.x + mid.maxX
    const layout = buildRoomLayout(h, floor, bottom, roomW, this.currentFloorDecor(), fIdx)
    return { roomW, bottom, floor, rug, floorTop, floorBottom, minX, maxX, layout }
  }

  private roamStageFor(st: ReturnType<CatHomeScene['stage']>, occupiedSpots?: ReadonlySet<string>): RoamStage {
    const { layout } = st
    return {
      floorTop: st.floorTop,
      floorBottom: st.floorBottom,
      spots: layout.spots,
      floorMap: layout.floorMap,
      occupiedSpots,
      minX: st.minX,
      maxX: st.maxX,
      roomW: st.roomW,
      xBoundsAtDepth: (depth: number) => {
        // 先还原真实地板深度再求左右边界，避免入口处被挤回中线。
        const y = mix(st.floorTop, st.floorBottom, depth)
        const d = (y - st.floor) / (st.bottom - st.floor)
        const b = isoBoundsAtDepth(layout.spec.diamond, d, layout.diorama.w, layout.diorama.h, .07)
        return { minX: layout.diorama.x + b.minX, maxX: layout.diorama.x + b.maxX }
      }
    }
  }

  focusCat(catId: string, h: number, now: number, preserveFeedback = false): CatStatusReaction | undefined {
    const idx = this.save.cats.findIndex(c => c.id === catId)
    if (idx < 0 || this.viewMode !== 'floor') return undefined
    const cat = this.save.cats[idx]
    this.ensureRoomScroll(h)
    this.stopRoomScroll()
    const st = this.stage(h)
    const walk = this.ensureWalk(catId, idx, now)
    const stage = this.roamStageFor(st)
    const { spec, diorama } = st.layout
    const pose = walk.pose(now, cat, true, stage)
    // 将聚焦猫咪请到中央等距木地板开阔处，并平滑回中至 centerScrollX，
    // 确保聚焦完成后猫咪稳稳居中在屏幕 x = 195，且脚底在 390×600 / 390×844 下均高于快捷托盘。
    const b = this.roomScrollBounds(h)
    const centerScrollX = Math.round((b.minX + b.maxX) * 0.5)
    const center = isoToWorld(spec.diamond, 0.28, 0.28, diorama.w, diorama.h)
    const safeFeetY = Math.min(diorama.y + center.y, h - 184)
    const depth = Math.max(0.08, Math.min(0.88, (safeFeetY - st.floorTop) / Math.max(40, st.floorBottom - st.floorTop)))
    walk.placeAt(centerScrollX + 195, depth, stage, now, STATUS_MOTION_MS)
    if (Math.abs(this.roomScrollX - centerScrollX) > 0.5) {
      this.roomPanStartX = this.roomScrollX
      this.roomPanTargetX = centerScrollX
      this.roomPanSince = now
    } else {
      this.roomScrollX = centerScrollX
      this.roomPanTargetX = undefined
      this.camera = { z: this.roomZoom, x: this.roomScrollX, y: this.roomScrollY }
    }
    if (this.catSpotlight?.catId !== catId) this.closeQuickTray()
    this.catSpotlight = { catId, since: now, fromScale: pose.scale, targetScale: 0.78, active: true }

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

    const z = this.camera.z
    const { x: screenX, y: screenY } = this.worldToScreen(activeActor.x, activeActor.y, h)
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
    return visibleCats.map(cat => {
      const i = this.save.cats.indexOf(cat)
      const walk = this.ensureWalk(cat.id, i, now)
      const f = this.focus(cat.id, now)
      const spotlight = this.catSpotlight?.active && this.catSpotlight.catId === cat.id ? this.catSpotlight : undefined
      const othersOccupied = new Set(occupied)
      if (walk.currentSpotId) othersOccupied.delete(walk.currentSpotId)
      const stage = this.roamStageFor(st, othersOccupied)
      const roam = walk.pose(now, cat, !!this.guideStep || f > 0.001 || !!spotlight, stage)
      if (walk.currentSpotId) occupied.add(walk.currentSpotId)
      const inBasket = roam.spotId === '编织猫吊床' && (roam.mode === 'nap' || roam.mode === 'perch')
      // 穿搭试衣时背包在底部展开，选中猫自然滑向上方开阔舞台正中央特写展示，绝不被背包遮挡！
      const z = this.roomZoom
      const topAvail = this.backpackOpen ? Math.max(200, this.backpackTop(h) - 86) : bottom - 180
      const fitScale = Math.min(0.95, Math.max(0.68, topAvail / 225)) / z
      const fitScreenY = this.backpackOpen ? Math.round(86 + topAvail * 0.56) : Math.min(bottom - 130, 355)
      let scale = mix(roam.scale, fitScale, f)
      const roamCenterY = roam.y - 62 * roam.scale
      let x = mix(roam.x, this.roomScrollX + 195 / z, f)
      let y = mix(roamCenterY, this.roomScrollY + fitScreenY / z, f)
      let feetY = y + 62 * scale
      if (spotlight && f <= 0.001) {
        const spT = ease((now - spotlight.since) / 320)
        x = roam.x
        feetY = roam.y
        scale = mix(spotlight.fromScale, spotlight.targetScale, spT)
        y = feetY - 62 * scale
      }
      const age = this.feedback ? now - this.feedback.since : Infinity
      const dur = motionDuration(this.feedback?.motion)
      const motion = cat.id === main && age < dur ? this.feedback?.motion : undefined
      const clock = now + i * 431
      const sitting = !!motion || f > 0.01 || !!this.guideStep || !!spotlight
      const support = roam.spotId ? st.layout.furniture.find(piece => piece.item.name === roam.spotId) : undefined
      const layer = support?.iso?.spotLayer
      const onPlatform = support && (layer === 'above' || layer === 'rim' || (support.iso?.spotLift ?? 0) > 0.02 || roam.mode === 'perch' || roam.mode === 'nap' || roam.mode === 'peek')
      const teaTable = roam.spotId === '下午茶点心盘' ? st.layout.furniture.find(piece => piece.item.name === '树桩茶几与坐垫') : undefined
      const groundOrder = onPlatform
        ? Math.max(feetY, support.sortY + 2, teaTable ? teaTable.sortY + 2 : 0)
        : feetY
      const sortY = f > 0.01 || spotlight ? Math.max(bottom, h) + 1 : groundOrder
      const body = { ...roam, face: sitting ? 1 : roam.face, mode: sitting ? undefined : roam.mode, lift: sitting ? 0 : roam.lift }
      return { cat, roam, body, sortY, motion, clock, x, y, feetY, scale, focus: f, spotlighted: !!spotlight, inBasket: inBasket && !sitting, alpha: 1 - Math.max(0, focus - f) }
    }).sort((a, b) => a.sortY - b.sortY)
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
      // 面板展开时，点上方舞台的小猫仍可抚摸；短点空白收起面板。
      if (this.viewMode === 'floor') {
        const wp = this.screenToWorld(p, h)
        for (const a of this.actors(h, now).reverse()) {
          if (a.alpha <= 0.5) continue
          const body = catBodyPose(a.clock, a.motion, now - (this.feedback?.since ?? now), a.body)
          const dx = ((wp.x - a.x) / a.scale - body.dx) / body.sx
          const dy = ((wp.y - a.y) / a.scale - 62 + body.lift) / body.sy + 62
          if (hitTestCat(dx, dy, body.quad)) return 'pet-' + a.cat.id
        }
      }
      return 'panel-close'
    }

    // 右侧悬浮功能键（仅保留领养中心 + 晒猫）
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

    const st = this.stage(h)
    const actors = this.actors(h, now, st)
    const activeCat = currentCat(this.save) ?? this.save.cats[0]
    const activeActor = actors.find(a => a.cat === activeCat) ?? actors[0]
    for (const qbtn of this.quickActionButtons(h, now, activeActor)) {
      const hitRect: Rect = { x: qbtn.rect.x - 2, y: qbtn.rect.y - 3, w: qbtn.rect.w + 4, h: qbtn.rect.h + 6 }
      if (inside(p, hitRect)) return qbtn.action
    }

    const wp = this.screenToWorld(p, h)
    const { layout } = st
    // 先检测前景小猫，再从近到远检测静态家具与 4F 观景窗台。
    for (const a of [...actors].reverse()) {
      if (a.alpha <= 0.5) continue
      const body = catBodyPose(a.clock, a.motion, now - (this.feedback?.since ?? now), a.body, this.feedback?.item)
      const dx = ((wp.x - a.x) / a.scale - body.dx) / body.sx
      const dy = ((wp.y - a.y) / a.scale - 62 + body.lift) / body.sy + 62
      if (hitTestCat(dx, dy, body.quad)) return 'pet-' + a.cat.id
    }
    if (!this.fitting) {
      const hits = layout.furniture.filter(f => {
        if (!inside(wp, { x: f.x - f.w / 2, y: f.y - f.h / 2, w: f.w, h: f.h })) return false
        if (f.iso) {
          const normX = (wp.x - (f.x - f.w / 2)) / Math.max(1e-6, f.w)
          const normY = (wp.y - (f.y - f.h / 2)) / Math.max(1e-6, f.h)
          if (!hitIsoFurnitureMask(f.iso, normX, normY)) return false
        }
        return true
      })
      if (hits.length > 0) {
        // 命中多个非透明家具时优先桌面叠放物（如 4F 下午茶点心盘盖在树桩茶几上），否则按 sortY 从近到远取最前命中家具。
        const tableHit = hits.find(f => f.support === 'table')
        const hit = tableHit ?? hits.reduce((best, cur) => (cur.sortY >= best.sortY ? cur : best))
        return 'spot-' + hit.item.name
      }
      if (layout.spec.windowSpot) {
        const wx = layout.diorama.x + layout.diorama.w * 0.374
        const wy = layout.diorama.y + layout.diorama.h * 0.452
        const ww = layout.diorama.w * 0.264
        const wh = layout.diorama.h * 0.252
        if (inside(wp, { x: wx - ww / 2, y: wy - wh / 2, w: ww, h: wh })) return 'spot-window'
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
      popupText(c, '猫屋 · ' + this.save.cats.length + '只猫', centerPill.x + 83, centerPill.y + 17.5, 13.5, cocoa.title, true, 132)
    } else {
      const theme = floorTheme(this.activeFloor)
      raised(c, centerPill, 17, '#FFFDFB', '#F3E7FA', '#C7A0D8', 2)
      innerGloss(c, centerPill, 17, 2)
      if (this.floorCount > 1) {
        drawFloorChevron(c, floorPrevBtn.x + 16, floorPrevBtn.y + 17, -1)
        drawFloorChevron(c, floorNextBtn.x + floorNextBtn.w - 16, floorNextBtn.y + 17, 1)
      }
      popupText(c, (this.activeFloor + 1) + 'F ' + theme.shortTitle, centerPill.x + centerPill.w / 2, centerPill.y + 17.5, 13.5, cocoa.title, true, 108)
    }

    // 3) 小鱼干胶囊（与首页顶栏小鱼干胶囊 100% 同源配色 + 角落迷你猫爪点缀）
    currencyPill(c, coinsPill, 'fish', this.save.coins)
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

    const loadingOverview = this.catHomeLoading && !houseImg
    // 2) 贴纸绘本风四层木质猫咪小屋整图铺设（并在超出原画上下/左右边缘的安全区镜像续接天空与草地，彻底消除刘海屏与底部手势条断层）
    if (houseImg) {
      c.drawImage(houseImg, m.imgX, m.imgY, m.imgW, m.imgH)
      const natW = houseImg.naturalWidth || houseImg.width
      const natH = houseImg.naturalHeight || houseImg.height
      if (natW > 0 && natH > 0) {
        const coverLeft = Math.min(bounds.x, m.imgX)
        const coverRight = Math.max(bounds.x + bounds.w, m.imgX + m.imgW)
        const coverW = coverRight - coverLeft
        const topGap = m.imgY - bounds.y
        if (topGap > 0) {
          // 顶部取原画最上端 4% 纯粉云天空做纵向镜像续接，拼接线 ΔRGB=0 无任何断层
          const stripH = Math.max(12, Math.round(natH * 0.04))
          c.save()
          c.translate(0, m.imgY + 1)
          c.scale(1, -1)
          c.drawImage(houseImg, 0, 0, natW, stripH, coverLeft, 0, coverW, topGap + 2)
          c.restore()
        }
        const imgBottom = m.imgY + m.imgH
        const bottomGap = bounds.y + bounds.h - imgBottom
        if (bottomGap > 0) {
          // 底部取原画最底端 3.2% 纯绿水彩草地做纵向镜像续接 + 柔和柔雾过渡，消除拉伸纹与底部断层
          const stripH = Math.max(12, Math.round(natH * 0.032))
          c.save()
          c.translate(0, imgBottom - 1)
          c.scale(1, -1)
          c.drawImage(houseImg, 0, natH - stripH, natW, stripH, coverLeft, -(bottomGap + 2), coverW, bottomGap + 2)
          c.restore()
          const meadowSoft = c.createLinearGradient(0, imgBottom, 0, bounds.y + bounds.h)
          meadowSoft.addColorStop(0, 'rgba(216,228,172,0)')
          meadowSoft.addColorStop(0.55, 'rgba(214,228,170,.22)')
          meadowSoft.addColorStop(1, 'rgba(212,226,168,.42)')
          c.fillStyle = meadowSoft
          c.fillRect(coverLeft, imgBottom, coverW, bottomGap + 2)
        }
      }
    } else if (loadingOverview) {
      // 方案 1A：cathome 分包正在拉取/解码时展示柔和绘本过渡卡片，绝不裸露丑陋白框与 28 个棕色猫爪占位方块；
      // 仍保留干净的楼层入口胶囊，允许玩家直接点楼层进房，无需干等。
      const cy = Math.round(h * 0.48)
      const card: Rect = { x: 84, y: cy - 42, w: 222, h: 84 }
      drawSoftEllipseGradient(c, 195, cy, 138, 72, 'rgba(255,244,236,.78)', 'rgba(254,232,238,.36)', 'rgba(254,232,238,0)')
      drawMiniCatEars(c, card.x + 28, card.x + card.w - 28, card.y + 2, '#DF9CB2', '#FFF8FA', '#FAC4D6', 0.72)
      raised(c, card, 20, '#FFFDFB', '#FCECF3', '#E0A4BA', 2.5)
      innerGloss(c, card, 20, 2)
      const bob = Math.sin(now / 360) * 2.2
      const lead = currentCat(this.save) ?? this.save.cats[0]
      const profile = breeds.find(b => b.id === lead?.breed) ?? breeds[0]
      oval(c, card.x + 34, cy + bob, 19, 19, '#FFF5F8')
      catFace(c, profile, card.x + 34, cy + 1 + bob, 0.27, now)
      const dots = '.'.repeat((Math.floor(now / 320) % 3) + 1)
      label(c, '正在布置温馨猫屋' + dots, card.x + 62, cy - 8, 13, '#6E3C4A', true, 'left')
      label(c, '首次加载马上就好~', card.x + 62, cy + 12, 10.5, '#A06D7E', false, 'left')
    } else {
      // 兜底可爱四层小屋轮廓（单测离线占位）
      const bx = m.toX(0.16), bw = m.toX(0.86) - bx
      const topY = m.toY(0.21), botY = m.toY(0.89)
      box(c, bx, topY, bw, botY - topY, 16, '#FFF7EA', '#B48862', 2.4)
      for (let f = 0; f < m.floors; f++) {
        const r = m.floorRect(f)
        box(c, r.x, r.y + r.h - 6, r.w, 6, 3, '#DFB689', '#A87D59', 1.2)
      }
    }

    // 3) 先计算各层已摆放家具与猫咪互动落点，让全景漫步猫咪能主动找各层家具执行专属动作且与家具保持清晰旁站间距
    const catScale = Math.max(0.32, Math.min(0.42, m.imgW / 1040))
    const overviewReach = 46 * catScale
    const floorFurnitures: PlacedFurniture[][] = []
    const floorSpots: TowerFurnitureSpot[][] = []
    for (let f = 0; f < m.floors; f++) {
      const z = FLOOR_ZONES[f]
      const rect = m.floorRect(f)
      const ceilingY = m.toY(f === 3 ? 0.207 : z.ceilNy)
      const backY = m.toY(z.backNy)
      const roomH = rect.y + rect.h - ceilingY
      const placed = placeFurniture(floorRoom(this.save, f), f, rect.w, roomH, backY - ceilingY, roomH, 'overview')
      floorFurnitures.push(placed)
      floorSpots.push(placed.map(pf => {
        const standLeft = ['猫碗与罐头组', '悬挂毛球玩具', '剑麻猫抓柱', '盆栽猫草', '蘑菇小夜灯', '树桩茶几与坐垫'].includes(pf.item.name)
        const standRight = ['猫粮储物货架', '双碗自动饮水台', '滚动毛线球与玩具鼠', '观星黄铜望远镜', '阶梯多层花架', '悬挂藤蔓与盆栽'].includes(pf.item.name)
        const isTray = pf.item.name === '下午茶点心盘'
        const isFrontSpot = pf.item.name === '清洁铲与小扫帚' || pf.item.name === '储物木箱'
        const localX = isTray
          ? pf.x - pf.w * 0.95 - overviewReach
          : standLeft
            ? pf.x - pf.w * 0.5 - overviewReach
            : standRight
              ? pf.x + pf.w * 0.5 + overviewReach
              : pf.item.name === '趣味穿行猫隧道'
                ? pf.x - pf.w * 0.5 - overviewReach * 0.35
                : pf.x
        const nx = (rect.x + localX - m.imgX) / m.imgW
        let localFootY = pf.footY
        if (pf.item.name === '多层实木猫爬架') localFootY = pf.y - pf.h * 0.28
        else if (pf.item.name === '编织猫吊床') localFootY = pf.y + pf.h * 0.28
        else if (pf.item.name === '壁挂猫跳台') localFootY = pf.y + pf.h * 0.05
        else if (pf.item.name === '观景软榻卧椅') localFootY = pf.y + pf.h * 0.14
        else if (isFrontSpot) localFootY = Math.min(roomH - 2, pf.footY + 14 * catScale)
        else if (pf.support === 'wall' || pf.support === 'beam') localFootY = roomH * 0.90
        const ny = (ceilingY + localFootY - m.imgY) / m.imgH
        return {
          name: pf.item.name,
          nx,
          ny,
          pose: pf.item.pose,
          line: pf.item.line,
          faceDir: (standRight || pf.item.name === '趣味穿行猫隧道') ? -1 : 1
        }
      }))
    }

    // 4) 全景 4 层间自由漫步、左侧外梯攀爬、右侧滑轮吊篮升降 & 自主找家具做专属动作的猫咪们
    const poses = this.save.cats.map((cat, i) => {
      const tw = this.ensureTowerWalk(cat.id, i, now)
      const pose = tw.pose(now, m.floors, !!this.guideStep, this.towerElevator, floorSpots)
      const x = m.toX(pose.nx)
      const feetY = m.toY(pose.ny)
      const y = feetY - 62 * catScale
      return { cat, i, pose, x, y, feetY, scale: catScale }
    })

    // 与单层共用脚点排序。全景家具以层内坐标保存，先换算到整栋树屋的屏幕坐标。
    const entries: Array<{ sortY: number; draw: () => void }> = []
    const supports = new Map<string, number>()
    for (let f = 0; f < m.floors; f++) {
      const rect = m.floorRect(f)
      const ceiling = m.toY(f === 3 ? 0.207 : FLOOR_ZONES[f].ceilNy)
      // 真机 cathome 分包未就绪前跳过矢量棕色猫爪占位框，避免首进闪现丑方块。
      if (this.catHomeLoading && !hasFurnitureAtlas(f)) continue
      for (const item of floorFurnitures[f]) {
        const sortY = ceiling + item.sortY
        supports.set(item.item.name, sortY)
        entries.push({ sortY, draw: () => {
          c.save()
          c.translate(rect.x, ceiling)
          drawFurniture(c, item, rect.y + rect.h - ceiling)
          c.restore()
        } })
      }
    }

    const elev = this.towerElevator.step(now, m.floors, !!this.guideStep)
    const basketRider = poses.find(p => p.pose.inBasket)

    // 正在上台或在家具上休息时，猫仍要画在承托面之上。
    const drawTowerCat = (a: typeof poses[number]) => {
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
        play: a.pose.play,
        spotId: a.pose.spotId,
        spotProgress: a.pose.spotProgress
      })
      const furnSpec = a.pose.spotId ? getFurnitureInteraction(a.pose.spotId) : undefined
      if (furnSpec) {
        drawFurnitureInteractionFx(c, furnSpec.fxKind, a.x, a.y, a.scale, a.pose.face, clock, 1)
      } else if (a.pose.mode === 'selfPlay') {
        if (a.pose.playProp === 'butterfly') {
          drawButterfly(c, a.x + a.pose.face * (44 + 12 * a.pose.play) * a.scale, a.y + (2 - 18 * a.pose.play) * a.scale, clock)
        } else {
          const bx = a.x + a.pose.face * (44 + 14 * a.pose.play) * a.scale
          const by = a.y + 46 * a.scale
          c.save(); c.translate(bx, by); c.rotate(a.pose.face * a.pose.play * 2.4); itemArt(c, '毛线球', 0, 0, .40); c.restore()
        }
      } else if (a.pose.mode === 'nap') {
        const zPhase = (clock % 2200) / 2200
        c.save(); c.globalAlpha = (1 - zPhase) * .85
        label(c, 'z', a.x + 22 * a.scale, a.y - 28 * a.scale - zPhase * 12, 9.5, '#96735B', true, 'center')
        label(c, 'Z', a.x + 30 * a.scale, a.y - 38 * a.scale - zPhase * 15, 11, '#96735B', true, 'center')
        c.restore()
      }
    }
    for (const a of poses) {
      if (a.pose.inBasket) continue
      const support = a.pose.spotId ? supports.get(a.pose.spotId) : undefined
      const sortY = support === undefined ? a.feetY : Math.max(a.feetY, support + .1)
      entries.push({ sortY, draw: () => drawTowerCat(a) })
    }
    entries.sort((a, b) => a.sortY - b.sortY)
    for (const entry of entries) entry.draw()

    // 门牌、布置入口和台词始终位于场景上方，避免前排家具盖住可交互的文字。
    for (let f = 0; f < m.floors; f++) {
      drawHouseFloorLabel(c, m.floorRect(f), floorTheme(f).title, pressed === 'floor-enter-' + f, pressed === 'floor-decorate-' + f)
    }
    for (const a of poses) {
      if (a.pose.inBasket) continue
      if (a.pose.line && !this.guideStep && !this.backpackOpen) {
        drawSpeechBubble(c, {
          cx: a.x,
          bottomY: a.y - 50 * a.scale,
          text: a.pose.line,
          mood: 'neutral',
          now,
          ageMs: 300,
          tailTargetX: a.x,
          minX: m.toX(0.14),
          maxX: m.toX(0.84),
          compact: true
        })
      }
    }

    // 5) 右侧屋檐转动木滑轮 + 动态伸缩麻绳 + 水彩猫耳编织吊篮（含篮中乘梯小猫前后层遮挡）
    const pulleyX = m.toX(PULLEY_CENTER.nx)
    const pulleyY = m.toY(PULLEY_CENTER.ny)
    const pulleyR = m.imgW * 0.031
    const ropeX = m.toX(ELEVATOR_NX)
    const basketW = m.imgW * 0.146
    const basketH = basketW * (168 / 144)
    const seatOffsetY = basketH * 0.74
    const basketSeatY = m.toY(elev.ny)
    const knotY = basketSeatY - seatOffsetY
    const swayDx = Math.sin(elev.swayRad) * Math.min(18, Math.max(4, (knotY - pulleyY) * 0.06))
    const knotX = ropeX + swayDx

    // 5a) 屋檐旋转木滑轮（随绳索升降实时转动辐条）
    c.save()
    c.translate(pulleyX, pulleyY)
    c.rotate(elev.ropeAngle)
    c.beginPath()
    c.arc(0, 0, pulleyR, 0, Math.PI * 2)
    c.fillStyle = '#E8C18B'
    c.fill()
    c.lineWidth = 2.0
    c.strokeStyle = '#734B31'
    c.stroke()
    c.beginPath()
    c.arc(0, 0, pulleyR * 0.68, 0, Math.PI * 2)
    c.fillStyle = '#FFF4E2'
    c.fill()
    c.lineWidth = 1.4
    c.strokeStyle = '#8C6242'
    c.stroke()
    for (let s = 0; s < 6; s++) {
      const ang = (s * Math.PI) / 3
      c.beginPath()
      c.moveTo(0, 0)
      c.lineTo(Math.cos(ang) * pulleyR * 0.68, Math.sin(ang) * pulleyR * 0.68)
      c.strokeStyle = '#9B6C47'
      c.lineWidth = 1.4
      c.stroke()
    }
    c.beginPath()
    c.arc(0, 0, pulleyR * 0.22, 0, Math.PI * 2)
    c.fillStyle = '#B98256'
    c.fill()
    c.strokeStyle = '#6D4830'
    c.lineWidth = 1.2
    c.stroke()
    c.restore()

    // 5b) 垂落编织麻绳（含随滑轮同步滚动的斜纹绳结感）
    const ropeTopX = pulleyX + pulleyR * 0.84
    const ropeTopY = pulleyY + 1
    c.save()
    c.lineCap = 'round'
    c.beginPath()
    c.moveTo(ropeTopX, ropeTopY)
    c.lineTo(knotX, knotY + 4)
    c.strokeStyle = '#6E4A32'
    c.lineWidth = 3.8
    c.stroke()
    c.beginPath()
    c.moveTo(ropeTopX, ropeTopY)
    c.lineTo(knotX, knotY + 4)
    c.strokeStyle = '#D5A974'
    c.lineWidth = 2.0
    c.stroke()
    const ropeLen = Math.hypot(knotX - ropeTopX, knotY + 4 - ropeTopY)
    const twistStep = 6.5
    const twistPhase = (((elev.ropeAngle * 4.5) % twistStep) + twistStep) % twistStep
    c.strokeStyle = 'rgba(110,74,50,.55)'
    c.lineWidth = 1.0
    for (let dist = twistPhase; dist < ropeLen - 3; dist += twistStep) {
      const frac = dist / Math.max(1, ropeLen)
      const rx = mix(ropeTopX, knotX, frac)
      const ry = mix(ropeTopY, knotY + 4, frac)
      c.beginPath()
      c.moveTo(rx - 1.4, ry - 1.0)
      c.lineTo(rx + 1.4, ry + 1.0)
      c.stroke()
    }
    c.restore()

    // 5c) 猫耳编织吊篮后景 + 篮中猫咪 + 前景编织沿
    const basketBackImg = getTreehouseAsset('basket-back')
    const basketFrontImg = getTreehouseAsset('basket-front')
    c.save()
    c.translate(knotX, knotY)
    c.rotate(elev.swayRad)
    if (basketBackImg) {
      c.drawImage(basketBackImg, -basketW / 2, 0, basketW, basketH)
    } else {
      // 兜底可爱编织吊篮
      c.beginPath()
      c.moveTo(0, 0); c.lineTo(-basketW * 0.28, basketH * 0.42)
      c.moveTo(0, 0); c.lineTo(basketW * 0.28, basketH * 0.42)
      c.strokeStyle = '#8C6242'; c.lineWidth = 1.6; c.stroke()
      oval(c, 0, basketH * 0.68, basketW * 0.42, basketH * 0.30, '#6E4A32')
      oval(c, 0, basketH * 0.68, basketW * 0.38, basketH * 0.26, '#D7A46B')
    }
    if (basketRider) {
      const profile = breeds.find(b => b.id === basketRider.cat.breed)!
      const clock = now + basketRider.i * 397
      const riderScale = catScale * 0.88
      drawCat(c, profile, basketRider.cat.equipped, -basketW * 0.03, basketH * 0.72 - 62 * riderScale, riderScale, clock, undefined, 0, '', {
        face: basketRider.pose.face,
        stride: 0,
        stridePhase: basketRider.pose.stridePhase,
        hopPhase: 0,
        squash: 0,
        lift: 0,
        mode: 'idle',
        play: 0
      })
    }
    if (basketFrontImg) {
      c.drawImage(basketFrontImg, -basketW / 2, 0, basketW, basketH)
    }
    c.restore()

    if (basketRider && basketRider.pose.line && !this.guideStep && !this.backpackOpen) {
      drawSpeechBubble(c, {
        cx: knotX - 6,
        bottomY: knotY - 4,
        text: basketRider.pose.line,
        mood: 'neutral',
        now,
        ageMs: 300,
        tailTargetX: knotX,
        minX: 16,
        maxX: 376,
        compact: true
      })
    }

    this.drawTopBar(c, now, pressed, currentCat(this.save) ?? this.save.cats[0])

    const fx = this.feedback, age = fx ? now - fx.since : Infinity
    if (fx && age < 2400 && fx.text) {
      drawRibbonToast(c, 180, 67, fx.text, 256, now, age)
    }
  }

  private drawRoomBackdrop(
    c: Ctx,
    fIdx: number,
    diorama: Rect,
    wide: Rect,
    worldBounds: Rect,
    now: number
  ) {
    const safeFloor = Math.max(0, Math.min(3, fIdx))
    const spec = ISO_FLOOR_SPECS[safeFloor]
    // 满屏室内暖木梁顶 + 墙面基调 + 橡木地板底色（彻底告别旧版云海悬浮渐变）
    const roomPalettes: ReadonlyArray<readonly [string, string, string]> = [
      ['#9B7152', '#F8E7DC', '#CFA072'],
      ['#9A7050', '#EDF3E8', '#CFA072'],
      ['#9A7052', '#F7E3E8', '#CBA074'],
      ['#8A6752', '#E5DDF0', '#C89B70']
    ]
    const [topC, midC, botC] = roomPalettes[safeFloor]
    const bgGrad = c.createLinearGradient(0, worldBounds.y, 0, worldBounds.y + worldBounds.h)
    bgGrad.addColorStop(0, topC)
    bgGrad.addColorStop(0.24, midC)
    bgGrad.addColorStop(0.68, midC)
    bgGrad.addColorStop(1, botC)
    c.fillStyle = bgGrad
    c.fillRect(worldBounds.x, worldBounds.y, worldBounds.w, worldBounds.h)

    const roomImg = getTreehouseAsset(FLOOR_ROOM_ASSETS[safeFloor])
    if (roomImg) {
      const natW = roomImg.naturalWidth || roomImg.width
      const natH = roomImg.naturalHeight || roomImg.height
      if (natW > 0 && natH > 0) {
        // 真实 960×1280 宽图（宽高比 >= 0.70）直接以 wide（520×693）铺满世界坐标；
        // 单测若传入旧 720×1280 窄图，则绘制到中央 diorama（390×693）并自动补齐左右镜像。
        const mainRect = natW / natH >= 0.70 ? wide : diorama
        // 在超出主画幅的上下左右安全区按精确浮点 1:1 比例做无缝镜像延展（不做 Math.round 取整误差），彻底消除接缝舍入差。
        const imgBottom = mainRect.y + mainRect.h
        const imgRight = mainRect.x + mainRect.w
        const topGap = Math.max(0, mainRect.y - worldBounds.y)
        const bottomGap = Math.max(0, worldBounds.y + worldBounds.h - imgBottom)
        const leftGap = Math.max(0, mainRect.x - worldBounds.x)
        const rightGap = Math.max(0, worldBounds.x + worldBounds.w - imgRight)
        const topSrcH = topGap > 1e-4 ? Math.min(natH, (topGap / mainRect.h) * natH) : 0
        const bottomSrcH = bottomGap > 1e-4 ? Math.min(natH, (bottomGap / mainRect.h) * natH) : 0
        const leftSrcW = leftGap > 1e-4 ? Math.min(natW, (leftGap / mainRect.w) * natW) : 0
        const rightSrcW = rightGap > 1e-4 ? Math.min(natW, (rightGap / mainRect.w) * natW) : 0

        if (topSrcH > 0) {
          c.save()
          c.translate(0, mainRect.y)
          c.scale(1, -1)
          c.drawImage(roomImg, 0, 0, natW, topSrcH, mainRect.x, 0, mainRect.w, topGap)
          c.restore()
        }
        if (bottomSrcH > 0) {
          c.save()
          c.translate(0, imgBottom)
          c.scale(1, -1)
          c.drawImage(roomImg, 0, natH - bottomSrcH, natW, bottomSrcH, mainRect.x, -bottomGap, mainRect.w, bottomGap)
          c.restore()
        }
        if (leftSrcW > 0) {
          c.save()
          c.translate(mainRect.x, 0)
          c.scale(-1, 1)
          c.drawImage(roomImg, 0, 0, leftSrcW, natH, 0, mainRect.y, leftGap, mainRect.h)
          c.restore()
        }
        if (rightSrcW > 0) {
          c.save()
          c.translate(imgRight, 0)
          c.scale(-1, 1)
          c.drawImage(roomImg, natW - rightSrcW, 0, rightSrcW, natH, -rightGap, mainRect.y, rightGap, mainRect.h)
          c.restore()
        }
        // 四角 XY 双向镜像（仅当 worldBounds 同时超出 X 与 Y 时绘制，保证整屏 0 未覆盖像素且四条主接缝无缝）
        if (topSrcH > 0 && leftSrcW > 0) {
          c.save()
          c.translate(mainRect.x, mainRect.y)
          c.scale(-1, -1)
          c.drawImage(roomImg, 0, 0, leftSrcW, topSrcH, 0, 0, leftGap, topGap)
          c.restore()
        }
        if (topSrcH > 0 && rightSrcW > 0) {
          c.save()
          c.translate(imgRight, mainRect.y)
          c.scale(-1, -1)
          c.drawImage(roomImg, natW - rightSrcW, 0, rightSrcW, topSrcH, -rightGap, 0, rightGap, topGap)
          c.restore()
        }
        if (bottomSrcH > 0 && leftSrcW > 0) {
          c.save()
          c.translate(mainRect.x, imgBottom)
          c.scale(-1, -1)
          c.drawImage(roomImg, 0, natH - bottomSrcH, leftSrcW, bottomSrcH, 0, -bottomGap, leftGap, bottomGap)
          c.restore()
        }
        if (bottomSrcH > 0 && rightSrcW > 0) {
          c.save()
          c.translate(imgRight, imgBottom)
          c.scale(-1, -1)
          c.drawImage(roomImg, natW - rightSrcW, natH - bottomSrcH, rightSrcW, bottomSrcH, -rightGap, -bottomGap, rightGap, bottomGap)
          c.restore()
        }
        // 主满屏 45° 实景室内原画严格等比静态绘制，零拉伸、零旋转。
        c.drawImage(roomImg, mainRect.x, mainRect.y, mainRect.w, mainRect.h)
      } else {
        c.drawImage(roomImg, diorama.x, diorama.y, diorama.w, diorama.h)
      }
    } else {
      // 分包图片未就绪时的满屏 45° 实景室内兜底（保持完全一致的墙角与地板几何）
      const d = spec.diamond
      const pt = (p: Point) => ({ x: diorama.x + p.x * diorama.w, y: diorama.y + p.y * diorama.h })
      const top = pt(d.top), right = pt(d.right), left = pt(d.left)
      const ceilY = Math.min(worldBounds.y, diorama.y)
      const floorBotY = Math.max(worldBounds.y + worldBounds.h, diorama.y + diorama.h)
      // 左右满屏 45° 内墙
      c.fillStyle = safeFloor === 3 ? '#E6DDF0' : safeFloor === 2 ? '#F6E2E8' : safeFloor === 1 ? '#EEF3E7' : '#FBECE2'
      c.beginPath()
      c.moveTo(worldBounds.x, left.y); c.lineTo(top.x, top.y); c.lineTo(top.x, ceilY); c.lineTo(worldBounds.x, ceilY)
      c.closePath(); c.fill()
      c.fillStyle = safeFloor === 3 ? '#DDD2EC' : safeFloor === 2 ? '#EDD6DF' : safeFloor === 1 ? '#E3ECDC' : '#F3DFD2'
      c.beginPath()
      c.moveTo(top.x, top.y); c.lineTo(worldBounds.x + worldBounds.w, right.y); c.lineTo(worldBounds.x + worldBounds.w, ceilY); c.lineTo(top.x, ceilY)
      c.closePath(); c.fill()
      // 满屏连续暖橡木地板
      const floorGrad = c.createLinearGradient(top.x, top.y, top.x, floorBotY)
      floorGrad.addColorStop(0, '#E8C094')
      floorGrad.addColorStop(1, '#CE9B6B')
      c.fillStyle = floorGrad
      c.beginPath()
      c.moveTo(worldBounds.x, left.y); c.lineTo(top.x, top.y); c.lineTo(worldBounds.x + worldBounds.w, right.y)
      c.lineTo(worldBounds.x + worldBounds.w, floorBotY); c.lineTo(worldBounds.x, floorBotY)
      c.closePath(); c.fill()
    }

    // 温柔静态呼吸氛围：顶梁彩灯微光 + 4F 猫耳月光窗轻洒 + 室内慢浮尘（零移动家具与墙体）
    for (let i = 0; i < spec.fairyLights.length; i++) {
      const fl = spec.fairyLights[i]
      const lx = diorama.x + fl.x * diorama.w
      const ly = diorama.y + fl.y * diorama.h
      const pulse = 0.72 + 0.28 * Math.sin(now / 950 + i * 1.15)
      drawSoftEllipseGradient(
        c, lx, ly, 12 * pulse, 12 * pulse,
        `rgba(255,232,164,${(0.36 * pulse).toFixed(3)})`,
        `rgba(255,222,148,${(0.14 * pulse).toFixed(3)})`,
        'rgba(255,222,148,0)'
      )
    }
    if (safeFloor === 3 && spec.windowSpot) {
      const wx = diorama.x + diorama.w * 0.374
      const wy = diorama.y + diorama.h * 0.452
      const moonPulse = 0.88 + 0.12 * Math.sin(now / 1800)
      drawSoftEllipseGradient(
        c, wx, wy, 58 * moonPulse, 52 * moonPulse,
        'rgba(255,244,206,.24)', 'rgba(232,222,255,.11)', 'rgba(232,222,255,0)'
      )
    }
    for (let i = 0; i < 6; i++) {
      const phase = ((now / 12000) + i * 0.17) % 1
      const mx = diorama.x + diorama.w * (0.14 + ((i * 0.14 + Math.sin(phase * Math.PI * 2) * 0.03) % 0.72))
      const my = diorama.y + diorama.h * (0.72 - phase * 0.34)
      const a = Math.sin(phase * Math.PI) * 0.40
      if (a > 0.03) {
        oval(c, mx, my, 2.1, 2.1, safeFloor === 3 ? `rgba(255,244,198,${a.toFixed(3)})` : `rgba(255,250,236,${a.toFixed(3)})`)
      }
    }
  }

  private drawFloorDetail(c: Ctx, h: number, bounds: Rect, now: number, pressed: string | undefined, cat: Save['cats'][number]) {
    this.ensureRoomScroll(h)
    const st = this.stage(h)
    const { bottom, layout } = st
    const actors = this.actors(h, now, st)
    // 严格固定 45° 宽幅镜头（z=1, y=0, 仅纯水平刚性平移 scrollX ∈ [0, 130]）：家具 100% 焊死在墙面与地板上同步平移。
    const z = this.roomZoom
    const scrollX = this.roomScrollX
    const scrollY = this.roomScrollY
    this.camera = { z, x: scrollX, y: scrollY }

    // 1) 固定 45° 宽幅空房底图 + 精确浮点安全区镜像续接 + 静态温柔彩灯氛围
    c.save()
    c.scale(z, z)
    c.translate(-scrollX, -scrollY)
    const worldBounds: Rect = {
      x: bounds.x / z + scrollX,
      y: bounds.y / z + scrollY,
      w: bounds.w / z,
      h: bounds.h / z
    }
    this.drawRoomBackdrop(c, this.activeFloor, layout.diorama, wideRoomRect(st.roomW, h), worldBounds, now)
    c.restore()

    // 2) 按等距脚点深度交错绘制静态家具与手绘水彩猫咪
    const fx = this.feedback, age = fx ? now - fx.since : Infinity
    const activeActor = actors.find(a => a.cat === cat) ?? actors[0]
    const stageEntries: Array<{ sortY: number; draw: () => void }> = []
    for (const f of layout.furniture) {
      const sparkAge = this.placementSpark?.slot === f.item.slot ? now - this.placementSpark.since : Infinity
      stageEntries.push({
        sortY: f.sortY,
        draw: () => {
          c.save()
          c.scale(z, z)
          c.translate(-scrollX, -scrollY)
          if (f.item.slot === 'lamp') {
            const pulse = 0.90 + 0.10 * Math.sin(now / 1200)
            drawSoftEllipseGradient(
              c, f.x, f.y, f.w * 0.95 * pulse, f.h * 0.78 * pulse,
              'rgba(255,219,134,.52)', 'rgba(255,231,168,.14)', 'rgba(255,231,168,0)'
            )
          }
          // 优先使用同光源 45° 分层原画切片（自带真实柔和落地影与贴墙接触影）；未加载时安全回退矢量/旧图集。
          if (!drawIsoFurniture(c, f.item.name, f.x, f.y, f.w, f.h)) {
            if (f.support === 'wall' || f.support === 'beam') {
              drawWallShadow(c, f.x, f.y, f.w * 0.34, f.h * 0.24)
            } else if (f.support === 'floor') {
              drawGroundedShadow(c, f.x, f.footY, f.w * 0.38, Math.max(7, f.w * 0.14))
            }
            const source = roomArtSize(f.item.name)
            roomArt(c, f.item.name, f.x, f.y, f.w / source.w, f.h / source.h)
          }
          // 轻量星光独立绘制，摆放瞬间也不缩放、不晃动家具。
          if (sparkAge >= 0 && sparkAge < 340) {
            const p = sparkAge / 340
            c.save()
            c.globalAlpha = 1 - p
            for (let k = 0; k < 6; k++) {
              const ang = (k / 6) * Math.PI * 2 + p * 0.8
              const dist = 14 + p * 26
              sparkle(c, f.x + Math.cos(ang) * dist, f.y + Math.sin(ang) * dist * 0.72, 2.8 + (1 - p) * 2.4, k % 2 ? '#FFE694' : '#FFB5C8')
            }
            c.restore()
          }
          c.restore()
        }
      })
    }

    for (const a of actors) {
      if (a.alpha <= 0) continue
      const active = a.cat === cat, m = a.motion
      const { roam: r } = a
      const sx = (a.x - scrollX) * z
      const sy = (a.y - scrollY) * z
      const sScale = a.scale * z
      const sFeetY = (a.feetY - scrollY) * z
      stageEntries.push({
        sortY: a.sortY,
        draw: () => {
          c.save(); c.globalAlpha = a.alpha
          if (a.focus > 0) {
            const glow = c.createRadialGradient(sx, sy, 8, sx, sy, 118 * sScale)
            glow.addColorStop(0, 'rgba(255,238,166,' + .92 * a.focus + ')')
            glow.addColorStop(1, 'rgba(255,222,135,0)')
            c.fillStyle = glow; c.fillRect(sx - 140, sy - 140, 280, 280)
          } else if (a.spotlighted) {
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
          if (r.spotId && (a.body.mode === 'nap' || a.body.mode === 'peek')) {
            const nest = layout.furniture.find(f => f.item.name === r.spotId)
            // 仅对封闭洞口类家具（猫砂盆 / 猫头睡窝）叠绘底沿 18% 前唇营造探头感，避免藤编睡眠篮的下方软枕或卧椅遮住整只猫。
            if (nest && nest.iso?.spotLayer === 'rim') {
              const nx = (nest.x - scrollX) * z
              const ny = (nest.y - scrollY) * z, nw = nest.w * z, nh = nest.h * z
              c.save()
              c.beginPath(); c.rect(nx - nw / 2, ny + nh * 0.32, nw, nh * 0.18); c.clip()
              if (!drawIsoFurniture(c, nest.item.name, nx, ny, nw, nh)) {
                const source = roomArtSize(nest.item.name)
                roomArt(c, nest.item.name, nx, ny, nw / source.w, nh / source.h)
              }
              c.restore()
            }
          }
          const furnSpec = r.spotId && a.body.mode && a.body.mode !== 'walk' && a.body.mode !== 'jump' && a.body.mode !== 'hop'
            ? getFurnitureInteraction(r.spotId)
            : undefined
          if (furnSpec) {
            drawFurnitureInteractionFx(c, furnSpec.fxKind, sx, sy, sScale, r.face, a.clock, a.alpha)
          } else if (a.body.mode === 'selfPlay') {
            if (r.playProp === 'butterfly') {
              drawButterfly(c, sx + r.face * (46 + 14 * r.play) * sScale, sy + (4 - 20 * r.play) * sScale, a.clock)
            } else {
              const bx = sx + r.face * (46 + 16 * r.play) * sScale, by = sy + 48 * sScale
              c.save(); c.translate(bx, by); c.rotate(r.face * r.play * 2.6); itemArt(c, '毛线球', 0, 0, .62 * z); c.restore()
            }
          } else if (a.body.mode === 'nap') {
            const zPhase = (a.clock % 2200) / 2200
            c.save(); c.globalAlpha = a.alpha * (1 - zPhase) * .85
            label(c, 'z', sx + 32 * sScale, sy - 34 * sScale - zPhase * 16, 11, '#96735B', true, 'center')
            label(c, 'Z', sx + 41 * sScale, sy - 46 * sScale - zPhase * 20, 13, '#96735B', true, 'center')
            c.restore()
          }
          if (a.body.mode === 'hop' || a.body.mode === 'jump') {
            sparkle(c, sx - r.face * 36 * sScale, sy - 20 * sScale - r.lift * sScale, 3 + Math.min(4, r.lift / 14), '#E4AA52')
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

    // 底部柔和暖橡木前景微压边
    const fgGrad = c.createLinearGradient(0, h - 22, 0, h)
    fgGrad.addColorStop(0, 'rgba(118,76,46,0)')
    fgGrad.addColorStop(1, 'rgba(118,76,46,.14)')
    c.fillStyle = fgGrad
    c.fillRect(bounds.x, h - 22, bounds.w, 22)

    // 底部清晰柔和的暖粉奶油横向位置滑条指示（提示可左右轻轻滑动微环顾整间猫屋）
    const scrollBounds = this.roomScrollBounds(h)
    const spanX = scrollBounds.maxX - scrollBounds.minX
    if (!this.backpackOpen && !this.quickTrayOpen && !this.guideStep && spanX > 4) {
      const trackW = 132
      const trackH = 5.5
      const trackX = Math.round((390 - trackW) * 0.5)
      const trackY = h - 13
      const ratio = Math.max(0, Math.min(1, (this.roomScrollX - scrollBounds.minX) / spanX))
      const thumbW = Math.max(38, Math.round((390 / scrollBounds.roomW) * trackW))
      const thumbX = trackX + ratio * (trackW - thumbW)
      box(c, trackX, trackY, trackW, trackH, 2.75, 'rgba(92,56,36,.34)', 'rgba(255,248,242,.52)', 0.9)
      box(c, thumbX, trackY + 0.4, thumbW, trackH - 0.8, 2.35, '#F8BBD0', '#FFFDFB', 0.9)
    }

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
      const { x: screenX, y: screenY } = this.worldToScreen(activeActor.x, activeActor.y, h)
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
            // 宽度控制在 214px（含两侧尾翼约 234px），完全避让左侧「装扮」(右缘 66) 与右侧「领养中心」(左缘 322)。
            drawRibbonToast(c, 195, 104, fx.text, 214, now, age)
            c.restore()
            bubbleTopY = 90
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
      const placedCount = Object.values(this.currentFloorDecor()).filter(name => theme.recommended.includes(name)).length
      const filterTotalW = 58 * DECOR_FILTERS.length + 6 * (DECOR_FILTERS.length - 1)
      const badgeW = panel.w - 24 - filterTotalW - 8
      box(c, panel.x + 12, panel.y + 52, badgeW, 26, 13, 'rgba(255,255,255,.82)', '#D2BBE0', 1.2)
      label(c, '本层已摆 ' + placedCount + '/' + theme.recommended.length, panel.x + 12 + badgeW / 2, panel.y + 65.5, 11, '#5D467B', true, 'center', badgeW - 10)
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
    if (item.kind === 'room') roomArt(c, item.name, r.x + r.w / 2, r.y + r.h * 0.44, 0.26)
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
    label(c, step === 3 ? '开始逛猫屋！' : '下一步', next.x + next.w / 2, next.y + 21, 15.5, '#6E3C4A', true, 'center')
  }
}
