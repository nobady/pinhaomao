import {
  ADOPTION_MILESTONES,
  canAdoptByAd,
  canAdoptFree,
  clearedLevelsCount,
  levelsUntilNextAdoption,
  nextAdoptionAdProgress,
  nextAdoptionAdTarget,
  nextAdoptionCoinCost,
  nextAdoptionMilestone
} from '../core/catCare'
import type { Point, Save } from '../core/types'
import { breeds } from '../data/cats'
import { drawBreedPortrait, drawCat } from './catArt'
import { box, icon, inside, oval, sparkle, type Ctx, type Rect } from './drawUtils'
import { candyCard, checkSeal, cocoa, gradientBox, hitBox, popupButton, popupShell, popupText } from './popupStyle'
import { popupIcon } from './popupIcons'
import type { PopupFrame } from './popupMotion'

const MODAL_H = 568
const card = (i: number): Rect => ({ x: 28 + 56 * i, y: 312, w: 52, h: 66 })
const closeHit: Rect = { x: 314, y: 10, w: 48, h: 46 }
const nameField: Rect = { x: 34, y: 266, w: 180, h: 36 }
const renameBtn: Rect = { x: 222, y: 265, w: 134, h: 38 }
// 双行按钮向上下等量加厚，保留原有按压中心及底部提示空间。
const confirmBtn: Rect = { x: 34, y: 490, w: 322, h: 50 }
const adBtn: Rect = { x: 34, y: 490, w: 162, h: 50 }
const coinBtn: Rect = { x: 204, y: 490, w: 152, h: 50 }

function modalScale(height: number): number {
  return Math.min(1, Math.max(0.76, (height - 20) / (MODAL_H + 18)))
}

function toLocal(point: Point, height: number): Point {
  const s = modalScale(height)
  return {
    x: (point.x - 195) / s + 195,
    y: (point.y - height / 2) / s + MODAL_H / 2
  }
}

export class AdoptionModal {
  profile: typeof breeds[number]
  name: string
  note = ''
  private noteAt = 0

  constructor(private readonly save: Save) {
    this.profile = breeds.find(b => !this.owned(b.id)) ?? breeds[0]
    this.name = this.profile.names[0]
  }

  private owned(id: string) {
    return this.save.cats.some(cat => cat.breed === id)
  }

  setNote(text: string, now = Date.now()) {
    this.note = text
    this.noteAt = now
  }

  actionAt(point: Point, height: number) {
    // 卡片始终在安全区等比居中，命中和绘制共用同一原点与缩放。
    const p = toLocal(point, height)
    // 输入框和换名按钮的视觉高度保持不变，短屏缩放后也补齐 44px 热区。
    const hit = (r: Rect) => inside(p, hitBox(r, modalScale(height)))
    if (hit(closeHit)) return 'dismiss'
    if (hit(nameField)) return 'edit-name'
    if (hit(renameBtn)) return 'rename'
    const i = breeds.findIndex((b, idx) => !this.owned(b.id) && hit(card(idx)))
    if (i >= 0) return 'breed-' + breeds[i].id

    if (this.save.cats.length >= breeds.length) return undefined
    const free = canAdoptFree(this.save)
    const byAd = canAdoptByAd(this.save)
    if (free || byAd) {
      if (hit(confirmBtn)) return 'confirm'
      return undefined
    }
    // 第 1 只猫须先通第 1 关；第 2–6 只猫未达通关里程碑时提供「看广告 / 小鱼干」双通道提前领养。
    if (this.save.cats.length > 0) {
      if (hit(adBtn)) return 'adopt-ad'
      if (hit(coinBtn)) {
        const cost = nextAdoptionCoinCost(this.save)
        if (this.save.coins >= cost) return 'confirm-coins'
        return 'adopt-coins-short'
      }
    }
    return undefined
  }

  choose(action: string) {
    if (action === 'rename') {
      // 排除现名再抽取，即使随机源总返回同一值也能立即换名。
      const choices = this.profile.names.filter(n => n !== this.name)
      this.name = choices[Math.floor(Math.random() * choices.length)]
    } else {
      const b = breeds.find(item => action === 'breed-' + item.id && !this.owned(item.id))
      if (b) {
        this.profile = b
        this.name = b.names[0]
      }
    }
  }

