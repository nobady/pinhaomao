import { key, type Point } from '../core/types'
import { theme as t } from './theme'

export type Ctx = CanvasRenderingContext2D
export interface Rect { x: number; y: number; w: number; h: number }
export interface Pose extends Point { cellW: number; cellH: number }
export const inside = (p: Point, r: Rect) => p.x >= r.x && p.y >= r.y && p.x <= r.x+r.w && p.y <= r.y+r.h

export function enableCrispSampling(c: Ctx) {
  try {
    c.imageSmoothingEnabled = true
    if ('imageSmoothingQuality' in c) c.imageSmoothingQuality = 'high'
  } catch { /* 兼容极少数只读画布属性宿主。 */ }
}

export function roundedPath(c: Ctx, x: number, y: number, w: number, h: number, r: number) {
  // 手工圆角路径兼容未实现 roundRect 的小游戏画布。
  c.moveTo(x+r, y); c.arcTo(x+w,y,x+w,y+h,r); c.arcTo(x+w,y+h,x,y+h,r)
  c.arcTo(x,y+h,x,y,r); c.arcTo(x,y,x+w,y,r); c.closePath()
}
export function box(c: Ctx, x: number, y: number, w: number, h: number, r: number, fill: string | CanvasGradient, edge = '', line = 1) {
  c.beginPath(); roundedPath(c,x,y,w,h,r)
  if (fill) { c.fillStyle = fill; c.fill() }
  if (edge) { c.strokeStyle = edge; c.lineWidth = line; c.stroke() }
}
export function spotlight(c: Ctx, bounds: Rect, targets: Rect[], now: number) {
  // 外框逆向、窗口正向，以默认填充规则挖空，保留已画好的按钮和小猫像素。
  c.beginPath(); c.rect(bounds.x+bounds.w,bounds.y,-bounds.w,bounds.h)
  for (const r of targets) roundedPath(c,r.x,r.y,r.w,r.h,12)
  c.fillStyle='rgba(50,34,29,.73)'; c.fill()
  for (const r of targets) box(c,r.x,r.y,r.w,r.h,12,'','#FFDA8C',3+Math.sin(now/230))
}
export function guideHand(c: Ctx, x: number, y: number) {
  // 指尖是定位锚点，便于沿拖拽轨迹或贴着指引目标边缘绘制。
  c.save(); c.translate(x,y); c.beginPath(); c.moveTo(0,0)
  c.quadraticCurveTo(3,-3,5,2); c.lineTo(9,13); c.quadraticCurveTo(11,8,15,12)
  c.quadraticCurveTo(19,9,21,15); c.quadraticCurveTo(27,12,28,19)
  c.quadraticCurveTo(31,30,22,36); c.quadraticCurveTo(14,40,7,33)
  c.lineTo(-4,22); c.quadraticCurveTo(-7,15,0,18); c.lineTo(5,22)
  c.lineTo(-1,5); c.quadraticCurveTo(-2,2,0,0); c.closePath()
  c.fillStyle='#FFFCF5'; c.fill(); c.strokeStyle='#956F54'; c.lineWidth=2; c.stroke()
  c.restore()
}
export function label(c: Ctx, str: string, x: number, y: number, size: number, color = t.ink, bold = false, align: CanvasTextAlign = 'left', maxWidth?: number) {
  // 宿主字体集各异，优先使用系统中文字体，保证关名与按钮文字有完整字形。
  const prefix = bold ? '700 ' : '500 '
  const family = 'px "Nunito", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif'
  let fontSize = size
  c.font = prefix + fontSize + family
  // 抖音 Helium 画布在部分真机上会忽略 fillText 的第 4 参数 maxWidth；用 measureText 主动缩字保证绝不溢出。
  if (maxWidth && typeof c.measureText === 'function') {
    const width = c.measureText(str)?.width
    if (width && width > maxWidth) {
      fontSize = Math.max(9, Math.floor(size * (maxWidth / width) * 10) / 10)
      c.font = prefix + fontSize + family
    }
  }
  c.textAlign = align; c.textBaseline = 'middle'; c.fillStyle = color; c.fillText(str,x,y,maxWidth)
}
export function oval(c: Ctx, x: number, y: number, rx: number, ry: number, color: string) {
  c.save(); c.translate(x,y); c.scale(rx,ry); c.beginPath(); c.arc(0,0,1,0,Math.PI*2)
  c.fillStyle=color; c.fill(); c.restore()
}
// 爱心直接描绘，宿主缺少符号字体时红点和互动粒子也有完整轮廓。
export function heart(c: Ctx, x: number, y: number, r: number, color: string) {
  c.beginPath(); c.moveTo(x,y+r*.86)
  c.bezierCurveTo(x-r*1.65,y-r*.22,x-r*.62,y-r*1.6,x,y-r*.6)
  c.bezierCurveTo(x+r*.62,y-r*1.6,x+r*1.65,y-r*.22,x,y+r*.86)
  c.fillStyle=color; c.fill()
}
export function sparkle(c: Ctx, x: number, y: number, r: number, color: string) {
  c.beginPath(); c.moveTo(x,y-r); c.quadraticCurveTo(x+r*.15,y-r*.12,x+r*.8,y)
  c.quadraticCurveTo(x+r*.15,y+r*.12,x,y+r); c.quadraticCurveTo(x-r*.15,y+r*.12,x-r*.8,y)
  c.quadraticCurveTo(x-r*.15,y-r*.12,x,y-r); c.fillStyle = color; c.fill()
}
type Icon = 'paw'|'sound'|'mute'|'fish'|'book'|'picture'|'bulb'|'check'|'lock'|'close'|'arrow'|'pencil'|'gear'|'music'
export function icon(c: Ctx, name: Icon, x: number, y: number, size: number, color = t.ink) {
  c.save(); c.translate(x-size/2,y-size/2); c.scale(size/24,size/24)
  c.lineWidth=1.8; c.strokeStyle=color; c.fillStyle=color; c.lineJoin='round'; c.lineCap='round'
  c.beginPath()
  switch (name) {
    case 'pencil':
      c.moveTo(4,20); c.lineTo(5,14); c.lineTo(16,3); c.lineTo(21,8); c.lineTo(10,19); c.closePath()
      c.fillStyle='#EDD094'; c.fill(); c.moveTo(13,6); c.lineTo(18,11); c.stroke(); break
    case 'paw':
      oval(c,12,16,6.7,5,color); oval(c,4.7,10,2.5,3.3,color); oval(c,10,5.8,2.5,3.4,color)
      oval(c,16,6.2,2.5,3.4,color); oval(c,20.5,11.4,2.2,3.1,color); break
    case 'sound': case 'mute':
      c.moveTo(3,9); c.lineTo(7,9); c.lineTo(12,5); c.lineTo(12,19); c.lineTo(7,15); c.lineTo(3,15); c.closePath()
      if (name==='sound') {
        c.moveTo(16,8); c.quadraticCurveTo(20,12,16,16); c.moveTo(19,5); c.quadraticCurveTo(25,12,19,19)
      } else { c.moveTo(16,9); c.lineTo(22,15); c.moveTo(22,9); c.lineTo(16,15) }
      c.stroke(); break
    case 'fish':
      c.moveTo(2,12); c.quadraticCurveTo(9,1,17,10); c.lineTo(22,6); c.lineTo(22,18)
      c.lineTo(17,14); c.quadraticCurveTo(9,23,2,12); c.closePath(); c.stroke(); oval(c,7,11,1.2,1.2,color); break
    case 'book':
      box(c,3,3,18,18,3,'',color,1.8); c.moveTo(9,3); c.lineTo(9,21); c.moveTo(13,8); c.lineTo(17,8); c.stroke(); break
    case 'picture':
      box(c,2,4,20,16,3,'',color,1.8); oval(c,8,9,2,2,color)
      c.beginPath(); c.moveTo(4,18); c.lineTo(11,12); c.lineTo(14,15); c.lineTo(17,11); c.lineTo(21,15); c.stroke(); break
    case 'bulb':
      c.moveTo(9,17); c.bezierCurveTo(9,14,5,14,5,9); c.bezierCurveTo(5,0,19,0,19,9)
      c.bezierCurveTo(19,14,15,14,15,17); c.closePath(); c.moveTo(10,21); c.lineTo(14,21); c.stroke(); break
    case 'lock':
      box(c,5,10,14,11,3,'',color,1.7); c.beginPath(); c.arc(12,10,4.5,Math.PI,Math.PI*2); c.stroke(); break
    case 'check': c.moveTo(4,12); c.lineTo(10,18); c.lineTo(21,6); c.stroke(); break
    case 'close': c.moveTo(6,6); c.lineTo(18,18); c.moveTo(18,6); c.lineTo(6,18); c.stroke(); break
    case 'arrow': c.moveTo(4,12); c.lineTo(20,12); c.moveTo(14,6); c.lineTo(20,12); c.lineTo(14,18); c.stroke(); break
    case 'gear': {
      for (let i=0;i<8;i++) {
        const a=i*Math.PI/4
        c.save(); c.translate(12+Math.cos(a)*8.2,12+Math.sin(a)*8.2); c.rotate(a)
        box(c,-2.2,-2.2,4.4,4.4,1,color); c.restore()
      }
      c.beginPath(); c.arc(12,12,7.2,0,Math.PI*2); c.fillStyle=color; c.fill()
      c.beginPath(); c.arc(12,12,3.4,0,Math.PI*2); c.fillStyle='#506CA0'; c.fill()
      break
    }
    case 'music':
      c.moveTo(9,17); c.lineTo(9,6); c.lineTo(19,4); c.lineTo(19,15); c.stroke()
      oval(c,7,17.5,2.8,2.2,color); oval(c,17,15.5,2.8,2.2,color); break
  }
  c.restore()
}

