import { box, heart, icon, label, oval, sparkle, type Ctx, type Rect } from './drawUtils'
import { enamel, raised } from './storybook'
import { macaron } from './theme'

export type BubbleMood = 'happy' | 'emo' | 'hungry' | 'neutral'

export function drawMiniCatEars(
  c: Ctx,
  leftX: number,
  rightX: number,
  topY: number,
  rim: string,
  fill = '#FFF5F1',
  innerFill = '#FAC3D3',
  scale = 1
) {
  for (const [ex, dir] of [[leftX, -1], [rightX, 1]] as const) {
    c.save()
    c.translate(ex, topY)
    c.scale(scale, scale)
    c.beginPath()
    c.moveTo(-8.5, 4)
    c.quadraticCurveTo(dir * 2.2, -8.5, 8.5, 4)
    c.closePath()
    c.fillStyle = fill
    c.fill()
    c.strokeStyle = rim
    c.lineWidth = 1.5
    c.stroke()
    c.beginPath()
    c.moveTo(-4.4, 4)
    c.quadraticCurveTo(dir * 1.1, -3.8, 4.4, 4)
    c.closePath()
    c.fillStyle = innerFill
    c.fill()
    c.restore()
  }
}

function springPopScale(ageMs: number): number {
  if (ageMs < 0 || ageMs >= 260) return 1
  const p = ageMs / 260
  if (p < 0.62) {
    const u = p / 0.62
    return 0.86 + (1.06 - 0.86) * (1 - (1 - u) * (1 - u))
  }
  const u = (p - 0.62) / 0.38
  return 1.06 - 0.06 * u * u
}

function estimateTextWidth(c: Ctx, text: string, size: number): number {
  if (typeof c.measureText === 'function') {
    c.save()
    c.font = `700 ${size}px "Nunito", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif`
    const w = c.measureText(text)?.width
    c.restore()
    if (w && Number.isFinite(w) && w > 0) return w
  }
  let units = 0
  for (const ch of text) units += ch.charCodeAt(0) > 127 ? 1 : 0.56
  return units * size
}

function drawTinyBowlBadge(c: Ctx, cx: number, cy: number, r = 9.5) {
  oval(c, cx, cy, r, r, '#FFFDF7')
  c.beginPath()
  c.arc(cx, cy, r, 0, Math.PI * 2)
  c.strokeStyle = '#E5A375'
  c.lineWidth = 1.15
  c.stroke()
  // 可爱迷你小鱼干 + 暖橙小食盆
  c.save()
  c.translate(cx, cy + 1)
  oval(c, 0, -2.2, 5.2, 2.0, '#D98664')
  c.beginPath()
  c.moveTo(-5.8, -1.8)
  c.lineTo(-4.4, 3.8)
  c.quadraticCurveTo(0, 5.4, 4.4, 3.8)
  c.lineTo(5.8, -1.8)
  c.closePath()
  c.fillStyle = '#F3A07C'
  c.fill()
  c.strokeStyle = '#A65F4A'
  c.lineWidth = 1.05
  c.stroke()
  oval(c, -1.4, -2.6, 1.5, 0.9, '#FFE8BF')
  oval(c, 1.6, -2.3, 1.3, 0.85, '#FFE8BF')
  c.restore()
}

