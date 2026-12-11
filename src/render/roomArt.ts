// 房间实物与货架缩略图使用同一套局部坐标，换上后能直接认出所购图案。
import { box, oval, sparkle, type Ctx } from './drawUtils'

export type FurnitureAtlasId = 'main' | 'theme2' | 'theme3' | 'theme4' | 'theme5' | 'theme6' | 'wallpapers'

export const FURNITURE_ATLAS_ASSETS: ReadonlyArray<{ id: FurnitureAtlasId; path: string }> = [
  { id: 'main', path: 'cats/sub/furniture-atlas.png' },
  { id: 'theme2', path: 'cats/sub/furniture-atlas-2.png' },
  { id: 'theme3', path: 'cats/sub/furniture-atlas-3.png' },
  { id: 'theme4', path: 'cats/sub/furniture-atlas-4.png' },
  { id: 'theme5', path: 'cats/sub/furniture-atlas-5.png' },
  { id: 'theme6', path: 'cats/sub/furniture-atlas-6.png' },
  { id: 'wallpapers', path: 'cats/sub/snacks-atlas-2.png' }
]

const FURNITURE_CELL = 180
const FURNITURE_MAP: Record<string, { atlas: FurnitureAtlasId; cell: [number, number] }> = {
  // 主图集（9 件基础精选）
  '云朵猫窝': { atlas: 'main', cell: [0, 0] },
  '草莓软垫窝': { atlas: 'main', cell: [1, 0] },
  '吐司猫窝': { atlas: 'main', cell: [2, 0] },
  '编织吊床': { atlas: 'main', cell: [0, 1] },
  '原木猫爬架': { atlas: 'main', cell: [1, 1] },
  '猫爪喂食柜': { atlas: 'main', cell: [2, 1] },
  '甜品小吧台': { atlas: 'main', cell: [0, 2] },
  '原木小书架': { atlas: 'main', cell: [1, 2] },
  '墙面小搁板': { atlas: 'main', cell: [2, 2] },
  // 图集二（1F 生活 / 2F 玩耍 / 3F 休息 9 件主题扩充）
  '自动饮水机': { atlas: 'theme2', cell: [0, 0] },
  '猫粮收纳推车': { atlas: 'theme2', cell: [1, 0] },
  '玄关暖光立灯': { atlas: 'theme2', cell: [2, 0] },
  '猫咪食谱挂画': { atlas: 'theme2', cell: [0, 1] },
  '原木猫咪跑轮': { atlas: 'theme2', cell: [1, 1] },
  '毛绒钻钻隧道': { atlas: 'theme2', cell: [2, 1] },
  '墙面猫咪跳板': { atlas: 'theme2', cell: [0, 2] },
  '彩球氛围落地灯': { atlas: 'theme2', cell: [1, 2] },
  '香薰床头小几': { atlas: 'theme2', cell: [2, 2] },
  // 图集三（3F 休息 / 4F 观景 9 件主题扩充）
  '月亮暖光小夜灯': { atlas: 'theme3', cell: [0, 0] },
  '羽毛捕梦网': { atlas: 'theme3', cell: [1, 0] },
  '助眠留声机柜': { atlas: 'theme3', cell: [2, 0] },
  '观星小茶几': { atlas: 'theme3', cell: [0, 1] },
  '星月手绘挂毯': { atlas: 'theme3', cell: [1, 1] },
  '星球玻璃夜灯': { atlas: 'theme3', cell: [2, 1] },
  '多肉星空花盆': { atlas: 'theme3', cell: [0, 2] },
  '星月云朵地毯': { atlas: 'theme3', cell: [1, 2] },
  '星象地球仪柜': { atlas: 'theme3', cell: [2, 2] },
  // 图集四（原矢量喂食/玩耍/地毯 9 件全面水彩化）
  '猫咪小水碗': { atlas: 'theme4', cell: [0, 0] },
  '陶瓷食盆': { atlas: 'theme4', cell: [1, 0] },
  '猫抓板沙发': { atlas: 'theme4', cell: [2, 0] },
  '毛线球花篮': { atlas: 'theme4', cell: [0, 1] },
  '软糯抱枕堆': { atlas: 'theme4', cell: [1, 1] },
  '立式逗猫棒架': { atlas: 'theme4', cell: [2, 1] },
  '向日葵毯': { atlas: 'theme4', cell: [0, 2] },
  '彩虹编织毯': { atlas: 'theme4', cell: [1, 2] },
  '猫爪圆地毯': { atlas: 'theme4', cell: [2, 2] },
  // 图集五（原矢量高家具/绿植/墙饰 9 件全面水彩化）
  '草莓猫爪毯': { atlas: 'theme5', cell: [0, 0] },
  '木质猫爬架': { atlas: 'theme5', cell: [1, 0] },
  '暖阳吊篮': { atlas: 'theme5', cell: [2, 0] },
  '观星望远镜': { atlas: 'theme5', cell: [0, 1] },
  '花架绿植': { atlas: 'theme5', cell: [1, 1] },
  '陶土小盆栽': { atlas: 'theme5', cell: [2, 1] },
  '垂吊绿萝架': { atlas: 'theme5', cell: [0, 2] },
  '猫爪小挂钟': { atlas: 'theme5', cell: [1, 2] },
  '小门花环': { atlas: 'theme5', cell: [2, 2] },
  // 图集六（2×2：两款吊灯挂饰全面水彩化）
  '彩旗吊灯': { atlas: 'theme6', cell: [0, 1] },
  '暖黄星星灯': { atlas: 'theme6', cell: [1, 1] },
  // 墙纸卷轴缩略图（复用 snacks-atlas-2.png 底行右两格）
  '樱花墙纸': { atlas: 'wallpapers', cell: [1, 2] },
  '星空墙纸': { atlas: 'wallpapers', cell: [2, 2] }
}

const furnitureAtlases = new Map<FurnitureAtlasId, HTMLImageElement>()

export function setFurnitureAtlas(img: HTMLImageElement, id: FurnitureAtlasId = 'main') {
  furnitureAtlases.set(id, img)
}
export function getFurnitureAtlas(id: FurnitureAtlasId = 'main'): HTMLImageElement | undefined {
  const img = furnitureAtlases.get(id)
  if (!img) return undefined
  const w = img.naturalWidth || img.width || 0
  const h = img.naturalHeight || img.height || 0
  // 真实家具精灵图集为 540×540（3×3）或 360×360（2×2）；避免误用竖版单测假图。
  const minDim = FURNITURE_CELL * (id === 'theme6' ? 2 : 3)
  return w >= minDim && h >= minDim && Math.abs(w / h - 1) < 0.08 ? img : undefined
}
export interface RoomArtLocalBounds {
  halfW: number
  topY: number
  botY: number
  /** 方形/柜体类家具的圆角半径（局部坐标 -48..48）；省略表示椭圆/圆弧轮廓 */
  cornerR?: number
}

