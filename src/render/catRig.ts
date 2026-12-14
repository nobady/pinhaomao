import type { Breed, Cat } from '../core/types'
import { getFurnitureInteraction } from '../data/cats'
import { heart, oval, sparkle, type Ctx } from './drawUtils'
import type { CatMotion, QuadrupedMode } from './catArt'

export interface RigInput {
  breed: Breed
  equipped?: Cat['equipped']
  x: number
  y: number
  scale: number
  now: number
  motion?: CatMotion
  age?: number
  face: number // 1 = right, -1 = left
  mode?: QuadrupedMode
  stride: number
  travelDepth?: number
  stridePhase?: number
  hopPhase?: number
  squash: number
  lift: number
  spotId?: string
  spotProgress?: number
  catKey?: string
  /** 是否自动绘制脚底接触影（舞台已有统一阴影时传 false）。 */
  drawShadow?: boolean
}

interface BreedPalette {
  coat: string
  coatLight: string
  coatShade: string
  belly: string
  stripe: string
  earInner: string
  eye: string
  eyeDeep: string
  nose: string
  blush: string
  outline: string
  pattern: 'tabby' | 'ragdoll' | 'calico' | 'tuxedo' | 'siamese' | 'silver'
}

const PALETTES: Readonly<Record<Breed, BreedPalette>> = {
  orange: {
    coat: '#F5BD72',
    coatLight: '#FDE0A6',
    coatShade: '#DF954B',
    belly: '#FFF7E8',
    stripe: '#C97538',
    earInner: '#F9B4B0',
    eye: '#6E4528',
    eyeDeep: '#3E2314',
    nose: '#E88B86',
    blush: 'rgba(244,142,146,0.44)',
    outline: '#5E3828',
    pattern: 'tabby'
  },
  ragdoll: {
    coat: '#FFF8EE',
    coatLight: '#FFFFFF',
    coatShade: '#EADED3',
    belly: '#FFFFFF',
    stripe: '#9B847E',
    earInner: '#F8C4C6',
    eye: '#599CC4',
    eyeDeep: '#2C5C7D',
    nose: '#E89B9E',
    blush: 'rgba(246,158,170,0.40)',
    outline: '#654944',
    pattern: 'ragdoll'
  },
  calico: {
    coat: '#FFF4E2',
    coatLight: '#FFFDF8',
    coatShade: '#EAD6BD',
    belly: '#FFFDF9',
    stripe: '#DF8B49',
    earInner: '#F9B6B4',
    eye: '#876335',
    eyeDeep: '#483118',
    nose: '#EA918F',
    blush: 'rgba(244,144,152,0.42)',
    outline: '#5E3B30',
    pattern: 'calico'
  },
  tuxedo: {
    coat: '#524D56',
    coatLight: '#6B6570',
    coatShade: '#3A363E',
    belly: '#FFFDF8',
    stripe: '#312D35',
    earInner: '#F2B2B8',
    eye: '#7FA34D',
    eyeDeep: '#3E5722',
    nose: '#E5969C',
    blush: 'rgba(244,152,166,0.38)',
    outline: '#2D2730',
    pattern: 'tuxedo'
  },
  siamese: {
    coat: '#F1DAB7',
    coatLight: '#FBEBD1',
    coatShade: '#D9BC92',
    belly: '#FAF0DE',
    stripe: '#6C4F46',
    earInner: '#DFB0A8',
    eye: '#56A4CC',
    eyeDeep: '#24587A',
    nose: '#5F443C',
    blush: 'rgba(234,144,144,0.34)',
    outline: '#533A33',
    pattern: 'siamese'
  },
  silver: {
    coat: '#E6EAEF',
    coatLight: '#F7F9FC',
    coatShade: '#C6CDD6',
    belly: '#FFFFFF',
    stripe: '#7C8592',
    earInner: '#F7BDC4',
    eye: '#4E9E63',
    eyeDeep: '#245B35',
    nose: '#E59AA0',
    blush: 'rgba(246,154,168,0.40)',
    outline: '#4D515B',
    pattern: 'silver'
  }
}

interface BonePose {
  bodyX: number
  bodyY: number
  bodyRot: number
  bodySx: number
  bodySy: number
  headX: number
  headY: number
  headRot: number
  earL: number
  earR: number
  tailA: number
  tailB: number
  tailC: number
  legBLx: number; legBLy: number; legBLr: number
  legBRx: number; legBRy: number; legBRr: number
  legFLx: number; legFLy: number; legFLr: number
  legFRx: number; legFRy: number; legFRr: number
  /** 0 = 四足站/走，1 = 坐姿，2 = 蜷窝睡，3 = 翻肚皮打滚，4 = 饿肚趴地 */
  posture: number
  eyeStyle: 'normal' | 'happy' | 'sleepy' | 'wide' | 'hungry'
  mouthStyle: 'smile' | 'open' | 'lick' | 'sleep'
  isLoaf: boolean
}

interface BlendMemory {
  lastNow: number
  pose: BonePose
}

const rigMemory = new Map<string, BlendMemory>()

const lerp = (a: number, b: number, t: number) => a + (b - a) * t

function hashSeed(key: string): number {
  let h = 2166136261
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return (h >>> 0) / 4294967296
}