// 手绘趴猫贴纸，色斑裁切在外轮廓内，任意像素比下均保留纸边。
export function kitten(c: Ctx, x: number, y: number, scale: number, now = 0) {
  // 以搭在框沿的前爪为支点呼吸，尾尖和眼睑独立运动。
  const breath = Math.sin(now/770)*.025, tail = Math.sin(now/520)*5
  c.save(); c.translate(x,y-55*scale*breath); c.scale(scale,scale*(1+breath)); c.lineJoin='round'; c.lineCap='round'
  const outline = () => {
    c.beginPath(); c.moveTo(17,46); c.quadraticCurveTo(10,41,14,32); c.lineTo(13,12)
    c.quadraticCurveTo(14,6,20,11); c.lineTo(30,17); c.quadraticCurveTo(36,15,42,17)
    c.lineTo(53,9); c.quadraticCurveTo(59,5,58,15); c.lineTo(57,23)
    c.bezierCurveTo(77,15,98,21,102,38); c.bezierCurveTo(114,39,114+tail,28,109+tail,24)
    c.bezierCurveTo(102+tail,18,109+tail,11,116+tail,17); c.bezierCurveTo(133+tail,34,117,56,99,51)
    c.bezierCurveTo(86,58,57,55,49,55); c.quadraticCurveTo(37,64,32,55)
    c.quadraticCurveTo(18,61,17,51); c.closePath()
  }
  outline(); c.lineWidth=8; c.strokeStyle='#FFFCF4'; c.stroke(); c.fillStyle='#FFF4DF'; c.fill()
  c.save(); c.clip()
  oval(c,21,14,14,17,'#DF995D'); oval(c,57,11,16,17,'#775D4D'); oval(c,84,21,20,15,'#E7A569')
  oval(c,109+tail,24,8,8,'#B8784D'); oval(c,114,43,6,10,'#E8A569'); c.restore()
  outline(); c.strokeStyle=t.ink; c.lineWidth=2.2; c.stroke()
  c.beginPath(); c.moveTo(16,15); c.lineTo(23,20); c.lineTo(17,22); c.closePath()
  c.moveTo(53,15); c.lineTo(52,21); c.lineTo(47,20); c.closePath(); c.fillStyle='#E5A39A'; c.fill()
  const blink = now%4200 < 170
  if (!blink) {
    oval(c,24,32,2.3,3,t.ink); oval(c,42,31,2.3,3,t.ink)
    oval(c,24.6,31,.8,.9,'#FFFCED'); oval(c,42.6,30,.8,.9,'#FFFCED')
  }
  c.beginPath()
  if (blink) {
    c.moveTo(20,33); c.quadraticCurveTo(23,37,26,32); c.moveTo(39,32); c.quadraticCurveTo(43,36,46,31)
  }
  c.moveTo(30,37); c.quadraticCurveTo(32,41,35,37); c.moveTo(7,35); c.lineTo(15,37); c.moveTo(8,41); c.lineTo(15,40)
  c.moveTo(48,37); c.lineTo(58,34); c.moveTo(48,40); c.lineTo(57,41)
  c.moveTo(19,46); c.quadraticCurveTo(31,43,32,55); c.moveTo(34,47); c.quadraticCurveTo(46,43,49,54)
  c.moveTo(77,48); c.quadraticCurveTo(83,39,91,45); c.stroke()
  oval(c,32,35,2.3,1.6,'#B97466'); oval(c,20,39,3,1.5,'#EBC1AC'); oval(c,44,38,3,1.5,'#EBC1AC')
  c.restore()
}