function drawTinyEmoCloud(c: Ctx, cx: number, cy: number, now: number) {
  const dropBob = Math.sin(now / 360) * 1.4
  c.save()
  c.translate(cx, cy)
  // 迷你柔雾小蓝云
  oval(c, -4.2, 0.5, 4.4, 3.5, '#C4D3F8')
  oval(c, 3.8, 0.8, 4.0, 3.2, '#C4D3F8')
  oval(c, -0.4, -1.8, 5.2, 4.2, '#DCE6FF')
  oval(c, 0, 1.2, 6.2, 2.8, '#DCE6FF')
  c.strokeStyle = '#8E9AD0'
  c.lineWidth = 1.05
  c.beginPath()
  c.arc(-4.2, 0.5, 4.2, Math.PI * 0.55, Math.PI * 1.45)
  c.arc(-0.4, -1.8, 5.0, Math.PI * 1.08, Math.PI * 1.92)
  c.arc(3.8, 0.8, 3.8, -Math.PI * 0.4, Math.PI * 0.52)
  c.stroke()
  // 委屈亮晶晶小水滴
  const dy = 5.4 + dropBob
  c.beginPath()
  c.moveTo(4.2, dy - 3.6)
  c.quadraticCurveTo(7.2, dy + 0.5, 4.2, dy + 3.0)
  c.quadraticCurveTo(1.2, dy + 0.5, 4.2, dy - 3.6)
  c.closePath()
  c.fillStyle = '#88BCEF'
  c.fill()
  c.strokeStyle = '#5F8DC4'
  c.lineWidth = 0.9
  c.stroke()
  oval(c, 3.4, dy - 0.3, 0.9, 1.3, '#FFFFFF')
  c.restore()
}

function drawTinyYarnFeather(c: Ctx, cx: number, cy: number) {
  c.save()
  c.translate(cx, cy)
  // 迷你柔粉紫毛线球 + 轻盈小羽毛
  oval(c, -1.2, 1.2, 6.2, 6.0, '#D4B6F0')
  c.beginPath()
  c.arc(-1.2, 1.2, 6.0, 0, Math.PI * 2)
  c.strokeStyle = '#7E64A8'
  c.lineWidth = 1.2
  c.stroke()
  c.strokeStyle = '#FFF7FE'
  c.lineWidth = 1.05
  c.beginPath()
  c.moveTo(-5.5, -0.5); c.quadraticCurveTo(-1, -3.5, 3.5, 1)
  c.moveTo(-4.8, 3.2); c.quadraticCurveTo(-0.5, 0.2, 3.6, 3.8)
  c.stroke()
  // 旁边翘起的一小片薄荷羽毛
  c.beginPath()
  c.moveTo(3.5, -2.5)
  c.quadraticCurveTo(8.5, -8.5, 9.8, -4.2)
  c.quadraticCurveTo(9.2, -0.2, 3.5, -2.5)
  c.closePath()
  c.fillStyle = '#A7DFC0'
  c.fill()
  c.strokeStyle = '#5D9878'
  c.lineWidth = 1.0
  c.stroke()
  c.restore()
}

export interface SpeechBubbleOptions {
  cx: number
  bottomY: number
  text: string
  subText?: string
  mood: BubbleMood
  now: number
  ageMs: number
  tailTargetX: number
  minX?: number
  maxX?: number
  compact?: boolean
}

/**
 * 绘本萌猫多情绪主题台词气泡（纯 Canvas 2D，零 roundRect / setLineDash / shadowBlur）：
 * - happy：奶油草莓粉渐变猫耳气泡 + 左上迷你猫爪 + 右上金星
 * - emo：柔雾薰衣草淡蓝紫云朵气泡 + 迷你小蓝云与委屈小水滴 + 温柔波浪情绪线
 * - hungry：暖奶油鹅黄蜜桃渐变气泡 + 迷你小食盆/鱼干徽章 + 暖金星光
 * - neutral：轻盈奶粉云朵小气泡（用于环境漫步呢喃）
 */