/** 根据 60fps 时间、模式、互动与家具编舞求解目标骨骼姿态。 */
export function solveCatBones(input: RigInput): BonePose {
  const { now, mode = 'idle', motion, stride, squash, lift, spotId, spotProgress = 0 } = input
  const seed = hashSeed(input.catKey ?? input.breed)
  const t = now / 1000
  const breath = Math.sin(t * 2.6 + seed * 6.28)
  const tailWave = Math.sin(t * 3.1 + seed * 5.1)
  const tailWave2 = Math.sin(t * 3.1 - 0.9 + seed * 5.1)
  const earTwitchCycle = (t + seed * 7.3) % 4.6
  const earTwitch = earTwitchCycle < 0.18 ? Math.sin((earTwitchCycle / 0.18) * Math.PI) * 0.22 : 0

  const pose: BonePose = {
    bodyX: 0,
    bodyY: -22 + breath * 1.1,
    bodyRot: 0,
    bodySx: 1 + breath * 0.014 - squash * 0.08,
    bodySy: 1 - breath * 0.014 + squash * 0.10,
    headX: 20,
    headY: -22 + breath * 1.4,
    headRot: Math.sin(t * 1.4 + seed * 4) * 0.04,
    earL: -0.06 + earTwitch,
    earR: 0.06 - earTwitch * 0.4,
    tailA: -0.35 + tailWave * 0.22,
    tailB: -0.55 + tailWave2 * 0.28,
    tailC: 0.35 + tailWave2 * 0.32,
    legBLx: -20, legBLy: 0, legBLr: 0,
    legBRx: -11, legBRy: 0, legBRr: 0,
    legFLx: 10,  legFLy: 0, legFLr: 0,
    legFRx: 20,  legFRy: 0, legFRr: 0,
    posture: 0,
    eyeStyle: 'normal',
    mouthStyle: 'smile',
    isLoaf: false
  }

  // 1) 状态/交互演出优先（喂食 / 逗猫 / 抚摸 / 开心打滚 / 撒娇 / 饿肚趴地）
  if (motion === 'hungry') {
    const sigh = Math.sin(t * 2.1)
    pose.bodyY = -12 + sigh * 1.4
    pose.bodySx = 1.16 + sigh * 0.03
    pose.bodySy = 0.78 - sigh * 0.03
    pose.headX = 24
    pose.headY = -7 + sigh * 1.0
    pose.headRot = 0.18 + sigh * 0.04
    pose.earL = -0.34
    pose.earR = 0.36
    pose.tailA = 0.45 + Math.sin(t * 1.2) * 0.12
    pose.tailB = 0.25
    pose.tailC = -0.1
    pose.legBLx = -24; pose.legBLy = 2; pose.legBLr = 0.65
    pose.legBRx = -16; pose.legBRy = 2; pose.legBRr = 0.55
    pose.legFLx = 16;  pose.legFLy = 2; pose.legFLr = -0.65
    pose.legFRx = 24;  pose.legFRy = 2; pose.legFRr = -0.55
    pose.posture = 4
    pose.eyeStyle = 'hungry'
    pose.mouthStyle = 'open'
    return pose
  }

  if (motion === 'roll' || mode === 'roll') {
    const roll = Math.sin(t * 4.4)
    const kick = Math.sin(t * 8.8)
    pose.bodyX = roll * 7
    pose.bodyY = -19 + Math.abs(roll) * 2
    pose.bodyRot = roll * 0.36
    pose.bodySx = 1.06
    pose.bodySy = 0.94
    pose.headX = 18
    pose.headY = -17
    pose.headRot = -roll * 0.24
    pose.earL = -0.14
    pose.earR = 0.14
    pose.tailA = 0.2 + roll * 0.5
    pose.tailB = 0.4 - roll * 0.4
    pose.tailC = 0.5
    pose.legBLx = -18; pose.legBLy = -18 + kick * 5; pose.legBLr = -2.4 + kick * 0.35
    pose.legBRx = -8;  pose.legBRy = -20 - kick * 5; pose.legBRr = -2.5 - kick * 0.35
    pose.legFLx = 10;  pose.legFLy = -20 + kick * 5; pose.legFLr = 2.4 - kick * 0.35
    pose.legFRx = 20;  pose.legFRy = -18 - kick * 5; pose.legFRr = 2.5 + kick * 0.35
    pose.posture = 3
    pose.eyeStyle = 'happy'
    pose.mouthStyle = 'smile'
    return pose
  }

  if (motion === 'coax') {
    const sway = Math.sin(t * 4.2)
    pose.bodyX = sway * 5
    pose.bodyY = -20
    pose.bodyRot = sway * 0.14
    pose.headX = 19 + sway * 3
    pose.headY = -25
    pose.headRot = sway * 0.24
    pose.earL = -0.22
    pose.earR = 0.22
    pose.tailA = -0.6 + sway * 0.4
    pose.tailB = -0.5 + sway * 0.3
    pose.tailC = 0.45
    pose.legFLy = -3 - Math.max(0, sway) * 5
    pose.legFRy = -3 - Math.max(0, -sway) * 5
    pose.posture = 1
    pose.eyeStyle = 'wide'
    pose.mouthStyle = 'open'
    return pose
  }

  if (motion === 'happy' || motion === 'pet' || motion === 'adopt' || motion === 'equip') {
    const bounce = Math.abs(Math.sin(t * 6.0))
    pose.bodyY = -23 - bounce * (motion === 'pet' ? 3 : 10)
    pose.bodySx = 1 - bounce * 0.05
    pose.bodySy = 1 + bounce * 0.07
    pose.headY = -25 - bounce * 3
    pose.headRot = Math.sin(t * 5.2) * 0.12
    pose.tailA = -0.85 + Math.sin(t * 8.5) * 0.32
    pose.tailB = -0.65 + Math.sin(t * 8.5 - 0.8) * 0.35
    pose.tailC = 0.55
    pose.eyeStyle = 'happy'
    pose.mouthStyle = motion === 'pet' ? 'smile' : 'open'
    if (motion === 'pet') {
      pose.posture = 1
      pose.legBLx = -16; pose.legBRx = -10
    }
    return pose
  }

  if (motion === 'eat') {
    const chew = Math.sin(t * 10.5)
    pose.bodyY = -20 + chew * 1.2
    pose.bodyRot = 0.16
    pose.headX = 24
    pose.headY = -12 + Math.abs(chew) * 4.5
    pose.headRot = 0.32 + chew * 0.10
    pose.tailA = -0.45 + Math.sin(t * 5.2) * 0.28
    pose.eyeStyle = 'happy'
    pose.mouthStyle = chew > 0 ? 'open' : 'lick'
    return pose
  }

  if (motion === 'play') {
    const bat = Math.sin(t * 8.6)
    pose.bodyY = -24 - Math.max(0, bat) * 8
    pose.bodyRot = -0.14 - Math.max(0, bat) * 0.12
    pose.headY = -27
    pose.headRot = -0.12 + bat * 0.10
    pose.legFRx = 24 + Math.max(0, bat) * 7
    pose.legFRy = -12 - Math.max(0, bat) * 14
    pose.legFRr = -0.95 - Math.max(0, bat) * 0.45
    pose.tailA = -0.75 + Math.sin(t * 9.5) * 0.42
    pose.eyeStyle = 'wide'
    pose.mouthStyle = 'open'
    return pose
  }

  // 2) 跳跃 / 起落抛物线
  if (mode === 'jump' || mode === 'hop') {
    const arc = Math.min(1, lift / 42)
    pose.bodyY = -23 - lift
    pose.bodyRot = -0.20 * arc
    pose.bodySx = 1 - 0.08 * arc
    pose.bodySy = 1 + 0.12 * arc
    pose.headX = 22
    pose.headY = -25 - lift * 0.05
    pose.headRot = -0.12 * arc
    pose.legBLx = -24; pose.legBLy = 6 * arc; pose.legBLr = 0.55 * arc
    pose.legBRx = -16; pose.legBRy = 5 * arc; pose.legBRr = 0.48 * arc
    pose.legFLx = 14;  pose.legFLy = -8 * arc; pose.legFLr = -0.62 * arc
    pose.legFRx = 24;  pose.legFRy = -10 * arc; pose.legFRr = -0.72 * arc
    pose.tailA = 0.25 * arc
    pose.tailB = 0.35 * arc
    pose.eyeStyle = 'wide'
    return pose
  }

  // 3) 60fps 严格同步地速的四足步态（零滑步！）
  if (mode === 'walk' || mode === 'run' || stride > 0.06) {
    const phase = input.stridePhase ?? t * (mode === 'run' ? 14 : 9.5)
    const amp = Math.max(0.35, Math.min(1, stride || 0.85))
    const bob = Math.abs(Math.sin(phase)) * 3.6 * amp
    const strideX = (mode === 'run' ? 11.5 : 8.5) * amp
    const strideY = (mode === 'run' ? 7.5 : 5.5) * amp
    pose.bodyY = -22 - bob
    pose.bodyRot = Math.sin(phase * 2) * 0.035 * amp
    pose.headY = -23 - bob * 0.65
    pose.headRot = Math.sin(phase) * 0.05 * amp
    // 斜向和纵向行走时逐渐收短横向步幅，前后爪在地板纵深方向交替落下。
    const depth = input.travelDepth ?? 0
    const side = Math.sqrt(Math.max(0, 1 - depth * depth))
    pose.headX *= side
    pose.headY += depth * 7
    pose.bodySx *= 0.88 + side * 0.12
    // 对角步态：前右+后左同相，前左+后右反相
    const s1 = Math.sin(phase), c1 = Math.cos(phase)
    const s2 = Math.sin(phase + Math.PI), c2 = Math.cos(phase + Math.PI)
    pose.legFRx = 19 + s1 * strideX;  pose.legFRy = -Math.max(0, c1) * strideY; pose.legFRr = -s1 * 0.38 * amp
    pose.legBLx = -19 + s1 * strideX; pose.legBLy = -Math.max(0, c1) * strideY; pose.legBLr = -s1 * 0.38 * amp
    pose.legFLx = 11 + s2 * strideX;  pose.legFLy = -Math.max(0, c2) * strideY; pose.legFLr = -s2 * 0.38 * amp
    pose.legBRx = -11 + s2 * strideX; pose.legBRy = -Math.max(0, c2) * strideY; pose.legBRr = -s2 * 0.38 * amp
    if (depth) {
      const shift = depth * s1 * strideX * 0.5
      pose.legFRx = 10 + (pose.legFRx - 10) * side
      pose.legFLx = -10 + (pose.legFLx + 10) * side
      pose.legBRx = -10 + (pose.legBRx + 10) * side
      pose.legBLx = 10 + (pose.legBLx - 10) * side
      pose.legFRy += shift - Math.max(0, -depth) * 9
      pose.legFLy -= shift + Math.max(0, -depth) * 9
      pose.legBRy -= shift + Math.max(0, depth) * 9
      pose.legBLy += shift - Math.max(0, depth) * 9
    }
    pose.tailA = -0.68 + Math.sin(phase * 0.5) * 0.25
    pose.tailB = -0.52 + Math.sin(phase * 0.5 - 0.8) * 0.30
    pose.tailC = 0.42
    return pose
  }

  // 4) 蜷缩打盹 / 睡觉
  if (mode === 'nap') {
    const slow = Math.sin(t * 1.6 + seed * 6)
    pose.bodyY = -14 + slow * 1.1
    pose.bodySx = 1.12 + slow * 0.025
    pose.bodySy = 0.84 - slow * 0.02
    pose.headX = 16
    pose.headY = -13 + slow * 0.9
    pose.headRot = 0.14
    pose.earL = -0.18
    pose.earR = 0.18
    pose.tailA = 0.65
    pose.tailB = 0.85
    pose.tailC = 0.65
    pose.posture = 2
    pose.isLoaf = true
    pose.eyeStyle = 'sleepy'
    pose.mouthStyle = 'sleep'
    return pose
  }

  // 5) 家具专属 60fps 细腻编舞（全部 28 件家具逐件生动呈现！）
  const furnSpec = spotId ? getFurnitureInteraction(spotId) : undefined
  if (furnSpec) {
    const early = spotProgress < 0.55
    switch (furnSpec.choreography) {
      case 'lap': {
        const lap = Math.sin(t * 9.0)
        pose.bodyRot = early ? 0.20 : -0.04
        pose.headX = 23
        pose.headY = early ? -10 + Math.abs(lap) * 3.5 : -24
        pose.headRot = early ? 0.34 + lap * 0.08 : -0.06
        pose.eyeStyle = early ? 'happy' : 'normal'
        pose.mouthStyle = early && lap > 0 ? 'lick' : 'smile'
        pose.tailA = -0.45 + tailWave * 0.26
        return pose
      }
      case 'chomp':
      case 'tiptoe':
      case 'sniffBloom': {
        const chew = Math.sin(t * 8.2)
        const standing = furnSpec.choreography === 'tiptoe' && early
        pose.bodyRot = standing ? -0.18 : 0.14
        pose.bodyY = standing ? -26 : -21
        pose.headX = 23
        pose.headY = standing ? -28 + chew * 2 : -14 + Math.abs(chew) * 4
        pose.headRot = standing ? -0.22 + chew * 0.08 : 0.24 + chew * 0.08
        pose.eyeStyle = 'happy'
        pose.mouthStyle = chew > 0 ? 'open' : 'smile'
        return pose
      }
      case 'scratch': {
        if (early) {
          const r = Math.sin(t * 11)
          pose.bodyY = -27
          pose.bodyRot = -0.34
          pose.bodySy = 1.08
          pose.headX = 16
          pose.headY = -34
          pose.headRot = -0.18
          pose.legFRx = 24; pose.legFRy = -20 + r * 6; pose.legFRr = -1.1
          pose.legFLx = 18; pose.legFLy = -18 - r * 6; pose.legFLr = -0.95
          pose.eyeStyle = 'wide'
        } else {
          // 后半段大伸懒腰
          pose.bodyY = -17
          pose.bodyRot = 0.22
          pose.bodySx = 1.15
          pose.bodySy = 0.86
          pose.headX = 25; pose.headY = -14; pose.headRot = 0.08
          pose.legFLx = 24; pose.legFRx = 29; pose.legFLr = -0.5; pose.legFRr = -0.55
          pose.tailA = -0.95
          pose.eyeStyle = 'happy'
        }
        return pose
      }
      case 'batHigh':
      case 'wallHop': {
        const j = Math.max(0, Math.sin(t * 6.8))
        pose.bodyY = -24 - j * 14
        pose.bodyRot = -0.24 - j * 0.14
        pose.headX = 18; pose.headY = -32
        pose.headRot = -0.26
        pose.legFRx = 22; pose.legFRy = -22 - j * 12; pose.legFRr = -1.35
        pose.legFLx = 14; pose.legFLy = -14 - j * 8;  pose.legFLr = -0.95
        pose.eyeStyle = 'wide'
        pose.mouthStyle = 'open'
        return pose
      }
      case 'pounce':
      case 'tunnelDash': {
        const p = Math.sin(t * 6.2)
        pose.bodyX = p * 7
        pose.bodyY = -21 - Math.max(0, p) * 9
        pose.bodyRot = p > 0 ? -0.14 : 0.16
        pose.bodySx = p > 0 ? 1.06 : 0.94
        pose.headX = 22; pose.headY = -20
        pose.earL = -0.22; pose.earR = 0.22
        pose.legFRx = 24 + Math.max(0, p) * 6; pose.legFRy = -Math.max(0, p) * 10
        pose.tailA = -0.5 + Math.sin(t * 10) * 0.45
        pose.eyeStyle = 'wide'
        return pose
      }
      case 'dig':
      case 'sweep':
      case 'knead': {
        const k = Math.sin(t * 7.8)
        pose.bodyY = -21 + Math.abs(k) * 2
        pose.bodyRot = 0.10
        pose.headX = 21; pose.headY = -17
        pose.headRot = 0.18 + k * 0.08
        pose.legFLy = -Math.max(0, k) * 6;  pose.legFLr = -k * 0.35
        pose.legFRy = -Math.max(0, -k) * 6; pose.legFRr = k * 0.35
        pose.eyeStyle = furnSpec.choreography === 'knead' ? 'happy' : 'wide'
        return pose
      }
      case 'peekGaze':
      case 'gazeUp':
      case 'climbPerch': {
        const look = Math.sin(t * 2.4)
        pose.posture = 1
        pose.bodyY = -22
        pose.bodyRot = -0.10
        pose.headX = 16
        pose.headY = -28
        pose.headRot = -0.22 + look * 0.08
        pose.tailA = -0.55 + tailWave * 0.18
        pose.eyeStyle = furnSpec.choreography === 'peekGaze' ? 'wide' : 'normal'
        return pose
      }
      case 'hammockSwing':
      case 'curlNap':
      case 'burrow': {
        const sway = Math.sin(t * 2.1)
        pose.bodyX = furnSpec.choreography === 'hammockSwing' ? sway * 4 : 0
        pose.bodyY = -15
        pose.bodyRot = furnSpec.choreography === 'hammockSwing' ? sway * 0.08 : 0
        pose.headX = 16; pose.headY = -14
        pose.isLoaf = true
        pose.posture = 2
        pose.eyeStyle = 'sleepy'
        pose.mouthStyle = 'sleep'
        return pose
      }
      case 'roll': {
        const r = Math.sin(t * 4.4)
        pose.bodyX = r * 6; pose.bodyRot = r * 0.34; pose.headRot = -r * 0.22
        pose.posture = 3; pose.eyeStyle = 'happy'
        return pose
      }
      default: {
        // warmBask / teaSit 等治愈暖融姿态
        const sway = Math.sin(t * 2.8)
        pose.posture = 1
        pose.bodyY = -21
        pose.headX = 17; pose.headY = -26
        pose.headRot = sway * 0.12
        pose.eyeStyle = 'happy'
        return pose
      }
    }
  }

  // 6) 默认坐姿 / 观景 / 放松 / 自娱自乐
  if (mode === 'perch' || mode === 'relax' || mode === 'stargaze' || mode === 'peek') {
    pose.posture = 1
    pose.bodyY = -22 + breath * 1.0
    pose.headX = 16
    pose.headY = -27 + breath * 1.2
    pose.headRot = mode === 'stargaze' ? -0.20 : Math.sin(t * 1.6 + seed * 3) * 0.08
    pose.legBLx = -16; pose.legBRx = -10
    pose.legFLx = 12;  pose.legFRx = 18
    pose.eyeStyle = mode === 'relax' ? 'happy' : 'normal'
    return pose
  }

  if (mode === 'drink' || mode === 'eat') {
    const bob = Math.sin(t * 8.5)
    pose.bodyRot = 0.16
    pose.headX = 23
    pose.headY = -12 + Math.abs(bob) * 4
    pose.headRot = 0.30 + bob * 0.08
    pose.eyeStyle = 'happy'
    pose.mouthStyle = mode === 'drink' ? 'lick' : 'open'
    return pose
  }

  if (mode === 'selfPlay') {
    const bat = Math.sin(t * 7.8)
    pose.bodyY = -23 - Math.max(0, bat) * 5
    pose.bodyRot = -0.10
    pose.legFRx = 24 + Math.max(0, bat) * 5
    pose.legFRy = -10 - Math.max(0, bat) * 10
    pose.legFRr = -0.9
    pose.eyeStyle = 'wide'
    return pose
  }

  // 温柔站立待机（带轻微呼吸与缓慢摇尾）
  return pose
}