// 各家具水彩图集实际不透明轮廓在 roomArt 局部坐标（-48..48）下的包络边界，用于旋转落地贴合阴影。
const ATLAS_BOUNDS: Partial<Record<string, RoomArtLocalBounds>> = {
  '云朵猫窝': { halfW: 44.8, topY: -28.3, botY: 43.7 },
  '草莓软垫窝': { halfW: 44.8, topY: -34.7, botY: 43.7 },
  '吐司猫窝': { halfW: 44.8, topY: -28.8, botY: 43.7 },
  '编织吊床': { halfW: 44.8, topY: -33.1, botY: 33.1 },
  '原木猫爬架': { halfW: 36.3, topY: -43.7, botY: 43.7, cornerR: 30 },
  '猫爪喂食柜': { halfW: 44.3, topY: -43.2, botY: 43.7, cornerR: 22 },
  '甜品小吧台': { halfW: 44.8, topY: -30.4, botY: 43.7, cornerR: 28 },
  '原木小书架': { halfW: 42.1, topY: -43.7, botY: 43.7, cornerR: 21 },
  '墙面小搁板': { halfW: 44.8, topY: -29.3, botY: 22.4 },
  '自动饮水机': { halfW: 43.2, topY: -43.7, botY: 43.7 },
  '猫粮收纳推车': { halfW: 40.0, topY: -43.7, botY: 43.7, cornerR: 30 },
  '玄关暖光立灯': { halfW: 20.3, topY: -43.7, botY: 43.7, cornerR: 13 },
  '猫咪食谱挂画': { halfW: 29.3, topY: -43.7, botY: 43.7 },
  '原木猫咪跑轮': { halfW: 38.4, topY: -43.7, botY: 43.7, cornerR: 26 },
  '毛绒钻钻隧道': { halfW: 43.7, topY: -31.5, botY: 39.5 },
  '墙面猫咪跳板': { halfW: 43.7, topY: -43.2, botY: 42.7 },
  '彩球氛围落地灯': { halfW: 23.5, topY: -43.7, botY: 43.7 },
  '香薰床头小几': { halfW: 29.9, topY: -43.7, botY: 43.7, cornerR: 22 },
  '月亮暖光小夜灯': { halfW: 27.2, topY: -43.7, botY: 43.7 },
  '羽毛捕梦网': { halfW: 21.9, topY: -43.7, botY: 43.7 },
  '助眠留声机柜': { halfW: 27.7, topY: -43.7, botY: 43.7, cornerR: 22 },
  '观星小茶几': { halfW: 43.7, topY: -29.9, botY: 37.9 },
  '星月手绘挂毯': { halfW: 29.3, topY: -43.7, botY: 43.7 },
  '星球玻璃夜灯': { halfW: 43.2, topY: -43.7, botY: 43.7 },
  '多肉星空花盆': { halfW: 41.6, topY: -43.7, botY: 43.7 },
  '星月云朵地毯': { halfW: 43.7, topY: -26.7, botY: 26.1 },
  '星象地球仪柜': { halfW: 40.0, topY: -43.7, botY: 43.7, cornerR: 27 },
  '猫咪小水碗': { halfW: 42.1, topY: -33.1, botY: 33.1 },
  '陶瓷食盆': { halfW: 42.1, topY: -21.9, botY: 21.9 },
  '猫抓板沙发': { halfW: 42.1, topY: -32.0, botY: 31.5, cornerR: 25 },
  '毛线球花篮': { halfW: 42.1, topY: -37.3, botY: 36.8 },
  '软糯抱枕堆': { halfW: 42.1, topY: -32.5, botY: 32.0 },
  '立式逗猫棒架': { halfW: 35.2, topY: -42.1, botY: 42.1 },
  '向日葵毯': { halfW: 42.1, topY: -34.1, botY: 34.1 },
  '彩虹编织毯': { halfW: 42.1, topY: -26.7, botY: 26.7 },
  '猫爪圆地毯': { halfW: 42.1, topY: -32.0, botY: 32.0 },
  '草莓猫爪毯': { halfW: 42.1, topY: -26.7, botY: 26.1 },
  '木质猫爬架': { halfW: 34.1, topY: -42.1, botY: 42.1, cornerR: 26 },
  '暖阳吊篮': { halfW: 33.1, topY: -42.1, botY: 42.1 },
  '观星望远镜': { halfW: 29.9, topY: -42.1, botY: 42.1, cornerR: 21 },
  '花架绿植': { halfW: 41.1, topY: -42.1, botY: 42.1, cornerR: 22 },
  '陶土小盆栽': { halfW: 36.3, topY: -42.1, botY: 42.1 },
  '垂吊绿萝架': { halfW: 33.1, topY: -42.1, botY: 42.1 },
  '猫爪小挂钟': { halfW: 42.1, topY: -42.1, botY: 41.6 },
  '小门花环': { halfW: 39.5, topY: -42.1, botY: 42.1 },
  '彩旗吊灯': { halfW: 42.1, topY: -21.9, botY: 21.9 },
  '暖黄星星灯': { halfW: 42.1, topY: -19.2, botY: 18.7 }
}

