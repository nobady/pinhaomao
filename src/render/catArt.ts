import { lookupAtlasWearableAnchor } from '../data/catAnchors'
import { breeds, getFurnitureInteraction, getItemInteraction } from '../data/cats'
import type { Breed, Cat } from '../core/types'
import { drawExtendedItemArt, drawItemInteractionFx, drawStyledCape } from './catItemFx'
import { box, icon, oval, sparkle, type Ctx } from './drawUtils'
import { enamel } from './storybook'

export const CAT_INTERACTION_MS = 2600
export const STATUS_MOTION_MS = 2800
export const motionDuration = (motion?: CatMotion) =>
  motion === 'eat' || motion === 'play'
    ? CAT_INTERACTION_MS
    : motion === 'roll' || motion === 'coax' || motion === 'happy' || motion === 'hungry'
      ? STATUS_MOTION_MS
      : 1050

type Profile = typeof breeds[number]
export type CatMotion = 'pet' | 'eat' | 'play' | 'adopt' | 'equip' | 'roll' | 'coax' | 'happy' | 'hungry'
export type QuadrupedMode = 'walk' | 'hop' | 'jump' | 'selfPlay' | 'perch' | 'nap' | 'idle' | 'climb' | 'drink' | 'eat' | 'run' | 'peek' | 'stargaze' | 'relax' | 'roll'
export type CatAnimAction =
  | 'idle' | 'sit' | 'sleep' | 'eat'
  | 'happy' | 'drink' | 'meow' | 'purr'
  | 'walk' | 'play' | 'climb' | 'roll'

const SPRITE_CELL = 160
const ANIM_COLS = 8
const ANIM_ROWS = 7
const ANIM_FOOT_BASELINE = 0.9

export const CAT_ANIM_LAYOUT: Readonly<Record<CatAnimAction, { start: number; frames: number; fps: number }>> = {
  idle:  { start: 0,  frames: 4, fps: 4.2 },
  sit:   { start: 4,  frames: 4, fps: 3.2 },
  sleep: { start: 8,  frames: 4, fps: 2.0 },
  eat:   { start: 12, frames: 4, fps: 5.5 },
  happy: { start: 16, frames: 4, fps: 6.2 },
  drink: { start: 20, frames: 4, fps: 5.2 },
  meow:  { start: 24, frames: 4, fps: 5.5 },
  purr:  { start: 28, frames: 4, fps: 4.0 },
  walk:  { start: 32, frames: 6, fps: 9.0 },
  play:  { start: 38, frames: 6, fps: 8.0 },
  climb: { start: 44, frames: 6, fps: 8.5 },
  roll:  { start: 50, frames: 6, fps: 5.6 }
}

const catSprites = new Map<Breed, HTMLImageElement>()
const catAnimSprites = new Map<Breed, HTMLImageElement>()
const catOutfitSkins = new Map<string, HTMLImageElement>()
const loadingOutfitSkins = new Set<string>()
const failedOutfitSkins = new Set<string>()

export type OutfitBakedSlot = 'hat' | 'cape' | 'neck'
export interface CatOutfitSkinSpec {
  id: string
  breed: Breed
  slot: OutfitBakedSlot
  itemName: string
  path: string
}

const OUTFIT_BREEDS: readonly Breed[] = ['orange', 'ragdoll', 'calico', 'tuxedo', 'siamese', 'silver']

/**
 * 整猫一体绘制的 12 动作（56 帧 8×7）专属换装皮肤表（5 大套装 × 6 品种 = 30 套，共 1,680 帧）：
 * - 草莓披风 6 套放本地 catoutfits 分包（cats/sub/）；
 * - 樱花披肩 / 小蜜蜂背包 / 星空小翅膀 / 日系包脸毛绒兔耳头套 24 套放远端按需加载目录（cats/outfits/），
 *   Web 端直读 public/cats/outfits/，抖音端通过 TT_CDN_BASE_URL 远端按需拉取，严守 20MB 本地总包红线。
 */
export const CAT_OUTFIT_SKINS: ReadonlyArray<CatOutfitSkinSpec> = [
  ...OUTFIT_BREEDS.map(breed => ({
    id: `${breed}-strawberry`, breed, slot: 'cape' as const, itemName: '草莓披风',
    path: `cats/sub/${breed}-outfit-strawberry.png`
  })),
  ...OUTFIT_BREEDS.map(breed => ({
    id: `${breed}-sakura`, breed, slot: 'cape' as const, itemName: '樱花披肩',
    path: `cats/outfits/${breed}-outfit-sakura.png`
  })),
  ...OUTFIT_BREEDS.map(breed => ({
    id: `${breed}-bee`, breed, slot: 'cape' as const, itemName: '小蜜蜂背包',
    path: `cats/outfits/${breed}-outfit-bee.png`
  })),
  ...OUTFIT_BREEDS.map(breed => ({
    id: `${breed}-wings`, breed, slot: 'cape' as const, itemName: '星空小翅膀',
    path: `cats/outfits/${breed}-outfit-wings.png`
  })),
  ...OUTFIT_BREEDS.map(breed => ({
    id: `${breed}-bunny`, breed, slot: 'hat' as const, itemName: '兔耳头套',
    path: `cats/outfits/${breed}-outfit-bunny.png`
  }))
]

export type WearableAtlasId = 'w1' | 'w2' | 'w3' | 'ws'
export const WEARABLE_ATLAS_ASSETS: ReadonlyArray<{ id: WearableAtlasId; path: string }> = [
  { id: 'w1', path: 'cats/sub/wearables-1.png' },
  { id: 'w2', path: 'cats/sub/wearables-2.png' },
  { id: 'w3', path: 'cats/sub/wearable-mats.png' },
  { id: 'ws', path: 'cats/sub/wearables-side.png' }
]
const wearableAtlases = new Map<WearableAtlasId, HTMLImageElement>()

interface WearableFitSpec {
  size: number
  pivotNx: number
  pivotNy: number
  offsetX?: number
  offsetY?: number
  scaleX?: number
  scaleY?: number
  rotOffset?: number
}

interface WearableSpriteSpec {
  atlas: WearableAtlasId
  sideAtlas?: WearableAtlasId
  cellSize: number
  front: readonly [number, number]
  side?: readonly [number, number]
  isBackItem?: boolean
  wearSize?: number
  frontFit?: WearableFitSpec
  sideFit?: WearableFitSpec
}

const WEARABLE_SPRITE_MAP: Readonly<Record<string, WearableSpriteSpec>> = {
  '草帽': {
    atlas: 'w1', sideAtlas: 'ws', cellSize: 160, front: [0, 0], side: [0, 0], wearSize: 52,
    frontFit: { size: 52, pivotNx: 0.52, pivotNy: 0.60, offsetX: 0, offsetY: 0.025, scaleX: 1.02, scaleY: 0.96, rotOffset: 0.04 },
    sideFit:  { size: 52, pivotNx: 0.53, pivotNy: 0.62, offsetX: -0.004, offsetY: 0.036, scaleX: 1.00, scaleY: 0.96, rotOffset: 0.16 }
  },
  '小橘帽': {
    atlas: 'w1', sideAtlas: 'ws', cellSize: 160, front: [1, 0], side: [1, 0], wearSize: 50,
    frontFit: { size: 50, pivotNx: 0.50, pivotNy: 0.68, offsetX: 0, offsetY: 0.028, scaleX: 1.04, scaleY: 0.92, rotOffset: 0.02 },
    sideFit:  { size: 50, pivotNx: 0.52, pivotNy: 0.68, offsetX: -0.004, offsetY: 0.036, scaleX: 1.02, scaleY: 0.92, rotOffset: 0.12 }
  },
  '皇冠发箍': {
    atlas: 'w1', sideAtlas: 'ws', cellSize: 160, front: [2, 0], side: [2, 0], wearSize: 44,
    frontFit: { size: 44, pivotNx: 0.50, pivotNy: 0.66, offsetX: 0, offsetY: 0.018, scaleX: 1.00, scaleY: 0.96, rotOffset: 0 },
    sideFit:  { size: 44, pivotNx: 0.53, pivotNy: 0.68, offsetX: -0.004, offsetY: 0.028, scaleX: 1.00, scaleY: 0.96, rotOffset: 0.18 }
  },
  '贝雷帽': {
    atlas: 'w1', sideAtlas: 'ws', cellSize: 160, front: [0, 1], side: [0, 1], wearSize: 50,
    frontFit: { size: 50, pivotNx: 0.52, pivotNy: 0.64, offsetX: -0.005, offsetY: 0.024, scaleX: 1.02, scaleY: 0.94, rotOffset: 0.08 },
    sideFit:  { size: 50, pivotNx: 0.52, pivotNy: 0.66, offsetX: -0.004, offsetY: 0.034, scaleX: 1.00, scaleY: 0.94, rotOffset: 0.16 }
  },
  '兔耳头套':   { atlas: 'ws', cellSize: 160, front: [2, 2], wearSize: 52 },
  '蝴蝶结': {
    atlas: 'w1', sideAtlas: 'ws', cellSize: 160, front: [2, 1], side: [1, 1], wearSize: 35,
    frontFit: { size: 35, pivotNx: 0.50, pivotNy: 0.42, offsetX: 0, offsetY: 0.006, scaleX: 1.00, scaleY: 0.96, rotOffset: 0 },
    sideFit:  { size: 32, pivotNx: 0.54, pivotNy: 0.42, offsetX: -0.002, offsetY: 0.006, scaleX: 1.00, scaleY: 0.96, rotOffset: 0.06 }
  },
  '小领结': {
    atlas: 'w1', sideAtlas: 'ws', cellSize: 160, front: [0, 2], side: [2, 1], wearSize: 35,
    frontFit: { size: 35, pivotNx: 0.50, pivotNy: 0.43, offsetX: 0, offsetY: 0.006, scaleX: 1.00, scaleY: 0.96, rotOffset: 0 },
    sideFit:  { size: 32, pivotNx: 0.56, pivotNy: 0.43, offsetX: -0.002, offsetY: 0.006, scaleX: 1.00, scaleY: 0.96, rotOffset: 0.06 }
  },
  '项圈': {
    atlas: 'w1', sideAtlas: 'ws', cellSize: 160, front: [1, 2], side: [0, 2], wearSize: 48,
    frontFit: { size: 48, pivotNx: 0.50, pivotNy: 0.50, offsetX: -0.012, offsetY: 0.002, scaleX: 1.04, scaleY: 0.72, rotOffset: 0.04 },
    sideFit:  { size: 51, pivotNx: 0.71, pivotNy: 0.56, offsetX: 0.004, offsetY: 0.004, scaleX: 0.98, scaleY: 0.88, rotOffset: 0 }
  },
  '珍珠丝带': {
    atlas: 'w1', sideAtlas: 'ws', cellSize: 160, front: [2, 2], side: [1, 2], wearSize: 48,
    frontFit: { size: 48, pivotNx: 0.50, pivotNy: 0.49, offsetX: -0.012, offsetY: 0.002, scaleX: 1.06, scaleY: 0.72, rotOffset: 0.04 },
    sideFit:  { size: 51, pivotNx: 0.71, pivotNy: 0.55, offsetX: 0.004, offsetY: 0.004, scaleX: 0.98, scaleY: 0.88, rotOffset: 0 }
  },
  '草莓披风':   { atlas: 'w2', cellSize: 160, front: [0, 0], side: [1, 0], wearSize: 78 },
  '樱花披肩':   { atlas: 'w2', cellSize: 160, front: [2, 0], side: [0, 1], wearSize: 78 },
  '樱花斗篷':   { atlas: 'w2', cellSize: 160, front: [2, 0], side: [0, 1], wearSize: 78 },
  '小蜜蜂背包': { atlas: 'w2', cellSize: 160, front: [1, 1], side: [2, 1], isBackItem: true, wearSize: 50 },
  '小蜜蜂背心': { atlas: 'w2', cellSize: 160, front: [1, 1], side: [2, 1], isBackItem: true, wearSize: 50 },
  '星空小翅膀': { atlas: 'w2', cellSize: 160, front: [0, 2], side: [1, 2], isBackItem: true, wearSize: 58 },
  '星空披风':   { atlas: 'w2', cellSize: 160, front: [0, 2], side: [1, 2], isBackItem: true, wearSize: 58 },
  '软垫':       { atlas: 'w2', cellSize: 160, front: [2, 2], wearSize: 118 },
  '荷包蛋坐垫': { atlas: 'w3', cellSize: 180, front: [0, 0], wearSize: 122 },
  '樱花绒垫':   { atlas: 'w3', cellSize: 180, front: [1, 0], wearSize: 122 }
}

export function setWearableAtlas(img: HTMLImageElement, id: WearableAtlasId) {
  wearableAtlases.set(id, img)
}
export function getWearableAtlas(id: WearableAtlasId): HTMLImageElement | undefined {
  const img = wearableAtlases.get(id)
  if (!img) return undefined
  const w = img.naturalWidth || img.width || 0
  const h = img.naturalHeight || img.height || 0
  // 两款坐垫独立保留原图集的第一行。
  if (id === 'w3') return w === 360 && h === 180 ? img : undefined
  const minDim = 480
  return w >= minDim && h >= minDim && Math.abs(w / h - 1) < 0.08 ? img : undefined
}
export function clearWearableAtlases() {
  wearableAtlases.clear()
}

function drawWatercolorWearable(
  c: Ctx,
  name: string,
  x: number,
  y: number,
  drawSize: number,
  sideFacing = false,
  rot = 0,
  pivotNx = 0.5,
  pivotNy = 0.5,
  scaleX = 1,
  scaleY = 1
): boolean {
  const spec = WEARABLE_SPRITE_MAP[name]
  if (!spec) return false
  const useSide = sideFacing && !!spec.side
  const atlasId = useSide && spec.sideAtlas ? spec.sideAtlas : spec.atlas
  let img = getWearableAtlas(atlasId)
  let [col, row] = useSide && spec.side ? spec.side : spec.front
  if (!img && useSide && spec.sideAtlas) {
    // 侧身图集尚未就绪时安全回退到正面图集
    img = getWearableAtlas(spec.atlas)
    ;[col, row] = spec.front
  }
  if (!img) return false
  c.save()
  c.translate(x, y)
  if (rot) c.rotate(rot)
  if (scaleX !== 1 || scaleY !== 1) c.scale(scaleX, scaleY)
  c.drawImage(
    img,
    col * spec.cellSize,
    row * spec.cellSize,
    spec.cellSize,
    spec.cellSize,
    -drawSize * pivotNx,
    -drawSize * pivotNy,
    drawSize,
    drawSize
  )
  c.restore()
  return true
}