function blendPose(key: string, target: BonePose, now: number): BonePose {
  const prev = rigMemory.get(key)
  if (!prev || now <= prev.lastNow || now - prev.lastNow > 600) {
    rigMemory.set(key, { lastNow: now, pose: { ...target } })
    return target
  }
  const dt = Math.min(0.06, (now - prev.lastNow) / 1000)
  // 220ms 柔和指数阻尼插值，状态切换如丝般顺滑
  const alpha = 1 - Math.exp(-dt * 14)
  const p = prev.pose
  const next: BonePose = {
    bodyX: lerp(p.bodyX, target.bodyX, alpha),
    bodyY: lerp(p.bodyY, target.bodyY, alpha),
    bodyRot: lerp(p.bodyRot, target.bodyRot, alpha),
    bodySx: lerp(p.bodySx, target.bodySx, alpha),
    bodySy: lerp(p.bodySy, target.bodySy, alpha),
    headX: lerp(p.headX, target.headX, alpha),
    headY: lerp(p.headY, target.headY, alpha),
    headRot: lerp(p.headRot, target.headRot, alpha),
    earL: lerp(p.earL, target.earL, alpha),
    earR: lerp(p.earR, target.earR, alpha),
    tailA: lerp(p.tailA, target.tailA, alpha),
    tailB: lerp(p.tailB, target.tailB, alpha),
    tailC: lerp(p.tailC, target.tailC, alpha),
    legBLx: lerp(p.legBLx, target.legBLx, alpha), legBLy: lerp(p.legBLy, target.legBLy, alpha), legBLr: lerp(p.legBLr, target.legBLr, alpha),
    legBRx: lerp(p.legBRx, target.legBRx, alpha), legBRy: lerp(p.legBRy, target.legBRy, alpha), legBRr: lerp(p.legBRr, target.legBRr, alpha),
    legFLx: lerp(p.legFLx, target.legFLx, alpha), legFLy: lerp(p.legFLy, target.legFLy, alpha), legFLr: lerp(p.legFLr, target.legFLr, alpha),
    legFRx: lerp(p.legFRx, target.legFRx, alpha), legFRy: lerp(p.legFRy, target.legFRy, alpha), legFRr: lerp(p.legFRr, target.legFRr, alpha),
    posture: lerp(p.posture, target.posture, alpha),
    eyeStyle: target.eyeStyle,
    mouthStyle: target.mouthStyle,
    isLoaf: target.isLoaf
  }
  prev.lastNow = now
  prev.pose = next
  return next
}