// 矢量兜底绘制在 roomArt 局部坐标下的实体包络边界，保证无图集时旋转也能精准贴地。
const VECTOR_BOUNDS: Partial<Record<string, RoomArtLocalBounds>> = {
  '木质猫爬架': { halfW: 36, topY: -40, botY: 39, cornerR: 12 },
  '暖阳吊篮': { halfW: 32, topY: -52, botY: 34 },
  '花架绿植': { halfW: 26, topY: -27, botY: 36, cornerR: 10 },
  '猫抓板沙发': { halfW: 38, topY: -23, botY: 35, cornerR: 12 },
  '毛线球花篮': { halfW: 32, topY: -42, botY: 35 },
  '陶土小盆栽': { halfW: 21, topY: -48, botY: 36 },
  '垂吊绿萝架': { halfW: 30, topY: -43, botY: 36 },
  '云朵猫窝': { halfW: 34, topY: -14, botY: 28 },
  '草莓软垫窝': { halfW: 32, topY: -20, botY: 28 },
  '吐司猫窝': { halfW: 30, topY: -16, botY: 24 },
  '编织吊床': { halfW: 34, topY: -22, botY: 32 },
  '原木猫爬架': { halfW: 32, topY: -36, botY: 36, cornerR: 12 },
  '猫爪喂食柜': { halfW: 30, topY: -15, botY: 32, cornerR: 10 },
  '甜品小吧台': { halfW: 36, topY: -12, botY: 32, cornerR: 10 },
  '原木小书架': { halfW: 30, topY: -26, botY: 32, cornerR: 10 },
  '观星望远镜': { halfW: 34, topY: -24, botY: 34, cornerR: 12 },
  '软糯抱枕堆': { halfW: 30, topY: -30, botY: 24 },
  '立式逗猫棒架': { halfW: 26, topY: -34, botY: 37 },
  '陶瓷食盆': { halfW: 34, topY: -6.2, botY: 26 },
  '猫咪小水碗': { halfW: 28, topY: -14, botY: 28 },
  '自动饮水机': { halfW: 34, topY: -30, botY: 33 },
  '猫粮收纳推车': { halfW: 26, topY: -28, botY: 36.5, cornerR: 10 },
  '玄关暖光立灯': { halfW: 22, topY: -34, botY: 36, cornerR: 8 },
  '原木猫咪跑轮': { halfW: 30, topY: -34, botY: 34 },
  '毛绒钻钻隧道': { halfW: 32, topY: -15, botY: 21 },
  '彩球氛围落地灯': { halfW: 26, topY: -37, botY: 38 },
  '香薰床头小几': { halfW: 28, topY: -18, botY: 32, cornerR: 10 },
  '月亮暖光小夜灯': { halfW: 28, topY: -34, botY: 38 },
  '助眠留声机柜': { halfW: 26, topY: -30, botY: 32, cornerR: 10 },
  '观星小茶几': { halfW: 36, topY: -17, botY: 28 },
  '星球玻璃夜灯': { halfW: 32, topY: -26, botY: 32 },
  '多肉星空花盆': { halfW: 28, topY: -22, botY: 30 },
  '星象地球仪柜': { halfW: 32, topY: -34, botY: 32, cornerR: 10 }
}

const DEFAULT_LOCAL_BOUNDS: RoomArtLocalBounds = { halfW: 34, topY: -32, botY: 32 }

export function roomArtLocalBounds(name: string): RoomArtLocalBounds {
  const entry = FURNITURE_MAP[name]
  if (entry && getFurnitureAtlas(entry.atlas)) {
    return ATLAS_BOUNDS[name] ?? DEFAULT_LOCAL_BOUNDS
  }
  return VECTOR_BOUNDS[name] ?? DEFAULT_LOCAL_BOUNDS
}

export function clearFurnitureAtlas() {
  furnitureAtlases.clear()
}

const ink = '#7B5B47'

function thread(c: Ctx, x: number, y: number, cx: number, cy: number, ex: number, ey: number, color: string, width = 1.4) {
  c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(cx, cy, ex, ey)
  c.strokeStyle = color; c.lineWidth = width; c.stroke()
}
function flower(c: Ctx, x: number, y: number, size: number, color: string) {
  c.save(); c.translate(x, y)
  for (let i = 0; i < 5; i++) {
    oval(c, 0, -size * .5, size * .34, size * .54, color); c.rotate(2 * Math.PI / 5)
  }
  oval(c, 0, 0, size * .23, size * .23, '#E6AD51'); c.restore()
}
function pawPrint(c: Ctx, x: number, y: number, s: number, color: string) {
  oval(c, x, y + 3 * s, 9 * s, 6.8 * s, color)
  oval(c, x - 9 * s, y - 4 * s, 3.2 * s, 4.2 * s, color)
  oval(c, x - 3.2 * s, y - 8 * s, 3.2 * s, 4.4 * s, color)
  oval(c, x + 3.2 * s, y - 8 * s, 3.2 * s, 4.4 * s, color)
  oval(c, x + 9 * s, y - 4 * s, 3.2 * s, 4.2 * s, color)
}

export function wallMotif(c: Ctx, name: string, x: number, y: number) {
  if (name === '樱花墙纸') {
    flower(c, x, y, 5, '#F5BAC2'); oval(c, x + 10, y + 7, 2, 1.4, '#DFA5AD')
  } else {
    oval(c, x, y, 5, 5, '#FFE7A6'); oval(c, x + 2, y - 2, 4.6, 4.6, '#BACDDE')
    sparkle(c, x + 13, y + 7, 2.5, '#FFF4D2')
  }
}

