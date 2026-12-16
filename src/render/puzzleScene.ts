import { canAdoptFree, currentCat } from '../core/catCare'
import { formatHeartCountdown, MAX_HEARTS } from '../core/stamina'
import { PuzzleEngine } from '../core/puzzleEngine'
import { key, type Level, type MergeEdge, type MoveResult, type Piece, type Point, type Save } from '../core/types'
import { breeds } from '../data/cats'
import { levels } from '../data/levels'
import { catFace } from './catArt'
import { box, enableCrispSampling, guideHand, heart, groupPath, icon, inside, kitten, label, oval, sparkle, spotlight, type Ctx, type Pose, type Rect } from './drawUtils'
import { enamel, raised, toolArt } from './storybook'
import { fillGradient, getTimeoutCatSprite, popupIcon, TIMEOUT_CAT_CELL } from './popupIcons'
import { cocoa, jelly, popupButton, popupText } from './popupStyle'
import { macaron, theme as t } from './theme'

export const WIN_CELEBRATION_MS = 700
export const EXTEND_TIME_MS = 60_000
export const MAX_EXTEND_ADS = 2

type Modal = 'original' | 'reward' | 'ad' | 'watching' | 'magnetAd' | 'magnetWatching' | 'hintIntro' | 'timeout' | 'settings' | 'quitConfirm'
interface Drag { group: Piece[]; start: Point; offset: Point; since: number }
interface Slide { group: Piece[]; offset: Point; lift: number }
interface Transition { slides: Slide[]; edges: MergeEdge[]; movedIds: Set<number>; start: number; duration: number }
interface Ripple { x: number; y: number; start: number; duration: number }
interface Shake { start: number; duration: number; amp: number }

const settingsButton = {x:10,y:16,w:36,h:36}
const restartButton = {x:80,y:486,w:230,h:46}
const rewardBack = {x:15,y:12,w:44,h:44}
const multiButton = {x:24,y:566,w:165,h:54}
const nextButton = {x:201,y:566,w:165,h:54}
const shareButton = {x:108,y:642,w:174,h:50}
const milestoneAdoptButton = {x:64,y:704,w:262,h:34}
const tools = [
  {action:'hint', title:'提示', top:'#E3F5D5', bottom:'#BCE3A0', rim:'#7FB36B', ink:'#35543A'},
  {action:'original', title:'原图', top:'#D4EBFA', bottom:'#A8D3F0', rim:'#6BA0C7', ink:'#2B4A63'},
  {action:'magnet', title:'磁铁', top:'#FFF7D6', bottom:'#F9C5B0', rim:'#D98E80', ink:'#583F4B'}
]
const primary = {x:64,y:549,w:262,h:46}
const close = {x:302,y:249,w:42,h:42}
const timeoutBack = {x:115,y:550,w:160,h:44}
const extendButton = {x:58,y:416,w:274,h:50}
const quitConfirmBtn = {x:56,y:454,w:278,h:48}
const quitCancelBtn = {x:56,y:514,w:278,h:48}
const quitCloseBtn = {x:302,y:249,w:44,h:44}
const settingsHearts = {x:24,y:116,w:126,h:34}
const settingsClose = {x:326,y:120,w:42,h:42}
const musicSwitch = {x:204,y:318,w:94,h:40}
const sfxSwitch = {x:204,y:398,w:94,h:40}
const settingsHomeBtn = {x:32,y:544,w:158,h:52}
const settingsRestartBtn = {x:200,y:544,w:158,h:52}
const settingsResumeBtn = {x:112,y:616,w:166,h:52}
const number = (v: number) => String(v).padStart(2,'0')
const zero = {x:0, y:0}
const progress = (elapsed: number, duration: number) => Math.max(0, Math.min(1, elapsed / duration))
// 端点速度归零，表情和水滴在静止与运动之间不会突然跳变。
const smoothStep = (p: number) => p * p * (3 - 2 * p)

function imageSize(img: HTMLImageElement | undefined): { w: number; h: number } | undefined {
  if (!img) return undefined
  const w = img.naturalWidth || img.width || 0
  const h = img.naturalHeight || img.height || 0
  return w > 0 && h > 0 ? { w, h } : undefined
}

// 拖起碎片弹性缩放弹出：0 -> +0.072 -> +0.045。
function liftPop(elapsed: number) {
  const p = progress(elapsed, 160)
  if (p < 0.55) return 0.072 * Math.sin((p / 0.55) * Math.PI * 0.5)
  const k = (p - 0.55) / 0.45
  return 0.072 - 0.027 * (0.5 - 0.5 * Math.cos(k * Math.PI))
}

// 合体新连体块 Q 弹果冻弹跳：1.0 -> 1.08 -> 0.97 -> 1.0。
function mergeJelly(p: number) {
  if (p <= 0 || p >= 1) return 0
  if (p < 0.34) return 0.08 * Math.sin((p / 0.34) * Math.PI * 0.5)
  if (p < 0.70) {
    const k = (p - 0.34) / 0.36
    return 0.08 - 0.11 * (0.5 - 0.5 * Math.cos(k * Math.PI))
  }
  const k = (p - 0.70) / 0.30
  return -0.03 * (0.5 + 0.5 * Math.cos(k * Math.PI))
}

// 通用弹簧进场（如贺卡 0.78 -> 1.03 -> 1.0、横幅 0.6 -> 1.07 -> 1.0）。
function springScale(p: number, start: number, peak: number) {
  if (p <= 0) return start
  if (p >= 1) return 1
  if (p < 0.58) {
    const k = p / 0.58
    return start + (peak - start) * Math.sin(k * Math.PI * 0.5)
  }
  const k = (p - 0.58) / 0.42
  return peak - (peak - 1) * (0.5 - 0.5 * Math.cos(k * Math.PI))
}

// 失败弹窗入场专用 ease-out-back（0.35s 从 0.8 回弹至 1.0）。
function easeOutBack(p: number): number {
  const t = Math.max(0, Math.min(1, p))
  const c1 = 1.70158
  const c3 = c1 + 1
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2)
}

// 10 枚粉色爱心碎裂粒子参数（确定性分布，轻量友好，仅播放一次不循环）。
const HEART_SHARDS: readonly { vx: number; vy: number; rot: number; spin: number; size: number; color: string }[] = [
  { vx: -78, vy: -96, rot: -0.4, spin: -5.2, size: 5.4, color: '#FF9EAA' },
  { vx: -36, vy: -124, rot: 0.3, spin: -4.1, size: 4.7, color: '#F36A7E' },
  { vx: 26, vy: -130, rot: -0.2, spin: 4.6, size: 5.0, color: '#FFB8C4' },
  { vx: 72, vy: -100, rot: 0.5, spin: 5.5, size: 5.2, color: '#F26477' },
  { vx: -96, vy: -38, rot: 0.9, spin: -6.2, size: 4.6, color: '#FFC5CE' },
  { vx: 94, vy: -42, rot: -0.8, spin: 6.0, size: 4.8, color: '#FF9EAA' },
  { vx: -62, vy: 18, rot: 0.2, spin: -4.8, size: 4.4, color: '#F47183' },
  { vx: 60, vy: 20, rot: -0.3, spin: 5.0, size: 4.4, color: '#FFB2BE' },
  { vx: -20, vy: -72, rot: 0.6, spin: -3.6, size: 4.0, color: '#FFD4DC' },
  { vx: 22, vy: -66, rot: -0.5, spin: 3.9, size: 4.1, color: '#F16679' }
]

export class PuzzleScene {
  readonly engine: PuzzleEngine
  board!: Pose
  height = 844
  selected?: Piece
  peekOriginal = false
  peekSince = 0
  private pending?: {piece: Piece; start: Point}
  image?: HTMLImageElement
  imageFailed = false
  drag?: Drag
  transition?: Transition
  modal?: Modal
  winTime?: number
  rewardOpenedAt?: number
  prize = 0
  multiClaimedAt?: number
  magnetAwarded = false
  remainingMs: number
  get remainingSec() { return Math.ceil(this.remainingMs/1000) }
  extraSnack?: string
  rewardNote = ''
  timeoutLoss = ''
  timeoutOpenedAt?: number
  timeoutHeartsBefore = MAX_HEARTS
  timeoutHeartsAfter = MAX_HEARTS
  timeoutHeartBroken = false
  extendAdsUsed = 0
  get canExtendByAd() { return this.extendAdsUsed < MAX_EXTEND_ADS }
  combo = 0
  private ripples: Ripple[] = []
  private shake?: Shake
  private readonly outlines = new WeakMap<Piece[], Point[]>()
  private demo?: {piece: Piece; target: Point}
  private demoStart?: number

