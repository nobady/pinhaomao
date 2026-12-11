import type { Save, UnlockAllState } from './types'

// 观看 3 次激励广告依次点亮 3 只小猫，集齐后限时 24 小时解锁全部关卡。
export const UNLOCK_ALL_REQUIRED_ADS = 3
export const UNLOCK_ALL_DURATION_MS = 24 * 60 * 60 * 1000

export const freshUnlockAll = (): UnlockAllState => ({ adsWatched: 0, expiresAt: null })

export function isAllLevelsUnlocked(save: Save, now = Date.now()): boolean {
  const expiresAt = save.unlockAll?.expiresAt
  return typeof expiresAt === 'number' && expiresAt > now
}

export function effectiveUnlockAllAds(save: Save, now = Date.now()): number {
  const state = save.unlockAll
  if (!state) return 0
  if (typeof state.expiresAt === 'number') {
    // 已激活期间三只小猫全部点亮；超过 24 小时到期后自动归零，支持再次集齐点亮。
    return state.expiresAt > now ? UNLOCK_ALL_REQUIRED_ADS : 0
  }
  return Math.max(0, Math.min(UNLOCK_ALL_REQUIRED_ADS, Math.floor(state.adsWatched)))
}

export function isLevelAccessible(save: Save, levelId: number, now = Date.now()): boolean {
  return levelId <= save.unlockedLevel || isAllLevelsUnlocked(save, now)
}

export function recordUnlockAllAd(
  save: Save,
  now = Date.now()
): { save: Save; unlockedNow: boolean; adsWatched: number; expiresAt: number | null } {
  if (isAllLevelsUnlocked(save, now)) {
    const expiresAt = save.unlockAll.expiresAt
    return { save, unlockedNow: false, adsWatched: UNLOCK_ALL_REQUIRED_ADS, expiresAt }
  }
  const currentAds = effectiveUnlockAllAds(save, now)
  const nextAds = Math.min(UNLOCK_ALL_REQUIRED_ADS, currentAds + 1)
  const unlockedNow = nextAds >= UNLOCK_ALL_REQUIRED_ADS
  const expiresAt = unlockedNow ? now + UNLOCK_ALL_DURATION_MS : null
  const next: Save = {
    ...save,
    unlockAll: { adsWatched: nextAds, expiresAt }
  }
  return { save: next, unlockedNow, adsWatched: nextAds, expiresAt }
}

export function formatUnlockAllCountdown(save: Save, now = Date.now()): string {
  const expiresAt = save.unlockAll?.expiresAt
  if (typeof expiresAt !== 'number' || expiresAt <= now) return ''
  const sec = Math.ceil((expiresAt - now) / 1000)
  const h = Math.floor(sec / 3600)
  const m = Math.floor((sec % 3600) / 60)
  const s = sec % 60
  return [h, m, s].map(n => String(n).padStart(2, '0')).join(':')
}
