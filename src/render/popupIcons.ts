import { box, oval, sparkle, type Ctx } from './drawUtils'
import { mascotPose } from './popupMotion'

const ink = 'rgba(90,62,54,.82)'

export const POPUP_ART_IMAGE = 'ui/popup-art.png'
export const TIMEOUT_CAT_IMAGE = 'ui/timeout-cat.png'
// 两行分别为立耳、垂耳，每行按睁眼、闭眼排列，裁切以原图像素为准。
export const TIMEOUT_CAT_CELL = { w: 260, h: 180 } as const
// 图集留有透明间隔，按原图像素取样，避免缩小后串入相邻图标的边线。
export const POPUP_ART_RECTS = {
  cat_checkin: [6, 6, 209, 210],
  cat_unlock: [221, 6, 212, 185],
  cat_heart: [439, 6, 193, 215],
  cat_welfare: [6, 227, 154, 280],
  big_heart: [166, 227, 200, 171],
  icon_fish: [372, 227, 96, 70],
  icon_snack_cat: [480, 227, 85, 80],
  icon_snack_bar: [372, 329, 95, 80],
  icon_bulb: [480, 329, 80, 91]
} as const
let atlas: HTMLImageElement | undefined
let timeoutCatSprite: HTMLImageElement | undefined

export function setPopupArtAtlas(img?: HTMLImageElement) {
  // 解码未完成或包内图片版本不匹配时，不按旧矩形截取错误区域。
  atlas = img && (img.naturalWidth || img.width) === 638 && (img.naturalHeight || img.height) === 513 ? img : undefined
}

export function setTimeoutCatSprite(img?: HTMLImageElement) {
  timeoutCatSprite = img && (img.naturalWidth || img.width) > 0 && (img.naturalHeight || img.height) > 0 ? img : undefined
}

export function getTimeoutCatSprite(): HTMLImageElement | undefined {
  return timeoutCatSprite
}

function drawArt(c: Ctx, key: keyof typeof POPUP_ART_RECTS, x: number, y: number, width: number) {
  if (!atlas) return false
  const [sx, sy, sw, sh] = POPUP_ART_RECTS[key]
  const height = width * sh / sw
  try {
    c.drawImage(atlas, sx, sy, sw, sh, x - width / 2, y - height / 2, width, height)
    return true
  } catch {
    // 宿主回收纹理时，当帧直接补绘矢量版。
    return false
  }
}

// Helium 在半透明阴影后会把旧透明度带到渐变中。同一路径先实填，再上色，不改变整层的动画透明度。
export function fillGradient(c: Ctx, base: string, gradient: CanvasGradient) {
  c.fillStyle = base
  c.fill()
  c.fillStyle = gradient
  c.fill()
}

function finish(c: Ctx, color: string, width = 1.8, outline = ink) {
  c.closePath()
  c.fillStyle = color
  c.fill()
  c.lineWidth = width
  c.strokeStyle = outline
  c.stroke()
}

function curve(c: Ctx, x: number, y: number, cx: number, cy: number, ex: number, ey: number, color = ink, w = 1.55) {
  c.beginPath()
  c.moveTo(x, y)
  c.quadraticCurveTo(cx, cy, ex, ey)
  c.strokeStyle = color
  c.lineWidth = w
  c.stroke()
}

function heartPath(c: Ctx) {
  c.beginPath()
  c.moveTo(0, -6)
  c.bezierCurveTo(-5, -13, -14, -8, -11, 0)
  c.bezierCurveTo(-9.5, 4.5, -2.2, 10, 0, 10)
  c.bezierCurveTo(2.2, 10, 9.5, 4.5, 11, 0)
  c.bezierCurveTo(14, -8, 5, -13, 0, -6)
  c.closePath()
}