  constructor(readonly level: Level, readonly save: Save) {
    this.remainingMs = level.timeLimitSec * 1000
    this.engine = new PuzzleEngine(level)
    if (this.showDragGuide) this.demo = this.findDemo()
    if (level.id===2 && !save.tutorials.hintIntroDone) this.modal='hintIntro'
    this.layout(this.height)
  }
  get showDragGuide() {
    return this.level.id===1 && !this.save.tutorials.puzzleDone && this.engine.steps===0 && !this.modal
  }
  private findDemo() {
    const pieces=this.engine.pieces
    // 开局全是单块。用原图邻居的实际位置反推落格，锚点留在原处即可立刻合体。
    for (const piece of pieces) for (const anchor of pieces) {
      const dx=piece.origX-anchor.origX, dy=piece.origY-anchor.origY
      if (Math.abs(dx)+Math.abs(dy)!==1) continue
      const target={x:anchor.curX+dx,y:anchor.curY+dy}
      const occupant=this.engine.pieceAt(target.x,target.y)
      if (occupant && occupant!==piece) return {piece,target}
    }
    // 若没有可用邻位，零边盘中至少有一块能直接换回原位。
    const piece=pieces.find(p=>p.origX!==p.curX || p.origY!==p.curY)!
    return {piece,target:{x:piece.origX,y:piece.origY}}
  }
  layout(height: number) {
    this.height = height
    // 顶栏下方留足呼吸空白（board.y=94），拼图区净高 height-196（844 下为 364×648），底栏上方再留 ~24px 舒适间距。
    const cellH=(height-196)/this.level.rows
    const width=Math.min(364, cellH*this.level.cols/1.30)
    this.board = {x:(390-width)/2, y:94, cellW:width/this.level.cols, cellH}
    this.pending = this.drag = this.selected = this.transition = undefined
    this.peekOriginal = false
    this.ripples = []
    this.shake = undefined
  }
  cancelGesture() {
    // 超时或切后台时丢弃尚未提交的手势，迟到的抬手不能改变棋盘。
    this.pending = this.drag = this.selected = undefined
  }
  startWin(now: number) {
    this.transition = undefined
    this.winTime = now
    this.rewardOpenedAt = undefined
    // 最后一块落位瞬间触发柔和庆祝微震。
    this.shake = { start: now, duration: 240, amp: 3.2 }
  }
  animating(now: number) {
    if (this.modal === 'reward' || this.modal === 'hintIntro' || this.modal === 'timeout' || (this.showDragGuide && this.image)) return true
    if (this.modal) return false
    return !!this.transition
      || (!!this.drag && now - this.drag.since < 180)
      || (this.peekOriginal && now - this.peekSince < 220)
      || this.winTime !== undefined
      || this.ripples.some(r => now < r.start + r.duration)
      || (!!this.shake && now < this.shake.start + this.shake.duration)
  }
  private toolRect(index: number): Rect {
    // 舒展底栏三按钮高 48px，与棋盘及屏底均留足舒适间距。
    return {x:15+index*122,y:this.height-72,w:116,h:48}
  }
  private cells(group: Piece[]) {
    let cells = this.outlines.get(group)
    if (!cells) {
      // 使用原图坐标缓存轮廓；整组拖动只改变画布平移，无需重建路径。
      cells = group.map(p => ({x:p.origX, y:p.origY}))
      this.outlines.set(group, cells)
    }
    return cells
  }
  press(p: Point, now: number) {
    if (!this.image || this.modal || this.winTime !== undefined || this.sliding(now)) return
    const {x,y,cellW,cellH} = this.board
    const piece = this.engine.pieceAt(Math.floor((p.x-x)/cellW), Math.floor((p.y-y)/cellH))
    if (piece) this.pending = {piece, start:p}
  }
  moveFinger(p: Point, now: number, threshold: number) {
    const pending = this.pending
    // 越过阈值即锁定为拖拽，回到起点也不会误当作第二次点选。
    if (pending && Math.hypot(p.x-pending.start.x,p.y-pending.start.y) >= threshold) {
      this.drag = {group:this.engine.groupOf(pending.piece.id)!, start:pending.start, offset:zero, since:now}
      this.pending = this.selected = this.transition = undefined
    }
    const d = this.drag
    if (!d) return
    // 连续位移跟手，整数落点另由引擎取整，两者共享整组合法边界。
    const {cols,rows} = this.level
    const min = this.engine.clampOffset(d.group,-cols,-rows), max = this.engine.clampOffset(d.group,cols,rows)
    const {cellW,cellH} = this.board
    d.offset = {x:Math.max(min.x*cellW, Math.min(max.x*cellW,p.x-d.start.x)),
      y:Math.max(min.y*cellH, Math.min(max.y*cellH,p.y-d.start.y))}
  }
  release(cancel: boolean): MoveResult | undefined {
    const target = this.pending?.piece
    this.pending = undefined
    if (this.drag) {
      const {group,offset} = this.drag
      return this.engine.moveGroup(group[0].id, cancel ? 0 : offset.x/this.board.cellW,
        cancel ? 0 : offset.y/this.board.cellH)
    }
    if (cancel || !target) return
    const anchor = this.selected
    if (!anchor) {
      this.selected = target
      return
    }
    this.selected = undefined
    // 保存实际点中的成员作为锚点；引擎按整组边界夹紧目标位移。
    if (!this.engine.groupOf(anchor.id)!.includes(target))
      return this.engine.moveGroup(anchor.id,target.curX-anchor.curX,target.curY-anchor.curY)
  }
  sliding(now: number) {
    return !!this.transition && now < this.transition.start + this.transition.duration
  }
  animate(result: MoveResult, now: number) {
    const drag = this.drag
    const moves = new Map(result.moves.map(m => [m.id,m]))
    const slides: Slide[] = []
    const heldLift = drag ? liftPop(now - drag.since) : 0
    for (const group of this.engine.groups) {
      const parts = new Map<string, Slide>()
      for (const p of group) {
        const m = moves.get(p.id), held = !!drag?.group.includes(p)
        const dx = m ? (m.from.x-m.to.x)*this.board.cellW : 0
        const dy = m ? (m.from.y-m.to.y)*this.board.cellH : 0
        // 新连体可能由不同方向飞来。按起点位移分批，原来连着且同行的格子保持无缝。
        const k = key(dx,dy) + (held ? 'held' : '')
        let slide = parts.get(k)
        if (!slide) {
          slide = {group:[], offset:{x:dx+(held?drag!.offset.x:0), y:dy+(held?drag!.offset.y:0)},
            lift:held ? heldLift : 0}
          parts.set(k,slide)
        }
        slide.group.push(p)
      }
      slides.push(...parts.values())
    }
    // 抬起的组最后绘制，补位的碎片从它下方滑过。
    slides.sort((a,b) => a.lift-b.lift)
    const movedIds = new Set(result.moves.map(m => m.id))
    const duration = result.moved ? 210 : 150
    this.transition = {slides, edges:result.newlyMergedEdges, movedIds, start:now, duration}
    this.drag = undefined

    if (!result.moved) return

    const {x, y, cellW, cellH} = this.board
    const mergedCount = result.newlyMergedEdges.length
    if (mergedCount > 0) {
      this.combo += 1
    } else {
      this.combo = 0
      // 落位暖白水波纹，优先定位于主移动块或落点中心。
      const focus = drag?.group.length ? drag.group : result.moves.slice(0, 1).map(m => this.engine.pieces[m.id])
      if (focus.length) {
        const rx = x + focus.reduce((s, p) => s + p.curX + 0.5, 0) * cellW / focus.length
        const ry = y + focus.reduce((s, p) => s + p.curY + 0.5, 0) * cellH / focus.length
        this.ripples.push({ x: rx, y: ry, start: now + 110, duration: 270 })
      }
    }
  }
  private get firstAdoption() { return this.level.id===1 && this.save.cats.length===0 }
  private get milestoneAdoption() { return !this.firstAdoption && canAdoptFree(this.save) }
  actionAt(p: Point): string | undefined {
    if (this.modal==='hintIntro') return 'dismiss-hint-intro'
    if (this.modal === 'original') return 'close'
    if (this.modal==='reward') {
      if (inside(p,rewardBack)) return 'reward-levels'
      // 与绘制共用短屏缩放和居中原点，按钮进场后即可命中。
      const scale=this.rewardScale
      const local={x:(p.x-195)/scale+195,y:(p.y-this.height/2)/scale+370}
      if (inside(local,nextButton)) return this.firstAdoption?'adoption':'next'
      if (inside(local,multiButton) && this.prize && this.multiClaimedAt===undefined) return 'multi'
      if (inside(local,shareButton)) return 'share'
      if (this.milestoneAdoption && inside(local,milestoneAdoptButton)) return 'adoption'
      return
    }
    // 弹窗在安全区垂直居中，命中与绘制使用相同的局部坐标。
    if (this.modal) p = {x:p.x,y:p.y-(this.height-844)/2}
    if (this.modal === 'watching' || this.modal === 'magnetWatching') return
    if (this.modal === 'settings') {
      if (inside(p,settingsClose) || inside(p,settingsResumeBtn)) return 'close'
      if (inside(p,settingsHearts)) return 'settings-stamina'
      if (inside(p,musicSwitch)) return 'toggle-music'
      if (inside(p,sfxSwitch)) return 'toggle-sfx'
      if (inside(p,settingsHomeBtn)) return 'settings-home'
      if (inside(p,settingsRestartBtn)) return 'settings-restart'
      return
    }
    if (this.modal === 'quitConfirm') {
      if (inside(p,quitCloseBtn) || inside(p,quitCancelBtn)) return 'quit-cancel'
      if (inside(p,quitConfirmBtn)) return 'quit-confirm'
      return
    }
    if (this.modal) {
      if ((this.modal === 'ad' || this.modal === 'magnetAd') && inside(p,close)) return 'close'
      if (this.modal==='timeout') {
        if (inside(p,restartButton)) return 'restart'
        if (inside(p,timeoutBack)) return 'levels'
        if (this.canExtendByAd && inside(p,extendButton)) return 'extend'
        return
      }
      if (inside(p,primary)) {
        return this.modal==='magnetAd' ? 'watch-magnet' : 'watch'
      }
      return
    }
    if (this.winTime !== undefined) return
    if (this.imageFailed && inside(p, this.boardRect())) return 'retry'
    if (inside(p,settingsButton)) return 'settings'
    if (this.showDragGuide) return
    return tools.find((_,i)=>inside(p,this.toolRect(i)))?.action
  }
  private boardRect(): Rect {
    const {x,y,cellW,cellH} = this.board
    return {x,y,w:cellW*this.level.cols,h:cellH*this.level.rows}
  }
  private boardShakeOffset(now: number): Point {
    const s = this.shake
    if (!s || now < s.start) return zero
    const p = progress(now - s.start, s.duration)
    if (p >= 1) {
      this.shake = undefined
      return zero
    }
    const damp = (1 - p) * (1 - p)
    return {
      x: Math.sin(p * Math.PI * 5.5) * s.amp * damp,
      y: Math.cos(p * Math.PI * 4.2) * s.amp * 0.6 * damp
    }
  }
  private drawSheenBand(c: Ctx, x: number, y: number, w: number, h: number, p: number, intensity = 0.62) {
    if (p <= 0 || p >= 1) return
    const diag = Math.hypot(w, h)
    const bandW = Math.max(26, Math.min(72, diag * 0.24))
    const offset = (p * 1.4 - 0.7) * (diag + bandW)
    c.save()
    c.translate(x + w / 2, y + h / 2)
    c.rotate(-Math.PI / 6)
    const g = c.createLinearGradient(offset - bandW, 0, offset + bandW, 0)
    g.addColorStop(0, 'rgba(255,249,224,0)')
    g.addColorStop(0.42, `rgba(255,248,214,${intensity})`)
    g.addColorStop(0.62, `rgba(255,222,124,${(intensity * 0.72).toFixed(2)})`)
    g.addColorStop(1, 'rgba(255,249,224,0)')
    c.fillStyle = g
    c.fillRect(offset - bandW, -diag, bandW * 2, diag * 2)
    c.restore()
  }
  private paintGroup(c: Ctx, group: Piece[], offset: Point, lift = 0, preview = false) {
    const {cellW,cellH,x,y} = this.board, p = group[0]
    c.save()
    // 绘图、边框和阴影共用一条外轮廓，凹形和包围空洞的连体也只采样一次原图。
    c.translate(x+(p.curX-p.origX)*cellW+offset.x, y+(p.curY-p.origY)*cellH+offset.y)
    if (lift) {
      const cx = group.reduce((sum,cell)=>sum+cell.origX+.5,0)*cellW/group.length
      const cy = group.reduce((sum,cell)=>sum+cell.origY+.5,0)*cellH/group.length
      c.translate(cx,cy); c.scale(1+lift,1+lift); c.translate(-cx,-cy)
    }
    // 紧凑贴合（参考图 2）：每个拼图紧挨相邻块（inset=0.5px 仅留纤细暗分隔线），内侧包覆加宽柔和白边，合体块内部仍 0px 无缝。
    const inset = 0.5
    groupPath(c,this.cells(group),cellW,cellH,inset)
    if (preview) {
      c.strokeStyle='#FFF7D4'; c.lineWidth=3; c.stroke()
    } else {
      if (lift > 0.01) {
        // 复用已有连体轮廓描两层柔边，兼容 Helium 且不改变后续裁剪和纹理采样。
        c.save()
        c.lineJoin='round'
        c.lineWidth=4 + lift * 135
        c.strokeStyle='rgba(58,42,56,.12)'; c.stroke()
        c.lineWidth=2 + lift * 90
        c.strokeStyle='rgba(58,42,56,.22)'; c.stroke()
        c.fillStyle='#FFFFFF'; c.fill(); c.restore()
      }
      c.save(); c.clip()
      const img = this.image
      const size = imageSize(img)
      if (img && size) {
        const w = this.level.cols*cellW, h = this.level.rows*cellH
        const scale = Math.max(w/size.w,h/size.h)
        enableCrispSampling(c)
        // 单格只采样自己的纹理，多格沿外轮廓一次裁切，内部无缝。
        const sx=(size.w-w/scale)/2, sy=(size.h-h/scale)/2
        if (group.length === 1) {
          const u=p.origX*cellW, v=p.origY*cellH
          c.drawImage(img,sx+u/scale,sy+v/scale,cellW/scale,cellH/scale,u,v,cellW,cellH)
        } else {
          c.drawImage(img,sx,sy,w/scale,h/scale,0,0,w,h)
        }
      }
      // 裁切内侧加宽清晰白边（裁半后可见约 2.3~3.2px 柔和白框，久看不累）。
      c.strokeStyle='#FFFFFF'
      c.lineWidth=Math.min(6.4, Math.max(4.6, Math.min(cellW, cellH) * 0.085))
      c.stroke()
      c.restore()
      // 外轮廓极细深墨分隔线令相邻块紧挨不露宽缝。
      c.strokeStyle='#2A2A2A'
      c.lineWidth=1.0
      c.stroke()
    }
    c.restore()
  }
  private wholeImage(c: Ctx, x: number, y: number, w: number, h: number) {
    const img=this.image
    const size=imageSize(img)
    if (!img || !size) return
    // 原图预览保留完整画幅，按素材实际宽高适配竖版比例并对齐整数像素。
    const scale=Math.min(w/size.w,h/size.h)
    const iw=Math.round(size.w*scale), ih=Math.round(size.h*scale)
    enableCrispSampling(c)
    c.drawImage(img,Math.round(x+(w-iw)/2),Math.round(y+(h-ih)/2),iw,ih)
  }
  private coverImage(c: Ctx, x: number, y: number, w: number, h: number) {
    const img=this.image
    const size=imageSize(img)
    if (!img || !size) return
    // 通关展示与庆祝卡片采用居中 cover 满幅铺满，确保零白边、零露底。
    const scale=Math.max(w/size.w,h/size.h)
    const sw=w/scale, sh=h/scale
    enableCrispSampling(c)
    c.drawImage(img,(size.w-sw)/2,(size.h-sh)/2,sw,sh,Math.round(x),Math.round(y),Math.round(w),Math.round(h))
  }
  private drawSunburst(c: Ctx, cx: number, cy: number, radius: number, rays: number, rot: number, alpha: number) {
    if (alpha <= 0) return
    c.save()
    c.translate(cx, cy)
    c.rotate(rot)
    c.globalAlpha = alpha
    for (let i = 0; i < rays; i++) {
      const a0 = (i / rays) * Math.PI * 2
      const spread = (Math.PI / rays) * (i % 2 === 0 ? 0.56 : 0.34)
      c.beginPath()
      c.moveTo(0, 0)
      c.arc(0, 0, radius, a0 - spread, a0 + spread)
      c.closePath()
      c.fillStyle = i % 2 === 0 ? '#FFE699' : '#FFF5CC'
      c.fill()
    }
    c.restore()
  }
  private drawRipples(c: Ctx, now: number) {
    if (!this.ripples.length) return
    const alive: Ripple[] = []
    for (const r of this.ripples) {
      if (now < r.start) { alive.push(r); continue }
      const p = progress(now - r.start, r.duration)
      if (p >= 1) continue
      alive.push(r)
      const ease = 1 - (1 - p) ** 2
      const baseR = Math.min(this.board.cellW, this.board.cellH) * .36
      c.save()
      c.globalAlpha = (1 - p) * .55
      c.beginPath()
      c.arc(r.x,r.y,baseR+30*ease,0,Math.PI*2)
      c.strokeStyle='#FFF9E8'; c.lineWidth=2.2*(1-p*.55); c.stroke()
      c.restore()
    }
    this.ripples = alive
  }
  private drawBoard(c: Ctx, now: number) {
    const {x,y,w,h} = this.boardRect(), {cellW,cellH} = this.board
    if (!imageSize(this.image)) {
      // 图片回调前保留可辨认的马卡龙轻白棋盘底纹，加载失败可直接点画面重试。
      box(c,x,y,w,h,8,'rgba(255,253,250,.72)','#E5CDD8',1.2)
      for (let i=0;i<this.level.cols;i++) for (let j=0;j<this.level.rows;j++)
        box(c,x+i*cellW+2,y+j*cellH+2,cellW-4,cellH-4,6,'#FBF2F6')
      label(c,this.imageFailed?'插画加载失败，点此重试':'正在展开插画…',195,y+h/2,16,macaron.ink,true,'center')
      return
    }
    if (this.winTime!==undefined) {
      c.save()
      box(c,x,y,w,h,8,'#FFFDFB')
      c.clip()
      this.coverImage(c,x,y,w,h)
      c.restore()
      return
    }
    // 柔和奶白底托（无厚重黑框），让四周圆角交汇处自然呈现柔和微白点。
    box(c,x,y,w,h,6,'rgba(255,253,251,.82)')
    const tr = this.transition
    const elapsed = tr ? now-tr.start : 0
    const postDur = tr?.edges.length ? 380 : 180
    const effect = tr ? progress(elapsed-tr.duration, postDur) : 1
    if (tr && elapsed<tr.duration) {
      const remaining = (1-progress(elapsed,tr.duration))**3
      for (const s of tr.slides) this.paintGroup(c,s.group,{x:s.offset.x*remaining,y:s.offset.y*remaining},s.lift*remaining)
      // 滑移末段覆盖同位置的合体图，令旧卡片间隙在对齐时渐隐。
      const blend = progress(elapsed-tr.duration+65,65)
      if (blend && tr.edges.length) {
        c.save(); c.globalAlpha=blend
        for (const group of this.engine.groups) {
          if (tr.edges.some(e=>group.some(p=>p.id===e.a))) this.paintGroup(c,group,zero)
        }
        c.restore()
      }
    } else {
      const glowing = new Set(tr?.edges.map(e=>e.a))
      for (const group of this.engine.groups) {
        if (group===this.drag?.group) continue
        const isMerged = tr ? group.some(p=>glowing.has(p.id)) : false
        const isMoved = !isMerged && tr ? group.some(p=>tr.movedIds.has(p.id)) : false
        const bounce = isMerged
          ? mergeJelly(effect)*.48
          : isMoved ? 0.032 * Math.sin(effect * Math.PI * 1.5) * (1 - effect) : 0
        this.paintGroup(c,group,zero,bounce,false)
      }
      if (tr && tr.edges.length && effect<1) this.drawSeams(c,tr.edges,effect)
      if (effect>=1) this.transition=undefined
    }
    // 在未完全连成一片的四格交汇点补一粒柔和微白点（参考图 2），减轻密格视觉疲劳。
    if (!this.transition && !this.drag) {
      c.fillStyle = '#FFFFFF'
      for (let gx = 1; gx < this.level.cols; gx++) {
        for (let gy = 1; gy < this.level.rows; gy++) {
          const p0 = this.engine.pieceAt(gx - 1, gy - 1)
          const p1 = this.engine.pieceAt(gx, gy - 1)
          const p2 = this.engine.pieceAt(gx - 1, gy)
          const p3 = this.engine.pieceAt(gx, gy)
          if (!p0 || !p1 || !p2 || !p3) continue
          const g0 = this.engine.groupOf(p0.id)
          if (g0 && g0.includes(p1) && g0.includes(p2) && g0.includes(p3)) continue
          c.beginPath()
          c.arc(x + gx * cellW, y + gy * cellH, 1.35, 0, Math.PI * 2)
          c.fill()
        }
      }
    }
    if (this.drag) {
      const {group,offset,since} = this.drag
      const snap = this.engine.clampOffset(group,offset.x/cellW,offset.y/cellH)
      this.paintGroup(c,group,{x:snap.x*cellW,y:snap.y*cellH},0,true)
      this.paintGroup(c,group,offset,liftPop(now-since))
    }
    this.drawRipples(c, now)
    if (this.peekOriginal && this.image) {
      const fade = Math.min(1, Math.max(0, (now - this.peekSince) / 140))
      c.save()
      box(c, x, y, w, h, 6, '')
      c.clip()
      c.globalAlpha = 0.36 * fade
      this.coverImage(c, x, y, w, h)
      c.restore()
      box(c, x, y, w, h, 6, '', `rgba(107,160,199,${(0.85 * fade).toFixed(2)})`, 2.4)
      c.save()
      c.globalAlpha = fade
      const pillW = 152, pillH = 24, px = x + (w - pillW) / 2, py = y + 10
      box(c, px, py, pillW, pillH, 12, 'rgba(43,74,99,.78)', 'rgba(255,255,255,.75)', 1)
      label(c, '原图透视中 · 松手恢复', x + w / 2, py + pillH / 2 + .5, 11.5, '#FFFFFF', true, 'center')
      c.restore()
    }
  }
  private drawVictoryOverlay(c: Ctx, now: number) {
    if (this.winTime === undefined || this.modal) return
    const age=now-this.winTime, r=this.boardRect()
    this.victoryCannons(c,age,r.y+r.h*.52)
    this.firework(c,r.x+r.w*.2,r.y+r.h*.22,progress(age,700),0)
  }