export type ItemAtlasId = 'snacks1' | 'snacks2' | 'toys1' | 'toys2'
export const ITEM_ATLAS_ASSETS: ReadonlyArray<{ id: ItemAtlasId; path: string }> = [
  { id: 'snacks1', path: 'cats/sub/snacks-atlas-1.png' },
  { id: 'snacks2', path: 'cats/sub/snacks-atlas-2.png' },
  { id: 'toys1', path: 'cats/sub/toys-atlas-1.png' },
  { id: 'toys2', path: 'cats/sub/toys-atlas-2.png' }
]
const itemAtlases = new Map<ItemAtlasId, HTMLImageElement>()
const ITEM_ATLAS_CELL = 180
const ITEM_SPRITE_MAP: Readonly<Record<string, { atlas: ItemAtlasId; cell: readonly [number, number] }>> = {
  // 16 种喂食零食水彩图集
  '猫条':       { atlas: 'snacks1', cell: [0, 0] },
  '小鱼干零食': { atlas: 'snacks1', cell: [1, 0] },
  '冻干':       { atlas: 'snacks1', cell: [2, 0] },
  '三文鱼罐头': { atlas: 'snacks1', cell: [0, 1] },
  '金枪鱼慕斯': { atlas: 'snacks1', cell: [1, 1] },
  '羊奶布丁':   { atlas: 'snacks1', cell: [2, 1] },
  '鲜虾肉泥':   { atlas: 'snacks1', cell: [0, 2] },
  '舒芙蕾猫饼': { atlas: 'snacks1', cell: [1, 2] },
  '猫草饼干':   { atlas: 'snacks1', cell: [2, 2] },
  '鸡肉肉松':   { atlas: 'snacks2', cell: [0, 0] },
  '蛋黄脆球':   { atlas: 'snacks2', cell: [1, 0] },
  '奶酪小方':   { atlas: 'snacks2', cell: [2, 0] },
  '木天蓼果':   { atlas: 'snacks2', cell: [0, 1] },
  '草莓酸奶杯': { atlas: 'snacks2', cell: [1, 1] },
  '鲜炖鸡汤':   { atlas: 'snacks2', cell: [2, 1] },
  '猫薄荷糖':   { atlas: 'snacks2', cell: [0, 2] },
  // 16 种逗猫玩具水彩图集
  '毛线球':     { atlas: 'toys1', cell: [0, 0] },
  '逗猫棒':     { atlas: 'toys1', cell: [1, 0] },
  '激光笔':     { atlas: 'toys1', cell: [2, 0] },
  '电动小老鼠': { atlas: 'toys1', cell: [0, 1] },
  '弹簧羽毛球': { atlas: 'toys1', cell: [1, 1] },
  '彩虹纸袋':   { atlas: 'toys1', cell: [2, 1] },
  '铃铛滚球':   { atlas: 'toys1', cell: [0, 2] },
  '会飞小蝴蝶': { atlas: 'toys1', cell: [1, 2] },
  '泡泡机':     { atlas: 'toys1', cell: [2, 2] },
  '猫薄荷鱼':   { atlas: 'toys2', cell: [0, 0] },
  '不倒翁鼠':   { atlas: 'toys2', cell: [1, 0] },
  '摇摆弹簧棒': { atlas: 'toys2', cell: [2, 0] },
  '响纸小团':   { atlas: 'toys2', cell: [0, 1] },
  '木质转盘球': { atlas: 'toys2', cell: [1, 1] },
  '软萌绒球串': { atlas: 'toys2', cell: [2, 1] },
  '音乐八音盒': { atlas: 'toys2', cell: [0, 2] }
}

export function setItemAtlas(img: HTMLImageElement, id: ItemAtlasId) {
  itemAtlases.set(id, img)
}
export function getItemAtlas(id: ItemAtlasId): HTMLImageElement | undefined {
  const img = itemAtlases.get(id)
  if (!img) return undefined
  const w = img.naturalWidth || img.width || 0
  const h = img.naturalHeight || img.height || 0
  return w >= ITEM_ATLAS_CELL * 3 && h >= ITEM_ATLAS_CELL * 3 && Math.abs(w / h - 1) < 0.08 ? img : undefined
}
export function clearItemAtlases() {
  itemAtlases.clear()
}
function drawWatercolorItem(c: Ctx, name: string, x: number, y: number, drawSize: number): boolean {
  const spec = ITEM_SPRITE_MAP[name]
  if (!spec) return false
  const img = getItemAtlas(spec.atlas)
  if (!img) return false
  const [col, row] = spec.cell
  c.save()
  c.translate(x, y)
  c.drawImage(
    img,
    col * ITEM_ATLAS_CELL,
    row * ITEM_ATLAS_CELL,
    ITEM_ATLAS_CELL,
    ITEM_ATLAS_CELL,
    -drawSize / 2,
    -drawSize / 2,
    drawSize,
    drawSize
  )
  c.restore()
  return true
}

export function setCatSprite(breed: Breed, image: HTMLImageElement) {
  catSprites.set(breed, image)
}
export function getCatSprite(breed: Breed): HTMLImageElement | undefined {
  const img = catSprites.get(breed)
  if (!img) return undefined
  const w = img.naturalWidth || img.width || 0
  const h = img.naturalHeight || img.height || 0
  // 真实 4×3 预览与头像精灵图集为 640×480（宽:高 = 4:3）；竖版单测假图安全回退到矢量兜底。
  return w >= SPRITE_CELL * 4 && h >= SPRITE_CELL * 3 && Math.abs(w / h - 4 / 3) < 0.08 ? img : undefined
}
export function setCatAnimSprite(breed: Breed, image: HTMLImageElement) {
  catAnimSprites.set(breed, image)
}
export function getCatAnimSprite(breed: Breed): HTMLImageElement | undefined {
  const img = catAnimSprites.get(breed)
  if (!img) return undefined
  const w = img.naturalWidth || img.width || 0
  const h = img.naturalHeight || img.height || 0
  // 真实 8×7 全 12 动作 56 帧图集为 1280×1120（宽:高 = 8:7）。
  return w >= SPRITE_CELL * ANIM_COLS && h >= SPRITE_CELL * ANIM_ROWS && Math.abs(w / h - ANIM_COLS / ANIM_ROWS) < 0.08
    ? img
    : undefined
}
export function setCatOutfitSkin(id: string, image: HTMLImageElement) {
  loadingOutfitSkins.delete(id)
  failedOutfitSkins.delete(id)
  catOutfitSkins.set(id, image)
}
export function markCatOutfitSkinLoading(id: string) {
  failedOutfitSkins.delete(id)
  loadingOutfitSkins.add(id)
}
export function markCatOutfitSkinFailed(id: string) {
  loadingOutfitSkins.delete(id)
  failedOutfitSkins.add(id)
}
export function isCatOutfitSkinLoading(id: string): boolean {
  return loadingOutfitSkins.has(id)
}
export function findCatOutfitSkinSpec(
  breed: Breed,
  slot: OutfitBakedSlot,
  itemName?: string
): CatOutfitSkinSpec | undefined {
  if (!itemName) return undefined
  return CAT_OUTFIT_SKINS.find(s => s.breed === breed && s.slot === slot && s.itemName === itemName)
}
export function isCatOutfitSlotLoading(
  breed: Breed,
  slot: OutfitBakedSlot,
  itemName?: string
): boolean {
  const spec = findCatOutfitSkinSpec(breed, slot, itemName)
  return !!spec && !getCatOutfitSkin(spec.id) && loadingOutfitSkins.has(spec.id)
}
export function getCatOutfitSkin(id: string): HTMLImageElement | undefined {
  const img = catOutfitSkins.get(id)
  if (!img) return undefined
  const w = img.naturalWidth || img.width || 0
  const h = img.naturalHeight || img.height || 0
  return w >= SPRITE_CELL * ANIM_COLS && h >= SPRITE_CELL * ANIM_ROWS && Math.abs(w / h - ANIM_COLS / ANIM_ROWS) < 0.08
    ? img
    : undefined
}
export function resolveCatOutfitSkin(
  breed: Breed,
  equipped: Cat['equipped']
): { atlas: HTMLImageElement; bakedSlot: OutfitBakedSlot; spec: CatOutfitSkinSpec } | undefined {
  for (const spec of CAT_OUTFIT_SKINS) {
    if (spec.breed !== breed) continue
    if (equipped[spec.slot] !== spec.itemName) continue
    const atlas = getCatOutfitSkin(spec.id)
    if (atlas) return { atlas, bakedSlot: spec.slot, spec }
  }
  return undefined
}
export function clearCatSprites() {
  catSprites.clear()
  catAnimSprites.clear()
  catOutfitSkins.clear()
  loadingOutfitSkins.clear()
  failedOutfitSkins.clear()
  wearableAtlases.clear()
}

function drawSpriteCell(
  c: Ctx,
  img: HTMLImageElement,
  col: number,
  row: number,
  dx: number,
  dy: number,
  dw: number,
  dh: number
) {
  c.drawImage(img, col * SPRITE_CELL, row * SPRITE_CELL, SPRITE_CELL, SPRITE_CELL, dx, dy, dw, dh)
}

const ink = '#63473F'
const cream = '#FFF7E8'
const pinkInner = '#F0AAA4'
const pinkLight = '#FBD1C7'
const nosePink = '#DF8789'

// 同一路径共用柔和墨线与暖系填充，缩到头像或贴纸尺寸仍清晰圆润。
function finish(c: Ctx, color: string | CanvasGradient, width = 1.9) {
  c.closePath()
  if (typeof color !== 'string') {
    // 头像精灵还未加载时，矢量猫也可能紧接在舞台投影后绘制，先清除 Helium 的透明填充状态。
    c.fillStyle = '#FFF9F2'
    c.fill()
  }
  c.fillStyle = color; c.fill()
  c.strokeStyle = ink; c.lineWidth = width; c.stroke()
}
function curve(c: Ctx, x: number, y: number, cx: number, cy: number, endX: number, endY: number, color: string, width = 1.6) {
  c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(cx, cy, endX, endY)
  c.strokeStyle = color; c.lineWidth = width; c.stroke()
}

export function itemArt(c: Ctx, name: string, x: number, y: number, scale = 1) {
  if (drawWatercolorWearable(c, name, x, y, 44 * scale, false)) return
  if (drawWatercolorItem(c, name, x, y, 50 * scale)) return
  c.save(); c.translate(x, y); c.scale(scale, scale); c.lineJoin = 'round'; c.lineCap = 'round'
  switch (name) {
    case '猫条':
      box(c, -7, -16, 14, 30, 2, '#E79A85', ink)
      box(c, -6, -13, 12, 5, 1, cream); icon(c, 'fish', 0, 2, 12, cream)
      curve(c, -4, 10, 0, 11, 4, 10, '#A85B50'); break
    case '小鱼干零食':
      oval(c, -2, 0, 12, 7, '#E7B36E'); icon(c, 'fish', 0, 0, 29, '#97643E'); break
    case '冻干':
      for (const [dx, dy] of [[-7, 3], [5, -5], [6, 7]]) {
        box(c, dx - 5, dy - 5, 11, 10, 3, '#EABB87', '#A67652')
        oval(c, dx - 2, dy - 2, 1.5, 1, '#FFF0CB')
      }
      break
    case '毛线球':
      curve(c, 4, 8, 17, 17, 22, 5, '#B16D77')
      oval(c, 0, 0, 13, 13, '#A96976'); oval(c, -.5, -1, 12, 11.5, '#DF9BA4')
      for (let i = 0; i < 4; i++) curve(c, -11 + i * 3, -3 - i * 2, -4 + i * 3, 0, 3 + i * 2, 10 - i, '#FBE1CB', 1.3)
      curve(c, 2, -11, 11, -7, 11, 2, '#B87683'); break
    case '逗猫棒':
      curve(c, -14, 14, -8, 1, 1, -14, '#9E704F', 3)
      curve(c, 1, -14, 14, -15, 10, -1, '#9F8E79', 1.3)
      oval(c, 10, 2, 4, 7, '#97B7AD'); oval(c, 14, 4, 3, 6, '#E5AC89'); break
    case '蝴蝶结': case '小领结': {
      const color = name === '蝴蝶结' ? '#CB7C81' : '#6A9E95'
      for (const side of [-1, 1]) {
        c.save(); c.scale(side, 1); c.beginPath(); c.moveTo(0, 0)
        c.quadraticCurveTo(18, -15, 16, -4); c.quadraticCurveTo(20, 13, 4, 4); finish(c, color)
        curve(c, 4, 0, 9, -3, 13, -3, '#FFE2C8', 1); c.restore()
      }
      box(c, -4, -4, 8, 9, 3, color, ink); break
    }
    case '项圈':
      curve(c, -17, -4, 0, 8, 17, -4, '#55867B', 5)
      oval(c, 0, 6, 5, 5, '#D4A752'); sparkle(c, -1, 4, 2, cream); break
    case '草帽': case '小橘帽': {
      const straw = name === '草帽'
      oval(c, 0, 4, straw ? 24 : 20, 5, straw ? '#CDA264' : '#C38150')
      c.beginPath(); c.moveTo(-16, 3); c.bezierCurveTo(-16, -18, 12, -20, 16, 3); finish(c, straw ? '#EAC887' : '#EFA358')
      curve(c, -15, 0, 0, 5, 15, 0, straw ? '#98AC86' : '#FFCB7E', 3)
      if (straw) { oval(c, 11, 1, 3.7, 3, '#F6E3CD'); oval(c, 12, 0, 1.3, 1.3, '#CF8B62') }
      else { oval(c, 4, -15, 5.5, 2.5, '#789972'); curve(c, 0, -12, 0, -15, -1, -17, ink) }
      break
    }
    case '草莓披风':
      c.beginPath(); c.moveTo(-11, -10); c.quadraticCurveTo(1, -13, 11, -10)
      c.lineTo(20, 12); c.quadraticCurveTo(0, 23, -20, 12); finish(c, '#C97075')
      for (const [dx, dy] of [[-9, 1], [2, -2], [9, 7], [-4, 11]]) oval(c, dx, dy, 1.2, 2, '#FFE3AB')
      curve(c, -9, -9, 0, -2, 9, -9, '#84A27D', 4); break
    case '软垫':
      oval(c, 0, 3, 22, 10, '#AB7E71'); oval(c, 0, 0, 22, 9, '#D99A93')
      curve(c, -17, 1, 0, 10, 17, 1, '#FFE2C8'); break
    default:
      drawExtendedItemArt(c, name)
      break
  }
  c.restore()
}

