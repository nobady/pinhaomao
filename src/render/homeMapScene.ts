import { affectionProgress } from '../core/catCare'
import { canCheckIn, checkInRewards } from '../core/checkIn'
import { todayKey } from '../core/douyinGrowth'
import { formatHeartCountdown, MAX_HEARTS } from '../core/stamina'
import type { Level, Point, Save } from '../core/types'
import { breeds } from '../data/cats'
import { levels } from '../data/levels'
import { catFace } from './catArt'
import { box, heart, icon, inside, label, oval, sparkle, type Ctx, type Rect } from './drawUtils'
import { enamel, raised } from './storybook'
import { macaron } from './theme'

type Panel = 'stamina' | 'welfare' | 'checkIn' | 'notice'
const navigation = ['album', 'map', 'home'] as const

// 顶栏严格避让抖音右上角胶囊（右端 <= 254），顺序：音符钮 -> 精力(爱心) -> 金钱(小鱼干)。
const sound: Rect = { x: 12, y: 13, w: 38, h: 38 }
const stamina: Rect = { x: 56, y: 14, w: 114, h: 36 }
const coinsPill: Rect = { x: 176, y: 14, w: 78, h: 36 }

// 树枝猫爬架滚动视口与关卡节点几何参数（第 1 关在最底部，向上攀升至第 100 关）。
export const MAP_VIEW_TOP = 62
export const MAP_NAV_H = 64
const STEP_Y = 148
const CARD_W = 148
const CARD_H = 126
const BOTTOM_PAD = 36
const TOP_PAD = 96

const pages = (count: number) => Math.ceil(levels.length / count)
const pager = (next: boolean, h: number): Rect => ({ x: next ? 242 : 66, y: h - 111, w: 82, h: 34 })
const fastPager = (next: boolean, h: number): Rect => ({ x: next ? 330 : 14, y: h - 111, w: 46, h: 34 })
const tab = (cats: boolean): Rect => ({ x: cats ? 198 : 25, y: 66, w: 166, h: 39 })
const catRow = (i: number, h: number): Rect => {
  const gap = Math.min(91, (h - 185) / 5)
  return { x: 22, y: 120 + i * gap, w: 346, h: gap - 8 }
}
const albumCard = (i: number, h: number): Rect => {
  const step = (h - 245) / 3
  return { x: 20 + (i % 2) * 179, y: 119 + Math.floor(i / 2) * step, w: 170, h: step - 13 }
}
const locatePillRect = (h: number): Rect => ({ x: 278, y: h - 108, w: 100, h: 34 })

function innerHighlight(c: Ctx, r: Rect, radius: number, inset = 3) {
  box(c, r.x + inset, r.y + inset, r.w - inset * 2, r.h - inset * 2, Math.max(2, radius - inset), '', 'rgba(255,255,255,.68)', 1.2)
}

function macaronButton(c: Ctx, r: Rect, title: string, active = true, tone: 'mint' | 'peach' | 'sky' | 'taro' = 'mint') {
  const palette = {
    mint: { top: macaron.mintLight, bottom: macaron.mint, rim: '#76AC78', ink: '#2F5239' },
    peach: { top: macaron.lemonLight, bottom: macaron.peach, rim: '#D98F82', ink: macaron.ink },
    sky: { top: macaron.skyLight, bottom: macaron.sky, rim: '#70A3C9', ink: '#2C4962' },
    taro: { top: macaron.taroLight, bottom: macaron.taro, rim: '#A584B8', ink: macaron.ink }
  }[tone]
  raised(
    c,
    r,
    13,
    active ? palette.top : '#EFE8F1',
    active ? palette.bottom : '#DFD5E3',
    active ? palette.rim : '#B7A9BF',
    2.5
  )
  innerHighlight(c, r, 13, 3)
  label(c, title, r.x + r.w / 2, r.y + r.h / 2, 15, active ? palette.ink : '#8F7F96', true, 'center', r.w - 12)
}

function drawBloom(c: Ctx, x: number, y: number, r: number, color: string, alpha: number) {
  c.save()
  c.globalAlpha = alpha
  const g = c.createRadialGradient(x, y, r * 0.08, x, y, r)
  g.addColorStop(0, color)
  g.addColorStop(1, 'rgba(255,255,255,0)')
  c.fillStyle = g
  c.beginPath()
  c.arc(x, y, r, 0, Math.PI * 2)
  c.fill()
  c.restore()
}

function drawMacaronSky(c: Ctx, bounds: Rect, h: number, now: number, scrollY: number) {
  const { x, y, w, h: bh } = bounds
  const g = c.createLinearGradient(0, 0, 0, h)
  g.addColorStop(0, '#DCECF9')
  g.addColorStop(0.28, '#EFE3F6')
  g.addColorStop(0.64, '#FFF7F2')
  g.addColorStop(1, '#E4F4DC')
  c.fillStyle = g
  c.fillRect(x, y, w, bh)

  // 随攀爬高度轻柔视差漂移的水彩光斑。
  const shift = (scrollY * 0.14) % 420
  drawBloom(c, 58, 120 + shift * 0.45, 160, macaron.sky, 0.34)
  drawBloom(c, 338, 220 + ((shift * 0.65) % 260), 155, macaron.taro, 0.28)
  drawBloom(c, 92, h * 0.56 - shift * 0.2, 165, macaron.peachLight, 0.46)
  drawBloom(c, 310, h * 0.78 - shift * 0.15, 175, macaron.mint, 0.36)
  drawBloom(c, 195, h * 0.36, 145, macaron.lemonLight, 0.32)

  // 柔和星光点缀与淡雅水彩猫爪印。
  for (let i = 0; i < 10; i++) {
    const px = ((i * 89 + 24) % 362) + 14 + 4 * Math.sin(now / 2600 + i)
    const py = ((i * 79 + 68 + scrollY * 0.18) % Math.max(200, h - 110)) + 52
    oval(c, px, py, 3.2 + (i % 2), 3.2 + (i % 2), 'rgba(255,255,255,.46)')
    sparkle(c, px, py, 2.6 + (i % 3), i % 3 === 0 ? macaron.starGold : 'rgba(255,255,255,.88)')
  }
  for (let i = 0; i < 7; i++) {
    const px = 28 + ((i * 127) % 336)
    const py = 96 + ((i * 113 + scrollY * 0.22) % Math.max(240, h - 180))
    c.save()
    c.translate(px, py)
    c.rotate(i % 2 === 0 ? -0.22 : 0.24)
    icon(c, 'paw', 0, 0, 22, 'rgba(182,146,174,.11)')
    c.restore()
  }
}