export function drawSpeechBubble(c: Ctx, opts: SpeechBubbleOptions): Rect {
  const { text, subText, mood, now, ageMs, tailTargetX, compact = false } = opts
  const minBoundX = opts.minX ?? (compact ? 18 : 70)
  const maxBoundX = opts.maxX ?? (compact ? 372 : 320)
  const availW = Math.max(88, maxBoundX - minBoundX)
  const fontSize = compact ? 10 : 12.4
  const subFontSize = 10.2
  const hasIcon = !compact && mood !== 'neutral'
  const iconPadL = hasIcon ? 30 : compact ? 10 : 14
  const padR = compact ? 10 : 18

  const mainW = estimateTextWidth(c, text, fontSize)
  const subW = subText ? estimateTextWidth(c, subText, subFontSize) : 0
  const rawW = Math.max(mainW, subW) + iconPadL + padR
  const minW = compact ? 76 : 138
  const bw = Math.min(availW, Math.max(minW, Math.ceil(rawW)))
  const bh = compact ? 22 : subText ? 47 : 34
  const r = compact ? 11 : bh / 2

  const bx = Math.max(minBoundX, Math.min(maxBoundX - bw, Math.round(opts.cx - bw / 2)))
  const tailH = compact ? 5.5 : 8
  const by = Math.round(opts.bottomY - tailH - bh)
  const tailX = Math.max(bx + r + 4, Math.min(bx + bw - r - 4, tailTargetX))
  const scale = springPopScale(ageMs)

  const theme = mood === 'happy'
    ? {
        top: '#FFFDFB',
        mid: '#FFEDF2',
        bot: '#FFD4E2',
        rim: '#E490AC',
        shadow: 'rgba(208,122,150,.22)',
        ink: '#6B3648',
        subInk: '#975D70',
        earFill: '#FFF4F7',
        earInner: '#FABED0'
      }
    : mood === 'emo'
      ? {
          top: '#F8FAFF',
          mid: '#ECEBFD',
          bot: '#DCE3FA',
          rim: '#9EA5D8',
          shadow: 'rgba(128,130,186,.22)',
          ink: '#484876',
          subInk: '#6E72A2',
          earFill: '#F0F3FF',
          earInner: '#C5CEF5'
        }
      : mood === 'hungry'
        ? {
            top: '#FFFDF4',
            mid: '#FFF1C8',
            bot: '#FCD5B4',
            rim: '#E09A6A',
            shadow: 'rgba(204,136,80,.22)',
            ink: '#744226',
            subInk: '#9E6844',
            earFill: '#FFF8E2',
            earInner: '#F9C4A0'
          }
        : {
            top: '#FFFDFB',
            mid: '#FFF5F8',
            bot: '#FCEAF0',
            rim: '#E2AFC2',
            shadow: 'rgba(186,126,148,.16)',
            ink: '#6E3C4A',
            subInk: '#916372',
            earFill: '#FFF7FA',
            earInner: '#FAC8D8'
          }

  c.save()
  if (scale !== 1) {
    c.translate(tailX, opts.bottomY)
    c.scale(scale, scale)
    c.translate(-tailX, -opts.bottomY)
  }

  // 1) 柔和底投影（气泡体 + 小尾尖同步投影）
  box(c, bx, by + 2.6, bw, bh, r, theme.shadow)
  c.beginPath()
  c.moveTo(tailX - (compact ? 4.5 : 6.5), by + bh + 1.5)
  c.quadraticCurveTo(tailX, by + bh + tailH + 2.4, tailX + (compact ? 4.5 : 6.5), by + bh + 1.5)
  c.closePath()
  c.fillStyle = theme.shadow
  c.fill()

  // 2) 顶部主题装饰轮廓（happy/hungry 萌猫耳，emo 柔云顶弧）
  if (!compact && (mood === 'happy' || mood === 'hungry')) {
    drawMiniCatEars(c, bx + 22, bx + bw - 22, by + 2, theme.rim, theme.earFill, theme.earInner, 0.68)
  } else if (!compact && mood === 'emo') {
    for (const [ox, rad] of [[bx + bw * 0.34, 9.5], [bx + bw * 0.50, 11.5], [bx + bw * 0.66, 9.0]] as const) {
      oval(c, ox, by + 2.5, rad, rad * 0.72, theme.top)
      c.beginPath()
      c.arc(ox, by + 2.5, rad * 0.88, Math.PI * 1.12, Math.PI * 1.88)
      c.strokeStyle = theme.rim
      c.lineWidth = 1.25
      c.stroke()
    }
  }

  // 3) 先填实心不透明底色重置抖音 Helium 画布 alpha 状态（防止继承上方 rgba 投影透明度导致气泡变透明），再叠水彩渐变 + 描边 + 内白高光
  box(c, bx, by, bw, bh, r, theme.top)
  const grad = c.createLinearGradient(0, by, 0, by + bh)
  grad.addColorStop(0, theme.top)
  grad.addColorStop(0.55, theme.mid)
  grad.addColorStop(1, theme.bot)
  box(c, bx, by, bw, bh, r, grad, theme.rim, compact ? 1.15 : 1.55)
  box(c, bx + 2, by + 2, bw - 4, bh - 4, Math.max(4, r - 2), '', 'rgba(255,255,255,.82)', compact ? 0.85 : 1.1)

  // 4) 指向猫咪的圆润小三角尾尖（无缝融合进底边）
  const tw = compact ? 5 : 7
  c.beginPath()
  c.moveTo(tailX - tw, by + bh - 1.4)
  c.quadraticCurveTo(tailX - tw * 0.25, by + bh + tailH * 0.92, tailX, by + bh + tailH)
  c.quadraticCurveTo(tailX + tw * 0.25, by + bh + tailH * 0.92, tailX + tw, by + bh - 1.4)
  c.closePath()
  c.fillStyle = theme.bot
  c.fill()
  c.beginPath()
  c.moveTo(tailX - tw, by + bh - 0.4)
  c.quadraticCurveTo(tailX - tw * 0.25, by + bh + tailH * 0.92, tailX, by + bh + tailH)
  c.quadraticCurveTo(tailX + tw * 0.25, by + bh + tailH * 0.92, tailX + tw, by + bh - 0.4)
  c.strokeStyle = theme.rim
  c.lineWidth = compact ? 1.15 : 1.5
  c.stroke()
  // 遮住尾尖顶部接缝线，让尾尖与气泡浑然一体
  c.fillStyle = theme.bot
  c.fillRect(tailX - tw + 1.2, by + bh - 2.6, tw * 2 - 2.4, 3.2)

  // 5) 情绪氛围细节饰物
  if (!compact) {
    if (mood === 'happy') {
      oval(c, bx + 16, by + bh / 2, 9.5, 9.5, '#FFFDFB')
      c.beginPath(); c.arc(bx + 16, by + bh / 2, 9.5, 0, Math.PI * 2)
      c.strokeStyle = '#F0A8BF'; c.lineWidth = 1.1; c.stroke()
      icon(c, 'paw', bx + 16, by + bh / 2 + 0.4, 12.2, '#EE7698')
      const twk = 0.72 + 0.28 * Math.sin(now / 320)
      sparkle(c, bx + bw - 9, by + 7, 4.4 * twk, macaron.starGold)
      sparkle(c, bx + bw - 16, by + bh - 6, 2.6 * twk, '#FFFFFF')
    } else if (mood === 'emo') {
      drawTinyEmoCloud(c, bx + 17, by + bh / 2 - 1, now)
      // 顶部温柔小波浪情绪线
      c.save()
      c.strokeStyle = 'rgba(148,158,214,.42)'
      c.lineWidth = 1.15
      c.beginPath()
      const waveY = by + 6
      const wx0 = bx + 34
      const wx1 = bx + bw - 18
      c.moveTo(wx0, waveY)
      for (let wx = wx0; wx < wx1 - 8; wx += 12) {
        c.quadraticCurveTo(wx + 3, waveY - 2, wx + 6, waveY)
        c.quadraticCurveTo(wx + 9, waveY + 2, wx + 12, waveY)
      }
      c.stroke()
      c.restore()
    } else if (mood === 'hungry') {
      drawTinyBowlBadge(c, bx + 16, by + bh / 2, 9.5)
      const twk = 0.75 + 0.25 * Math.sin(now / 340)
      sparkle(c, bx + bw - 9, by + 8, 4.0 * twk, '#FFD664')
    } else {
      sparkle(c, bx + bw - 9, by + 7, 3.0, '#FCE074')
    }
  } else {
    sparkle(c, bx + bw - 6, by + 5, 2.3, '#FCE074')
  }

  // 6) 文字排版（带左侧情绪徽章时自然右移对齐中心）
  const textAreaX = bx + (hasIcon ? 28 : compact ? 6 : 10)
  const textAreaW = bw - (hasIcon ? 38 : compact ? 12 : 20)
  const textCenterX = textAreaX + textAreaW / 2
  if (subText && !compact) {
    label(c, text, textCenterX, by + 15.5, fontSize, theme.ink, true, 'center', textAreaW)
    label(c, subText, textCenterX, by + 33.5, subFontSize, theme.subInk, false, 'center', textAreaW)
  } else {
    label(c, text, textCenterX, by + bh / 2 + 0.5, fontSize, theme.ink, !compact, 'center', textAreaW)
  }

  c.restore()
  return { x: bx, y: by, w: bw, h: bh }
}