// ── 软萌团子猫脸（对标《猫咪后院》/ 暖系绘本大头 Q 版比例） ──
type FaceExpr = 'normal' | 'happy' | 'sleepy' | 'eat'

function mochiHeadPath(c: Ctx, earTilt = 0) {
  // 大而圆润的毛绒绒大福圆脸 + 软萌圆角三角形小耳朵，左右严格对称。
  const et = earTilt * 5
  c.beginPath()
  c.moveTo(-20, -40)
  c.quadraticCurveTo(0, -47, 20, -40)
  // 右耳（柔和圆尖）
  c.bezierCurveTo(30, -52, 41, -60 + et, 45, -54 + et)
  c.bezierCurveTo(50, -47 + et, 50, -31, 47, -18)
  // 蓬松圆嘟嘟右腮帮 + 微微绒毛弧
  c.bezierCurveTo(61, -2, 60, 24, 39, 34)
  c.bezierCurveTo(21, 44, -21, 44, -39, 34)
  // 蓬松圆嘟嘟左腮帮
  c.bezierCurveTo(-60, 24, -61, -2, -47, -18)
  // 左耳（柔和圆尖）
  c.bezierCurveTo(-50, -31, -50, -47 + et, -45, -54 + et)
  c.bezierCurveTo(-41, -60 + et, -30, -52, -20, -40)
  c.closePath()
}

function drawSparklingEye(c: Ctx, ex: number, ey: number, eyeColor: string, expr: FaceExpr, blink: boolean, wScale = 1) {
  if (expr === 'happy') {
    // 被撸开心弯弯笑眼 ^ ^
    curve(c, ex - 9 * wScale, ey + 2, ex, ey - 9, ex + 9 * wScale, ey + 2, '#F4E5CE', 4.6)
    curve(c, ex - 9 * wScale, ey + 2, ex, ey - 9, ex + 9 * wScale, ey + 2, ink, 3)
    return
  }
  if (expr === 'sleepy') {
    // 安心打盹弯弯眯眼 ︶ ︶
    curve(c, ex - 8.5 * wScale, ey - 1, ex, ey + 7, ex + 8.5 * wScale, ey - 1, '#F4E5CE', 4.4)
    curve(c, ex - 8.5 * wScale, ey - 1, ex, ey + 7, ex + 8.5 * wScale, ey - 1, ink, 2.7)
    return
  }
  if (blink) {
    curve(c, ex - 8.5 * wScale, ey + 1, ex, ey - 6, ex + 8.5 * wScale, ey + 1, '#F4E5CE', 4.2)
    curve(c, ex - 8.5 * wScale, ey + 1, ex, ey - 6, ex + 8.5 * wScale, ey + 1, ink, 2.7)
    return
  }
  // 水灵灵超大亮眼：奶油柔边 + 暖深眼眶 + 鲜明品种虹膜 + 下缘柔光 + 深瞳 + 左上大高光 + 右下副高光
  oval(c, ex, ey, 11 * wScale, 12.2, '#F5E7D2')
  oval(c, ex, ey, 9.5 * wScale, 10.8, '#3E3331')
  oval(c, ex, ey + .6, 8 * wScale, 9.2, eyeColor)
  // 下虹膜透亮月牙反光
  oval(c, ex, ey + 4.4, 5.4 * wScale, 3.2, 'rgba(255,252,235,.46)')
  // 水润深瞳孔
  oval(c, ex, ey - .1, 5 * wScale, 6.8, '#322928')
  // 左上大主高光 + 右下小副高光（双眼完全同向对称）
  oval(c, ex - 3.1 * wScale, ey - 3.8, 3.1 * wScale, 3.3, '#FFFFFF')
  oval(c, ex + 2.7 * wScale, ey + 3, 1.45 * wScale, 1.45, '#FFFDF5')
}

function drawMochiHead(
  c: Ctx,
  profile: Profile,
  x: number,
  y: number,
  scale: number,
  now: number,
  expr: FaceExpr,
  turn = 0,
  earTilt = 0
) {
  const { id, coat, patch, eye } = profile
  c.save(); c.translate(x, y); c.scale(scale, scale); c.lineJoin = 'round'; c.lineCap = 'round'

  // 1) 圆润头轮廓 + 柔和搪瓷渐变毛色
  mochiHeadPath(c, earTilt)
  const headBottom = id === 'tuxedo' ? '#433E46' : profile.tint
  finish(c, enamel(c, -52, 98, coat, headBottom), 2.3)

  // 2) 五大品种鲜明面部花色（严格裁剪在圆脸内）
  c.save(); mochiHeadPath(c, earTilt); c.clip()
  const fx = turn * 18 // 3/4 微转脸时花色与五官同步轻移
  if (id === 'siamese') {
    oval(c, fx * .9, 5, 39, 28, patch)
    for (const side of [-1, 1]) oval(c, side * 42, -46, 20, 26, patch)
  } else if (id === 'ragdoll') {
    oval(c, -36 + fx * .4, -38, 33, 42, patch)
    oval(c, 36 + fx * .4, -38, 33, 42, patch)
    // 标志性倒 V 奶白面罩
    c.beginPath(); c.moveTo(fx, -14); c.lineTo(fx - 36, 44); c.lineTo(fx + 36, 44); c.closePath()
    c.fillStyle = coat; c.fill()
  } else if (id === 'calico') {
    oval(c, -38 + fx * .3, -38, 34, 34, patch)
    oval(c, 38 + fx * .3, -38, 33, 33, '#544C52')
    oval(c, -48, 12, 18, 14, 'rgba(206,137,89,.52)')
  } else if (id === 'orange') {
    // 经典大橘额头虎斑 M 纹 + 双颊软萌小斑纹
    for (const side of [-1, 1]) {
      curve(c, fx + side * 12, -46, fx + side * 11, -34, fx + side * 6, -27, patch, 4.8)
      curve(c, side * 55, 2, side * 46, 6, side * 38, 6, patch, 3.8)
      curve(c, side * 54, 13, side * 46, 16, side * 40, 15, patch, 3.1)
    }
    curve(c, fx, -47, fx, -36, fx, -29, patch, 4.5)
    oval(c, fx, 24, 28, 18, cream)
  } else if (id === 'silver') {
    // 银渐层额头浅灰小虎斑 + 烟灰耳尖与柔软面颊
    for (const side of [-1, 1]) {
      curve(c, fx + side * 12, -45, fx + side * 10, -34, fx + side * 6, -28, 'rgba(128,136,145,.55)', 3.6)
      oval(c, side * 42, -47, 15, 18, patch)
    }
    curve(c, fx, -46, fx, -36, fx, -30, 'rgba(128,136,145,.55)', 3.4)
    oval(c, fx, 22, 30, 19, '#F7F8FA')
  } else {
    // 奶牛猫对称倒 V 雪白口鼻下巴
    c.beginPath(); c.moveTo(fx - 35, 42); c.bezierCurveTo(fx - 31, 12, fx - 8, 14, fx, -14)
    c.bezierCurveTo(fx + 8, 14, fx + 31, 12, fx + 35, 42); c.closePath()
    c.fillStyle = cream; c.fill()
  }
  // 头顶柔和日光高光，增强毛茸茸立体感
  oval(c, -10 + fx * .3, -29, 20, 8, 'rgba(255,254,245,.20)')
  c.restore()

  // 3) 暖粉柔软内耳 + 耳毛小高光
  for (const side of [-1, 1]) {
    c.save(); c.scale(side, 1)
    c.beginPath()
    c.moveTo(27, -37)
    c.quadraticCurveTo(37, -51 + earTilt * 5, 41, -48 + earTilt * 5)
    c.quadraticCurveTo(44, -40 + earTilt * 4, 41, -26)
    c.closePath(); c.fillStyle = pinkInner; c.fill()
    curve(c, 30, -36, 36, -40 + earTilt * 3, 39, -44 + earTilt * 4, pinkLight, 1.7)
    c.restore()
  }

  // 4) 柔和蜜桃腮红 + 精致小胡须
  const blushR = expr === 'happy' || expr === 'sleepy' ? 10.5 : 8.2
  const blushH = expr === 'happy' || expr === 'sleepy' ? 5.6 : 4.2
  const blushAlpha = expr === 'happy' || expr === 'sleepy' ? '.58' : '.44'
  const blushColor = `rgba(242,146,142,${blushAlpha})`
  oval(c, fx - 33, 14, blushR, blushH, blushColor)
  oval(c, fx + 33 * (1 - Math.abs(turn) * .35), 14, blushR * (1 - Math.abs(turn) * .18), blushH, blushColor)

  const whisker = id === 'tuxedo' ? '#DDD0C4' : '#9E7F70'
  for (let i = 0; i < 2; i++) {
    curve(c, fx - 35, 13 + i * 5, fx - 49, 11 + i * 6, fx - 59, 9 + i * 8, whisker, 1.25)
    curve(c, fx + 35, 13 + i * 5, fx + 49, 11 + i * 6, fx + 59, 9 + i * 8, whisker, 1.25)
  }

  // 5) 水灵灵大眼睛（3/4 微侧视时两眼依然圆大对称超萌！）
  const blink = now % 4100 < 145
  const ey = 0
  const leftEx = fx - 21.5
  const rightEx = fx + 21.5 * (1 - Math.abs(turn) * .18)
  drawSparklingEye(c, leftEx, ey, eye, expr, blink, 1)
  drawSparklingEye(c, rightEx, ey, eye, expr, blink, 1 - Math.abs(turn) * .1)

  // 6) 软糯奶油小肉嘴包 + 粉嫩迷你三角鼻 + ω 甜笑小嘴
  oval(c, fx - 7, 15.5, 9.5, 6.8, cream)
  oval(c, fx + 7, 15.5, 9.5, 6.8, cream)
  c.beginPath()
  c.moveTo(fx - 4.8, 10)
  c.quadraticCurveTo(fx, 7.6, fx + 4.8, 10)
  c.quadraticCurveTo(fx, 16.2, fx - 4.8, 10)
  finish(c, nosePink, 1.1)
  oval(c, fx - 1.2, 10.6, 1.2, .8, '#FFE5E4')

  if (expr === 'eat') {
    oval(c, fx, 19.5, 5.2, 2.8 + 2.3 * Math.abs(Math.sin(now / 70)), '#AE6669')
    oval(c, fx, 21.2, 3.2, 1.4, '#E89698')
  }
  curve(c, fx, 14.5, fx - 1.5, 21.5, fx - 7.5, 19.2, ink, 1.7)
  curve(c, fx, 14.5, fx + 1.5, 21.5, fx + 7.5, 19.2, ink, 1.7)

  c.restore()
}

// 领养卡固定使用主包第一格完整坐姿，不受分包动画加载进度或猫咪当前动作影响。
export function drawBreedPortrait(c: Ctx, profile: Profile, x: number, y: number, size: number, now: number) {
  const sprite = getCatSprite(profile.id)
  if (sprite) {
    // 坐姿帧上方留白比下方多约 16 个源像素，向上补半个差值以对齐视觉中心。
    drawSpriteCell(c, sprite, 0, 0, x - size / 2, y - size * .55, size, size)
  } else {
    // 主包图片尚在解码时也画全身，沿用猫屋的坐姿与脚底阴影。
    drawCat(c, profile, {}, x, y, size / 188, now)
  }
}

export function catFace(
  c: Ctx,
  profile: Profile,
  x: number,
  y: number,
  scale: number,
  now: number,
  motion?: CatMotion,
  exprOverride?: 'happy' | 'sleepy' | 'sparkle'
) {
  const sprite = getCatSprite(profile.id)
  if (sprite) {
    const col = exprOverride === 'happy' || motion === 'pet' || motion === 'eat' || motion === 'coax' || motion === 'happy' || motion === 'roll'
      ? 0
      : exprOverride === 'sleepy' || motion === 'hungry'
        ? 1
        : 2
    const size = 128 * scale
    c.save()
    c.translate(x, y)
    drawSpriteCell(c, sprite, col, 2, -size / 2, -size / 2, size, size)
    c.restore()
    return
  }
  const expr: FaceExpr = exprOverride === 'sleepy' || motion === 'hungry'
    ? 'sleepy'
    : exprOverride === 'happy' || motion === 'pet' || motion === 'coax' || motion === 'happy' || motion === 'roll'
      ? 'happy'
      : motion === 'eat'
        ? 'eat'
        : 'normal'
  drawMochiHead(c, profile, x, y, scale, now, expr, 0, 0)
}

export interface BodyPose {
  face: number
  stride: number
  squash: number
  lift: number
  mode?: QuadrupedMode
  travelDepth?: number
  stridePhase?: number
  hopPhase?: number
  play?: number
  spotId?: string
  spotProgress?: number
}

