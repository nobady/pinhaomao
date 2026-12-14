import type { Point } from '../core/types'
import { oval, type Ctx, type Rect } from './drawUtils'
import { worldToIso, type IsoDiamond } from './isoDiorama'
import type { PlacedFurniture } from './roomLayout'
import { roomArt, roomArtSize, roomArtSource } from './roomArt'
import type { RoamPose } from './catRoam'

type Paint = string | CanvasGradient
type WallPoint = (along: number, height: number) => Point
const tau = Math.PI * 2
const wood = '#805039'
const trim = '#C58756'
const FLOOR_MOOD = [
  { beam: 'rgba(255,242,192,.17)', beamMid: 'rgba(255,232,174,.06)', mote: '#FFF4C8', sparkle: '#FFFCE4' },
  { beam: 'rgba(255,248,204,.16)', beamMid: 'rgba(232,248,208,.06)', mote: '#FFF7CE', sparkle: '#FFFFFF' },
  { beam: 'rgba(255,224,218,.16)', beamMid: 'rgba(255,212,216,.06)', mote: '#FFD5E2', sparkle: '#FFF4F6' },
  { beam: 'rgba(224,232,255,.20)', beamMid: 'rgba(255,238,196,.08)', mote: '#FFE89B', sparkle: '#EEF3FF' },
] as const

// 房间以地板边长为单位。相机绕中心公转，所有平面和互动脚点共用同一透视除法。
const distance = 1.46
// 拓宽地板，猫咪和家具仍按各自的像素尺寸绘制，给中间留出走道。
const unit = 414
// 与全景自下而上的杏、绿、粉、紫墙面对应，分包加载时也能辨别楼层。
const plaster = ['#FFDEA9', '#DEF0C6', '#FDD3D7', '#D8C7E5']
const corners = [[0, 0], [1, 0], [1, 1], [0, 1]]

function polygon(c: Ctx, points: Point[], fill: Paint, edge = '', width = 1) {
  c.beginPath()
  c.moveTo(points[0].x, points[0].y)
  for (let i = 1; i < points.length; i++) c.lineTo(points[i].x, points[i].y)
  c.closePath()
  c.fillStyle = fill
  c.fill()
  if (edge) {
    c.strokeStyle = edge
    c.lineWidth = width
    c.stroke()
  }
}

function line(c: Ctx, a: Point, b: Point, color: Paint, width: number) {
  c.beginPath()
  c.moveTo(a.x, a.y)
  c.lineTo(b.x, b.y)
  c.strokeStyle = color
  c.lineWidth = width
  c.stroke()
}

// Canvas 2D 只能做仿射变换。把每格拆成两个三角形，三个顶点与三维投影逐一对齐。
function texture(c: Ctx, image: HTMLImageElement, src: Rect, at: WallPoint, cols: number, rows: number, bounds: Rect) {
  const w = src.w / cols, h = src.h / rows
  const triangle = (a: Point, b: Point, d: Point, sx: number, sy: number, sign: number) => {
    c.save()
    c.transform((b.x - a.x) / w, (b.y - a.y) / w, (d.x - a.x) / h, (d.y - a.y) / h, a.x, a.y)
    // 三角边缘向邻格覆盖一像素，避免移动端抗锯齿在接缝处露出白线。
    c.beginPath()
    c.moveTo(-1, -1)
    c.lineTo(w + 3, -1)
    c.lineTo(-1, h + 3)
    c.closePath()
    c.clip()
    if (sign < 0) {
      c.translate(w, h)
      c.scale(-1, -1)
    }
    c.drawImage(image, sx - 1, sy - 1, w + 2, h + 2, -1, -1, w + 2, h + 2)
    c.restore()
  }
  const row = (j: number) => Array.from({ length: cols + 1 }, (_, i) => at(i / cols, j / rows))
  let top = row(0)
  for (let j = 0; j < rows; j++) {
    const bottom = row(j + 1)
    for (let i = 0; i < cols; i++) {
      const a = top[i], b = top[i + 1], d = bottom[i], e = bottom[i + 1]
      // 近景延伸到屏外的地板占比很大，仅向小游戏画布提交可见网格。
      if (Math.min(a.x, b.x, d.x, e.x) > bounds.x + bounds.w || Math.max(a.x, b.x, d.x, e.x) < bounds.x ||
          Math.min(a.y, b.y, d.y, e.y) > bounds.y + bounds.h || Math.max(a.y, b.y, d.y, e.y) < bounds.y) continue
      triangle(a, b, d, src.x + i * w, src.y + j * h, 1)
      triangle(e, d, b, src.x + i * w, src.y + j * h, -1)
    }
    top = bottom
  }
}

export class PlayroomView {
  private readonly sin: number
  private readonly cos: number

  private readonly wallHeight: number
  private readonly floorDepth: number
  private readonly vertical: number

