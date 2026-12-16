import type { Cat, Point } from '../core/types'
import { isoToWorld, planIsoPath, worldToIso, type IsoDiamond } from './isoDiorama'

export const ROAM_MIN_X = 42
export const ROAM_MAX_X = 348
export const ROAM_SCALE_BACK = 0.44
export const ROAM_SCALE_FRONT = 0.62

const starts = [195, 76, 314, 128, 266]
const startDepths = [0.35, 0.58, 0.22, 0.76, 0.45]
const floorMurmurs = ['追到光斑啦~', '喵呜好开心', '扑到小蝴蝶啦！', '全屋巡逻中~']
const spotMurmurs: Record<SpotKind, string[]> = {
  window: ['窗外有小鸟呀~', '阳光晒得暖洋洋', '揣手手看风景~'],
  tree: ['站得高看得远！', '这里风景最好啦', '喵~ 我是爬架大王'],
  basket: ['吊床摇啊摇好舒服~', '呼噜呼噜打个盹', '暖阳里睡一会儿~'],
  rug: ['滚来滚去真舒服', '追到毛线球啦~'],
  bed: ['软乎乎猫窝最舒服~', '蜷成小团打个盹~', '呼噜呼噜睡大觉~'],
  play: ['抓一抓真解压！', '扑到玩具啦好开心~', '这里是我的游乐角！']
}
const poseMurmurs: Partial<Record<SpotPose, string[]>> = {
  drink: ['咕噜咕噜喝水水~', '流动的水好清甜呀~', '舔舔小水花~'],
  eat: ['香喷喷猫粮真好吃~', '咔嚓咔嚓干饭中~', '嗅嗅，有小鱼干味！'],
  run: ['哒哒哒跑起来啦！', '看我的风火小猫爪~', '今天运动量达标！'],
  peek: ['躲进毛绒隧道啦~', '探出小脑袋看看~', '拍拍小绒球好开心~'],
  stargaze: ['哇，有亮晶晶的星星！', '透过镜头看远方~', '发现一颗小猫星座~'],
  relax: ['淡淡花香好催眠呀~', '听着小曲眯一会儿~', '呼噜呼噜真惬意~'],
  roll: ['滚来滚去晒肚皮~', '翻个肚皮求贴贴~', '地毯软乎乎的真舒服~']
}

export const ease = (n: number) => { const p = Math.max(0, Math.min(1, n)); return p * p * (3 - 2 * p) }
export const mix = (a: number, b: number, p: number) => a + (b - a) * p
export const depthScale = (depth: number) => {
  const d = Math.max(0, Math.min(1, depth))
  const curved = d * (0.86 + 0.14 * d)
  return mix(ROAM_SCALE_BACK, ROAM_SCALE_FRONT, curved)
}
const resolveXBounds = (stage?: RoamStage, depth = 0.5) => {
  if (stage?.xBoundsAtDepth) return stage.xBoundsAtDepth(Math.max(0, Math.min(1, depth)))
  return { minX: stage?.minX ?? ROAM_MIN_X, maxX: stage?.maxX ?? ROAM_MAX_X }
}
const clampX = (x: number, stage?: RoamStage, depth = 0.5) => {
  const { minX, maxX } = resolveXBounds(stage, depth)
  return Math.min(maxX, Math.max(minX, x))
}
const clampSpotX = (x: number, stage?: RoamStage) => {
  if (stage?.roomW) return Math.min(stage.roomW - 24, Math.max(24, x))
  return x
}

// 单步周期对应的水平位移（逻辑像素），使短萌小碎步节奏与位移严格同步、杜绝滑步。
const STEP_RAD_PER_PX = Math.PI / 18

export type SpotKind = 'window' | 'tree' | 'basket' | 'rug' | 'bed' | 'play'
export type SpotPose = 'perch' | 'nap' | 'play' | 'drink' | 'eat' | 'run' | 'peek' | 'stargaze' | 'relax' | 'roll'
export interface RoomSpot {
  id: string
  kind: SpotKind
  x: number
  y: number
  scale: number
  preferPose: SpotPose
  line?: string
  approach?: 'walk' | 'jump'
  faceDir?: 1 | -1
  launchX?: number
  launchDepth?: number
  midX?: number
  midY?: number
  midScale?: number
  // 可环视房间须区分平台高度与投影脚点。
  rise?: number
  midRise?: number
  // 隧道需要两个独立落点，出洞后从另一头继续走。
  exit?: Point
}