/** 属性飘字萌系云朵胶囊（饱食 +24 / 心情 +16 等） */
export function drawStatPopBubble(c: Ctx, cx: number, cy: number, text: string, ageMs: number) {
  const isHunger = text.includes('饱食')
  const p = Math.min(1, Math.max(0, ageMs / 1350))
  const alpha = p < 0.7 ? 1 : Math.max(0, 1 - (p - 0.7) / 0.3)
  const scale = springPopScale(ageMs)
  const w = Math.max(88, Math.min(132, Math.ceil(estimateTextWidth(c, text, 12) + 34)))
  const h = 25
  const x = cx - w / 2
  const y = cy - h / 2

  c.save()
  c.globalAlpha = alpha
  c.translate(cx, cy)
  c.scale(scale, scale)
  c.translate(-cx, -cy)

  box(c, x, y + 2, w, h, h / 2, isHunger ? 'rgba(208,136,84,.20)' : 'rgba(110,176,128,.20)')
  // 先铺不透明底色重置抖音 Helium 画布 alpha 状态，防止渐变胶囊继承半透明投影导致发灰。
  box(c, x, y, w, h, h / 2, isHunger ? '#FFFBF0' : '#F6FEF8')
  const grad = enamel(c, y, h, isHunger ? '#FFFBF0' : '#F6FEF8', isHunger ? '#FDD9BC' : '#CFF0DA')
  const rim = isHunger ? '#DF976B' : '#73B987'
  box(c, x, y, w, h, h / 2, grad, rim, 1.35)
  box(c, x + 1.8, y + 1.8, w - 3.6, h - 3.6, h / 2 - 1.8, '', 'rgba(255,255,255,.82)', 0.9)

  if (isHunger) {
    icon(c, 'fish', x + 14, cy, 12.5, '#BA6C3C')
  } else {
    heart(c, x + 14, cy, 4.8, '#EF7490')
  }
  sparkle(c, x + w - 9, y + 5, 3.2, macaron.starGold)
  label(c, text, cx + 6, cy + 0.5, 11.8, isHunger ? '#7B4526' : '#2E6842', true, 'center', w - 28)
  c.restore()
}