export function isQuadrupedPose(motion?: CatMotion, roam?: BodyPose): boolean {
  return !motion && (
    roam?.mode === 'walk' ||
    roam?.mode === 'hop' ||
    roam?.mode === 'jump' ||
    roam?.mode === 'selfPlay' ||
    roam?.mode === 'climb' ||
    roam?.mode === 'drink' ||
    roam?.mode === 'eat' ||
    roam?.mode === 'run' ||
    roam?.mode === 'peek' ||
    roam?.mode === 'stargaze' ||
    roam?.mode === 'roll'
  )
}

export interface WearableFrameAnchor {
  // 归一化单格坐标 (0..1)：严格对准每帧猫咪真实的脖颈、头顶耳间、肩背位置并随动作逐帧摆动
  neck: readonly [number, number, number]
  hat: readonly [number, number, number]
  cape: readonly [number, number, number]
  hide?: boolean
}

const ANCHOR_IDLE: readonly WearableFrameAnchor[] = [
  { neck: [0.640, 0.605, 0.00], hat: [0.640, 0.250, 0.00], cape: [0.46, 0.56, 0.00] },
  { neck: [0.640, 0.605, 0.00], hat: [0.640, 0.250, 0.00], cape: [0.46, 0.55, 0.00] },
  { neck: [0.640, 0.605, 0.00], hat: [0.640, 0.250, 0.00], cape: [0.46, 0.55, 0.00] },
  { neck: [0.640, 0.605, 0.00], hat: [0.640, 0.250, 0.00], cape: [0.46, 0.56, 0.00] }
]
const ANCHOR_SIT: readonly WearableFrameAnchor[] = [
  { neck: [0.630, 0.602, 0.00], hat: [0.630, 0.250, 0.00], cape: [0.54, 0.63, 0.00] },
  { neck: [0.630, 0.602, 0.00], hat: [0.630, 0.250, 0.00], cape: [0.54, 0.62, 0.00] },
  { neck: [0.630, 0.602, 0.00], hat: [0.630, 0.250, 0.00], cape: [0.54, 0.63, 0.00] },
  { neck: [0.630, 0.602, 0.00], hat: [0.630, 0.250, 0.00], cape: [0.54, 0.63, 0.00] }
]
const ANCHOR_SLEEP: readonly WearableFrameAnchor[] = [
  { neck: [0.63, 0.72, 0], hat: [0.63, 0.39, 0.04], cape: [0.46, 0.60, 0], hide: true },
  { neck: [0.63, 0.71, 0], hat: [0.63, 0.38, 0.04], cape: [0.46, 0.59, 0], hide: true },
  { neck: [0.63, 0.70, 0], hat: [0.63, 0.37, 0.04], cape: [0.46, 0.58, 0], hide: true },
  { neck: [0.63, 0.72, 0], hat: [0.63, 0.39, 0.04], cape: [0.46, 0.60, 0], hide: true }
]
const ANCHOR_EAT: readonly WearableFrameAnchor[] = [
  { neck: [0.628, 0.688, 0.10],  hat: [0.705, 0.375, 0.18],  cape: [0.46, 0.59, 0.08] },
  { neck: [0.652, 0.632, 0.02],  hat: [0.680, 0.305, 0.06],  cape: [0.46, 0.55, 0.02] },
  { neck: [0.635, 0.678, 0.08],  hat: [0.700, 0.365, 0.15],  cape: [0.46, 0.57, 0.06] },
  { neck: [0.655, 0.618, -0.02], hat: [0.680, 0.275, -0.04], cape: [0.46, 0.54, -0.02] }
]
const ANCHOR_HAPPY: readonly WearableFrameAnchor[] = [
  { neck: [0.640, 0.638, 0.02],  hat: [0.620, 0.310, 0.02],  cape: [0.52, 0.65, 0.00] },
  { neck: [0.622, 0.552, -0.04], hat: [0.595, 0.195, -0.05], cape: [0.51, 0.54, -0.06] },
  { neck: [0.625, 0.542, 0.03],  hat: [0.600, 0.185, 0.04],  cape: [0.52, 0.52, 0.05] },
  { neck: [0.635, 0.612, 0.00],  hat: [0.615, 0.275, 0.00],  cape: [0.52, 0.62, 0.00] }
]
const ANCHOR_DRINK: readonly WearableFrameAnchor[] = [
  { neck: [0.622, 0.678, 0.10],  hat: [0.695, 0.325, 0.14],  cape: [0.46, 0.55, 0.06] },
  { neck: [0.618, 0.692, 0.12],  hat: [0.700, 0.345, 0.18],  cape: [0.46, 0.56, 0.09] },
  { neck: [0.622, 0.678, 0.10],  hat: [0.695, 0.325, 0.14],  cape: [0.46, 0.55, 0.06] },
  { neck: [0.648, 0.635, -0.02], hat: [0.685, 0.285, -0.05], cape: [0.47, 0.54, -0.04] }
]
const ANCHOR_MEOW: readonly WearableFrameAnchor[] = [
  { neck: [0.638, 0.605, 0.00], hat: [0.638, 0.255, 0.00], cape: [0.46, 0.57, 0.00] },
  { neck: [0.638, 0.605, 0.00], hat: [0.638, 0.255, 0.00], cape: [0.46, 0.55, 0.00] },
  { neck: [0.638, 0.605, 0.00], hat: [0.638, 0.255, 0.00], cape: [0.46, 0.55, 0.00] },
  { neck: [0.638, 0.605, 0.00], hat: [0.638, 0.255, 0.00], cape: [0.46, 0.57, 0.00] }
]
const ANCHOR_PURR: readonly WearableFrameAnchor[] = [
  { neck: [0.632, 0.612, 0.00], hat: [0.632, 0.262, 0.00], cape: [0.54, 0.66, 0.00] },
  { neck: [0.632, 0.612, 0.00], hat: [0.632, 0.262, 0.00], cape: [0.54, 0.64, 0.00] },
  { neck: [0.632, 0.612, 0.00], hat: [0.632, 0.262, 0.00], cape: [0.54, 0.66, 0.00] },
  { neck: [0.632, 0.612, 0.00], hat: [0.632, 0.262, 0.00], cape: [0.54, 0.65, 0.00] }
]
const ANCHOR_WALK: readonly WearableFrameAnchor[] = [
  // 行走 6 帧头位保持平稳锁死，消除多余上下晃动（逐图集精确坐标由 catAnchors.ts 提供）
  { neck: [0.684, 0.603, 0.00], hat: [0.680, 0.260, 0.00], cape: [0.46, 0.635, 0.00] },
  { neck: [0.684, 0.603, 0.00], hat: [0.680, 0.260, 0.00], cape: [0.46, 0.630, 0.00] },
  { neck: [0.684, 0.603, 0.00], hat: [0.680, 0.260, 0.00], cape: [0.46, 0.628, 0.00] },
  { neck: [0.684, 0.603, 0.00], hat: [0.680, 0.260, 0.00], cape: [0.46, 0.632, 0.00] },
  { neck: [0.684, 0.603, 0.00], hat: [0.680, 0.260, 0.00], cape: [0.46, 0.635, 0.00] },
  { neck: [0.684, 0.603, 0.00], hat: [0.680, 0.260, 0.00], cape: [0.46, 0.630, 0.00] }
]
const ANCHOR_PLAY: readonly WearableFrameAnchor[] = [
  { neck: [0.632, 0.700, 0.08],  hat: [0.675, 0.375, 0.10],  cape: [0.42, 0.66, 0.08] },
  { neck: [0.638, 0.622, -0.02], hat: [0.640, 0.295, -0.04], cape: [0.45, 0.61, -0.03] },
  { neck: [0.628, 0.585, -0.05], hat: [0.635, 0.265, -0.08], cape: [0.43, 0.59, -0.10] },
  { neck: [0.645, 0.558, -0.05], hat: [0.655, 0.240, -0.10], cape: [0.42, 0.57, -0.12] },
  { neck: [0.642, 0.632, 0.03],  hat: [0.665, 0.305, 0.04],  cape: [0.44, 0.63, 0.04] },
  { neck: [0.632, 0.696, 0.07],  hat: [0.680, 0.375, 0.10],  cape: [0.42, 0.66, 0.08] }
]
const ANCHOR_CLIMB: readonly WearableFrameAnchor[] = [
  { neck: [0.645, 0.628, -0.02], hat: [0.635, 0.315, -0.04], cape: [0.46, 0.62, -0.04] },
  { neck: [0.642, 0.548, -0.06], hat: [0.625, 0.235, -0.14], cape: [0.46, 0.54, -0.18] },
  { neck: [0.660, 0.550, -0.04], hat: [0.635, 0.210, -0.16], cape: [0.46, 0.53, -0.20] },
  { neck: [0.648, 0.555, -0.05], hat: [0.635, 0.255, -0.10], cape: [0.46, 0.56, -0.14] },
  { neck: [0.648, 0.548, -0.04], hat: [0.630, 0.245, -0.06], cape: [0.46, 0.54, -0.08] },
  { neck: [0.652, 0.592, 0.00],  hat: [0.655, 0.275, 0.00],  cape: [0.46, 0.56, 0.00] }
]
const ANCHOR_ROLL: readonly WearableFrameAnchor[] = [
  { neck: [0.66, 0.68, 0], hat: [0.65, 0.34, 0], cape: [0.44, 0.62, 0], hide: true },
  { neck: [0.62, 0.60, 0], hat: [0.62, 0.30, 0], cape: [0.48, 0.62, 0], hide: true },
  { neck: [0.56, 0.58, 0], hat: [0.56, 0.29, 0], cape: [0.48, 0.65, 0], hide: true },
  { neck: [0.62, 0.66, 0], hat: [0.62, 0.35, 0], cape: [0.46, 0.64, 0], hide: true },
  { neck: [0.66, 0.62, 0], hat: [0.66, 0.28, 0], cape: [0.44, 0.58, 0], hide: true },
  { neck: [0.66, 0.57, 0], hat: [0.66, 0.23, 0], cape: [0.45, 0.54, 0], hide: true }
]

export const ANIM_WEARABLE_ANCHORS: Readonly<Record<CatAnimAction, readonly WearableFrameAnchor[]>> = {
  idle: ANCHOR_IDLE,
  sit: ANCHOR_SIT,
  sleep: ANCHOR_SLEEP,
  eat: ANCHOR_EAT,
  happy: ANCHOR_HAPPY,
  drink: ANCHOR_DRINK,
  meow: ANCHOR_MEOW,
  purr: ANCHOR_PURR,
  walk: ANCHOR_WALK,
  play: ANCHOR_PLAY,
  climb: ANCHOR_CLIMB,
  roll: ANCHOR_ROLL
}

const ANIM_ACTION_ORDER: readonly CatAnimAction[] = [
  'idle', 'sit', 'sleep', 'eat', 'happy', 'drink', 'meow', 'purr', 'walk', 'play', 'climb', 'roll'
]

function slotToAnimFrame(slot: number): { action: CatAnimAction; frame: number; sideFacing: boolean } {
  const clamped = Math.max(0, Math.min(55, Math.floor(slot)))
  for (const action of ANIM_ACTION_ORDER) {
    const spec = CAT_ANIM_LAYOUT[action]
    if (clamped >= spec.start && clamped < spec.start + spec.frames) {
      const sideFacing = action === 'walk' || action === 'eat' || action === 'drink' || action === 'play' || action === 'climb' || action === 'roll'
      return { action, frame: clamped - spec.start, sideFacing }
    }
  }
  return { action: 'sit', frame: 0, sideFacing: false }
}

export function resolveCatAnimFrame(
  now: number,
  motion?: CatMotion,
  age = 0,
  roam?: BodyPose,
  item = ''
): { action: CatAnimAction; frame: number; sideFacing: boolean } {
  const pickLoop = (action: CatAnimAction, speed = 1): { action: CatAnimAction; frame: number; sideFacing: boolean } => {
    const spec = CAT_ANIM_LAYOUT[action]
    const idx = now <= 0 ? 0 : Math.floor((now * 0.001) * spec.fps * speed) % spec.frames
    const sideFacing = action === 'walk' || action === 'eat' || action === 'drink' || action === 'play' || action === 'climb' || action === 'roll'
    return { action, frame: (idx + spec.frames) % spec.frames, sideFacing }
  }

  // 1) 玩家主动互动优先呈现对应的专属动作（32 种零食/玩具各有独立两段式演出！）
  if (motion === 'pet') {
    return age < 420 ? pickLoop('meow', 1.15) : pickLoop('purr', 1.05)
  }
  if (motion === 'eat' || motion === 'play') {
    const fx = item ? getItemInteraction(item) : undefined
    if (fx) {
      const action = age < CAT_INTERACTION_MS * 0.62 ? fx.primaryAction : fx.finishAction
      return pickLoop(action, motion === 'play' ? 1.12 : 1.04)
    }
    return motion === 'eat' ? pickLoop('eat', 1.1) : pickLoop('play', 1.05)
  }
  if (motion === 'adopt' || motion === 'equip') return pickLoop('happy', 1.0)
  if (motion === 'roll') return pickLoop('roll', 0.96)
  if (motion === 'coax') return age < 480 ? pickLoop('meow', 1.05) : pickLoop('purr', 0.95)
  if (motion === 'happy') return pickLoop('happy', 1.08)
  if (motion === 'hungry') return pickLoop('sleep', 0.85)

  // 2) 房间自主漫游、爬梯与家具点位交互（全部 12 个动作完整覆盖）
  const mode = roam?.mode
  if (mode === 'walk' || mode === 'run') {
    const spec = CAT_ANIM_LAYOUT.walk
    const phase = roam?.stridePhase ?? 0
    // 6 帧步态与水平位移/跑轮相位严格绑定，彻底消除滑步。
    const step = ((Math.floor(phase / (Math.PI / 3)) % spec.frames) + spec.frames) % spec.frames
    return { action: 'walk', frame: step, sideFacing: true }
  }
  if (mode === 'climb') {
    const spec = CAT_ANIM_LAYOUT.climb
    const phase = roam?.stridePhase ?? 0
    const step = ((Math.floor(phase / (Math.PI / 3)) % spec.frames) + spec.frames) % spec.frames
    return { action: 'climb', frame: step, sideFacing: true }
  }
  if (mode === 'jump' || mode === 'hop') {
    const spec = CAT_ANIM_LAYOUT.climb
    const hop = Math.max(0, Math.min(0.999, roam?.hopPhase ?? 0))
    return { action: 'climb', frame: Math.floor(hop * spec.frames), sideFacing: true }
  }
  // 2.5) 28 件猫屋家具猫咪专属逐帧动作（精准编排 56 帧中的独立动作序列，家具不动、全靠猫咪演绎）
  const furnFx = roam?.spotId && mode ? getFurnitureInteraction(roam.spotId) : undefined
  if (furnFx) {
    const fp = Math.max(0, Math.min(1, roam?.spotProgress ?? 0))
    const seq = fp < 0.58 ? furnFx.primaryFrames : furnFx.finishFrames
    const idx = now <= 0 ? 0 : Math.floor((now * 0.001) * furnFx.fps) % seq.length
    return slotToAnimFrame(seq[(idx + seq.length) % seq.length])
  }
  if (mode === 'selfPlay' || mode === 'peek') return pickLoop('play', mode === 'peek' ? 0.9 : 1.0)
  if (mode === 'roll') return pickLoop('roll', 0.92)
  if (mode === 'drink') return pickLoop('drink', 0.95)
  if (mode === 'eat') return pickLoop('eat', 0.95)
  if (mode === 'nap') return pickLoop('sleep', 1.0)
  if (mode === 'relax') return pickLoop('purr', 0.85)
  if (mode === 'stargaze') return pickLoop('happy', 0.72)
  if (mode === 'perch') return pickLoop('sit', 0.85)
  if (mode === 'idle') return pickLoop('idle', 0.85)
  // 无漫游参数时（例如领养预览 / 静态展示）默认呈现端坐呼吸动画
  return pickLoop('sit', 0.85)
}