  constructor(private readonly h: number, yaw: number, private readonly tilt = 0, readonly floor = 0) {
    this.sin = Math.sin(yaw)
    this.cos = Math.cos(yaw)
    // 保持立柱竖直。视点升高时地板纵深增加，直立物体的可见高度同时缩短。
    this.vertical = unit * (1 - .29 * tilt)
    // 仅顶层有抬高的山墙。下三层沿用原有净高和活动空间。
    this.wallHeight = h * (floor === 3 ? .508 : .435) / unit
    // 短屏也要留出高台上表面，避免最低视点钻到台板下方。
    // 长屏上限制前后缩放，避免地毯和跳台随屏高拉长。
    this.floorDepth = Math.min(distance * unit * .95, Math.max(h * (.395 + .225 * tilt), this.vertical * .54))
  }

  project(u: number, v: number, height = 0) {
    const x = u - .5, z = v - .5
    const depth = this.sin * x + this.cos * z
    const scale = distance / (distance - depth)
    return {
      x: 195 + (this.cos * x - this.sin * z) * unit * scale,
      y: this.h * (.66 - this.tilt * .115) + this.floorDepth * (scale - 1) - height * this.vertical * scale,
      depth, scale
    }
  }

  private wall(c: Ctx, side: number, bounds: Rect, image?: HTMLImageElement) {
    const [u, v] = corners[side], [endU, endV] = corners[(side + 1) % 4]
    // 屋面沿墙顶向上展开。相邻两面用同一根角梁，转到墙角时也不会错位。
    const at = (s: number, y: number, span = 1) => this.project(
      .5 + (u - .5 + (endU - u) * s) * span, .5 + (v - .5 + (endV - v) * s) * span, y)

    const left = at(0, 0), right = at(1, 0)
    // 近墙会挡住视线；它的两个角点在屏幕上左右颠倒。
    if (right.x - left.x < .5) return
    const height = this.wallHeight
    const topLeft = at(0, height), topRight = at(1, height)
    const roof = (s: number, t: number) => {
      // 把覆盖顶部安全区的额外高度留给上方木板，减轻檐口附近灯泡的拉伸。
      const rise = (1 - t) * (1 - .6 * t)
      return at(s, height + rise * this.h * .59 / unit, 1 + rise * .43)
    }
    polygon(c, [roof(0, 0), roof(1, 0), topRight, topLeft], '#AE7954')
    polygon(c, [left, right, topRight, topLeft], plaster[this.floor])
    if (image) {
      // 每层占两行，按后墙、右拱门、画墙、左拱门排列。各边留两像素供三角网格采样。
      const slot = this.floor % 2
      const src = { x: (side % 2) * 540 + 2, y: slot * 640 + Math.floor(side / 2) * 320 + 2, w: 536, h: 316 }
      // 固定采样位置，消除跨越分格阈值时墙纹相对挂件的跳动。
      // 屋面沿墙顶铺开，固定网格避免转动时灯串随分格数变化而抖动。
      texture(c, image, { x: slot * 540 + 2, y: 1282, w: 536, h: 220 }, roof, 8, 5, bounds)
      texture(c, image, src, (x, y) => at(x, height * (1 - y)), 10, 3, bounds)
    } else {
      // 分包尚未就绪时保留相同的墙脚与轮廓，贴图到达后镜头无需重置。
      polygon(c, [left, right, at(1, height * .05), at(0, height * .05)], '#E0AC7C', trim)
      if (this.floor === 3 && side === 0) {
        // 窗台在加载期间也可互动，按同一投影画出落脚处，避免猫咪悬空。
        const sill = this.sillRise / unit
        const arch = Array.from({ length: 13 }, (_, i) => {
          const angle = i * Math.PI / 12
          return at(.5 - .12 * Math.cos(angle), height * (.62 + .14 * Math.sin(angle)))
        })
        polygon(c, [at(.38, sill), ...arch, at(.62, sill)], '#FFF8D7', trim, 3)
        line(c, at(.365, sill), at(.635, sill), wood, 5)
      }
    }
    // 墙角实时环境光遮蔽（Corner AO）与墙脚接地柔影，消除四面平面贴图拼接的“纸板盒感”
    const cornerSpan = 0.095
    const drawCornerAO = (s0: number, s1: number) => {
      const p0 = at(s0, 0), p1 = at(s1, 0), p2 = at(s1, height), p3 = at(s0, height)
      // 立柱是竖直的，侧看时也只在水平方向渐变，避免投影颜色在整面墙闪动。
      const g = c.createLinearGradient(p0.x, p0.y, p1.x, p0.y)
      g.addColorStop(0, 'rgba(86,48,30,.22)')
      g.addColorStop(1, 'rgba(86,48,30,0)')
      polygon(c, [p0, p1, p2, p3], g)
    }
    drawCornerAO(0, cornerSpan)
    drawCornerAO(1, 1 - cornerSpan)

    // 墙脚落向木地板的柔和接地阴影带，让墙体稳稳扎根在地板上
    const inset = 0.055
    const fL = this.project(u + (0.5 - u) * inset, v + (0.5 - v) * inset, 0)
    const fR = this.project(endU + (0.5 - endU) * inset, endV + (0.5 - endV) * inset, 0)
    // 取墙脚法向作为渐变方向，避免侧墙的阴影在半途变成一片实色。
    const dx = right.x - left.x, dy = right.y - left.y
    const k = ((fL.y - left.y) * dx - (fL.x - left.x) * dy) / (dx * dx + dy * dy)
    const baseG = c.createLinearGradient(left.x, left.y, left.x - dy * k, left.y + dx * k)
    baseG.addColorStop(0, 'rgba(78,44,26,.24)')
    baseG.addColorStop(1, 'rgba(78,44,26,0)')
    polygon(c, [left, right, fR, fL], baseG)

    // 角梁落在立柱上。保留墙图原有的顶梁木纹，只补梁底的暗边和下方的投影。
    line(c, roof(0, 0), topLeft, '#74442E', 2.2)
    line(c, left, topLeft, '#7E4D36', 1.8)
    line(c, topLeft, topRight, '#6E412B', 2.2)
    polygon(c, [topLeft, topRight, at(1, height * .972), at(0, height * .972)], image ? 'rgba(113,55,29,.09)' : trim)
    polygon(c, [at(0, height * .972), at(1, height * .972), at(1, height * .942), at(0, height * .942)], 'rgba(98,48,26,.16)')
  }

