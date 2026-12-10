import { breeds } from '../data/cats'
import type { Breed, Cat } from '../core/types'
import { box, icon, oval, sparkle, type Ctx } from './drawUtils'
import { enamel } from './storybook'

type Profile = typeof breeds[number]
export type CatMotion = 'pet' | 'eat' | 'play' | 'adopt' | 'equip'
export type QuadrupedMode = 'walk' | 'hop' | 'jump' | 'selfPlay' | 'perch' | 'nap' | 'idle' | 'climb'

const SPRITE_CELL = 160
const catSprites = new Map<Breed, HTMLImageElement>()

export function setCatSprite(breed: Breed, image: HTMLImageElement) {
  catSprites.set(breed, image)
}
export function getCatSprite(breed: Breed): HTMLImageElement | undefined {
  const img = catSprites.get(breed)
  if (!img) return undefined
  const w = img.naturalWidth || img.width || 0
  const h = img.naturalHeight || img.height || 0
  // 真实 4×3 动画精灵图集为 640×480（宽:高 = 4:3）；竖版单测假图安全回退到矢量兜底。
  return w >= SPRITE_CELL * 4 && h >= SPRITE_CELL * 3 && Math.abs(w / h - 4 / 3) < 0.08 ? img : undefined
}
export function clearCatSprites() {
  catSprites.clear()
}

function drawSpriteCell(
  c: Ctx,
  img: HTMLImageElement,
  col: number,
  row: number,
  dx: number,
  dy: number,
  dw: number,
  dh: number
) {
  c.drawImage(img, col * SPRITE_CELL, row * SPRITE_CELL, SPRITE_CELL, SPRITE_CELL, dx, dy, dw, dh)
}

const ink = '#63473F'
const cream = '#FFF7E8'
const pinkInner = '#F0AAA4'
const pinkLight = '#FBD1C7'
const nosePink = '#DF8789'

// 同一路径共用柔和墨线与暖系填充，缩到头像或贴纸尺寸仍清晰圆润。
function finish(c: Ctx, color: string | CanvasGradient, width = 1.9) {
  c.closePath(); c.fillStyle = color; c.fill()
  c.strokeStyle = ink; c.lineWidth = width; c.stroke()
}
function curve(c: Ctx, x: number, y: number, cx: number, cy: number, endX: number, endY: number, color: string, width = 1.6) {
  c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(cx, cy, endX, endY)
  c.strokeStyle = color; c.lineWidth = width; c.stroke()
}

export function itemArt(c: Ctx, name: string, x: number, y: number, scale = 1) {
  c.save(); c.translate(x, y); c.scale(scale, scale); c.lineJoin = 'round'; c.lineCap = 'round'
  switch (name) {
    case '猫条':
      box(c, -7, -16, 14, 30, 2, '#E79A85', ink)
      box(c, -6, -13, 12, 5, 1, cream); icon(c, 'fish', 0, 2, 12, cream)
      curve(c, -4, 10, 0, 11, 4, 10, '#A85B50'); break
    case '小鱼干零食':
      oval(c, -2, 0, 12, 7, '#E7B36E'); icon(c, 'fish', 0, 0, 29, '#97643E'); break
    case '冻干':
      for (const [dx, dy] of [[-7, 3], [5, -5], [6, 7]]) {
        box(c, dx - 5, dy - 5, 11, 10, 3, '#EABB87', '#A67652')
        oval(c, dx - 2, dy - 2, 1.5, 1, '#FFF0CB')
      }
      break
    case '毛线球':
      curve(c, 4, 8, 17, 17, 22, 5, '#B16D77')
      oval(c, 0, 0, 13, 13, '#A96976'); oval(c, -.5, -1, 12, 11.5, '#DF9BA4')
      for (let i = 0; i < 4; i++) curve(c, -11 + i * 3, -3 - i * 2, -4 + i * 3, 0, 3 + i * 2, 10 - i, '#FBE1CB', 1.3)
      curve(c, 2, -11, 11, -7, 11, 2, '#B87683'); break
    case '逗猫棒':
      curve(c, -14, 14, -8, 1, 1, -14, '#9E704F', 3)
      curve(c, 1, -14, 14, -15, 10, -1, '#9F8E79', 1.3)
      oval(c, 10, 2, 4, 7, '#97B7AD'); oval(c, 14, 4, 3, 6, '#E5AC89'); break
    case '蝴蝶结': case '小领结': {
      const color = name === '蝴蝶结' ? '#CB7C81' : '#6A9E95'
      for (const side of [-1, 1]) {
        c.save(); c.scale(side, 1); c.beginPath(); c.moveTo(0, 0)
        c.quadraticCurveTo(18, -15, 16, -4); c.quadraticCurveTo(20, 13, 4, 4); finish(c, color)
        curve(c, 4, 0, 9, -3, 13, -3, '#FFE2C8', 1); c.restore()
      }
      box(c, -4, -4, 8, 9, 3, color, ink); break
    }
    case '项圈':
      curve(c, -17, -4, 0, 8, 17, -4, '#55867B', 5)
      oval(c, 0, 6, 5, 5, '#D4A752'); sparkle(c, -1, 4, 2, cream); break
    case '草帽': case '小橘帽': {
      const straw = name === '草帽'
      oval(c, 0, 4, straw ? 24 : 20, 5, straw ? '#CDA264' : '#C38150')
      c.beginPath(); c.moveTo(-16, 3); c.bezierCurveTo(-16, -18, 12, -20, 16, 3); finish(c, straw ? '#EAC887' : '#EFA358')
      curve(c, -15, 0, 0, 5, 15, 0, straw ? '#98AC86' : '#FFCB7E', 3)
      if (straw) { oval(c, 11, 1, 3.7, 3, '#F6E3CD'); oval(c, 12, 0, 1.3, 1.3, '#CF8B62') }
      else { oval(c, 4, -15, 5.5, 2.5, '#789972'); curve(c, 0, -12, 0, -15, -1, -17, ink) }
      break
    }
    case '草莓披风':
      c.beginPath(); c.moveTo(-11, -10); c.quadraticCurveTo(1, -13, 11, -10)
      c.lineTo(20, 12); c.quadraticCurveTo(0, 23, -20, 12); finish(c, '#C97075')
      for (const [dx, dy] of [[-9, 1], [2, -2], [9, 7], [-4, 11]]) oval(c, dx, dy, 1.2, 2, '#FFE3AB')
      curve(c, -9, -9, 0, -2, 9, -9, '#84A27D', 4); break
    case '软垫':
      oval(c, 0, 3, 22, 10, '#AB7E71'); oval(c, 0, 0, 22, 9, '#D99A93')
      curve(c, -17, 1, 0, 10, 17, 1, '#FFE2C8'); break
  }
  c.restore()
}