function isLoafPose(motion?: CatMotion, roam?: BodyPose): boolean {
  return motion === 'hungry' || (!motion && (roam?.mode === 'perch' || roam?.mode === 'nap' || roam?.mode === 'relax'))
}

// 绘制和命中共用身体变换；扑球、蹦跳或跳上窗台时触区精确跟随猫身。
export function catBodyPose(now: number, motion?: CatMotion, age = 0, roam?: BodyPose, item = '') {
  const dur = motionDuration(motion)
  const p = Math.min(1, Math.max(0, age / dur))
  const wave = Math.sin(p * Math.PI)
  const fx = (motion === 'eat' || motion === 'play') && item ? getItemInteraction(item) : undefined
  const breath = Math.sin(now / (roam?.mode === 'nap' ? 1120 : 830)) * (roam?.mode === 'nap' ? .022 : .017)
  const squash = roam?.squash ?? 0
  const quad = isQuadrupedPose(motion, roam)

  let dx = 0
  let motionLift = 0
  let extraSquash = 0
  let rot = 0
  let faceSign = quad ? (roam?.face ?? 1) : 1

  const furnFx = !motion && roam?.spotId && roam.mode &&
    roam.mode !== 'walk' && roam.mode !== 'jump' && roam.mode !== 'hop' && roam.mode !== 'climb'
    ? getFurnitureInteraction(roam.spotId)
    : undefined

  if (fx) {
    if (fx.moveStyle === 'dash') {
      const dashWave = Math.sin(p * Math.PI * 3)
      dx = dashWave * 28
      faceSign = Math.cos(p * Math.PI * 3) >= 0 ? 1 : -1
      motionLift = Math.abs(Math.sin(p * Math.PI * 6)) * 10
    } else if (fx.moveStyle === 'leap') {
      dx = Math.sin(p * Math.PI * 2) * 14
      motionLift = Math.abs(Math.sin(p * Math.PI * 3)) * 28
    } else if (fx.moveStyle === 'hop') {
      dx = motion === 'play' ? Math.sin(p * Math.PI * 2) * 10 : 0
      motionLift = Math.abs(Math.sin(p * Math.PI * 3)) * 16
    } else if (fx.moveStyle === 'sway') {
      dx = Math.sin(p * Math.PI * 4) * 5
    }
  } else if (furnFx) {
    const dir = (roam?.face ?? 1) >= 0 ? 1 : -1
    const fp = Math.max(0, Math.min(1, roam?.spotProgress ?? 0))
    faceSign = dir
    switch (furnFx.choreography) {
      case 'scratch': {
        // 直立扒柱磨爪（前半段仰身高频抓挠，后半段压低舒展大懒腰）
        if (fp < 0.58) {
          const w = Math.abs(Math.sin(now / 72))
          dx = Math.sin(now / 58) * 2.2
          motionLift = 6 + w * 9
          extraSquash = -0.06 - w * 0.05
          rot = -0.32 - w * 0.06
        } else {
          const st = Math.sin(now / 280)
          extraSquash = 0.05 + st * 0.03
          rot = 0.14
        }
        break
      }
      case 'batHigh': {
        // 蓄力后纵身向上高拍悬挂毛球/流苏/藤蔓
        const leap = Math.max(0, Math.sin(now / 210))
        dx = Math.sin(now / 260) * 7
        motionLift = leap * leap * 30
        extraSquash = leap > 0.45 ? -0.06 : 0.05
        rot = leap > 0.35 ? -0.26 * leap : 0.08
        break
      }
      case 'pounce': {
        // 面向玩具做蓄力前扑再退回，保持在玩具一侧不踏上玩具本体
        const pounce = Math.max(0, Math.sin(now / 220))
        dx = dir * (pounce * 14 - 4)
        motionLift = Math.sin(pounce * Math.PI) * 14
        rot = pounce > 0.3 ? 0.14 * pounce : -0.06
        break
      }
      case 'tunnelDash': {
        // 压低身躯从隧道口向外探出再缩回
        const peek = (Math.sin(now / 340) + 1) * 0.5
        dx = dir * peek * 12
        motionLift = Math.sin(peek * Math.PI) * 4
        extraSquash = 0.07
        rot = peek * 0.10
        break
      }
      case 'wallHop': {
        // 在壁挂跳台间轻盈左右凌空连跳
        const hop = Math.abs(Math.sin(now / 230))
        dx = Math.sin(now / 460) * 14
        motionLift = hop * 18
        rot = -0.14 * hop
        break
      }
      case 'sweep': {
        // 站在扫帚前开阔地板左右轻捷横跳拍打（小幅位移不叠回后排家具）
        const sw = Math.sin(now / 195)
        dx = sw * 10
        motionLift = Math.abs(Math.sin(now / 130)) * 10
        rot = sw * 0.16
        break
      }
      case 'dig': {
        // 低头前倾快节奏刨猫砂
        const dig = Math.sin(now / 88)
        dx = dig * 5
        motionLift = Math.abs(dig) * 4.5
        extraSquash = dig * 0.05
        rot = 0.20 + dig * 0.09
        break
      }
      case 'tiptoe': {
        // 踮脚拉长身子向上嗅探货架/扒看木箱
        const stretch = Math.max(0, Math.sin(now / 360))
        motionLift = 3 + stretch * 12
        extraSquash = -0.05 - stretch * 0.06
        rot = -0.24 - stretch * 0.10
        break
      }
      case 'knead': {
        // 门垫上节奏踩奶压爪
        const kn = Math.sin(now / 180)
        dx = Math.sin(now / 360) * 4
        extraSquash = 0.04 + kn * 0.065
        rot = 0.10 + kn * 0.06
        break
      }
      case 'lap': {
        // 低头伸舌轻舔流动饮水
        const dip = Math.max(0, Math.sin(now / 210))
        dx = dir * dip * 4
        extraSquash = dip * 0.055
        rot = 0.18 + dip * 0.10
        break
      }
      case 'chomp': {
        // 埋头欢快咔嚓干饭/啃猫草/偷吃点心
        const ch = Math.sin(now / 155)
        motionLift = Math.abs(ch) * 4.5
        extraSquash = ch * 0.045
        rot = fp < 0.58 ? 0.15 + ch * 0.06 : -0.08 * Math.abs(ch)
        break
      }
      case 'climbPerch': {
        // 高台大王昂首欢呼弹跳
        const hop = Math.max(0, Math.sin(now / 380))
        motionLift = Math.pow(hop, 3) * 14
        rot = -0.14 * hop
        break
      }
      case 'peekGaze': {
        // 昂头前倾凑近望远镜目镜观星
        const peek = Math.max(0, Math.sin(now / 350))
        dx = dir * Math.sin(now / 420) * 5
        motionLift = 3 + Math.pow(peek, 3) * 11
        extraSquash = -0.04 - peek * 0.04
        rot = -0.26 - peek * 0.07
        break
      }
      case 'sniffBloom': {
        // 随花架高低逐层抬头闻花香
        const rise = (Math.sin(now / 480) + 1) * 0.5
        dx = Math.sin(now / 520) * 6
        motionLift = rise * 9
        rot = -0.10 - rise * 0.16
        break
      }
      case 'roll': {
        // 云朵地毯上四爪朝天左右翻滚摇摆
        const rl = Math.sin(now / 260)
        dx = rl * 15
        motionLift = Math.abs(rl) * 5
        rot = rl * 0.22
        break
      }
      case 'hammockSwing': {
        // 吊床中随轻风柔和摇晃打盹
        const sw = Math.sin(now / 920)
        extraSquash = sw * 0.025
        rot = sw * 0.08
        break
      }
      case 'burrow': {
        // 缩进暖窝舒展小拱背
        dx = Math.sin(now / 720) * 2.5
        extraSquash = 0.04
        break
      }
      case 'gazeUp': {
        // 仰头眯眼凝望吊灯
        const bob = Math.sin(now / 540)
        rot = -0.22 - bob * 0.05
        extraSquash = -0.03
        break
      }
      case 'warmBask':
      case 'teaSit':
      case 'curlNap': {
        const sw = Math.sin(now / 680)
        dx = sw * 2.4
        rot = sw * 0.05
        break
      }
    }
  } else if (motion === 'roll') {
    dx = Math.sin(p * Math.PI * 3) * 10
    motionLift = Math.abs(Math.sin(p * Math.PI * 3)) * 5
  } else if (motion === 'coax') {
    dx = Math.sin(p * Math.PI * 4) * 6
    motionLift = Math.abs(Math.sin(p * Math.PI * 2)) * 3
  } else if (motion === 'happy') {
    dx = 0
    motionLift = Math.abs(Math.sin(p * Math.PI * 3)) * 18
  } else if (motion === 'hungry') {
    dx = 0
    motionLift = 0
  } else {
    const bounce = motion === 'play' ? 22 : motion === 'equip' ? 17 : motion === 'pet' ? 13 : 0
    dx = motion === 'play' ? wave * 14 : 0
    motionLift = wave * bounce
  }

  const droop = motion === 'hungry' ? 0.045 : 0
  const totalSquash = squash + extraSquash
  const sx = faceSign * (1 - breath * .35 + totalSquash + droop * 0.6)
  return {
    dx,
    lift: motionLift + (roam?.lift ?? 0),
    sx,
    sy: 1 + breath - totalSquash - droop,
    rot,
    quad
  }
}

export function hitTestCat(dx: number, dy: number, quad: boolean): boolean {
  if (quad) {
    // 3/4 软萌团子走跳姿态：圆嘟嘟大头与云朵身躯紧密合一，触控区跟手不跑偏。
    const head = ((dx - 12) / 56) ** 2 + ((dy + 22) / 52) ** 2 <= 1
    const torso = ((dx + 6) / 56) ** 2 + ((dy - 18) / 48) ** 2 <= 1
    return head || torso
  }
  const head = (dx / 60) ** 2 + ((dy + 24) / 58) ** 2 <= 1
  const torso = (dx / 50) ** 2 + ((dy - 24) / 44) ** 2 <= 1
  return head || torso
}

function pawColor(profile: Profile, far = false): string {
  if (profile.id === 'siamese') return far ? '#5C443D' : profile.patch
  if (profile.id === 'silver') return far ? '#61666E' : profile.patch
  if (profile.id === 'tuxedo') return far ? '#ECE3D3' : cream
  if (profile.id === 'orange') return far ? '#F3E5CE' : cream
  return far ? '#EFE2CE' : cream
}

function drawPawNub(
  c: Ctx,
  x: number,
  y: number,
  rx: number,
  ry: number,
  angle: number,
  fill: string,
  showPad = false,
  far = false
) {
  // 短萌肉肉小爪爪（彻底告别细长棍子腿！）
  c.save(); c.translate(x, y); c.rotate(angle)
  c.beginPath()
  c.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2)
  finish(c, fill, far ? 1.8 : 2.0)
  if (showPad) {
    // 腾空或抬爪时露出粉嫩小肉垫
    oval(c, 1.5, 1, rx * .36, ry * .38, pinkInner)
    oval(c, -2.2, -2.5, 1.8, 1.5, pinkInner)
    oval(c, 1.5, -3.4, 1.8, 1.5, pinkInner)
    oval(c, 5, -2.1, 1.7, 1.4, pinkInner)
  } else if (!far) {
    curve(c, -2.2, 1.4, -2.8, 3.6, -2, 5.2, '#BAA292', 1.1)
    curve(c, 2.4, 1.4, 2, 3.6, 2.8, 5.2, '#BAA292', 1.1)
  }
  c.restore()
}