function drawLeaf(c: Ctx, x: number, y: number, angle: number, size: number, light = false) {
  c.save()
  c.translate(x, y)
  c.rotate(angle)
  c.beginPath()
  c.moveTo(0, 0)
  c.quadraticCurveTo(size * 0.55, -size * 0.52, size, 0)
  c.quadraticCurveTo(size * 0.55, size * 0.52, 0, 0)
  c.closePath()
  c.fillStyle = light ? '#CBEBB7' : '#A9DC9B'
  c.fill()
  c.strokeStyle = '#7BB075'
  c.lineWidth = 1.1
  c.stroke()
  c.beginPath()
  c.moveTo(2, 0)
  c.lineTo(size * 0.78, 0)
  c.strokeStyle = 'rgba(255,255,255,.55)'
  c.lineWidth = 0.9
  c.stroke()
  c.restore()
}

function drawBlossom(c: Ctx, x: number, y: number, r: number, color: string) {
  c.save()
  c.translate(x, y)
  for (let i = 0; i < 5; i++) {
    const a = (i * Math.PI * 2) / 5
    oval(c, Math.cos(a) * r * 0.72, Math.sin(a) * r * 0.72, r * 0.52, r * 0.52, color)
  }
  oval(c, 0, 0, r * 0.36, r * 0.36, macaron.starGold)
  c.restore()
}

function thumbnail(c: Ctx, img: HTMLImageElement | undefined, r: Rect, radius = 9) {
  c.save()
  box(c, r.x, r.y, r.w, r.h, radius, '#F3E7EE')
  c.clip()
  if (!img) {
    icon(c, 'paw', r.x + r.w / 2, r.y + r.h / 2, 24, '#CDB8C6')
    c.restore()
    return
  }
  // 缩略图取中心画幅，赏析另按原始宽高完整装裱。
  const scale = Math.max(r.w / img.width, r.h / img.height)
  const sw = r.w / scale
  const sh = r.h / scale
  c.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, r.x, r.y, r.w, r.h)
  c.restore()
}

function trunkCenterX(worldHeight: number) {
  return 195 + Math.sin(worldHeight / 185) * 14
}

export class HomeMapScene {
  section: 'map' | 'album' = 'map'
  albumPage = 1
  cats = false
  artwork?: Level
  panel?: Panel
  message = ''
  pendingLevel?: number

  // 树枝猫爬架连续竖向滚动状态（scrollY = 0 对应第 1 关在最底部，增大 scrollY 向上攀升至第 100 关）。
  scrollY = 0
  viewportH = 844
  private velocity = 0
  private lastStepAt = 0
  private smoothTarget?: { from: number; to: number; start: number; duration: number }
  private userScrolled = false

  constructor(readonly save: Save) {
    this.locate(save.unlockedLevel, this.viewportH)
  }

  private viewBottom(h: number) {
    return h - MAP_NAV_H
  }

  maxScroll(h = this.viewportH): number {
    const viewH = Math.max(120, this.viewBottom(h) - MAP_VIEW_TOP)
    return Math.max(0, (levels.length - 1) * STEP_Y + BOTTOM_PAD + CARD_H + TOP_PAD - viewH)
  }

  private clampScroll(value: number, h = this.viewportH): number {
    return Math.max(0, Math.min(this.maxScroll(h), value))
  }

  levelCardY(index: number, h = this.viewportH): number {
    return this.viewBottom(h) - BOTTOM_PAD - CARD_H - index * STEP_Y + this.scrollY
  }

  levelCardRect(index: number, h = this.viewportH): Rect {
    return { x: index % 2 === 0 ? 22 : 220, y: this.levelCardY(index, h), w: CARD_W, h: CARD_H }
  }

  targetScrollFor(levelId: number, h = this.viewportH): number {
    const i = Math.max(0, Math.min(levels.length - 1, levelId - 1))
    const viewH = Math.max(120, this.viewBottom(h) - MAP_VIEW_TOP)
    const desiredY = MAP_VIEW_TOP + (viewH - CARD_H) * 0.54
    const baseCardY = this.viewBottom(h) - BOTTOM_PAD - CARD_H - i * STEP_Y
    return this.clampScroll(desiredY - baseCardY, h)
  }

  setViewport(h: number) {
    if (h === this.viewportH) return
    this.viewportH = h
    if (!this.userScrolled) {
      this.locate(this.save.unlockedLevel, h)
    } else {
      this.scrollY = this.clampScroll(this.scrollY, h)
    }
  }

  locate(id: number, h = this.viewportH) {
    this.viewportH = h
    this.velocity = 0
    this.lastStepAt = 0
    this.smoothTarget = undefined
    this.userScrolled = false
    this.scrollY = this.targetScrollFor(id, h)
  }

  stopScroll() {
    this.velocity = 0
    this.lastStepAt = 0
    this.smoothTarget = undefined
  }