// ── 软萌团子猫脸（对标《猫咪后院》/ 暖系绘本大头 Q 版比例） ──
type FaceExpr = 'normal' | 'happy' | 'sleepy' | 'eat'

function mochiHeadPath(c: Ctx, earTilt = 0) {
  // 大而圆润的毛绒绒大福圆脸 + 软萌圆角三角形小耳朵，左右严格对称。
  const et = earTilt * 5
  c.beginPath()
  c.moveTo(-20, -40)
  c.quadraticCurveTo(0, -47, 20, -40)
  // 右耳（柔和圆尖）
  c.bezierCurveTo(30, -52, 41, -60 + et, 45, -54 + et)
  c.bezierCurveTo(50, -47 + et, 50, -31, 47, -18)
  // 蓬松圆嘟嘟右腮帮 + 微微绒毛弧
  c.bezierCurveTo(61, -2, 60, 24, 39, 34)
  c.bezierCurveTo(21, 44, -21, 44, -39, 34)
  // 蓬松圆嘟嘟左腮帮
  c.bezierCurveTo(-60, 24, -61, -2, -47, -18)
  // 左耳（柔和圆尖）
  c.bezierCurveTo(-50, -31, -50, -47 + et, -45, -54 + et)
  c.bezierCurveTo(-41, -60 + et, -30, -52, -20, -40)
  c.closePath()
}

function drawSparklingEye(c: Ctx, ex: number, ey: number, eyeColor: string, expr: FaceExpr, blink: boolean, wScale = 1) {
  if (expr === 'happy') {
    // 被撸开心弯弯笑眼 ^ ^
    curve(c, ex - 9 * wScale, ey + 2, ex, ey - 9, ex + 9 * wScale, ey + 2, '#F4E5CE', 4.6)
    curve(c, ex - 9 * wScale, ey + 2, ex, ey - 9, ex + 9 * wScale, ey + 2, ink, 3)
    return
  }
  if (expr === 'sleepy') {
    // 安心打盹弯弯眯眼 ︶ ︶
    curve(c, ex - 8.5 * wScale, ey - 1, ex, ey + 7, ex + 8.5 * wScale, ey - 1, '#F4E5CE', 4.4)
    curve(c, ex - 8.5 * wScale, ey - 1, ex, ey + 7, ex + 8.5 * wScale, ey - 1, ink, 2.7)
    return
  }
  if (blink) {
    curve(c, ex - 8.5 * wScale, ey + 1, ex, ey - 6, ex + 8.5 * wScale, ey + 1, '#F4E5CE', 4.2)
    curve(c, ex - 8.5 * wScale, ey + 1, ex, ey - 6, ex + 8.5 * wScale, ey + 1, ink, 2.7)
    return
  }
  // 水灵灵超大亮眼：奶油柔边 + 暖深眼眶 + 鲜明品种虹膜 + 下缘柔光 + 深瞳 + 左上大高光 + 右下副高光
  oval(c, ex, ey, 11 * wScale, 12.2, '#F5E7D2')
  oval(c, ex, ey, 9.5 * wScale, 10.8, '#3E3331')
  oval(c, ex, ey + .6, 8 * wScale, 9.2, eyeColor)
  // 下虹膜透亮月牙反光
  oval(c, ex, ey + 4.4, 5.4 * wScale, 3.2, 'rgba(255,252,235,.46)')
  // 水润深瞳孔
  oval(c, ex, ey - .1, 5 * wScale, 6.8, '#322928')
  // 左上大主高光 + 右下小副高光（双眼完全同向对称）
  oval(c, ex - 3.1 * wScale, ey - 3.8, 3.1 * wScale, 3.3, '#FFFFFF')
  oval(c, ex + 2.7 * wScale, ey + 3, 1.45 * wScale, 1.45, '#FFFDF5')
}

