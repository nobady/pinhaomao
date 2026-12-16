import { box, oval, roundedPath, sparkle, type Ctx, type Rect } from './drawUtils'
import { fillGradient, popupIcon, type PopupIcon } from './popupIcons'
import { adScale, type PopupFrame } from './popupMotion'
import { enamel } from './storybook'

const fallbackFonts = '"Nunito", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", ui-rounded, sans-serif'
let fonts = fallbackFonts
export const cocoa = { title: '#5B3B31', body: '#633D31', hint: '#835948', disabled: '#84665E' }

export function setPopupFontFamily(family?: string) {
  fonts = family?.trim() ? JSON.stringify(family) + ', ' + fallbackFonts : fallbackFonts
}

export function popupFont(size: number, weight = 400) {
  return weight + ' ' + size + 'px ' + fonts
}

// 点击区域始终锚定静止位置，不跟随呼吸或按压移动。领养卡在短屏下需反算缩放前的最小尺寸。
export function hitBox(r: Rect, scale = 1): Rect {
  const w = Math.max(r.w, 44 / scale), h = Math.max(r.h, 44 / scale)
  return { x: r.x - (w - r.w) / 2, y: r.y - (h - r.h) / 2, w, h }
}

export function popupText(c: Ctx, text: string, x: number, y: number, size = 14, color = cocoa.body,
  bold = false, maxWidth = 330, outline = '', tracking = 0) {
  c.save()
  const weight = bold ? 700 : 400
  c.font = popupFont(size, weight)
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.lineJoin = 'round'
  // 新版 Canvas 支持字距；旧宿主保持整串绘制，避免中文标点错位。
  if (tracking && 'letterSpacing' in c) c.letterSpacing = tracking + 'px'
  // 货币数和包含倒计时的文案均预留固定数字格。按最宽数字估算字号，进位前后不伸缩。
  const measured = c.measureText?.(text)?.width
  const fixed = !outline && measured && /[0-9]{2}/.test(text) && c.measureText('1').width !== c.measureText('8').width
  const runs = fixed ? text.split(/([0-9]+)/).filter(Boolean) : []
  let step = fixed ? Math.max(c.measureText('0').width, c.measureText('8').width) : 0
  let width = fixed ? runs.reduce((sum, run) => sum + (/^[0-9]/.test(run) ? step * run.length : c.measureText(run).width), 0) : measured
  if (width && width > maxWidth) {
    // 部分真机忽略 fillText 的 maxWidth，文字与描边必须共用缩小后的字号。
    const ratio = maxWidth / width
    size = Math.floor(size * ratio * 10) / 10
    step *= ratio
    width = maxWidth
    c.font = popupFont(size, weight)
  }
  if (outline) {
    // 小徽章收细轮廓，按钮与标题留出完整的外描边，大数字再加厚一层。
    c.lineWidth = size > 30 ? 4.5 : size >= 16 ? 3.4 : 2.3
    c.strokeStyle = 'rgba(110,49,33,.32)'
    c.strokeText(text, x, y + (size > 30 ? 2 : 1.3), maxWidth)
    c.strokeStyle = outline
    c.strokeText(text, x, y, maxWidth)
  }
  if (bold && fonts !== fallbackFonts && !fixed && size < 30) {
    // 补笔置于外描边之内，小字仅补约四分之一像素，保留字腔。
    c.lineWidth = size * (size > 20 ? .035 : .021)
    c.strokeStyle = color
    c.strokeText(text, x, y, maxWidth)
  }
  c.fillStyle = color
  if (fixed) {
    let left = x - width / 2
    for (const run of runs) {
      if (/^[0-9]/.test(run)) {
        for (const digit of run) {
          c.fillText(digit, left + step / 2, y, step)
          left += step
        }
      } else {
        const span = c.measureText(run).width
        c.fillText(run, left + span / 2, y)
        left += span
      }
    }
  } else c.fillText(text, x, y, maxWidth)
  c.restore()
}

export function gradientBox(c: Ctx, r: Rect, radius: number, top: string, bottom: string, rim = '', line = 1.5) {
  c.beginPath()
  roundedPath(c, r.x, r.y, r.w, r.h, radius)
  fillGradient(c, top, enamel(c, r.y, r.h, top, bottom))
  if (rim) {
    c.strokeStyle = rim
    c.lineWidth = line
    c.stroke()
  }
}

