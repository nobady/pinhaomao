import { ease, mix } from './catRoam'
import type { FurniturePose } from '../data/cats'
import type { QuadrupedMode } from './catArt'

// 2.5D 加高四层猫屋（cat-house-4f-bg.jpg）精确归一化坐标（0..1），室内零楼梯：
// 左侧经由外置折返木梯上下 1F↔2F↔3F↔4F；右侧经由屋檐滑轮麻绳猫耳吊篮直达任意楼层。
export const HOUSE_MIN_NX = 0.27
export const HOUSE_MAX_NX = 0.73
// 室内行走线取自木地板中段，楼梯折返点和吊篮停靠点仍按各自的原画标记定位。
export const FLOOR_WALK_NY = [0.838, 0.692, 0.540, 0.390] as const

export interface HouseStair {
  lowerFloor: number
  upperFloor: number
  bottom: { nx: number; ny: number }
  landing: { nx: number; ny: number }
  top: { nx: number; ny: number }
}

// 左侧 3 段外置折返木梯：1F↔2F、2F↔3F、3F↔4F（全部贯通至 4F 阁楼左拱门）
export const HOUSE_STAIRS: readonly HouseStair[] = [
  { lowerFloor: 0, upperFloor: 1, bottom: { nx: 0.265, ny: 0.822 }, landing: { nx: 0.125, ny: 0.788 }, top: { nx: 0.255, ny: 0.692 } },
  { lowerFloor: 1, upperFloor: 2, bottom: { nx: 0.255, ny: 0.688 }, landing: { nx: 0.125, ny: 0.645 }, top: { nx: 0.255, ny: 0.542 } },
  { lowerFloor: 2, upperFloor: 3, bottom: { nx: 0.255, ny: 0.538 }, landing: { nx: 0.125, ny: 0.490 }, top: { nx: 0.260, ny: 0.390 } }
]

// 右侧滑轮与猫耳吊篮井道精确坐标
export const PULLEY_CENTER = { nx: 0.870, ny: 0.199 } as const
export const ELEVATOR_NX = 0.896

export interface ElevatorStop {
  doorNx: number
  balconyNx: number
  basketNy: number
}

// 1F–4F 右侧登乘阳台与吊篮停靠高度（与 2.5D 猫屋右拱门和木质阳台一一对应）
export const ELEVATOR_STOPS: readonly ElevatorStop[] = [
  { doorNx: 0.735, balconyNx: 0.825, basketNy: 0.826 },
  { doorNx: 0.735, balconyNx: 0.835, basketNy: 0.688 },
  { doorNx: 0.735, balconyNx: 0.835, basketNy: 0.538 },
  { doorNx: 0.735, balconyNx: 0.835, basketNy: 0.388 }
]

export interface ElevatorVisual {
  nx: number
  ny: number
  ropeAngle: number
  swayRad: number
  riderId?: string
  carrying: boolean
}

// 全景猫屋右侧共享滑轮吊篮控制器：负责响应猫咪预约呼叫、平滑升降、滑轮旋转与轻风摆动。
export class TowerElevator {
  private ny = ELEVATOR_STOPS[1].basketNy
  private targetNy = ELEVATOR_STOPS[1].basketNy
  private ropeAngle = 0
  private lastNow = 0
  private idleTargetFloor = 1
  private idleHoldUntil = 0
  private riderId?: string
  private carrying = false
  private impulseAt = -10000

  get activeRider(): string | undefined {
    return this.riderId
  }

  get currentNy(): number {
    return this.ny
  }

  claim(catId: string, pickupFloor: number): boolean {
    if (this.riderId && this.riderId !== catId) return false
    this.riderId = catId
    this.carrying = false
    this.targetNy = ELEVATOR_STOPS[Math.max(0, Math.min(ELEVATOR_STOPS.length - 1, pickupFloor))].basketNy
    return true
  }

  isAtFloor(floor: number, eps = 0.012): boolean {
    const stop = ELEVATOR_STOPS[Math.max(0, Math.min(ELEVATOR_STOPS.length - 1, floor))]
    return Math.abs(this.ny - stop.basketNy) <= eps
  }