function drawMochiHead(
  c: Ctx,
  profile: Profile,
  x: number,
  y: number,
  scale: number,
  now: number,
  expr: FaceExpr,
  turn = 0,
  earTilt = 0
) {
  const { id, coat, patch, eye } = profile
  c.save(); c.translate(x, y); c.scale(scale, scale); c.lineJoin = 'round'; c.lineCap = 'round'

  // 1) 圆润头轮廓 + 柔和搪瓷渐变毛色
  mochiHeadPath(c, earTilt)
  const headBottom = id === 'tuxedo' ? '#433E46' : profile.tint
  finish(c, enamel(c, -52, 98, coat, headBottom), 2.3)

  // 2) 五大品种鲜明面部花色（严格裁剪在圆脸内）
  c.save(); mochiHeadPath(c, earTilt); c.clip()
  const fx = turn * 18 // 3/4 微转脸时花色与五官同步轻移
  if (id === 'siamese') {
    oval(c, fx * .9, 5, 39, 28, patch)
    for (const side of [-1, 1]) oval(c, side * 42, -46, 20, 26, patch)
  } else if (id === 'ragdoll') {
    oval(c, -36 + fx * .4, -38, 33, 42, patch)
    oval(c, 36 + fx * .4, -38, 33, 42, patch)
    // 标志性倒 V 奶白面罩
    c.beginPath(); c.moveTo(fx, -14); c.lineTo(fx - 36, 44); c.lineTo(fx + 36, 44); c.closePath()
    c.fillStyle = coat; c.fill()
  } else if (id === 'calico') {
    oval(c, -38 + fx * .3, -38, 34, 34, patch)
    oval(c, 38 + fx * .3, -38, 33, 33, '#544C52')
    oval(c, -48, 12, 18, 14, 'rgba(206,137,89,.52)')
  } else if (id === 'orange') {
    // 经典大橘额头虎斑 M 纹 + 双颊软萌小斑纹
    for (const side of [-1, 1]) {
      curve(c, fx + side * 12, -46, fx + side * 11, -34, fx + side * 6, -27, patch, 4.8)
      curve(c, side * 55, 2, side * 46, 6, side * 38, 6, patch, 3.8)
      curve(c, side * 54, 13, side * 46, 16, side * 40, 15, patch, 3.1)
    }
    curve(c, fx, -47, fx, -36, fx, -29, patch, 4.5)
    oval(c, fx, 24, 28, 18, cream)
  } else if (id === 'silver') {
    // 银渐层额头浅灰小虎斑 + 烟灰耳尖与柔软面颊
    for (const side of [-1, 1]) {
      curve(c, fx + side * 12, -45, fx + side * 10, -34, fx + side * 6, -28, 'rgba(128,136,145,.55)', 3.6)
      oval(c, side * 42, -47, 15, 18, patch)
    }
    curve(c, fx, -46, fx, -36, fx, -30, 'rgba(128,136,145,.55)', 3.4)
    oval(c, fx, 22, 30, 19, '#F7F8FA')
  } else {
    // 奶牛猫对称倒 V 雪白口鼻下巴
    c.beginPath(); c.moveTo(fx - 35, 42); c.bezierCurveTo(fx - 31, 12, fx - 8, 14, fx, -14)
    c.bezierCurveTo(fx + 8, 14, fx + 31, 12, fx + 35, 42); c.closePath()
    c.fillStyle = cream; c.fill()
  }
  // 头顶柔和日光高光，增强毛茸茸立体感
  oval(c, -10 + fx * .3, -29, 20, 8, 'rgba(255,254,245,.20)')
  c.restore()

  // 3) 暖粉柔软内耳 + 耳毛小高光
  for (const side of [-1, 1]) {
    c.save(); c.scale(side, 1)
    c.beginPath()
    c.moveTo(27, -37)
    c.quadraticCurveTo(37, -51 + earTilt * 5, 41, -48 + earTilt * 5)
    c.quadraticCurveTo(44, -40 + earTilt * 4, 41, -26)
    c.closePath(); c.fillStyle = pinkInner; c.fill()
    curve(c, 30, -36, 36, -40 + earTilt * 3, 39, -44 + earTilt * 4, pinkLight, 1.7)
    c.restore()
  }

  // 4) 柔和蜜桃腮红 + 精致小胡须
  const blushR = expr === 'happy' || expr === 'sleepy' ? 10.5 : 8.2
  const blushH = expr === 'happy' || expr === 'sleepy' ? 5.6 : 4.2
  const blushAlpha = expr === 'happy' || expr === 'sleepy' ? '.58' : '.44'
  const blushColor = `rgba(242,146,142,${blushAlpha})`
  oval(c, fx - 33, 14, blushR, blushH, blushColor)
  oval(c, fx + 33 * (1 - Math.abs(turn) * .35), 14, blushR * (1 - Math.abs(turn) * .18), blushH, blushColor)

  const whisker = id === 'tuxedo' ? '#DDD0C4' : '#9E7F70'
  for (let i = 0; i < 2; i++) {
    curve(c, fx - 35, 13 + i * 5, fx - 49, 11 + i * 6, fx - 59, 9 + i * 8, whisker, 1.25)
    curve(c, fx + 35, 13 + i * 5, fx + 49, 11 + i * 6, fx + 59, 9 + i * 8, whisker, 1.25)
  }

  // 5) 水灵灵大眼睛（3/4 微侧视时两眼依然圆大对称超萌！）
  const blink = now % 4100 < 145
  const ey = 0
  const leftEx = fx - 21.5
  const rightEx = fx + 21.5 * (1 - Math.abs(turn) * .18)
  drawSparklingEye(c, leftEx, ey, eye, expr, blink, 1)
  drawSparklingEye(c, rightEx, ey, eye, expr, blink, 1 - Math.abs(turn) * .1)

  // 6) 软糯奶油小肉嘴包 + 粉嫩迷你三角鼻 + ω 甜笑小嘴
  oval(c, fx - 7, 15.5, 9.5, 6.8, cream)
  oval(c, fx + 7, 15.5, 9.5, 6.8, cream)
  c.beginPath()
  c.moveTo(fx - 4.8, 10)
  c.quadraticCurveTo(fx, 7.6, fx + 4.8, 10)
  c.quadraticCurveTo(fx, 16.2, fx - 4.8, 10)
  finish(c, nosePink, 1.1)
  oval(c, fx - 1.2, 10.6, 1.2, .8, '#FFE5E4')

  if (expr === 'eat') {
    oval(c, fx, 19.5, 5.2, 2.8 + 2.3 * Math.abs(Math.sin(now / 70)), '#AE6669')
    oval(c, fx, 21.2, 3.2, 1.4, '#E89698')
  }
  curve(c, fx, 14.5, fx - 1.5, 21.5, fx - 7.5, 19.2, ink, 1.7)
  curve(c, fx, 14.5, fx + 1.5, 21.5, fx + 7.5, 19.2, ink, 1.7)

  c.restore()
}

export function catFace(
  c: Ctx,
  profile: Profile,
  x: number,
  y: number,
  scale: number,
  now: number,
  motion?: CatMotion,
  exprOverride?: 'happy' | 'sleepy' | 'sparkle'
) {
  const sprite = getCatSprite(profile.id)
  if (sprite) {
    const col = exprOverride === 'happy' || motion === 'pet' || motion === 'eat'
      ? 0
      : exprOverride === 'sleepy'
        ? 1
        : 2
    const size = 128 * scale
    c.save()
    c.translate(x, y)
    drawSpriteCell(c, sprite, col, 2, -size / 2, -size / 2, size, size)
    c.restore()
    return
  }
  const expr: FaceExpr = exprOverride === 'sleepy'
    ? 'sleepy'
    : exprOverride === 'happy' || motion === 'pet'
      ? 'happy'
      : motion === 'eat'
        ? 'eat'
        : 'normal'
  drawMochiHead(c, profile, x, y, scale, now, expr, 0, 0)
}

export interface BodyPose {
  face: number
  stride: number
  squash: number
  lift: number
  mode?: QuadrupedMode
  stridePhase?: number
  hopPhase?: number
  play?: number
}

export function isQuadrupedPose(motion?: CatMotion, roam?: BodyPose): boolean {
  return !motion && (
    roam?.mode === 'walk' ||
    roam?.mode === 'hop' ||
    roam?.mode === 'jump' ||
    roam?.mode === 'selfPlay' ||
    roam?.mode === 'climb'
  )
}