// 顶色、底色、底座和字边分开控制，浅色按钮也能托住白字。
const tones = {
  pink: ['#FFBDCA', '#F46A8C', '#B5405F', '#7D303E'],
  yellow: ['#FFF1A7', '#FFB444', '#B45C25', '#692F20'],
  coral: ['#FFE6AC', '#FF8D72', '#BC5539', '#863A2C'],
  green: ['#D0F5B8', '#65D09D', '#35865C', '#285B41'],
  seal: ['#81D990', '#409E61', '#34794A', '#285B41'],
  lilac: ['#E5CEF9', '#AC80DA', '#795099', '#573D72'],
  title: ['#FFD5E2', '#F4A2BC', '#A86475', '#5B3B31'],
  close: ['#FFB5BF', '#FA6683', '#AA3E52', '#82394A'],
  muted: ['#FFF5E9', '#EBD5CA', '#BA9281', '#84665E']
}
type Tone = keyof typeof tones
const rim = '#7E5849'

export function jelly(c: Ctx, r: Rect, tone: Tone, radius: number, depth: number) {
  const [top, bottom, edge] = tones[tone]
  const { x, y, w, h } = r
  const line = h > 26 ? 2 : 1.3
  box(c, x, y + depth + 2.6, w, h, radius, 'rgba(122,65,42,.18)')
  box(c, x, y + depth, w, h, radius, edge, edge, line)
  gradientBox(c, r, radius, top, bottom, edge, line)
  if (tone === 'muted') return
  // 凝胶高光沿上半部弯曲，直接叠白色实体弧面，避免使用透明渐变。
  const round = Math.min(radius - 3, h * .36)
  c.beginPath()
  c.moveTo(x + 3, y + 3 + round)
  c.quadraticCurveTo(x + 4, y + 3, x + 4 + round, y + 3)
  c.lineTo(x + w - 4 - round, y + 3)
  c.quadraticCurveTo(x + w - 4, y + 3, x + w - 3, y + 3 + round)
  c.quadraticCurveTo(x + w / 2, y + h * .25, x + 3, y + 3 + round)
  c.fillStyle = 'rgba(255,255,255,.24)'
  c.fill()
  // 小圆章省去内环，避免高光和勾线粘连。
  if (w > 22) box(c, x + 2.4, y + 2.1, w - 4.8, h - 4.8, radius - 2.4, '', 'rgba(255,255,255,.57)', 1.2)
  if (h > 26) {
    c.save()
    c.translate(x + radius * .61, y + 6.6)
    c.rotate(-.53)
    oval(c, 0, 0, 4.3, 2, '#FFFDF9')
    oval(c, -7.5, 2, 1.25, 1.6, '#FFFDF9')
    c.restore()
    if (w > 205 && tone !== 'title') {
      sparkle(c, x + w - 20, y + 11, 6.5, '#FFFDF6')
      sparkle(c, x + w - 13, y + 18, 3.2, '#FFF8E9')
      sparkle(c, x + 18, y + h - 12, 4.7, '#FFFDF6')
    }
  }
}

interface ButtonOptions {
  enabled?: boolean
  subtitle?: string
  icon?: PopupIcon
  size?: number
}