export function roomArt(c: Ctx, name: string, x: number, y: number, sx: number, sy = sx) {
  const entry = FURNITURE_MAP[name]
  const atlas = entry ? getFurnitureAtlas(entry.atlas) : undefined
  if (entry && atlas) {
    c.save()
    c.translate(x, y)
    c.scale(sx, sy)
    const size = 96
    c.drawImage(
      atlas,
      entry.cell[0] * FURNITURE_CELL,
      entry.cell[1] * FURNITURE_CELL,
      FURNITURE_CELL,
      FURNITURE_CELL,
      -size / 2,
      -size / 2,
      size,
      size
    )
    c.restore()
    return
  }

  c.save(); c.translate(x, y); c.scale(sx, sy); c.lineJoin = 'round'; c.lineCap = 'round'
  switch (name) {
    case '樱花墙纸': case '星空墙纸':
      box(c, -34, -25, 68, 50, 5, name === '樱花墙纸' ? '#FFE1DE' : '#BACDDE', '#B09D95')
      for (const dx of [-19, 7]) for (const dy of [-12, 8]) wallMotif(c, name, dx, dy)
      break
    case '向日葵毯':
      for (let i = 0; i < 18; i++) {
        c.save(); c.rotate(i * Math.PI / 9); oval(c, 0, -26, 8, 15, i % 2 ? '#F5CA60' : '#E9AF4E'); c.restore()
      }
      oval(c, 0, 0, 24, 24, '#BA8252'); oval(c, 0, 0, 20, 20, '#D79E61')
      for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++)
        if (i * i + j * j < 7) oval(c, i * 7, j * 7, 1.6, 2, '#A87249')
      break
    case '彩虹编织毯': {
      const bands = ['#CE8E83', '#E6AB80', '#EDD28C', '#AAB99A', '#8DAFAA', '#CDA7AE']
      box(c, -40, -29, 80, 58, 4, '#F0DABB')
      bands.forEach((color, i) => box(c, -38, -27 + i * 9, 76, 8, 2, color))
      for (let i = -35; i <= 35; i += 5) for (const side of [-1, 1])
        thread(c, i, side * 28, i + 1, side * 32, i - 1, side * 36, '#D6B99B', 1.7)
      break
    }
    case '猫爪圆地毯':
    case '草莓猫爪毯': {
      const pink = name === '草莓猫爪毯'
      oval(c, 0, 2, 41, 33, ink)
      oval(c, 0, 0, 39.5, 31.5, pink ? '#FBDDE4' : '#FFF7E8')
      oval(c, 0, 0, 34, 26.5, pink ? '#F7BECA' : '#F4C58D')
      oval(c, 0, 0, 29.5, 22.5, pink ? '#FFF5F7' : '#FFF8EE')
      pawPrint(c, 0, 1, 1.28, pink ? '#E58E9F' : '#DE9F6A')
      break
    }
    case '木质猫爬架':
      box(c, -35, 31, 70, 8, 4, '#CC9A6B', '#977152')
      for (const [px, top] of [[-20, -34], [14, -2]]) {
        box(c, px, top, 9, 32 - top, 3, '#E6C49B', '#B38B61')
        for (let dy = top + 3; dy < 29; dy += 5) thread(c, px, dy, px + 4, dy + 3, px + 9, dy + 2, '#BE986E')
      }
      box(c, -36, -40, 45, 10, 5, '#D9AC7A', '#916B4E')
      box(c, -7, -9, 42, 9, 4, '#E8BC8A', '#916B4E')
      thread(c, 1, -30, 4, -21, 3, -14, '#AA8762'); oval(c, 3, -11, 4, 4, '#B7767A')
      break
    case '暖阳吊篮':
      for (const side of [-1, 1]) thread(c, 0, -52, side * 20, -29, side * 31, 2, '#AB8860', 2.5)
      oval(c, 0, 3, 32, 22, '#BC9166'); oval(c, 0, -1, 28, 16, '#87684F')
      oval(c, 1, 1, 24, 10, '#E8B4A6')
      c.beginPath(); c.moveTo(-32, 0); c.quadraticCurveTo(0, 13, 32, 0)
      c.bezierCurveTo(28, 34, -28, 34, -32, 0); c.fillStyle = '#DBB17F'; c.fill()
      for (let i = -21; i <= 21; i += 7) thread(c, i, 7, i + 4, 14, i * .7, 21, '#B98F66')
      thread(c, -27, 11, 0, 25, 27, 11, '#BE9368', 2); break
    case '花架绿植':
      for (const px of [-23, 20]) box(c, px, -6, 4, 42, 1, '#AD805D')
      for (const [px, py] of [[-12, -6], [12, 22]]) {
        box(c, -26, py + 2, 52, 5, 2, '#CDA174')
        box(c, px - 7, py - 9, 14, 12, 3, '#D29477')
        for (let i = 0; i < 5; i++) {
          const ex = px + Math.sin(i * 2) * 12, ey = py - 15 - i * 3
          thread(c, px, py - 8, px, ey + 6, ex, ey, '#759273')
          if (py > 0) flower(c, ex, ey, 4, '#FFF1D2')
          else {
            oval(c, ex, ey, 5, 8, i % 2 ? '#7EA28A' : '#97B89A')
            thread(c, ex, ey + 6, ex - 1, ey, ex + 1, ey - 5, '#D0D7AC', .9)
          }
        }
      }
      break
    case '彩旗吊灯':
      thread(c, -43, -12, 0, 14, 43, -12, '#99805E')
      for (let i = 0; i < 9; i++) {
        const px = -36 + i * 9, py = 1 - px * px / 145
        if (i % 2) {
          oval(c, px, py + 5, 4.3, 5.3, 'rgba(251,208,120,.32)'); oval(c, px, py + 4, 2, 2.8, '#FFE7A1')
        } else {
          c.beginPath(); c.moveTo(px - 3, py); c.lineTo(px + 4, py); c.lineTo(px, py + 8); c.closePath()
          c.fillStyle = ['#D9948C', '#A7BFA4', '#DEB76D'][i % 3]; c.fill()
        }
      }
      break
    // ── 精选贴纸绘本风配件（7件矢量化精绘 + 9件精灵图兜底）──
    case '猫抓板沙发':
      // 软萌猫耳薄荷绿迷你猫抓沙发
      box(c, -34, -8, 68, 36, 12, '#A7D0B5', ink, 2.2)
      oval(c, -21, -13, 10, 10, '#A7D0B5'); oval(c, 21, -13, 10, 10, '#A7D0B5')
      c.strokeStyle = ink; c.lineWidth = 2.2
      c.beginPath(); c.arc(-21, -13, 10, Math.PI, 0); c.stroke()
      c.beginPath(); c.arc(21, -13, 10, Math.PI, 0); c.stroke()
      oval(c, -21, -12, 5.5, 5.5, '#F5C6CE'); oval(c, 21, -12, 5.5, 5.5, '#F5C6CE')
      // 瓦楞纸抓板坐垫
      box(c, -26, 6, 52, 16, 6, '#F2CF9B', ink, 1.8)
      for (let gx = -18; gx <= 18; gx += 6) thread(c, gx, 8, gx, 14, gx, 20, '#C79B68', 1.2)
      // 两侧圆木扶手与小短脚
      box(c, -38, 4, 12, 24, 6, '#DFB484', ink, 1.9)
      box(c, 26, 4, 12, 24, 6, '#DFB484', ink, 1.9)
      box(c, -30, 27, 9, 8, 3, '#C79667', ink, 1.6)
      box(c, 21, 27, 9, 8, 3, '#C79667', ink, 1.6)
      break
    case '毛线球花篮':
      // 溢出彩色马卡龙毛线球与羽毛逗猫棒的编织篮
      thread(c, 12, -2, 22, -22, 28, -32, '#B6865B', 2.4)
      oval(c, 29, -33, 6, 9, '#F4B6C2'); oval(c, 24, -29, 5, 7, '#FCE4A2')
      // 篮内三颗马卡龙毛线球
      oval(c, -14, -6, 13, 12, '#F7B7C2')
      oval(c, 4, -10, 14, 13, '#FBE2A2')
      oval(c, 16, -2, 12, 11, '#B8DCF0')
      for (const [bx, by] of [[-14, -6], [4, -10], [16, -2]]) {
        c.beginPath(); c.arc(bx, by, 12, 0, Math.PI * 2); c.strokeStyle = ink; c.lineWidth = 1.7; c.stroke()
        thread(c, bx - 7, by - 4, bx, by + 2, bx + 7, by - 2, 'rgba(255,252,245,.8)', 1.4)
      }
      // 圆润编织篮身
      c.beginPath(); c.moveTo(-30, -2); c.lineTo(-24, 28); c.quadraticCurveTo(0, 35, 24, 28); c.lineTo(30, -2); c.closePath()
      c.fillStyle = '#E8BE8E'; c.fill(); c.strokeStyle = ink; c.lineWidth = 2.1; c.stroke()
      box(c, -32, -6, 64, 9, 4.5, '#F3CFA2', ink, 2)
      for (let bx = -18; bx <= 18; bx += 12) thread(c, bx, 5, bx, 16, bx * .9, 26, '#C49463', 1.4)
      thread(c, -26, 14, 0, 19, 26, 14, '#C49463', 1.4)
      break
    case '陶土小盆栽':
      // 参考图同款圆润绿叶陶土盆栽
      for (const [lx, ly, ang, rx, ry, col] of [
        [-16, -12, -.55, 8, 17, '#7FAD78'],
        [16, -12, .55, 8, 17, '#7FAD78'],
        [-8, -24, -.22, 8.5, 19, '#94C28B'],
        [9, -22, .24, 8, 18, '#94C28B'],
        [0, -28, 0, 8.5, 20, '#A6D09B']
      ] as const) {
        c.save(); c.translate(lx, ly); c.rotate(ang)
        oval(c, 0, 0, rx, ry, col)
        c.beginPath(); c.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2)
        c.strokeStyle = ink; c.lineWidth = 1.9; c.stroke()
        thread(c, 0, ry - 3, 0, 0, 0, -ry + 5, '#668F62', 1.3)
        c.restore()
      }
      // 暖橘陶土花盆
      c.beginPath(); c.moveTo(-18, 4); c.lineTo(-14, 32); c.quadraticCurveTo(0, 36, 14, 32); c.lineTo(18, 4); c.closePath()
      c.fillStyle = '#DF9573'; c.fill(); c.strokeStyle = ink; c.lineWidth = 2.1; c.stroke()
      box(c, -21, -2, 42, 9, 4.5, '#ECAC8B', ink, 2)
      break
    case '垂吊绿萝架':
      // 双层浅原木花架 + 垂吊嫩绿藤蔓与马卡龙小花
      box(c, -26, -16, 5, 52, 2.5, '#D7A87A', ink, 1.8)
      box(c, 21, -16, 5, 52, 2.5, '#D7A87A', ink, 1.8)
      box(c, -30, -14, 60, 8, 4, '#EBC598', ink, 1.9)
      box(c, -28, 14, 56, 7, 3.5, '#EBC598', ink, 1.9)
      // 上层垂吊绿萝盆
      box(c, -12, -29, 24, 16, 5, '#DF9573', ink, 1.8)
      for (const side of [-1, 1]) {
        thread(c, side * 8, -22, side * 22, -6, side * 16, 14, '#6B9669', 1.8)
        oval(c, side * 18, -8, 5, 7, '#94C28B')
        oval(c, side * 16, 5, 5, 6.5, '#7FAD78')
      }
      oval(c, 0, -34, 14, 9, '#94C28B')
      // 下层小粉花盆
      box(c, -10, 2, 20, 13, 4, '#F4C6CE', ink, 1.7)
      flower(c, -5, -4, 6.5, '#FFF2C8'); flower(c, 6, -5, 6.5, '#F6A8B8')
      break
    case '猫爪小挂钟':
      // 可爱马卡龙猫爪造型圆木挂钟（无数字）
      oval(c, 0, 4, 24, 22, '#F5D6B2')
      c.beginPath(); c.arc(0, 4, 23, 0, Math.PI * 2); c.strokeStyle = ink; c.lineWidth = 2.2; c.stroke()
      for (const [tx, ty] of [[-19, -15], [-7, -23], [7, -23], [19, -15]]) {
        oval(c, tx, ty, 7.5, 8.5, '#F5D6B2')
        c.beginPath(); c.ellipse(tx, ty, 7.5, 8.5, 0, 0, Math.PI * 2); c.strokeStyle = ink; c.lineWidth = 2; c.stroke()
        oval(c, tx, ty, 4, 4.8, '#F6B5C2')
      }
      oval(c, 0, 4, 17, 16, '#FFFBF2')
      c.beginPath(); c.arc(0, 4, 16.5, 0, Math.PI * 2); c.strokeStyle = '#D5B08B'; c.lineWidth = 1.4; c.stroke()
      // 钟表指针 + 粉色中心圆点
      c.beginPath(); c.moveTo(0, 4); c.lineTo(0, -6); c.moveTo(0, 4); c.lineTo(8, 7)
      c.strokeStyle = ink; c.lineWidth = 2.3; c.stroke()
      oval(c, 0, 4, 3, 3, '#E88E9B')
      break
    // 9件精灵图集兜底绘制（单测或分包首帧加载中）
    case '云朵猫窝':
      oval(c, 0, 14, 34, 14, '#DFB484'); oval(c, 0, 4, 32, 18, '#FFFDF7')
      oval(c, -18, 2, 12, 12, '#FFFDF7'); oval(c, 18, 2, 12, 12, '#FFFDF7')
      oval(c, 0, 6, 18, 8, '#F5EDE2')
      break
    case '草莓软垫窝':
      oval(c, 0, 6, 32, 22, '#F7A8B8'); oval(c, 0, 5, 16, 10, '#FBD2DB')
      oval(c, 0, -14, 12, 6, '#8AC086')
      break
    case '吐司猫窝':
      box(c, -30, -16, 60, 40, 14, '#D9995E', ink, 2)
      box(c, -24, -10, 48, 28, 10, '#FFF5DA')
      box(c, 4, -4, 14, 12, 3, '#FFE17D', '#C99D4A', 1.3)
      break
    case '编织吊床':
      thread(c, -34, -22, 0, 32, 34, -22, '#D7AE80', 14)
      thread(c, -34, -22, 0, 32, 34, -22, ink, 2)
      break
    case '原木猫爬架':
      box(c, -32, 26, 64, 10, 4, '#E8C296', ink, 2)
      box(c, -6, -24, 12, 50, 4, '#DFB687', ink, 1.8)
      oval(c, 0, -26, 22, 10, '#F4D4AB'); pawPrint(c, 0, -26, .6, '#CE9B6B')
      break
    case '猫爪喂食柜':
      box(c, -30, -10, 60, 42, 8, '#E8C296', ink, 2)
      oval(c, -12, -10, 10, 5, '#F4B6C2'); oval(c, 12, -10, 10, 5, '#B2D9EE')
      pawPrint(c, 0, 12, .7, '#E896A6')
      break
    case '甜品小吧台':
      box(c, -34, -8, 68, 40, 8, '#FFF2DC', ink, 2)
      box(c, -36, -12, 72, 10, 5, '#E4B888', ink, 2)
      box(c, -34, -2, 68, 10, 4, '#FBD7DF')
      break
    case '原木小书架':
      box(c, -30, -26, 60, 58, 7, '#E8C296', ink, 2)
      box(c, -24, -18, 48, 18, 3, '#FFF6E8'); box(c, -24, 6, 48, 18, 3, '#FFF6E8')
      box(c, -20, -14, 8, 14, 2, '#F4B6C2'); box(c, -10, -14, 8, 14, 2, '#B2D9EE'); box(c, 0, -14, 8, 14, 2, '#BCE0B8')
      break
    case '墙面小搁板':
      box(c, -32, 2, 64, 10, 4, '#E8C296', ink, 2)
      box(c, -18, -14, 16, 16, 5, '#F8C6D0', ink, 1.7)
      box(c, 6, -16, 14, 18, 4, '#F5E1C2', ink, 1.7)
      break
    // 四层主题专属贴纸绘本风新增配件
    case '观星望远镜':
      // 木质三脚架 + 奶蓝金色复古小望远镜
      c.strokeStyle = ink; c.lineWidth = 4.6
      c.beginPath(); c.moveTo(-2, -6); c.lineTo(-24, 34); c.moveTo(2, -6); c.lineTo(24, 34); c.moveTo(0, -6); c.lineTo(0, 32); c.stroke()
      c.strokeStyle = '#DFB182'; c.lineWidth = 2.6
      c.beginPath(); c.moveTo(-2, -6); c.lineTo(-24, 34); c.moveTo(2, -6); c.lineTo(24, 34); c.moveTo(0, -6); c.lineTo(0, 32); c.stroke()
      oval(c, 0, -8, 7, 7, '#F0C77A')
      c.beginPath(); c.arc(0, -8, 6.5, 0, Math.PI * 2); c.strokeStyle = ink; c.lineWidth = 1.8; c.stroke()
      c.save(); c.translate(0, -14); c.rotate(-0.42)
      // 镜筒主体（奶蓝 + 金箍 + 目镜 + 镜头星光）
      box(c, -30, -8, 56, 16, 7, '#B8D9EE', ink, 2.2)
      box(c, -34, -5, 10, 10, 4, '#F5D693', ink, 1.8)
      box(c, 16, -10, 16, 20, 6, '#F5D693', ink, 2)
      box(c, -4, -9, 6, 18, 2, '#F4C57A', ink, 1.4)
      oval(c, 31, 0, 3.5, 8.5, '#E4F5FF')
      sparkle(c, 38, -10, 4.5, '#FFE88A')
      c.restore()
      break
    case '暖黄星星灯':
      // 柔和弯弧细线挂满发光小星星与小弯月
      thread(c, -42, -14, 0, 10, 42, -14, ink, 1.6)
      for (const [sx, sy, r] of [[-30, -4, 7.5], [-15, 2, 6], [0, 6, 9], [15, 2, 6], [30, -4, 7.5]]) {
        c.beginPath(); c.moveTo(sx, sy - 6); c.lineTo(sx, sy + 6); c.strokeStyle = ink; c.lineWidth = 1.2; c.stroke()
        oval(c, sx, sy + 10, r * 1.45, r * 1.45, 'rgba(255,235,148,.42)')
        sparkle(c, sx, sy + 10, r, '#FFE47A')
        oval(c, sx, sy + 10, r * 0.48, r * 0.48, '#FFFCE0')
      }
      break
    case '软糯抱枕堆':
      // 三枚叠放马卡龙云朵/小猫耳抱枕
      box(c, -30, -4, 34, 28, 12, '#F8C6D0', ink, 2.1)
      oval(c, -13, 10, 9, 6, '#FDE2E8')
      box(c, -2, -2, 32, 26, 11, '#CFE5F5', ink, 2.1)
      pawPrint(c, 14, 11, 0.55, '#9EC4E0')
      // 上层奶黄猫耳小圆抱枕
      oval(c, -10, -22, 6, 8, '#FCE4A6'); oval(c, 10, -22, 6, 8, '#FCE4A6')
      oval(c, 0, -10, 21, 16, '#FFF2C8')
      c.beginPath(); c.ellipse(0, -10, 21, 16, 0, 0, Math.PI * 2); c.strokeStyle = ink; c.lineWidth = 2.1; c.stroke()
      oval(c, -7, -11, 1.8, 2.2, ink); oval(c, 7, -11, 1.8, 2.2, ink)
      oval(c, -11, -8, 3, 1.8, '#F6A8B8'); oval(c, 11, -8, 3, 1.8, '#F6A8B8')
      thread(c, -3, -8, 0, -5, 3, -8, ink, 1.5)
      break
    case '立式逗猫棒架':
      // 原木底座插筒 + 羽毛与铃铛彩带逗猫棒
      oval(c, 0, 28, 22, 9, '#DFB484')
      box(c, -14, -4, 28, 32, 8, '#EBC598', ink, 2.1)
      pawPrint(c, 0, 12, 0.55, '#CC9466')
      // 左侧小粉羽毛棒
      c.beginPath(); c.moveTo(-4, -4); c.quadraticCurveTo(-18, -28, -26, -34)
      c.strokeStyle = ink; c.lineWidth = 2.8; c.stroke()
      thread(c, -26, -34, -30, -18, -24, -10, '#C9A17A', 1.5)
      oval(c, -24, -8, 7, 10, '#F7A8B8'); oval(c, -24, -15, 4, 4, '#FFE07D')
      // 右侧暖黄小铃铛星星棒
      c.beginPath(); c.moveTo(5, -4); c.quadraticCurveTo(18, -26, 26, -32)
      c.strokeStyle = ink; c.lineWidth = 2.8; c.stroke()
      thread(c, 26, -32, 30, -16, 24, -8, '#C9A17A', 1.5)
      sparkle(c, 24, -6, 8, '#FFE17D')
      oval(c, 24, -14, 4.5, 4.5, '#F4C57A')
      break
    case '陶瓷食盆':
      // 原木防滑托盘 + 奶油陶瓷双猫耳食盆 + 满满猫粮
      box(c, -34, 14, 68, 12, 6, '#DFB587', ink, 2)
      // 左碗（浅粉）
      oval(c, -15, 0, 14, 6, '#C8854B')
      box(c, -29, 0, 28, 16, 7, '#FBD7DF', ink, 2)
      oval(c, -15, -2, 11, 4.2, '#D9985A')
      oval(c, -19, -3, 2.2, 1.4, '#FFE0AA'); oval(c, -12, -2, 2.2, 1.4, '#FFE0AA')
      // 右碗（奶黄）
      oval(c, 15, 0, 14, 6, '#C8854B')
      box(c, 1, 0, 28, 16, 7, '#FFF1C8', ink, 2)
      oval(c, 15, -2, 11, 4.2, '#D9985A')
      oval(c, 12, -3, 2.2, 1.4, '#FFE0AA'); oval(c, 18, -2, 2.2, 1.4, '#FFE0AA')
      break
    case '猫咪小水碗':
      // 浅蓝陶瓷猫耳饮水碗 + 透亮水波与小鱼倒影
      oval(c, 0, 18, 28, 10, '#E8D8C3')
      oval(c, -16, -6, 6, 8, '#B8DDF2'); oval(c, 16, -6, 6, 8, '#B8DDF2')
      box(c, -24, -4, 48, 22, 10, '#C5E4F6', ink, 2.2)
      oval(c, 0, -4, 21, 7.5, '#8CCAF0')
      oval(c, -4, -5, 11, 3.2, '#E6F7FF')
      sparkle(c, 10, -7, 3.8, '#FFFFFF')
      pawPrint(c, 0, 9, 0.45, '#86B7D6')
      break
    case '小门花环':
      // 挂在 1F 拱门上的治愈绿叶樱花欢迎花环
      oval(c, 0, 0, 22, 22, '#92C18B')
      c.beginPath(); c.arc(0, 0, 22, 0, Math.PI * 2); c.strokeStyle = ink; c.lineWidth = 2.2; c.stroke()
      oval(c, 0, 0, 12, 12, '#FFF5E2')
      c.beginPath(); c.arc(0, 0, 12, 0, Math.PI * 2); c.strokeStyle = '#6B9967'; c.lineWidth = 1.6; c.stroke()
      flower(c, -15, -8, 6.5, '#F8B6C4')
      flower(c, 15, -6, 6.5, '#FFF1B8')
      flower(c, -10, 14, 6, '#FFF1B8')
      flower(c, 12, 13, 6.5, '#F8B6C4')
      // 顶部粉色小蝴蝶结
      oval(c, -6, -21, 6, 4, '#F49FB0'); oval(c, 6, -21, 6, 4, '#F49FB0'); oval(c, 0, -21, 3.2, 3.2, '#E07E92')
      break
    // ── 四层功能主题扩充贴纸绘本风配件（18 件精灵图集兜底矢量精绘）──
    case '自动饮水机':
      oval(c, 0, 22, 34, 11, '#E2B888')
      c.beginPath(); c.ellipse(0, 22, 34, 11, 0, 0, Math.PI * 2); c.strokeStyle = ink; c.lineWidth = 1.9; c.stroke()
      oval(c, -18, -10, 7, 9, '#FFF7E8'); oval(c, 18, -10, 7, 9, '#FFF7E8')
      box(c, -26, -8, 52, 26, 12, '#FFF9EE', ink, 2)
      oval(c, 0, -6, 22, 8, '#B8E0F4')
      thread(c, 12, -8, 14, -30, 2, -26, '#96CBE6', 4)
      thread(c, 2, -26, -1, -16, 0, -6, '#D9F3FF', 3)
      break
    case '猫粮收纳推车':
      box(c, -26, -18, 52, 46, 7, '#E6BE90', ink, 2)
      box(c, -20, -10, 40, 14, 4, '#F4D5AD', ink, 1.5)
      box(c, -20, 10, 40, 12, 4, '#F4D5AD', ink, 1.5)
      box(c, -16, -28, 16, 18, 5, '#F8C6D0', ink, 1.6)
      box(c, 4, -22, 14, 12, 4, '#C6E0EE', ink, 1.6)
      oval(c, -20, 32, 4.5, 4.5, '#A67A56'); oval(c, 20, 32, 4.5, 4.5, '#A67A56')
      break
    case '玄关暖光立灯':
      c.strokeStyle = ink; c.lineWidth = 3.2
      c.beginPath(); c.moveTo(0, -4); c.lineTo(-16, 36); c.moveTo(0, -4); c.lineTo(16, 36); c.moveTo(0, -4); c.lineTo(0, 32); c.stroke()
      oval(c, 0, -20, 26, 20, 'rgba(255,232,162,.35)')
      c.beginPath(); c.moveTo(-14, -34); c.lineTo(14, -34); c.lineTo(22, -8); c.lineTo(-22, -8); c.closePath()
      c.fillStyle = '#FCE2C4'; c.fill(); c.strokeStyle = ink; c.lineWidth = 2; c.stroke()
      break
    case '猫咪食谱挂画':
      box(c, -24, -30, 48, 60, 6, '#DFB384', ink, 2.2)
      box(c, -18, -24, 36, 48, 4, '#FFF9EE', '#C49A6E', 1.4)
      oval(c, 0, -10, 10, 5.5, '#A6C8DC')
      box(c, -12, 2, 10, 16, 3, '#E8F3FA', ink, 1.4)
      pawPrint(c, 7, 10, 0.55, '#E997A6')
      break
    case '原木猫咪跑轮':
      box(c, -26, 22, 52, 12, 5, '#DDA978', ink, 2)
      oval(c, 0, -4, 30, 30, '#E9C396')
      c.beginPath(); c.arc(0, -4, 30, 0, Math.PI * 2); c.strokeStyle = ink; c.lineWidth = 2.2; c.stroke()
      oval(c, 0, -4, 21, 21, '#D2A16E')
      oval(c, 0, -4, 16, 16, '#FFF7E8')
      c.beginPath(); c.arc(0, -4, 16, 0, Math.PI * 2); c.strokeStyle = ink; c.lineWidth = 1.6; c.stroke()
      break
    case '毛绒钻钻隧道':
      box(c, -30, -14, 62, 34, 16, '#B8DFCF', ink, 2.1)
      oval(c, -20, 3, 18, 18, '#FFF7EA')
      c.beginPath(); c.arc(-20, 3, 18, 0, Math.PI * 2); c.strokeStyle = ink; c.lineWidth = 2; c.stroke()
      oval(c, -20, 3, 12, 12, '#8EB9A7')
      thread(c, -20, -9, -20, -2, -20, 3, ink, 1.3)
      oval(c, -20, 5, 5, 5, '#F5A9B8')
      break
    case '墙面猫咪跳板':
      box(c, -32, -22, 28, 12, 5, '#E8C296', ink, 1.8)
      box(c, 2, -4, 28, 12, 5, '#E8C296', ink, 1.8)
      box(c, -26, 14, 28, 12, 5, '#E8C296', ink, 1.8)
      break
    case '彩球氛围落地灯':
      oval(c, 0, 32, 16, 6, '#DFB384')
      thread(c, 0, 30, 0, 4, 0, -18, ink, 3)
      oval(c, 0, -26, 11, 11, '#F8B9C6')
      oval(c, -16, -6, 10, 10, '#FCE49E')
      oval(c, 16, 2, 10, 10, '#B9E2CC')
      break
    case '香薰床头小几':
      box(c, -22, 0, 5, 32, 2, '#D8A778', ink, 1.6)
      box(c, 17, 0, 5, 32, 2, '#D8A778', ink, 1.6)
      oval(c, 0, -2, 28, 10, '#EBC496')
      c.beginPath(); c.ellipse(0, -2, 28, 10, 0, 0, Math.PI * 2); c.strokeStyle = ink; c.lineWidth = 2; c.stroke()
      box(c, -16, -18, 12, 14, 4, '#C8E4EE', ink, 1.5)
      box(c, 4, -14, 14, 10, 4, '#FFF7E8', ink, 1.5)
      box(c, -16, 14, 32, 10, 4, '#F7C2CC', ink, 1.5)
      break
    case '月亮暖光小夜灯':
      oval(c, -10, 32, 18, 6, '#E2B788')
      thread(c, -14, 30, -16, -34, 8, -28, ink, 3)
      oval(c, 10, -12, 18, 18, 'rgba(255,232,148,.42)')
      oval(c, 8, -12, 11, 11, '#FFE799')
      oval(c, 13, -15, 8, 8, '#FFF7E8')
      oval(c, 8, -2, 16, 6, '#FFFDF7')
      break
    case '羽毛捕梦网':
      c.beginPath(); c.arc(0, -12, 18, 0, Math.PI * 2); c.strokeStyle = '#C99E72'; c.lineWidth = 3; c.stroke()
      c.beginPath(); c.arc(0, -12, 18, 0, Math.PI * 2); c.strokeStyle = ink; c.lineWidth = 1.4; c.stroke()
      for (const [fx, col] of [[-14, '#F7BAC6'], [0, '#FCE3A2'], [14, '#F7BAC6']] as const) {
        thread(c, fx, 6, fx, 14, fx, 20, '#B58962', 1.4)
        oval(c, fx, 26, 4.5, 9, col)
      }
      break
    case '助眠留声机柜':
      box(c, -26, -4, 52, 36, 8, '#E6BE90', ink, 2)
      box(c, -18, 10, 36, 16, 3, '#FFF6E8')
      box(c, -14, 12, 6, 12, 1.5, '#F5B8C4'); box(c, -6, 12, 6, 12, 1.5, '#B6D9EE'); box(c, 2, 12, 6, 12, 1.5, '#FCE2A2')
      oval(c, -4, -18, 12, 12, '#F3CE8A')
      c.beginPath(); c.arc(-4, -18, 12, 0, Math.PI * 2); c.strokeStyle = ink; c.lineWidth = 1.8; c.stroke()
      break
    case '观星小茶几':
      box(c, -22, 10, 6, 18, 2, '#D8A778', ink, 1.6)
      box(c, 16, 10, 6, 18, 2, '#D8A778', ink, 1.6)
      oval(c, 0, 6, 36, 14, '#EBC496')
      c.beginPath(); c.ellipse(0, 6, 36, 14, 0, 0, Math.PI * 2); c.strokeStyle = ink; c.lineWidth = 2; c.stroke()
      oval(c, 4, -8, 11, 9, '#CBBCE4')
      oval(c, -16, -2, 8, 6, '#FFF7E8')
      break
    case '星月手绘挂毯':
      thread(c, -24, -22, 0, -34, 24, -22, ink, 1.6)
      box(c, -28, -24, 56, 5, 2.5, '#D7A87A', ink, 1.6)
      c.beginPath(); c.moveTo(-22, -19); c.lineTo(22, -19); c.lineTo(22, 16); c.lineTo(0, 28); c.lineTo(-22, 16); c.closePath()
      c.fillStyle = '#9FB4D6'; c.fill(); c.strokeStyle = ink; c.lineWidth = 2; c.stroke()
      oval(c, -6, -4, 7, 7, '#FFE488'); oval(c, -3, -6, 5.5, 5.5, '#9FB4D6')
      sparkle(c, 10, -8, 4, '#FFF2B8')
      break
    case '星球玻璃夜灯':
      box(c, -14, 16, 28, 16, 5, '#DFB384', ink, 1.8)
      oval(c, 0, -6, 20, 20, '#FDE39C')
      c.beginPath(); c.arc(0, -6, 20, 0, Math.PI * 2); c.strokeStyle = ink; c.lineWidth = 2; c.stroke()
      c.save(); c.translate(0, -6); c.rotate(-0.28)
      c.beginPath(); c.ellipse(0, 0, 32, 8, 0, 0, Math.PI * 2); c.strokeStyle = '#F3C776'; c.lineWidth = 4; c.stroke()
      c.restore()
      break
    case '多肉星空花盆':
      oval(c, 0, 6, 28, 24, '#B9C2E6')
      c.beginPath(); c.ellipse(0, 6, 28, 24, 0, 0, Math.PI * 2); c.strokeStyle = ink; c.lineWidth = 2; c.stroke()
      oval(c, -6, -6, 10, 10, '#8CC19A'); oval(c, 8, -4, 9, 9, '#A7D4A2'); oval(c, 0, -14, 8, 8, '#7FAF88')
      sparkle(c, -14, 10, 4, '#FFE588')
      break
    case '星月云朵地毯':
      oval(c, 0, 0, 42, 26, '#C4BBE0')
      oval(c, 0, 0, 34, 20, '#FFF8EC')
      oval(c, -8, 0, 9, 9, '#FFE38A'); oval(c, -5, -2, 7.5, 7.5, '#FFF8EC')
      sparkle(c, 14, -4, 4.5, '#FFE38A'); sparkle(c, 10, 8, 3.5, '#FFE38A')
      break
    case '星象地球仪柜':
      box(c, -32, -2, 64, 34, 7, '#E6BE90', ink, 2)
      pawPrint(c, -16, 15, 0.45, '#E596A6'); pawPrint(c, -2, 15, 0.45, '#E596A6')
      oval(c, 14, -20, 14, 14, '#9AC4E0')
      c.beginPath(); c.arc(14, -20, 14, 0, Math.PI * 2); c.strokeStyle = ink; c.lineWidth = 1.9; c.stroke()
      break
  }
  c.restore()
}