function isLoafPose(motion?: CatMotion, roam?: BodyPose): boolean {
  return !motion && (roam?.mode === 'perch' || roam?.mode === 'nap')
}

// 绘制和命中共用身体变换；扑球、蹦跳或跳上窗台时触区精确跟随猫身。
export function catBodyPose(now: number, motion?: CatMotion, age = 0, roam?: BodyPose) {
  const wave = Math.sin(Math.min(1, Math.max(0, age / 1050)) * Math.PI)
  const bounce = motion === 'play' ? 22 : motion === 'equip' ? 17 : motion === 'pet' ? 13 : 0
  const breath = Math.sin(now / (roam?.mode === 'nap' ? 1120 : 830)) * (roam?.mode === 'nap' ? .022 : .017)
  const squash = roam?.squash ?? 0
  const quad = isQuadrupedPose(motion, roam)
  const faceSign = quad ? (roam?.face ?? 1) : 1
  const sx = faceSign * (1 - breath * .35 + squash)
  return {
    dx: motion === 'play' ? wave * 14 : 0,
    lift: wave * bounce + (roam?.lift ?? 0),
    sx,
    sy: 1 + breath - squash,
    quad
  }
}

export function hitTestCat(dx: number, dy: number, quad: boolean): boolean {
  if (quad) {
    // 3/4 软萌团子走跳姿态：圆嘟嘟大头与云朵身躯紧密合一，触控区跟手不跑偏。
    const head = ((dx - 12) / 56) ** 2 + ((dy + 22) / 52) ** 2 <= 1
    const torso = ((dx + 6) / 56) ** 2 + ((dy - 18) / 48) ** 2 <= 1
    return head || torso
  }
  const head = (dx / 60) ** 2 + ((dy + 24) / 58) ** 2 <= 1
  const torso = (dx / 50) ** 2 + ((dy - 24) / 44) ** 2 <= 1
  return head || torso
}

function pawColor(profile: Profile, far = false): string {
  if (profile.id === 'siamese') return far ? '#5C443D' : profile.patch
  if (profile.id === 'silver') return far ? '#61666E' : profile.patch
  if (profile.id === 'tuxedo') return far ? '#ECE3D3' : cream
  if (profile.id === 'orange') return far ? '#F3E5CE' : cream
  return far ? '#EFE2CE' : cream
}

function drawPawNub(
  c: Ctx,
  x: number,
  y: number,
  rx: number,
  ry: number,
  angle: number,
  fill: string,
  showPad = false,
  far = false
) {
  // 短萌肉肉小爪爪（彻底告别细长棍子腿！）
  c.save(); c.translate(x, y); c.rotate(angle)
  c.beginPath()
  c.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2)
  finish(c, fill, far ? 1.8 : 2.0)
  if (showPad) {
    // 腾空或抬爪时露出粉嫩小肉垫
    oval(c, 1.5, 1, rx * .36, ry * .38, pinkInner)
    oval(c, -2.2, -2.5, 1.8, 1.5, pinkInner)
    oval(c, 1.5, -3.4, 1.8, 1.5, pinkInner)
    oval(c, 5, -2.1, 1.7, 1.4, pinkInner)
  } else if (!far) {
    curve(c, -2.2, 1.4, -2.8, 3.6, -2, 5.2, '#BAA292', 1.1)
    curve(c, 2.4, 1.4, 2, 3.6, 2.8, 5.2, '#BAA292', 1.1)
  }
  c.restore()
}

function drawFluffyTail(
  c: Ctx,
  profile: Profile,
  sx: number, sy: number,
  c1x: number, c1y: number,
  c2x: number, c2y: number,
  ex: number, ey: number,
  width = 14
) {
  const fill = profile.id === 'tuxedo' ? profile.coat : profile.patch
  c.save()
  for (const [color, w] of [[ink, width + 4], [fill, width]] as const) {
    c.beginPath(); c.moveTo(sx, sy); c.bezierCurveTo(c1x, c1y, c2x, c2y, ex, ey)
    c.strokeStyle = color; c.lineWidth = w; c.stroke()
  }
  if (profile.id === 'orange') {
    const mx1 = (sx + c1x + c2x) / 3, my1 = (sy + c1y + c2y) / 3
    const mx2 = (c1x + c2x + ex) / 3, my2 = (c1y + c2y + ey) / 3
    curve(c, mx1 - 3, my1 - 3, mx1, my1, mx1 + 3, my1 + 3, '#A26030', 2.6)
    curve(c, mx2 - 3, my2 - 2, mx2, my2, mx2 + 3, my2 + 2, '#A26030', 2.4)
  } else if (profile.id === 'calico') {
    oval(c, ex, ey, width * .38, width * .38, '#544C52')
  } else if (profile.id === 'tuxedo') {
    oval(c, ex, ey, width * .34, width * .34, cream)
  } else if (profile.id === 'ragdoll') {
    oval(c, ex, ey, width * .36, width * .36, cream)
  }
  c.restore()
}

function drawMochiCape(c: Ctx, flutter: number, x = -2, y = 12, scaleX = 1, scaleY = 1) {
  c.save(); c.translate(x, y); c.scale(scaleX, scaleY)
  c.beginPath()
  c.moveTo(18, -8)
  c.quadraticCurveTo(-4, -14, -32, -4 - flutter * 6)
  c.bezierCurveTo(-42, 10, -34, 27 - flutter * 4, -16, 30 - flutter * 2)
  c.quadraticCurveTo(4, 32, 22, 15)
  finish(c, '#CD7278', 1.9)
  for (const [sx, sy] of [[-21, 9], [-8, 5], [5, 13], [-14, 20], [11, 4]]) {
    oval(c, sx, sy - flutter * 2, 1.5, 2.3, '#FFE3AB')
  }
  // 草莓绿叶领口贴合猫脖颈
  curve(c, 13, -8, 19, 2, 22, 14, '#83A37B', 5)
  oval(c, 16, -4, 4.4, 2.5, '#6F9068')
  oval(c, 20, 4, 4.4, 2.5, '#6F9068')
  c.restore()
}

