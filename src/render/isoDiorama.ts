import type { Point } from '../core/types'

/**
 * 四层共用的等距寻路坐标系，环视镜头只改变最终绘制。
 *
 * 菱形木地板由 4 个归一化顶点（相对 720×1280 画幅）唯一确定：
 * - top    (u=0, v=0)：后墙内角（最远端）
 * - right  (u=1, v=0)：右墙角
 * - left   (u=0, v=1)：左墙角
 * - bottom (u=1, v=1)：前尖角（最近端）
 *
 * 任意地板点 (u, v) ∈ [0..1]² 投影到寻路菱形上，
 * 寻路深度 depth = (u + v) * 0.5；显示遮挡顺序由镜头投影后的脚点决定。
 */
export interface IsoDiamond {
  /** 后墙交角 (u=0, v=0) */
  top: Point
  /** 右墙角 (u=1, v=0) */
  right: Point
  /** 左墙角 (u=0, v=1) */
  left: Point
  /** 前尖角 (u=1, v=1) */
  bottom: Point
}

export interface IsoFloorSpec {
  floor: number
  /** 菱形地板四顶点（归一化 0..1 相对 720×1280 盒景原画） */
  diamond: IsoDiamond
  /** 是否有 4F 猫耳观景窗（仅 4F 有） */
  windowSpot?: { u: number; v: number }
  /** 顶梁彩灯位置（归一化点列，用于 60fps 温柔呼吸星光点缀） */
  fairyLights: readonly Point[]
}

/** 将归一化菱形坐标 (u, v) 投影到当前画幅 (roomW, h) 的像素坐标。 */
export function isoToWorld(diamond: IsoDiamond, u: number, v: number, roomW: number, h: number): Point {
  // 双线性插值同时兼容纯仿射菱形与微透视菱形
  const topX = diamond.top.x * roomW
  const topY = diamond.top.y * h
  const rightX = diamond.right.x * roomW
  const rightY = diamond.right.y * h
  const leftX = diamond.left.x * roomW
  const leftY = diamond.left.y * h
  const botX = diamond.bottom.x * roomW
  const botY = diamond.bottom.y * h
  const ax = topX + (rightX - topX) * u
  const ay = topY + (rightY - topY) * u
  const bx = leftX + (botX - leftX) * u
  const by = leftY + (botY - leftY) * u
  return {
    x: ax + (bx - ax) * v,
    y: ay + (by - ay) * v
  }
}

/** 将像素坐标 (x, y) 反解为菱形等距坐标 (u, v)（精确双线性雅可比牛顿迭代 5 步，亚像素精度 < 1e-6）。 */
export function worldToIso(diamond: IsoDiamond, x: number, y: number, roomW: number, h: number): { u: number; v: number } {
  const tx = diamond.top.x * roomW, ty = diamond.top.y * h
  const rx = diamond.right.x * roomW, ry = diamond.right.y * h
  const lx = diamond.left.x * roomW, ly = diamond.left.y * h
  const bx = diamond.bottom.x * roomW, by = diamond.bottom.y * h
  const ux = rx - tx, uy = ry - ty
  const vx = lx - tx, vy = ly - ty
  const det = ux * vy - uy * vx
  if (Math.abs(det) < 1e-4) return { u: 0.5, v: 0.5 }
  const dx = x - tx, dy = y - ty
  let u = (dx * vy - dy * vx) / det
  let v = (ux * dy - uy * dx) / det
  for (let i = 0; i < 5; i++) {
    const p = isoToWorld(diamond, u, v, roomW, h)
    const ex = x - p.x, ey = y - p.y
    if (ex * ex + ey * ey < 1e-6) break
    const j11 = (1 - v) * (rx - tx) + v * (bx - lx)
    const j12 = (1 - u) * (lx - tx) + u * (bx - rx)
    const j21 = (1 - v) * (ry - ty) + v * (by - ly)
    const j22 = (1 - u) * (ly - ty) + u * (by - ry)
    const jdet = j11 * j22 - j12 * j21
    if (Math.abs(jdet) < 1e-6) break
    u += (ex * j22 - ey * j12) / jdet
    v += (j11 * ey - j21 * ex) / jdet
  }
  return { u, v }
}