function drawArticulatedLeg(
  c: Ctx,
  x: number,
  y: number,
  rot: number,
  pal: BreedPalette,
  far: boolean,
  hasMitten: boolean
) {
  c.save()
  c.translate(x, y)
  c.rotate(rot)
  const fill = far ? pal.coatShade : pal.coat
  c.fillStyle = fill
  c.strokeStyle = pal.outline
  c.lineWidth = 2.6
  c.lineJoin = 'round'
  c.lineCap = 'round'
  // 软萌肉感小短腿（上略圆、下小肉爪）
  c.beginPath()
  c.moveTo(-5.8, -16)
  c.quadraticCurveTo(-6.4, -4, -5.2, 2.5)
  c.quadraticCurveTo(0, 5.2, 6.2, 2.2)
  c.quadraticCurveTo(6.6, -5, 5.2, -16)
  c.closePath()
  c.fill()
  if (hasMitten) {
    c.save()
    c.clip()
    oval(c, 0.5, 1.5, 7.2, 4.6, pal.pattern === 'siamese' ? pal.stripe : '#FFFDF8')
    c.restore()
  }
  c.stroke()
  // 小爪瓣细纹
  c.beginPath()
  c.moveTo(1.2, 0.6); c.lineTo(1.6, 3.3)
  c.moveTo(3.6, 0.2); c.lineTo(3.9, 2.8)
  c.lineWidth = 1.4
  c.stroke()
  c.restore()
}