export interface RoamStage {
  floorTop: number
  floorBottom: number
  spots: readonly RoomSpot[]
  floorMap?: {
    diamond: IsoDiamond
    box: { x: number; y: number; w: number; h: number }
    obstacles: readonly { u: number; v: number; radius: number }[]
    key: string
  }
  occupiedSpots?: ReadonlySet<string>
  minX?: number
  maxX?: number
  roomW?: number
  xBoundsAtDepth?: (depth: number) => { minX: number; maxX: number }
}

export type RoamMode = 'walk' | 'hop' | 'jump' | 'selfPlay' | 'perch' | 'nap' | 'drink' | 'eat' | 'run' | 'peek' | 'stargaze' | 'relax' | 'roll'
const isSpotActionMode = (mode: RoamMode): boolean =>
  mode === 'perch' || mode === 'nap' || mode === 'drink' || mode === 'eat' || mode === 'run' || mode === 'peek' || mode === 'stargaze' || mode === 'relax' || mode === 'roll'
export interface RoamPose {
  x: number
  y: number
  depth: number
  scale: number
  lift: number
  stride: number
  rise?: number
  travelDepth?: number
  stridePhase: number
  hopPhase: number
  squash: number
  face: number
  mode?: RoamMode
  play: number
  playProp: 'yarn' | 'butterfly'
  spotId?: string
  spotProgress?: number
  line: string
}

interface JumpLeg {
  fromRise?: number
  toRise?: number
  fromX: number
  fromY: number
  fromScale: number
  toX: number
  toY: number
  toScale: number
  arcHeight: number
  duration: number
}

const DEFAULT_STAGE: RoamStage = { floorTop: 442, floorBottom: 718, spots: [] }

// 每只猫单独维护全屏漫步、高台跳跃与栖息状态；存档只保留养成数据。
export class CatRoam {
  private from: number
  private to: number
  private depth: number
  private targetDepth: number
  private elapsed = 0
  private duration: number
  private mode: RoamMode = 'walk'
  private jumps = 2
  private line = ''
  private face = 1
  private heldUntil = 0
  private stepOrigin = 0
  private cycleCount = 0
  private route: Array<{ x: number; depth: number; length: number }> = []
  private routeKey?: string
  private spotCursor = 0
  private playProp: 'yarn' | 'butterfly' = 'yarn'

  // 高台跳跃与栖息状态
  private pendingSpot?: RoomSpot
  private queuedSpot?: RoomSpot
  private activeSpot?: RoomSpot
  private jumpLegs: JumpLeg[] = []
  private jumpingToSpot?: RoomSpot
  private landX = 195
  private landDepth = 0.12

  constructor(i: number, private last: number) {
    this.from = starts[i % starts.length]
    this.to = this.destination()
    this.depth = startDepths[i % startDepths.length]
    this.targetDepth = Math.random()
    this.duration = 2800 + i * 330
    this.stepOrigin = i * 1.3
    this.spotCursor = i
    this.playProp = i % 2 === 0 ? 'yarn' : 'butterfly'
  }

  get canFocusInPlace(): boolean {
    // 跳跃途中和隧道内没有能支撑聚焦动作的稳定脚点。
    return this.mode !== 'jump' && !this.activeSpot?.exit
  }

  get currentSpotId(): string | undefined {
    return this.activeSpot?.id ?? this.jumpingToSpot?.id ?? this.pendingSpot?.id
  }

  private destination(stage?: RoamStage, targetDepth = 0.5) {
    // 交替横跨整片宽敞梯形木地板，避免连续原地兜圈或穿入两侧立柱/楼梯。
    const { minX, maxX } = resolveXBounds(stage, targetDepth)
    const mid = (minX + maxX) * 0.5
    const span = (maxX - minX) * 0.42
    return this.from >= mid
      ? minX + Math.random() * span
      : (maxX - span) + Math.random() * span
  }

  private floorY(stage: RoamStage, depth: number) {
    return mix(stage.floorTop, stage.floorBottom, Math.max(0, Math.min(1, depth)))
  }