function drawTorsoMarkings(c: Ctx, profile: Profile, mode: 'move' | 'loaf' | 'sit') {
  if (profile.id === 'orange') {
    if (mode === 'move') {
      for (let i = 0; i < 3; i++) {
        const sx = -24 + i * 14
        curve(c, sx, -4, sx - 2, 8, sx + 2, 19, profile.patch, 4.2 - i * .3)
      }
      oval(c, 0, 44, 28, 13, cream)
    } else if (mode === 'loaf') {
      for (const side of [-1, 1]) {
        curve(c, side * 36, 18, side * 26, 24, side * 19, 24, profile.patch, 4)
        curve(c, side * 40, 32, side * 29, 36, side * 22, 35, profile.patch, 3.6)
      }
      oval(c, 0, 42, 24, 18, cream)
    } else {
      for (let i = 0; i < 3; i++) curve(c, -42, 16 + i * 10, -32, 22 + i * 10, -23, 21 + i * 10, profile.patch, 3.8 - i * .4)
    }
  } else if (profile.id === 'calico') {
    if (mode === 'move') {
      oval(c, -20, 12, 20, 16, profile.patch)
      oval(c, 6, 8, 16, 14, '#544C52')
      oval(c, -34, 34, 15, 13, '#544C52')
    } else {
      oval(c, -36, 26, 19, 22, profile.patch)
      oval(c, 36, 40, 16, 17, '#544C52')
    }
  } else if (profile.id === 'ragdoll') {
    if (mode === 'move') {
      oval(c, -14, 11, 24, 14, 'rgba(169,148,142,.40)')
      oval(c, 16, 30, 18, 16, cream)
    } else {
      oval(c, -34, 32, 12, 18, 'rgba(169,148,142,.38)')
      oval(c, 34, 36, 12, 18, 'rgba(169,148,142,.38)')
    }
  } else if (profile.id === 'tuxedo') {
    if (mode === 'move') {
      oval(c, 22, 31, 15, 16, cream)
      oval(c, -2, 46, 26, 9, cream)
    } else {
      oval(c, 0, 30, 22, 27, cream)
    }
  } else if (profile.id === 'siamese') {
    oval(c, mode === 'move' ? -26 : 0, mode === 'move' ? 22 : 34, 20, 16, 'rgba(112,85,77,.16)')
  } else if (profile.id === 'silver') {
    oval(c, mode === 'move' ? -22 : 0, mode === 'move' ? 18 : 30, 24, 18, 'rgba(128,136,145,.18)')
  }
}