function drawFluffyTail(
  c: Ctx,
  profile: Profile,
  sx: number, sy: number,
  c1x: number, c1y: number,
  c2x: number, c2y: number,
  ex: number, ey: number,
  width = 14
) {
  const fill = profile.id === 'tuxedo' ? profile.coat : profile.patch
  c.save()
  for (const [color, w] of [[ink, width + 4], [fill, width]] as const) {
    c.beginPath(); c.moveTo(sx, sy); c.bezierCurveTo(c1x, c1y, c2x, c2y, ex, ey)
    c.strokeStyle = color; c.lineWidth = w; c.stroke()
  }
  if (profile.id === 'orange') {
    const mx1 = (sx + c1x + c2x) / 3, my1 = (sy + c1y + c2y) / 3
    const mx2 = (c1x + c2x + ex) / 3, my2 = (c1y + c2y + ey) / 3
    curve(c, mx1 - 3, my1 - 3, mx1, my1, mx1 + 3, my1 + 3, '#A26030', 2.6)
    curve(c, mx2 - 3, my2 - 2, mx2, my2, mx2 + 3, my2 + 2, '#A26030', 2.4)
  } else if (profile.id === 'calico') {
    oval(c, ex, ey, width * .38, width * .38, '#544C52')
  } else if (profile.id === 'tuxedo') {
    oval(c, ex, ey, width * .34, width * .34, cream)
  } else if (profile.id === 'ragdoll') {
    oval(c, ex, ey, width * .36, width * .36, cream)
  }
  c.restore()
}

function drawMochiCape(c: Ctx, flutter: number, x = -2, y = 12, scaleX = 1, scaleY = 1) {
  c.save(); c.translate(x, y); c.scale(scaleX, scaleY)
  c.beginPath()
  c.moveTo(18, -8)
  c.quadraticCurveTo(-4, -14, -32, -4 - flutter * 6)
  c.bezierCurveTo(-42, 10, -34, 27 - flutter * 4, -16, 30 - flutter * 2)
  c.quadraticCurveTo(4, 32, 22, 15)
  finish(c, '#CD7278', 1.9)
  for (const [sx, sy] of [[-21, 9], [-8, 5], [5, 13], [-14, 20], [11, 4]]) {
    oval(c, sx, sy - flutter * 2, 1.5, 2.3, '#FFE3AB')
  }
  // 草莓绿叶领口贴合猫脖颈
  curve(c, 13, -8, 19, 2, 22, 14, '#83A37B', 5)
  oval(c, 16, -4, 4.4, 2.5, '#6F9068')
  oval(c, 20, 4, 4.4, 2.5, '#6F9068')
  c.restore()
}

function drawTorsoMarkings(c: Ctx, profile: Profile, mode: 'move' | 'loaf' | 'sit') {
  if (profile.id === 'orange') {
    if (mode === 'move') {
      for (let i = 0; i < 3; i++) {
        const sx = -24 + i * 14
        curve(c, sx, -4, sx - 2, 8, sx + 2, 19, profile.patch, 4.2 - i * .3)
      }
      oval(c, 0, 44, 28, 13, cream)
    } else if (mode === 'loaf') {
      for (const side of [-1, 1]) {
        curve(c, side * 36, 18, side * 26, 24, side * 19, 24, profile.patch, 4)
        curve(c, side * 40, 32, side * 29, 36, side * 22, 35, profile.patch, 3.6)
      }
      oval(c, 0, 42, 24, 18, cream)
    } else {
      for (let i = 0; i < 3; i++) curve(c, -42, 16 + i * 10, -32, 22 + i * 10, -23, 21 + i * 10, profile.patch, 3.8 - i * .4)
    }
  } else if (profile.id === 'calico') {
    if (mode === 'move') {
      oval(c, -20, 12, 20, 16, profile.patch)
      oval(c, 6, 8, 16, 14, '#544C52')
      oval(c, -34, 34, 15, 13, '#544C52')
    } else {
      oval(c, -36, 26, 19, 22, profile.patch)
      oval(c, 36, 40, 16, 17, '#544C52')
    }
  } else if (profile.id === 'ragdoll') {
    if (mode === 'move') {
      oval(c, -14, 11, 24, 14, 'rgba(169,148,142,.40)')
      oval(c, 16, 30, 18, 16, cream)
    } else {
      oval(c, -34, 32, 12, 18, 'rgba(169,148,142,.38)')
      oval(c, 34, 36, 12, 18, 'rgba(169,148,142,.38)')
    }
  } else if (profile.id === 'tuxedo') {
    if (mode === 'move') {
      oval(c, 22, 31, 15, 16, cream)
      oval(c, -2, 46, 26, 9, cream)
    } else {
      oval(c, 0, 30, 22, 27, cream)
    }
  } else if (profile.id === 'siamese') {
    oval(c, mode === 'move' ? -26 : 0, mode === 'move' ? 22 : 34, 20, 16, 'rgba(112,85,77,.16)')
  } else if (profile.id === 'silver') {
    oval(c, mode === 'move' ? -22 : 0, mode === 'move' ? 18 : 30, 24, 18, 'rgba(128,136,145,.18)')
  }
}

// ── 姿态一：3/4 软糯团子跑跳 / 扑球 / 跃上家具（零棍子腿！） ──
function drawMochiMoveCat(c: Ctx, profile: Profile, equipped: Cat['equipped'], now: number, roam: BodyPose) {
  const mode = roam.mode!
  const phase = roam.stridePhase ?? 0
  const hop = roam.hopPhase ?? 0
  const play = roam.play ?? 0
  const nearPaw = pawColor(profile, false)
  const farPaw = pawColor(profile, true)

  let bodyPitch = 0, bodyDy = 0, stretchX = 1, stretchY = 1
  let headX = 14, headY = -20, headTilt = 0, earTilt = 0
  let tailLift = 0, tailWag = Math.sin(now / 360 + phase * .35) * 9

  // 四只短萌肉肉小爪爪贴合在团子肚皮下沿（y ≈ 53~56）
  let nf = { x: 16, y: 55, a: -.06, pad: false }
  let ff = { x: 26, y: 52, a: .04, pad: false }
  let nh = { x: -24, y: 55, a: .08, pad: false }
  let fh = { x: -13, y: 52, a: -.04, pad: false }

  if (mode === 'walk' || mode === 'run') {
    // 轻快有弹性的「哒哒哒」小碎步 / 跑轮欢快奔跑
    const pA = phase, pB = phase + Math.PI
    const running = mode === 'run'
    const bounce = Math.abs(Math.sin(phase))
    bodyDy = -bounce * (running ? 7 : 4.5)
    bodyPitch = Math.sin(phase * 2) * (running ? .07 : .045) + (running ? .06 : 0)
    stretchX = 1 + (bounce - .5) * (running ? .08 : .04)
    stretchY = 1 - (bounce - .5) * (running ? .08 : .05)
    headY = -20 - bounce * (running ? 4 : 2.5)
    headTilt = Math.sin(phase) * .06

    const trot = (ph: number, bx: number, by: number, front: boolean) => {
      const swing = Math.sin(ph) * (running ? 11.5 : 8.5)
      const lift = Math.max(0, Math.cos(ph)) * (running ? 11 : 8.2)
      return {
        x: bx + swing,
        y: by - lift,
        a: (front ? -.18 : .18) * Math.max(0, Math.cos(ph)),
        pad: lift > 5.2
      }
    }
    nf = trot(pA, 15, 55, true)
    fh = trot(pA + .2, -13, 52, false)
    ff = trot(pB, 25, 52, true)
    nh = trot(pB + .2, -24, 55, false)
  } else if (mode === 'drink' || mode === 'eat') {
    // 低头凑近饮水机/食盆轻舔喝水或开心干饭！
    const lap = Math.max(0, Math.sin(now / (mode === 'drink' ? 145 : 115)))
    bodyDy = 6 + lap * 3.5
    bodyPitch = 0.16 + lap * 0.08
    stretchX = 1.04 + lap * 0.02
    stretchY = 0.94 - lap * 0.03
    headX = 24 + lap * 4
    headY = 4 + lap * 9
    headTilt = 0.28 + lap * 0.14
    earTilt = 0.12
    tailLift = 8
    tailWag = Math.sin(now / 260) * 12
  } else if (mode === 'stargaze') {
    // 站立仰头好奇地凑向望远镜/观景台！
    const bob = Math.sin(now / 520)
    bodyDy = -2
    bodyPitch = -0.11 - bob * 0.03
    stretchX = 0.96
    stretchY = 1.06
    headX = 18
    headY = -28 - bob * 2.5
    headTilt = -0.22 - bob * 0.05
    tailLift = 12
  } else if (mode === 'peek') {
    // 钻隧道探头扑球（低伏蓄力 <-> 欢快探出拍绒球）
    const pop = (Math.sin(now / 330) + 1) * 0.5
    bodyDy = 8 - pop * 6
    bodyPitch = -0.06 + pop * 0.14
    headX = 16 + pop * 8
    headY = -12 - pop * 6
    headTilt = -0.05 + pop * 0.12
    nf = { x: 20 + pop * 12, y: 52 - pop * 14, a: -0.35 * pop, pad: pop > 0.5 }
    tailLift = 10 + pop * 6
  } else if (mode === 'hop' || mode === 'jump') {
    // 蓄力微蹲 -> 腾空拉出软糯弧线（前爪并拢轻探、后爪小肉垫向后蹬出）-> 麻薯落地缓冲
    if (hop < .14) {
      const t = Math.sin((hop / .14) * Math.PI)
      bodyDy = 6.5 * t
      bodyPitch = -.08 * t
      stretchX = 1 + .09 * t; stretchY = 1 - .11 * t
      headY = -16 + 5 * t; headTilt = -.08 * t; earTilt = .45 * t
      nf = { x: 18, y: 56, a: 0, pad: false }
      ff = { x: 27, y: 53, a: 0, pad: false }
      nh = { x: -26, y: 56, a: 0, pad: false }
      fh = { x: -16, y: 53, a: 0, pad: false }
      tailLift = -5 * t
    } else if (hop < .78) {
      const u = (hop - .14) / .64
      const arc = Math.sin(u * Math.PI)
      bodyPitch = -.26 * (1 - u) + .18 * u
      stretchX = 1 + .11 * arc; stretchY = 1 - .07 * arc
      headX = 17 + 4 * arc; headY = -22 - 4 * arc
      headTilt = -.12 * (1 - u) + .09 * u
      // 前爪并拢向前轻探、后爪向后蹬出露出粉嫩小肉垫！
      nf = { x: 26 + 12 * arc, y: 46 - 9 * arc, a: -.38 * arc, pad: true }
      ff = { x: 33 + 10 * arc, y: 43 - 8 * arc, a: -.32 * arc, pad: false }
      nh = { x: -32 - 11 * arc, y: 50 - 5 * arc, a: .48 * arc, pad: true }
      fh = { x: -22 - 9 * arc, y: 47 - 4 * arc, a: .42 * arc, pad: false }
      tailLift = 15 * arc; tailWag = Math.sin(u * Math.PI * 2) * 11
    } else {
      const l = (hop - .78) / .22
      const cushion = Math.sin(l * Math.PI)
      bodyDy = 6 * cushion
      bodyPitch = .08 * cushion
      stretchX = 1 + .10 * cushion; stretchY = 1 - .11 * cushion
      headY = -17 + 4 * cushion; headTilt = .06 * cushion
      nf = { x: 19 + 3 * (1 - l), y: 56, a: 0, pad: false }
      ff = { x: 27 + 2 * (1 - l), y: 53, a: 0, pad: false }
      nh = { x: -25 - 3 * (1 - l), y: 55 - 3 * (1 - l), a: .12 * (1 - l), pad: false }
      fh = { x: -15 - 2 * (1 - l), y: 52 - 3 * (1 - l), a: .1 * (1 - l), pad: false }
      tailLift = 4 * (1 - l)
    }
  } else {
    // selfPlay：圆滚滚团子前俯扑球/扑蝴蝶，小前爪欢快拍打！
    bodyPitch = .14 + .05 * play
    bodyDy = 5
    stretchX = 1 + .04 * play; stretchY = 1 - .04 * play
    headX = 16 + 3 * play; headY = -14 + 2 * play; headTilt = .10 - .06 * play
    nh = { x: -27, y: 56, a: .06, pad: false }
    fh = { x: -16, y: 53, a: 0, pad: false }
    ff = { x: 24, y: 54, a: -.06, pad: false }
    nf = { x: 24 + play * 18, y: 44 - play * 15, a: -.55 * play, pad: play > .35 }
    tailLift = 11; tailWag = Math.sin(now / 150) * 15
  }

  c.save()
  c.translate(0, bodyDy)
  c.scale(stretchX, stretchY)

  // 1) 远侧两只短萌肉肉小爪爪
  drawPawNub(c, fh.x, fh.y, 10.2, 7.2, fh.a, farPaw, fh.pad, true)
  drawPawNub(c, ff.x, ff.y, 10.2, 7.2, ff.a, farPaw, ff.pad, true)

  // 2) 毛茸茸高翘摇摆尾巴
  drawFluffyTail(
    c, profile,
    -35, 22,
    -58, 16 - tailLift * .45 + tailWag * .28,
    -56 - tailLift * .4, -14 - tailLift * .45 + tailWag * .55,
    -64 + tailWag * .85, -24 - tailLift * .55 + Math.abs(tailWag) * .12,
    13.5
  )

  // 3) 软糯云朵/大福团子躯干（与大圆脸无缝衔接）
  c.save()
  c.translate(-4, 24); c.rotate(bodyPitch); c.translate(4, -24)
  const torsoPath = () => {
    c.beginPath()
    c.moveTo(-34, 8)
    c.bezierCurveTo(-20, -6, 14, -6, 28, 6)
    c.bezierCurveTo(42, 18, 42, 42, 24, 51)
    c.bezierCurveTo(8, 57, -24, 57, -37, 47)
    c.bezierCurveTo(-48, 37, -47, 18, -34, 8)
    c.closePath()
  }
  torsoPath()
  finish(c, enamel(c, -4, 62, profile.coat, profile.id === 'tuxedo' ? '#403C44' : profile.tint), 2.2)

  c.save(); torsoPath(); c.clip()
  drawTorsoMarkings(c, profile, 'move')
  c.restore()

  // 柔和肚皮弧线
  curve(c, -14, 48, 2, 51, 18, 47, 'rgba(124,94,78,.24)', 1.2)

  // 4) 草莓披风自然披在团子圆背上
  if (equipped.cape) {
    const flutter = mode === 'hop' || mode === 'jump'
      ? Math.sin(Math.min(1, hop) * Math.PI)
      : mode === 'walk' ? Math.abs(Math.sin(phase)) * .32 : play * .36
    drawMochiCape(c, flutter, -4, 15, 1.04, 1.04)
  }
  c.restore()

  // 5) 近侧两只短萌肉肉小爪爪
  drawPawNub(c, nh.x, nh.y, 11.2, 7.8, nh.a, nearPaw, nh.pad, false)
  drawPawNub(c, nf.x, nf.y, 11.2, 7.8, nf.a, nearPaw, nf.pad, false)

  // 6) 颈部配饰紧贴圆下巴
  if (equipped.neck) {
    c.save()
    c.translate(headX + 4, headY + 38)
    c.rotate(.08 + headTilt * .45)
    itemArt(c, equipped.neck, 0, 0, .86)
    c.restore()
  }

  // 7) 3/4 可爱微侧圆脸（喝水/干饭时露出软萌小舌头/咀嚼表情！）
  c.save()
  c.translate(headX, headY)
  c.rotate(headTilt)
  const faceExpr: FaceExpr = mode === 'drink' || mode === 'eat' ? 'eat' : 'normal'
  drawMochiHead(c, profile, 0, 0, .94, now, faceExpr, .18, earTilt)
  // 8) 帽子贴合头顶
  if (equipped.hat) itemArt(c, equipped.hat, 0, -45, 1.32)
  c.restore()

  c.restore()
}