// 以 24 格统一图标轮廓，按实际尺寸反算笔宽，小胶囊和大爱心保持相同墨线质感。
export type PopupIcon = 'play' | 'heart' | 'fish' | 'snack' | 'snackCat' | 'hint' | 'paw' | 'lock' | 'gift' | 'calendar' | 'key' | 'check' | 'close'
const rewards: Partial<Record<PopupIcon, keyof typeof POPUP_ART_RECTS>> = {
  heart: 'big_heart', fish: 'icon_fish', snackCat: 'icon_snack_cat', snack: 'icon_snack_bar', hint: 'icon_bulb'
}

export function popupIcon(c: Ctx, kind: PopupIcon, x: number, y: number, size: number, accent?: string) {
  // 指定颜色的是矢量猫怀里的小心等局部装饰，不能被整颗红心替换。
  const art = rewards[kind]
  if (!accent && art && drawArt(c, art, x, y, size)) return
  c.save()
  c.translate(x, y)
  c.scale(size / 24, size / 24)
  c.lineCap = c.lineJoin = 'round'
  const pen = 1.8 * 24 / size
  switch (kind) {
    case 'close':
    case 'check':
      c.beginPath()
      if (kind === 'close') {
        c.moveTo(-6.5, -6.5); c.lineTo(6.5, 6.5)
        c.moveTo(6.5, -6.5); c.lineTo(-6.5, 6.5)
      } else {
        c.moveTo(-8, 0); c.lineTo(-2, 6); c.lineTo(8, -6)
      }
      c.strokeStyle = accent ?? '#FFFFFF'
      c.lineWidth = kind === 'close' ? 4.8 : 4
      c.stroke()
      break
    case 'play':
      c.beginPath()
      c.arc(0, 0, 11, 0, Math.PI * 2)
      finish(c, '#FFFFFF', pen, accent ?? ink)
      c.beginPath()
      c.moveTo(-2.8, -5); c.lineTo(5.3, 0); c.lineTo(-2.8, 5)
      finish(c, accent ?? '#E66086', 1.2, accent ?? '#E66086')
      break
    case 'heart': {
      if (size > 56) {
        c.save()
        c.translate(0, 1.1)
        heartPath(c)
        c.fillStyle = 'rgba(149,52,42,.18)'
        c.fill()
        c.restore()
      }
      heartPath(c)
      const g = c.createRadialGradient(-3, -5, 1, 0, -1, 12)
      g.addColorStop(0, accent ? '#FFC6D3' : '#FFACA0')
      g.addColorStop(0.68, accent ?? '#F8555D')
      g.addColorStop(0.94, accent ? '#EC698D' : '#DD344B')
      g.addColorStop(1, '#FF8B88')
      fillGradient(c, '#F75969', g)
      c.lineWidth = pen
      c.strokeStyle = size > 40 ? '#B53743' : ink
      c.stroke()
      curve(c, -9, -4, -8.4, -6.5, -6.3, -6.8, '#FFF5E8', 1.45)
      oval(c, -4.5, -7, .56, .56, '#FFFFFF')
      curve(c, 3.8, -7, 6.4, -8.5, 8.6, -6, 'rgba(255,255,255,.55)', .65)
      break
    }
    case 'fish':
      c.beginPath()
      c.moveTo(-4, -5); c.quadraticCurveTo(-.5, -12, 3, -5)
      c.lineTo(2, 5); c.quadraticCurveTo(0, 11, -4, 5)
      finish(c, '#E79447', pen)
      c.beginPath()
      c.moveTo(-11, 0)
      c.bezierCurveTo(-9, -6, 1, -8, 6, -2)
      c.quadraticCurveTo(13, -9, 10, 0)
      c.quadraticCurveTo(13, 9, 6, 2)
      c.bezierCurveTo(1, 8, -9, 6, -11, 0)
      finish(c, '#FFC66F', pen)
      curve(c, -4, -4.7, -1, 0, -4, 4.7, ink, pen * .75)
      curve(c, 1, -2.2, 4, 0, 1, 2.2, '#B46B39', pen * .7)
      oval(c, -7, -.6, 1, 1.15, '#59392C')
      oval(c, -.4, -3.6, 1.7, .7, '#FFEFBE')
      break
    case 'snackCat':
    case 'snack':
      c.rotate(-.36)
      box(c, -11, -6.8, 22, 13.6, 6.8, '#FFACB6', ink, pen)
      for (const side of [-1, 1]) {
        curve(c, side * 6, -3.4, side * 6.5, -2, side * 8, -2, '#DC7489', 1)
        oval(c, side * 7.5, 1.3, .9, .9, ink)
      }
      popupIcon(c, 'heart', 0, .3, 8.5, '#FF748D')
      oval(c, -3, -4.5, 2, .75, '#FFF4EF')
      break
    case 'hint':
      c.beginPath()
      c.moveTo(-4, 5)
      c.bezierCurveTo(-4, 1, -8, 2, -8, -3)
      c.bezierCurveTo(-8, -13, 8, -13, 8, -3)
      c.bezierCurveTo(8, 2, 4, 1, 4, 5)
      finish(c, '#FFE16E', pen)
      curve(c, -5.5, -4, -5, -6.7, -2.5, -7, '#FFFFFF', 1.5)
      for (const d of [-1, 1]) curve(c, d, 5, d * 4, -4, 0, 0, '#BD722F', 1.1)
      box(c, -2.6, 6, 5.2, 5, 2.5, '#D99864', ink, pen)
      box(c, -4.2, 4.8, 8.4, 3.2, 1.6, '#FFF0D3', ink, pen)
      sparkle(c, 10, -8, 2.7, '#F9AA28')
      break
    case 'paw': {
      const pad = accent ?? '#ED879D'
      c.beginPath()
      c.moveTo(0, 8)
      c.bezierCurveTo(-10, 13, -8, 0, 0, -1)
      c.bezierCurveTo(8, 0, 10, 13, 0, 8)
      finish(c, pad, 1.15, 'rgba(90,62,54,.72)')
      for (const d of [-1, 1]) {
        oval(c, d * 3.3, -6.4, 2.6, 3.4, pad)
        oval(c, d * 9, -2.4, 2.2, 2.9, pad)
      }
      oval(c, -2.4, 2.3, 1.3, .8, '#FFD9E2')
      break
    }
    case 'lock':
      c.beginPath()
      c.arc(0, -3, 6.1, Math.PI, 2 * Math.PI)
      c.strokeStyle = ink; c.lineWidth = pen * 2; c.stroke()
      c.strokeStyle = '#FFD477'; c.lineWidth = pen * .85; c.stroke()
      box(c, -9.4, -4, 18.8, 14, 4.5, '#FFD681', ink, pen)
      popupIcon(c, 'paw', 0, 3, 10, accent ?? '#D07160')
      oval(c, -6, -1.3, 1.5, .7, '#FFFFFF')
      break
    case 'calendar':
      box(c, -10, -8, 20, 18, 3, '#FFFDF4', ink, pen)
      box(c, -9.1, -7.1, 18.2, 5, 1.8, '#FF9D9A')
      for (const d of [-5, 5]) box(c, d - 1, -10.5, 2, 5, 1, '#FFD682', ink, 1.1)
      if (size > 30) {
        for (const row of [1, 5.5]) for (const col of [-6, -2, 2, 6]) oval(c, col, row, .72, .72, '#997665')
        popupIcon(c, 'check', -4, 3.3, 11, '#EE6277')
      } else popupIcon(c, 'check', 0, 3.3, 12, '#5BA474')
      break
    case 'gift':
      for (const d of [-1, 1]) {
        c.beginPath()
        c.moveTo(0, -6)
        c.bezierCurveTo(6 * d, -16, 13 * d, -7, 7 * d, -5)
        finish(c, '#FFD471', pen)
        curve(c, 0, -6, d * 4, -9, d * 6, -8, '#FFF2BD', 1)
      }
      box(c, -9.5, -4, 19, 14, 2.6, '#FC8897', ink, pen)
      box(c, -11, -6, 22, 5, 2, '#FFB1B8', ink, pen)
      box(c, -2.2, -6, 4.4, 16, 1, '#FFDE80', '#C47F44', pen * .6)
      oval(c, -7.4, -3.6, 2.1, .63, '#FFF8EA')
      break
    case 'key':
      c.rotate(-.65)
      c.beginPath()
      c.moveTo(-1.9, -3); c.lineTo(-1.9, 4); c.lineTo(-5.6, 4); c.lineTo(-5.6, 7)
      c.lineTo(-1.9, 7); c.lineTo(-1.9, 10.5); c.lineTo(2, 10.5); c.lineTo(2, -3)
      finish(c, '#FFCE4E', pen)
      c.beginPath(); c.arc(0, -5, 5.6, 0, Math.PI * 2)
      finish(c, '#FFDB5B', pen)
      c.beginPath(); c.arc(0, -5, 2.1, 0, Math.PI * 2)
      finish(c, '#916143', .85)
      oval(c, -2, -8.4, 1.7, .65, '#FFFFFF')
      break
  }
  c.restore()
}