  setCarryingPosition(catId: string, ny: number) {
    if (this.riderId !== catId) return
    const delta = ny - this.ny
    this.ny = ny
    this.targetNy = ny
    this.carrying = true
    this.ropeAngle += delta * 26
  }

  jiggle(now: number) {
    this.impulseAt = now
  }

  release(catId: string, now: number) {
    if (this.riderId !== catId) return
    this.riderId = undefined
    this.carrying = false
    this.idleHoldUntil = now + 2600
    this.impulseAt = now
  }

  step(now: number, floorCount: number, paused: boolean): ElevatorVisual {
    const dt = this.lastNow > 0 ? Math.min(0.06, Math.max(0, (now - this.lastNow) / 1000)) : 0
    this.lastNow = now
    const safeFloors = Math.max(1, Math.min(ELEVATOR_STOPS.length, floorCount))

    if (!paused && !this.carrying && dt > 0) {
      if (!this.riderId && now >= this.idleHoldUntil && Math.abs(this.ny - this.targetNy) < 0.004) {
        // 空载时轻缓在楼层间巡航停靠，让滑轮和吊篮始终充满生机感
        this.idleTargetFloor = (this.idleTargetFloor + 1) % safeFloors
        this.targetNy = ELEVATOR_STOPS[this.idleTargetFloor].basketNy
        this.idleHoldUntil = now + 4200
      }
      const speed = this.riderId ? 0.24 : 0.075 // 空载慢悠悠，呼叫接客迅速到达
      const diff = this.targetNy - this.ny
      const stepDist = Math.sign(diff) * Math.min(Math.abs(diff), speed * dt)
      this.ny += stepDist
      this.ropeAngle += stepDist * 26
    }

    const impulse = Math.exp(-Math.max(0, now - this.impulseAt) / 550) * Math.sin((now - this.impulseAt) / 75) * 0.09
    const breeze = Math.sin(now / 1150) * (this.carrying ? 0.024 : 0.042)
    return {
      nx: ELEVATOR_NX,
      ny: this.ny,
      ropeAngle: this.ropeAngle,
      swayRad: breeze + impulse,
      riderId: this.riderId,
      carrying: this.carrying
    }
  }
}

const STEP_RAD_PER_NX = Math.PI / 0.035

const wanderLines = [
  '楼上风景真不错~',
  '喵呜，来串门啦！',
  '下楼找小伙伴玩~',
  '阳光暖洋洋的~',
  '抓到小蝴蝶啦！',
  '小串灯亮晶晶的~'
]

export interface TowerFurnitureSpot {
  name: string
  nx: number
  ny: number
  pose: FurniturePose
  line: string
  faceDir?: 1 | -1
}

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
  spotId?: string
  spotProgress?: number
  line: string
  inBasket: boolean // true 时在吊篮内绘制，由前编织沿遮挡下半身
}

type TowerMode = 'walk' | 'selfPlay' | 'hop' | 'nap' | 'climb' | 'roll' | 'furniture' | 'waitBasket' | 'boardBasket' | 'rideBasket' | 'exitBasket'

// 全景四层猫屋中每只猫的自由漫步、左侧外置折返木梯爬楼、右侧滑轮吊篮升降、扑球追蝶与打盹控制器。
export class CatTowerRoam {
  private readonly catId: string
  private floor: number
  private fromNx: number
  private toNx: number
  private mode: TowerMode = 'walk'
  private elapsed = 0
  private duration: number
  private face = 1
  private stepOrigin: number
  private cycleCount = 0
  private travelCount = 0
  private jumps = 2
  private playProp: 'yarn' | 'butterfly'
  private line = ''
  private heldUntil = 0

  // 左侧外置楼梯 / 右侧滑轮吊篮跨层状态
  private pendingTravel?: { targetFloor: number; via: 'stairs' | 'basket' }
  private pendingFurniture?: TowerFurnitureSpot
  private activeFurniture?: TowerFurnitureSpot
  private lastFurnitureName = ''
  private climbFromFloor = 0
  private climbToFloor = 0
  private climbWaypoints: Array<{ nx: number; ny: number }> = []