  scrollBy(dy: number, h = this.viewportH) {
    this.viewportH = h
    this.userScrolled = true
    this.velocity = 0
    this.lastStepAt = 0
    this.smoothTarget = undefined
    this.scrollY = this.clampScroll(this.scrollY + dy, h)
  }

  fling(velocity: number) {
    if (Math.abs(velocity) < 60) {
      this.velocity = 0
      return
    }
    this.userScrolled = true
    this.smoothTarget = undefined
    this.velocity = Math.max(-2200, Math.min(2200, velocity))
    this.lastStepAt = 0
  }

  scrollToLevel(id: number, h = this.viewportH, now = Date.now()) {
    this.viewportH = h
    this.velocity = 0
    this.lastStepAt = 0
    const to = this.targetScrollFor(id, h)
    if (Math.abs(to - this.scrollY) < 1) {
      this.scrollY = to
      this.smoothTarget = undefined
      return
    }
    this.smoothTarget = { from: this.scrollY, to, start: now, duration: 380 }
  }

  get isScrolling(): boolean {
    return Math.abs(this.velocity) >= 12 || this.smoothTarget !== undefined
  }

  stepScroll(now: number, h = this.viewportH): boolean {
    this.viewportH = h
    const prev = this.scrollY
    if (this.smoothTarget) {
      const t = Math.max(0, Math.min(1, (now - this.smoothTarget.start) / this.smoothTarget.duration))
      const easeOut = 1 - (1 - t) ** 3
      this.scrollY = this.clampScroll(
        this.smoothTarget.from + (this.smoothTarget.to - this.smoothTarget.from) * easeOut,
        h
      )
      if (t >= 1) this.smoothTarget = undefined
      return Math.abs(this.scrollY - prev) > 0.05 || this.smoothTarget !== undefined
    }
    if (Math.abs(this.velocity) >= 12) {
      if (!this.lastStepAt) {
        this.lastStepAt = now
        return true
      }
      const dt = Math.min(0.06, Math.max(0, (now - this.lastStepAt) / 1000))
      this.lastStepAt = now
      const next = this.scrollY + this.velocity * dt
      const clamped = this.clampScroll(next, h)
      this.scrollY = clamped
      if (clamped !== next) {
        this.velocity = 0
      } else {
        this.velocity *= Math.exp(-dt * 5.8)
        if (Math.abs(this.velocity) < 12) this.velocity = 0
      }
      return Math.abs(this.scrollY - prev) > 0.05 || Math.abs(this.velocity) >= 12
    }
    return false
  }

  get mapPage(): number {
    const h = this.viewportH
    const midY = (MAP_VIEW_TOP + this.viewBottom(h)) / 2
    const rawIdx = Math.round((this.viewBottom(h) - BOTTOM_PAD - CARD_H / 2 + this.scrollY - midY) / STEP_Y)
    const levelId = Math.max(1, Math.min(levels.length, rawIdx + 1))
    return Math.max(1, Math.min(pages(4), Math.ceil(levelId / 4)))
  }

  get visibleLevels(): Level[] {
    if (this.section === 'album') {
      if (this.cats) return []
      const start = (this.albumPage - 1) * 6
      return levels.slice(start, start + 6)
    }
    // 按当前 scrollY 与视口高度动态计算可见区间及上下各 1 关预加载缓冲带（约 6–8 关）。
    const h = this.viewportH
    const topY = MAP_VIEW_TOP - STEP_Y
    const botY = this.viewBottom(h) + STEP_Y
    // 节点等距且编号向上递增，直接用首关中心反推区间，逐帧绘制无需扫描百关。
    const firstCenter = this.levelCardY(0, h) + CARD_H / 2
    const first = Math.max(0, Math.ceil((firstCenter - botY) / STEP_Y))
    const last = Math.floor((firstCenter - topY) / STEP_Y)
    return levels.slice(first, last + 1)
  }

  turn(delta: number) {
    if (this.section === 'album') {
      this.albumPage = Math.max(1, Math.min(pages(6), this.albumPage + delta))
    }
  }

  open(panel: Panel, message = '') {
    this.panel = panel
    this.message = message
  }

  close() {
    this.panel = undefined
    this.pendingLevel = undefined
    this.message = ''
  }

  private showLocatePill(h: number) {
    return this.section === 'map' && Math.abs(this.scrollY - this.targetScrollFor(this.save.unlockedLevel, h)) > 220
  }

  private shortcuts() {
    // 首页仅保留轻盈马卡龙「七日签到」与「福利礼包」，领养中心已移入猫窝、侧边栏礼已移除。
    return [
      { action: 'checkIn', title: '七日签到', x: 10, y: 70 },
      { action: 'welfare', title: '福利礼包', x: 322, y: 70 }
    ] as const
  }

  private panelButtons(h: number, now: number) {
    const buttons: { action: string; title: string; r: Rect; enabled: boolean; tone: 'mint' | 'peach' | 'sky' | 'taro' }[] = []
    const add = (action: string, title: string, y: number, enabled = true, tone: 'mint' | 'peach' | 'sky' | 'taro' = 'mint') =>
      buttons.push({ action, title, r: { x: 52, y: h / 2 + y, w: 286, h: 40 }, enabled, tone })
    const room = this.save.stamina.hearts < MAX_HEARTS
    const quota = this.save.daily.shopAdCount < 3
    if (this.panel === 'checkIn') {
      const ready = canCheckIn(this.save, todayKey(now))
      add('claim-checkIn', ready ? '领取今日奖励' : this.save.checkIn.claimedDays === 7 ? '七日奖励已领完' : '今日已领取', 76, ready, 'peach')
    } else if (this.panel === 'welfare') {
      add('shop-ad', '🎬 看广告领 +30 鱼干', 10, quota, 'peach')
      add('heart-ad', '🎬 看广告恢复 +1 爱心', 62, quota && room, 'mint')
    } else if (this.panel === 'stamina') {
      if (this.pendingLevel && this.save.stamina.hearts > 0) add('pending-start', '进入关卡', 68, true, 'peach')
      else add(this.pendingLevel ? 'entry-heart-ad' : 'heart-ad', '🎬 看广告恢复 +1 爱心', 68, room && (!!this.pendingLevel || quota), 'mint')
    } else {
      add('panel-close', '知道啦', 68, true, 'sky')
    }
    return buttons
  }

