import { ease, mix } from './catRoam'
import type { QuadrupedMode } from './catArt'

// 四层梦幻猫耳树屋（cat-house-4f-bg.jpg）精确归一化坐标（0..1），保证猫咪爪子严丝合缝踩在地板与每一级楼梯上。
export const HOUSE_MIN_NX = 0.29
export const HOUSE_MAX_NX = 0.71
export const FLOOR_WALK_NY = [0.836, 0.702, 0.566, 0.432] as const

export interface HouseStair {
  lowerFloor: number
  upperFloor: number
  bottom: { nx: number; ny: number }
  landing: { nx: number; ny: number }
  top: { nx: number; ny: number }
}

// 3 段与新猫耳树屋插画完全重合的双段转角木梯：1F→2F（右）、2F→3F（左）、3F→4F（右）
export const HOUSE_STAIRS: readonly HouseStair[] = [
  { lowerFloor: 0, upperFloor: 1, bottom: { nx: 0.58, ny: 0.822 }, landing: { nx: 0.68, ny: 0.768 }, top: { nx: 0.64, ny: 0.695 } },
  { lowerFloor: 1, upperFloor: 2, bottom: { nx: 0.43, ny: 0.688 }, landing: { nx: 0.32, ny: 0.630 }, top: { nx: 0.35, ny: 0.560 } },
  { lowerFloor: 2, upperFloor: 3, bottom: { nx: 0.57, ny: 0.555 }, landing: { nx: 0.68, ny: 0.495 }, top: { nx: 0.64, ny: 0.428 } }
]

const STEP_RAD_PER_NX = Math.PI / 0.035

const wanderLines = [
  '楼上风景真不错~',
  '喵呜，来串门啦！',
  '下楼找小伙伴玩~',
  '阳光暖洋洋的~',
  '抓到小蝴蝶啦！',
  '小串灯亮晶晶的~'
]

export interface TowerCatPose {
  floor: number
  floorProgress: number // 0..3 连续楼层高度，便于测试与景深排序
  nx: number
  ny: number
  face: number
  mode: QuadrupedMode
  lift: number
  stride: number
  stridePhase: number
  hopPhase: number
  squash: number
  play: number
  playProp: 'yarn' | 'butterfly'
  line: string
}

type TowerMode = 'walk' | 'selfPlay' | 'hop' | 'nap' | 'climb' | 'roll'

// 全景四层小屋中每只猫的自由漫步、双段转角木梯上下爬楼、扑球追蝶与打盹控制器。
export class CatTowerRoam {
  private floor: number
  private fromNx: number
  private toNx: number
  private mode: TowerMode = 'walk'
  private elapsed = 0
  private duration: number
  private face = 1
  private stepOrigin: number
  private cycleCount = 0
  private jumps = 2
  private playProp: 'yarn' | 'butterfly'
  private line = ''
  private heldUntil = 0

  // 双段转角楼梯攀爬状态
  private pendingTargetFloor?: number
  private climbFromFloor = 0
  private climbToFloor = 0
  private climbWaypoints: Array<{ nx: number; ny: number }> = []

  constructor(index: number, initialFloor: number, private last: number) {
    this.floor = Math.max(0, Math.min(FLOOR_WALK_NY.length - 1, initialFloor % FLOOR_WALK_NY.length))
    const starts = [0.34, 0.60, 0.44, 0.29, 0.68, 0.50]
    this.fromNx = starts[index % starts.length]
    this.toNx = this.pickWalkTarget()
    this.face = this.toNx >= this.fromNx ? 1 : -1
    this.duration = 2300 + (index % 4) * 380
    this.stepOrigin = index * 1.1
    this.playProp = index % 2 === 0 ? 'yarn' : 'butterfly'
  }

  get currentFloor(): number {
    return this.mode === 'climb' ? this.climbToFloor : this.floor
  }

  hold(now: number, durationMs = 950) {
    this.heldUntil = now + durationMs
  }