  draw(c: Ctx, bounds: Rect, atlas?: HTMLImageElement) {
    c.save()
    c.lineJoin = 'round'
    c.lineCap = 'round'
    // 旧包房间图是 720×1280，不能按新图集的区域采样。
    const image = atlas && typeof c.transform === 'function' && (atlas.naturalWidth || atlas.width) === 1080 && (atlas.naturalHeight || atlas.height) === 1920 ? atlas : undefined
    c.fillStyle = '#E5C39A'
    c.fillRect(bounds.x, bounds.y, bounds.w, bounds.h)
    // 地板延伸至前墙外。固定细分让木板缝在近景也尽量贴合脚点，背墙以外的格子无需提交。
    const ground = (u: number, v: number) => this.project(u, v)
    if (image) {
      const top = Math.max(bounds.y, Math.min(...corners.map(([u, v]) => ground(u, v).y)) - 1)
      texture(c, image, { x: 2, y: 1506, w: 1076, h: 412 }, (x, y) => ground(2 * x - .5, 2 * y - .5),
        20, 20, { ...bounds, y: top, h: bounds.y + bounds.h - top })
    } else {
      for (let i = -5; i <= 15; i++) line(c, ground(-.5, i / 10), ground(1.5, i / 10), '#B7825E', .85)
    }
    this.windowLight(c)
    for (let side = 0; side < corners.length; side++) this.wall(c, side, bounds, image)
    // 四层明暗已烘焙进对应的墙地材质，避免全屏渐变随屏幕移动并重复混色。
    c.restore()
  }

  // 光源跟随实际开口，亮部落在地板上，随墙地贴图缓存。
  private windowLight(c: Ctx) {
    const mood = FLOOR_MOOD[this.floor]
    const isAttic = this.floor === 3
    const p0 = isAttic ? this.project(0.36, 0.04, 0) : this.project(0.96, 0.34, 0)
    const p1 = isAttic ? this.project(0.64, 0.04, 0) : this.project(0.96, 0.66, 0)
    const p2 = isAttic ? this.project(0.74, 0.54, 0) : this.project(0.46, 0.72, 0)
    const p3 = isAttic ? this.project(0.26, 0.54, 0) : this.project(0.46, 0.28, 0)
    const bg = c.createLinearGradient((p0.x + p1.x) * 0.5, (p0.y + p1.y) * 0.5, (p2.x + p3.x) * 0.5, (p2.y + p3.y) * 0.5)
    bg.addColorStop(0, mood.beam)
    bg.addColorStop(0.62, mood.beamMid)
    bg.addColorStop(1, 'rgba(255,244,210,0)')
    if (isAttic) {
      // 十字窗棂把月光分成四块，所有角点都在地面坐标中计算。
      const at = (s: number, t: number) => this.project(.5 + (s - .5) * (.25 + t * .16), .04 + t * .61)
      for (const x of [0, .53]) for (const y of [0, .53]) {
        polygon(c, [at(x, y), at(x + .47, y), at(x + .47, y + .47), at(x, y + .47)], bg)
      }
    } else {
      polygon(c, [p0, p1, p2, p3], bg)
    }
  }

