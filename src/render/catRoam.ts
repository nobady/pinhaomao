import type { Cat } from '../core/types'

export const ROAM_MIN_X = 42
export const ROAM_MAX_X = 348
export const ROAM_SCALE_BACK = 0.58
export const ROAM_SCALE_FRONT = 0.78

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

export const ease = (n: number) => { const p = Math.max(0, Math.min(1, n)); return p * p * (3 - 2 * p) }
export const mix = (a: number, b: number, p: number) => a + (b - a) * p
export const depthScale = (depth: number) => mix(ROAM_SCALE_BACK, ROAM_SCALE_FRONT, Math.max(0, Math.min(1, depth)))
const clampX = (x: number, stage?: RoamStage) => {
  const minX = stage?.minX ?? ROAM_MIN_X
  const maxX = stage?.maxX ?? ROAM_MAX_X
  return Math.min(maxX, Math.max(minX, x))
}

// 单步周期对应的水平位移（逻辑像素），使短萌小碎步节奏与位移严格同步、杜绝滑步。
const STEP_RAD_PER_PX = Math.PI / 18

export type SpotKind = 'window' | 'tree' | 'basket' | 'rug' | 'bed' | 'play'
export type SpotPose = 'perch' | 'nap' | 'play'
export interface RoomSpot {
  id: string
  kind: SpotKind
  x: number
  y: number
  scale: number
  preferPose: SpotPose
  launchX?: number
  launchDepth?: number
  midX?: number
  midY?: number
  midScale?: number
}

export interface RoamStage {
  floorTop: number
  floorBottom: number
  spots: readonly RoomSpot[]
  occupiedSpots?: ReadonlySet<string>
  minX?: number
  maxX?: number
}

export type RoamMode = 'walk' | 'hop' | 'jump' | 'selfPlay' | 'perch' | 'nap'
export interface RoamPose {
  x: number
  y: number
  depth: number
  scale: number
  lift: number
  stride: number
  stridePhase: number
  hopPhase: number
  squash: number
  face: number
  mode?: RoamMode
  play: number
  playProp: 'yarn' | 'butterfly'
  spotId?: string
  line: string
}

interface JumpLeg {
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

  get currentSpotId(): string | undefined {
    return this.activeSpot?.id ?? this.jumpingToSpot?.id ?? this.pendingSpot?.id
  }

  private destination(stage?: RoamStage) {
    // 交替横跨整片宽敞地板（单层宽房可横跨 ~740px），避免连续原地兜圈。
    const minX = stage?.minX ?? ROAM_MIN_X
    const maxX = stage?.maxX ?? ROAM_MAX_X
    const mid = (minX + maxX) * 0.5
    const span = Math.max(40, (maxX - minX) * 0.42)
    return this.from >= mid
      ? minX + Math.random() * span
      : (maxX - span) + Math.random() * span
  }

  private floorY(stage: RoamStage, depth: number) {
    return mix(stage.floorTop, stage.floorBottom, Math.max(0, Math.min(1, depth)))
  }

  private pickMurmur(list: string[]) {
    return list[Math.floor(Math.random() * list.length)]
  }

  hold(now: number) { this.heldUntil = now + 1050 }

  // 玩家轻点窗台/猫爬架/吊篮时，立刻呼唤小猫兴冲冲跑去并一跃而上！
  goToSpot(spot: RoomSpot, stage: RoamStage, now: number) {
    this.heldUntil = 0
    this.last = now
    if (this.activeSpot?.id === spot.id && (this.mode === 'perch' || this.mode === 'nap')) {
      this.elapsed = 0
      this.duration = 5200
      this.line = this.pickMurmur(spotMurmurs[spot.kind])
      return
    }
    if (this.activeSpot && (this.mode === 'perch' || this.mode === 'nap')) {
      this.queuedSpot = spot
      this.startJumpDown(this.activeSpot, stage)
      return
    }
    if (this.mode === 'jump') {
      this.queuedSpot = spot
      return
    }
    // 快照当前地面位置，疾步小跑去起跳点
    const p = this.duration > 0 ? Math.min(1, this.elapsed / this.duration) : 1
    const eased = ease(p)
    const curX = this.mode === 'walk' ? mix(this.from, this.to, eased) : this.from
    const curDepth = this.mode === 'walk' ? mix(this.depth, this.targetDepth, eased) : this.depth
    this.beginApproachSpot(spot, curX, curDepth, stage, true)
  }