  private pickWalkTarget(): number {
    return this.fromNx >= 0.50
      ? HOUSE_MIN_NX + Math.random() * 0.22
      : 0.54 + Math.random() * (HOUSE_MAX_NX - 0.54)
  }

  private pickLine(): string {
    return wanderLines[Math.floor(Math.random() * wanderLines.length)]
  }

  private startWalkTo(targetNx: number, speed = 1) {
    const clamped = Math.max(HOUSE_MIN_NX, Math.min(HOUSE_MAX_NX, targetNx))
    this.mode = 'walk'
    this.toNx = clamped
    this.elapsed = 0
    const dist = Math.abs(this.toNx - this.fromNx)
    this.duration = Math.max(520, Math.min(3400, (dist * 5800 + 380) / speed))
    if (dist > 0.004) this.face = this.toNx >= this.fromNx ? 1 : -1
  }

  private beginClimb(targetFloor: number) {
    const goingUp = targetFloor > this.floor
    const lower = goingUp ? this.floor : targetFloor
    const stair = HOUSE_STAIRS[Math.max(0, Math.min(HOUSE_STAIRS.length - 1, lower))]
    this.climbFromFloor = this.floor
    this.climbToFloor = targetFloor
    this.climbWaypoints = goingUp
      ? [stair.bottom, stair.landing, stair.top]
      : [stair.top, stair.landing, stair.bottom]
    this.fromNx = this.climbWaypoints[0].nx
    this.toNx = this.climbWaypoints[2].nx
    this.pendingTargetFloor = undefined
    this.mode = 'climb'
    this.elapsed = 0
    this.duration = 1950
    this.face = this.climbWaypoints[1].nx >= this.climbWaypoints[0].nx ? 1 : -1
    this.line = goingUp ? '上楼玩去咯~' : '下楼串门啦~'
  }

