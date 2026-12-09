import type { Save } from './types'
import { todayKey } from './douyinGrowth'
import { addHeart } from './stamina'

export const checkInRewards = [
  { coins: 10, label: '鱼干 +10' }, { snack: 1, label: '猫条 ×1' }, { hints: 1, label: '提示 +1' },
  { hearts: 1, label: '爱心 +1' }, { coins: 20, label: '鱼干 +20' }, { snack: 2, label: '猫条 ×2' },
  { hints: 2, label: '提示 +2' }
]
export function canCheckIn(save: Save, today: string) {
  return save.checkIn.claimedDays < checkInRewards.length && (!save.checkIn.lastDate || save.checkIn.lastDate < today)
}
export function claimCheckIn(save: Save, now: number): Save {
  const today = todayKey(now)
  if (!canCheckIn(save, today)) return save
  // 按累计天数取奖，隔天漏签不会跳过奖励；奖励和日期同次写盘。
  const day = save.checkIn.claimedDays, reward = checkInRewards[day]
  const s = addHeart(save, reward.hearts ?? 0, now)
  return { ...s, coins: s.coins + (reward.coins ?? 0), hintsLeft: s.hintsLeft + (reward.hints ?? 0),
    inventory: reward.snack ? { ...s.inventory, 猫条: (s.inventory['猫条'] ?? 0) + reward.snack } : s.inventory,
    checkIn: { claimedDays: day + 1, lastDate: today } }
}