/** 通用系统反馈 Toast：带一对迷你圆猫耳的粉奶丝带胶囊 + 内白高光 + 两侧小爪印/星光 */
export function drawRibbonToast(c: Ctx, cx: number, cy: number, text: string, width: number, now: number, ageMs: number) {
  const w = Math.min(346, Math.max(156, width))
  const h = 28
  const x = cx - w / 2
  const y = cy - h / 2
  const scale = springPopScale(ageMs)

  c.save()
  if (scale !== 1) {
    c.translate(cx, cy)
    c.scale(scale, scale)
    c.translate(-cx, -cy)
  }

  // 左右俏皮小丝带尾翼（紧凑宽度，避免与左侧「装扮」和右侧「领养中心」重叠）
  for (const dir of [-1, 1] as const) {
    const edgeX = dir < 0 ? x + 6 : x + w - 6
    c.beginPath()
    c.moveTo(edgeX, y + 6)
    c.lineTo(edgeX + dir * 10, y + 5)
    c.lineTo(edgeX + dir * 7, y + h / 2)
    c.lineTo(edgeX + dir * 10, y + h - 5)
    c.lineTo(edgeX, y + h - 6)
    c.closePath()
    c.fillStyle = '#FBD5E3'
    c.fill()
    c.strokeStyle = '#DF9AB2'
    c.lineWidth = 1.15
    c.stroke()
  }

  // 一对迷你圆猫耳
  drawMiniCatEars(c, x + 22, x + w - 22, y + 2, '#DF9AB2', '#FFF6F9', '#FABFD2', 0.56)

  // 主体先铺不透明奶油实底（修复抖音 Helium 画布 rgba 后紧接 gradient 变透明问题），再叠粉奶渐变 + 描边 + 内白高光
  box(c, x, y + 2.4, w, h, h / 2, 'rgba(186,118,144,.20)')
  box(c, x, y, w, h, h / 2, '#FFFDFC')
  const grad = enamel(c, y, h, '#FFFDFC', '#FCE6F0')
  box(c, x, y, w, h, h / 2, grad, '#DF9AB2', 1.35)
  box(c, x + 2, y + 2, w - 4, h - 4, h / 2 - 2, '', 'rgba(255,255,255,.86)', 1)

  // 左侧小爪印 + 右侧轻闪星光
  icon(c, 'paw', x + 15, cy + 0.4, 11.5, '#EB7A99')
  const tw = 0.78 + 0.22 * Math.sin(now / 320)
  sparkle(c, x + w - 14, cy, 4.2 * tw, macaron.starGold)

  label(c, text, cx, cy + 0.5, 11.8, '#6E3C4A', true, 'center', w - 46)
  c.restore()
}