  actionAt(p: Point, h: number, now: number): string | undefined {
    this.viewportH = h
    if (this.panel) {
      if (inside(p, { x: 306, y: h / 2 - 146, w: 44, h: 44 })) return 'panel-close'
      return this.panelButtons(h, now).find(b => b.enabled && inside(p, b.r))?.action
    }
    if (this.artwork) return 'art-close'
    if (inside(p, sound)) return 'sound'
    if (inside(p, stamina)) return 'stamina'
    if (p.y >= h - MAP_NAV_H && p.y <= h && p.x >= 0 && p.x < 390) return navigation[Math.floor(p.x / 130)]

    const album = this.section === 'album'
    if (album) {
      if (inside(p, tab(false))) return 'art-tab'
      if (inside(p, tab(true))) return 'cat-tab'
      if (this.cats) {
        const i = breeds.findIndex((_, idx) => inside(p, catRow(idx, h)))
        return i < 0 ? undefined : 'breed-home-' + breeds[i].id
      }
      const page = this.albumPage
      const total = pages(6)
      if (inside(p, fastPager(false, h)) && page > 1) return 'page-prev-5'
      if (inside(p, pager(false, h)) && page > 1) return 'page-prev'
      if (inside(p, pager(true, h)) && page < total) return 'page-next'
      if (inside(p, fastPager(true, h)) && page < total) return 'page-next-5'
      const level = this.visibleLevels.find((_, i) => inside(p, albumCard(i, h)))
      if (level) return 'art-' + level.id
      return
    }

    // 地图模式：先检查悬浮快捷入口与定位胶囊，再在裁剪可视区内命中树枝关卡卡。
    const quick = this.shortcuts().find(q => inside(p, { x: q.x, y: q.y, w: 58, h: 54 }))
    if (quick) return quick.action
    if (this.showLocatePill(h) && inside(p, locatePillRect(h))) return 'locate-current'
    if (p.y < MAP_VIEW_TOP || p.y > this.viewBottom(h)) return
    for (const level of this.visibleLevels) {
      if (inside(p, this.levelCardRect(level.id - 1, h))) return 'level-' + level.id
    }
  }

  private drawTopHud(c: Ctx, now: number) {
    // 1) 左音符静音按钮（香芋马卡龙）
    raised(c, sound, 19, macaron.taroLight, macaron.taro, '#9E82B8', 2.5)
    innerHighlight(c, sound, 19, 2.5)
    icon(c, this.save.muted ? 'mute' : 'sound', 31, 32, 20, macaron.white)

    // 2) 精力/爱心胶囊在前（奶桃草莓马卡龙，x=56..170）
    raised(c, stamina, 18, macaron.peachLight, macaron.peach, '#DD978E', 2.5)
    innerHighlight(c, stamina, 18, 2.5)
    heart(c, stamina.x + 20, stamina.y + 19, 13.5, macaron.coral)
    label(c, String(this.save.stamina.hearts), stamina.x + 20, stamina.y + 18, 13.5, macaron.white, true, 'center')
    label(c, formatHeartCountdown(this.save.stamina, now), stamina.x + 73, stamina.y + 18.5, 13.5, macaron.ink, true, 'center', 72)

    // 3) 金钱/小鱼干胶囊在后（奶油柠檬马卡龙，x=176..254，严格避让抖音胶囊）
    raised(c, coinsPill, 18, macaron.lemonLight, macaron.lemon, '#D6B768', 2.5)
    innerHighlight(c, coinsPill, 18, 2.5)
    oval(c, coinsPill.x + 18, coinsPill.y + 18, 11.5, 11.5, '#F5C45D')
    icon(c, 'fish', coinsPill.x + 18, coinsPill.y + 18, 16, macaron.ink)
    label(c, String(this.save.coins), coinsPill.x + 51, coinsPill.y + 18.5, 14.5, macaron.ink, true, 'center', 44)
  }