  private planWalk(stage: RoamStage) {
    const map = stage.floorMap
    this.routeKey = map?.key
    this.from = clampX(this.from, stage, this.depth)
    this.to = clampX(this.to, stage, this.targetDepth)
    const span = stage.floorBottom - stage.floorTop
    let points = [{ x: this.to, depth: this.targetDepth }]
    let activeBlocks: Array<{ u: number; v: number; radius: number }> = []
    if (map && map.obstacles.length) {
      const { diamond, box, obstacles } = map
      const iso = (x: number, depth: number) =>
        worldToIso(diamond, x - box.x, this.floorY(stage, depth) - box.y, box.w, box.h)
      const from = iso(this.from, this.depth)
      let to = iso(this.to, this.targetDepth)
      // 自由漫步不能把终点选在实物内；玩家指定的互动点则允许贴近或钻入。
      if (!this.pendingSpot && obstacles.some(o => Math.hypot(to.u - o.u, to.v - o.v) < o.radius)) {
        to = { u: 0.5, v: 0.5 }
      }
      activeBlocks = obstacles.filter(
        o => o.radius > 0 && Math.hypot(from.u - o.u, from.v - o.v) >= o.radius && Math.hypot(to.u - o.u, to.v - o.v) >= o.radius
      )
      const isoPath = planIsoPath(from, to, obstacles)
      if (!isoPath.length) {
        this.pendingSpot = undefined
        points = [{ x: this.from, depth: this.depth }]
      } else {
        // 双线性透视映射下屏幕长直线会向障碍物内侧微弯，在等距 (u, v) 空间按 <=0.04 细分后再投影。
        points = []
        let prevUv = from
        for (const nextUv of isoPath) {
          const steps = Math.max(1, Math.ceil(Math.hypot(nextUv.u - prevUv.u, nextUv.v - prevUv.v) / 0.04))
          for (let s = 1; s <= steps; s++) {
            const t = s / steps
            const u = prevUv.u + (nextUv.u - prevUv.u) * t
            const v = prevUv.v + (nextUv.v - prevUv.v) * t
            const pos = isoToWorld(diamond, u, v, box.w, box.h)
            points.push({ x: box.x + pos.x, depth: (box.y + pos.y - stage.floorTop) / span })
          }
          prevUv = nextUv
        }
      }
    }
    // 按实际路程分配步相，纵向行走和转弯都不再原地滑行。
    let prev = { x: this.from, depth: this.depth, length: 0 }
    this.route = [prev]
    const walkToSpot = this.pendingSpot?.approach === 'walk'
    for (let idx = 0; idx < points.length; idx++) {
      const pt = points[idx]
      let depth = Math.max(0, Math.min(1, pt.depth))
      const isFinalSpot = walkToSpot && idx === points.length - 1
      let x = isFinalSpot ? clampSpotX(pt.x, stage) : clampX(pt.x, stage, depth)
      if (map && activeBlocks.length && !isFinalSpot) {
        const { diamond, box } = map
        const isoAt = (px: number, pd: number) =>
          worldToIso(diamond, px - box.x, this.floorY(stage, pd) - box.y, box.w, box.h)
        const isClear = (px: number, pd: number) => {
          const uv = isoAt(px, pd)
          return activeBlocks.every(o => Math.hypot(uv.u - o.u, uv.v - o.v) >= o.radius)
        }
        // 已通过 planIsoPath 校验的合法绕行点若被 clampX 挤回障碍物内，保持其等距投影位置。
        if (!isClear(x, depth) && isClear(pt.x, depth)) {
          x = clampSpotX(pt.x, stage)
        }
        if (!isClear(x, depth)) {
          let uv = isoAt(x, depth)
          for (const o of activeBlocks) {
            const du = uv.u - o.u, dv = uv.v - o.v
            const dist = Math.hypot(du, dv)
            if (dist < o.radius) {
              const scale = (o.radius + 0.002) / (dist || 1)
              uv = { u: o.u + (dist ? du : 0.5 - o.u) * scale, v: o.v + (dist ? dv : 0.5 - o.v) * scale }
            }
          }
          const pos = isoToWorld(diamond, uv.u, uv.v, box.w, box.h)
          depth = Math.max(0, Math.min(1, (box.y + pos.y - stage.floorTop) / span))
          x = clampSpotX(box.x + pos.x, stage)
        }
      }
      const length = prev.length + Math.hypot(x - prev.x, (depth - prev.depth) * span)
      prev = { x, depth, length }
      this.route.push(prev)
    }
    this.to = prev.x
    this.targetDepth = prev.depth
  }

  private walkAt(progress: number, stage: RoamStage) {
    if (!this.route.length) this.planWalk(stage)
    const traveled = this.route[this.route.length - 1].length * ease(progress)
    let i = 1
    while (i < this.route.length - 1 && this.route[i].length < traveled) i++
    const a = this.route[i - 1], b = this.route[i]
    const length = b.length - a.length
    const p = length ? (traveled - a.length) / length : 0
    return {
      x: mix(a.x, b.x, p), depth: mix(a.depth, b.depth, p), traveled,
      face: b.x >= a.x ? 1 : -1,
      travelDepth: length ? (b.depth - a.depth) * (stage.floorBottom - stage.floorTop) / length : 0
    }
  }

  private pickMurmur(list: string[]) {
    return list[Math.floor(Math.random() * list.length)]
  }