  constructor(index: number, initialFloor: number, private last: number, catId = `tower-cat-${index}`) {
    this.catId = catId
    this.floor = Math.max(0, Math.min(FLOOR_WALK_NY.length - 1, initialFloor % FLOOR_WALK_NY.length))
    const starts = [0.34, 0.62, 0.44, 0.30, 0.66, 0.50]
    this.fromNx = starts[index % starts.length]
    this.toNx = this.pickWalkTarget()
    this.face = this.toNx >= this.fromNx ? 1 : -1
    this.duration = 1900 + (index % 4) * 340
    this.stepOrigin = index * 1.1
    this.travelCount = index // 奇偶错开：有的先走左外梯，有的先坐右吊篮，一进来就能看到两侧动感！
    this.playProp = index % 2 === 0 ? 'yarn' : 'butterfly'
  }

  get currentFloor(): number {
    if (
      this.mode === 'climb' ||
      this.mode === 'waitBasket' ||
      this.mode === 'boardBasket' ||
      this.mode === 'rideBasket' ||
      this.mode === 'exitBasket'
    ) {
      return this.climbToFloor
    }
    return this.floor
  }

  hold(now: number, durationMs = 950) {
    this.heldUntil = now + durationMs
  }

  private pickWalkTarget(): number {
    return this.fromNx >= 0.50
      ? HOUSE_MIN_NX + Math.random() * 0.22
      : 0.52 + Math.random() * (HOUSE_MAX_NX - 0.52)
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
    this.duration = Math.max(480, Math.min(3200, (dist * 5400 + 340) / speed))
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
    this.pendingTravel = undefined
    this.mode = 'climb'
    this.elapsed = 0
    this.duration = 1950
    this.face = this.climbWaypoints[1].nx >= this.climbWaypoints[0].nx ? 1 : -1
    this.line = goingUp ? '爬外梯上楼咯~' : '走外梯下楼啦~'
  }

  private beginBasketWait(targetFloor: number, elevator: TowerElevator, now: number) {
    this.climbFromFloor = this.floor
    this.climbToFloor = targetFloor
    this.pendingTravel = undefined
    if (!elevator.claim(this.catId, this.floor)) {
      // 若吊篮刚被其他猫占走，就改走相邻左外梯
      const fallback = this.floor + 1 < FLOOR_WALK_NY.length ? this.floor + 1 : Math.max(0, this.floor - 1)
      this.scheduleStairTravel(fallback)
      return
    }
    if (elevator.isAtFloor(this.floor)) {
      this.beginBasketBoard(elevator, now)
    } else {
      this.mode = 'waitBasket'
      this.elapsed = 0
      this.duration = 2600
      this.face = 1
      this.line = '等小吊篮来接我~'
    }
  }

  private beginBasketBoard(elevator: TowerElevator, now: number) {
    this.mode = 'boardBasket'
    this.elapsed = 0
    this.duration = 460
    this.face = 1
    this.line = ''
    elevator.jiggle(now)
  }

  private beginBasketRide(elevator: TowerElevator, now: number) {
    const floorDiff = Math.max(1, Math.abs(this.climbToFloor - this.climbFromFloor))
    this.mode = 'rideBasket'
    this.elapsed = 0
    this.duration = 1050 + floorDiff * 650
    this.face = -1 // 坐在吊篮里朝向树屋挥爪看风景
    this.line = this.climbToFloor > this.climbFromFloor ? '坐吊篮上楼咯~' : '坐吊篮下楼啦~'
    elevator.jiggle(now)
  }

  private beginBasketExit(elevator: TowerElevator, now: number) {
    this.mode = 'exitBasket'
    this.elapsed = 0
    this.duration = 460
    this.face = -1
    this.line = ''
    elevator.jiggle(now)
  }

  private scheduleStairTravel(nextFloor: number) {
    const goingUp = nextFloor > this.floor
    const stair = HOUSE_STAIRS[goingUp ? this.floor : nextFloor]
    const entryNx = goingUp ? stair.bottom.nx : stair.top.nx
    this.pendingTravel = { targetFloor: nextFloor, via: 'stairs' }
    this.line = ''
    if (Math.abs(entryNx - this.fromNx) < 0.03) {
      this.beginClimb(nextFloor)
    } else {
      this.startWalkTo(entryNx, 1.15)
    }
  }