  private drawSeams(c: Ctx, edges: MergeEdge[], phase: number) {
    const {x,y,cellW,cellH} = this.board
    c.save(); c.globalAlpha=1-phase; c.lineCap='round'
    for (const edge of edges) {
      const a=this.engine.pieces[edge.a], b=this.engine.pieces[edge.b]
      const vertical=a.curY===b.curY
      const sx=x+b.curX*cellW, sy=y+b.curY*cellH
      const vx=vertical?0:cellW, vy=vertical?cellH:0
      // 柔金细线沿新共边消退，完整插画上仅留下短暂的合缝亮点。
      c.beginPath(); c.moveTo(sx,sy); c.lineTo(sx+vx,sy+vy)
      c.strokeStyle='#F6CD83'; c.lineWidth=1.8; c.stroke()
      sparkle(c,sx+vx*phase,sy+vy*phase,3.4*(1-phase),'#FFF3CA')
    }
    c.restore()
  }
  private victoryCannons(c: Ctx, age: number, launchY: number) {
    const p = progress(age - 30, WIN_CELEBRATION_MS - 30)
    if (p <= 0 || p >= 1) return
    const fade = p < 0.78 ? 1 : 1 - (p - 0.78) / 0.22
    c.save()
    c.globalAlpha = Math.max(0, fade)
    // 左右双侧礼炮共 56 枚粒子：确定性伪随机轨迹，带重力与自旋翻转。
    for (let i = 0; i < 56; i++) {
      const fromRight = i % 2 === 1
      const side = fromRight ? -1 : 1
      const originX = fromRight ? 378 : 12
      const seed = (i * 19 + 7) % 29
      const vx = side * (95 + ((i * 53) % 235))
      const vy = -(180 + ((i * 41) % 245))
      const gravity = 385 + (seed * 6)
      const px = originX + vx * p
      const py = launchY + vy * p + 0.5 * gravity * p * p
      const color = macaron.confetti[i % macaron.confetti.length]
      const spin = i * 0.9 + p * (6.5 + (i % 5))
      if (i % 8 === 0) {
        icon(c, 'paw', px, py, 12, color)
      } else if (i % 6 === 0) {
        heart(c, px, py, 6.2, macaron.coralSoft)
      } else if (i % 5 === 0) {
        sparkle(c, px, py, 6.5, macaron.starGold)
      } else {
        c.save()
        c.translate(px, py)
        c.rotate(spin)
        const flip = 0.28 + 0.72 * Math.abs(Math.cos(spin * 1.4))
        c.fillStyle = color
        c.fillRect(-4, -3 * flip, 8, 6 * flip)
        c.restore()
      }
    }
    c.restore()
  }

  private drawPuzzleBackdrop(c: Ctx, bounds: Rect, now: number) {
    const { x, y, w, h } = bounds
    const bg = c.createLinearGradient(0, 0, 0, this.height)
    bg.addColorStop(0, '#FCE9F1')
    bg.addColorStop(0.28, '#F4EAF8')
    bg.addColorStop(0.62, '#FFF9F5')
    bg.addColorStop(1, '#E6F5E8')
    c.fillStyle = bg
    c.fillRect(x, y, w, h)

    // 柔和马卡龙水彩光晕（与图 1 同色系，低对比不抢拼图画面）。
    this.drawWatercolorBloom(c, 52, 86, 155, macaron.peachLight, 0.55)
    this.drawWatercolorBloom(c, 344, 154, 150, macaron.taroLight, 0.52)
    this.drawWatercolorBloom(c, 46, this.height * 0.54, 140, macaron.skyLight, 0.48)
    this.drawWatercolorBloom(c, 346, this.height * 0.72, 160, macaron.mintLight, 0.52)
    this.drawWatercolorBloom(c, 195, this.height - 60, 155, macaron.lemonLight, 0.44)

    // 柔和淡雅的猫咪剪影与猫爪印图案，点缀四周留白区。
    const drawCatWatermark = (cx: number, cy: number, r: number, rot: number, color: string) => {
      c.save()
      c.translate(cx, cy)
      c.rotate(rot)
      c.fillStyle = color
      c.beginPath()
      c.arc(0, 2, r, 0, Math.PI * 2)
      c.moveTo(-r * 0.85, -r * 0.15); c.lineTo(-r * 0.72, -r * 1.15); c.lineTo(-r * 0.12, -r * 0.65)
      c.moveTo(r * 0.85, -r * 0.15); c.lineTo(r * 0.72, -r * 1.15); c.lineTo(r * 0.12, -r * 0.65)
      c.fill()
      c.restore()
    }
    drawCatWatermark(334, 48, 12, 0.18, 'rgba(229,182,202,.28)')
    drawCatWatermark(24, this.height - 102, 11, -0.22, 'rgba(196,174,218,.24)')
    drawCatWatermark(364, this.height - 96, 10, 0.25, 'rgba(172,213,242,.28)')

    for (const [px, py, size, rot, col] of [
      [308, 22, 15, 0.25, 'rgba(235,176,192,.24)'],
      [366, 72, 16, -0.30, 'rgba(198,172,218,.22)'],
      [18, 84, 14, -0.22, 'rgba(243,182,168,.24)'],
      [374, this.height - 46, 15, 0.28, 'rgba(176,204,174,.26)'],
      [18, this.height - 18, 16, -0.18, 'rgba(232,184,196,.24)']
    ] as const) {
      c.save(); c.translate(px, py); c.rotate(rot)
      icon(c, 'paw', 0, 0, size, col)
      c.restore()
    }

    // 漂浮樱花小花瓣与轻盈星光点缀。
    for (const [fx, fy, fr, rot] of [
      [284, 58, 4.2, 0.4], [358, 36, 3.6, -0.5], [14, this.height * 0.42, 3.8, 0.6],
      [378, this.height * 0.34, 4.0, -0.4], [362, this.height - 122, 3.5, 0.3]
    ] as const) {
      c.save()
      c.translate(fx + Math.sin(now / 2600 + fx) * 2.5, fy + Math.cos(now / 2800 + fy) * 2)
      c.rotate(rot + Math.sin(now / 3200 + fx) * 0.12)
      oval(c, 0, 0, fr * 1.4, fr * 0.72, 'rgba(250,196,208,.56)')
      c.restore()
    }
    for (const [sx, sy, sr, gold] of [
      [272, 26, 4.2, false], [376, 56, 3.6, true], [94, 78, 3.2, false],
      [296, 78, 3.4, true], [20, this.height - 134, 3.5, true], [370, this.height - 136, 3.8, false]
    ] as const) {
      const tw = 0.65 + 0.35 * Math.sin(now / 1500 + sx)
      c.save(); c.globalAlpha = tw
      sparkle(c, sx, sy, sr, gold ? macaron.starGold : macaron.white)
      c.restore()
    }
  }

  draw(c: Ctx, now: number, pressed?: string, bounds: Rect = {x:0,y:0,w:390,h:this.height}, ambientOnly = false) {
    c.save()
    if (ambientOnly) {
      // 星光和猫咪都在画框顶沿以上；静止时保留棋盘像素，避免重复采样。
      c.beginPath(); c.rect(0,0,390,this.board.y-2); c.clip()
    }
    this.drawPuzzleBackdrop(c, bounds, now)
    const shake = ambientOnly ? zero : this.boardShakeOffset(now)
    c.save()
    if (shake.x || shake.y) c.translate(shake.x, shake.y)
    if (!ambientOnly) this.drawBoard(c,now)
    c.restore()
    if (!ambientOnly) {
      this.drawVictoryOverlay(c, now)
    }
    if (this.modal==='reward') {
      // 暗罩下仅保留已完成的画面，避免旧顶栏和功能坞与结算按钮重叠。
      this.drawReward(c,bounds,now,pressed)
      c.restore()
      return
    }
    this.hud(c,now)
    if (!ambientOnly) {
      raised(c,{x:6,y:this.height-78,w:378,h:60},18,'#FFF7F3','#F5E4EC','#D6B2C1',2.5)
      box(c,9,this.height-75,372,54,15,'','rgba(255,255,255,.68)',1.2)
      if (this.showDragGuide) this.dragGuide(c,now)
      else this.dock(c,pressed)
      if (this.modal) this.dialog(c,bounds,now)
    }
    c.restore()
  }
  private dragGuide(c: Ctx, now: number) {
    const bannerY=this.height-72
    raised(c,{x:15,y:bannerY,w:360,h:48},14,macaron.lemonLight,macaron.peachLight,'#D9998E',3)
    box(c,19,bannerY+4,352,40,11,'','rgba(255,255,255,.68)',1.2)
    icon(c,'paw',38,bannerY+24,15,'rgba(238,108,97,.52)')
    icon(c,'paw',352,bannerY+24,15,'rgba(180,142,199,.56)')
    label(c,'拖动图片完成拼图',195,bannerY+24,19.5,macaron.ink,true,'center')
    if (!this.image || !this.demo) return
    this.demoStart ??= now
    const {piece,target}=this.demo, {x,y,cellW,cellH}=this.board
    const sx=x+(piece.curX+.5)*cellW, sy=y+(piece.curY+.5)*cellH
    const dx=(target.x-piece.curX)*cellW, dy=(target.y-piece.curY)*cellH
    const phase=((now-this.demoStart)%1900)/1900
    const k=progress(phase-.16,.55), u=k*k*(3-2*k)
    // 二次曲线的中点控制点上提 38px，与切图、指尖使用同一条弧线。
    const offset={x:dx*u,y:dy*u-76*u*(1-u)}
    c.save()
    c.globalAlpha=1-progress(phase-.84,.16)
    box(c,sx-cellW/2+2,sy-cellH/2+2,cellW-4,cellH-4,7,'rgba(255,234,167,.18)','#FFE1A2',3)
    box(c,sx+dx-cellW/2+2,sy+dy-cellH/2+2,cellW-4,cellH-4,7,'rgba(255,229,149,.25)','#FFDB83',3+Math.sin(phase*12))
    c.save(); c.beginPath(); c.moveTo(sx,sy)
    c.quadraticCurveTo(sx+dx/2,sy+dy/2-38,sx+dx,sy+dy)
    c.lineCap='round'; c.strokeStyle='rgba(255,244,201,.80)'; c.lineWidth=3.2; c.stroke(); c.restore()
    c.save(); c.globalAlpha*=.73
    this.paintGroup(c,this.engine.groupOf(piece.id)!,offset,.035)
    c.restore()
    guideHand(c,sx+offset.x,sy+offset.y)
    c.restore()
  }
  private mascotBreed() {
    const adopted=currentCat(this.save)
    return breeds.find(b=>b.id===adopted?.breed) ?? breeds[1]
  }
  private drawWatercolorBloom(c: Ctx, x: number, y: number, r: number, color: string, alpha: number) {
    c.save()
    c.globalAlpha=alpha
    const g=c.createRadialGradient(x,y,r*.08,x,y,r)
    g.addColorStop(0,color)
    g.addColorStop(1,'rgba(255,255,255,0)')
    c.fillStyle=g
    c.beginPath(); c.arc(x,y,r,0,Math.PI*2); c.fill()
    c.restore()
  }
  private drawMiniMagnet(c: Ctx, x: number, y: number) {
    // 萌系红蓝 U 形小磁铁图标（马卡龙柔和配色 + 奶银磁极 + 柔金星光）
    c.save()
    c.translate(x, y)
    c.rotate(-0.14)
    c.lineWidth = 4.2
    c.lineCap = 'butt'
    c.beginPath()
    c.moveTo(-4.6, -5.2)
    c.lineTo(-4.6, 1.4)
    c.arc(0, 1.4, 4.6, Math.PI, Math.PI * 0.5, true)
    c.strokeStyle = '#E06067'
    c.stroke()
    c.beginPath()
    c.moveTo(4.6, -5.2)
    c.lineTo(4.6, 1.4)
    c.arc(0, 1.4, 4.6, 0, Math.PI * 0.5, false)
    c.strokeStyle = '#5594CE'
    c.stroke()
    box(c, -6.9, -7.2, 4.6, 3.3, 1.1, '#F7F3EC', '#7A5E68', 0.9)
    box(c, 2.3, -7.2, 4.6, 3.3, 1.1, '#F7F3EC', '#7A5E68', 0.9)
    sparkle(c, 0, -7.6, 2.3, macaron.starGold)
    c.restore()
  }

