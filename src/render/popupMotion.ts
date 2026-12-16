import type { PlatformAdapter, OffscreenCanvasLike } from '../platform/adapter'
import type { Ctx, Rect } from './drawUtils'

const progress = (ms: number, duration: number) => Math.min(1, Math.max(0, ms / duration))

// 时间均取游戏帧时钟。暂停、切后台或掉帧后直接落在正确位置，不累积补帧。
export function popupPose(elapsed: number, closing = false) {
  const t = progress(elapsed, closing ? 150 : 220)
  if (closing) return { scale: 1 - 0.05 * t, alpha: 1 - t }
  const u = t - 1
  return { scale: 1 + 0.08 * u * u * (2.7 * u + 1.7), alpha: 1 - (1 - t) ** 3 }
}

export function mascotPose(elapsed: number) {
  const t = progress(elapsed, 540)
  return {
    y: -18 * (1 - progress(elapsed, 220)) ** 3,
    tilt: Math.sin(t * 4 * Math.PI) * (1 - t) * 0.085,
    // 摇摆结束后只给胸口约一像素起伏，避免爪子离开面板顶沿。
    breath: 1 + .009 * Math.sin(Math.max(0, elapsed - 540) * Math.PI / 1500)
  }
}

export const adScale = (ms: number) => 1 + 0.01 * (1 - Math.cos(ms * Math.PI / 1000))

export interface PopupFrame {
  elapsed: number
  action?: string
  pressure: number
}

type Painter = (c: Ctx, frame: PopupFrame) => void

// 只保留视觉层。业务关窗当帧即可响应下一个入口，旧图层不会参与命中、计时或发奖。
export class PopupLayer {
  private key?: string
  private opened = 0
  private closed?: number
  private lastPaint?: Painter
  private sheet?: OffscreenCanvasLike
  private direct = false
  private button?: string
  private downAt = 0
  private upAt?: number

  constructor(private readonly create?: PlatformAdapter['createCanvas']) {}

  press(action: string | undefined, now: number) {
    if (action) {
      this.button = action
      this.downAt = now
      this.upAt = undefined
    } else if (this.button && this.upAt === undefined) {
      this.upAt = now
    }
  }

  frame(now: number): PopupFrame {
    // 快速松手从当前深度回弹，避免突然跳到完整按压态。
    const down = progress((this.upAt ?? now) - this.downAt, 80)
    const up = this.upAt === undefined ? 0 : progress(now - this.upAt, 80)
    return { elapsed: Math.max(0, now - this.opened), action: this.button, pressure: down * (1 - up) }
  }

  clear() {
    this.key = undefined
    this.lastPaint = undefined
    this.closed = undefined
    this.button = undefined
  }

  get visible() { return this.lastPaint !== undefined }

  animating(now: number) {
    return this.visible && (this.closed !== undefined || now - this.opened <= 540 ||
      (!!this.button && now - (this.upAt ?? this.downAt) <= 80))
  }

  draw(c: Ctx, bounds: Rect, h: number, now: number, key?: string, paint?: Painter) {
    if (key && paint) {
      if (key !== this.key) {
        this.opened = now
        this.closed = undefined
        this.button = undefined
        this.key = key
      }
      this.lastPaint = paint
    } else if (this.lastPaint) {
      this.key = undefined
      this.closed ??= now
      // 未显示就被关闭的弹层不闪现，连续切换不同弹窗时也不叠两层遮罩。
      if (now - this.closed >= 150 || this.closed === this.opened) {
        this.lastPaint = undefined
        return
      }
    } else return

    const frame = this.frame(this.closed ?? now)
    const pose = popupPose(frame.elapsed)
    if (this.closed !== undefined) {
      // 打开尚未完成就关闭时沿用当前透明度，避免先闪成完全不透明再退场。
      const exit = popupPose(now - this.closed, true)
      pose.alpha *= exit.alpha
      pose.scale = .95 + (pose.scale - .95) * exit.alpha
    }
    c.save()
    c.globalAlpha = pose.alpha
    // 暖色薄纱保留地图的粉彩亮度，前后层级由面板实体描边和底影区分。
    c.fillStyle = 'rgba(106,61,68,.19)'
    c.fillRect(bounds.x, bounds.y, bounds.w, bounds.h)
    c.translate(195, h / 2)
    c.scale(pose.scale, pose.scale)
    c.translate(-195, -h / 2)

    // 仅申请一张 2 倍弹层画布，按领养卡高度加阴影留边。整层合成，避免淡入时各色底和文字逐层透叠。
    const top = h / 2 - 300
    try {
      if (!this.direct) this.sheet ??= this.create?.(780, 1200)
      const oc = this.sheet?.getContext('2d')
      if (this.sheet && oc) {
        if (paint) {
          oc.setTransform(1, 0, 0, 1, 0, 0)
          oc.clearRect(0, 0, 780, 1200)
          oc.setTransform(2, 0, 0, 2, 0, -2 * top)
          oc.save()
          paint(oc, frame)
          oc.restore()
        }
        // 退场直接沿用最后一帧，领养成功后的存档变化不会让卡片中途变成下一只猫。
        c.drawImage(this.sheet as unknown as CanvasImageSource, 0, top, 390, 600)
        c.restore()
        return
      }
    } catch {
      // 低内存或宿主不支持跨画布采样时退回直绘，不能让弹窗阻断游戏。
      this.sheet = undefined
    }
    // 失败后沿用直绘，避免低内存宿主逐帧重复请求离屏画布。
    this.direct = true
    this.lastPaint(c, frame)
    c.restore()
  }
}

export interface RewardFlight {
  kind: 'heart' | 'fish'
  amount: number
  start: number
  x: number
  // 以弹窗中心为基准储存纵坐标，领奖期间改变安全区也能与顶栏对齐。
  offsetY: number
}

export function rewardPose(reward: RewardFlight, h: number, now: number, endX: number, endY: number) {
  const age = now - reward.start
  const t = progress(age, 500)
  const arc = 4 * t * (1 - t)
  const fromY = h / 2 + reward.offsetY
  const pulse = progress(age - 500, 280)
  return {
    x: reward.x + (endX - reward.x) * t + (reward.kind === 'heart' ? 54 : -54) * arc,
    y: fromY + (endY - fromY) * t - 35 * arc,
    flying: age < 500,
    jump: 1 + .18 * Math.sin(Math.PI * pulse),
    pulse,
    done: age >= 780
  }
}