// ── 姿态二：高台趴窝 / 打盹 / 吊篮「揣手手面包猫 (Cat Loaf)」 ──
function drawMochiLoafCat(c: Ctx, profile: Profile, equipped: Cat['equipped'], now: number, roam: BodyPose, forceSleepy = false) {
  const napping = forceSleepy || roam.mode === 'nap' || roam.mode === 'relax'
  const sway = Math.sin(now / (napping ? 920 : 620)) * (napping ? 5 : 9)
  const headBob = Math.sin(now / (napping ? 1120 : 860)) * 1.4
  const headTilt = napping ? Math.sin(now / 1600) * .035 : Math.sin(now / 1200) * .055
  const paw = pawColor(profile, false)

  // 1) 绕身或轻垂摇曳的毛绒尾巴
  drawFluffyTail(
    c, profile,
    36, 52,
    62, 58 + sway * .25,
    66 + sway * .7, 36 + sway * .4,
    56 + sway, 24 + sway * .35,
    13.5
  )

  // 2) 圆润饱满的面包团子身体（低重心贴稳窗台 / 猫爬架 / 吊篮）
  const loafPath = () => {
    c.beginPath()
    c.moveTo(-36, 4)
    c.bezierCurveTo(-52, 18, -54, 52, -36, 59)
    c.bezierCurveTo(-18, 64, 18, 64, 36, 59)
    c.bezierCurveTo(54, 52, 52, 18, 36, 4)
    c.bezierCurveTo(18, -4, -18, -4, -36, 4)
    c.closePath()
  }
  loafPath()
  finish(c, enamel(c, -2, 66, profile.coat, profile.id === 'tuxedo' ? '#403C44' : profile.tint), 2.3)

  c.save(); loafPath(); c.clip()
  drawTorsoMarkings(c, profile, 'loaf')
  c.restore()

  // 柔软胸毛与圆滚滚臀弧线
  oval(c, 0, 34, 24, 22, cream)
  for (const side of [-1, 1]) {
    curve(c, side * 32, 36, side * 38, 42, side * 34, 49, 'rgba(124,94,78,.34)', 1.3)
  }

  // 披风在面包猫身上温柔披挂
  if (equipped.cape) itemArt(c, equipped.cape, 0, 22, 2.05)

  // 3) 标志性「揣手手」：两只圆润小白爪内收揣在胸口下！
  for (const side of [-1, 1]) {
    c.save(); c.translate(side * 16, 54); c.rotate(side * -.14)
    c.beginPath(); c.ellipse(0, 0, 12.5, 7.6, 0, 0, Math.PI * 2)
    finish(c, paw, 1.9)
    curve(c, -side * 3, 1, -side * 5, 3, -side * 4, 4.8, '#BAA292', 1)
    c.restore()
  }

  // 4) 大而圆润的团子猫脸微微歪头卖萌 / 安心眯眼微笑
  c.save()
  c.translate(0, -18 + headBob)
  c.rotate(headTilt)
  drawMochiHead(c, profile, 0, 0, 1.0, now, napping ? 'sleepy' : 'normal', 0, napping ? .18 : 0)
  if (equipped.hat) itemArt(c, equipped.hat, 0, -47, 1.38)
  c.restore()

  if (equipped.neck) itemArt(c, equipped.neck, 0, 20 + headBob * .5, .92)
}

// ── 姿态三：正面软萌大福坐姿（静止、被撸、吃播、试衣特写、领养预览） ──
function drawMochiSitCat(
  c: Ctx,
  profile: Profile,
  equipped: Cat['equipped'],
  now: number,
  motion: CatMotion | undefined,
  wave: number,
  stride: number
) {
  const sway = Math.sin(now / 540) * 8
  const paw = pawColor(profile, false)

  // 1) 蓬松大尾巴轻摆
  drawFluffyTail(c, profile, 32, 52, 68, 64, 74 + sway, 26, 62 + sway, 16, 14)

  // 2) 圆润梨形大福坐姿躯干（与大头形成 56% 黄金软萌头身比）
  const sitPath = () => {
    c.beginPath()
    c.moveTo(-29, 0)
    c.bezierCurveTo(-45, 16, -52, 46, -37, 57)
    c.bezierCurveTo(-22, 66, 22, 66, 37, 57)
    c.bezierCurveTo(52, 46, 45, 16, 29, 0)
    c.closePath()
  }
  sitPath()
  finish(c, enamel(c, 0, 66, profile.coat, profile.id === 'tuxedo' ? '#403C44' : profile.tint), 2.3)

  c.save(); sitPath(); c.clip()
  drawTorsoMarkings(c, profile, 'sit')
  c.restore()

  // 奶油软肚肚与大腿绒毛弯线
  oval(c, 0, 30, 22, 26, cream)
  for (const side of [-1, 1]) {
    curve(c, side * 10, 27, side * 7, 32, side * 4, 31, '#DDC8B1', 1)
    curve(c, side * 30, 38, side * 35, 42, side * 34, 48, 'rgba(124,94,78,.36)', 1.3)
  }

  if (equipped.cape) itemArt(c, equipped.cape, 0, 21, 2.08)

  // 3) 短萌肉肉小前爪（逗猫时欢快举爪拍拍！）
  for (const side of [-1, 1]) {
    const lifted = motion === 'play' && side === 1
    const px = side * 19 + side * stride * 2.5
    const py = 56 - Math.max(0, side * stride) * 5 - (lifted ? wave * 20 : 0)
    drawPawNub(c, px, py, 13, 8.2, lifted ? -.35 * wave : 0, paw, lifted && wave > .45, false)
  }

  // 4) 黄金大头软萌正脸 + 颈饰 + 帽子
  const headY = -24
  catFace(c, profile, 0, headY, 1.02, now, motion)
  if (equipped.neck) itemArt(c, equipped.neck, 0, 16, .93)
  if (equipped.hat) itemArt(c, equipped.hat, 0, headY - 48, 1.4)
}

function drawFittedWearable(
  c: Ctx,
  name: string,
  nx: number,
  ny: number,
  spriteSize: number,
  topY: number,
  sideFacing: boolean,
  rot: number,
  fallbackSize: number,
  fallbackPivotNy: number,
  fallbackScaleFront: number,
  fallbackScaleSide: number
) {
  const spec = WEARABLE_SPRITE_MAP[name]
  const canUseSide = sideFacing && !!spec?.side && (!spec.sideAtlas || !!getWearableAtlas(spec.sideAtlas))
  const fit = canUseSide ? (spec?.sideFit ?? spec?.frontFit) : spec?.frontFit
  const scaleRatio = spriteSize / 166
  const drawSz = (fit?.size ?? ((spec?.wearSize ?? fallbackSize) * (canUseSide ? 0.96 : 1.0))) * scaleRatio
  const drawX = -spriteSize / 2 + (nx + (fit?.offsetX ?? 0)) * spriteSize
  const drawY = topY + (ny + (fit?.offsetY ?? 0)) * spriteSize
  const finalRot = rot + (fit?.rotOffset ?? 0)
  if (!drawWatercolorWearable(
    c,
    name,
    drawX,
    drawY,
    drawSz,
    sideFacing,
    finalRot,
    fit?.pivotNx ?? 0.5,
    fit?.pivotNy ?? fallbackPivotNy,
    fit?.scaleX ?? 1,
    fit?.scaleY ?? 1
  )) {
    c.save()
    c.translate(drawX, drawY)
    c.rotate(finalRot)
    itemArt(c, name, 0, 0, (sideFacing ? fallbackScaleSide : fallbackScaleFront) * scaleRatio)
    c.restore()
  }
}

function drawWornNeckItem(
  c: Ctx,
  name: string,
  nx: number,
  ny: number,
  spriteSize: number,
  topY: number,
  sideFacing: boolean,
  rot: number
) {
  drawFittedWearable(c, name, nx, ny, spriteSize, topY, sideFacing, rot, 32, 0.5, 0.84, 0.78)
}

function drawWornHatItem(
  c: Ctx,
  name: string,
  hx: number,
  hy: number,
  spriteSize: number,
  topY: number,
  sideFacing: boolean,
  rot: number
) {
  drawFittedWearable(c, name, hx, hy, spriteSize, topY, sideFacing, rot, 48, 0.64, 1.06, 0.98)
}