  pose(now: number, floorCount: number, paused: boolean): TowerCatPose {
    const safeFloors = Math.max(1, Math.min(FLOOR_WALK_NY.length, floorCount))
    if (this.floor >= safeFloors) this.floor = safeFloors - 1
    if (this.climbToFloor >= safeFloors) {
      this.climbToFloor = safeFloors - 1
      this.mode = 'walk'
    }

    const dt = Math.max(0, now - Math.max(this.heldUntil, this.last))
    this.last = now
    if (!paused) this.elapsed += dt

    if (this.elapsed >= this.duration) {
      if (this.mode === 'walk') {
        this.stepOrigin += Math.abs(this.toNx - this.fromNx) * STEP_RAD_PER_NX
        this.fromNx = this.toNx
        this.elapsed = 0
        if (this.pendingTargetFloor !== undefined && this.pendingTargetFloor < safeFloors) {
          this.beginClimb(this.pendingTargetFloor)
        } else {
          this.cycleCount++
          const shouldClimb = safeFloors > 1 && (this.cycleCount % 2 === 1 || Math.random() < 0.50)
          if (shouldClimb) {
            const choices: number[] = []
            if (this.floor + 1 < safeFloors) choices.push(this.floor + 1)
            if (this.floor - 1 >= 0) choices.push(this.floor - 1)
            const nextFloor = choices[Math.floor(Math.random() * choices.length)]
            const goingUp = nextFloor > this.floor
            const stair = HOUSE_STAIRS[goingUp ? this.floor : nextFloor]
            const entryNx = goingUp ? stair.bottom.nx : stair.top.nx
            this.pendingTargetFloor = nextFloor
            this.line = ''
            if (Math.abs(entryNx - this.fromNx) < 0.03) {
              this.beginClimb(nextFloor)
            } else {
              this.startWalkTo(entryNx, 1.15)
            }
          } else {
            const roll = Math.random()
            if (roll < 0.36) {
              this.mode = 'selfPlay'
              this.playProp = this.cycleCount % 2 === 0 ? 'yarn' : 'butterfly'
              this.duration = 2100
            } else if (roll < 0.60) {
              this.mode = 'hop'
              this.jumps = 2
              this.duration = 1120
            } else if (roll < 0.80) {
              this.mode = 'roll'
              this.duration = 2400
            } else {
              this.mode = 'nap'
              this.duration = 2800
            }
            this.line = this.pickLine()
          }
        }
      } else if (this.mode === 'climb') {
        this.stepOrigin += 0.34 * STEP_RAD_PER_NX
        this.floor = this.climbToFloor
        this.fromNx = this.toNx
        this.elapsed = 0
        this.line = ''
        this.startWalkTo(this.pickWalkTarget(), 1)
      } else {
        this.elapsed = 0
        this.line = ''
        this.startWalkTo(this.pickWalkTarget(), 1)
      }
    }

    const p = this.duration > 0 ? Math.min(1, this.elapsed / this.duration) : 0
    const moving = !paused && now >= this.heldUntil

    if (this.mode === 'climb' && this.climbWaypoints.length === 3) {
      const [a, mid, b] = this.climbWaypoints
      // 前半程从起点爬到转角平台，后半程转向爬到目标楼层，完全贴合插画里的 L 型木梯！
      const firstLeg = p < 0.55
      const segP = ease(firstLeg ? p / 0.55 : (p - 0.55) / 0.45)
      const p0 = firstLeg ? a : mid
      const p1 = firstLeg ? mid : b
      const nx = mix(p0.nx, p1.nx, segP)
      const ny = mix(p0.ny, p1.ny, segP)
      const face = p1.nx >= p0.nx ? 1 : -1
      const stridePhase = this.stepOrigin + p * 0.36 * STEP_RAD_PER_NX
      const stepBounce = Math.abs(Math.sin(stridePhase)) * 5.5
      return {
        floor: this.floor,
        floorProgress: mix(this.climbFromFloor, this.climbToFloor, p),
        nx,
        ny,
        face,
        mode: moving ? 'climb' : 'idle',
        lift: stepBounce,
        stride: Math.sin(stridePhase),
        stridePhase,
        hopPhase: 0,
        squash: 0,
        play: 0,
        playProp: this.playProp,
        line: moving && p < 0.7 ? this.line : ''
      }
    }

    const eased = ease(p)
    const traveled = this.mode === 'walk' ? Math.abs(this.toNx - this.fromNx) * eased : 0
    const stridePhase = this.stepOrigin + traveled * STEP_RAD_PER_NX
    const stride = moving && this.mode === 'walk' ? Math.sin(stridePhase) : 0
    const beat = moving && this.mode === 'hop' ? (p * this.jumps) % 1 : 0
    const flight = Math.min(1, beat / 0.76)
    const squash = beat > 0.76 ? Math.sin(((beat - 0.76) / 0.24) * Math.PI) * 0.12 : 0
    const play = moving && this.mode === 'selfPlay' ? Math.sin(p * 2 * Math.PI) ** 2 : 0
    const nx = Math.max(
      HOUSE_MIN_NX,
      Math.min(HOUSE_MAX_NX, (this.mode === 'walk' ? mix(this.fromNx, this.toNx, eased) : this.fromNx) + this.face * play * 0.02)
    )
    const ny = FLOOR_WALK_NY[this.floor]
    const lift = this.mode === 'hop'
      ? 4 * flight * (1 - flight) * 22
      : this.mode === 'walk'
        ? Math.abs(stride) * 2.2
        : play * 4

    return {
      floor: this.floor,
      floorProgress: this.floor,
      nx,
      ny,
      face: this.face,
      mode: moving ? this.mode : 'idle',
      lift,
      stride,
      stridePhase,
      hopPhase: beat,
      squash,
      play,
      playProp: this.playProp,
      line: moving && p < 0.72 ? this.line : ''
    }
  }
}