export function popupButton(c: Ctx, r: Rect, frame: PopupFrame, action: string, text: string,
  tone: Tone, options: ButtonOptions = {}) {
  const enabled = options.enabled !== false
  // 福利横卡已写明广告类型，右侧领取钮省略播放图标，仍沿用广告呼吸节奏。
  const ad = options.icon === 'play' || action === 'shop-ad' || action === 'heart-ad'
  const style = enabled ? tone : 'muted'
  const p = enabled && frame.action === action ? frame.pressure : 0
  const x = r.x + r.w / 2, y = r.y + r.h / 2
  const scale = ad && enabled ? adScale(frame.elapsed) : 1
  c.save()
  c.translate(x, y + 2 * p)
  c.scale(scale, scale)
  c.translate(-x, -y)
  jelly(c, r, style, Math.min(24, r.h / 2), enabled ? 3.5 - 2 * p : 2)
  const size = options.size ?? 19
  const textY = y + (options.subtitle ? -8 : .5)
  const color = enabled ? '#FFFFFF' : cocoa.disabled
  const edge = enabled ? tones[style][3] : ''
  const iconW = options.icon ? 26 : 0
  const maxW = r.w - 18 - iconW
  if (options.icon) {
    // 测量和绘制共用注册后的字体，避免宿主切换字形后播放图标挤进文字。
    c.font = popupFont(size, 700)
    const width = Math.min(maxW, c.measureText?.(text)?.width || text.length * size)
    popupIcon(c, options.icon, x - width / 2 - 3, textY, 20, ad ? tones[style][2] : undefined)
  }
  popupText(c, text, x + iconW / 2, textY, size, color, true, maxW, edge)
  if (options.subtitle) popupText(c, options.subtitle, x, y + 11.5, 12, color, true, r.w - 16, edge)
  c.restore()
}

export function badge(c: Ctx, x: number, y: number, w: number, text: string, tone: Tone) {
  jelly(c, { x: x - w / 2, y: y - 9, w, h: 18 }, tone, 9, 1.2)
  popupText(c, text, x, y + .3, 12, '#FFFFFF', true, w - 6, tones[tone][3])
}

export function checkSeal(c: Ctx, x: number, y: number, size: number, selected = false) {
  // 粉章标记本次选择，绿章表示已领养或已领取，白边让两种印章在彩卡上都清晰。
  oval(c, x, y + .7, size / 2 + 1.6, size / 2 + 1.6, '#FFFDF9')
  jelly(c, { x: x - size / 2, y: y - size / 2, w: size, h: size }, selected ? 'pink' : 'seal', size / 2, 1)
  popupIcon(c, 'check', x, y + .3, size * .85)
}

// 阴影、底座和高光走同一条轮廓，云顶也能保持连续的内外边线。
function panelPath(c: Ctx, r: Rect, cloud: boolean, dy: number, inset = 0) {
  const x = r.x + inset, y = r.y + dy + inset, w = r.w - inset * 2, h = r.h - inset * 2
  const radius = 32 - inset
  c.beginPath()
  if (!cloud) {
    roundedPath(c, x, y, w, h, radius)
    return
  }
  // 中央两朵略高，托住礼盒；两侧收进圆角，给关闭按钮留白。
  c.moveTo(x, y + 37)
  c.bezierCurveTo(x, y + 10, x + 20, y - 8, x + w * .16, y)
  c.quadraticCurveTo(x + w * .23, y - 20, x + w * .31, y - 10)
  c.quadraticCurveTo(x + w * .39, y - 37, x + w * .5, y - 17)
  c.quadraticCurveTo(x + w * .61, y - 37, x + w * .69, y - 10)
  c.quadraticCurveTo(x + w * .77, y - 20, x + w * .84, y)
  c.bezierCurveTo(x + w - 20, y - 8, x + w, y + 10, x + w, y + 37)
  c.arcTo(x + w, y + h, x, y + h, radius)
  c.arcTo(x, y + h, x, y, radius)
  c.closePath()
}