  drawAtmosphere(c: Ctx, bounds: Rect, now: number) {
    // 灯晕已随灯珠绘入贴图，只有浮尘需要逐帧更新。
    const mood = FLOOR_MOOD[this.floor]
    c.save()
    for (let i = 0; i < 12; i++) {
      const phase = now / (3200 + (i % 4) * 750) + i * 1.73
      const u = 0.14 + ((i * 0.29 + Math.sin(phase) * 0.07) % 0.72 + 0.72) % 0.72
      const v = 0.14 + ((i * 0.41 + Math.cos(phase * 0.85) * 0.07) % 0.72 + 0.72) % 0.72
      const hFrac = (((i * 0.19 - now / 18000) % 1) + 1) % 1
      const ht = this.wallHeight * (0.14 + hFrac * 0.72)
      const pt = this.project(u, v, ht)
      if (pt.x < bounds.x - 10 || pt.x > bounds.x + bounds.w + 10 || pt.y < bounds.y - 10 || pt.y > bounds.y + bounds.h + 10) continue
      const tw = 0.42 + 0.58 * Math.sin(now / 820 + i * 2.3)
      const rad = (i % 3 === 0 ? 2.8 : 1.9) * pt.scale
      c.globalAlpha = (this.floor === 3 ? 0.68 : 0.46) * tw
      oval(c, pt.x, pt.y, rad, this.floor === 2 ? rad * 0.65 : rad, mood.mote)
      c.globalAlpha = 0.75 * tw
      oval(c, pt.x, pt.y, rad * 0.45, rad * 0.45, mood.sparkle)
    }
    c.restore()
  }

  // 漫步仍使用原有地面坐标。先还原脚下位置，再单独扣除台面高度，避免转动时猫飞离跳台。
  cat(r: RoamPose, diamond: IsoDiamond, box: Rect) {
    const rise = r.rise ?? 0
    const floor = worldToIso(diamond, r.x - box.x, r.y + rise - box.y, box.w, box.h)
    const foot = this.project(floor.u, floor.v, rise / unit)
    const tunnel = r.spotId === '趣味穿行猫隧道'
    let direction = r.face * this.cos
    let travelDepth = r.travelDepth
    if (tunnel) {
      // 沿隧道轴线看向出口，视角转过另一侧时朝向也要翻转。
      direction = this.project(floor.u - .01 * tubeAxis.u, floor.v - .01 * tubeAxis.v).x - foot.x
    } else if (travelDepth !== undefined) {
      // 寻路平面的横纵比例与镜头不同，投影前方一个单位点得到真实屏幕行进方向。
      const dx = Math.sqrt(Math.max(0, 1 - travelDepth * travelDepth)) * r.face
      const next = worldToIso(diamond, r.x - box.x + dx, r.y - box.y + travelDepth, box.w, box.h)
      const ahead = this.project(next.u, next.v)
      direction = ahead.x - foot.x
      travelDepth = (ahead.y - foot.y) / (Math.hypot(direction, ahead.y - foot.y) || 1)
    }
    // 前后距离改由相机决定，钻洞时保留缩身幅度。
    const size = tunnel ? .5 - .24 * Math.sin((r.spotProgress ?? 0) * Math.PI) : .5 - .1 * rise / highStep
    return { ...r, x: foot.x, y: foot.y, travelDepth, scale: size * foot.scale, face: direction < 0 ? -1 : 1 }
  }

  // 裁剪线垂直于当前投影轴线，绘制和摸猫使用同一侧的半平面。
  tunnelEdge(u: number, v: number, progress: number) {
    const t = Math.min(progress, 1 - progress)
    if (t < .1) return
    const d = progress < .5 ? tubeHalf : -tubeHalf
    const center = this.project(u, v, tubeRadius)
    const mouth = this.project(u + d * tubeAxis.u, v + d * tubeAxis.v, tubeRadius)
    const angle = Math.atan2(mouth.y - center.y, mouth.x - center.x)
    // 靠近时为头尾留空间，钻入后沿洞口遮住身体，避免管外残留一截尾巴。
    const offset = Math.min(0, (t - .24) / .14) * 28 * mouth.scale
    const dx = Math.cos(angle), dy = Math.sin(angle)
    const x = mouth.x + dx * offset, y = mouth.y + dy * offset
    return { x, y, angle, covers: (p: Point) => (p.x - x) * dx + (p.y - y) * dy < 0 }
  }

  // 窗台对应后墙原画下沿。点击时沿窗框左右两边插值，转到背面后不再留下隐形热区。
  get sillRise() { return this.wallHeight * unit * .225 }

  hitsWindow(p: Point) {
    const edge = (u: number) => this.project(u, 0, this.sillRise / unit)
    const left = edge(.365), right = edge(.635)
    if (right.x <= left.x || p.x < left.x || p.x > right.x) return false
    const t = (p.x - left.x) / (right.x - left.x)
    const sill = left.y + (right.y - left.y) * t
    const scale = left.scale + (right.scale - left.scale) * t
    return p.y <= sill + 5 && p.y >= sill - this.wallHeight * .54 * this.vertical * scale
  }

  // 两张地毯原画已经画入正视缩短，先还原实物纵深，再把四角和内部纹理投到同一地板。
  private surface(f: PlacedFurniture) {
    const { u, v, width } = f.iso!
    const size = roomArtSize(f.item.name)
    const w = width / unit, h = w * size.h / size.w
    return (s: number, t: number) => f.support === 'rug'
      ? this.project(u + (s - .5) * w, v + (t - .5) * h * 1.6)
      : this.project(u + (s - .5) * w, v, this.wallHeight * .78 - t * h)
  }