  private drawMiniPaw(c: Ctx, x: number, y: number, rx = 10, ry = 7) {
    c.save(); c.translate(x,y)
    c.beginPath(); c.ellipse(0,0,rx,ry,0,0,Math.PI*2)
    c.fillStyle='#FFF9F2'; c.fill()
    c.strokeStyle='#7A5A63'; c.lineWidth=1.5; c.stroke()
    oval(c,0,1.2,rx*.34,ry*.36,macaron.coralSoft)
    oval(c,-rx*.36,-ry*.22,1.9,1.6,macaron.coralSoft)
    oval(c,0,-ry*.38,1.9,1.6,macaron.coralSoft)
    oval(c,rx*.36,-ry*.22,1.9,1.6,macaron.coralSoft)
    c.restore()
  }
  private hud(c: Ctx, now: number) {
    const {level}=this
    // 左上角紧凑排版：关卡编号（y=8）+ 柔和香芋马卡龙猫耳设置按钮（{x:10,y:16,w:36,h:36}）。
    label(c,'关卡'+level.id,28,8,11,macaron.inkSoft,true,'center',48)
    for (const side of [-1,1]) {
      c.save(); c.translate(28+side*11,19)
      c.beginPath(); c.moveTo(-4,3); c.quadraticCurveTo(side*2,-4.5,5,2); c.closePath()
      c.fillStyle=macaron.taro; c.fill(); c.strokeStyle='#9A7FB5'; c.lineWidth=1.1; c.stroke()
      c.restore()
    }
    raised(c,settingsButton,18,macaron.taroLight,'#C4A8DB','#9A7FB5',2)
    icon(c,'gear',28,34,20,macaron.white)
    oval(c,28,34,2.8,2.8,'#B89BD0')

    // 图片名称条安全避让右侧抖音胶囊（x=54..256，右端 <= 256，字号自适应不溢出）。
    const bx=54, by=12, bw=202, bh=26
    const bannerGrad=c.createLinearGradient(bx,by,bx+bw,by+bh)
    bannerGrad.addColorStop(0,macaron.peachLight)
    bannerGrad.addColorStop(.52,'#FFF9F4')
    bannerGrad.addColorStop(1,macaron.taroLight)
    box(c,bx,by,bw,bh,13,bannerGrad,'#DFB4C4',1.3)
    box(c,bx+2,by+1.5,bw-4,bh-3,11.5,'','rgba(255,255,255,.72)',1)
    icon(c,'paw',bx+14,by+bh/2,11,'rgba(238,108,97,.42)')
    icon(c,'paw',bx+bw-14,by+bh/2,11,'rgba(176,133,194,.48)')
    label(c,level.name,bx+bw/2,by+bh/2+.5,15.5,macaron.ink,true,'center',bw-38)

    // 倒计时胶囊紧贴名称条下方居中（y=43..65），配可爱猫耳小闹钟。
    const urgent=this.remainingSec<30
    c.save(); c.translate(195,54)
    const pulse=urgent?1+.023*Math.sin(now/250):1
    c.scale(pulse,pulse)
    raised(c,{x:-55,y:-11,w:110,h:22},11,
      urgent?'#F8B2AB':macaron.lemonLight,
      urgent?macaron.coral:macaron.peachLight,
      urgent?'#C44D44':'#DDA99E',2)
    // 猫耳小闹钟图标
    for (const side of [-1,1]) {
      c.beginPath()
      c.moveTo(-34+side*2,-5); c.lineTo(-34+side*6.8,-9.2); c.lineTo(-34+side*7.2,-2.2); c.closePath()
      c.fillStyle=urgent?macaron.lemonLight:macaron.peach; c.fill()
      c.strokeStyle=urgent?'#C44D44':'#C98C82'; c.lineWidth=1; c.stroke()
    }
    oval(c,-34,.5,7.2,7.2,macaron.white)
    c.beginPath(); c.arc(-34,.5,7.2,0,Math.PI*2); c.strokeStyle=urgent?'#D16058':'#D5A299'; c.lineWidth=1.1; c.stroke()
    c.beginPath(); c.moveTo(-34,-3.6); c.lineTo(-34,.5); c.lineTo(-30.5,2.2)
    c.strokeStyle=macaron.inkSoft; c.lineWidth=1.6; c.lineCap='round'; c.stroke()
    c.font='bold 16px monospace'; c.textAlign='center'; c.textBaseline='middle'
    c.fillStyle=urgent?macaron.white:macaron.ink
    c.fillText(number(Math.floor(this.remainingSec/60))+':'+number(this.remainingSec%60),12,.5)
    c.restore()
  }
  private dock(c: Ctx, pressed?: string) {
    tools.forEach((tool,i)=>{
      const rect=this.toolRect(i)
      // 按压时表面下沉 2px，底座保持原位，松开仍按原触区判定。
      const down=pressed===tool.action?2:0, y=rect.y+3+down, w=rect.w, h=42, cx=rect.x+w/2
      raised(c,{x:rect.x,y,w,h},14,tool.top,tool.bottom,tool.rim,3-down)
      box(c,rect.x+3.5,y+3.5,w-7,h-7,11,'','rgba(255,255,255,.68)',1.2)
      c.save(); c.translate(cx-25,y+h/2); c.scale(.74,.74); toolArt(c,tool.action,0,0); c.restore()
      label(c,tool.title,cx+15,y+h/2+.5,16,tool.ink,true,'center')
      const badge=tool.action==='hint'?(this.save.hintsLeft?String(this.save.hintsLeft):'广告+2'):
        tool.action==='magnet'?(this.save.magnetsLeft?String(this.save.magnetsLeft):'广告+1'):
        tool.action==='original'?'按住透视':''
      if (badge) {
        const bw=Math.max(22,badge.length*6.8+11), bx=rect.x+rect.w-bw
        box(c,bx,y-4,bw,16,8,tool.action==='original'?'#5D98C4':macaron.coral,'#FFF9F2',1.3)
        label(c,badge,bx+bw/2,y+4,10,macaron.white,true,'center',bw-5)
      }
    })
  }
  private framedPrint(c: Ctx, area: Rect) {
    const size=imageSize(this.image)
    if (!this.image || !size) return
    // 原图预览采用干净圆角卡片展示，保留完整画幅无多余木框。
    const scale=Math.min(area.w/size.w,area.h/size.h)
    const w=size.w*scale, h=size.h*scale
    const r={x:area.x+(area.w-w)/2,y:area.y+(area.h-h)/2,w,h}
    c.save()
    // 原图卡用偏移轮廓投影，保持原有画幅和裁剪边界。
    box(c,r.x-3,r.y+4,r.w+6,r.h+6,15,'rgba(88,63,75,.10)')
    box(c,r.x,r.y+5,r.w,r.h,12,'rgba(88,63,75,.15)')
    box(c,r.x,r.y,r.w,r.h,12,'#FFFFFF')
    c.restore()
    c.save()
    box(c,r.x,r.y,r.w,r.h,12,'')
    c.clip()
    this.wholeImage(c,r.x,r.y,w,h)
    c.restore()
    box(c,r.x,r.y,r.w,r.h,12,'','rgba(255,255,255,.72)',1.4)
  }
  private firework(c: Ctx, x: number, y: number, phase: number, seed: number) {
    // 五色马卡龙水彩烟花尾迹 + 奶油金星光中心。
    const radius=78*(1-(1-phase)**2)
    c.save(); c.translate(x,y); c.globalAlpha=1-phase; c.lineCap='round'
    const c1=macaron.confetti[seed%macaron.confetti.length]
    const c2=macaron.confetti[(seed+2)%macaron.confetti.length]
    for (let i=0;i<22;i++) {
      const angle=i*Math.PI*2/22+seed
      const length=radius*(i%3===0?.73:1)
      const dx=Math.cos(angle)*length, dy=Math.sin(angle)*length
      c.beginPath(); c.moveTo(dx*.63,dy*.63+8*phase*phase); c.lineTo(dx,dy+16*phase*phase)
      c.strokeStyle=i%3===0?macaron.white:i%2?c1:c2
      c.lineWidth=i%3===0?1.2:1.9; c.stroke()
    }
    sparkle(c,0,0,6.5*(1-phase),macaron.starGold)
    c.restore()
  }
  private get rewardScale() { return Math.min(1,this.height/740) }

  private drawRibbonBow(c: Ctx, x: number, y: number, scale = 1, rot = 0) {
    c.save()
    c.translate(x, y); c.rotate(rot); c.scale(scale, scale)
    // 飘带尾
    for (const side of [-1, 1]) {
      c.beginPath()
      c.moveTo(side * 2, 3)
      c.quadraticCurveTo(side * 10, 14, side * 14, 21)
      c.lineTo(side * 7, 19); c.lineTo(side * 4, 23)
      c.quadraticCurveTo(side * 2, 13, 0, 4)
      c.closePath()
      c.fillStyle = '#F7A4B8'; c.fill()
      c.strokeStyle = '#C96F86'; c.lineWidth = 1.1; c.stroke()
    }
    // 左右蝴蝶结耳
    for (const side of [-1, 1]) {
      c.beginPath()
      c.moveTo(0, 0)
      c.bezierCurveTo(side * 12, -13, side * 22, -4, side * 17, 6)
      c.bezierCurveTo(side * 13, 12, side * 4, 6, 0, 2)
      c.closePath()
      c.fillStyle = '#FFC2D1'; c.fill()
      c.strokeStyle = '#C96F86'; c.lineWidth = 1.2; c.stroke()
    }
    oval(c, 0, 1, 4.2, 4.2, '#FF8FA8')
    c.beginPath(); c.arc(0, 1, 4.2, 0, Math.PI * 2); c.strokeStyle = '#C96F86'; c.lineWidth = 1; c.stroke()
    // 挂在蝴蝶结下的金色迷你小铃铛
    oval(c, 0, 11, 5.2, 5.2, macaron.starGold)
    c.beginPath(); c.arc(0, 11, 5.2, 0, Math.PI * 2); c.strokeStyle = '#C48E2E'; c.lineWidth = 1.1; c.stroke()
    oval(c, -1.6, 9.2, 1.5, 1.1, 'rgba(255,255,255,.85)')
    c.beginPath(); c.moveTo(-3.2, 12.2); c.lineTo(3.2, 12.2); c.strokeStyle = '#B57B1C'; c.lineWidth = 1; c.stroke()
    c.restore()
  }

  private drawYarnProp(c: Ctx, x: number, y: number, now: number) {
    const sway = Math.sin(now / 700) * 0.08
    c.save()
    c.translate(x, y); c.rotate(sway)
    // 俏皮绕出的毛线尾
    c.beginPath()
    c.moveTo(-12, 11)
    c.bezierCurveTo(-24, 16, -28, 4, -18, -2)
    c.strokeStyle = '#F7A8C4'; c.lineWidth = 2.6; c.lineCap = 'round'; c.stroke()
    // 软萌马卡龙粉紫毛线球本体
    oval(c, 0, 2, 15.5, 15.5, 'rgba(54,36,72,.28)')
    const g = c.createRadialGradient(-5, -5, 2, 0, 0, 16)
    g.addColorStop(0, '#FFD8E6'); g.addColorStop(.55, '#F5A9C7'); g.addColorStop(1, '#D384AD')
    c.beginPath(); c.arc(0, 0, 15, 0, Math.PI * 2); c.fillStyle = g; c.fill()
    c.save()
    c.beginPath(); c.arc(0, 0, 15, 0, Math.PI * 2); c.clip()
    c.strokeStyle = 'rgba(255,250,252,.65)'; c.lineWidth = 1.5
    for (const [rx, ry, a] of [[0, -6, -.35], [2, 2, -.35], [4, 9, -.35], [-6, 1, .65], [3, -2, .65]] as const) {
      c.save(); c.translate(rx, ry); c.rotate(a)
      c.beginPath(); c.ellipse(0, 0, 15, 5.5, 0, 0, Math.PI * 2); c.stroke()
      c.restore()
    }
    c.restore()
    c.beginPath(); c.arc(0, 0, 15, 0, Math.PI * 2); c.strokeStyle = '#BA6F99'; c.lineWidth = 1.4; c.stroke()
    oval(c, -5, -6, 3.2, 2, 'rgba(255,255,255,.78)')
    icon(c, 'paw', 14, -13, 11, 'rgba(255,232,238,.82)')
    c.restore()
  }

  private drawFishCookieProp(c: Ctx, x: number, y: number, now: number) {
    const bob = Math.sin(now / 620 + 1.2) * 2.5
    c.save()
    c.translate(x, y + bob); c.rotate(-0.14)
    // 金黄香脆小鱼干饼干周边
    c.save()
    // 结算画面可能在领养窗后重绘，鱼干贴纸也使用兼容的接触影和实底。
    oval(c, 0, 4, 18, 10.5, 'rgba(54,36,72,.20)')
    c.beginPath()
    c.ellipse(-2, 0, 16, 10.5, 0, 0, Math.PI * 2)
    c.moveTo(11, 0); c.lineTo(22, -9); c.quadraticCurveTo(18, 0, 22, 9); c.closePath()
    const g = c.createLinearGradient(0, -11, 0, 11)
    g.addColorStop(0, '#FFF0B8'); g.addColorStop(.55, '#F9C96B'); g.addColorStop(1, '#E29E44')
    fillGradient(c, '#F9C96B', g)
    c.strokeStyle = '#B9782D'; c.lineWidth = 1.4; c.stroke()
    c.restore()
    // 饼干微笑小脸与糖霜点缀
    oval(c, -9, -1.5, 1.8, 1.8, macaron.ink)
    oval(c, -11.5, 2.2, 2.2, 1.3, 'rgba(242,135,146,.72)')
    c.beginPath(); c.arc(-6, 1.2, 2.2, .15 * Math.PI, .85 * Math.PI); c.strokeStyle = macaron.ink; c.lineWidth = 1.1; c.stroke()
    c.beginPath(); c.arc(2, 0, 4.5, -.4 * Math.PI, .4 * Math.PI); c.strokeStyle = 'rgba(255,250,235,.72)'; c.lineWidth = 1.4; c.stroke()
    heart(c, 13, -15, 5.5, macaron.coralSoft)
    sparkle(c, -17, -11, 5, macaron.white)
    c.restore()
  }