// ── 姿态一：3/4 软糯团子跑跳 / 扑球 / 跃上家具（零棍子腿！） ──
function drawMochiMoveCat(c: Ctx, profile: Profile, equipped: Cat['equipped'], now: number, roam: BodyPose) {
  const mode = roam.mode!
  const phase = roam.stridePhase ?? 0
  const hop = roam.hopPhase ?? 0
  const play = roam.play ?? 0
  const nearPaw = pawColor(profile, false)
  const farPaw = pawColor(profile, true)

  let bodyPitch = 0, bodyDy = 0, stretchX = 1, stretchY = 1
  let headX = 14, headY = -20, headTilt = 0, earTilt = 0
  let tailLift = 0, tailWag = Math.sin(now / 360 + phase * .35) * 9

  // 四只短萌肉肉小爪爪贴合在团子肚皮下沿（y ≈ 53~56）
  let nf = { x: 16, y: 55, a: -.06, pad: false }
  let ff = { x: 26, y: 52, a: .04, pad: false }
  let nh = { x: -24, y: 55, a: .08, pad: false }
  let fh = { x: -13, y: 52, a: -.04, pad: false }

  if (mode === 'walk') {
    // 轻快有弹性的「哒哒哒」小碎步交替颠跳（hop-trot）+ 团子身 Q 弹微挤压
    const pA = phase, pB = phase + Math.PI
    const bounce = Math.abs(Math.sin(phase))
    bodyDy = -bounce * 4.5
    bodyPitch = Math.sin(phase * 2) * .045
    stretchX = 1 + (bounce - .5) * .04
    stretchY = 1 - (bounce - .5) * .05
    headY = -20 - bounce * 2.5
    headTilt = Math.sin(phase) * .05

    const trot = (ph: number, bx: number, by: number, front: boolean) => {
      const swing = Math.sin(ph) * 8.5
      const lift = Math.max(0, Math.cos(ph)) * 8.2
      return {
        x: bx + swing,
        y: by - lift,
        a: (front ? -.18 : .18) * Math.max(0, Math.cos(ph)),
        pad: lift > 5.2
      }
    }
    nf = trot(pA, 15, 55, true)
    fh = trot(pA + .2, -13, 52, false)
    ff = trot(pB, 25, 52, true)
    nh = trot(pB + .2, -24, 55, false)
  } else if (mode === 'hop' || mode === 'jump') {
    // 蓄力微蹲 -> 腾空拉出软糯弧线（前爪并拢轻探、后爪小肉垫向后蹬出）-> 麻薯落地缓冲
    if (hop < .14) {
      const t = Math.sin((hop / .14) * Math.PI)
      bodyDy = 6.5 * t
      bodyPitch = -.08 * t
      stretchX = 1 + .09 * t; stretchY = 1 - .11 * t
      headY = -16 + 5 * t; headTilt = -.08 * t; earTilt = .45 * t
      nf = { x: 18, y: 56, a: 0, pad: false }
      ff = { x: 27, y: 53, a: 0, pad: false }
      nh = { x: -26, y: 56, a: 0, pad: false }
      fh = { x: -16, y: 53, a: 0, pad: false }
      tailLift = -5 * t
    } else if (hop < .78) {
      const u = (hop - .14) / .64
      const arc = Math.sin(u * Math.PI)
      bodyPitch = -.26 * (1 - u) + .18 * u
      stretchX = 1 + .11 * arc; stretchY = 1 - .07 * arc
      headX = 17 + 4 * arc; headY = -22 - 4 * arc
      headTilt = -.12 * (1 - u) + .09 * u
      // 前爪并拢向前轻探、后爪向后蹬出露出粉嫩小肉垫！
      nf = { x: 26 + 12 * arc, y: 46 - 9 * arc, a: -.38 * arc, pad: true }
      ff = { x: 33 + 10 * arc, y: 43 - 8 * arc, a: -.32 * arc, pad: false }
      nh = { x: -32 - 11 * arc, y: 50 - 5 * arc, a: .48 * arc, pad: true }
      fh = { x: -22 - 9 * arc, y: 47 - 4 * arc, a: .42 * arc, pad: false }
      tailLift = 15 * arc; tailWag = Math.sin(u * Math.PI * 2) * 11
    } else {
      const l = (hop - .78) / .22
      const cushion = Math.sin(l * Math.PI)
      bodyDy = 6 * cushion
      bodyPitch = .08 * cushion
      stretchX = 1 + .10 * cushion; stretchY = 1 - .11 * cushion
      headY = -17 + 4 * cushion; headTilt = .06 * cushion
      nf = { x: 19 + 3 * (1 - l), y: 56, a: 0, pad: false }
      ff = { x: 27 + 2 * (1 - l), y: 53, a: 0, pad: false }
      nh = { x: -25 - 3 * (1 - l), y: 55 - 3 * (1 - l), a: .12 * (1 - l), pad: false }
      fh = { x: -15 - 2 * (1 - l), y: 52 - 3 * (1 - l), a: .1 * (1 - l), pad: false }
      tailLift = 4 * (1 - l)
    }
  } else {
    // selfPlay：圆滚滚团子前俯扑球/扑蝴蝶，小前爪欢快拍打！
    bodyPitch = .14 + .05 * play
    bodyDy = 5
    stretchX = 1 + .04 * play; stretchY = 1 - .04 * play
    headX = 16 + 3 * play; headY = -14 + 2 * play; headTilt = .10 - .06 * play
    nh = { x: -27, y: 56, a: .06, pad: false }
    fh = { x: -16, y: 53, a: 0, pad: false }
    ff = { x: 24, y: 54, a: -.06, pad: false }
    nf = { x: 24 + play * 18, y: 44 - play * 15, a: -.55 * play, pad: play > .35 }
    tailLift = 11; tailWag = Math.sin(now / 150) * 15
  }

  c.save()
  c.translate(0, bodyDy)
  c.scale(stretchX, stretchY)

  // 1) 远侧两只短萌肉肉小爪爪
  drawPawNub(c, fh.x, fh.y, 10.2, 7.2, fh.a, farPaw, fh.pad, true)
  drawPawNub(c, ff.x, ff.y, 10.2, 7.2, ff.a, farPaw, ff.pad, true)

  // 2) 毛茸茸高翘摇摆尾巴
  drawFluffyTail(
    c, profile,
    -35, 22,
    -58, 16 - tailLift * .45 + tailWag * .28,
    -56 - tailLift * .4, -14 - tailLift * .45 + tailWag * .55,
    -64 + tailWag * .85, -24 - tailLift * .55 + Math.abs(tailWag) * .12,
    13.5
  )

  // 3) 软糯云朵/大福团子躯干（与大圆脸无缝衔接）
  c.save()
  c.translate(-4, 24); c.rotate(bodyPitch); c.translate(4, -24)
  const torsoPath = () => {
    c.beginPath()
    c.moveTo(-34, 8)
    c.bezierCurveTo(-20, -6, 14, -6, 28, 6)
    c.bezierCurveTo(42, 18, 42, 42, 24, 51)
    c.bezierCurveTo(8, 57, -24, 57, -37, 47)
    c.bezierCurveTo(-48, 37, -47, 18, -34, 8)
    c.closePath()
  }
  torsoPath()
  finish(c, enamel(c, -4, 62, profile.coat, profile.id === 'tuxedo' ? '#403C44' : profile.tint), 2.2)

  c.save(); torsoPath(); c.clip()
  drawTorsoMarkings(c, profile, 'move')
  c.restore()

  // 柔和肚皮弧线
  curve(c, -14, 48, 2, 51, 18, 47, 'rgba(124,94,78,.24)', 1.2)

  // 4) 草莓披风自然披在团子圆背上
  if (equipped.cape) {
    const flutter = mode === 'hop' || mode === 'jump'
      ? Math.sin(Math.min(1, hop) * Math.PI)
      : mode === 'walk' ? Math.abs(Math.sin(phase)) * .32 : play * .36
    drawMochiCape(c, flutter, -4, 15, 1.04, 1.04)
  }
  c.restore()

  // 5) 近侧两只短萌肉肉小爪爪
  drawPawNub(c, nh.x, nh.y, 11.2, 7.8, nh.a, nearPaw, nh.pad, false)
  drawPawNub(c, nf.x, nf.y, 11.2, 7.8, nf.a, nearPaw, nf.pad, false)

  // 6) 颈部配饰紧贴圆下巴
  if (equipped.neck) {
    c.save()
    c.translate(headX + 4, headY + 38)
    c.rotate(.08 + headTilt * .45)
    itemArt(c, equipped.neck, 0, 0, .86)
    c.restore()
  }

  // 7) 3/4 可爱微侧圆脸（随时展现水灵灵大眼睛与圆嘟嘟腮帮！）
  c.save()
  c.translate(headX, headY)
  c.rotate(headTilt)
  drawMochiHead(c, profile, 0, 0, .94, now, 'normal', .18, earTilt)
  // 8) 帽子贴合头顶
  if (equipped.hat) itemArt(c, equipped.hat, 0, -45, 1.32)
  c.restore()

  c.restore()
}