  hold(now: number, durationMs = 1050) { this.heldUntil = now + durationMs }

  placeAt(x: number, depth: number, stage: RoamStage, now: number, holdMs = 1050) {
    const d = Math.max(0, Math.min(1, depth))
    const cx = clampX(x, stage, d)
    this.activeSpot = undefined
    this.pendingSpot = undefined
    this.queuedSpot = undefined
    this.jumpingToSpot = undefined
    this.jumpLegs = []
    this.route = []
    this.mode = 'walk'
    this.from = cx
    this.to = cx
    this.depth = d
    this.targetDepth = d
    this.elapsed = 0
    this.duration = 2400
    this.line = ''
    this.face = 1
    this.last = now
    this.heldUntil = now + holdMs
  }

  private pickSpotMurmur(spot: RoomSpot) {
    // 同一探头动作可用于隧道或猫砂盆，到位后的气泡沿用所点家具的台词。
    return spot.line ?? this.pickMurmur(poseMurmurs[spot.preferPose] ?? spotMurmurs[spot.kind])
  }

  private enterSpotAction(spot: RoomSpot, stage: RoamStage) {
    this.pendingSpot = undefined
    this.jumpingToSpot = undefined
    this.activeSpot = spot
    if (spot.approach === 'walk') {
      const span = Math.max(40, stage.floorBottom - stage.floorTop)
      this.depth = Math.max(0, Math.min(1, (spot.y - stage.floorTop) / span))
      this.targetDepth = this.depth
      const spotX = clampSpotX(spot.x, stage)
      this.from = spotX
      this.to = spotX
    } else {
      this.from = spot.x
      this.to = spot.x
    }
    this.mode = spot.preferPose === 'play' ? 'selfPlay' : spot.preferPose
    this.face = spot.faceDir ?? 1
    this.elapsed = 0
    this.duration = spot.exit ? 2400 : spot.preferPose === 'nap' || spot.preferPose === 'relax' ? 5600 : 5000
    this.line = this.pickSpotMurmur(spot)
  }

  // 玩家轻点家具/窗台/饮水机时，立刻呼唤小猫跑过去执行对应动作（地面物品走近互动，高台物品起跳落位）！
  goToSpot(spot: RoomSpot, stage: RoamStage, now: number) {
    this.heldUntil = 0
    this.last = now
    if (this.activeSpot?.exit) {
      // 隧道内连续点按只记录最后一个目的地，避免猫从管壁瞬移出来。
      this.queuedSpot = this.activeSpot.id === spot.id ? undefined : spot
      return
    }
    if (this.activeSpot?.id === spot.id && (isSpotActionMode(this.mode) || this.mode === 'selfPlay')) {
      this.elapsed = 0
      this.duration = 5200
      this.line = this.pickSpotMurmur(spot)
      return
    }
    if (this.activeSpot && isSpotActionMode(this.mode)) {
      if (this.activeSpot.approach === 'walk') {
        const curDepth = this.depth
        const curX = clampSpotX(this.activeSpot.x, stage)
        this.activeSpot = undefined
        this.beginApproachSpot(spot, curX, curDepth, stage, true)
      } else {
        this.queuedSpot = spot
        this.startJumpDown(this.activeSpot, stage)
      }
      return
    }
    if (this.mode === 'jump') {
      this.queuedSpot = spot
      return
    }
    // 快照当前地面位置，疾步小跑去目标位置或起跳点
    const p = this.duration > 0 ? Math.min(1, this.elapsed / this.duration) : 1
    const cur = this.mode === 'walk' ? this.walkAt(p, stage) : undefined
    const curX = cur?.x ?? this.from
    const curDepth = cur?.depth ?? this.depth
    this.activeSpot = undefined
    this.beginApproachSpot(spot, curX, curDepth, stage, true)
  }

  private beginApproachSpot(spot: RoomSpot, curX: number, curDepth: number, stage: RoamStage, eager: boolean) {
    this.depth = Math.max(0, Math.min(1, curDepth))
    this.from = clampSpotX(curX, stage)
    const walkUp = spot.approach === 'walk'
    const span = Math.max(40, stage.floorBottom - stage.floorTop)
    const ld = Math.max(0, Math.min(1, walkUp ? (spot.y - stage.floorTop) / span : (spot.launchDepth ?? 0.08)))
    const lx = walkUp ? clampSpotX(spot.x, stage) : clampX(spot.launchX ?? spot.x, stage, ld)
    const direct = Math.hypot(lx - this.from, (ld - this.depth) * span)
    this.pendingSpot = spot
    this.queuedSpot = undefined
    if (direct < (stage.floorMap ? 2 : 18)) {
      this.from = lx; this.to = lx; this.depth = ld; this.targetDepth = ld
      if (walkUp) this.enterSpotAction(spot, stage)
      else this.startJumpUp(spot, stage)
      return
    }
    this.mode = 'walk'
    this.to = lx
    this.targetDepth = ld
    this.planWalk(stage)
    const dist = this.route[this.route.length - 1].length
    this.elapsed = 0
    this.duration = eager
      ? Math.max(360, Math.min(1550, dist * 9 + 220))
      : Math.max(1200, Math.min(3400, dist * 16 + 480))
    this.face = this.to >= this.from ? 1 : -1
    this.line = eager ? '来啦来啦~' : ''
  }