  private drawCatEarButton(
    c: Ctx, r: Rect, caption: string,
    top: string, bottom: string, rim: string, ink: string,
    opts: {
      now: number
      pressed?: boolean
      pulse?: boolean
      video?: boolean
      leftIcon?: 'paw' | 'heart' | 'fish'
      earInner?: string
      whiskers?: boolean
    }
  ) {
    const down = opts.pressed ? 2.5 : 0
    const breathe = opts.pulse && !opts.pressed ? 1 + 0.014 * Math.sin(opts.now / 300) : 1
    const cx = r.x + r.w / 2, cy = r.y + r.h / 2 + down
    c.save()
    c.translate(cx, cy); c.scale(breathe, breathe); c.translate(-cx, -cy)
    const br: Rect = { x: r.x, y: r.y + down, w: r.w, h: r.h }

    // 按钮顶部一对圆润软萌小猫耳
    const earOffset = Math.min(34, r.w * 0.24)
    const earWiggle = Math.sin(opts.now / 520 + r.x * 0.03) * 0.05
    for (const side of [-1, 1]) {
      const ex = cx + side * (r.w / 2 - earOffset), ey = br.y + 5
      c.save()
      c.translate(ex, ey); c.rotate(side * (0.14 + earWiggle))
      c.beginPath()
      c.moveTo(-13, 2)
      c.quadraticCurveTo(-5, -16, 0, -15)
      c.quadraticCurveTo(5, -16, 13, 2)
      c.closePath()
      c.fillStyle = top; c.fill()
      c.strokeStyle = rim; c.lineWidth = 1.8; c.stroke()
      // 粉嫩内耳肉垫色
      c.beginPath()
      c.moveTo(-7, 0)
      c.quadraticCurveTo(-2, -9.5, 0, -9)
      c.quadraticCurveTo(2, -9.5, 7, 0)
      c.closePath()
      c.fillStyle = opts.earInner ?? '#F8B6C8'; c.fill()
      c.restore()
    }

    // 饱满糖果软胶囊底座 + 内部奶油高光描边 + 顶部反光糖霜点
    const radius = Math.min(24, Math.floor(br.h / 2))
    raised(c, br, radius, top, bottom, rim, Math.max(2, 5 - down))
    box(c, br.x + 3.5, br.y + 3.5, br.w - 7, br.h - 7, Math.max(10, radius - 3), '', 'rgba(255,255,255,.72)', 1.3)
    oval(c, br.x + 22, br.y + 9.5, 8.5, 2.5, 'rgba(255,255,255,.65)')
    oval(c, br.x + 35, br.y + 9.5, 2.4, 2.0, 'rgba(255,255,255,.65)')

    // 主按钮左右脸颊可爱小猫胡须点缀
    if (opts.whiskers) {
      c.save()
      c.strokeStyle = 'rgba(255,252,248,.78)'; c.lineWidth = 1.5; c.lineCap = 'round'
      for (const side of [-1, 1]) {
        const wx = side < 0 ? br.x + 6 : br.x + br.w - 6
        c.beginPath()
        c.moveTo(wx, cy - 4); c.lineTo(wx + side * 8, cy - 6.5)
        c.moveTo(wx, cy + 3); c.lineTo(wx + side * 8, cy + 4.5)
        c.stroke()
      }
      c.restore()
    }

    // 右下角柔和猫爪/小鱼干暗纹装饰
    c.save()
    c.globalAlpha = 0.22
    icon(c, opts.video ? 'fish' : 'paw', br.x + br.w - 19, br.y + br.h - 15, 16, ink)
    c.restore()

    let textShift = 0
    if (opts.video) {
      box(c, br.x + 15, cy - 9, 22, 18, 6, macaron.white, rim, 1.1)
      c.beginPath(); c.moveTo(br.x + 23, cy - 4.5); c.lineTo(br.x + 31, cy); c.lineTo(br.x + 23, cy + 4.5)
      c.closePath(); c.fillStyle = '#5E9A5B'; c.fill()
      textShift = 10
    } else if (opts.leftIcon === 'paw') {
      oval(c, br.x + 24, cy, 11.5, 11.5, 'rgba(255,255,255,.62)')
      icon(c, 'paw', br.x + 24, cy + .5, 14, macaron.coral)
      textShift = 10
    } else if (opts.leftIcon === 'heart') {
      oval(c, br.x + 25, cy, 10.5, 10.5, 'rgba(255,255,255,.58)')
      heart(c, br.x + 25, cy + .5, 6.2, macaron.coralSoft)
      textShift = 9
    } else if (opts.leftIcon === 'fish') {
      oval(c, br.x + 24, cy, 11, 11, 'rgba(255,255,255,.58)')
      icon(c, 'fish', br.x + 24, cy, 14, ink)
      textShift = 10
    }

    label(c, caption, br.x + br.w / 2 + textShift, cy + .5, 18.5, ink, true, 'center', br.w - (textShift ? 46 : 22))
    if (opts.pulse) {
      sparkle(c, br.x + br.w - 14, br.y + 8, 5 + Math.sin(opts.now / 260), macaron.white)
    }
    c.restore()
  }