  place(f: PlacedFurniture): PlacedFurniture {
    if (!f.iso) return f
    const { u, v, rise } = f.iso
    const foot = this.project(u, v)
    const name = f.item.name
    // 原图高度和支撑高度均以世界单位存放，俯仰时共用竖直投影，不再混入固定屏幕像素。
    let w = f.w * foot.scale, h = f.h * foot.scale * this.vertical / unit
    let x = foot.x, y = foot.y - h * .44
    let quad: Point[] | undefined
    if (name === '壁挂猫跳台' || name === '多层实木猫爬架') {
      // 触区取实际两级台面与支架的投影，不让支架跟随包围盒中心移动。
      const tree = name === '多层实木猫爬架'
      const pts = []
      for (const [dx, level] of [[-.05, highStep], [.05, lowStep]]) {
        const radius = tree && dx < 0 ? .066 : .057
        for (const [a, b] of corners) {
          pts.push(this.project(u + dx + (2 * a - 1) * radius, v + (2 * b - 1) * radius, level / unit))
        }
        pts.push(this.project(u + dx, tree ? v : .012, tree ? 0 : level / unit - .1))
      }
      const xs = pts.map(p => p.x), ys = pts.map(p => p.y)
      w = Math.max(...xs) - Math.min(...xs)
      h = Math.max(...ys) - Math.min(...ys)
      x = Math.min(...xs) + w / 2
      y = Math.min(...ys) + h / 2
    } else if (name === '趣味穿行猫隧道') {
      // 两端各自按所在深度计算口径，近端不能借用管身中点的倍率。
      const a = this.project(u - tubeHalf * tubeAxis.u, v - tubeHalf * tubeAxis.v, tubeRadius)
      const b = this.project(u + tubeHalf * tubeAxis.u, v + tubeHalf * tubeAxis.v, tubeRadius)
      w = Math.abs(a.x - b.x) + tubeRadius * unit * (a.scale + b.scale)
      h = Math.abs(a.y - b.y) + tubeRadius * this.vertical * (a.scale + b.scale)
      x = (a.x + b.x) / 2
      y = (a.y + b.y) / 2
    } else if (f.support === 'rug' || f.support === 'wall') {
      const at = this.surface(f)
      quad = corners.map(([s, t]) => at(s, t))
      const center = at(.5, .5)
      x = center.x
      y = center.y
      w = 2 * Math.max(...quad.map(p => Math.abs(p.x - x)))
      h = 2 * Math.max(...quad.map(p => Math.abs(p.y - y)))
    } else if (f.support === 'beam') {
      // 吊床承托点位于篮底，灯和花篮从梁下挂起。两者都由同一竖直线定位。
      y = rise ? this.project(u, v, rise / unit).y - h * .29
        : this.project(u, v, this.wallHeight * .78).y + h / 2
    } else if (f.support === 'table') {
      // 茶几原图桌面与脚点相距 48 个逻辑单位，收起后由布局切回地板。
      y = this.project(u, v, 48 / unit).y - h * .36
    } else if (rise) {
      y = this.project(u, v, rise / unit).y - h * .08
    }
    const sortY = f.support === 'rug' ? 0 : f.support === 'table' ? foot.y + .5 : foot.y
    return { ...f, x, y, w, h, quad, footY: foot.y, groundY: foot.y, sortY }
  }

  hitsFurniture(f: PlacedFurniture, p: Point) {
    if (f.iso && f.item.name === '悬挂藤蔓与盆栽') {
      // 侧看时两盆会前后重叠，不能让原画整格遮住旁边的猫。
      const iso = f.iso
      return [-.25, .25].some(offset => {
        const { knot, w, h } = this.hangingPot(iso, offset)
        return Math.abs(p.x - knot.x) <= w / 2 && p.y >= knot.y && p.y <= knot.y + h
      })
    }
    if (!f.quad) return Math.abs(p.x - f.x) <= f.w / 2 && Math.abs(p.y - f.y) <= f.h / 2
    // 地毯和可见墙面都是顺时针凸四边形，不能用轴对齐外框吞掉角落里的猫。
    const q = f.quad
    if (f.support === 'wall' && q[1].x - q[0].x < .5) return false
    return q.every((a, i) => {
      const b = q[(i + 1) % 4]
      return (b.x - a.x) * (p.y - a.y) >= (b.y - a.y) * (p.x - a.x) - 1e-6
    })
  }

  private hangingPot(iso: NonNullable<PlacedFurniture['iso']>, offset: number) {
    const knot = this.project(iso.u + offset * iso.width / unit, iso.v, this.wallHeight * .78)
    const size = roomArtSize(iso.name)
    // 两盆各占半格，按各自的挂点深度还原图集像素比例。
    const w = iso.width * knot.scale / 2
    return { knot, w, h: size.h * w * 2 / size.w * this.vertical / unit }
  }