function drawTailChain(c: Ctx, pal: BreedPalette, a: number, b: number, d: number) {
  // 4 段连续贝塞尔骨骼尾巴：根部在屁股后上方 (-26, -4)
  const p0x = -24, p0y = -4
  const len1 = 15, len2 = 14, len3 = 12
  // Canvas 的 Y 轴向下，负角度要把尾巴抬离地面。
  const ang1 = Math.PI - a
  const p1x = p0x + Math.cos(ang1) * len1
  const p1y = p0y + Math.sin(ang1) * len1
  const ang2 = ang1 - b
  const p2x = p1x + Math.cos(ang2) * len2
  const p2y = p1y + Math.sin(ang2) * len2
  const ang3 = ang2 - d
  const p3x = p2x + Math.cos(ang3) * len3
  const p3y = p2y + Math.sin(ang3) * len3

  c.save()
  c.lineCap = 'round'
  c.lineJoin = 'round'
  // 外描边层
  c.beginPath()
  c.moveTo(p0x, p0y)
  c.bezierCurveTo(p1x, p1y, p2x, p2y, p3x, p3y)
  c.strokeStyle = pal.outline
  c.lineWidth = 13.5
  c.stroke()
  // 毛色填充层
  c.strokeStyle = pal.pattern === 'ragdoll' || pal.pattern === 'siamese' ? pal.stripe : pal.coat
  c.lineWidth = 8.4
  c.stroke()
  // 虎斑/银渐层尾环或三花尾尖
  if (pal.pattern === 'tabby' || pal.pattern === 'silver') {
    c.strokeStyle = pal.stripe
    c.lineWidth = 3.2
    for (const [qx, qy] of [[(p0x + p1x) * 0.5, (p0y + p1y) * 0.5], [p1x, p1y], [p2x, p2y]]) {
      oval(c, qx, qy, 3.6, 3.2, pal.stripe)
    }
  } else if (pal.pattern === 'calico') {
    oval(c, p2x, p2y, 4.4, 4.0, '#55494C')
    oval(c, p3x, p3y, 4.0, 3.8, pal.stripe)
  }
  // 尾巴柔光高光
  c.beginPath()
  c.moveTo(p0x - 1, p0y - 1.5)
  c.quadraticCurveTo(p1x, p1y - 1.5, p2x, p2y - 1)
  c.strokeStyle = 'rgba(255,255,255,0.28)'
  c.lineWidth = 2.2
  c.stroke()
  c.restore()
}

function drawEar(c: Ctx, x: number, y: number, rot: number, pal: BreedPalette, flipX: number, darkEar: boolean) {
  c.save()
  c.translate(x, y)
  c.rotate(rot)
  c.scale(flipX, 1)
  c.beginPath()
  c.moveTo(-10, 6)
  c.quadraticCurveTo(-9, -12, 1, -17)
  c.quadraticCurveTo(10, -8, 10, 6)
  c.closePath()
  c.fillStyle = darkEar ? pal.stripe : pal.coat
  c.fill()
  c.strokeStyle = pal.outline
  c.lineWidth = 2.6
  c.lineJoin = 'round'
  c.stroke()
  // 粉嫩内耳
  c.beginPath()
  c.moveTo(-5.5, 4)
  c.quadraticCurveTo(-4.5, -7, 0.8, -10.5)
  c.quadraticCurveTo(5.8, -4.5, 5.6, 4)
  c.closePath()
  c.fillStyle = pal.earInner
  c.fill()
  c.restore()
}