/** 猫咪头顶快捷互动按钮（「饥饿·喂食」奶桃猫爪糖果胶囊 / 「开心·陪玩」柔蓝紫薄荷糖果胶囊） */
export function drawQuickActionBtn(
  c: Ctx,
  r: Rect,
  kind: 'feed' | 'play',
  now: number,
  active: boolean,
  pressed: boolean
) {
  const bob = pressed ? 1.5 : Math.sin(now / 360 + (kind === 'play' ? 1.5 : 0)) * 2.2
  const btn: Rect = { x: r.x, y: r.y + bob, w: r.w, h: r.h }
  const isFeed = kind === 'feed'
  const rad = btn.h / 2

  c.save()
  // 选中态柔光外环
  if (active) {
    box(
      c,
      btn.x - 3,
      btn.y - 3,
      btn.w + 6,
      btn.h + 6,
      rad + 3,
      isFeed ? 'rgba(252,192,162,.42)' : 'rgba(176,194,248,.42)'
    )
  }

  // 顶部一对软萌小猫耳
  drawMiniCatEars(
    c,
    btn.x + 17,
    btn.x + btn.w - 17,
    btn.y + 1.6,
    isFeed ? '#DF8B7B' : '#8598CE',
    isFeed ? '#FFF7F2' : '#F4F7FF',
    isFeed ? '#FBC3B8' : '#C9D6FB',
    0.58
  )

  // 3D 马卡龙糖果胶囊
  raised(
    c,
    btn,
    rad,
    isFeed ? '#FFF8EE' : '#F3FAFF',
    isFeed ? '#FCC4A8' : '#C9D8FA',
    isFeed ? '#DA8776' : '#8496CC',
    pressed ? 1.2 : 2.6
  )
  box(c, btn.x + 2, btn.y + 2, btn.w - 4, btn.h - 4, rad - 2, '', 'rgba(255,255,255,.84)', 1.1)

  // 左侧萌系图标 + 右侧清晰「饥饿·喂食 / 开心·陪玩」文案 + 小星光
  const cy = btn.y + btn.h / 2
  const textCx = btn.x + 26 + (btn.w - 34) / 2
  if (isFeed) {
    drawTinyBowlBadge(c, btn.x + 17, cy, 9.0)
    label(c, '饥饿·喂食', textCx, cy + 0.5, 12, '#6E3932', true, 'center', btn.w - 34)
  } else {
    drawTinyYarnFeather(c, btn.x + 18, cy)
    label(c, '开心·陪玩', textCx, cy + 0.5, 12, '#424A7A', true, 'center', btn.w - 34)
  }
  sparkle(c, btn.x + btn.w - 8, btn.y + 7, 3.0, macaron.starGold)
  c.restore()
}