type Edge = { start: Point; end: Point; dir: number }
const contours = new WeakMap<Point[], Point[][]>()
function rings(cells: Point[]) {
  const cached = contours.get(cells)
  if (cached) return cached
  const filled = new Set(cells.map(p => key(p.x,p.y)))
  const edges = new Map<string, Edge[]>()
  function add(x: number,y: number,u: number,v: number,dir: number) {
    const k=key(x,y)
    if (!edges.has(k)) edges.set(k,[])
    edges.get(k)!.push({start:{x,y},end:{x:u,y:v},dir})
  }
  // 仅追踪露出的边；内洞自然得到反向闭环，角点相接时优先沿右侧实体行走。
  for (const {x,y} of cells) {
    if (!filled.has(key(x,y-1))) add(x,y,x+1,y,0)
    if (!filled.has(key(x+1,y))) add(x+1,y,x+1,y+1,1)
    if (!filled.has(key(x,y+1))) add(x+1,y+1,x,y+1,2)
    if (!filled.has(key(x-1,y))) add(x,y+1,x,y,3)
  }
  const result: Point[][] = []
  while (edges.size) {
    const first: Edge = edges.values().next().value![0]
    const ring: Point[] = []
    let e = first
    do {
      ring.push(e.start)
      const k=key(e.start.x,e.start.y), list=edges.get(k)!
      list.splice(list.indexOf(e),1)
      if (!list.length) edges.delete(k)
      if (e.end.x===first.start.x && e.end.y===first.start.y) break
      const next=edges.get(key(e.end.x,e.end.y))!
      e=next.find(n => n.dir===(e.dir+1)%4) ?? next[0]
    } while (e)
    result.push(ring)
  }
  contours.set(cells,result)
  return result
}