function drawBoneWearableNeck(c: Ctx, name: string | undefined) {
  if (!name) return
  c.save()
  c.translate(14, -7)
  c.rotate(0.22)
  if (name === '蝴蝶结' || name === '小领结') {
    const col = name === '蝴蝶结' ? '#F27D98' : '#73A6DC'
    c.strokeStyle = '#6A383E'
    c.lineWidth = 1.8
    c.fillStyle = col
    for (const dir of [-1, 1]) {
      c.beginPath()
      c.moveTo(0, 0)
      c.quadraticCurveTo(dir * 10, -7, dir * 11, 0)
      c.quadraticCurveTo(dir * 10, 7, 0, 0)
      c.fill(); c.stroke()
    }
    oval(c, 0, 0, 3.6, 3.6, '#FFE39B')
  } else {
    // 项圈 / 珍珠丝带 + 金铃铛
    c.strokeStyle = name === '珍珠丝带' ? '#FFF5F8' : '#E8738A'
    c.lineWidth = 4.6
    c.lineCap = 'round'
    c.beginPath()
    c.moveTo(-12, -2); c.quadraticCurveTo(0, 5, 13, 1)
    c.stroke()
    c.strokeStyle = '#6E3B3B'
    c.lineWidth = 1.4
    c.stroke()
    oval(c, 5, 5.5, 5.2, 5.2, '#F7C95C')
    c.beginPath(); c.arc(5, 5.5, 5.2, 0, Math.PI * 2); c.stroke()
    oval(c, 3.6, 4.0, 1.6, 1.4, '#FFF7D2')
  }
  c.restore()
}

function drawBoneWearableHat(c: Ctx, name: string | undefined) {
  if (!name) return
  c.save()
  c.translate(0, -24)
  c.strokeStyle = '#693F35'
  c.lineWidth = 2.0
  c.lineJoin = 'round'
  if (name === '皇冠发箍') {
    c.beginPath()
    c.moveTo(-11, 4); c.lineTo(-13, -7); c.lineTo(-5, -1); c.lineTo(0, -11); c.lineTo(5, -1); c.lineTo(13, -7); c.lineTo(11, 4); c.closePath()
    c.fillStyle = '#FAD268'; c.fill(); c.stroke()
    oval(c, 0, -1, 2.5, 2.5, '#F27997')
  } else if (name === '兔耳头套') {
    for (const dx of [-8, 8]) {
      c.beginPath()
      c.ellipse(dx, -12, 5.2, 13, dx < 0 ? -0.15 : 0.15, 0, Math.PI * 2)
      c.fillStyle = '#FFF7FA'; c.fill(); c.stroke()
      oval(c, dx, -11, 2.5, 8.2, '#FBC2D0')
    }
  } else {
    // 草帽 / 小橘帽 / 贝雷帽
    const dome = name === '草帽' ? '#F5D692' : name === '小橘帽' ? '#F39B4B' : '#E87E99'
    oval(c, 0, 3, 19, 5.5, dome)
    c.beginPath(); c.ellipse(0, 3, 19, 5.5, 0, 0, Math.PI * 2); c.stroke()
    c.beginPath(); c.arc(0, 2, 12.5, Math.PI, 0); c.closePath()
    c.fillStyle = dome; c.fill(); c.stroke()
    if (name === '小橘帽') oval(c, 3, -11, 4.5, 2.4, '#6CAE68')
  }
  c.restore()
}

function drawBoneWearableCape(c: Ctx, name: string | undefined) {
  if (!name) return
  c.save()
  c.strokeStyle = '#6B3D42'
  c.lineWidth = 2.0
  c.lineJoin = 'round'
  if (name.includes('翅膀')) {
    c.fillStyle = 'rgba(222,232,255,0.92)'
    c.beginPath()
    c.moveTo(-4, -12)
    c.quadraticCurveTo(-26, -34, -30, -14)
    c.quadraticCurveTo(-24, -4, -6, -4)
    c.closePath()
    c.fill(); c.stroke()
    sparkle(c, -20, -18, 3.2, '#FFE994')
  } else if (name.includes('蜜蜂')) {
    c.beginPath()
    c.ellipse(-8, -10, 13, 9.5, -0.18, 0, Math.PI * 2)
    c.fillStyle = '#FAD35E'; c.fill(); c.stroke()
    c.strokeStyle = '#53382C'; c.lineWidth = 3
    c.beginPath(); c.moveTo(-12, -18); c.lineTo(-9, -2); c.moveTo(-5, -18); c.lineTo(-2, -2); c.stroke()
    oval(c, -12, -20, 6, 4.5, 'rgba(255,255,255,0.86)')
  } else {
    // 草莓披风 / 樱花披肩
    const col = name.includes('樱花') ? '#FBC5D6' : '#F37F95'
    c.beginPath()
    c.moveTo(10, -11)
    c.quadraticCurveTo(-10, -16, -24, -2)
    c.quadraticCurveTo(-10, 6, 8, -1)
    c.closePath()
    c.fillStyle = col; c.fill(); c.stroke()
    if (name.includes('草莓')) {
      oval(c, -10, -5, 2, 2, '#FFF2B2')
      oval(c, -2, -7, 2, 2, '#FFF2B2')
    }
  }
  c.restore()
}