  private startJumpUp(spot: RoomSpot, stage: RoamStage) {
    const startX = clampX(this.from, stage, this.depth)
    const startY = this.floorY(stage, this.depth)
    const startScale = depthScale(this.depth)
    const legs: JumpLeg[] = []
    if (spot.midX !== undefined && spot.midY !== undefined) {
      const midScale = spot.midScale ?? mix(startScale, spot.scale, 0.5)
      legs.push({
        fromX: startX, fromY: startY, fromScale: startScale,
        toX: spot.midX, toY: spot.midY, toScale: midScale,
        toRise: spot.midRise, arcHeight: 46, duration: 540
      })
      legs.push({
        fromX: spot.midX, fromY: spot.midY, fromScale: midScale,
        toX: spot.x, toY: spot.y, toScale: spot.scale,
        fromRise: spot.midRise, toRise: spot.rise, arcHeight: 42, duration: 520
      })
    } else {
      const climb = Math.max(0, startY - spot.y)
      legs.push({
        fromX: startX, fromY: startY, fromScale: startScale,
        toX: spot.x, toY: spot.y, toScale: spot.scale,
        // 吊床、软榻和窗台只有一段跳跃，也要把离地高度与地板移动分开插值。
        toRise: spot.rise, arcHeight: Math.min(78, 46 + climb * 0.18),
        duration: 660
      })
    }
    this.pendingSpot = undefined
    this.activeSpot = undefined
    this.jumpingToSpot = spot
    this.jumpLegs = legs
    this.mode = 'jump'
    this.elapsed = 0
    this.duration = legs[0].duration
    this.face = legs[0].toX >= legs[0].fromX ? 1 : -1
    this.line = ''
  }

  private startJumpDown(spot: RoomSpot, stage: RoamStage, direct = false) {
    const landDepth = Math.max(0.06, Math.min(0.92, spot.launchDepth ?? 0.14))
    const landX = clampX(spot.launchX ?? spot.x, stage, landDepth)
    const landY = this.floorY(stage, landDepth)
    const landScale = depthScale(landDepth)
    const legs: JumpLeg[] = []
    if (!direct && spot.midX !== undefined && spot.midY !== undefined) {
      const midScale = spot.midScale ?? mix(spot.scale, landScale, 0.5)
      legs.push({
        fromX: spot.x, fromY: spot.y, fromScale: spot.scale,
        toX: spot.midX, toY: spot.midY, toScale: midScale,
        fromRise: spot.rise, toRise: spot.midRise, arcHeight: 36, duration: 500
      })
      legs.push({
        fromX: spot.midX, fromY: spot.midY, fromScale: midScale,
        toX: landX, toY: landY, toScale: landScale,
        fromRise: spot.midRise, arcHeight: 40, duration: 520
      })
    } else {
      legs.push({
        fromX: spot.x, fromY: spot.y, fromScale: spot.scale,
        toX: landX, toY: landY, toScale: landScale,
        fromRise: spot.rise, arcHeight: 44, duration: 600
      })
    }
    this.activeSpot = undefined
    this.jumpingToSpot = undefined
    this.landX = landX
    this.landDepth = landDepth
    this.jumpLegs = legs
    this.mode = 'jump'
    this.elapsed = 0
    this.duration = legs[0].duration
    this.face = legs[0].toX >= legs[0].fromX ? 1 : -1
    this.line = ''
  }

  private pickAutonomousSpot(stage: RoamStage): RoomSpot | undefined {
    const elevated = stage.spots.filter(s => s.kind !== 'rug')
    if (!elevated.length) return undefined
    const free = stage.occupiedSpots
      ? elevated.filter(s => !stage.occupiedSpots!.has(s.id))
      : elevated
    // 全部占用时继续在地面活动，尤其不能让两只猫同时钻同一条隧道。
    if (!free.length) return undefined
    const chosen = free[this.spotCursor % free.length]
    this.spotCursor++
    return chosen
  }