// 轮廓向实体一侧内缩，凹角与内洞按同一法线规则处理；内部共边不参与描边。
export function groupPath(c: Ctx, cells: Point[], cellW: number, cellH: number, inset: number) {
  // 单块和连体的圆角都随纸边变细，吸附后外轮廓的弧度一致。
  const radius = 2*inset
  // 开局全是单块，直接画小圆角矩形可省去逐帧轮廓遍历。
  if (cells.length === 1) {
    const p = cells[0]
    box(c,p.x*cellW+inset,p.y*cellH+inset,cellW-2*inset,cellH-2*inset,radius,'')
    return
  }
  c.beginPath()
  for (const ring of rings(cells)) {
    const corners = ring.flatMap((p, i) => {
      const prev = ring[(i + ring.length - 1) % ring.length], next = ring[(i + 1) % ring.length]
      if (prev.x === next.x || prev.y === next.y) return []
      return [{ x: p.x * cellW - (next.y - prev.y) * inset, y: p.y * cellH + (next.x - prev.x) * inset }]
    })
    const first = corners[0], last = corners[corners.length - 1]
    c.moveTo((first.x + last.x) / 2, (first.y + last.y) / 2)
    corners.forEach((p, i) => {
      const next = corners[(i + 1) % corners.length]
      c.arcTo(p.x, p.y, (p.x + next.x) / 2, (p.y + next.y) / 2, radius)
    })
    c.closePath()
  }
}