  private drawTreeMap(c: Ctx, h: number, now: number, images: ReadonlyMap<string, HTMLImageElement>) {
    const viewBottom = this.viewBottom(h)
    const viewH = viewBottom - MAP_VIEW_TOP
    const baseY = viewBottom - BOTTOM_PAD + this.scrollY
    const groundY = baseY + 14
    const summitY = this.levelCardY(levels.length - 1, h) - 24

    // 严格裁剪在顶栏与底栏之间，滚动内容绝不遮挡顶栏 HUD 和底部导航栏。
    c.save()
    c.beginPath()
    c.rect(0, MAP_VIEW_TOP, 390, viewH)
    c.clip()

    // 1) 底部草地薄荷水彩小丘（随第 1 关树根一起滚动）
    if (groundY < viewBottom + 130) {
      c.save()
      c.beginPath()
      c.moveTo(-20, viewBottom + 80)
      c.lineTo(-20, groundY + 12)
      c.quadraticCurveTo(95, groundY - 26, 195, groundY - 8)
      c.quadraticCurveTo(300, groundY - 28, 410, groundY + 14)
      c.lineTo(410, viewBottom + 80)
      c.closePath()
      c.fillStyle = enamel(c, groundY - 26, 90, '#D7F0C7', '#BEE3B0')
      c.fill()
      c.strokeStyle = '#97C58D'
      c.lineWidth = 1.4
      c.stroke()

      c.beginPath()
      c.moveTo(-10, viewBottom + 80)
      c.lineTo(-10, groundY + 26)
      c.quadraticCurveTo(195, groundY - 4, 400, groundY + 26)
      c.lineTo(400, viewBottom + 80)
      c.closePath()
      c.fillStyle = '#E5F6DA'
      c.fill()
      // 草地小花
      drawBlossom(c, 58, groundY + 4, 5.5, macaron.peachLight)
      drawBlossom(c, 128, groundY + 12, 4.5, macaron.white)
      drawBlossom(c, 268, groundY + 10, 5, macaron.taroLight)
      drawBlossom(c, 338, groundY + 3, 5.5, macaron.lemonLight)
      c.restore()
    }

    // 2) 中央微曲水彩树干（仅绘制当前可视垂直段，百关零卡顿）
    const yStart = Math.max(summitY, MAP_VIEW_TOP - 70)
    const yEnd = Math.min(groundY + 26, viewBottom + 70)
    if (yEnd > yStart) {
      const leftPts: Point[] = []
      const rightPts: Point[] = []
      for (let sy = yStart; sy <= yEnd + 16; sy += 16) {
        const y = Math.min(sy, yEnd)
        const wh = baseY - y
        const cx = trunkCenterX(wh)
        const rootFlare = y > groundY - 46 ? ((y - (groundY - 46)) / 72) * 14 : 0
        const topTaper = y < summitY + 60 ? (1 - Math.max(0, y - summitY) / 60) * 4 : 0
        const halfW = 13.5 + rootFlare - topTaper
        leftPts.push({ x: cx - halfW, y })
        rightPts.push({ x: cx + halfW, y })
        if (y >= yEnd) break
      }
      if (leftPts.length >= 2) {
        c.beginPath()
        c.moveTo(leftPts[0].x, leftPts[0].y)
        for (let i = 1; i < leftPts.length; i++) c.lineTo(leftPts[i].x, leftPts[i].y)
        for (let i = rightPts.length - 1; i >= 0; i--) c.lineTo(rightPts[i].x, rightPts[i].y)
        c.closePath()
        const trunkGrad = c.createLinearGradient(170, 0, 224, 0)
        trunkGrad.addColorStop(0, '#E9CEAE')
        trunkGrad.addColorStop(0.45, '#D4AC85')
        trunkGrad.addColorStop(1, '#BC906C')
        c.fillStyle = trunkGrad
        c.fill()
        c.strokeStyle = '#9D7557'
        c.lineWidth = 1.6
        c.stroke()

        // 左侧暖奶高光丝带
        c.beginPath()
        c.moveTo(leftPts[0].x + 4, leftPts[0].y)
        for (let i = 1; i < leftPts.length; i++) c.lineTo(leftPts[i].x + 4, leftPts[i].y)
        c.strokeStyle = 'rgba(255,250,242,.42)'
        c.lineWidth = 3
        c.lineCap = 'round'
        c.stroke()

        // 树皮暖纹与浅米麻绳缠绕（猫爬架特征）
        const minWh = Math.max(0, baseY - yEnd)
        const maxWh = Math.max(0, baseY - yStart)
        const firstGrain = Math.floor(minWh / 56) * 56
        c.strokeStyle = 'rgba(138,97,68,.26)'
        c.lineWidth = 1.2
        for (let wh = firstGrain; wh <= maxWh; wh += 56) {
          const gy = baseY - wh
          const gx = trunkCenterX(wh)
          c.beginPath()
          c.moveTo(gx - 5 + ((wh / 56) % 2) * 4, gy - 10)
          c.quadraticCurveTo(gx + 3, gy, gx - 3, gy + 11)
          c.stroke()
        }
        const ropeStep = 296
        const firstRope = Math.max(105, Math.floor(minWh / ropeStep) * ropeStep + 105)
        for (let wh = firstRope; wh <= maxWh; wh += ropeStep) {
          const ry = baseY - wh
          if (ry < summitY + 26 || ry > groundY - 26) continue
          for (let k = -2; k <= 2; k++) {
            const bandY = ry + k * 5.2
            const bx = trunkCenterX(baseY - bandY)
            box(c, bx - 14.5, bandY - 2.3, 29, 4.6, 2.3, k % 2 === 0 ? '#F7EAD2' : '#EFE0C2', '#C9B18D', 0.9)
          }
        }
      }
    }

    // 3) 第 100 关顶端的树冠繁叶与金星
    if (summitY > MAP_VIEW_TOP - 130) {
      const tx = trunkCenterX(baseY - summitY)
      for (const [dx, dy, rx, ry, col] of [
        [-48, -6, 36, 24, '#C6E9B6'],
        [46, -4, 34, 24, '#BBE3AA'],
        [-18, -24, 42, 28, '#D6F2C9'],
        [20, -22, 38, 26, '#CBEBB8'],
        [0, -10, 44, 26, '#E2F6D6']
      ] as const) {
        oval(c, tx + dx, summitY + dy, rx, ry, col)
      }
      drawBlossom(c, tx - 30, summitY - 20, 6, macaron.peachLight)
      drawBlossom(c, tx + 28, summitY - 18, 5.5, macaron.taroLight)
      sparkle(c, tx, summitY - 38, 8, macaron.starGold)
    }

    // 4) 树枝跳台 + 嫩绿小叶 + 马卡龙关卡卡片
    for (const l of this.visibleLevels) {
      const i = l.id - 1
      const r = this.levelCardRect(i, h)
      if (r.y + r.h < MAP_VIEW_TOP - 40 || r.y > viewBottom + 40) continue

      const right = i % 2 === 1
      const shelfY = r.y + r.h - 2
      const tx = trunkCenterX(baseY - shelfY)
      const dir = right ? 1 : -1

      // 树枝主枝丫（实心水彩曲线枝条，零虚线）
      c.save()
      c.beginPath()
      c.moveTo(tx + dir * 6, shelfY + 20)
      c.quadraticCurveTo(tx + dir * 32, shelfY + 14, right ? r.x + 28 : r.x + r.w - 28, shelfY + 3)
      c.lineTo(right ? r.x + 48 : r.x + r.w - 48, shelfY + 3)
      c.quadraticCurveTo(tx + dir * 34, shelfY + 24, tx + dir * 8, shelfY + 32)
      c.closePath()
      c.fillStyle = '#CFA57F'
      c.fill()
      c.strokeStyle = '#9D7557'
      c.lineWidth = 1.3
      c.stroke()
      c.restore()

      // 猫爬架木质跳台托板
      const ledge: Rect = { x: r.x - 5, y: shelfY - 3, w: r.w + 10, h: 12 }
      raised(c, ledge, 6, '#EDD2B0', '#D1A882', '#9F7758', 2.5)
      innerHighlight(c, ledge, 6, 2)

      // 枝梢马卡龙小叶片与偶发小花
      const tipX = right ? ledge.x + ledge.w - 2 : ledge.x + 2
      drawLeaf(c, tipX, shelfY + 2, right ? -0.45 : Math.PI + 0.45, 16, false)
      drawLeaf(c, tipX, shelfY + 4, right ? 0.35 : Math.PI - 0.35, 13, true)
      if (i % 3 === 1) {
        drawBlossom(c, tx + dir * 18, shelfY + 12, 4.5, i % 2 === 0 ? macaron.peachLight : macaron.taroLight)
      }

      // 关卡卡片状态与绘制
      const done = this.save.completedLevels.includes(l.id)
      const current = !done && l.id === this.save.unlockedLevel
      const locked = l.id > this.save.unlockedLevel

      if (current) {
        c.save()
        c.shadowColor = 'rgba(238,108,97,.46)'
        c.shadowBlur = 12 + 5 * Math.sin(now / 420)
        box(c, r.x - 2, r.y - 2, r.w + 4, r.h + 4, 16, 'rgba(249,197,176,.55)')
        c.restore()
      }

      const topCol = current ? '#FFF1E8' : done ? '#FFFDFB' : '#F8F3FA'
      const botCol = current ? macaron.peach : done ? '#F9EEF2' : '#ECE4F1'
      const rimCol = current ? '#DF857B' : done ? '#CFAAB9' : '#C4B6CE'
      raised(c, r, 14, topCol, botCol, rimCol, 3)
      innerHighlight(c, r, 14, 2.5)

      const photo: Rect = { x: r.x + 6, y: r.y + 6, w: r.w - 12, h: r.h - 34 }
      thumbnail(c, images.get(l.image), photo, 9)
      if (locked) {
        box(c, photo.x, photo.y, photo.w, photo.h, 9, 'rgba(245,238,250,.58)')
      }

      // 底部标签：关卡N 胶囊 + 关名
      const base = r.y + r.h - 14
      const pillCol = current ? macaron.coral : done ? '#6DA97D' : '#9B89A8'
      box(c, r.x + 6, base - 9, 50, 18, 9, pillCol)
      label(c, '关卡' + l.id, r.x + 31, base + 0.5, 11, macaron.white, true, 'center', 44)
      label(c, l.name, r.x + r.w - 7, base + 0.5, 12.5, locked ? '#887A92' : macaron.ink, true, 'right', r.w - 66)

      // 状态徽标：已通关薄荷绿对勾 / 当前关萌猫头+标签 / 未解锁轻锁
      if (done) {
        oval(c, r.x + r.w - 14, r.y + 14, 12, 12, macaron.white)
        oval(c, r.x + r.w - 14, r.y + 14, 10, 10, '#72B582')
        icon(c, 'check', r.x + r.w - 14, r.y + 14, 14, macaron.white)
      } else if (current) {
        const badgeX = right ? r.x + r.w - 16 : r.x + 16
        catFace(c, breeds[0], badgeX, r.y - 2, 0.25, now)
        const tagX = right ? r.x + 8 : r.x + r.w - 46
        box(c, tagX, r.y + 8, 38, 17, 8.5, macaron.coral, macaron.white, 1.2)
        label(c, '当前', tagX + 19, r.y + 16.5, 10.5, macaron.white, true, 'center')
      } else if (locked) {
        oval(c, r.x + r.w - 16, r.y + 16, 11.5, 11.5, 'rgba(255,252,255,.90)')
        icon(c, 'lock', r.x + r.w - 16, r.y + 16, 15, '#9B87A8')
      }
    }

    c.restore()

    // 5) 轻量马卡龙悬浮快捷图标（仅保留「七日签到」与「福利礼包」）
    this.shortcuts().forEach(q => {
      const cx = q.x + 29
      const cy = q.y + 19
      const isCheckIn = q.action === 'checkIn'
      c.save()
      c.shadowColor = 'rgba(116,84,114,.20)'
      c.shadowBlur = 7
      c.shadowOffsetY = 2
      oval(c, cx, cy, 19.5, 19.5, macaron.white)
      c.restore()
      c.beginPath()
      c.arc(cx, cy, 17.5, 0, Math.PI * 2)
      c.fillStyle = enamel(c, cy - 17.5, 35, isCheckIn ? macaron.taroLight : macaron.lemonLight, isCheckIn ? macaron.peach : macaron.peach)
      c.fill()
      c.strokeStyle = isCheckIn ? '#B48EC2' : '#DF9B8A'
      c.lineWidth = 1.4
      c.stroke()

      if (isCheckIn) {
        box(c, cx - 10, cy - 10, 20, 20, 4, '#FFFDFB', '#9D7B9B', 1.2)
        box(c, cx - 10, cy - 10, 20, 6.5, 3, macaron.coralSoft)
        icon(c, 'check', cx, cy + 3, 14, '#5A9B6D')
      } else {
        box(c, cx - 10, cy - 4, 20, 14, 3, macaron.coralSoft, '#C4645B', 1.2)
        box(c, cx - 12, cy - 7.5, 24, 5.5, 2.5, macaron.coral)
        box(c, cx - 2, cy - 7.5, 4, 17.5, 1, macaron.lemonLight)
        oval(c, cx - 3.5, cy - 10, 4.2, 2.6, macaron.starGold)
        oval(c, cx + 3.5, cy - 10, 4.2, 2.6, macaron.starGold)
      }
      box(c, q.x, q.y + 33, 58, 19, 9.5, 'rgba(255,251,249,.94)', isCheckIn ? '#C9A8D2' : '#E3B0A2', 1.2)
      label(c, q.title, cx, q.y + 42.5, 11.5, macaron.ink, true, 'center', 54)
      if (isCheckIn && canCheckIn(this.save, todayKey(now))) {
        oval(c, cx + 14, cy - 13, 5, 5, macaron.white)
        oval(c, cx + 14, cy - 13, 3.6, 3.6, macaron.coral)
      }
    })

    // 6) 滑离当前最高解锁关时显示小巧可爱的「当前关」定位胶囊
    if (this.showLocatePill(h)) {
      const r = locatePillRect(h)
      const target = this.targetScrollFor(this.save.unlockedLevel, h)
      const arrow = target > this.scrollY ? '↑ ' : '↓ '
      raised(c, r, 17, macaron.lemonLight, macaron.peach, '#DA8F82', 2.5)
      innerHighlight(c, r, 17, 2.5)
      icon(c, 'paw', r.x + 17, r.y + r.h / 2, 13, macaron.coral)
      label(c, arrow + '当前关', r.x + 59, r.y + r.h / 2 + 0.5, 13, macaron.ink, true, 'center', 68)
    }
  }

