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

/** 给定归一化垂直深度 d ∈ [0..1]，沿 45° 透视地板四边形四条真实边求水平扫描线交点（兼容非对称透视地板，绝不把靠墙角落互动点挤回中线）。 */
export function isoBoundsAtDepth(diamond: IsoDiamond, depth: number, roomW: number, h: number, margin = 0.08): { minX: number; maxX: number; y: number } {
  const d = Math.max(0.05, Math.min(0.95, depth))
  const yNorm = diamond.top.y + d * (diamond.bottom.y - diamond.top.y)
  const interpX = (a: Point, b: Point) => {
    const dy = b.y - a.y
    if (Math.abs(dy) < 1e-6) return (a.x + b.x) * 0.5
    const t = Math.max(0, Math.min(1, (yNorm - a.y) / dy))
    return a.x + (b.x - a.x) * t
  }
  const leftNormX = yNorm <= diamond.left.y
    ? interpX(diamond.top, diamond.left)
    : interpX(diamond.left, diamond.bottom)
  const rightNormX = yNorm <= diamond.right.y
    ? interpX(diamond.top, diamond.right)
    : interpX(diamond.right, diamond.bottom)
  const lo = Math.min(leftNormX, rightNormX)
  const hi = Math.max(leftNormX, rightNormX)
  const pad = Math.min((hi - lo) * 0.45, Math.max(0, margin) * 0.5)
  return {
    minX: Math.round((lo + pad) * roomW),
    maxX: Math.round((hi - pad) * roomW),
    y: yNorm * h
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

/** 矮屏（h < 693）下的基准逻辑世界宽度（390 × 960/720 = 520px）。 */
export const ROOM_STAGE_WIDTH = 520
const COVER_BLEED_Y = 48

/**
 * 方案 2A：按屏高自适应等比 Cover 铺满整屏（含上下各 48px 安全区出血），
 * 彻底消灭超长全面屏顶部与底部的 V 字镜像假倒影地板，同时顺势扩大左右微环顾平移视野。
 */
export function roomStageHeight(h: number): number {
  const minH = Math.round(390 * (16 / 9))
  return Math.max(minH, Math.ceil(h + COVER_BLEED_Y * 2))
}

export function roomStageWidth(h: number): number {
  return Math.round(roomStageHeight(h) * (3 / 4))
}

/**
 * 满屏实景 45° 室内猫屋中央 9:16 核心画框：
 * 按当前屏高自适应等比放大铺满整屏与上下 48px 安全区出血（390×600 与全面屏均零上下镜像假地板），
 * 保持 9:16 核心区与 960×1280 宽幅底图正中 [120..840] 严格 1:1 对齐，全部 28 件家具零漂移。
 */
export function dioramaRect(roomW: number, h: number): { x: number; y: number; w: number; h: number } {
  const boxH = roomStageHeight(h)
  const coreW = Math.min(roomW, Math.round(boxH * (9 / 16)))
  const x = Math.round((roomW - coreW) * 0.5)
  const y = Math.round((h - boxH) * 0.5)
  return { x, y, w: coreW, h: boxH }
}

/** 整张 960×1280（3:4 宽幅）满屏室内空房底图在世界坐标中的精确绘制矩形。 */
export function wideRoomRect(roomW: number, h: number): { x: number; y: number; w: number; h: number } {
  const core = dioramaRect(roomW, h)
  return { x: 0, y: core.y, w: roomW, h: core.h }
}

// 1F–4F 满屏 45° 实景室内实测地板四顶点（相对 720×1280 原画归一化，严格贴合墙角踢脚线）
export const ISO_FLOOR_SPECS: readonly IsoFloorSpec[] = [
  {
    floor: 0,
    diamond: {
      top: { x: 0.500, y: 0.592 },
      right: { x: 1.000, y: 0.658 },
      left: { x: 0.000, y: 0.676 },
      bottom: { x: 0.500, y: 0.945 }
    },
    fairyLights: [
      { x: 0.11, y: 0.210 }, { x: 0.24, y: 0.192 }, { x: 0.37, y: 0.238 },
      { x: 0.50, y: 0.214 }, { x: 0.63, y: 0.238 }, { x: 0.77, y: 0.192 }, { x: 0.89, y: 0.210 }
    ]
  },
  {
    floor: 1,
    diamond: {
      top: { x: 0.500, y: 0.598 },
      right: { x: 1.000, y: 0.662 },
      left: { x: 0.000, y: 0.662 },
      bottom: { x: 0.500, y: 0.955 }
    },
    fairyLights: [
      { x: 0.10, y: 0.086 }, { x: 0.24, y: 0.114 }, { x: 0.37, y: 0.156 },
      { x: 0.50, y: 0.172 }, { x: 0.63, y: 0.158 }, { x: 0.76, y: 0.120 }, { x: 0.90, y: 0.086 }
    ]
  },
  {
    floor: 2,
    diamond: {
      top: { x: 0.500, y: 0.630 },
      right: { x: 1.000, y: 0.700 },
      left: { x: 0.000, y: 0.700 },
      bottom: { x: 0.500, y: 0.955 }
    },
    fairyLights: [
      { x: 0.09, y: 0.172 }, { x: 0.23, y: 0.140 }, { x: 0.37, y: 0.188 },
      { x: 0.50, y: 0.172 }, { x: 0.63, y: 0.190 }, { x: 0.77, y: 0.145 }, { x: 0.91, y: 0.165 }
    ]
  },
  {
    floor: 3,
    diamond: {
      top: { x: 0.600, y: 0.648 },
      right: { x: 1.000, y: 0.702 },
      left: { x: 0.000, y: 0.728 },
      bottom: { x: 0.500, y: 0.960 }
    },
    // 4F 满屏实景淡紫阁楼左后墙猫耳月光观景窗（u=0.02, v=0.38），猫咪可跃上窗台赏月。
    windowSpot: { u: 0.02, v: 0.38 },
    fairyLights: [
      { x: 0.17, y: 0.245 }, { x: 0.31, y: 0.235 }, { x: 0.45, y: 0.265 },
      { x: 0.55, y: 0.155 }, { x: 0.69, y: 0.205 }, { x: 0.76, y: 0.365 }, { x: 0.90, y: 0.365 }
    ]
  }
]