/** 给定屏幕水平坐标范围（在等距菱形内部），计算某深度 d = (u+v)/2 下的合法 X 边界（供现有 CatRoam 无缝复用！）。 */
export function isoBoundsAtDepth(diamond: IsoDiamond, depth: number, roomW: number, h: number, margin = 0.08): { minX: number; maxX: number; y: number } {
  const d = Math.max(0.05, Math.min(0.95, depth))
  // 沿 u + v = 2d 线段求合法段：[max(m, 2d - (1-m)), min(1-m, 2d - m)]
  const s = 2 * d
  const uMin = Math.max(margin, s - (1 - margin))
  const uMax = Math.min(1 - margin, s - margin)
  if (uMin >= uMax) {
    const mid = isoToWorld(diamond, d, d, roomW, h)
    return { minX: Math.round(mid.x), maxX: Math.round(mid.x), y: mid.y }
  }
  const pA = isoToWorld(diamond, uMin, s - uMin, roomW, h)
  const pB = isoToWorld(diamond, uMax, s - uMax, roomW, h)
  return {
    minX: Math.round(Math.min(pA.x, pB.x)),
    maxX: Math.round(Math.max(pA.x, pB.x)),
    y: (pA.y + pB.y) * 0.5
  }
}

interface FloorPoint { u: number; v: number }
interface Blocker extends FloorPoint { radius: number }

// 只在换目标或布置改变时规划。逐段检查整条路线，避免绕过第一件家具后撞上第二件。
export function planIsoPath(from: FloorPoint, to: FloorPoint, obstacles: readonly Blocker[]): FloorPoint[] {
  const distance = (a: FloorPoint, b: FloorPoint) => Math.hypot(a.u - b.u, a.v - b.v)
  // 允许从刚摆下的家具中走出，以及进入互动目标本身（猫窝、隧道等）。
  const blocks = obstacles.filter(o => o.radius > 0 && distance(o, from) >= o.radius && distance(o, to) >= o.radius)
  const clear = (a: FloorPoint, b: FloorPoint) => {
    const du = b.u - a.u, dv = b.v - a.v
    const len2 = du * du + dv * dv || 1
    return blocks.every(o => {
      const t = Math.max(0, Math.min(1, ((o.u - a.u) * du + (o.v - a.v) * dv) / len2))
      return Math.hypot(a.u + du * t - o.u, a.v + dv * t - o.v) >= o.radius
    })
  }
  if (clear(from, to)) return [to]

  // 每件落地家具最多八个绕行点，外扩到八边形的边也不会切入占地圆。
  const nodes = [from, to]
  for (const o of blocks) {
    for (let i = 0; i < 8; i++) {
      const angle = i * Math.PI / 4
      const r = o.radius * 1.12
      const u = o.u + Math.cos(angle) * r, v = o.v + Math.sin(angle) * r
      if (Math.min(u, v) >= 0.08 && Math.max(u, v) <= 0.92) nodes.push({ u, v })
    }
  }
  // 固定槽位最多七件，直接在可见点间找最短路，不给每一帧维护网格。
  const costs = nodes.map(() => Infinity), prev = nodes.map(() => -1)
  const visited = new Set<number>()
  costs[0] = 0
  while (true) {
    let best = -1
    for (let i = 0; i < nodes.length; i++) {
      if (!visited.has(i) && costs[i] < (best < 0 ? Infinity : costs[best])) best = i
    }
    if (best < 0) return [] // 无通路时留在原地，不能穿过实体。
    if (best === 1) break
    visited.add(best)
    for (let i = 1; i < nodes.length; i++) {
      const cost = costs[best] + distance(nodes[best], nodes[i])
      if (cost < costs[i] && clear(nodes[best], nodes[i])) {
        costs[i] = cost
        prev[i] = best
      }
    }
  }
  const route: FloorPoint[] = []
  for (let i = 1; i !== 0; i = prev[i]) route.unshift(nodes[i])
  return route
}

/**
 * 3 层 2.5D 轻晃视差控制器（天空云海 0.35×、立体盒景 1.0×、前景浮尘与光斑 1.55×），
 * 松手后柔和阻尼回中，赋予 2D 微缩盒景鲜活的 3D 玩具盒手感。
 */
export class DioramaParallax {
  tx = 0
  ty = 0
  x = 0
  y = 0
  private lastNow = 0

  nudge(dx: number, dy: number) {
    this.tx = Math.max(-18, Math.min(18, this.tx + dx * 0.28))
    this.ty = Math.max(-10, Math.min(10, this.ty + dy * 0.20))
  }

  release() {
    this.tx = 0
    this.ty = 0
  }

  reset() {
    this.tx = 0
    this.ty = 0
    this.x = 0
    this.y = 0
  }

