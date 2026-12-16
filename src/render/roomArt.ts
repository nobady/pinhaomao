import { box, oval, type Ctx } from './drawUtils'
import { ISO_FURNITURE_SLICES, type IsoAtlasKey } from './isoFurnitureData'
export type FurnitureAtlasId = 'f1f' | 'f2f' | 'f3f' | 'f4f'
export const FURNITURE_ATLAS_ASSETS: ReadonlyArray<{ id: FurnitureAtlasId; path: string }> = [
  { id: 'f1f', path: 'cats/sub/furniture-1f.png' },
  { id: 'f2f', path: 'cats/sub/furniture-2f.png' },
  { id: 'f3f', path: 'cats/sub/furniture-3f.png' },
  { id: 'f4f', path: 'cats/sub/furniture-4f.png' },
]
export const ISO_FURNITURE_ATLAS_ASSETS: ReadonlyArray<{ id: IsoAtlasKey; path: string }> = [
  { id: 'iso1f', path: 'cats/sub/iso-furn-1f.png' },
  { id: 'iso2f', path: 'cats/sub/iso-furn-2f.png' },
  { id: 'iso3f', path: 'cats/sub/iso-furn-3f.png' },
  { id: 'iso4f', path: 'cats/sub/iso-furn-4f.png' },
]

const FURNITURE_CELL = 180
// 按原图切格，像素框始终是格内坐标，不能再按整张图集的尺寸归一化。
const FURNITURE_MAP: Record<string, { atlas: FurnitureAtlasId; cell: [number, number] }> = {
  '猫粮储物货架': { atlas: 'f1f', cell: [0, 0] },
  '双碗自动饮水台': { atlas: 'f1f', cell: [1, 0] },
  '猫耳造型猫砂盆': { atlas: 'f1f', cell: [2, 0] },
  '清洁铲与小扫帚': { atlas: 'f1f', cell: [0, 1] },
  '储物木箱': { atlas: 'f1f', cell: [1, 1] },
  '进门爪印垫': { atlas: 'f1f', cell: [2, 1] },
  '猫碗与罐头组': { atlas: 'f1f', cell: [0, 2] },
  '多层实木猫爬架': { atlas: 'f2f', cell: [0, 0] },
  '趣味穿行猫隧道': { atlas: 'f2f', cell: [1, 0] },
  '壁挂猫跳台': { atlas: 'f2f', cell: [2, 0] },
  '悬挂毛球玩具': { atlas: 'f2f', cell: [0, 1] },
  '滚动毛线球与玩具鼠': { atlas: 'f2f', cell: [1, 1] },
  '剑麻猫抓柱': { atlas: 'f2f', cell: [2, 1] },
  '盆栽猫草': { atlas: 'f2f', cell: [0, 2] },
  '甜甜圈毛绒猫窝': { atlas: 'f3f', cell: [0, 0] },
  '编织猫吊床': { atlas: 'f3f', cell: [1, 0] },
  '猫头保暖睡窝': { atlas: 'f3f', cell: [2, 0] },
  '云朵毛绒地毯': { atlas: 'f3f', cell: [0, 1] },
  '蘑菇小夜灯': { atlas: 'f3f', cell: [1, 1] },
  '编织壁挂饰': { atlas: 'f3f', cell: [2, 1] },
  '藤编睡眠篮与软枕': { atlas: 'f3f', cell: [0, 2] },
  '观景软榻卧椅': { atlas: 'f4f', cell: [0, 0] },
  '观星黄铜望远镜': { atlas: 'f4f', cell: [1, 0] },
  '阶梯多层花架': { atlas: 'f4f', cell: [2, 0] },
  '树桩茶几与坐垫': { atlas: 'f4f', cell: [0, 1] },
  '复古挂式马灯': { atlas: 'f4f', cell: [1, 1] },
  '悬挂藤蔓与盆栽': { atlas: 'f4f', cell: [2, 1] },
  '下午茶点心盘': { atlas: 'f4f', cell: [0, 2] },
}
const SPRITE_BOUNDS: Record<string, [number, number, number, number]> = {
  '猫粮储物货架': [25, 8, 155, 172],
  '双碗自动饮水台': [8, 17, 172, 162],
  '猫耳造型猫砂盆': [8, 10, 172, 169],
  '清洁铲与小扫帚': [8, 11, 172, 168],
  '储物木箱': [8, 8, 171, 172],
  '进门爪印垫': [8, 54, 172, 125],
  '猫碗与罐头组': [8, 59, 172, 120],
  '多层实木猫爬架': [31, 8, 148, 172],
  '趣味穿行猫隧道': [8, 35, 172, 144],
  '壁挂猫跳台': [8, 31, 172, 149],
  '悬挂毛球玩具': [32, 8, 147, 172],
  '滚动毛线球与玩具鼠': [8, 35, 172, 144],
  '剑麻猫抓柱': [41, 8, 138, 172],
  '盆栽猫草': [27, 8, 153, 172],
  '甜甜圈毛绒猫窝': [8, 34, 172, 146],
  '编织猫吊床': [24, 8, 155, 172],
  '猫头保暖睡窝': [8, 14, 172, 165],
  '云朵毛绒地毯': [8, 49, 172, 130],
  '蘑菇小夜灯': [12, 8, 167, 172],
  '编织壁挂饰': [39, 8, 140, 172],
  '藤编睡眠篮与软枕': [8, 27, 172, 152],
  '观景软榻卧椅': [8, 39, 172, 140],
  '观星黄铜望远镜': [33, 8, 147, 172],
  '阶梯多层花架': [25, 8, 154, 172],
  '树桩茶几与坐垫': [8, 40, 172, 140],
  '复古挂式马灯': [52, 8, 128, 172],
  '悬挂藤蔓与盆栽': [26, 8, 154, 172],
  '下午茶点心盘': [8, 29, 172, 151],
}
const furnitureAtlases = new Map<FurnitureAtlasId, HTMLImageElement>()
const isoFurnitureAtlases = new Map<IsoAtlasKey, HTMLImageElement>()
export function setFurnitureAtlas(img: HTMLImageElement, id: FurnitureAtlasId = 'f1f') {
  // 加载器可能返回占位图；只有完整图集才允许按 180px 切格。
  if ((img.naturalWidth || img.width) === 540 && (img.naturalHeight || img.height) === 540) furnitureAtlases.set(id, img)
}
export function clearFurnitureAtlas() { furnitureAtlases.clear() }
export function hasFurnitureAtlas(floorIndex: number): boolean {
  const id = ('f' + (Math.max(0, Math.min(3, floorIndex)) + 1) + 'f') as FurnitureAtlasId
  return furnitureAtlases.has(id)
}
export function setIsoFurnitureAtlas(img: HTMLImageElement, id: IsoAtlasKey) {
  const w = img.naturalWidth || img.width || 0
  const h = img.naturalHeight || img.height || 0
  if (w >= 480 && h >= 120) isoFurnitureAtlases.set(id, img)
}
export function clearIsoFurnitureAtlas() { isoFurnitureAtlases.clear() }
export function hasIsoFurnitureAtlas(id: IsoAtlasKey): boolean { return isoFurnitureAtlases.has(id) }