  private drawAlbum(c: Ctx, h: number, now: number, images: ReadonlyMap<string, HTMLImageElement>) {
    macaronButton(c, tab(false), '画作图鉴', !this.cats, 'peach')
    macaronButton(c, tab(true), '猫咪图鉴', this.cats, 'taro')

    if (this.cats) {
      breeds.forEach((b, i) => {
        const r = catRow(i, h)
        const cy = r.y + r.h / 2
        const cat = this.save.cats.find(item => item.breed === b.id)
        raised(c, r, 15, '#FFFDFB', cat ? macaron.mintLight : macaron.peachLight, cat ? '#92BE9B' : '#DFB4BF', 2.5)
        innerHighlight(c, r, 15, 2.5)
        catFace(c, b, 62, cy, 0.38, now)
        label(c, b.title, 99, cy - 10, 17, macaron.ink, true)
        label(c, cat ? cat.name + ' · 亲密 Lv.' + affectionProgress(cat.affection).level : '尚未领养', 99, cy + 12, 13, macaron.inkSoft)
        label(c, cat ? '去猫窝 ›' : '去领养 ›', 338, cy, 14, cat ? '#457F59' : '#B95F66', true, 'right')
      })
      return
    }

    this.visibleLevels.forEach((l, i) => {
      const r = albumCard(i, h)
      const done = this.save.completedLevels.includes(l.id)
      const locked = !done
      raised(c, r, 13, '#FFFDFB', done ? '#FBEFF3' : '#EFE9F4', done ? '#D6B1C2' : '#C8BCD2', 2.5)
      innerHighlight(c, r, 13, 2.5)
      const photo: Rect = { x: r.x + 6, y: r.y + 6, w: r.w - 12, h: r.h - 34 }
      thumbnail(c, images.get(l.image), photo, 8)
      if (locked) box(c, photo.x, photo.y, photo.w, photo.h, 8, 'rgba(246,240,250,.60)')
      const base = r.y + r.h - 14
      box(c, r.x + 7, base - 9, 54, 18, 9, done ? '#6DA97D' : '#9B89A8')
      label(c, '关卡' + l.id, r.x + 34, base + 0.5, 11.5, macaron.white, true, 'center', 48)
      label(c, l.name, r.x + r.w - 8, base + 0.5, 13, locked ? '#887A92' : macaron.ink, true, 'right', r.w - 74)
      if (locked) {
        oval(c, r.x + r.w - 16, r.y + 16, 11.5, 11.5, 'rgba(255,252,255,.90)')
        icon(c, 'lock', r.x + r.w - 16, r.y + 16, 15, '#9B87A8')
      }
    })

    const page = this.albumPage
    const total = pages(6)
    macaronButton(c, fastPager(false, h), '«5', page > 1, 'sky')
    macaronButton(c, pager(false, h), '上一页', page > 1, 'sky')
    macaronButton(c, pager(true, h), '下一页', page < total, 'sky')
    macaronButton(c, fastPager(true, h), '5»', page < total, 'sky')
    label(c, page + ' / ' + total, 195, h - 94, 16, macaron.ink, true, 'center', 86)
  }