  // 投影地面上的两条半轴，阴影贴着实物底座，隧道的长轴也随管身转动。
  drawShadow(c: Ctx, f: PlacedFurniture) {
    if (!f.iso || f.support !== 'floor') return
    const { u, v, width } = f.iso
    const tunnel = f.item.name === '趣味穿行猫隧道'
    const du = tunnel ? tubeAxis.u : 1, dv = tunnel ? tubeAxis.v : 0
    const rx = tunnel ? tubeHalf + .045 : width * .63 / unit
    const ry = tunnel ? tubeRadius * 1.14 : rx * .61
    const p = this.project(u, v)
    const a = this.project(u + du * rx, v + dv * rx)
    const b = this.project(u - dv * ry, v + du * ry)
    c.save()
    // 透视除法在中心求导，避免近端和远端因采样距离不同而拉长。
    if (typeof c.transform === 'function') {
      c.transform((a.x - p.x) * p.scale / a.scale, (a.y - p.y) * p.scale / a.scale,
        (b.x - p.x) * p.scale / b.scale, (b.y - p.y) * p.scale / b.scale, p.x, p.y)
    } else {
      c.translate(p.x, p.y)
      c.scale(rx * unit * p.scale, ry * unit * p.scale * .55)
    }
    const shadow = c.createRadialGradient(0, 0, .08, 0, 0, 1)
    shadow.addColorStop(0, 'rgba(69,36,41,.45)')
    shadow.addColorStop(.52, 'rgba(96,49,35,.23)')
    shadow.addColorStop(1, 'rgba(124,66,46,0)')
    c.fillStyle = shadow
    c.fillRect(-1, -1, 2, 2)
    c.restore()
  }

  // 木板采用圆角倒边，侧面、顶面和木纹共享同一个局部坐标系。
  private board(c: Ctx, u: number, v: number, y: number, half: number, depth: number) {
    const r = .012
    const pts = (height: number) => [
      this.project(u-half+r, v-depth, height), this.project(u+half-r, v-depth, height),
      this.project(u+half, v-depth+r, height), this.project(u+half, v+depth-r, height),
      this.project(u+half-r, v+depth, height), this.project(u-half+r, v+depth, height),
      this.project(u-half, v+depth-r, height), this.project(u-half, v-depth+r, height)
    ]
    const top = pts(y), lower = pts(y - .025)
    const stroke = top[0].scale
    for (let i = 0; i < top.length; i++) {
      const j = (i + 1) % top.length
      if (top[i].x <= top[j].x) continue
      const shade = c.createLinearGradient(top[i].x, top[i].y, lower[i].x, lower[i].y)
      shade.addColorStop(0, i % 4 === 0 ? '#EAB67E' : '#D49D69')
      shade.addColorStop(1, i % 4 === 0 ? '#C58959' : '#A9694B')
      polygon(c, [top[i], top[j], lower[j], lower[i]], shade, wood, stroke)
    }
    const grain = c.createLinearGradient(top[0].x, top[0].y, top[4].x, top[4].y)
    grain.addColorStop(0, '#E9AF78')
    grain.addColorStop(.45, '#FFE9BD')
    grain.addColorStop(1, '#E2AA72')
    polygon(c, top, grain, wood, 1.15 * stroke)
    // 木纹沿台面生长，弧线控制点也随平面投影，避免侧看时变成画在屏幕上的横线。
    for (const z of [-.024, 0, .022]) {
      const a = this.project(u - half * .81, v + z, y)
      const b = this.project(u + half * .75, v + z * .8, y)
      const mid = this.project(u + z, v + z - .012, y)
      c.beginPath()
      c.moveTo(a.x, a.y)
      c.quadraticCurveTo(mid.x, mid.y, b.x, b.y)
      c.strokeStyle = z ? 'rgba(159,94,51,.44)' : '#FFF3CF'
      c.lineWidth = stroke
      c.stroke()
    }
  }