/** 绘制 60fps 柔动多部件手绘绘本风骨骼猫。坐标 (x, y) 为猫咪脚底正中心。 */
export function drawRiggedCat(c: Ctx, input: RigInput) {
  const pal = PALETTES[input.breed] ?? PALETTES.orange
  const key = input.catKey ?? `${input.breed}-solo`
  const solved = solveCatBones(input)
  const pose = blendPose(key, solved, input.now)
  const face = input.face < 0 ? -1 : 1
  const s = input.scale
  const seed = hashSeed(key)
  const hasMitten = pal.pattern === 'tabby' || pal.pattern === 'tuxedo' || pal.pattern === 'calico' || pal.pattern === 'siamese'

  // 自然随机眨眼（每 3.0~4.8 秒柔顺闭眼 130ms）
  const blinkPeriod = 3100 + seed * 1700
  const blinkPhase = (input.now + seed * 2900) % blinkPeriod
  const blinkAmount = blinkPhase < 130 ? Math.sin((blinkPhase / 130) * Math.PI) : 0

  c.save()
  c.translate(input.x, input.y)
  c.scale(s, s)

  // 可选脚底柔影（随跳起高度自然缩小淡出）
  if (input.drawShadow !== false) {
    const liftFactor = Math.max(0.35, 1 - Math.max(0, input.lift) * 0.012)
    oval(c, 0, 2, 34 * liftFactor, 9.5 * liftFactor, `rgba(92,56,34,${(0.24 * liftFactor).toFixed(3)})`)
    oval(c, 0, 2, 22 * liftFactor, 5.5 * liftFactor, `rgba(62,34,18,${(0.28 * liftFactor).toFixed(3)})`)
  }

  c.scale(face, 1)

  // ── 躯干根骨骼 ──
  c.save()
  c.translate(pose.bodyX, pose.bodyY)
  c.rotate(pose.bodyRot)
  c.scale(pose.bodySx, pose.bodySy)

  // 背向镜头走远时，后脑勺在肩膀后面，尾巴在近侧；保持原有品种和帽子。
  const away = input.mode === 'walk' && (input.travelDepth ?? 0) < -0.48
  if (away) {
    c.save()
    c.translate(pose.headX, pose.headY)
    c.rotate(pose.headRot)
    for (const sign of [-1, 1]) {
      drawEar(c, sign * 13, -16, sign * 0.24 + (sign < 0 ? pose.earL : pose.earR), pal, sign, pal.pattern === 'siamese' || pal.pattern === 'ragdoll')
    }
    oval(c, 0, 0, 24.5, 20.5, pal.coat)
    c.strokeStyle = pal.outline
    c.lineWidth = 2.8
    c.stroke()
    if (pal.pattern === 'tabby' || pal.pattern === 'silver') {
      for (const x of [-8, 0, 8]) oval(c, x, -13, 2.4, 5.5, pal.stripe)
    }
    drawBoneWearableHat(c, input.equipped?.hat)
    c.restore()
  }

  // 1) 远侧后腿 & 前腿（在身体后方，增强前后层次）
  if (!pose.isLoaf) {
    drawArticulatedLeg(c, pose.legBRx, pose.legBRy + 18, pose.legBRr, pal, true, hasMitten)
    drawArticulatedLeg(c, pose.legFLx, pose.legFLy + 18, pose.legFLr, pal, true, hasMitten)
  }

  // 2) 4 段连续骨骼尾巴
  if (!away) drawTailChain(c, pal, pose.tailA, pose.tailB, pose.tailC)

  // 3) 软糯毛绒躯干（带水彩渐层与品种花纹）
  c.save()
  c.beginPath()
  c.ellipse(0, 0, 29, 21.5, 0, 0, Math.PI * 2)
  const bodyGrad = c.createLinearGradient(0, -22, 0, 22)
  bodyGrad.addColorStop(0, pal.coatLight)
  bodyGrad.addColorStop(0.55, pal.coat)
  bodyGrad.addColorStop(1, pal.coatShade)
  c.fillStyle = bodyGrad
  c.fill()
  // 品种背纹与暖白圆肚（裁切在躯干轮廓内）
  c.save()
  c.clip()
  // 暖白圆肚
  if (!away) oval(c, 3, 12, 22, 12.5, pal.belly)
  if (pal.pattern === 'tabby' || pal.pattern === 'silver') {
    c.fillStyle = pal.stripe
    for (const bx of [-13, -4, 5]) {
      c.beginPath()
      c.ellipse(bx, -15, 3.6, 10.5, -0.12, 0, Math.PI * 2)
      c.fill()
    }
  } else if (pal.pattern === 'calico') {
    oval(c, -12, -11, 13, 10, pal.stripe)
    oval(c, -22, 2, 10, 8.5, '#55494C')
    oval(c, 5, -14, 9.5, 7, '#55494C')
  } else if (pal.pattern === 'ragdoll') {
    oval(c, -18, -8, 12, 9, 'rgba(155,132,126,0.22)')
  }
  c.restore()
  c.strokeStyle = pal.outline
  c.lineWidth = 2.8
  c.stroke()
  c.restore()

  // 4) 背部披风/小翅膀/蜜蜂背包（绑定躯干骨骼）
  drawBoneWearableCape(c, input.equipped?.cape)

  // 5) 近侧后腿 & 前腿（在躯干前方）
  if (pose.isLoaf) {
    // 揣手手小面包爪
    for (const px of [8, 19]) {
      oval(c, px, 17, 7.2, 4.6, hasMitten ? '#FFFDF8' : pal.coat)
      c.beginPath(); c.ellipse(px, 17, 7.2, 4.6, 0, 0, Math.PI * 2)
      c.strokeStyle = pal.outline; c.lineWidth = 2.2; c.stroke()
    }
  } else {
    drawArticulatedLeg(c, pose.legBLx, pose.legBLy + 18, pose.legBLr, pal, false, hasMitten)
    drawArticulatedLeg(c, pose.legFRx, pose.legFRy + 18, pose.legFRr, pal, false, hasMitten)
  }

  if (away) {
    // 此时头已在躯干后方绘制，正面五官和领结由身体挡住。
    drawTailChain(c, pal, pose.tailA, pose.tailB, pose.tailC)
    c.restore()
    c.restore()
    return
  }

  // 6) 颈饰（绑定躯干前颈）
  drawBoneWearableNeck(c, input.equipped?.neck)

  // ── 头部独立骨骼 ──
  c.save()
  c.translate(pose.headX, pose.headY)
  c.rotate(pose.headRot)

  const darkEarL = pal.pattern === 'ragdoll' || pal.pattern === 'siamese' || pal.pattern === 'calico'
  const darkEarR = pal.pattern === 'ragdoll' || pal.pattern === 'siamese'

  // 双耳（后耳 + 前耳，带独立颤动）
  drawEar(c, -13, -16, pose.earL - 0.24, pal, -1, darkEarL)
  drawEar(c, 13, -16, pose.earR + 0.24, pal, 1, darkEarR)

  // 圆润毛绒猫头
  c.save()
  c.beginPath()
  c.ellipse(0, 0, 24.5, 20.5, 0, 0, Math.PI * 2)
  const headGrad = c.createLinearGradient(0, -21, 0, 21)
  headGrad.addColorStop(0, pal.coatLight)
  headGrad.addColorStop(0.6, pal.coat)
  headGrad.addColorStop(1, pal.coatShade)
  c.fillStyle = headGrad
  c.fill()
  c.save()
  c.clip()
  // 品种面部花纹
  if (pal.pattern === 'tabby' || pal.pattern === 'silver') {
    // 经典橘猫/银渐层额头 M 纹 + 奶白脸颊嘴套
    oval(c, 2, 9, 17.5, 11.5, pal.belly)
    c.strokeStyle = pal.stripe
    c.lineWidth = 2.8
    c.lineCap = 'round'
    for (const [fx, tilt] of [[-5, -0.18], [0, 0], [5, 0.18]]) {
      c.beginPath(); c.moveTo(fx, -20); c.lineTo(fx + tilt * 6, -11.5); c.stroke()
    }
  } else if (pal.pattern === 'calico') {
    oval(c, -15, -10, 14, 12, pal.stripe)
    oval(c, 14, -12, 11, 10, '#55494C')
  } else if (pal.pattern === 'tuxedo') {
    // 奶牛倒 V 白色脸颊
    c.beginPath()
    c.moveTo(2, -5)
    c.quadraticCurveTo(-14, 4, -18, 20)
    c.lineTo(22, 20)
    c.quadraticCurveTo(18, 4, 2, -5)
    c.closePath()
    c.fillStyle = '#FFFDF8'
    c.fill()
  } else if (pal.pattern === 'ragdoll') {
    oval(c, -10, -4, 9.5, 7.5, 'rgba(155,132,126,0.42)')
    oval(c, 12, -4, 9.5, 7.5, 'rgba(155,132,126,0.42)')
  } else if (pal.pattern === 'siamese') {
    oval(c, 2, 1, 13.5, 10, 'rgba(108,79,70,0.68)')
  }
  c.restore()
  c.strokeStyle = pal.outline
  c.lineWidth = 2.8
  c.stroke()
  c.restore()

  // 粉嫩脸颊红晕
  oval(c, -12.5, 6.2, 5.8, 3.4, pal.blush)
  oval(c, 14.5, 6.2, 5.8, 3.4, pal.blush)

  // ── 灵动大眼睛（支持自然随机眨眼 + 5 种情绪表情） ──
  const eyeCoords = [[-6.5, -1.2], [9.5, -1.2]] as const
  for (const [ex, ey] of eyeCoords) {
    if (pose.eyeStyle === 'happy') {
      c.strokeStyle = pal.outline
      c.lineWidth = 2.6
      c.lineCap = 'round'
      c.beginPath()
      c.arc(ex, ey + 2, 4.6, Math.PI * 1.15, Math.PI * 1.85)
      c.stroke()
    } else if (pose.eyeStyle === 'sleepy' || blinkAmount > 0.72) {
      c.strokeStyle = pal.outline
      c.lineWidth = 2.4
      c.lineCap = 'round'
      c.beginPath()
      c.arc(ex, ey - 0.5, 4.4, Math.PI * 0.12, Math.PI * 0.88)
      c.stroke()
    } else {
      const r = pose.eyeStyle === 'wide' ? 5.2 : 4.6
      const ry = Math.max(1.2, r * (1 - blinkAmount * 0.82))
      oval(c, ex, ey, r, ry, pal.eyeDeep)
      oval(c, ex, ey + 0.6, r * 0.78, ry * 0.74, pal.eye)
      oval(c, ex, ey - 0.2, r * 0.48, ry * 0.48, pal.eyeDeep)
      // 双层闪亮高光（治愈灵魂！）
      if (ry > 2.2) {
        oval(c, ex - 1.5, ey - 1.5, 1.7, 1.5, '#FFFFFF')
        oval(c, ex + 1.4, ey + 1.4, 0.9, 0.9, 'rgba(255,255,255,0.82)')
      }
      if (pose.eyeStyle === 'hungry') {
        oval(c, ex + 1.8, ey + 2.8, 1.4, 1.2, 'rgba(182,226,255,0.85)')
      }
    }
  }

  // 小粉鼻 + 表情嘴巴（微笑 w / 开心张嘴 / 吐舌舔舔 / 熟睡）
  c.beginPath()
  c.moveTo(-0.5, 3.0); c.lineTo(3.5, 3.0); c.lineTo(1.5, 5.4); c.closePath()
  c.fillStyle = pal.nose
  c.fill()
  c.strokeStyle = pal.outline
  c.lineWidth = 1.9
  c.lineCap = 'round'
  c.lineJoin = 'round'
  if (pose.mouthStyle === 'open') {
    c.beginPath()
    c.moveTo(1.5, 5.4)
    c.quadraticCurveTo(-2.5, 8.8, -5.0, 6.8)
    c.moveTo(1.5, 5.4)
    c.quadraticCurveTo(5.5, 8.8, 8.0, 6.8)
    c.stroke()
    oval(c, 1.5, 8.8, 3.2, 2.8, '#F28894')
  } else if (pose.mouthStyle === 'lick') {
    c.beginPath()
    c.moveTo(-3.5, 6.8); c.quadraticCurveTo(1.5, 9.2, 6.5, 6.8)
    c.stroke()
    oval(c, 2.2, 9.8, 2.8, 3.4, '#F58DA0')
  } else if (pose.mouthStyle === 'sleep') {
    c.beginPath()
    c.moveTo(-1.2, 7.2); c.quadraticCurveTo(1.5, 8.5, 4.2, 7.2)
    c.stroke()
  } else {
    c.beginPath()
    c.moveTo(-4.2, 6.6); c.quadraticCurveTo(-1.2, 9.6, 1.5, 5.6)
    c.quadraticCurveTo(4.2, 9.6, 7.2, 6.6)
    c.stroke()
  }

  // 柔动小胡须（左右各两根）
  c.strokeStyle = pal.outline
  c.lineWidth = 1.5
  const wShift = Math.sin(input.now / 420 + seed * 6) * 0.7
  c.beginPath()
  c.moveTo(-17, 3.5); c.lineTo(-27, 1.8 + wShift)
  c.moveTo(-17, 7.0); c.lineTo(-26, 8.5 - wShift)
  c.moveTo(19, 3.5);  c.lineTo(29, 1.8 - wShift)
  c.moveTo(19, 7.0);  c.lineTo(28, 8.5 + wShift)
  c.stroke()

  // 头部穿戴（帽子/皇冠/兔耳头套，完全随头骨旋转！）
  drawBoneWearableHat(c, input.equipped?.hat)

  // 开心/抚摸小爱心粒子
  if (input.motion === 'pet' || input.motion === 'happy') {
    const floatP = (input.now % 1100) / 1100
    c.save()
    c.globalAlpha = 1 - floatP
    heart(c, 16, -24 - floatP * 14, 5.2, '#F47E9B')
    c.restore()
  }

  c.restore() // end head
  c.restore() // end body
  c.restore() // end root
}

export function clearCatRigMemory() {
  rigMemory.clear()
}