  private drawBottomNav(c: Ctx, h: number) {
    const navTop = h - MAP_NAV_H
    box(c, 0, navTop, 390, MAP_NAV_H + 2, 0, enamel(c, navTop, MAP_NAV_H, '#FFF8F6', '#F3E4EE'))
    c.fillStyle = '#E2C3D4'
    c.fillRect(0, navTop, 390, 1.4)
    c.fillStyle = 'rgba(255,255,255,.78)'
    c.fillRect(0, navTop + 1.4, 390, 1.2)

    navigation.forEach((name, i) => {
      const x = i * 130
      const active = name === this.section
      if (active) {
        const pill: Rect = { x: x + 10, y: navTop + 5, w: 110, h: 52 }
        raised(c, pill, 16, macaron.peachLight, macaron.taroLight, '#CDA6BC', 2)
        innerHighlight(c, pill, 16, 2.5)
      }
      const ink = active ? macaron.ink : '#8C7484'
      icon(c, (['picture', 'book', 'paw'] as const)[i], x + 65, h - 42, 22, active ? macaron.coral : ink)
      label(c, ['图鉴', '主页', '猫窝'][i], x + 65, h - 18, 15.5, ink, true, 'center')
    })
  }

  draw(c: Ctx, h: number, bounds: Rect, now: number, images: ReadonlyMap<string, HTMLImageElement>) {
    this.viewportH = h
    drawMacaronSky(c, bounds, h, now, this.section === 'map' ? this.scrollY : 0)

    if (this.section === 'album') {
      this.drawAlbum(c, h, now, images)
    } else {
      this.drawTreeMap(c, h, now, images)
    }

    this.drawTopHud(c, now)
    this.drawBottomNav(c, h)

    if (this.artwork) {
      const l = this.artwork
      const img = images.get(l.image)
      const bg = c.createLinearGradient(bounds.x, bounds.y, bounds.x, bounds.y + bounds.h)
      bg.addColorStop(0, '#FFF8F4')
      bg.addColorStop(0.5, macaron.peachLight)
      bg.addColorStop(1, macaron.taroLight)
      c.fillStyle = bg
      c.fillRect(bounds.x, bounds.y, bounds.w, bounds.h)
      label(c, l.name, 195, 34, 21, macaron.ink, true, 'center')
      if (img) {
        const scale = Math.min(340 / img.width, (h - 138) / img.height)
        const w = img.width * scale
        const height = img.height * scale
        const r = { x: (390 - w) / 2, y: (h - height) / 2, w, h: height }
        c.save()
        c.shadowColor = 'rgba(88,63,75,.28)'
        c.shadowBlur = 18
        c.shadowOffsetY = 7
        box(c, r.x, r.y, w, height, 12, '#FFFFFF')
        c.restore()
        c.save()
        box(c, r.x, r.y, w, height, 12, '')
        c.clip()
        c.drawImage(img, r.x, r.y, w, height)
        c.restore()
        box(c, r.x, r.y, w, height, 12, '', 'rgba(255,255,255,.72)', 1.4)
      }
      label(c, '轻点返回图鉴', 195, h - 30, 15, macaron.inkSoft, false, 'center')
    }
  }