function drawSpriteCatBody(
  c: Ctx,
  sprite: HTMLImageElement,
  equipped: Cat['equipped'],
  now: number,
  motion: CatMotion | undefined,
  wave: number,
  quad: boolean,
  loaf: boolean,
  roam?: BodyPose,
  breed?: Breed
) {
  const mode = roam?.mode
  const phase = roam?.stridePhase ?? 0
  const hop = roam?.hopPhase ?? 0
  const play = roam?.play ?? 0
  const napping = mode === 'nap' || mode === 'relax'
  // 4×3 精灵图集：第 0 行 [sit, stand, back, jump]；第 1 行 [walk0, walk1, walk2, walk3] 四帧真实迈步！
  let col = quad ? 1 : 0
  let row = 0
  let dy = 0
  let tilt = 0
  let sx = 1
  let sy = 1

  if (quad && roam) {
    if (mode === 'walk' || mode === 'climb' || mode === 'run') {
      // 步态帧严格跟随 stridePhase 切换，保证四肢迈步与水平/爬梯/跑轮奔跑同步零滑步！
      row = 1
      col = ((Math.floor(phase / (Math.PI * 0.5)) % 4) + 4) % 4
      const bounce = Math.abs(Math.sin(phase))
      const running = mode === 'run'
      dy = -bounce * (running ? 6.4 : mode === 'climb' ? 5.5 : 3.2)
      tilt = Math.sin(phase) * (running ? 0.05 : mode === 'climb' ? 0.06 : 0.03) + (mode === 'climb' ? -0.10 : running ? 0.08 : 0)
      sx = 1 + (bounce - 0.5) * (running ? 0.06 : 0.03)
      sy = 1 - (bounce - 0.5) * (running ? 0.06 : 0.03)
    } else if (mode === 'drink' || mode === 'eat') {
      // 低头凑向水碗/饮水机/食盆轻舔喝水或欢快干饭！
      row = 0; col = 1
      const lap = Math.max(0, Math.sin(now / (mode === 'drink' ? 145 : 115)))
      dy = 7 + lap * 4.5
      tilt = (mode === 'drink' ? 0.24 : 0.22) + lap * 0.11
      sx = 1.04 + lap * 0.025
      sy = 0.94 - lap * 0.04
    } else if (mode === 'stargaze') {
      // 站立仰头好奇地凑近观星望远镜/茶几赏景！
      row = 0; col = 1
      const bob = Math.sin(now / 520)
      dy = -2
      tilt = -0.15 - bob * 0.04
      sx = 0.95
      sy = 1.07
    } else if (mode === 'peek') {
      // 隧道口探头扑绒球动作
      const pop = (Math.sin(now / 330) + 1) * 0.5
      row = 0; col = pop > 0.55 ? 3 : 1
      dy = 7 - pop * 6
      tilt = -0.06 + pop * 0.14
      sx = 1 + pop * 0.04; sy = 1 - pop * 0.03
    } else if (mode === 'hop' || mode === 'jump') {
      if (hop < 0.14) {
        const u = Math.sin((hop / 0.14) * Math.PI)
        row = 0; col = 1
        dy = 5 * u; sx = 1 + 0.08 * u; sy = 1 - 0.1 * u; tilt = -0.05 * u
      } else if (hop < 0.78) {
        const u = (hop - 0.14) / 0.64
        const arc = Math.sin(u * Math.PI)
        row = 0; col = 3 // 腾空舒展跳跃帧
        tilt = -0.14 * (1 - u) + 0.10 * u
        sx = 1 + 0.06 * arc; sy = 1 - 0.04 * arc
      } else {
        const l = (hop - 0.78) / 0.22
        const cushion = Math.sin(l * Math.PI)
        row = 0; col = 1
        dy = 5 * cushion; sx = 1 + 0.09 * cushion; sy = 1 - 0.1 * cushion
      }
    } else if (mode === 'selfPlay') {
      row = play > 0.35 ? 0 : 1
      col = play > 0.35 ? 3 : 0
      dy = 3 - play * 4
      tilt = 0.06 + 0.05 * play
      sx = 1 + 0.04 * play; sy = 1 - 0.04 * play
    }
  } else if (loaf) {
    const sleepy = napping || motion === 'hungry'
    const wagRate = sleepy ? 760 : 440
    const wag = Math.floor(now / wagRate) % 2 === 1
    row = wag ? 2 : 0; col = wag ? 3 : 0
    dy = sleepy ? 6 : 3
    sx = sleepy ? 1.07 : 1.03
    sy = sleepy ? 0.89 : 0.94
    tilt = Math.sin(now / (sleepy ? 1400 : 1050)) * 0.03
  } else if (motion === 'roll') {
    const wag = Math.floor(now / 180) % 2 === 1
    row = wag ? 2 : 0; col = wag ? 3 : 0
    dy = 4
    sx = 1.05; sy = 0.94
    tilt = Math.sin(now / 150) * 0.22
  } else if (motion === 'coax') {
    const wag = Math.floor(now / 210) % 2 === 1
    row = wag ? 2 : 0; col = wag ? 3 : 0
    sx = 1.03; sy = 0.98
    tilt = Math.sin(now / 170) * 0.09
  } else if (motion === 'happy') {
    row = 0; col = 3
    sx = 1 + wave * 0.05; sy = 1 - wave * 0.04
    tilt = Math.sin(now / 140) * 0.06
  } else if (motion === 'eat') {
    const wag = Math.floor(now / 240) % 2 === 1
    row = wag ? 2 : 0; col = wag ? 3 : 0
    const chew = Math.abs(Math.sin(now / 85))
    sx = 1 + chew * 0.05; sy = 1 - chew * 0.05
    tilt = Math.sin(now / 120) * 0.04
  } else if (motion === 'pet') {
    const wag = Math.floor(now / 210) % 2 === 1
    row = wag ? 2 : 0; col = wag ? 3 : 0
    sx = 1 + wave * 0.06; sy = 1 - wave * 0.04
    tilt = Math.sin(now / 150) * 0.05 * wave
  } else if (motion === 'play') {
    const wag = Math.floor(now / 200) % 2 === 1
    row = wag ? 2 : 0; col = wag ? 3 : 0
    tilt = -0.08 * wave
  } else {
    // 静止坐姿也轻轻摇摆小尾巴，活泼灵动（now=0 时落回 (0,0) 保持确定性）
    const wag = Math.floor(now / 420) % 2 === 1
    row = wag ? 2 : 0; col = wag ? 3 : 0
  }

  c.save()
  c.translate(0, 62 + dy)
  c.rotate(tilt)
  c.scale(sx, sy)
  c.translate(0, -62)

  const size = 156
  const cellTop = 63 - size * ANIM_FOOT_BASELINE
  const neckNx = quad ? 0.660 : 0.630
  const neckNy = quad ? 0.605 : 0.602
  const nx = -size / 2 + neckNx * size
  const ny = cellTop + neckNy * size
  const capeSpec = equipped.cape ? WEARABLE_SPRITE_MAP[equipped.cape] : undefined
  const suppressCape = !!breed && isCatOutfitSlotLoading(breed, 'cape', equipped.cape)
  const suppressHat = !!breed && isCatOutfitSlotLoading(breed, 'hat', equipped.hat)
  if (equipped.cape && !suppressCape && capeSpec?.isBackItem && !quad) {
    // 正面视角下小蜜蜂背包/星空小翅膀画在背后双肩微露！
    drawWatercolorWearable(c, equipped.cape, nx - 12, ny + 4, (capeSpec.wearSize ?? 54) * 1.12, false)
  }

  drawSpriteCell(c, sprite, col, row, -size / 2, cellTop, size, size)

  if (equipped.cape && !suppressCape && !(capeSpec?.isBackItem && !quad)) {
    const cx = capeSpec?.isBackItem
      ? -size / 2 + 0.44 * size
      : -size / 2 + (quad ? 0.47 : 0.49) * size
    const cy = capeSpec?.isBackItem
      ? cellTop + 0.55 * size
      : cellTop + (quad ? 0.64 : 0.72) * size
    if (!drawWatercolorWearable(c, equipped.cape, cx, cy, (capeSpec?.wearSize ?? 76) * 0.94, quad)) {
      const flutter = mode === 'hop' || mode === 'jump'
        ? Math.sin(Math.min(1, hop) * Math.PI)
        : Math.abs(Math.sin(phase || now / 260)) * 0.32
      drawStyledCape(c, equipped.cape, flutter, nx, ny, 0.92, 0.90, quad)
    }
  }
  if (equipped.neck) {
    drawWornNeckItem(c, equipped.neck, neckNx, neckNy, size, cellTop, quad, 0)
  }
  if (equipped.hat && !suppressHat) {
    const hatNx = quad ? 0.680 : 0.635
    const hatNy = 0.255
    drawWornHatItem(c, equipped.hat, hatNx, hatNy, size, cellTop, quad, 0)
  }
  c.restore()
}

function drawAnimCatBody(
  c: Ctx,
  atlas: HTMLImageElement,
  equipped: Cat['equipped'],
  now: number,
  motion: CatMotion | undefined,
  age: number,
  roam?: BodyPose,
  item = '',
  bakedSlot?: OutfitBakedSlot,
  breed?: Breed,
  atlasKey?: string
) {
  const { action, frame, sideFacing } = resolveCatAnimFrame(now, motion, age, roam, item)
  const slot = CAT_ANIM_LAYOUT[action].start + frame
  const col = slot % ANIM_COLS
  const row = Math.floor(slot / ANIM_COLS)

  const size = 166
  const dy = 63 - size * ANIM_FOOT_BASELINE // 严格对齐 90% 脚掌基线到地面 y=63
  const anchors = ANIM_WEARABLE_ANCHORS[action]
  const anchor = anchors[frame % anchors.length] ?? anchors[0]
  const hideWearables = !!anchor.hide

  // 逐帧像素精确锚点：行走时严格绑定 stridePhase 做领口枢轴布料跟随（彻底移除不同步的独立晃动！）
  const toX = (nx: number) => -size / 2 + nx * size
  const toY = (ny: number) => dy + ny * size
  const stridePhase = roam?.stridePhase ?? 0
  const clothLag = action === 'walk'
    ? -Math.sin(stridePhase) * 0.026
    : (action === 'play' || action === 'climb')
      ? Math.sin(now / 240) * 0.022
      : 0
  const clothSquashY = action === 'walk'
    ? 1 - Math.abs(Math.sin(stridePhase)) * 0.032
    : 1
  const clothStretchX = action === 'walk'
    ? 1 + Math.abs(Math.sin(stridePhase)) * 0.022
    : 1

  const exactPose = atlasKey ? lookupAtlasWearableAnchor(atlasKey, slot) : undefined
  const [nx, ny, nrot] = exactPose?.neck ?? anchor.neck
  const [hx, hy, hrot] = exactPose?.hat ?? anchor.hat
  const [bx, by, crot] = anchor.cape
  const capeSpec = equipped.cape ? WEARABLE_SPRITE_MAP[equipped.cape] : undefined

  // 一体皮肤加载中不降级绘制旧贴纸，彻底消除切换远端皮肤时的旧图闪现；仅在加载失败时安全回退。
  const suppressCape = bakedSlot === 'cape' || (!!breed && isCatOutfitSlotLoading(breed, 'cape', equipped.cape))
  const suppressNeck = bakedSlot === 'neck' || (!!breed && isCatOutfitSlotLoading(breed, 'neck', equipped.neck))
  const suppressHat = bakedSlot === 'hat' || (!!breed && isCatOutfitSlotLoading(breed, 'hat', equipped.hat))

  const drawCape = !!equipped.cape && !hideWearables && !suppressCape
  const drawNeck = !!equipped.neck && !hideWearables && !suppressNeck
  const drawHat = !!equipped.hat && !hideWearables && !suppressHat

  // 正面 3/4 视角下，小蜜蜂背包/星空小翅膀画在猫咪身后双肩微露，立体自然绝不贴胸穿帮！
  if (drawCape && equipped.cape && capeSpec?.isBackItem && !sideFacing) {
    const backX = toX(nx - 0.06)
    const backY = toY(ny + 0.01)
    drawWatercolorWearable(c, equipped.cape, backX, backY, (capeSpec.wearSize ?? 54) * 1.18, false, crot)
  }

  drawSpriteCell(c, atlas, col, row, -size / 2, dy, size, size)

  // 躯干包覆裙装/侧面背饰画在猫咪表层、领结之下：以领口点为旋转枢轴紧贴脖子不滑动，裙摆随脚步相位自然轻飘！
  if (drawCape && equipped.cape && !(capeSpec?.isBackItem && !sideFacing)) {
    const drawSz = (capeSpec?.wearSize ?? 78) * (capeSpec?.isBackItem ? 1.0 : sideFacing ? 1.02 : 1.0)
    if (capeSpec?.isBackItem) {
      const drawX = toX(bx - 0.02)
      const drawY = toY(by - 0.07)
      drawWatercolorWearable(c, equipped.cape, drawX, drawY, drawSz, sideFacing, crot + clothLag * 0.7, 0.5, 0.5, clothStretchX, clothSquashY)
    } else {
      // 裙装直接锚定在领口枢轴点 (pivot = 上右领口处)，随脚步呼吸时领口稳稳锁死在脖颈绝不脱位！
      const pivotNx = sideFacing ? 0.84 : 0.68
      const pivotNy = sideFacing ? 0.24 : 0.14
      const collarX = toX(sideFacing ? nx - 0.025 : nx - 0.01)
      const collarY = toY(sideFacing ? ny - 0.035 : ny - 0.025)
      if (!drawWatercolorWearable(c, equipped.cape, collarX, collarY, drawSz, sideFacing, crot + clothLag, pivotNx, pivotNy, clothStretchX, clothSquashY)) {
        const flutter = action === 'walk' ? Math.abs(Math.sin(stridePhase)) * 0.3 : 0.14
        c.save()
        c.translate(toX(nx), toY(ny))
        c.rotate(crot + clothLag)
        drawStyledCape(c, equipped.cape, flutter, 0, 0, 0.96, 0.94, sideFacing)
        c.restore()
      }
    }
  }

  if (drawNeck && equipped.neck) {
    // 严格锁死在当前图集该帧的喉部锚点，去除多余周期摆动防止饰品乱晃。
    drawWornNeckItem(c, equipped.neck, nx, ny, size, dy, sideFacing, nrot)
  }
  if (drawHat && equipped.hat) {
    // 严格锁死在当前图集该帧的双耳间头顶锚点，正/侧视角独立匹配帽檐角度与枢轴。
    drawWornHatItem(c, equipped.hat, hx, hy, size, dy, sideFacing, hrot)
  }
}

export function drawCat(
  c: Ctx,
  profile: Profile,
  equipped: Cat['equipped'],
  x: number,
  y: number,
  scale: number,
  now: number,
  motion?: CatMotion,
  age = 0,
  item = '',
  roam?: BodyPose,
  drawShadow = true
) {
  const dur = motionDuration(motion)
  const p = Math.min(1, Math.max(0, age / dur)), wave = Math.sin(p * Math.PI)
  if (p >= 1) motion = undefined
  const quad = isQuadrupedPose(motion, roam)
  const loaf = isLoafPose(motion, roam)
  const outfitSkin = resolveCatOutfitSkin(profile.id, equipped)
  const animAtlas = outfitSkin?.atlas ?? getCatAnimSprite(profile.id)
  const sprite = getCatSprite(profile.id)

  c.save(); c.translate(x, y); c.scale(scale, scale); c.lineJoin = 'round'; c.lineCap = 'round'

  if (drawShadow) {
    const lift = roam?.lift ?? 0
    const shadowScale = Math.max(.46, 1 - lift / 88)
    const coreFade = Math.max(0, 1 - lift / 28)
    const shadowRx = quad ? 50 : loaf ? 52 : 48
    // 双层贴爪接触影：外层柔和暖木漫射 + 内层紧贴猫爪底部的微弱环境光遮蔽（AO），腾空时核心影迅速淡出。
    oval(c, 1.5, 63.2, shadowRx * shadowScale, 8.2 * shadowScale, 'rgba(98,64,42,' + (.12 * shadowScale).toFixed(3) + ')')
    if (coreFade > 0.04) {
      oval(c, 0, 62.6, shadowRx * 0.68 * shadowScale, 4.4 * shadowScale, 'rgba(66,38,20,' + (.18 * coreFade).toFixed(3) + ')')
    }
  }

  // 水彩蓬松坐垫仅在地面正面坐姿时垫于身下，行走、蹦跳或高台趴窝时不漂浮错位。
  if (equipped.mat && !quad && !loaf) {
    if (!drawWatercolorWearable(c, equipped.mat, 4, 56, 128, false)) {
      c.save(); c.scale(1, .57); itemArt(c, equipped.mat, 0, 109, 3.15); c.restore()
    }
  }

  // 以脚掌基线 y=62 为呼吸、倾角与 Q 弹形变支点；食物和玩具留在房间坐标里。
  c.save()
  const body = catBodyPose(now, motion, age, roam, item), stride = roam?.stride ?? 0
  c.translate(body.dx, 62 - body.lift)
  c.scale(body.sx, body.sy)
  if (Math.abs(body.rot) > 0.0005) c.rotate(body.rot)
  c.translate(0, -62)

  if (animAtlas) {
    drawAnimCatBody(c, animAtlas, equipped, now, motion, age, roam, item, outfitSkin?.bakedSlot, profile.id, outfitSkin?.spec.id ?? profile.id)
  } else if (sprite) {
    drawSpriteCatBody(c, sprite, equipped, now, motion, wave, quad, loaf, roam, profile.id)
  } else if (quad && roam) {
    drawMochiMoveCat(c, profile, equipped, now, roam)
  } else if (loaf && (roam || motion === 'hungry')) {
    drawMochiLoafCat(c, profile, equipped, now, roam ?? { face: 1, stride: 0, squash: 0, lift: 0, mode: 'nap' }, motion === 'hungry')
  } else {
    drawMochiSitCat(c, profile, equipped, now, motion, wave, stride)
  }
  c.restore()

  if (motion === 'eat' || motion === 'play') {
    drawItemInteractionFx(c, motion, item, p, now, itemArt)
  }
  c.restore()
}