  private syncSpotCoordinates(stage: RoamStage) {
    // 抽屉开合或窗口缩放时，同步更新栖息或目标热点的最新屏幕坐标；若家具被卸下则安全跳回地面。
    const find = (id?: string) => id ? stage.spots.find(s => s.id === id) : undefined
    if (this.pendingSpot) {
      const live = find(this.pendingSpot.id)
      if (live) this.pendingSpot = live
      else this.pendingSpot = undefined
    }
    if (this.queuedSpot) {
      const live = find(this.queuedSpot.id)
      this.queuedSpot = live
    }
    if (this.activeSpot) {
      const live = find(this.activeSpot.id)
      if (live) {
        this.activeSpot = live
      } else if (this.activeSpot.approach === 'walk') {
        // 收起隧道时留在管内当前脚点，仍响应途中已经点选的下一件家具。
        const spot = this.activeSpot
        if (spot.exit) {
          const p = ease(this.elapsed / this.duration)
          this.from = mix(spot.x, spot.exit.x, p)
          this.depth = (mix(spot.y, spot.exit.y, p) - stage.floorTop) / (stage.floorBottom - stage.floorTop)
        }
        this.activeSpot = undefined
        if (this.queuedSpot) this.beginApproachSpot(this.queuedSpot, this.from, this.depth, stage, true)
        else this.startFloorWalk(stage)
      } else {
        this.startJumpDown(this.activeSpot, stage, true)
      }
    }
    if (this.jumpingToSpot) {
      const live = find(this.jumpingToSpot.id)
      if (live) {
        this.jumpingToSpot = live
        const lastLeg = this.jumpLegs[this.jumpLegs.length - 1]
        if (lastLeg) { lastLeg.toX = live.x; lastLeg.toY = live.y; lastLeg.toScale = live.scale }
      } else {
        this.jumpingToSpot = undefined
        this.landDepth = 0.14
        this.landX = clampX(this.jumpLegs[0]?.fromX ?? this.from, stage, this.landDepth)
        const landY = this.floorY(stage, this.landDepth)
        const leg = this.jumpLegs[0]
        if (leg) {
          this.jumpLegs = [{ ...leg, toRise: 0, toX: this.landX, toY: landY, toScale: depthScale(this.landDepth) }]
        }
      }
    }
  }