  private drawReward(c: Ctx, bounds: Rect, now: number, pressed?: string) {
    const age=Math.max(0,now-(this.rewardOpenedAt??now))
    const fade=progress(age,220)
    // 马卡龙水墨暮色半透背景（柔和薰衣草墨紫渐变 + 奶桃/薄荷/天蓝水彩光晕）。
    const bgAlpha=.52+.32*fade
    const bg=c.createLinearGradient(bounds.x,bounds.y,bounds.x,bounds.y+bounds.h)
    bg.addColorStop(0,`rgba(76,56,92,${bgAlpha.toFixed(2)})`)
    bg.addColorStop(.52,`rgba(94,68,98,${(bgAlpha+.03).toFixed(2)})`)
    bg.addColorStop(1,`rgba(62,72,102,${(bgAlpha+.05).toFixed(2)})`)
    c.fillStyle=bg; c.fillRect(bounds.x,bounds.y,bounds.w,bounds.h)
    const glowBreath=.16+.05*Math.sin(now/1600)
    this.drawWatercolorBloom(c,bounds.x+bounds.w*.18,bounds.y+bounds.h*.18,165,macaron.peach,glowBreath*fade)
    this.drawWatercolorBloom(c,bounds.x+bounds.w*.84,bounds.y+bounds.h*.28,155,macaron.taro,glowBreath*fade)
    this.drawWatercolorBloom(c,bounds.x+bounds.w*.22,bounds.y+bounds.h*.78,165,macaron.sky,glowBreath*fade)
    this.drawWatercolorBloom(c,bounds.x+bounds.w*.80,bounds.y+bounds.h*.74,155,macaron.mint,glowBreath*fade)

    // 错开每簇马卡龙五色烟花与彩纸/猫爪/爱心/星光粒子周期。
    for (let i=0;i<6;i++) {
      const phase=(age/2200+i*.37)%1
      const x=bounds.x+bounds.w*((i*.618+.19)%1)
      const y=bounds.y+bounds.h*((i*.371+.12)%1)
      this.firework(c,x,y,phase,i)
    }
    for (let i=0;i<42;i++) {
      const phase=(age/(3600+i%5*540)+i*.373)%1
      const x=bounds.x+bounds.w*((i*.618)%1)+10*Math.sin(i+phase*7)
      const color=macaron.confetti[i%macaron.confetti.length]
      c.save(); c.translate(x,bounds.y+phase*(bounds.h+28)-14); c.rotate(i+phase*5)
      if (i%9===0) {
        icon(c,'paw',0,0,12,color)
      } else if (i%9===3) {
        heart(c,0,0,5.2,i%2?macaron.coralSoft:macaron.peachLight)
      } else if (i%9===6) {
        sparkle(c,0,0,5.5,i%2?macaron.starGold:macaron.white)
      } else {
        c.fillStyle=color; c.fillRect(-2.5,-6,2.5+2.2*Math.abs(Math.cos(phase*8+i)),12)
      }
      c.restore()
    }

    c.save()
    c.translate(195,this.height/2); c.scale(this.rewardScale,this.rewardScale); c.translate(-195,-370)
    const pop=springScale(progress(age,440),.55,1.08)
    c.save(); c.translate(195,91); c.scale(pop,pop)
    icon(c,'paw',-124,2,16,'rgba(253,227,222,.82)')
    icon(c,'paw',124,2,16,'rgba(235,217,240,.85)')
    sparkle(c,-108,-22,8.5,macaron.starGold); sparkle(c,104,-26,11.5,macaron.white)
    oval(c,-134,-12,2.5,2.5,macaron.white); oval(c,132,-10,2.5,2.5,macaron.lemonLight)
    c.font='bold 48px "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif'; c.textAlign='center'; c.textBaseline='middle'; c.lineJoin='round'
    c.lineWidth=9; c.strokeStyle=macaron.inkSoft; c.strokeText('通关成功',0,3.5)
    c.lineWidth=5.5; c.strokeStyle='#FFF8F6'; c.strokeText('通关成功',0,0)
    const titleGrad=c.createLinearGradient(-95,-24,95,24)
    titleGrad.addColorStop(0,macaron.peachLight)
    titleGrad.addColorStop(.45,macaron.coralSoft)
    titleGrad.addColorStop(1,macaron.taro)
    c.fillStyle=titleGrad; c.fillText('通关成功',0,0)
    c.restore()

    // 左右探头应援的小萌猫伙伴（陪着主角一起鼓掌庆祝通关）
    const mascot = this.mascotBreed()
    const cheers = breeds.filter(b => b.id !== mascot.id)
    const leftBuddy = cheers[0] ?? breeds[0]
    const rightBuddy = cheers[1] ?? breeds[2] ?? breeds[0]
    const buddyBobL = Math.sin(now / 420) * 3.5
    const buddyBobR = Math.sin(now / 420 + 1.8) * 3.5
    c.save()
    c.translate(44, 386 + buddyBobL); c.rotate(0.12)
    catFace(c, leftBuddy, 0, 0, .25, now, 'pet')
    this.drawMiniPaw(c, 16, 12, 6, 4.4)
    heart(c, -8, -28, 5.2, macaron.coralSoft)
    sparkle(c, 14, -24, 4.2, macaron.starGold)
    c.restore()
    c.save()
    c.translate(346, 336 + buddyBobR); c.rotate(-0.12)
    catFace(c, rightBuddy, 0, 0, .25, now, 'pet')
    this.drawMiniPaw(c, -16, 12, 6, 4.4)
    heart(c, 10, -28, 5.2, macaron.peachLight)
    sparkle(c, -14, -22, 4.5, macaron.white)
    c.restore()

    // 无白边满幅圆角完整原画 + 柔和外阴影 + 奶油柔金细框 + 蝴蝶结小铃铛与顶部欢呼软萌小猫头。
    c.save(); c.translate(195,322)
    const zoom=springScale(progress(age,460),.78,1.035)
    c.scale(zoom,zoom)
    c.save()
    // 叠放两层暖暗底影，领养退场后也无需宿主模糊支持。
    box(c,-116,-162,232,344,17,'rgba(44,28,62,.12)')
    box(c,-112,-159,224,336,13,'rgba(44,28,62,.18)')
    box(c,-111,-167,222,334,12,'rgba(44,28,62,.35)')
    c.restore()
    c.save()
    box(c,-112,-168,224,336,12,'')
    c.clip()
    this.coverImage(c,-112,-168,224,336)
    this.drawSheenBand(c,-112,-168,224,336,Math.min(1,((age+260)%3100)/1150),.38)
    c.restore()
    box(c,-112,-168,224,336,12,'','rgba(255,244,230,.82)',2.2)
    // 左上角奶油粉蝴蝶结+小铃铛、右下角粉嫩小肉垫贴纸
    this.drawRibbonBow(c, -104, -158, .88, -0.32 + Math.sin(now / 650) * 0.05)
    oval(c, 102, 158, 13, 13, '#FFF5EC')
    box(c, 89, 145, 26, 26, 13, '', '#F2B8C6', 1.4)
    icon(c, 'paw', 102, 158.5, 14, macaron.coralSoft)
    // 顶部欢呼小猫头 + 粉嫩小肉垫 + 马卡龙星光
    catFace(c,mascot,0,-172,.37,now,'pet')
    this.drawMiniPaw(c,-26,-162,7.5,5.5)
    this.drawMiniPaw(c,26,-162,7.5,5.5)
    sparkle(c,-44,-184,5.5,macaron.starGold)
    sparkle(c,45,-182,4.5,macaron.white)
    c.restore()

    // 基础奖与广告追加分别跳涨，余额扣除尚未显示的部分，两个数字同步收尾。
    const count=(n:number,elapsed:number)=>Math.round(n*(1-(1-progress(elapsed,600))**3))
    const extra=this.multiClaimedAt===undefined?0:this.prize*4
    const shown=count(this.prize,age)+count(extra,now-(this.multiClaimedAt??now))
    // 柔和奶白半透奖励托盘胶囊 + 两侧迷你小猫爪
    box(c,62,506,266,40,20,'rgba(255,247,241,.17)','rgba(255,233,222,.46)',1.2)
    icon(c,'paw',77,526,12,'rgba(255,222,228,.55)')
    icon(c,'paw',313,526,12,'rgba(255,222,228,.55)')
    if (this.prize) {
      if (this.magnetAwarded) {
        // 掉落磁铁时：左侧展示金币图标 + +shown，右侧展示马卡龙糖果胶囊「磁铁 ×1」
        oval(c,107,526,14.5,14.5,macaron.starGold); oval(c,107,526,12,12,'#F5BD52')
        icon(c,'fish',107,526,20,macaron.ink)
        sparkle(c,117,514,4+Math.sin(now/180),macaron.white)
        label(c,'+'+shown,156,527,27,macaron.white,true,'center',74)
        box(c,198,511,102,30,15,enamel(c,511,30,macaron.peachLight,macaron.lemonLight),macaron.coralSoft,1.3)
        box(c,200,513,98,26,13,'','rgba(255,255,255,.68)',1)
        this.drawMiniMagnet(c,217,526.5)
        label(c,'磁铁 ×1',262,526.5,14,macaron.ink,true,'center',66)
      } else {
        // 未掉落磁铁时：居中对称展示金币图标 + +shown
        oval(c,160,526,14.5,14.5,macaron.starGold); oval(c,160,526,12,12,'#F5BD52')
        icon(c,'fish',160,526,20,macaron.ink)
        sparkle(c,170,514,4+Math.sin(now/180),macaron.white)
        label(c,'+'+shown,214,527,29,macaron.white,true,'center',92)
      }
      if (this.extraSnack) label(c,'亲密加赠 · '+this.extraSnack+' ×1',195,551,13.5,macaron.lemonLight,true,'center')
    } else label(c,'本关首通奖励已领取',195,526.5,17,macaron.peachLight,true,'center')

    // 可爱猫咪主题糖果按钮（顶部猫耳 + 奶油高光 + 肉垫/爱心/小鱼干萌系元素）
    const active=this.prize>0 && this.multiClaimedAt===undefined
    this.drawCatEarButton(c, multiButton,
      this.multiClaimedAt!==undefined?'已五倍领取 ✓':'五倍领取',
      active?macaron.mintLight:'#E2D7E6', active?'#A8DC94':'#C8BBD0', active?'#6BA668':'#978AA3',
      active?'#2D5237':macaron.inkSoft,
      { now, pressed: pressed==='multi', video: active, earInner: active?'#F9C2CF':'#DFC6D4' })
    this.drawCatEarButton(c, nextButton,
      this.firstAdoption?'领养小猫':this.level.id===levels.length?'返回主页':'下一关',
      macaron.lemonLight, macaron.peach, '#D88D80', macaron.ink,
      { now, pressed: pressed==='next' || pressed==='adoption' || pressed==='reward-levels',
        pulse: true, leftIcon: 'paw', earInner: '#FF9EB5', whiskers: true })
    this.drawCatEarButton(c, shareButton,
      '分享录屏',
      macaron.skyLight, macaron.sky, '#70A4CC', '#2D4A64',
      { now, pressed: pressed==='share', leftIcon: 'heart', earInner: '#F9BACB' })
    // 分享按钮两侧的可爱猫咪小周边：左侧粉紫毛线球、右侧金黄小鱼干饼干
    this.drawYarnProp(c, 58, 667, now)
    this.drawFishCookieProp(c, 330, 667, now)
    if (this.milestoneAdoption) {
      box(c, milestoneAdoptButton.x, milestoneAdoptButton.y, milestoneAdoptButton.w, milestoneAdoptButton.h, 17, '#FFF3D6')
      raised(c, milestoneAdoptButton, 17, '#FFF6DA', '#FCD1DF', '#DD7F9A', 2)
      box(c, milestoneAdoptButton.x + 2, milestoneAdoptButton.y + 2, milestoneAdoptButton.w - 4, milestoneAdoptButton.h - 4, 15, '', 'rgba(255,255,255,.78)', 1)
      icon(c, 'paw', milestoneAdoptButton.x + 20, milestoneAdoptButton.y + 17, 13, '#E0688A')
      label(c, `已解锁免费领养第 ${this.save.cats.length + 1} 只猫 →`, 199, milestoneAdoptButton.y + 17.5, 12.8, '#7A3048', true, 'center', 224)
    }
    if (this.rewardNote) label(c,this.rewardNote,195,this.milestoneAdoption?752:718,14,macaron.lemonLight,false,'center')
    c.restore()
    if (this.multiClaimedAt!==undefined) {
      // 将画作下的奖励飞向固定在安全区内的余额，短屏时也使用实际终点。
      const startY=this.height/2+156*this.rewardScale
      for (let i=0;i<7;i++) {
        const p=progress(now-this.multiClaimedAt-i*38,470)
        if (p<=0 || p>=1) continue
        const x=195+(96-195)*p+(i-3)*13*Math.sin(Math.PI*p)
        const y=startY+(33-startY)*p*p
        oval(c,x,y,7,7,macaron.starGold); icon(c,'fish',x,y,10,macaron.ink)
      }
    }
    // 左上角猫耳返回圆钮（与设置页猫耳视觉统一）
    for (const side of [-1, 1]) {
      c.save()
      c.translate(37 + side * 12, 16)
      c.beginPath()
      c.moveTo(-6, 4); c.quadraticCurveTo(0, -8, side * 3, -7); c.quadraticCurveTo(6, -5, 6, 4); c.closePath()
      c.fillStyle = macaron.peachLight; c.fill()
      c.strokeStyle = '#B28EC1'; c.lineWidth = 1.2; c.stroke()
      c.restore()
    }
    raised(c,rewardBack,22,macaron.peachLight,macaron.taro,'#B28EC1',3)
    oval(c,29,21,3.2,2,'rgba(255,255,255,.65)')
    c.save(); c.translate(37,34); c.scale(-1,1); icon(c,'arrow',0,0,22,macaron.ink); c.restore()
    raised(c,{x:69,y:17,w:94,h:32},16,macaron.lemonLight,macaron.lemon,'#D7BC69',2)
    icon(c,'fish',88,33,20,macaron.ink)
    label(c,String(this.save.coins-this.prize-extra+shown),128,33,17,macaron.ink,true,'center',56)
  }
  private drawSwitch(c: Ctx, r: Rect, on: boolean) {
    // 可爱马卡龙猫爪滑块：开启薄荷绿渐变，关闭雾感香芋灰，圆形滑钮带迷你猫爪印。
    const trackGrad=enamel(c,r.y+3,r.h-6,on?macaron.mint:'#E2D7E6',on?'#89C98E':'#CFC2D8')
    box(c,r.x,r.y+3,r.w,r.h-6,17,trackGrad,on?'#6EAE77':'#B5A6BF',1.6)
    box(c,r.x+2,r.y+4.5,r.w-4,r.h-9,15,'','rgba(255,255,255,.45)',1)
    if (on) sparkle(c,r.x+19,r.y+r.h/2,4.5,'rgba(255,255,255,.88)')
    else oval(c,r.x+r.w-19,r.y+r.h/2,3.5,3.5,'rgba(255,255,255,.48)')
    const kx=on?r.x+r.w-20:r.x+20, cy=r.y+r.h/2
    oval(c,kx,cy+1.8,16.5,16.5,on?'rgba(89,145,98,.36)':'rgba(128,110,138,.26)')
    oval(c,kx,cy,16,16,macaron.white)
    box(c,kx-15.5,cy-15.5,31,31,15.5,'',on?'#89C98E':'#C2B3CC',1.4)
    icon(c,'paw',kx,cy+.5,15,on?macaron.coral:'#B5A6BF')
    oval(c,kx-6,cy-7,2.2,1.5,'rgba(255,255,255,.92)')
  }
  private drawSettings(c: Ctx, now: number) {
    // 顶部悬浮：左奶桃草莓马卡龙体力胶囊 + 右珊瑚粉圆球关闭按钮。
    raised(c,settingsHearts,17,macaron.peachLight,macaron.peach,'#DD978E',2.5)
    heart(c,settingsHearts.x+19,settingsHearts.y+18,14.5,macaron.coral)
    label(c,String(this.save.stamina.hearts),settingsHearts.x+19,settingsHearts.y+17,14,macaron.white,true,'center')
    if (this.save.stamina.hearts<MAX_HEARTS) {
      oval(c,settingsHearts.x+31,settingsHearts.y+27,6.5,6.5,'#7BC481')
      label(c,'+',settingsHearts.x+31,settingsHearts.y+27,11,macaron.white,true,'center')
    }
    label(c,formatHeartCountdown(this.save.stamina,now),settingsHearts.x+80,settingsHearts.y+17.5,13.5,macaron.ink,true,'center',76)

    raised(c,settingsClose,21,'#F9B5AE',macaron.coral,'#C95249',3)
    oval(c,settingsClose.x+13,settingsClose.y+11,4,2.4,'rgba(255,255,255,.45)')
    icon(c,'close',settingsClose.x+21,settingsClose.y+21,17,macaron.white)

    // 主卡片顶部猫耳轮廓顶饰（与左上体力胶囊和右上关闭球留足安全间距）。
    for (const side of [-1,1]) {
      const ex=195+side*104
      c.save()
      c.beginPath()
      c.moveTo(ex-side*28,184)
      c.quadraticCurveTo(ex-side*7,153,ex+side*7,156)
      c.quadraticCurveTo(ex+side*22,161,ex+side*23,184)
      c.closePath()
      c.fillStyle=enamel(c,155,30,macaron.peachLight,macaron.peach); c.fill()
      c.strokeStyle='#D8A6B6'; c.lineWidth=1.8; c.stroke()
      c.beginPath()
      c.moveTo(ex-side*16,181)
      c.quadraticCurveTo(ex-side*3,163,ex+side*5,165)
      c.quadraticCurveTo(ex+side*13,168,ex+side*13,181)
      c.closePath()
      c.fillStyle=macaron.rose; c.fill()
      c.restore()
    }

    // 柔和马卡龙水墨渐变主卡片（奶桃粉 -> 奶油白/香芋紫 -> 海盐蓝/薄荷微晕）。
    const card={x:26,y:178,w:338,h:350}
    box(c,card.x,card.y+5,card.w,card.h,26,'#C7A4B6')
    const cardGrad=c.createLinearGradient(card.x,card.y,card.x,card.y+card.h)
    cardGrad.addColorStop(0,macaron.peachLight)
    cardGrad.addColorStop(.38,'#FFF8F3')
    cardGrad.addColorStop(.72,macaron.taroLight)
    cardGrad.addColorStop(1,macaron.skyLight)
    box(c,card.x,card.y,card.w,card.h,26,cardGrad)

    // 卡片内部水彩晕染圆斑、淡雅猫爪暗纹与白星光点。
    c.save()
    box(c,card.x,card.y,card.w,card.h,26,'')
    c.clip()
    this.drawWatercolorBloom(c,card.x+48,card.y+54,110,macaron.peach,.42)
    this.drawWatercolorBloom(c,card.x+card.w-42,card.y+120,108,macaron.taro,.34)
    this.drawWatercolorBloom(c,card.x+72,card.y+card.h-42,118,macaron.mint,.36)
    this.drawWatercolorBloom(c,card.x+card.w-58,card.y+card.h-38,116,macaron.sky,.38)
    this.drawWatercolorBloom(c,195,card.y+96,95,macaron.lemonLight,.48)
    for (const [px,py,rot,sz] of [
      [58,258,-.28,28],[332,262,.32,26],[64,484,.24,26],[326,486,-.26,28]
    ]) {
      c.save(); c.translate(px,py); c.rotate(rot)
      icon(c,'paw',0,0,sz,'rgba(155,118,145,.12)')
      c.restore()
    }
    for (const [sx,sy,sr,gold] of [
      [54,218,4.2,false],[336,222,4.5,true],[84,274,3.4,true],[306,278,3.6,false],
      [48,376,3.2,false],[342,372,3.8,true],[108,496,3.5,false],[282,494,4.2,true]
    ] as const) {
      sparkle(c,sx,sy,sr,gold?macaron.starGold:macaron.white)
    }
    for (const [dx,dy,dr] of [[72,206,2],[318,204,2.2],[152,486,2.2],[238,488,2],[195,500,2.5]]) {
      oval(c,dx,dy,dr,dr,'rgba(255,255,255,.78)')
    }
    c.restore()
    box(c,card.x,card.y,card.w,card.h,26,'','#D8B0C0',1.8)
    box(c,card.x+2.5,card.y+2.5,card.w-5,card.h-5,24,'','rgba(255,255,255,.80)',1.4)

    // 扒在卡片顶部边缘探头的软萌 Q 版小猫 + 两只小肉垫。
    catFace(c,this.mascotBreed(),195,168,.44,now)
    this.drawMiniPaw(c,166,185,9.5,6.8)
    this.drawMiniPaw(c,224,185,9.5,6.8)

    // 草莓香芋渐变圆胶囊标题「游戏设置」。
    const titlePill={x:108,y:206,w:174,h:38}
    const pillGrad=c.createLinearGradient(titlePill.x,titlePill.y,titlePill.x+titlePill.w,titlePill.y)
    pillGrad.addColorStop(0,macaron.rose)
    pillGrad.addColorStop(.5,macaron.peachLight)
    pillGrad.addColorStop(1,macaron.taroLight)
    box(c,titlePill.x,titlePill.y,titlePill.w,titlePill.h,19,pillGrad,'#DDA2B2',1.4)
    box(c,titlePill.x+2,titlePill.y+1.5,titlePill.w-4,titlePill.h-3,17.5,'','rgba(255,255,255,.75)',1)
    icon(c,'paw',titlePill.x+20,titlePill.y+19,12,'rgba(238,108,97,.45)')
    icon(c,'paw',titlePill.x+titlePill.w-20,titlePill.y+19,12,'rgba(176,133,194,.52)')
    label(c,'游戏设置',195,225,21,macaron.ink,true,'center')

    // 独立音乐 / 音效磨砂奶油胶囊行。
    box(c,50,310,290,56,18,'rgba(255,255,255,.72)','rgba(220,185,205,.55)',1.2)
    oval(c,86,338,18,18,macaron.peachLight)
    icon(c,'music',86,338,20,macaron.ink)
    label(c,'音乐',146,338,19,macaron.ink,true,'center')
    this.drawSwitch(c,musicSwitch,!this.save.musicMuted)

    box(c,50,390,290,56,18,'rgba(255,255,255,.72)','rgba(186,212,235,.60)',1.2)
    oval(c,86,418,18,18,macaron.skyLight)
    icon(c,this.save.sfxMuted?'mute':'sound',86,418,20,macaron.ink)
    label(c,'音效',146,418,19,macaron.ink,true,'center')
    this.drawSwitch(c,sfxSwitch,!this.save.sfxMuted)

    // 卡片底部轻盈猫爪装饰点。
    oval(c,168,484,4,4,macaron.peach)
    icon(c,'paw',195,484,15,'rgba(213,181,223,.72)')
    oval(c,222,484,4,4,macaron.mint)

    // 底部三枚马卡龙水彩渐变胶囊按钮：返回首页 / 重新开始（消耗一颗爱心） / 继续游戏。
    const btn=(r:Rect,title:string,top:string,bottom:string,rim:string,ink:string)=>{
      raised(c,r,16,top,bottom,rim,4)
      box(c,r.x+4,r.y+4,r.w-8,r.h-8,12.5,'','rgba(255,255,255,.68)',1.2)
      label(c,title,r.x+r.w/2,r.y+r.h/2,19,ink,true,'center',r.w-18)
    }
    btn(settingsHomeBtn,'返回首页',macaron.skyLight,macaron.sky,'#72A4CA','#2D4A63')
    heart(c,settingsHomeBtn.x+settingsHomeBtn.w-8,settingsHomeBtn.y+4,16.5,macaron.white)
    heart(c,settingsHomeBtn.x+settingsHomeBtn.w-8,settingsHomeBtn.y+4,14.5,macaron.coral)
    label(c,'-1',settingsHomeBtn.x+settingsHomeBtn.w-8,settingsHomeBtn.y+3,12,macaron.white,true,'center')
    btn(settingsRestartBtn,'重新开始',macaron.mintLight,macaron.mint,'#7FB06B','#335238')
    heart(c,settingsRestartBtn.x+settingsRestartBtn.w-8,settingsRestartBtn.y+4,16.5,macaron.white)
    heart(c,settingsRestartBtn.x+settingsRestartBtn.w-8,settingsRestartBtn.y+4,14.5,macaron.coral)
    label(c,'-1',settingsRestartBtn.x+settingsRestartBtn.w-8,settingsRestartBtn.y+3,12,macaron.white,true,'center')
    btn(settingsResumeBtn,'继续游戏',macaron.lemonLight,macaron.peach,'#D68D80',macaron.ink)
  }
  private dialog(c: Ctx, bounds: Rect, now: number) {
    if (this.modal==='hintIntro') {
      const cy=this.height/2-18
      spotlight(c,bounds,[this.toolRect(0)],now)
      // 绸带燕尾与说明卡围绕灯泡排版，底部聚光窗完整露出新的左下「提示」按钮。
      for (const side of [-1,1]) {
        c.save(); c.translate(195,cy-132); c.scale(side,1); c.beginPath()
        c.moveTo(65,-10); c.lineTo(106,-10); c.lineTo(95,4); c.lineTo(106,21); c.lineTo(65,21)
        c.closePath(); c.fillStyle='#416E55'; c.fill(); c.restore()
      }
      raised(c,{x:119,y:cy-157,w:152,h:45},8,'#8BBC99','#4E8668','#365D4D',3)
      label(c,'提示',195,cy-134,25,'#FFFBE9',true,'center')
      const glow=c.createRadialGradient(195,cy,12,195,cy,106)
      glow.addColorStop(0,'rgba(255,225,132,.85)'); glow.addColorStop(1,'rgba(255,225,132,0)')
      c.fillStyle=glow; c.fillRect(89,cy-106,212,212)
      this.drawSunburst(c,195,cy,88,14,now/5200,.25)
      c.save(); c.translate(195,cy); c.scale(3.2,3.2); toolArt(c,'hint',0,0); c.restore()
      sparkle(c,135,cy-31,8,'#FFF4BB'); sparkle(c,254,cy+22,6,'#FFE1A2')
      raised(c,{x:43,y:cy+89,w:304,h:58},14,'#FFF9E4','#F6E2BF','#BB925D',3)
      box(c,49,cy+95,292,46,10,'','#DAC094')
      label(c,'使用后提示一次正确的拼图位置',195,cy+118,17,t.ink,true,'center')
      c.save(); c.globalAlpha=.84+.16*Math.sin(now/260)
      label(c,'点击任意位置继续',195,this.height-96,17,'#FFFFFF',true,'center'); c.restore()
      return
    }
    if (this.modal==='settings') {
      const scrim=c.createLinearGradient(bounds.x,bounds.y,bounds.x,bounds.y+bounds.h)
      scrim.addColorStop(0,'rgba(88,63,75,.56)')
      scrim.addColorStop(.5,'rgba(98,74,96,.60)')
      scrim.addColorStop(1,'rgba(74,64,92,.62)')
      c.fillStyle=scrim; c.fillRect(bounds.x,bounds.y,bounds.w,bounds.h)
      this.drawWatercolorBloom(c,195,this.height*.35,210,macaron.peachLight,.14)
      this.drawWatercolorBloom(c,195,this.height*.70,210,macaron.taroLight,.12)
      c.translate(0,(this.height-844)/2)
      this.drawSettings(c,now)
      return
    }
    if (this.modal==='timeout') {
      this.drawTimeoutModal(c, bounds, now)
      return
    }
    c.fillStyle='rgba(76,56,88,.58)'; c.fillRect(bounds.x,bounds.y,bounds.w,bounds.h)
    if (this.modal==='original') {
      raised(c,{x:9,y:11,w:372,h:this.height-25},20,'#FFF9F5',macaron.peachLight,'#D5AFC0',4)
      box(c,14,16,362,this.height-35,16,'','rgba(255,255,255,.68)',1.2)
      icon(c,'picture',72,40,20,macaron.inkSoft)
      label(c,this.level.name,195,40,21,macaron.ink,true,'center')
      this.framedPrint(c,{x:26,y:70,w:338,h:this.height-144})
      label(c,'轻点任意处收起原图',195,this.height-39,14,macaron.inkSoft,false,'center')
      return
    }
    c.translate(0,(this.height-844)/2)
    raised(c,{x:28,y:224,w:334,h:397},24,'#FFF9F5',macaron.taroLight,'#CCA9BE',5)
    box(c,33,229,324,387,20,'','rgba(255,255,255,.68)',1.2)
    if (this.modal==='quitConfirm') {
      heart(c,195,286,21,'#D95B66')
      label(c,'-1',195,284.5,14,'#FFFFFF',true,'center')
      label(c,'确定退出挑战？',195,334,24,t.ink,true,'center')
      const hearts = this.save.stamina.hearts
      label(c, hearts > 0 ? '中途退出挑战将扣除 1 颗爱心' : '当前爱心已为 0，退出后需补充爱心', 195, 376, 15.5, '#A84852', true, 'center', 298)
      label(c, `当前剩余爱心：${hearts} / ${MAX_HEARTS}`, 195, 408, 14, t.muted, true, 'center', 298)
      icon(c,'close',324,271,18)
      popupButton(c,quitConfirmBtn,{ elapsed: now, pressure: 0 },'quit-confirm','确认退出（-1 爱心）','pink',{ size: 17 })
      popupButton(c,quitCancelBtn,{ elapsed: now, pressure: 0 },'quit-cancel','继续挑战','green',{ size: 18 })
      return
    }
    if (this.modal==='magnetAd' || this.modal==='magnetWatching') {
      c.save(); c.translate(195,326); c.scale(2.2,2.2); toolArt(c,'magnet',0,0); c.restore()
      label(c,this.modal==='magnetWatching'?'正在观看激励视频':'补充磁铁道具',195,400,24,t.ink,true,'center')
      label(c,'完成一次观看，获得 1 次磁铁（自动拼好 2 块）。',195,460,14,t.muted,false,'center',298)
      if (this.modal==='magnetAd') icon(c,'close',323,270,18)
    } else {
      kitten(c,133,290,1)
      label(c,this.modal==='watching'?'正在观看激励视频':'补充拼图提示',195,400,24,t.ink,true,'center')
      label(c,'完成一次观看，即可获得 2 次提示。',195,460,15,t.muted,false,'center')
      if (this.modal==='ad') icon(c,'close',323,270,18)
    }
    const watching=this.modal==='watching' || this.modal==='magnetWatching'
    raised(c,primary,14,watching?'#ABB59D':'#78AA85',watching?'#91A088':'#467D60','#45694F')
    const caption=watching?'观看中…':this.modal==='magnetAd'?'观看广告  +1':'观看广告  +2'
    label(c,caption,195,572,16,'#FFF9E7',true,'center')
  }