  drawFurniture(c: Ctx, f: PlacedFurniture) {
    if (!f.iso) return
    const { u, v } = f.iso
    const foot = this.project(u, v)
    const tree = f.item.name === '多层实木猫爬架'
    if (tree || f.item.name === '壁挂猫跳台') {
      // 壁挂台用入墙托架，只有落地爬架有底座。
      if (tree) this.board(c, u, v, .028, .088, .066)
      // 从背后看时托架仍需先远后近，侧面两根柱子重合时尤其明显。
      const steps = [[.05, lowStep / unit], [-.05, highStep / unit]]
      if (this.sin > 0) steps.reverse()
      for (const [offset, height] of steps) {
        const z = tree ? v : .012
        const base = this.project(u + offset, z, tree ? .026 : height - .105)
        if (!tree) {
          // 三角木撑的三个端点分别投到墙脚、墙钉和台板底部，侧视时不再悬空。
          const tip = this.project(u + offset, v + .023, height - .025)
          line(c, base, tip, wood, 7 * base.scale)
          line(c, base, tip, '#DDA671', 4.6 * base.scale)
        }
        const head = this.project(u + offset, z, height - .012)
        const thick = (tree ? 16 : 8.5) * base.scale
        line(c, base, head, wood, thick + 1.4)
        const shade = c.createLinearGradient(base.x - thick / 2, base.y, base.x + thick / 2, base.y)
        shade.addColorStop(0, '#9E6846')
        shade.addColorStop(.32, '#FFF0CA')
        shade.addColorStop(.72, '#D7A06C')
        shade.addColorStop(1, '#AE734A')
        line(c, base, head, shade, thick * .84)
        if (tree) {
          // 柔和编织剑麻抓绳斜纹（高光+阴影双层）
          for (let t = .045; t < height - .03; t += .016) {
            const p = this.project(u + offset, z, t)
            line(c, {x:p.x-thick*.36, y:p.y+1.2}, {x:p.x+thick*.36, y:p.y-1.2}, 'rgba(154,102,62,.72)', 1.0)
            line(c, {x:p.x-thick*.32, y:p.y+0.2}, {x:p.x+thick*.28, y:p.y-2.0}, 'rgba(255,244,212,.45)', .75)
          }
        }
        if (tree && offset < 0) {
          // 绒窝的软垫和缝线都沿上沿收口，和顶部落脚点共用高度。
          const ring = (y: number, radius: number) => Array.from({ length: 32 }, (_, i) =>
            this.project(u + offset + radius * Math.cos(i * tau / 32), v + radius * Math.sin(i * tau / 32), y))
          const rim = ring(height + .012, .066), lowRim = ring(height - .028, .062)
          for (let i = 0; i < rim.length; i++) {
            const j = (i + 1) % rim.length
            if (rim[i].x > rim[j].x) {
              const shadeCol = i % 2 === 0 ? '#D49A68' : '#C88E5C'
              polygon(c, [rim[i], lowRim[i], lowRim[j], rim[j]], shadeCol, '#B97E4E', 0.6)
            }
          }
          polygon(c, rim, '#FFE7C2', wood, 1.25 * base.scale)
          polygon(c, ring(height + .011, .053), '#D8A274', '#9A6340', 1.0)
          // 内层蓬松奶油毛绒垫 + 柔光高光
          const cushion = c.createRadialGradient(head.x, head.y, 0, head.x, head.y, .054 * unit * head.scale)
          cushion.addColorStop(0, '#FFF6DA')
          cushion.addColorStop(.64, '#F6CDC2')
          cushion.addColorStop(1, '#C17D70')
          polygon(c, ring(height + .004, .049), cushion, '#BE8061', .9)
          const seam = ring(height + .006, .041)
          for (let i = 0; i < seam.length; i += 2) line(c, seam[i], seam[i+1], '#FFF7DE', base.scale)
        } else this.board(c, u + offset, v, height, .057, .047)
      }
      if (tree) {
        const hook = this.project(u - .091, v + .029, highStep / unit - .02)
        // 挂球与绳结共用同一条世界竖线，不能用爬架中心的缩放倍率。
        const ball = this.project(u - .091, v + .029, highStep / unit - .11)
        line(c, hook, ball, wood, 1.4 * ball.scale)
        const r = 7.8 * ball.scale
        const wool = c.createRadialGradient(ball.x - r * .34, ball.y - r * .42, 0, ball.x, ball.y, r)
        wool.addColorStop(0, '#FFF0C9')
        wool.addColorStop(.48, '#F9AB91')
        wool.addColorStop(1, '#CB6471')
        c.beginPath()
        c.arc(ball.x, ball.y, r, 0, tau)
        c.fillStyle = wool
        c.fill()
        c.strokeStyle = wood
        c.lineWidth = ball.scale
        c.stroke()
      }
      return
    }
    if (f.item.name === '趣味穿行猫隧道') {
      const colors = ['#EB908F', '#F5BF77', '#FAE391', '#9DCAA6', '#91B9DA']
      const du = distance * this.sin - (u - .5), dv = distance * this.cos - (v - .5)
      const along = du * tubeAxis.u + dv * tubeAxis.v
      const sign = along > 0 ? 1 : -1
      const across = dv * tubeAxis.u - du * tubeAxis.v
      const above = this.floorDepth / this.vertical - tubeRadius
      const mid = Math.atan2(above, across)
      const arc = Math.acos(tubeRadius / Math.hypot(above, across))
      const rim = (t: number, r: number, span = arc) => Array.from({ length: 25 }, (_, i) => {
        const a = mid + (i / 12 - 1) * span
        const d = t * tubeHalf, side = r * Math.cos(a)
        return this.project(u + d * tubeAxis.u - side * tubeAxis.v,
          v + d * tubeAxis.v + side * tubeAxis.u, tubeRadius + r * Math.sin(a))
      })
      let ring = rim(-sign, tubeRadius)
      for (let i = 0; i < colors.length; i++) {
        // 从远端到近端画布套，反向看时保持蓝色入口和粉色出口的物理位置。
        const t = sign * (2 * (i + 1) / colors.length - 1)
        const next = rim(t, tubeRadius)
        const face = [...ring, ...next.slice().reverse()]
        polygon(c, face, colors[sign < 0 ? colors.length - 1 - i : i], '#865349', foot.scale)
        const top = ring[0].y < ring[24].y ? 0 : 24
        const a = ring[top], b = ring[24 - top]
        const shade = c.createLinearGradient(a.x, a.y, b.x, b.y)
        shade.addColorStop(0, 'rgba(138,84,64,.16)')
        shade.addColorStop(.26, 'rgba(255,252,226,.52)')
        shade.addColorStop(.68, 'rgba(255,250,224,.04)')
        shade.addColorStop(1, 'rgba(92,46,36,.36)')
        polygon(c, face, shade)
        // 包边高光落在接缝内侧，不随屏幕左右翻转。
        const seam = rim(t - sign * .045, tubeRadius)
        for (let j = 1; j < seam.length; j += 2) line(c, seam[j-1], seam[j], '#FFF5D6', foot.scale)
        ring = next
      }
      if (Math.abs(along) > tubeHalf) {
        polygon(c, rim(sign, tubeRadius, Math.PI), sign > 0 ? colors[colors.length - 1] : colors[0], wood, 1.45)
        const opening = rim(sign, tubeRadius * .8, Math.PI)
        const inside = c.createLinearGradient(opening[0].x, opening[0].y, opening[12].x, opening[12].y)
        inside.addColorStop(0, '#A46758')
        inside.addColorStop(.45, '#694152')
        inside.addColorStop(1, '#402837')
        polygon(c, opening, inside, '#FFF2CE', 2 * foot.scale)
      }
      return
    }
    if (f.quad) {
      // 壁饰随所属墙面一起剔除，不能在墙背面留下悬空的图片或触区。
      if (f.support === 'wall' && f.quad[1].x - f.quad[0].x < .5) return
      const src = roomArtSource(f.item.name)
      if (src?.atlas && typeof c.transform === 'function') {
        texture(c, src.atlas, src, this.surface(f), 4, f.support === 'rug' ? 4 : 2,
          { x: f.x - f.w / 2, y: f.y - f.h / 2, w: f.w, h: f.h })
      } else {
        // 未加载时保持相同投影轮廓，避免分包到达前出现屏幕朝向的矩形。
        polygon(c, f.quad, '#E9C49F', trim)
      }
      return
    }
    if (f.support === 'beam') {
      // 从后墙梁伸出短托木；俯视时绳结仍能看见承重点，转到墙背后也不悬空。
      const top = f.y - f.h / 2
      const vines = f.item.name === '悬挂藤蔓与盆栽'
      const src = vines ? roomArtSource(f.item.name) : undefined
      const hooks = vines ? [-.25, .25] : [0]
      if (this.sin < 0) hooks.reverse()
      for (const offset of hooks) {
        const anchorU = u + offset * f.iso.width / unit
        const wall = this.project(anchorU, 0, this.wallHeight)
        const beam = this.project(anchorU, v, this.wallHeight)
        const pot = vines ? this.hangingPot(f.iso, offset) : undefined
        line(c, wall, beam, wood, 5.5 * beam.scale)
        line(c, wall, beam, trim, 3.5 * beam.scale)
        line(c, beam, pot?.knot ?? { x: beam.x, y: top + foot.scale }, wood, 1.45 * beam.scale)
        oval(c, beam.x, beam.y, 3 * beam.scale, 2 * beam.scale, '#926039')
        if (src?.atlas && pot) {
          // 左右花盆处于不同深度，分别按绳结投影和取样，避免整幅原画绕中心转向镜头。
          const { knot, w, h } = pot
          if (offset > 0) {
            const hook = { x: knot.x, y: knot.y + h * .31 }
            const left = { x: knot.x - .47 * w, y: knot.y + h * .99 }
            const right = { x: knot.x + .2 * w, y: left.y }
            line(c, hook, left, trim, knot.scale)
            line(c, hook, right, trim, knot.scale)
            line(c, left, right, wood, 3 * knot.scale)
          }
          c.drawImage(src.atlas, src.x + (offset > 0 ? src.w / 2 : 0), src.y, src.w / 2, src.h,
            knot.x - w / 2, knot.y, w, h)
        }
      }
      if (src?.atlas) return
    }
    const size = roomArtSize(f.item.name)
    roomArt(c, f.item.name, f.x, f.y, f.w / size.w, f.h / size.h)
  }
}

export const highStep = 147
export const lowStep = 74
// 斜放让默认镜头看见蓝色入口；猫的路线与两端开口必须共轴。
export const tubeAxis = { u: .8, v: .6 }
const tubeHalf = .088
const tubeRadius = .054