// ── 姿态二：高台趴窝 / 打盹 / 吊篮「揣手手面包猫 (Cat Loaf)」 ──
function drawMochiLoafCat(c: Ctx, profile: Profile, equipped: Cat['equipped'], now: number, roam: BodyPose) {
  const napping = roam.mode === 'nap'
  const sway = Math.sin(now / (napping ? 920 : 620)) * (napping ? 5 : 9)
  const headBob = Math.sin(now / (napping ? 1120 : 860)) * 1.4
  const headTilt = napping ? Math.sin(now / 1600) * .035 : Math.sin(now / 1200) * .055
  const paw = pawColor(profile, false)

  // 1) 绕身或轻垂摇曳的毛绒尾巴
  drawFluffyTail(
    c, profile,
    36, 52,
    62, 58 + sway * .25,
    66 + sway * .7, 36 + sway * .4,
    56 + sway, 24 + sway * .35,
    13.5
  )

  // 2) 圆润饱满的面包团子身体（低重心贴稳窗台 / 猫爬架 / 吊篮）
  const loafPath = () => {
    c.beginPath()
    c.moveTo(-36, 4)
    c.bezierCurveTo(-52, 18, -54, 52, -36, 59)
    c.bezierCurveTo(-18, 64, 18, 64, 36, 59)
    c.bezierCurveTo(54, 52, 52, 18, 36, 4)
    c.bezierCurveTo(18, -4, -18, -4, -36, 4)
    c.closePath()
  }
  loafPath()
  finish(c, enamel(c, -2, 66, profile.coat, profile.id === 'tuxedo' ? '#403C44' : profile.tint), 2.3)

  c.save(); loafPath(); c.clip()
  drawTorsoMarkings(c, profile, 'loaf')
  c.restore()

  // 柔软胸毛与圆滚滚臀弧线
  oval(c, 0, 34, 24, 22, cream)
  for (const side of [-1, 1]) {
    curve(c, side * 32, 36, side * 38, 42, side * 34, 49, 'rgba(124,94,78,.34)', 1.3)
  }

  // 披风在面包猫身上温柔披挂
  if (equipped.cape) itemArt(c, equipped.cape, 0, 22, 2.05)

  // 3) 标志性「揣手手」：两只圆润小白爪内收揣在胸口下！
  for (const side of [-1, 1]) {
    c.save(); c.translate(side * 16, 54); c.rotate(side * -.14)
    c.beginPath(); c.ellipse(0, 0, 12.5, 7.6, 0, 0, Math.PI * 2)
    finish(c, paw, 1.9)
    curve(c, -side * 3, 1, -side * 5, 3, -side * 4, 4.8, '#BAA292', 1)
    c.restore()
  }

  // 4) 大而圆润的团子猫脸微微歪头卖萌 / 安心眯眼微笑
  c.save()
  c.translate(0, -18 + headBob)
  c.rotate(headTilt)
  drawMochiHead(c, profile, 0, 0, 1.0, now, napping ? 'sleepy' : 'normal', 0, napping ? .18 : 0)
  if (equipped.hat) itemArt(c, equipped.hat, 0, -47, 1.38)
  c.restore()

  if (equipped.neck) itemArt(c, equipped.neck, 0, 20 + headBob * .5, .92)
}

// ── 姿态三：正面软萌大福坐姿（静止、被撸、吃播、试衣特写、领养预览） ──
function drawMochiSitCat(
  c: Ctx,
  profile: Profile,
  equipped: Cat['equipped'],
  now: number,
  motion: CatMotion | undefined,
  wave: number,
  stride: number
) {
  const sway = Math.sin(now / 540) * 8
  const paw = pawColor(profile, false)

  // 1) 蓬松大尾巴轻摆
  drawFluffyTail(c, profile, 32, 52, 68, 64, 74 + sway, 26, 62 + sway, 16, 14)

  // 2) 圆润梨形大福坐姿躯干（与大头形成 56% 黄金软萌头身比）
  const sitPath = () => {
    c.beginPath()
    c.moveTo(-29, 0)
    c.bezierCurveTo(-45, 16, -52, 46, -37, 57)
    c.bezierCurveTo(-22, 66, 22, 66, 37, 57)
    c.bezierCurveTo(52, 46, 45, 16, 29, 0)
    c.closePath()
  }
  sitPath()
  finish(c, enamel(c, 0, 66, profile.coat, profile.id === 'tuxedo' ? '#403C44' : profile.tint), 2.3)

  c.save(); sitPath(); c.clip()
  drawTorsoMarkings(c, profile, 'sit')
  c.restore()

  // 奶油软肚肚与大腿绒毛弯线
  oval(c, 0, 30, 22, 26, cream)
  for (const side of [-1, 1]) {
    curve(c, side * 10, 27, side * 7, 32, side * 4, 31, '#DDC8B1', 1)
    curve(c, side * 30, 38, side * 35, 42, side * 34, 48, 'rgba(124,94,78,.36)', 1.3)
  }

  if (equipped.cape) itemArt(c, equipped.cape, 0, 21, 2.08)

  // 3) 短萌肉肉小前爪（逗猫时欢快举爪拍拍！）
  for (const side of [-1, 1]) {
    const lifted = motion === 'play' && side === 1
    const px = side * 19 + side * stride * 2.5
    const py = 56 - Math.max(0, side * stride) * 5 - (lifted ? wave * 20 : 0)
    drawPawNub(c, px, py, 13, 8.2, lifted ? -.35 * wave : 0, paw, lifted && wave > .45, false)
  }

  // 4) 黄金大头软萌正脸 + 颈饰 + 帽子
  const headY = -24
  catFace(c, profile, 0, headY, 1.02, now, motion)
  if (equipped.neck) itemArt(c, equipped.neck, 0, 16, .93)
  if (equipped.hat) itemArt(c, equipped.hat, 0, headY - 48, 1.4)
}

