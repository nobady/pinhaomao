import type { Save } from './types'

export const MAX_HEARTS = 5
export const HEART_RECOVER_MS = 2 * 60 * 60 * 1000
export const freshStamina = (): Save['stamina'] => ({ hearts: MAX_HEARTS, nextRecoverAt: null })

export function syncStamina(save: Save, now: number): Save {
  const { hearts, nextRecoverAt } = save.stamina
  if (nextRecoverAt === null || now < nextRecoverAt) return save
  // 从原截止时间顺延，离线跨过多个周期也保留下一个周期的零头。
  const due = 1 + Math.floor((now - nextRecoverAt) / HEART_RECOVER_MS)
  const total = Math.min(MAX_HEARTS, hearts + due)
  return { ...save, stamina: { hearts: total, nextRecoverAt: total === MAX_HEARTS ? null : nextRecoverAt + due * HEART_RECOVER_MS } }
}

export function consumeHeart(save: Save, now: number) {
  const s = syncStamina(save, now)
  if (!s.stamina.hearts) return { save: s, consumed: false }
  // 只有满血后的第一次损失才启动倒计时，连续失败不推迟恢复。
  return { save: { ...s, stamina: { hearts: s.stamina.hearts - 1, nextRecoverAt: s.stamina.nextRecoverAt ?? now + HEART_RECOVER_MS } }, consumed: true }
}

export function addHeart(save: Save, amount: number, now: number): Save {
  const s = syncStamina(save, now)
  if (!Number.isSafeInteger(amount) || amount <= 0 || s.stamina.hearts === MAX_HEARTS) return s
  const hearts = Math.min(MAX_HEARTS, s.stamina.hearts + amount)
  return { ...s, stamina: { hearts, nextRecoverAt: hearts === MAX_HEARTS ? null : s.stamina.nextRecoverAt } }
}

export function formatHeartCountdown(stamina: Save['stamina'], now: number): string {
  if (stamina.nextRecoverAt === null) return '已满'
  // 不足一秒时向上取整，避免提前显示已到恢复时间。
  const sec = Math.max(0, Math.ceil((stamina.nextRecoverAt - now) / 1000))
  return [Math.floor(sec / 3600), Math.floor(sec / 60) % 60, sec % 60].map(n => String(n).padStart(2, '0')).join(':')
}