  // 独立矢量光泽爱心（粉色存活态 / 灰色失去态，先实色铺底再叠渐变，严格兼容 Helium）
  private drawGlossyTimeoutHeart(c: Ctx, cx: number, cy: number, size: number, pink: boolean, cracked = false) {
    c.save()
    c.translate(cx, cy)
    c.beginPath()
    c.moveTo(0, size * 0.62)
    c.bezierCurveTo(-size * 1.18, size * 0.04, -size * 1.05, -size * 0.92, -size * 0.44, -size * 0.72)
    c.bezierCurveTo(-size * 0.16, -size * 0.62, -size * 0.04, -size * 0.42, 0, -size * 0.28)
    c.bezierCurveTo(size * 0.04, -size * 0.42, size * 0.16, -size * 0.62, size * 0.44, -size * 0.72)
    c.bezierCurveTo(size * 1.05, -size * 0.92, size * 1.18, size * 0.04, 0, size * 0.62)
    c.closePath()
    const g = c.createLinearGradient(0, -size * 0.75, 0, size * 0.65)
    if (pink) {
      g.addColorStop(0, '#FFABB7')
      g.addColorStop(0.55, '#F57486')
      g.addColorStop(1, '#DF5367')
    } else {
      g.addColorStop(0, '#CCC5C1')
      g.addColorStop(0.55, '#ACA4A0')
      g.addColorStop(1, '#8C8480')
    }
    fillGradient(c, pink ? '#F57486' : '#ACA4A0', g)
    c.strokeStyle = pink ? '#9E4352' : '#6A625F'
    c.lineWidth = 1.65
    c.lineJoin = 'round'
    c.stroke()
    // 左上晶莹高光小点
    oval(c, -size * 0.36, -size * 0.36, size * 0.19, size * 0.12, pink ? 'rgba(255,255,255,.68)' : 'rgba(255,255,255,.42)')
    if (cracked) {
      // 抖动结束瞬间出现锯齿裂纹，准备爆裂成 10 枚粉色碎片
      c.beginPath()
      c.moveTo(0, -size * 0.30)
      c.lineTo(-size * 0.16, -size * 0.05)
      c.lineTo(size * 0.14, size * 0.12)
      c.lineTo(-size * 0.08, size * 0.36)
      c.lineTo(size * 0.04, size * 0.56)
      c.strokeStyle = '#6D2634'
      c.lineWidth = 1.85
      c.lineCap = 'round'
      c.lineJoin = 'round'
      c.stroke()
    }
    c.restore()
  }

  private drawTimeoutCat(c: Ctx, elapsed: number) {
    const catW = 154, catH = 107
    const catX = 195 - catW / 2, catY = 110
    const catImg = getTimeoutCatSprite()
    const size = imageSize(catImg)
    const { w, h } = TIMEOUT_CAT_CELL
    const sheet = size?.w === w * 2 && size.h === h * 2

    // 所有相位从弹窗开启时间推算，跳帧或再次超时都不会继承上次的表情。
    const sigh = progress(elapsed - 3850, 500)
    const folded = smoothStep(sigh)
    const cycle = Math.max(0, elapsed - 4350) % 2800
    // 前 1.5 秒睁眼，接下来 1 秒含 160ms 闭眼淡切，最后 300ms 舒展睁眼。
    const closed = elapsed < 4350
      ? smoothStep(progress(elapsed - 1450, 160)) * (1 - folded)
      : smoothStep(progress(cycle - 1500, 160)) * (1 - smoothStep(progress(cycle - 2500, 300)))
    const dipping = sheet && sigh > 0 && sigh < 1
    const dip = dipping ? 1.8 * Math.sin(Math.PI * sigh) ** 2 : 0
    // 只压缩爪尖上方的头部，精灵第 135 行以下始终贴住胶囊，不随叹气起伏。
    const headRows = 135
    const headH = catH * headRows / h
    if (catImg && sheet) {
      enableCrispSampling(c)
      const drawFrame = (frame: number, opacity: number) => {
        if (opacity <= 0) return
        const sx = (frame % 2) * w, sy = frame >= 2 ? h : 0
        c.save()
        c.globalAlpha *= opacity
        if (dipping) {
          c.drawImage(catImg, sx, sy, w, headRows, catX, catY + dip, catW, headH - dip)
          c.drawImage(catImg, sx, sy + headRows, w, h - headRows, catX, catY + headH, catW, catH - headH)
        } else {
          c.drawImage(catImg, sx, sy, w, h, catX, catY, catW, catH)
        }
        c.restore()
      }
      if (dipping) {
        // 两态耳朵轮廓不同，旧耳要渐隐；延后底层淡出，减轻叠绘时脸部透底。
        drawFrame(1, 1 - folded ** 3)
        drawFrame(2, folded)
      } else {
        // 同一耳型轮廓重合，保留不透明底图，只淡入闭眼层，避免眨眼时整张脸闪烁。
        const openFrame = folded === 1 ? 2 : 0
        if (closed < 1) drawFrame(openFrame, 1)
        drawFrame(openFrame + 1, closed)
      }
    } else if (catImg && size) {
      // 缓存中的旧版 320×221 只有一张脸，整图缩放，避免裁到空白区域。
      enableCrispSampling(c)
      c.drawImage(catImg, catX, catY, catW, catH)
    } else {
      // 解码前仍用原有矢量猫，保证失败提示随时可见。
      catFace(c, this.mascotBreed(), 195, 180, 0.44, 0)
    }

    // 眼角跟随耳型和头部的压缩量，旧单帧沿用原来的眼距。
    const eyeOffset = catH * (sheet ? 0.62 + 0.02 * folded : 0.61)
    const eyeY = catY + eyeOffset + dip * (1 - eyeOffset / headH)
    for (const side of [-1, 1]) {
      const eyeX = catX + catW * (0.5 + side * (sheet ? 0.17 : 0.11))
      if (sheet && closed > 0) {
        // 闭眼时保留一层浅蓝泪膜，白色反光随呼吸起伏，左右略错峰。
        const pulse = 0.5 + 0.5 * Math.sin(elapsed * Math.PI / 750 + side * 0.45)
        c.save()
        c.globalAlpha *= closed * (0.55 + 0.4 * pulse)
        oval(c, eyeX, eyeY, 5.1, 1.8, 'rgba(160,222,255,.46)')
        oval(c, eyeX - 1.2, eyeY - 0.6, 1.1, 0.85, '#FFFFFF')
        c.restore()
      }
      // 首次闭眼先蓄泪，左右相隔 300ms。独立于眨眼的周期让睁眼后仍有余泪。
      const dt = elapsed - (side < 0 ? 2500 : 2800)
      if (dt >= 0) this.drawTeardrop(c, eyeX, eyeY, side, dt % 2400)
    }
  }