  private beginApproachSpot(spot: RoomSpot, curX: number, curDepth: number, stage: RoamStage, eager: boolean) {
    this.from = clampX(curX, stage)
    this.depth = Math.max(0, Math.min(1, curDepth))
    const lx = clampX(spot.launchX ?? spot.x, stage)
    const ld = Math.max(0, Math.min(1, spot.launchDepth ?? 0.08))
    const dist = Math.hypot(lx - this.from, (ld - this.depth) * Math.max(40, stage.floorBottom - stage.floorTop))
    this.pendingSpot = spot
    this.queuedSpot = undefined
    if (dist < 18) {
      this.from = lx; this.to = lx; this.depth = ld; this.targetDepth = ld
      this.startJumpUp(spot, stage)
      return
    }
    this.mode = 'walk'
    this.to = lx
    this.targetDepth = ld
    this.elapsed = 0
    this.duration = eager
      ? Math.max(360, Math.min(1550, dist * 9 + 220))
      : Math.max(1200, Math.min(3400, dist * 16 + 480))
    this.face = this.to >= this.from ? 1 : -1
    this.line = eager ? '来啦来啦~' : ''
  }

  private startJumpUp(spot: RoomSpot, stage: RoamStage) {
    const startX = clampX(this.from, stage)
    const startY = this.floorY(stage, this.depth)
    const startScale = depthScale(this.depth)
    const legs: JumpLeg[] = []
    if (spot.midX !== undefined && spot.midY !== undefined) {
      const midScale = spot.midScale ?? mix(startScale, spot.scale, 0.5)
      legs.push({
        fromX: startX, fromY: startY, fromScale: startScale,
        toX: spot.midX, toY: spot.midY, toScale: midScale,
        arcHeight: 46, duration: 540
      })
      legs.push({
        fromX: spot.midX, fromY: spot.midY, fromScale: midScale,
        toX: spot.x, toY: spot.y, toScale: spot.scale,
        arcHeight: 42, duration: 520
      })
    } else {
      const climb = Math.max(0, startY - spot.y)
      legs.push({
        fromX: startX, fromY: startY, fromScale: startScale,
        toX: spot.x, toY: spot.y, toScale: spot.scale,
        arcHeight: Math.min(78, 46 + climb * 0.18),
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
    const landX = clampX(spot.launchX ?? spot.x, stage)
    const landDepth = Math.max(0.06, Math.min(0.42, spot.launchDepth ?? 0.14))
    const landY = this.floorY(stage, landDepth)
    const landScale = depthScale(landDepth)
    const legs: JumpLeg[] = []
    if (!direct && spot.midX !== undefined && spot.midY !== undefined) {
      const midScale = spot.midScale ?? mix(spot.scale, landScale, 0.5)
      legs.push({
        fromX: spot.x, fromY: spot.y, fromScale: spot.scale,
        toX: spot.midX, toY: spot.midY, toScale: midScale,
        arcHeight: 36, duration: 500
      })
      legs.push({
        fromX: spot.midX, fromY: spot.midY, fromScale: midScale,
        toX: landX, toY: landY, toScale: landScale,
        arcHeight: 40, duration: 520
      })
    } else {
      legs.push({
        fromX: spot.x, fromY: spot.y, fromScale: spot.scale,
        toX: landX, toY: landY, toScale: landScale,
        arcHeight: 44, duration: 600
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
    const pool = free.length ? free : elevated
    const chosen = pool[this.spotCursor % pool.length]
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
        this.landX = clampX(this.jumpLegs[0]?.fromX ?? this.from, stage)
        this.landDepth = 0.14
        const landY = this.floorY(stage, this.landDepth)
        const leg = this.jumpLegs[0]
        if (leg) {
          this.jumpLegs = [{ ...leg, toX: this.landX, toY: landY, toScale: depthScale(this.landDepth) }]
        }
      }
    }
  }

  pose(now: number, _cat: Cat, paused: boolean, stage: RoamStage = DEFAULT_STAGE): RoamPose {
    const dt = Math.max(0, now - Math.max(this.heldUntil, this.last))
    this.last = now
    this.syncSpotCoordinates(stage)
    if (!paused) this.elapsed += dt

    if (this.elapsed >= this.duration) {
      if (this.mode === 'walk') {
        this.stepOrigin += Math.abs(this.to - this.from) * STEP_RAD_PER_PX
        this.from = this.to
        this.depth = this.targetDepth
        this.elapsed = 0
        if (this.pendingSpot) {
          this.startJumpUp(this.pendingSpot, stage)
        } else {
          // 首次漫步完保留原地扑球/连跳，后续交替主动跳上窗台/猫爬架/吊篮！
          const wantsSpot = this.cycleCount >= 1 && (this.cycleCount % 2 === 1 || Math.random() < 0.48)
          const chosen = wantsSpot ? this.pickAutonomousSpot(stage) : undefined
          this.cycleCount++
          if (chosen) {
            this.beginApproachSpot(chosen, this.from, this.depth, stage, false)
          } else {
            this.mode = Math.random() < 0.45 ? 'hop' : 'selfPlay'
            this.jumps = Math.random() < 0.5 ? 2 : 3
            this.playProp = this.cycleCount % 2 === 1 ? 'yarn' : 'butterfly'
            this.duration = this.mode === 'hop' ? this.jumps * 520 : 2200
            this.line = this.pickMurmur(floorMurmurs)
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
          const spot = this.jumpingToSpot
          this.jumpingToSpot = undefined
          this.activeSpot = spot
          this.from = spot.x
          this.to = spot.x
          this.mode = spot.preferPose === 'play' ? 'selfPlay' : spot.preferPose
          this.duration = spot.preferPose === 'nap' ? 5600 : 4800
          this.line = this.pickMurmur(spotMurmurs[spot.kind])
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
      } else if (this.mode === 'perch' || this.mode === 'nap') {
        this.elapsed = 0
        if (this.activeSpot) {
          this.startJumpDown(this.activeSpot, stage)
        } else {
          this.startFloorWalk(stage)
        }
      } else {
        // hop / selfPlay 结束，继续探索全屏宽敞地板
        this.from = this.to
        this.depth = this.targetDepth
        this.elapsed = 0
        this.startFloorWalk(stage)
      }
    }

    const p = this.duration > 0 ? Math.min(1, this.elapsed / this.duration) : 0
    const moving = !paused && now >= this.heldUntil

    // 1) 窗台 / 猫爬架 / 吊篮栖息或打盹姿态（揣手手面包猫）
    if ((this.mode === 'perch' || this.mode === 'nap') && this.activeSpot) {
      return {
        x: this.activeSpot.x,
        y: this.activeSpot.y,
        depth: 0,
        scale: this.activeSpot.scale,
        lift: 0,
        stride: 0,
        stridePhase: this.stepOrigin,
        hopPhase: 0,
        squash: 0,
        face: 1,
        mode: moving ? this.mode : undefined,
        play: 0,
        playProp: this.playProp,
        spotId: this.activeSpot.id,
        line: moving && p < 0.78 ? this.line : ''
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
    if (this.mode === 'walk') this.face = this.to >= this.from ? 1 : -1
    const mode = moving ? this.mode : undefined
    const eased = ease(p)
    const traveled = this.mode === 'walk' ? Math.abs(this.to - this.from) * eased : 0
    const stridePhase = this.stepOrigin + traveled * STEP_RAD_PER_PX
    const stride = mode === 'walk' ? Math.sin(stridePhase) : 0
    const beat = mode === 'hop' ? (p * this.jumps) % 1 : 0
    const flight = Math.min(1, beat / 0.76)
    const squash = beat > 0.76 ? Math.sin((beat - 0.76) / 0.24 * Math.PI) * 0.12 : 0
    const play = mode === 'selfPlay' ? Math.sin(p * 2 * Math.PI) ** 2 : 0
    const x = clampX(mix(this.from, this.to, eased) + this.face * play * 10, stage)
    const depth = Math.max(0, Math.min(1, mix(this.depth, this.targetDepth, eased)))
    const scale = depthScale(depth)
    const y = this.floorY(stage, depth)

    return {
      x, y, depth, scale,
      lift: 4 * flight * (1 - flight) * 28 + Math.abs(stride) * 2.2 + play * 5,
      stride, stridePhase, hopPhase: beat, squash, face: this.face, mode, play,
      playProp: this.playProp,
      line: moving && p < 0.72 ? this.line : ''
    }
  }

  private startFloorWalk(stage?: RoamStage) {
    this.mode = 'walk'
    this.to = this.destination(stage)
    this.targetDepth = Math.random()
    const dist = Math.abs(this.to - this.from)
    this.duration = Math.max(2200, Math.min(6000, dist * 16 + 750 + Math.random() * 850))
    this.line = ''
  }
}