  private enterFurnitureAction(spot: TowerFurnitureSpot) {
    this.pendingFurniture = undefined
    this.activeFurniture = spot
    this.lastFurnitureName = spot.name
    this.fromNx = Math.max(HOUSE_MIN_NX, Math.min(HOUSE_MAX_NX, spot.nx))
    this.toNx = this.fromNx
    this.mode = 'furniture'
    this.face = spot.faceDir ?? this.face
    this.elapsed = 0
    this.duration = spot.pose === 'nap' || spot.pose === 'relax' ? 3600 : 3200
    this.line = spot.line
  }

  private pickFurnitureSpot(spots: readonly TowerFurnitureSpot[]): TowerFurnitureSpot {
    const others = spots.length > 1 ? spots.filter(s => s.name !== this.lastFurnitureName) : spots
    const pool = others.length > 0 ? others : spots
    return pool[Math.floor(Math.random() * pool.length)]
  }

  pose(
    now: number,
    floorCount: number,
    paused: boolean,
    elevator?: TowerElevator,
    floorSpots?: ReadonlyArray<readonly TowerFurnitureSpot[]>
  ): TowerCatPose {
    const safeFloors = Math.max(1, Math.min(FLOOR_WALK_NY.length, floorCount))
    if (this.floor >= safeFloors) this.floor = safeFloors - 1
    if (this.climbToFloor >= safeFloors) {
      this.climbToFloor = safeFloors - 1
      if (this.mode !== 'walk') {
        elevator?.release(this.catId, now)
        this.mode = 'walk'
      }
    }

    const dt = Math.max(0, now - Math.max(this.heldUntil, this.last))
    this.last = now
    if (!paused) this.elapsed += dt

    // 若当前互动家具已被玩家撤走，平滑切回地板漫步
    const curFloorSpots = floorSpots?.[this.floor]
    if (this.mode === 'furniture' && this.activeFurniture && curFloorSpots && !curFloorSpots.some(s => s.name === this.activeFurniture!.name)) {
      this.activeFurniture = undefined
      this.startWalkTo(this.pickWalkTarget(), 1)
    }

    // 等待吊篮到达时：只要吊篮一到门口立刻上篮！
    if (this.mode === 'waitBasket') {
      if (!elevator) {
        this.mode = 'walk'
        this.startWalkTo(this.pickWalkTarget(), 1)
      } else if (elevator.isAtFloor(this.floor) || this.elapsed >= this.duration) {
        this.beginBasketBoard(elevator, now)
      }
    } else if (this.elapsed >= this.duration) {
      if (this.mode === 'walk') {
        this.stepOrigin += Math.abs(this.toNx - this.fromNx) * STEP_RAD_PER_NX
        this.fromNx = this.toNx
        this.elapsed = 0
        if (this.pendingTravel && this.pendingTravel.targetFloor < safeFloors) {
          this.pendingFurniture = undefined
          const { targetFloor, via } = this.pendingTravel
          if (via === 'basket' && elevator) {
            this.beginBasketWait(targetFloor, elevator, now)
          } else {
            this.beginClimb(targetFloor)
          }
        } else if (this.pendingFurniture) {
          const liveSpot = curFloorSpots?.find(s => s.name === this.pendingFurniture!.name) ?? this.pendingFurniture
          this.enterFurnitureAction(liveSpot)
        } else {
          this.cycleCount++
          const shouldTravel = safeFloors > 1 && (this.cycleCount % 2 === 1 || Math.random() < 0.48)
          if (shouldTravel) {
            this.travelCount++
            const preferBasket = !!elevator && !elevator.activeRider && (this.travelCount % 2 === 0)
            if (preferBasket && elevator) {
              // 坐吊篮可直达任意其他楼层（含跨多层 1F↔4F 等）
              const allTargets: number[] = []
              for (let f = 0; f < safeFloors; f++) if (f !== this.floor) allTargets.push(f)
              const nextFloor = allTargets[Math.floor(Math.random() * allTargets.length)]
              if (elevator.claim(this.catId, this.floor)) {
                this.pendingTravel = { targetFloor: nextFloor, via: 'basket' }
                this.line = ''
                const doorNx = ELEVATOR_STOPS[this.floor].doorNx
                if (Math.abs(doorNx - this.fromNx) < 0.03) {
                  this.beginBasketWait(nextFloor, elevator, now)
                } else {
                  this.startWalkTo(doorNx, 1.18)
                }
              } else {
                const choices: number[] = []
                if (this.floor + 1 < safeFloors) choices.push(this.floor + 1)
                if (this.floor - 1 >= 0) choices.push(this.floor - 1)
                this.scheduleStairTravel(choices[Math.floor(Math.random() * choices.length)])
              }
            } else {
              const choices: number[] = []
              if (this.floor + 1 < safeFloors) choices.push(this.floor + 1)
              if (this.floor - 1 >= 0) choices.push(this.floor - 1)
              const nextFloor = choices[Math.floor(Math.random() * choices.length)]
              this.scheduleStairTravel(nextFloor)
            }
          } else if (curFloorSpots && curFloorSpots.length > 0 && Math.random() < 0.82) {
            // 优先主动走向本层已摆放的真实家具，执行该家具专属动作与演出
            const spot = this.pickFurnitureSpot(curFloorSpots)
            if (Math.abs(spot.nx - this.fromNx) < 0.035) {
              this.enterFurnitureAction(spot)
            } else {
              this.pendingFurniture = spot
              this.line = ''
              this.startWalkTo(spot.nx, 1.08)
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
      } else if (this.mode === 'furniture') {
        this.activeFurniture = undefined
        this.line = ''
        this.startWalkTo(this.pickWalkTarget(), 1)
      } else if (this.mode === 'climb') {
        this.stepOrigin += 0.34 * STEP_RAD_PER_NX
        this.floor = this.climbToFloor
        this.fromNx = this.toNx
        this.elapsed = 0
        this.line = ''
        this.startWalkTo(this.pickWalkTarget(), 1)
      } else if (this.mode === 'boardBasket' && elevator) {
        this.beginBasketRide(elevator, now)
      } else if (this.mode === 'rideBasket' && elevator) {
        this.beginBasketExit(elevator, now)
      } else if (this.mode === 'exitBasket') {
        this.floor = this.climbToFloor
        this.fromNx = ELEVATOR_STOPS[this.floor].doorNx
        this.elapsed = 0
        this.line = ''
        elevator?.release(this.catId, now)
        this.startWalkTo(this.pickWalkTarget(), 1)
      } else {
        this.elapsed = 0
        this.line = ''
        this.startWalkTo(this.pickWalkTarget(), 1)
      }
    }

    const p = this.duration > 0 ? Math.min(1, this.elapsed / this.duration) : 0
    const moving = !paused && now >= this.heldUntil

    // 1) 左侧外置折返木梯攀爬
    if (this.mode === 'climb' && this.climbWaypoints.length === 3) {
      const [a, mid, b] = this.climbWaypoints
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
        line: moving && p < 0.72 ? this.line : '',
        inBasket: false
      }
    }

    // 2) 右侧阳台等吊篮
    if (this.mode === 'waitBasket') {
      const stop = ELEVATOR_STOPS[this.floor]
      return {
        floor: this.floor,
        floorProgress: this.floor,
        nx: stop.balconyNx,
        ny: FLOOR_WALK_NY[this.floor],
        face: 1,
        mode: 'idle',
        lift: 0,
        stride: 0,
        stridePhase: this.stepOrigin,
        hopPhase: 0,
        squash: 0,
        play: 0,
        playProp: this.playProp,
        line: moving ? this.line : '',
        inBasket: false
      }
    }

    // 3) 跳进右侧猫耳吊篮
    if (this.mode === 'boardBasket') {
      const stop = ELEVATOR_STOPS[this.climbFromFloor]
      const ep = ease(p)
      const nx = mix(stop.balconyNx, ELEVATOR_NX, ep)
      const ny = mix(FLOOR_WALK_NY[this.climbFromFloor], stop.basketNy + 0.016, ep)
      const arc = 4 * p * (1 - p) * 18
      elevator?.setCarryingPosition(this.catId, stop.basketNy)
      return {
        floor: this.climbFromFloor,
        floorProgress: this.climbFromFloor,
        nx,
        ny,
        face: 1,
        mode: moving ? 'hop' : 'idle',
        lift: arc,
        stride: 0,
        stridePhase: this.stepOrigin,
        hopPhase: p,
        squash: 0,
        play: 0,
        playProp: this.playProp,
        line: '',
        inBasket: p > 0.65
      }
    }

    // 4) 稳稳坐在右侧猫耳吊篮里随滑轮升降！
    if (this.mode === 'rideBasket') {
      const fromStop = ELEVATOR_STOPS[this.climbFromFloor]
      const toStop = ELEVATOR_STOPS[this.climbToFloor]
      const ep = ease(p)
      const basketNy = mix(fromStop.basketNy, toStop.basketNy, ep)
      elevator?.setCarryingPosition(this.catId, basketNy)
      return {
        floor: this.climbFromFloor,
        floorProgress: mix(this.climbFromFloor, this.climbToFloor, ep),
        nx: ELEVATOR_NX,
        ny: basketNy + 0.016,
        face: -1,
        mode: 'idle',
        lift: 0,
        stride: 0,
        stridePhase: this.stepOrigin,
        hopPhase: 0,
        squash: 0,
        play: 0,
        playProp: this.playProp,
        line: moving && p > 0.08 && p < 0.86 ? this.line : '',
        inBasket: true
      }
    }

    // 5) 到达目标层，从吊篮轻盈跳回右侧阳台进门
    if (this.mode === 'exitBasket') {
      const toStop = ELEVATOR_STOPS[this.climbToFloor]
      const ep = ease(p)
      const nx = mix(ELEVATOR_NX, toStop.doorNx, ep)
      const ny = mix(toStop.basketNy + 0.016, FLOOR_WALK_NY[this.climbToFloor], ep)
      const arc = 4 * p * (1 - p) * 18
      elevator?.setCarryingPosition(this.catId, toStop.basketNy)
      return {
        floor: this.climbToFloor,
        floorProgress: this.climbToFloor,
        nx,
        ny,
        face: -1,
        mode: moving ? 'hop' : 'idle',
        lift: arc,
        stride: 0,
        stridePhase: this.stepOrigin,
        hopPhase: p,
        squash: 0,
        play: 0,
        playProp: this.playProp,
        line: '',
        inBasket: p < 0.30
      }
    }

    // 6) 全景楼层真实家具专属互动姿态（携带 spotId 与 spotProgress，触发两段动作、编舞与家具特效）
    if (this.mode === 'furniture' && this.activeFurniture) {
      const spot = this.activeFurniture
      const mappedMode: QuadrupedMode = spot.pose === 'play' ? 'selfPlay' : spot.pose
      return {
        floor: this.floor,
        floorProgress: this.floor,
        nx: Math.max(HOUSE_MIN_NX, Math.min(HOUSE_MAX_NX, spot.nx)),
        ny: spot.ny,
        face: this.face,
        mode: moving ? mappedMode : 'idle',
        lift: 0,
        stride: 0,
        stridePhase: this.stepOrigin,
        hopPhase: 0,
        squash: 0,
        play: (Math.sin(this.elapsed / 260) + 1) * 0.5,
        playProp: this.playProp,
        spotId: spot.name,
        spotProgress: p,
        line: moving && p < 0.80 ? this.line : '',
        inBasket: false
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

    const finalMode: QuadrupedMode = !moving || this.mode === 'furniture' ? 'idle' : this.mode
    return {
      floor: this.floor,
      floorProgress: this.floor,
      nx,
      ny,
      face: this.face,
      mode: finalMode,
      lift,
      stride,
      stridePhase,
      hopPhase: beat,
      squash,
      play,
      playProp: this.playProp,
      line: moving && p < 0.72 ? this.line : '',
      inBasket: false
    }
  }
}