type Accessory = 'calendar' | 'key' | 'heart' | 'gift'
// 第三项是图底压进面板的距离，按爪尖、钥匙齿和小礼盒的实际位置分别校准。
const mascots = {
  calendar: ['cat_checkin', 108, 17],
  key: ['cat_unlock', 105, 17],
  heart: ['cat_heart', 114, 30],
  gift: ['cat_welfare', 91, 26]
} as const

// 额头、眼罩和爪色按品种区分。锚点固定在面板上沿，摇晃时爪子仍搭在边框上。
export function peekingCat(c: Ctx, x: number, y: number, prop: Accessory, elapsed: number) {
  const pose = mascotPose(elapsed)
  const seal = prop === 'key', fluffy = prop === 'heart', ginger = !seal && !fluffy
  const fur = ginger ? '#FFBD71' : seal ? '#F1D5B3' : '#FFF0D9'
  const stripe = ginger ? '#D87639' : seal ? '#634136' : '#BA907E'
  const cream = '#FFF5E3'
  c.save()
  // 礼盒比其他顶饰高，入场只滑半程，给离屏画布顶部留出蝴蝶结的摇摆空间。
  c.translate(x, y + pose.y * (prop === 'gift' ? .5 : 1))
  c.rotate(pose.tilt)
  // 缩放以爪子为原点。整只猫画在面板外，不继承标题或卡片裁剪。
  c.scale(1, pose.breath)
  const [key, width, inset] = mascots[prop]
  const [, , sw, sh] = POPUP_ART_RECTS[key]
  if (drawArt(c, key, 0, inset - width * sh / sw / 2, width)) {
    sparkle(c, -width / 2 - 6, -24, 5, '#FFF4CA')
    sparkle(c, width / 2 + 5, -45, 6, '#FFFAE5')
    c.restore()
    return
  }
  c.lineCap = c.lineJoin = 'round'
  oval(c, 0, 4, 44, 6, 'rgba(122,74,58,.18)')
  box(c, -36, -25, 72, 28, 14, fur, ink, 2)
  box(c, -24, -15, 48, 15, 7, seal ? '#6EB9D9' : '#E76C64', ink, 1.5)

  c.save()
  c.translate(0, prop === 'gift' ? -41 : fluffy ? -40 : -36)
  // 耳根藏在脸后，内耳和绒毛用两层弧面勾出。
  for (const side of [-1, 1]) {
    c.save()
    c.scale(side, 1)
    c.beginPath()
    c.moveTo(10, -19); c.quadraticCurveTo(34, -42, 38, -36)
    c.quadraticCurveTo(43, -25, 36, -2)
    finish(c, ginger ? fur : stripe, 2.2)
    c.beginPath()
    c.moveTo(20, -19); c.quadraticCurveTo(34, -34, 35, -30)
    c.quadraticCurveTo(37, -23, 33, -13)
    finish(c, '#F79D92', 1.2)
    curve(c, 25, -19, 31, -23, 33, -22, cream, 2)
    c.restore()
  }
  c.beginPath()
  c.moveTo(0, -28)
  if (fluffy) {
    // 布偶的脸颊留两撮外翻绒毛，宽额头和浅色鼻梁与重点色暹罗区分。
    c.bezierCurveTo(28, -29, 34, -11, 43, -4)
    c.lineTo(39, -4); c.quadraticCurveTo(41, 4, 46, 7); c.lineTo(40, 7)
    c.quadraticCurveTo(42, 14, 44, 15); c.lineTo(37, 15)
    c.bezierCurveTo(25, 34, -25, 34, -37, 15)
    c.lineTo(-44, 15); c.quadraticCurveTo(-42, 14, -40, 7); c.lineTo(-46, 7)
    c.quadraticCurveTo(-41, 4, -39, -4); c.lineTo(-43, -4)
    c.bezierCurveTo(-34, -11, -28, -29, 0, -28)
  } else {
    c.bezierCurveTo(27, -28, 41, -13, 41, 7)
    c.bezierCurveTo(41, 37, -41, 37, -41, 7)
    c.bezierCurveTo(-41, -13, -27, -28, 0, -28)
  }
  c.closePath()
  const coat = c.createRadialGradient(0, seal ? 9 : 0, 5, 0, 0, 42)
  coat.addColorStop(0, seal ? '#604033' : ginger ? '#FFD18B' : '#FFF9EF')
  coat.addColorStop(.52, seal ? '#916757' : fur)
  coat.addColorStop(1, seal ? '#FFEBD4' : ginger ? '#FB9D4A' : '#E0B998')
  fillGradient(c, fur, coat)
  c.strokeStyle = ink; c.lineWidth = 2.2; c.stroke()
  if (ginger) {
    // 三道收尖虎斑，保留眼睛上方的留白。
    for (const i of [-1, 0, 1]) {
      c.beginPath()
      c.moveTo(i * 11 - 2.6, -27 + Math.abs(i) * 2)
      c.quadraticCurveTo(i * 8, -3, i * 11 + 2.6, -27 + Math.abs(i) * 2)
      c.fillStyle = stripe; c.fill()
    }
    c.beginPath()
    c.moveTo(-33, 17); c.bezierCurveTo(-9, 15, -12, 2, 0, 3)
    c.bezierCurveTo(12, 2, 9, 15, 33, 17)
    c.bezierCurveTo(22, 31, -22, 31, -33, 17)
    c.fillStyle = cream; c.fill()
  }
  for (const side of [-1, 1]) {
    c.save(); c.scale(side, 1)
    if (fluffy) {
      c.beginPath(); c.moveTo(9, -25)
      c.quadraticCurveTo(30, -23, 37, -5)
      c.quadraticCurveTo(12, 12, 9, -25)
      c.fillStyle = '#D6AE96'; c.fill()
    }
    if (ginger) {
      curve(c, 39, -1, 36, 0, 33, 1, stripe, 2.6)
      curve(c, 39, 4, 37, 5, 35, 5, stripe, 1.7)
    }
    curve(c, 10, -11, 12, -13, 14, -12, ginger ? stripe : '#AE8066', 2.1)
    oval(c, 27, 10.5, 7, 3.6, 'rgba(255,133,139,.57)')
    for (const dx of [24, 27]) curve(c, dx, 11.5, dx + .6, 10, dx + 1.2, 9.2, '#FFDED0', 1)
    curve(c, 30, 9, 40, 6, 48, 8, ink, 1.4)
    curve(c, 30, 13, 41, 13, 46, 17, ink, 1.4)
    // 双高光和虹膜下缘让小尺寸下的深色眼睛也能辨出视线。
    oval(c, 16.8, 2.5, 8.5, 9, cream)
    oval(c, 16.4, 2, 7.6, 8.6, '#40241D')
    oval(c, 16.4, 3.3, 6, 6.4, ginger ? '#A35E30' : '#77BEDA')
    oval(c, 16, 1.5, 5.5, 6.5, '#2F1E20')
    oval(c, 16 - side * 2.5, -1.6, 2.35, 2.45, '#FFFFFF')
    oval(c, 16 + side * 3, 5, 1.2, 1.3, '#FFFAEC')
    c.restore()
  }
  if (prop === 'gift') {
    c.beginPath(); c.moveTo(-5, 13); c.quadraticCurveTo(0, 27, 5, 13)
    finish(c, '#FF9697', 1.5)
  }
  const lip = seal ? '#3E231E' : '#723929'
  for (const side of [-1, 1]) curve(c, 0, 10, side * 3, 17, side * 8, 12, lip, 1.8)
  c.beginPath(); c.moveTo(-3.3, 8); c.quadraticCurveTo(0, 5, 3.3, 8); c.quadraticCurveTo(0, 14, -3.3, 8)
  finish(c, seal ? '#402F2B' : '#F48781', 1.2)
  c.restore()

  // 礼盒盖与盒身分开，让大橘从缎带中探出。其余道具夹在两爪之间。
  if (prop === 'gift') {
    box(c, -38, -9, 76, 22, 6, '#FF9195', ink, 2)
    box(c, -41, -14, 82, 10, 4, '#FFB1AD', ink, 2)
    for (const d of [-1, 1]) {
      box(c, d * 23 - 5, -14, 10, 27, 2, '#FFCC68', '#B06B44', 1.4)
      oval(c, d * 13, 5, 2, 2, '#FFD9CC')
    }
    c.save(); c.translate(-4, -80); c.rotate(-.13)
    for (const d of [-1, 1]) {
      c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(d * 16, -26, d * 33, -5, d * 18, 0)
      finish(c, '#FFBD52', 1.9)
      curve(c, d * 4, -4, d * 13, -13, d * 19, -9, '#FFF5C8', 2)
    }
    box(c, -39, -3, 78, 13, 4, '#FFB1AC', ink, 2)
    box(c, -7, -4, 14, 14, 2, '#FFDC76', ink, 1.5)
    c.restore()
    // 盒身丝带结和头顶的盖子同色，留出两只爪子的抓握位置。
    for (const d of [-1, 1]) {
      c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(d * 13, -13, d * 16, 8, 0, 3)
      finish(c, '#FFDD7B', 1.5)
    }
    box(c, -3, -2, 6, 7, 2, '#FFBB4C', ink, 1)
  } else if (seal) {
    // 钥匙环露在爪外，齿端斜落到上沿，缩小到半屏时仍看得出完整轮廓。
    popupIcon(c, 'key', -44, -5, 46)
  } else if (fluffy) {
    popupIcon(c, 'heart', 0, -6, 52, '#FF8CA5')
  } else {
    popupIcon(c, 'calendar', 0, -2, 39)
  }
  for (const d of [-1, 1]) {
    c.save()
    c.translate(d * (fluffy ? 29 : 32), prop === 'gift' ? -13 : seal && d < 0 ? -7 : 0)
    c.rotate(-d * .24)
    c.beginPath(); c.arc(0, 0, 10.5, Math.PI, 2 * Math.PI)
    c.bezierCurveTo(12, 12, -12, 12, -10.5, 0)
    finish(c, seal ? '#896453' : cream, 1.9)
    for (const dx of [-3, 3]) curve(c, dx, 7, dx + .6, 5, dx - .4, 3, ink, 1.3)
    c.restore()
  }
  sparkle(c, 53, -39, 6, '#FFE4A3')
  sparkle(c, -52, -18, 4, '#FFF1BA')
  c.restore()
}