function drawSpriteCatBody(
  c: Ctx,
  sprite: HTMLImageElement,
  equipped: Cat['equipped'],
  now: number,
  motion: CatMotion | undefined,
  wave: number,
  quad: boolean,
  loaf: boolean,
  roam?: BodyPose
) {
  const mode = roam?.mode
  const phase = roam?.stridePhase ?? 0
  const hop = roam?.hopPhase ?? 0
  const play = roam?.play ?? 0
  const napping = mode === 'nap'
  // 4×3 精灵图集：第 0 行 [sit, stand, back, jump]；第 1 行 [walk0, walk1, walk2, walk3] 四帧真实迈步！
  let col = quad ? 1 : 0
  let row = 0
  let dy = 0
  let tilt = 0
  let sx = 1
  let sy = 1

  if (quad && roam) {
    if (mode === 'walk' || mode === 'climb') {
      // 步态帧严格跟随 stridePhase 切换，保证四肢迈步与水平/爬梯位移同步零滑步！
      row = 1
      col = ((Math.floor(phase / (Math.PI * 0.5)) % 4) + 4) % 4
      const bounce = Math.abs(Math.sin(phase))
      dy = -bounce * (mode === 'climb' ? 5.5 : 3.2)
      tilt = Math.sin(phase) * (mode === 'climb' ? 0.06 : 0.03) + (mode === 'climb' ? -0.10 : 0)
      sx = 1 + (bounce - 0.5) * 0.03
      sy = 1 - (bounce - 0.5) * 0.03
    } else if (mode === 'hop' || mode === 'jump') {
      if (hop < 0.14) {
        const u = Math.sin((hop / 0.14) * Math.PI)
        row = 0; col = 1
        dy = 5 * u; sx = 1 + 0.08 * u; sy = 1 - 0.1 * u; tilt = -0.05 * u
      } else if (hop < 0.78) {
        const u = (hop - 0.14) / 0.64
        const arc = Math.sin(u * Math.PI)
        row = 0; col = 3 // 腾空舒展跳跃帧
        tilt = -0.14 * (1 - u) + 0.10 * u
        sx = 1 + 0.06 * arc; sy = 1 - 0.04 * arc
      } else {
        const l = (hop - 0.78) / 0.22
        const cushion = Math.sin(l * Math.PI)
        row = 0; col = 1
        dy = 5 * cushion; sx = 1 + 0.09 * cushion; sy = 1 - 0.1 * cushion
      }
    } else if (mode === 'selfPlay') {
      row = play > 0.35 ? 0 : 1
      col = play > 0.35 ? 3 : 0
      dy = 3 - play * 4
      tilt = 0.06 + 0.05 * play
      sx = 1 + 0.04 * play; sy = 1 - 0.04 * play
    }
  } else if (loaf) {
    const wagRate = napping ? 760 : 440
    const wag = Math.floor(now / wagRate) % 2 === 1
    row = wag ? 2 : 0; col = wag ? 3 : 0
    dy = napping ? 6 : 3
    sx = napping ? 1.07 : 1.03
    sy = napping ? 0.89 : 0.94
    tilt = Math.sin(now / (napping ? 1400 : 1050)) * 0.03
  } else if (motion === 'eat') {
    const wag = Math.floor(now / 240) % 2 === 1
    row = wag ? 2 : 0; col = wag ? 3 : 0
    const chew = Math.abs(Math.sin(now / 85))
    sx = 1 + chew * 0.05; sy = 1 - chew * 0.05
    tilt = Math.sin(now / 120) * 0.04
  } else if (motion === 'pet') {
    const wag = Math.floor(now / 210) % 2 === 1
    row = wag ? 2 : 0; col = wag ? 3 : 0
    sx = 1 + wave * 0.06; sy = 1 - wave * 0.04
    tilt = Math.sin(now / 150) * 0.05 * wave
  } else if (motion === 'play') {
    const wag = Math.floor(now / 200) % 2 === 1
    row = wag ? 2 : 0; col = wag ? 3 : 0
    tilt = -0.08 * wave
  } else {
    // 静止坐姿也轻轻摇摆小尾巴，活泼灵动（now=0 时落回 (0,0) 保持确定性）
    const wag = Math.floor(now / 420) % 2 === 1
    row = wag ? 2 : 0; col = wag ? 3 : 0
  }

  c.save()
  c.translate(0, 62 + dy)
  c.rotate(tilt)
  c.scale(sx, sy)
  c.translate(0, -62)

  // 披风画在猫背侧，贴合精灵体态。
  if (equipped.cape) {
    if (quad) {
      const flutter = mode === 'hop' || mode === 'jump'
        ? Math.sin(Math.min(1, hop) * Math.PI)
        : Math.abs(Math.sin(phase)) * 0.35
      drawMochiCape(c, flutter, -6, 18, 0.96, 0.94)
    } else {
      itemArt(c, equipped.cape, 0, 26, 1.92)
    }
  }

  const size = 156
  drawSpriteCell(c, sprite, col, row, -size / 2, 69 - size, size, size)

  if (equipped.neck) {
    c.save()
    c.translate(quad ? 14 : 0, quad ? 16 : 16)
    c.rotate(quad ? 0.08 : 0)
    itemArt(c, equipped.neck, 0, 0, quad ? 0.78 : 0.86)
    c.restore()
  }
  if (equipped.hat) {
    c.save()
    c.translate(quad ? 21 : 0, quad ? -60 : -65)
    c.rotate(quad ? 0.06 : 0)
    itemArt(c, equipped.hat, 0, 0, quad ? 1.12 : 1.24)
    c.restore()
  }
  c.restore()
}

export function drawCat(
  c: Ctx,
  profile: Profile,
  equipped: Cat['equipped'],
  x: number,
  y: number,
  scale: number,
  now: number,
  motion?: CatMotion,
  age = 0,
  item = '',
  roam?: BodyPose
) {
  const p = Math.min(1, Math.max(0, age / 1050)), wave = Math.sin(p * Math.PI)
  if (p >= 1) motion = undefined
  const quad = isQuadrupedPose(motion, roam)
  const loaf = isLoafPose(motion, roam)
  const sprite = getCatSprite(profile.id)

  c.save(); c.translate(x, y); c.scale(scale, scale); c.lineJoin = 'round'; c.lineCap = 'round'

  const lift = roam?.lift ?? 0
  const shadowScale = Math.max(.48, 1 - lift / 85)
  const shadowRx = quad ? 54 : loaf ? 52 : 52
  oval(c, 0, 63, shadowRx * shadowScale, 8.2 * shadowScale, 'rgba(110,75,57,' + (.16 * shadowScale) + ')')

  // 软垫仅在地面正面坐姿时垫于身下，行走、蹦跳或高台趴窝时不漂浮错位。
  if (equipped.mat && !quad && !loaf) {
    c.save(); c.scale(1, .57); itemArt(c, equipped.mat, 0, 109, 3.15); c.restore()
  }

  // 以脚掌基线 y=62 为呼吸与 Q 弹形变支点；食物和玩具留在房间坐标里。
  c.save()
  const body = catBodyPose(now, motion, age, roam), stride = roam?.stride ?? 0
  c.translate(body.dx, 62 - body.lift)
  c.scale(body.sx, body.sy); c.translate(0, -62)

  if (sprite) {
    drawSpriteCatBody(c, sprite, equipped, now, motion, wave, quad, loaf, roam)
  } else if (quad && roam) {
    drawMochiMoveCat(c, profile, equipped, now, roam)
  } else if (loaf && roam) {
    drawMochiLoafCat(c, profile, equipped, now, roam)
  } else {
    drawMochiSitCat(c, profile, equipped, now, motion, wave, stride)
  }
  c.restore()

  if (motion === 'eat' && p < .78) {
    const fly = Math.min(1, p / .7)
    itemArt(c, item, 58 * (1 - fly), 39 - 52 * fly - 18 * Math.sin(fly * Math.PI), .9 - .45 * fly)
  } else if (motion === 'play') {
    const tx = 67 - 55 * wave, ty = item === '毛线球' ? 51 - 6 * wave : 5 + 12 * Math.sin(p * 8)
    c.save(); c.translate(tx, ty); c.rotate(Math.sin(p * 9) * .6); itemArt(c, item, 0, 0); c.restore()
  }
  c.restore()
}