  private drawTeardrop(c: Ctx, x: number, y: number, side: number, phase: number) {
    // 余下 920ms 留空，不创建不可见的路径或渐变。
    if (phase <= 0 || phase >= 1480) return
    const scale = smoothStep(progress(phase, 400))
    const slide = progress(phase - 400, 650)
    const fall = progress(phase - 1050, 430)
    // 滑动时由 +4 到 +48，脱离后保留原有纵向速度，再加速落到 +92。
    const dy = 4 * scale + 44 * slide * slide * (2 - slide) + 44 * fall * (0.66 + 0.34 * fall)
    const dx = side * 5 * slide * (2 - slide)
    const fade = smoothStep(progress(phase - 1230, 250))
    c.save()
    c.globalAlpha *= 0.82 * (1 - fade)
    c.translate(x + dx, y + dy)
    // 水丝随滑动拉长，脱离后快速收回，悬空段只留下独立水滴。
    const tail = slide * (1 - progress(phase - 1050, 120))
    if (tail > 0) {
      c.beginPath()
      c.moveTo(-side * 2 * tail, -4 - 16 * tail)
      c.quadraticCurveTo(-side * 0.4, -9, 0, -2)
      c.strokeStyle = 'rgba(158,219,253,.55)'
      c.lineWidth = 1.4 * tail
      c.lineCap = 'round'
      c.stroke()
    }
    c.scale(scale, scale * (1 + 0.25 * slide))
    c.beginPath()
    c.moveTo(0, -5.6)
    c.bezierCurveTo(0.8, -2.4, 3.2, -0.7, 3.2, 2)
    c.bezierCurveTo(3.2, 6.3, -3.2, 6.3, -3.2, 2)
    c.bezierCurveTo(-3.2, -0.7, -0.8, -2.4, 0, -5.6)
    c.closePath()
    const g = c.createLinearGradient(0, -5, 0, 5.5)
    g.addColorStop(0, '#E2F6FF')
    g.addColorStop(0.55, '#9BD8FD')
    g.addColorStop(1, '#65B5EE')
    // Helium 需要在同一路径先铺实色，避免渐变继承拖尾的透明度。
    fillGradient(c, '#9BD8FD', g)
    c.strokeStyle = 'rgba(98,173,226,.75)'
    c.lineWidth = 0.75
    c.stroke()
    oval(c, -0.95, -0.4, 0.86, 1.15, '#FFFFFF')
    c.restore()
  }

  // 三层结构「时间到啦」失败弹窗：
  // Layer 3：半透明深色蒙版 + 0.35s ease-out-back 入场本体 + 1.2s 主按钮呼吸
  // Layer 2：5 颗独立爱心排（0.3s 后第 N 颗抖动 ±3px 0.25s -> 裂纹 -> 10 枚粉色碎片 0.5s 飞溅掉落，仅播一次）
  // Layer 1：前爪固定的四帧布偶猫，闭眼泪光与双眼错峰滑落的水滴。
  private drawTimeoutModal(c: Ctx, bounds: Rect, now: number) {
    const openedAt = this.timeoutOpenedAt ?? now
    const elapsed = Math.max(0, now - openedAt)
    const enterP = progress(elapsed, 350)
    const enterAlpha = enterP
    const enterScale = 0.8 + 0.2 * easeOutBack(enterP)

    // 背景半透明深色蒙版
    c.save()
    c.fillStyle = `rgba(42,26,38,${(0.58 * Math.min(1, enterAlpha * 1.25)).toFixed(3)})`
    c.fillRect(bounds.x, bounds.y, bounds.w, bounds.h)

    // 垂直居中到安全视口，再围绕弹窗中心执行 0.35s ease-out-back 弹入
    c.translate(0, (this.height - 844) / 2)
    c.globalAlpha = enterAlpha
    c.translate(195, 422)
    c.scale(enterScale, enterScale)
    c.translate(-195, -422)

    // ===== Layer 3：弹窗本体层 =====
    const panel: Rect = { x: 28, y: 230, w: 334, h: 382 }
    // 外阴影 + 立体底边 + 柔粉蜜桃外软框（1:1 还原 06-时间到啦.webp）
    box(c, panel.x, panel.y + 8, panel.w, panel.h, 30, 'rgba(72,38,32,.26)')
    box(c, panel.x, panel.y + 4, panel.w, panel.h, 30, '#D49F92', '#87594B', 2.2)
    box(c, panel.x, panel.y, panel.w, panel.h, 30, '')
    const outerGrad = enamel(c, panel.y, panel.h, '#FCE4DE', '#F6CFC6')
    fillGradient(c, '#FCE4DE', outerGrad)
    c.strokeStyle = '#8C5D4F'
    c.lineWidth = 2.3
    c.stroke()

    // 内层温润奶油面板
    const inner: Rect = { x: panel.x + 12, y: panel.y + 12, w: panel.w - 24, h: panel.h - 24 }
    box(c, inner.x, inner.y, inner.w, inner.h, 22, '')
    const innerGrad = enamel(c, inner.y, inner.h, '#FFF9F1', '#FCF0E1')
    fillGradient(c, '#FFF9F1', innerGrad)
    c.strokeStyle = '#EBCBC0'
    c.lineWidth = 1.4
    c.stroke()

    // 四角装饰：顶部左右星光、底部左右粉嫩猫爪与星点
    sparkle(c, inner.x + 16, inner.y + 26, 7.5, '#F9C96E')
    sparkle(c, inner.x + inner.w - 16, inner.y + 26, 7.5, '#FFFFFF')
    popupIcon(c, 'paw', inner.x + 18, inner.y + inner.h - 20, 18, '#F29CA8')
    popupIcon(c, 'paw', inner.x + inner.w - 18, inner.y + inner.h - 20, 18, '#F29CA8')
    sparkle(c, inner.x + 34, inner.y + inner.h - 12, 3.2, '#F7B3BD')
    sparkle(c, inner.x + inner.w - 34, inner.y + inner.h - 12, 3.2, '#F7B3BD')

    // 顶部粉色果冻标题胶囊「时间到啦」（双侧猫爪 + 粗白描边深可可字）
    const titlePill: Rect = { x: 82, y: 209, w: 226, h: 46 }
    jelly(c, titlePill, 'title', 23, 2.8)
    popupIcon(c, 'paw', titlePill.x + 24, titlePill.y + 23, 18, '#EA8C9F')
    popupIcon(c, 'paw', titlePill.x + titlePill.w - 24, titlePill.y + 23, 18, '#EA8C9F')
    sparkle(c, titlePill.x + 42, titlePill.y + 12, 3.4, '#FFFFFF')
    sparkle(c, titlePill.x + titlePill.w - 42, titlePill.y + 34, 3.4, '#FFFFFF')
    popupText(c, '时间到啦', 195, titlePill.y + 26, 26, '#53332A', true, 148, '#FFFFFF', 0.8)

    // 扣血文案（1:1 对齐参考图）
    popupText(c, this.timeoutLoss, 195, 308, 17.5, cocoa.title, true, 296)

    // ===== Layer 2：5 颗独立爱心排层（0.3s 后抖动 0.25s -> 裂纹 -> 10 粒子碎裂 0.5s，仅播一次） =====
    const heartY = 354
    const heartSpacing = 38
    const brokenIdx = this.timeoutHeartBroken ? this.timeoutHeartsAfter : -1
    const shakeStart = 300
    const crackStart = 480
    const shatterStart = 550
    const shatterDur = 500
    for (let i = 0; i < MAX_HEARTS; i++) {
      const hx = 195 + (i - 2) * heartSpacing
      if (i === brokenIdx) {
        if (elapsed < shakeStart) {
          this.drawGlossyTimeoutHeart(c, hx, heartY, 15, true, false)
        } else if (elapsed < shatterStart) {
          const sp = (elapsed - shakeStart) / (shatterStart - shakeStart)
          const dx = Math.sin(sp * Math.PI * 6) * 3
          this.drawGlossyTimeoutHeart(c, hx + dx, heartY, 15, true, elapsed >= crackStart)
        } else {
          // 碎裂后原位置留下灰色爱心（只播一次，不循环）
          this.drawGlossyTimeoutHeart(c, hx, heartY, 15, false, false)
        }
      } else {
        const isPink = i < this.timeoutHeartsAfter
        this.drawGlossyTimeoutHeart(c, hx, heartY, 15, isPink, false)
      }
    }

    // 碎裂粉色碎片粒子（10 枚，0.5s 带重力下落 + 旋转 + 淡出，仅播放一次）
    if (brokenIdx >= 0 && elapsed >= shatterStart && elapsed < shatterStart + shatterDur) {
      const u = (elapsed - shatterStart) / shatterDur
      const sec = (elapsed - shatterStart) / 1000
      const originX = 195 + (brokenIdx - 2) * heartSpacing
      const fade = Math.max(0, Math.pow(1 - u, 1.15))
      c.save()
      c.globalAlpha *= fade
      for (let i = 0; i < HEART_SHARDS.length; i++) {
        const s = HEART_SHARDS[i]
        const px = originX + s.vx * sec
        const py = heartY + s.vy * sec + 0.5 * 260 * sec * sec
        const angle = s.rot + s.spin * sec
        const r = s.size * (1 - 0.25 * u)
        c.save()
        c.translate(px, py)
        c.rotate(angle)
        c.beginPath()
        if (i % 2 === 0) {
          c.moveTo(0, -r)
          c.lineTo(r * 0.9, r * 0.55)
          c.lineTo(-r * 0.75, r * 0.75)
        } else {
          c.moveTo(-r * 0.85, -r * 0.55)
          c.lineTo(r * 0.85, -r * 0.35)
          c.lineTo(r * 0.3, r * 0.85)
          c.lineTo(-r * 0.65, r * 0.5)
        }
        c.closePath()
        c.fillStyle = s.color
        c.fill()
        c.strokeStyle = '#A84757'
        c.lineWidth = 0.85
        c.stroke()
        c.restore()
      }
      c.restore()
    }

    // 剩余续时次数或广告提示小字
    const leftExtends = Math.max(0, MAX_EXTEND_ADS - this.extendAdsUsed)
    const noteText = this.rewardNote || (this.canExtendByAd
      ? `本局还可看广告续时 ${leftExtends} / ${MAX_EXTEND_ADS} 次`
      : `本局 ${MAX_EXTEND_ADS} 次续时已用完，请重新挑战`)
    popupText(c, noteText, 195, 394, 13, this.canExtendByAd ? cocoa.hint : '#B44B55', !this.canExtendByAd, 290)

    // 主按钮「看广告续时 +1分钟」（1.2s 循环呼吸动画 scale 1 <-> 1.03；满 2 次后置灰禁用）
    if (this.canExtendByAd) {
      const breathe = 1 + 0.015 * (1 - Math.cos((elapsed * Math.PI * 2) / 1200))
      const bcx = extendButton.x + extendButton.w / 2
      const bcy = extendButton.y + extendButton.h / 2
      c.save()
      c.translate(bcx, bcy)
      c.scale(breathe, breathe)
      c.translate(-bcx, -bcy)
      // 暖杏橘糖果质感主按钮（1:1 对齐参考图）
      jelly(c, extendButton, 'yellow', 25, 3.6)
      popupIcon(c, 'play', extendButton.x + 56, bcy, 21, '#B45C25')
      popupText(c, '看广告续时 +1分钟', bcx + 12, bcy + 0.5, 19.5, '#FFFFFF', true, 198, '#8E491E')
      sparkle(c, extendButton.x + extendButton.w - 22, extendButton.y + 12, 6, '#FFFDF5')
      sparkle(c, extendButton.x + extendButton.w - 13, extendButton.y + 22, 3, '#FFF6DC')
      c.restore()
    } else {
      popupButton(c, extendButton, { elapsed, pressure: 0 }, 'extend', `续时次数已用完（${MAX_EXTEND_ADS}/${MAX_EXTEND_ADS}）`, 'muted', { enabled: false, size: 16 })
    }

    // 次按钮「重新挑战」（暖奶油鹅黄糖果按钮，1:1 对齐参考图）
    const rr = restartButton
    box(c, rr.x, rr.y + 5.5, rr.w, rr.h, 23, 'rgba(122,65,42,.18)')
    box(c, rr.x, rr.y + 3, rr.w, rr.h, 23, '#C28A3A', '#9A6526', 1.8)
    box(c, rr.x, rr.y, rr.w, rr.h, 23, '')
    const reGrad = enamel(c, rr.y, rr.h, '#FFF5B8', '#FFD068')
    fillGradient(c, '#FFE48C', reGrad)
    c.strokeStyle = '#A66F29'
    c.lineWidth = 1.9
    c.stroke()
    box(c, rr.x + 2.5, rr.y + 2.2, rr.w - 5, rr.h - 5, 20.5, '', 'rgba(255,255,255,.72)', 1.2)
    popupText(c, '重新挑战', rr.x + rr.w / 2, rr.y + rr.h / 2 + 0.5, 18.5, '#54342B', true, rr.w - 20)

    // 底部「返回主页」文字链接与细下划线
    popupText(c, '返回主页', 195, 568, 16, '#6E4A3E', true)
    c.beginPath()
    c.moveTo(161, 580)
    c.lineTo(229, 580)
    c.strokeStyle = 'rgba(110,74,62,.65)'
    c.lineWidth = 1.3
    c.stroke()

    // 最后叠绘猫咪和泪珠，让泪珠能从脸颊滑过标题再落入卡片留白。
    this.drawTimeoutCat(c, elapsed)
    c.restore()
  }
}