type Shell = 'checkIn' | 'unlockAll' | 'adoption' | 'stamina' | 'welfare'
export function popupShell(c: Ctx, r: Rect, title: string, close: Rect, frame: PopupFrame, kind: Shell) {
  const cloud = kind === 'welfare', adoption = kind === 'adoption'
  c.save()
  c.lineJoin = 'round'
  // 实体粉棕厚边压在暖影之上，轮廓宽度以逻辑像素计，不叠加宿主模糊。
  panelPath(c, r, cloud, 10)
  c.fillStyle = 'rgba(117,63,40,.24)'
  c.fill()
  panelPath(c, r, cloud, 4)
  c.fillStyle = '#DFAC94'
  c.fill()
  c.strokeStyle = rim
  c.lineWidth = 2.6
  c.stroke()
  panelPath(c, r, cloud, 0)
  const glaze = enamel(c, r.y, r.h, '#FFF8EE', '#FDEEDB')
  glaze.addColorStop(.77, '#FFF7EC')
  fillGradient(c, '#FFF8EE', glaze)
  c.stroke()
  panelPath(c, r, cloud, 0, 3.5)
  c.strokeStyle = '#FFFDF9'
  c.lineWidth = 2.2
  c.stroke()

  // 双爪与标题在同一胶囊，领养中心靠左给计数留位，抱心猫及礼盒需更深的搭边。
  const cx = adoption ? 121 : 195
  const cy = r.y + (adoption ? 29 : kind === 'stamina' ? 56 : cloud ? 50 : 43)
  const pw = adoption ? 184 : kind === 'unlockAll' ? 218 : 184
  const ph = adoption ? 38 : 43
  jelly(c, { x: cx - pw / 2, y: cy - ph / 2, w: pw, h: ph }, 'title', ph / 2, 2.5)
  for (const side of [-1, 1]) {
    popupIcon(c, 'paw', cx + side * (pw / 2 - 17), cy + 1, adoption ? 13 : 16, '#BC6774')
    sparkle(c, cx + side * (pw / 2 - 27), cy - 11, 3.5, '#FFFFFF')
  }
  popupText(c, title, cx, cy + .5, adoption ? 22 : 26, cocoa.title, true, pw - 47, '#FFF9EE', .6)
  const press = frame.action === (adoption ? 'dismiss' : 'close-icon') ? frame.pressure : 0
  const bx = close.x + close.w / 2, by = close.y + close.h / 2 + 2 * press
  oval(c, bx, by + 1.5, 19.8, 19.8, rim)
  oval(c, bx, by + 1, 18.2, 18.2, '#FFF8E8')
  jelly(c, { x: bx - 16, y: by - 16, w: 32, h: 32 }, 'close', 16, 2 - press)
  popupIcon(c, 'close', bx, by + 1.3, 24, '#BE495E')
  popupIcon(c, 'close', bx, by, 23)
  c.restore()
}

// 卡片按内容配色，状态由描边和徽章表示，未来奖励与未选品种始终保持原画饱和度。
export function candyCard(c: Ctx, r: Rect, top: string, bottom: string, edge: string, radius = 16) {
  const { x, y, w, h } = r
  box(c, x, y + 5, w, h, radius, 'rgba(122,65,42,.18)')
  box(c, x, y + 2, w, h, radius, edge)
  gradientBox(c, r, radius, top, bottom, edge, 1.9)
  box(c, x + 2.5, y + 2.5, w - 5, h - 5, radius - 2.5, '', 'rgba(255,255,255,.55)', 1.2)
  oval(c, x + radius * .73, y + 5.5, 3.2, 1.4, '#FFFDF7')
}

// 顶栏共用胶囊。靠上沿的深色窄带与下沿反光形成内凹感，不依赖宿主阴影接口。
export function currencyPill(c: Ctx, r: Rect, kind: 'heart' | 'fish', amount: number, timer = '', jump = 1) {
  const hp = kind === 'heart'
  const { x, y, w, h } = r
  const rim = hp ? '#DC8D9F' : '#D8A654'
  box(c, x, y + 2, w, h, 17, rim)
  gradientBox(c, r, 17, hp ? '#F8CED5' : '#F6CB74', hp ? '#FFEAF0' : '#FFECAD', rim)
  gradientBox(c, { x: x + 2, y: y + 3, w: w - 4, h: h - 5 }, 14.5,
    hp ? '#FFF7F3' : '#FFF8DA', hp ? '#FFDFE6' : '#FFE095', '#FFFDF6', 1)
  const cy = y + h / 2
  popupIcon(c, kind, x + (hp ? 19 : 15), cy, hp ? 28 : 22)
  if (hp) popupText(c, timer, x + 72, cy + .4, 14, cocoa.title, true, w - 41)
  const nx = hp ? x + 19 : x + (w + 21) / 2
  c.save()
  // 六位鱼干数在 78px 窄胶囊内留出图标间隙，纵向仍保留完整跳动幅度。
  const jumpX = !hp && amount >= 100000 ? Math.min(1.06, jump) : jump
  c.translate(nx, cy); c.scale(jumpX, jump); c.translate(-nx, -cy)
  popupText(c, String(amount), nx, cy + .5, hp ? 14 : 15, hp ? '#FFFFFF' : cocoa.title, true, hp ? 16 : w - 32)
  c.restore()
}