  pose(now: number, _cat: Cat, paused: boolean, stage: RoamStage = DEFAULT_STAGE): RoamPose {
    const dt = Math.max(0, now - Math.max(this.heldUntil, this.last))
    this.last = now
    this.syncSpotCoordinates(stage)
    if (this.mode === 'walk' && this.route.length && this.routeKey !== stage.floorMap?.key) {
      // 布置变化后从当前脚点重新绕行，不能沿旧路线穿过刚放下的家具。
      const pos = this.walkAt(this.elapsed / this.duration, stage)
      this.from = pos.x
      this.depth = pos.depth
      this.duration = Math.max(350, this.duration - this.elapsed)
      this.elapsed = 0
      this.route = []
      if (this.pendingSpot) this.beginApproachSpot(this.pendingSpot, pos.x, pos.depth, stage, true)
    }
    if (!paused) this.elapsed += dt

    if (this.elapsed >= this.duration) {
      if (this.mode === 'walk') {
        this.stepOrigin += this.walkAt(1, stage).traveled * STEP_RAD_PER_PX
        this.from = this.to
        this.depth = this.targetDepth
        this.elapsed = 0
        if (this.pendingSpot) {
          if (this.pendingSpot.approach === 'walk') this.enterSpotAction(this.pendingSpot, stage)
          else this.startJumpUp(this.pendingSpot, stage)
        } else {
          // 首次漫步完保留原地扑球/连跳，后续交替主动跳上窗台/猫爬架/吊篮！
          const wantsSpot = this.cycleCount >= 1 && (this.cycleCount % 2 === 1 || Math.random() < 0.48)
          const chosen = wantsSpot ? this.pickAutonomousSpot(stage) : undefined
          this.cycleCount++
          if (chosen) {
            this.beginApproachSpot(chosen, this.from, this.depth, stage, false)
          } else {
            const rollPick = Math.random()
            if (rollPick < 0.34) {
              this.mode = 'hop'
              this.jumps = Math.random() < 0.5 ? 2 : 3
              this.duration = this.jumps * 520
              this.line = this.pickMurmur(floorMurmurs)
            } else if (rollPick < 0.68) {
              this.mode = 'selfPlay'
              this.playProp = this.cycleCount % 2 === 1 ? 'yarn' : 'butterfly'
              this.duration = 2200
              this.line = this.pickMurmur(floorMurmurs)
            } else {
              this.mode = 'roll'
              this.duration = 2600
              this.line = this.pickMurmur(poseMurmurs.roll ?? floorMurmurs)
            }
          }
        }
      } else if (this.mode === 'jump') {
        this.jumpLegs.shift()
        this.elapsed = 0
        if (this.jumpLegs.length > 0) {
          const next = this.jumpLegs[0]
          this.duration = next.duration
          this.face = next.toX >= next.fromX ? 1 : -1
        } else if (this.jumpingToSpot) {
          this.enterSpotAction(this.jumpingToSpot, stage)
        } else {
          // 已安全落回地板
          this.from = this.landX
          this.depth = this.landDepth
          this.to = this.from
          this.targetDepth = this.depth
          if (this.queuedSpot) {
            const nextSpot = this.queuedSpot
            this.queuedSpot = undefined
            this.beginApproachSpot(nextSpot, this.from, this.depth, stage, true)
          } else {
            this.startFloorWalk(stage)
          }
        }
      } else if (isSpotActionMode(this.mode) || (this.mode === 'selfPlay' && !!this.activeSpot)) {
        this.elapsed = 0
        if (this.activeSpot?.exit) {
          // 出口附近有可用的猫爬架时顺势攀爬，玩家点选和其他猫的占位优先。
          const exit = this.activeSpot.exit
          this.depth = (exit.y - stage.floorTop) / (stage.floorBottom - stage.floorTop)
          this.from = clampX(exit.x, stage, this.depth)
          const next = this.queuedSpot ?? stage.spots.find(s => s.kind === 'tree' && !stage.occupiedSpots?.has(s.id))
          this.activeSpot = undefined
          this.queuedSpot = undefined
          if (next) this.beginApproachSpot(next, this.from, this.depth, stage, false)
          else this.startFloorWalk(stage)
        } else if (this.activeSpot && this.activeSpot.approach !== 'walk') {
          this.startJumpDown(this.activeSpot, stage)
        } else {
          this.activeSpot = undefined
          this.startFloorWalk(stage)
        }
      } else {
        // hop / selfPlay 结束，继续探索全屏宽敞地板
        this.activeSpot = undefined
        this.from = this.to
        this.depth = this.targetDepth
        this.elapsed = 0
        this.startFloorWalk(stage)
      }
    }

    const p = this.duration > 0 ? Math.min(1, this.elapsed / this.duration) : 0
    const moving = !paused && now >= this.heldUntil

    // 1) 家具/窗台专属互动姿态（涵盖全部 28 件家具：栖息/打盹/喝水/干饭/玩耍/钻隧道/磨爪/观星/小憩）
    if ((isSpotActionMode(this.mode) || this.mode === 'selfPlay') && this.activeSpot) {
      const exit = this.activeSpot.exit
      if (exit) {
        // 中间一段完全藏在隧道里，出口先探头再伸展；脚点沿两端开口的连线前进。
        const t = ease(p)
        const x = mix(this.activeSpot.x, exit.x, t), y = mix(this.activeSpot.y, exit.y, t)
        const depth = (y - stage.floorTop) / (stage.floorBottom - stage.floorTop)
        const stridePhase = this.stepOrigin + t * Math.PI * 6
        return {
          x, y, depth, scale: depthScale(depth) * (1 - 0.42 * Math.sin(p * Math.PI)),
          face: -1, mode: 'peek', play: 0, playProp: this.playProp, lift: 0,
          stridePhase, stride: moving ? Math.sin(stridePhase) : 0, hopPhase: 0, squash: 0,
          spotId: this.activeSpot.id, spotProgress: p, line: moving && p > 0.82 ? this.line : ''
        }
      }
      const running = this.mode === 'run'
      const runPhase = this.stepOrigin + (running ? this.elapsed * 0.017 : 0)
      const isWalkSpot = this.activeSpot.approach === 'walk'
      const depth = isWalkSpot
        ? Math.max(0, Math.min(1, (this.activeSpot.y - stage.floorTop) / Math.max(40, stage.floorBottom - stage.floorTop)))
        : this.depth
      const x = isWalkSpot ? clampSpotX(this.activeSpot.x, stage) : this.activeSpot.x
      return {
        x,
        y: this.activeSpot.y,
        rise: this.activeSpot.rise,
        depth,
        scale: this.activeSpot.scale,
        lift: running ? Math.abs(Math.sin(runPhase)) * 5 : 0,
        stride: running ? Math.sin(runPhase) : 0,
        stridePhase: runPhase,
        hopPhase: 0,
        squash: 0,
        face: this.activeSpot.faceDir ?? 1,
        mode: moving ? this.mode : undefined,
        play: (Math.sin(this.elapsed / 260) + 1) * 0.5,
        playProp: this.playProp,
        spotId: this.activeSpot.id,
        spotProgress: p,
        line: moving && p < 0.82 ? this.line : ''
      }
    }

    // 2) 抛物线跳跃（跳上或跳下窗台 / 猫爬架 / 吊篮）
    if (this.mode === 'jump' && this.jumpLegs.length > 0) {
      const leg = this.jumpLegs[0]
      let x = leg.fromX, y = leg.fromY, scale = leg.fromScale, lift = 0, squash = 0
      if (p < 0.14) {
        squash = Math.sin((p / 0.14) * Math.PI) * 0.1
      } else if (p < 0.78) {
        const u = (p - 0.14) / 0.64
        x = mix(leg.fromX, leg.toX, u)
        y = mix(leg.fromY, leg.toY, u)
        scale = mix(leg.fromScale, leg.toScale, u)
        lift = (4 * u * (1 - u) * leg.arcHeight) / Math.max(0.45, scale)
      } else {
        const l = (p - 0.78) / 0.22
        x = leg.toX; y = leg.toY; scale = leg.toScale
        squash = Math.sin(l * Math.PI) * 0.13
      }
      return {
        x, y, depth: this.depth, scale, lift,
        // 与腾空段共用同一插值，落地缓冲时保持脚面贴合。
        rise: mix(leg.fromRise ?? 0, leg.toRise ?? 0, Math.max(0, Math.min(1, (p - .14) / .64))),
        stride: 0, stridePhase: this.stepOrigin, hopPhase: p, squash,
        face: this.face,
        mode: moving ? 'jump' : undefined,
        play: 0,
        playProp: this.playProp,
        spotId: this.jumpingToSpot?.id,
        line: ''
      }
    }

    // 3) 全屏地板漫步 / 连跳 / 扑球追蝶
    const step = this.mode === 'walk' ? this.walkAt(p, stage) : undefined
    if (step) this.face = step.face
    const mode = moving ? this.mode : undefined
    const traveled = step?.traveled ?? 0
    const stridePhase = this.stepOrigin + traveled * STEP_RAD_PER_PX
    const stride = mode === 'walk' ? Math.sin(stridePhase) : 0
    const beat = mode === 'hop' ? (p * this.jumps) % 1 : 0
    const flight = Math.min(1, beat / 0.76)
    const squash = beat > 0.76 ? Math.sin((beat - 0.76) / 0.24 * Math.PI) * 0.12 : 0
    const play = mode === 'selfPlay' ? Math.sin(p * 2 * Math.PI) ** 2 : 0
    const depth = step?.depth ?? this.depth
    let x = step
      ? (stage.floorMap?.obstacles.length ? step.x : clampX(step.x, stage, depth))
      : clampX(this.from + this.face * play * 10, stage, depth)
    if (!step && play > 0 && stage.floorMap?.obstacles.length) {
      const { diamond, box, obstacles } = stage.floorMap
      const yNow = this.floorY(stage, depth)
      const baseX = clampX(this.from, stage, depth)
      const baseUv = worldToIso(diamond, baseX - box.x, yNow - box.y, box.w, box.h)
      const nextUv = worldToIso(diamond, x - box.x, yNow - box.y, box.w, box.h)
      const intrudes = obstacles.some(
        o => o.radius > 0 &&
          Math.hypot(baseUv.u - o.u, baseUv.v - o.v) >= o.radius &&
          Math.hypot(nextUv.u - o.u, nextUv.v - o.v) < o.radius
      )
      if (intrudes) x = baseX
    }
    const scale = depthScale(depth)
    const y = this.floorY(stage, depth)

    return {
      x, y, depth, scale,
      lift: 4 * flight * (1 - flight) * 28 + Math.abs(stride) * 2.2 + play * 5,
      travelDepth: step?.travelDepth, stride, stridePhase, hopPhase: beat, squash, face: this.face, mode, play,
      playProp: this.playProp,
      line: moving && p < 0.72 ? this.line : ''
    }
  }

  private startFloorWalk(stage?: RoamStage) {
    this.mode = 'walk'
    this.elapsed = 0
    this.targetDepth = Math.random()
    this.to = this.destination(stage, this.targetDepth)
    this.planWalk(stage ?? DEFAULT_STAGE)
    const dist = this.route[this.route.length - 1].length
    this.duration = Math.max(2200, Math.min(6000, dist * 16 + 750 + Math.random() * 850))
    this.line = ''
  }
}