  drawPanel(c: Ctx, h: number, bounds: Rect, now: number) {
    const y = h / 2
    const s = this.save
    const panel = this.panel
    c.fillStyle = 'rgba(76,56,88,.54)'
    c.fillRect(bounds.x, bounds.y, bounds.w, bounds.h)
    const cardRect: Rect = { x: 27, y: y - 148, w: 336, h: 300 }
    raised(c, cardRect, 22, '#FFF9F5', macaron.taroLight, '#C8A3BA', 5)
    innerHighlight(c, cardRect, 22, 4)

    const title =
      panel === 'checkIn'
        ? '七日签到'
        : panel === 'welfare'
          ? '福利礼包'
          : panel === 'notice'
            ? '小猫来信'
            : this.pendingLevel && !s.stamina.hearts
              ? '爱心不足'
              : '爱心补充'
    label(c, title, 195, y - 118, 23, macaron.ink, true, 'center')
    icon(c, 'close', 328, y - 124, 18, macaron.inkSoft)

    if (panel === 'checkIn') {
      checkInRewards.forEach((reward, i) => {
        const x = 49 + (i % 4) * 74
        const top = y - 87 + Math.floor(i / 4) * 61
        const claimed = i < s.checkIn.claimedDays
        box(c, x, top, 67, 52, 10, claimed ? macaron.mintLight : '#FFFDFB', claimed ? '#85B988' : '#DFC2D0', 1.2)
        label(c, (claimed ? '✓ ' : '') + '第' + (i + 1) + '天', x + 33, top + 15, 12, claimed ? '#3B6E4A' : macaron.inkSoft, true, 'center')
        label(c, reward.label, x + 33, top + 36, 13, macaron.ink, true, 'center')
      })
    } else if (panel === 'stamina') {
      heart(c, 195, y - 57, 23, macaron.coral)
      label(c, String(s.stamina.hearts), 195, y - 58, 19, macaron.white, true, 'center')
      label(c, '每 2 小时恢复 1 颗，上限 5 颗', 195, y - 13, 16, macaron.ink, true, 'center')
      label(c, '恢复计时 · ' + formatHeartCountdown(s.stamina, now), 195, y + 17, 15, macaron.inkSoft, false, 'center')
    } else if (panel === 'welfare') {
      label(c, '今日可领 ' + (3 - s.daily.shopAdCount) + ' / 3 次', 195, y - 59, 18, '#3B6E4A', true, 'center')
      label(c, '与猫窝小店共享每日次数', 195, y - 29, 14, macaron.inkSoft, false, 'center')
    }
    const message = this.message || (panel === 'stamina' && !this.pendingLevel && s.daily.shopAdCount >= 3 ? '今日广告次数已用完' : '')
    if (message) label(c, message, 195, panel === 'notice' ? y : y + (panel === 'welfare' ? 126 : 49), 15, macaron.ink, true, 'center', 294)
    this.panelButtons(h, now).forEach(b => macaronButton(c, b.r, b.title, b.enabled, b.tone))
  }
}