  step(now: number): { bgX: number; bgY: number; boxX: number; boxY: number; fgX: number; fgY: number; active: boolean } {
    if (!this.lastNow || now <= this.lastNow) this.lastNow = now
    const dt = Math.min(0.05, (now - this.lastNow) / 1000)
    this.lastNow = now
    const k = 1 - Math.exp(-dt * 9.5)
    this.x += (this.tx - this.x) * k
    this.y += (this.ty - this.y) * k
    if (Math.abs(this.x - this.tx) < 0.05) this.x = this.tx
    if (Math.abs(this.y - this.ty) < 0.05) this.y = this.ty
    // 叠加极轻微的呼吸浮空微动（±1.8px），让微缩盒景像漂浮在云海里
    const floatY = Math.sin(now / 2600) * 1.8
    const active = Math.abs(this.x - this.tx) > 0.05 || Math.abs(this.y - this.ty) > 0.05
    return {
      bgX: this.x * 0.35,
      bgY: this.y * 0.35,
      boxX: this.x,
      boxY: this.y + floatY,
      fgX: this.x * 1.55,
      fgY: this.y * 1.45 + floatY * 1.3,
      active
    }
  }
}

/** 保留原 9:16 寻路画幅，旋转镜头不改变猫咪行走速度和路径。 */
export function dioramaRect(roomW: number, h: number): { x: number; y: number; w: number; h: number } {
  const maxH = h >= 680 ? Math.round(roomW * (16 / 9)) : Math.round(h * 1.02)
  const w = Math.min(roomW, Math.round(maxH * (9 / 16)))
  const boxH = Math.round(w * (16 / 9))
  const x = Math.round((roomW - w) * 0.5)
  const y = Math.round((h - boxH) * 0.54)
  return { x, y, w, h: boxH }
}

// 四层沿用既有的菱形网格，只用于寻路和计算互动落点。
export const ISO_FLOOR_SPECS: readonly IsoFloorSpec[] = [
  {
    floor: 0,
    diamond: {
      top: { x: 0.502, y: 0.495 },
      right: { x: 0.902, y: 0.610 },
      left: { x: 0.098, y: 0.610 },
      bottom: { x: 0.502, y: 0.732 }
    },
    fairyLights: [
      { x: 0.16, y: 0.375 }, { x: 0.27, y: 0.342 }, { x: 0.39, y: 0.305 },
      { x: 0.50, y: 0.272 }, { x: 0.61, y: 0.305 }, { x: 0.73, y: 0.342 }, { x: 0.84, y: 0.375 }
    ]
  },
  {
    floor: 1,
    diamond: {
      top: { x: 0.500, y: 0.495 },
      right: { x: 0.912, y: 0.618 },
      left: { x: 0.088, y: 0.618 },
      bottom: { x: 0.500, y: 0.762 }
    },
    fairyLights: [
      { x: 0.15, y: 0.365 }, { x: 0.27, y: 0.328 }, { x: 0.39, y: 0.292 },
      { x: 0.50, y: 0.258 }, { x: 0.61, y: 0.292 }, { x: 0.73, y: 0.328 }, { x: 0.85, y: 0.365 }
    ]
  },
  {
    floor: 2,
    diamond: {
      top: { x: 0.502, y: 0.515 },
      right: { x: 0.905, y: 0.628 },
      left: { x: 0.098, y: 0.628 },
      bottom: { x: 0.502, y: 0.746 }
    },
    fairyLights: [
      { x: 0.16, y: 0.375 }, { x: 0.27, y: 0.342 }, { x: 0.39, y: 0.306 },
      { x: 0.50, y: 0.274 }, { x: 0.61, y: 0.306 }, { x: 0.73, y: 0.342 }, { x: 0.84, y: 0.375 }
    ]
  },
  {
    floor: 3,
    diamond: {
      top: { x: 0.500, y: 0.525 },
      right: { x: 0.898, y: 0.638 },
      left: { x: 0.102, y: 0.638 },
      bottom: { x: 0.500, y: 0.758 }
    },
    // 环视房间的拱窗在后墙中心，台面高度由镜头根据墙高计算。
    windowSpot: { u: .51, v: .025 },
    fairyLights: [
      { x: 0.22, y: 0.370 }, { x: 0.33, y: 0.332 }, { x: 0.44, y: 0.296 },
      { x: 0.54, y: 0.312 }, { x: 0.65, y: 0.348 }, { x: 0.76, y: 0.382 }, { x: 0.85, y: 0.412 }
    ]
  }
]
