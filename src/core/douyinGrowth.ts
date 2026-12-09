import { addHeart, MAX_HEARTS, syncStamina } from './stamina'
import type { Save } from './types'

export function todayKey(now: Date | number = Date.now()): string {
  // 奖励随玩家本地自然日刷新，UTC 日期在午夜前后可能相差一天。
  const d = new Date(now)
  return [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-')
}

export const freshDaily = (date: string): Save['daily'] =>
  ({ date, sidebarClaimed: false, shareClaimed: false, shopAdCount: 0 })

export function syncDaily(save: Save, today: string): Save {
  return save.daily.date === today ? save : { ...save, daily: freshDaily(today) }
}

export function claimSidebarReward(save: Save, today: string, fromSidebar: boolean): Save {
  const s = syncDaily(save, today)
  // 来源和当日领取状态必须同时满足，跳转成功本身不能作为入账依据。
  if (!fromSidebar || s.daily.sidebarClaimed) return s
  return { ...s, coins: s.coins+20, inventory: { ...s.inventory, 猫条: (s.inventory['猫条'] ?? 0)+1 },
    daily: { ...s.daily, sidebarClaimed: true } }
}

export function claimShareReward(save: Save, today: string): Save {
  const s = syncDaily(save, today)
  // 视频和战绩共用一个首分享名额。
  if (s.daily.shareClaimed) return s
  return { ...s, coins: s.coins+15, daily: { ...s.daily, shareClaimed: true } }
}

export function claimShopAdReward(save: Save, today: string, kind: 'coins' | 'heart' = 'coins', now = Date.now()): Save {
  const s = syncDaily(save, today)
  if (s.daily.shopAdCount >= 3) return s
  // 福利与小店共用配额，广告结束时已自然回满则保留这次名额。
  const synced = syncStamina(s, now)
  if (kind === 'heart' && synced.stamina.hearts === MAX_HEARTS) return synced
  const awarded = kind === 'heart' ? addHeart(synced, 1, now) : { ...synced, coins: synced.coins + 30 }
  return { ...awarded, daily: { ...s.daily, shopAdCount: s.daily.shopAdCount+1 } }
}

export function claimMultiClearReward(save: Save, baseCoins: number, multiplier: number, alreadyClaimed: boolean): Save {
  // 基础奖励已在首通时入账；重玩、重复回调和非法金额均不能追加金币。
  if (alreadyClaimed || !Number.isSafeInteger(baseCoins) || baseCoins <= 0 ||
      !Number.isSafeInteger(multiplier) || multiplier < 2) return save
  const coins = save.coins + baseCoins * (multiplier - 1)
  return Number.isSafeInteger(coins) ? { ...save, coins } : save
}