/** 绘制固定 45° 同光源分层原画家具（完全静态、自带真实柔和落地影与墙面投射影，零贴纸感）。 */
export function drawIsoFurniture(c: Ctx, name: string, x: number, y: number, w: number, h: number): boolean {
  const slice = ISO_FURNITURE_SLICES[name]
  if (!slice) return false
  const atlas = isoFurnitureAtlases.get(slice.atlas)
  if (!atlas) return false
  const [sx, sy, sw, sh] = slice.src
  c.drawImage(atlas, sx, sy, sw, sh, x - w / 2, y - h / 2, w, h)
  return true
}

// 房间、全景和面板均按同一组透明边界定尺寸，避免摆放后换成另一套家具。
export function roomArtSize(name: string) {
  const [left, top, right, bottom] = SPRITE_BOUNDS[name]
  return { w: right - left, h: bottom - top }
}

// 贴墙、落地和面板共用同一裁切框，避免透视采样带入相邻格的透明边。
export function roomArtSource(name: string) {
  const entry = FURNITURE_MAP[name]
  if (!entry) return
  const [left, top] = SPRITE_BOUNDS[name]
  return { atlas: furnitureAtlases.get(entry.atlas), x: entry.cell[0] * FURNITURE_CELL + left,
    y: entry.cell[1] * FURNITURE_CELL + top, ...roomArtSize(name) }
}

export function roomArt(c: Ctx, name: string, x: number, y: number, sx: number, sy = sx) {
  const src = roomArtSource(name)
  if (!src) return
  const { atlas } = src
  const w = src.w * sx, h = src.h * sy
  if (atlas) {
    c.drawImage(atlas, src.x, src.y, src.w, src.h, x - w / 2, y - h / 2, w, h)
  } else {
    // 分包加载期间使用同一外框的爪印木牌，切换原图时脚底、命中区域均保持稳定。
    box(c, x - w / 2, y - h / 2, w, h, Math.min(w, h) * 0.22, '#E6C6A2', '#A87C60')
    const r = Math.min(w, h) * 0.12
    oval(c, x, y + r, r * 1.4, r, '#FFF3DE')
    for (const dx of [-1, 0, 1]) oval(c, x + dx * r, y - r + Math.abs(dx) * r * 0.32, r * 0.42, r * 0.54, '#FFF3DE')
  }
}