  draw(c: Ctx, height: number, now: number, frame: PopupFrame) {
    const s = modalScale(height)
    c.save()
    c.translate(195, height / 2)
    c.scale(s, s)
    c.translate(-195, -MODAL_H / 2)
    // 预览已有完整猫咪，标题只保留双爪和独立计数，避免重复顶猫。
    popupShell(c, { x: 17, y: 3, w: 356, h: MODAL_H - 6 }, '猫咪领养中心', closeHit, frame, 'adoption')
    gradientBox(c, { x: 222, y: 19, w: 88, h: 27 }, 13.5, '#FFF7F1', '#FFDAD1', '#CE8B81')
    popupText(c, `已领养 ${this.save.cats.length}/${breeds.length}`, 266, 33, 13, cocoa.title, true)

    // 用选中猫咪的毛色衬底，保留原有猫屋精灵、动作和落脚位置。
    gradientBox(c, { x: 32, y: 58, w: 326, h: 182 }, 17, this.profile.tint, '#FFF3E5', '#EBD2BE')
    box(c, 34.5, 60.5, 321, 177, 15, '', '#FFF8EA', 1.2)
    oval(c, 195, 190, 86, 14, 'rgba(255,252,246,.76)')
    drawCat(c, this.profile, {}, 195, 148, 0.94, now)
    sparkle(c, 84, 118, 6.5, '#FFF9E3')
    sparkle(c, 294, 166, 4.8, '#FFF9E3')
    popupText(c, this.profile.title, 195, 223, 20, cocoa.title, true)
    popupText(c, this.profile.trait, 195, 252, 13.5)

    box(c, nameField.x, nameField.y, nameField.w, nameField.h, 15, '#FFFDFB', '#956858', 1.8)
    popupText(c, this.name, 93, 285, 18, cocoa.title, true, 102)
    icon(c, 'pencil', 158, 284, 15, cocoa.body)
    popupText(c, '自定义', 190, 285, 12)
    popupButton(c, renameBtn, frame, 'rename', '换个萌名', 'coral', { size: 17 })

    breeds.forEach((b, i) => {
      const r = card(i)
      const owned = this.owned(b.id)
      // 全部已领养时仍预览第一只，但不再显示可选的粉色勾章。
      const selected = !owned && b === this.profile
      if (selected) {
        box(c, r.x - 3, r.y - 3, r.w + 6, r.h + 7, 15, '#FFB1CA')
        candyCard(c, r, '#FFEFF4', '#FFCDDE', '#DF5D8A', 12)
      } else if (owned) candyCard(c, r, '#F5FFF1', '#E0F2DC', '#8ABB87', 12)
      else candyCard(c, r, '#FFFDF7', '#FFECD8', '#D6AF93', 12)
      drawBreedPortrait(c, b, r.x + r.w / 2, r.y + 23, 55, now)
      popupText(c, b.title, r.x + r.w / 2, r.y + 54, 13, cocoa.title, true, r.w - 4)
      if (owned || selected) checkSeal(c, r.x + r.w - 7, r.y + 7, 14, selected)
    })

    const cleared = clearedLevelsCount(this.save)
    const ownedCount = this.save.cats.length
    const allOwned = ownedCount >= breeds.length
    const free = canAdoptFree(this.save)
    const byAd = canAdoptByAd(this.save)
    const targetMilestone = nextAdoptionMilestone(this.save)
    const remLevels = levelsUntilNextAdoption(this.save)

    box(c, 30, 388, 330, 92, 12.5, '#FFF8F0', '#F0DED2', 1.5)
    const statusText = allOwned
      ? '全部 6 只小猫都已到家啦！'
      : free
        ? `已通 ${cleared} 关，免费解锁第 ${ownedCount + 1} 只猫咪！`
        : byAd
          ? `广告进度已集满，可免费领养第 ${ownedCount + 1} 只猫咪！`
          : `再通 ${remLevels} 关免费领养第 ${ownedCount + 1} 只猫（${cleared}/${targetMilestone}关）`
    popupText(c, statusText, 195, 407, 14.5, free || byAd ? '#33764A' : cocoa.body, true, 314)

    // 6 节点进度条
    const trackX = 56
    const trackW = 278
    const trackY = 438
    const stepW = trackW / (ADOPTION_MILESTONES.length - 1)
    // 计算连续填充比例（按 5 段里程碑平滑插值）
    let fillRatio = 0
    if (cleared >= ADOPTION_MILESTONES[ADOPTION_MILESTONES.length - 1]) {
      fillRatio = 1
    } else if (cleared >= ADOPTION_MILESTONES[0]) {
      for (let i = 0; i < ADOPTION_MILESTONES.length - 1; i++) {
        const a = ADOPTION_MILESTONES[i]
        const b = ADOPTION_MILESTONES[i + 1]
        if (cleared >= a && cleared <= b) {
          fillRatio = (i + (cleared - a) / (b - a)) / (ADOPTION_MILESTONES.length - 1)
          break
        }
      }
    }
    box(c, trackX, trackY - 3.75, trackW, 7.5, 3.75, '#F0E2DC')
    if (fillRatio > 0) {
      const fill = { x: trackX, y: trackY - 3.75, w: Math.max(7.5, trackW * fillRatio), h: 7.5 }
      gradientBox(c, fill, 3.75, '#7ED69B', '#4FBF7A')
    }

    // 仅一排节点，通关进度控制绿条，提前领养仅点亮对应名额的勾。
    ADOPTION_MILESTONES.forEach((ms, i) => {
      const nx = trackX + i * stepW
      const owned = i < ownedCount, next = i === ownedCount
      const fill = owned ? '#57BA7B' : next ? '#FFE0A2' : cleared >= ms ? '#8FD6A4' : '#DDC9BF'
      box(c, nx - 7.25, trackY - 7.25, 14.5, 14.5, 7.25, fill, '#FFFFFF', 1.5)
      if (owned) popupIcon(c, 'check', nx, trackY, 11)
      else if (next) popupIcon(c, 'paw', nx, trackY, 11, '#BD6B50')
      popupText(c, `${ms}关`, nx, 463, 12, owned ? '#438A5A' : next ? cocoa.title : cocoa.hint, owned || next, 42)
    })

    if (allOwned) {
      popupButton(c, confirmBtn, frame, 'confirm', '已领养全部 6 只小猫', 'green', { enabled: false, icon: 'check' })
    } else if (free || byAd) {
      popupButton(c, confirmBtn, frame, 'confirm', '免费领养带回家', 'green')
    } else if (ownedCount === 0) {
      popupButton(c, confirmBtn, frame, 'confirm', '通关第 1 关即可免费领养', 'green', { enabled: false })
    } else {
      // 原有阶梯与存档进度决定剩余次数，包括一次就可领养和已看过部分广告的情况。
      const watched = nextAdoptionAdProgress(this.save)
      const left = nextAdoptionAdTarget(this.save) - watched
      popupButton(c, adBtn, frame, 'adopt-ad', '看广告领养', 'pink', {
        icon: 'play', subtitle: `${watched ? '再看' : '看'} ${left} 次广告提前领养`
      })
      const cost = nextAdoptionCoinCost(this.save)
      const affordable = this.save.coins >= cost
      // 鱼干不足仍沿用原提示入口，禁用色只表达当前无法消费。
      popupButton(c, coinBtn, frame, 'confirm-coins', `${cost} 鱼干`, 'yellow', {
        enabled: affordable, icon: 'fish', subtitle: affordable ? '小鱼干提前领养' : `还差 ${cost - this.save.coins} 鱼干`
      })
    }

    if (this.note && now - this.noteAt < 3600) {
      popupText(c, this.note, 195, MODAL_H - 15, 11.5, cocoa.body, true, 324)
    }
    c.restore()
  }
}
