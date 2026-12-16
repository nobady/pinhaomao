import { breeds, findItem } from '../data/cats'
import type { Breed, Cat, RoomPos, RoomSlot, Save } from './types'

// 6 只猫咪的阶梯通关免费领养里程碑（按名额自选未领养品种）
export const ADOPTION_MILESTONES = [1, 5, 15, 30, 50, 80] as const
// 未达对应通关数时，高额小鱼干提前领养的阶梯定价（第 1 只须先通第 1 关）
export const ADOPTION_COIN_COSTS = [0, 300, 600, 1000, 1600, 2400] as const
// 未达对应通关数时，观看激励视频提前领养的阶梯次数
export const ADOPTION_AD_REQUIREMENTS = [0, 1, 2, 2, 3, 3] as const
// 兼容旧引用：导出第二只猫的提前领养小鱼干价格
export const adoptionCost = ADOPTION_COIN_COSTS[1]
export const affectionProgress = (value: number) => {
  const level = 1 + Math.floor(value / 50)
  return { level, current: value % 50, needed: 50, total: value, nextTarget: level * 50 }
}
// 猫窝已移除亲密值成长系统；保留只读兼容导出以免影响其他模块的既有调用。
export const AFFECTION_PERKS = [] as const
export function puzzleCoinBonusRate(_save: Save) { return 0 }
export function hasExtraSnackPerk(_save: Save) { return false }

export const currentCat = (save: Save) => save.cats.find(cat => cat.id === save.selectedCatId)
export const firstLevelCleared = (save: Save) => save.completedLevels.includes(1) || save.unlockedLevel > 1

export const DOLLHOUSE_FLOORS = 4

export function ensureFloorRooms(save: Save): Partial<Record<RoomSlot, string>>[] {
  if (!Array.isArray(save.floorRooms)) save.floorRooms = []
  const needed = Math.max(DOLLHOUSE_FLOORS, save.cats.length)
  if (save.floorRooms.length === 0) {
    save.floorRooms.push({ ...(save.room ?? {}) })
  }
  while (save.floorRooms.length < needed) save.floorRooms.push({})
  save.room = save.floorRooms[0]
  return save.floorRooms
}

export function floorRoom(save: Save, floorIndex: number): Partial<Record<RoomSlot, string>> {
  const floors = ensureFloorRooms(save)
  const idx = Math.max(0, Math.min(floors.length - 1, floorIndex))
  return floors[idx]
}

export function ensureFloorRoomPos(save: Save): Partial<Record<RoomSlot, RoomPos>>[] {
  if (!Array.isArray(save.floorRoomPos)) save.floorRoomPos = []
  const needed = Math.max(DOLLHOUSE_FLOORS, save.cats.length)
  while (save.floorRoomPos.length < needed) save.floorRoomPos.push({})
  return save.floorRoomPos
}

export function floorRoomPositions(save: Save, floorIndex: number): Partial<Record<RoomSlot, RoomPos>> {
  const list = ensureFloorRoomPos(save)
  const idx = Math.max(0, Math.min(list.length - 1, floorIndex))
  return list[idx]
}

export function normalizeRoomRot(deg: number): number {
  if (!Number.isFinite(deg)) return 0
  let v = Math.round(deg) % 360
  if (v > 180) v -= 360
  if (v <= -180) v += 360
  return v === 0 ? 0 : v
}

export function setFloorRoomPos(save: Save, floorIndex: number, slot: RoomSlot, pos: RoomPos): boolean {
  if (!Number.isFinite(pos.nx) || !Number.isFinite(pos.ny)) return false
  const target = floorRoomPositions(save, floorIndex)
  const clamp = (v: number, lo: number, hi: number) => Math.round(Math.max(lo, Math.min(hi, v)) * 10000) / 10000
  const next: RoomPos = { nx: clamp(pos.nx, 0.03, 0.97), ny: clamp(pos.ny, 0.08, 0.97) }
  const rot = pos.rot !== undefined ? normalizeRoomRot(pos.rot) : 0
  if (rot !== 0) next.rot = rot
  if (pos.flip === true) next.flip = true
  target[slot] = next
  return true
}

export function clearFloorRoomPos(save: Save, floorIndex: number, slot: RoomSlot) {
  const target = floorRoomPositions(save, floorIndex)
  delete target[slot]
}

export function sanitizeCatName(raw: string): string | undefined {
  // 按 Unicode 码点截断，避免将表情或生僻汉字的代理对拆开。
  return Array.from(raw.trim()).slice(0, 8).join('').trimEnd() || undefined
}
export function renameCat(save: Save, rawName: string): boolean {
  const cat = currentCat(save), name = sanitizeCatName(rawName)
  if (!cat || !name || name === cat.name) return false
  cat.name = name
  return true
}

export function clearedLevelsCount(save: Save): number {
  // 旧档可能只记录最高解锁关。顺序解锁的前置关也计入已通关卡数。
  return Math.max(save.unlockedLevel - 1, save.completedLevels.length)
}
export function nextAdoptionMilestone(save: Save): number | null {
  if (save.cats.length >= breeds.length) return null
  return ADOPTION_MILESTONES[save.cats.length] ?? null
}
export function levelsUntilNextAdoption(save: Save): number {
  const target = nextAdoptionMilestone(save)
  if (target === null) return 0
  return Math.max(0, target - clearedLevelsCount(save))
}
export function nextAdoptionCoinCost(save: Save): number {
  if (save.cats.length >= breeds.length || canAdoptFree(save)) return 0
  return ADOPTION_COIN_COSTS[save.cats.length] ?? ADOPTION_COIN_COSTS[ADOPTION_COIN_COSTS.length - 1]
}
export function nextAdoptionAdTarget(save: Save): number {
  if (save.cats.length >= breeds.length || canAdoptFree(save)) return 0
  return ADOPTION_AD_REQUIREMENTS[save.cats.length] ?? ADOPTION_AD_REQUIREMENTS[ADOPTION_AD_REQUIREMENTS.length - 1]
}
export function nextAdoptionAdProgress(save: Save): number {
  const target = nextAdoptionAdTarget(save)
  if (target <= 0) return 0
  return Math.min(target, Math.max(0, Math.floor(save.adoptionAdProgress ?? 0)))
}
export function canAdoptFree(save: Save): boolean {
  const target = nextAdoptionMilestone(save)
  return target !== null && firstLevelCleared(save) && clearedLevelsCount(save) >= target
}
export function canAdoptByAd(save: Save): boolean {
  if (save.cats.length === 0 || save.cats.length >= breeds.length || !firstLevelCleared(save) || canAdoptFree(save)) return false
  const target = nextAdoptionAdTarget(save)
  return target > 0 && nextAdoptionAdProgress(save) >= target
}
export function canAdoptExtra(save: Save): boolean {
  if (save.cats.length === 0 || save.cats.length >= breeds.length || !firstLevelCleared(save)) return false
  return canAdoptFree(save) || canAdoptByAd(save) || save.coins >= nextAdoptionCoinCost(save)
}
export function recordAdoptionAd(save: Save): { watched: number; target: number; ready: boolean } {
  const target = nextAdoptionAdTarget(save)
  if (save.cats.length === 0 || save.cats.length >= breeds.length || !firstLevelCleared(save) || target <= 0) {
    return { watched: 0, target: 0, ready: canAdoptFree(save) }
  }
  const watched = Math.min(target, nextAdoptionAdProgress(save) + 1)
  save.adoptionAdProgress = watched
  return { watched, target, ready: watched >= target }
}
export function newCat(breed: Breed, name: string, adoptedAt: number): Cat {
  return {id:breed, breed, name, affection:0, hunger:50, mood:60, equipped:{}, adoptedAt}
}
export function adoptCat(
  save: Save,
  breed: Breed,
  name: string,
  now: number,
  mode: 'auto' | 'free' | 'ad' | 'coins' = 'auto'
) {
  const profile = breeds.find(b => b.id === breed)
  if (!profile || save.cats.some(cat => cat.breed === breed) || save.cats.length >= breeds.length || !firstLevelCleared(save)) {
    return false
  }
  const free = canAdoptFree(save)
  const byAd = canAdoptByAd(save)
  const cost = nextAdoptionCoinCost(save)
  let charge = 0
  if (free && (mode === 'auto' || mode === 'free')) {
    charge = 0
  } else if (byAd && (mode === 'auto' || mode === 'ad')) {
    charge = 0
  } else if ((mode === 'auto' || mode === 'coins') && save.cats.length > 0 && save.coins >= cost) {
    charge = cost
  } else {
    return false
  }
  const cat = newCat(breed, sanitizeCatName(name) ?? profile.names[0], now)
  while (save.cats.some(other => other.id === cat.id)) cat.id += '-1'
  if (charge > 0) save.coins -= charge
  save.adoptionAdProgress = 0
  save.cats.push(cat)
  save.selectedCatId = cat.id
  ensureFloorRooms(save)
  return true
}
export function selectCat(save: Save, id: string) {
  if (!save.cats.some(cat => cat.id === id)) return false
  save.selectedCatId = id
  return true
}
function care(cat: Cat, mood: number, hunger = 0) {
  mood = Math.min(100 - cat.mood, mood)
  hunger = Math.min(100 - cat.hunger, hunger)
  cat.mood += mood
  cat.hunger += hunger
  return { mood, hunger }
}
export function petCat(save: Save) {
  const cat = currentCat(save)
  if (cat) return care(cat, 8)
}
export function feedCat(save: Save, name: string) {
  const cat = currentCat(save)
  if (!cat || findItem(name)?.kind !== 'snack' || !(save.inventory[name] > 0)) return
  save.inventory[name]--
  return care(cat, 6, 24)
}
export function playWithCat(save: Save, name: string) {
  const cat = currentCat(save)
  if (cat && findItem(name)?.kind === 'toy' && save.inventory[name] > 0) return care(cat, 16)
}
// 入口统一校验楼层，防止跨层摆放占用同名槽位。
export function toggleFloorRoom(save: Save, floorIndex: number, name: string) {
  const item = findItem(name)
  if (!item || item.kind !== 'room' || item.floor !== floorIndex || !(save.inventory[name] > 0)) return false
  const target = floorRoom(save, floorIndex)
  if (target[item.slot] === name) delete target[item.slot]
  else target[item.slot] = name
  save.room = save.floorRooms[0]
  return true
}
export function placeFloorRoom(save: Save, floorIndex: number, name: string, pos?: RoomPos): boolean {
  const item = findItem(name)
  if (!item || item.kind !== 'room' || item.floor !== floorIndex || !(save.inventory[name] > 0)) return false
  const target = floorRoom(save, floorIndex)
  target[item.slot] = name
  save.room = save.floorRooms[0]
  if (pos) {
    setFloorRoomPos(save, floorIndex, item.slot, pos)
  }
  return true
}
export function removeFloorRoom(save: Save, floorIndex: number, slot: RoomSlot): boolean {
  const target = floorRoom(save, floorIndex)
  if (!target[slot]) return false
  delete target[slot]
  save.room = save.floorRooms[0]
  clearFloorRoomPos(save, floorIndex, slot)
  return true
}
export function toggleEquip(save: Save, name: string, floorIndex = 0) {
  const item = findItem(name), cat = currentCat(save)
  if (!cat || !item?.slot || !(save.inventory[name] > 0)) return false
  if (item.kind === 'room') return toggleFloorRoom(save, floorIndex, name)
  if (cat.equipped[item.slot] === name) delete cat.equipped[item.slot]
  else cat.equipped[item.slot] = name
  return true
}
export function buyItem(save: Save, name: string) {
  const item = findItem(name)
  if (!item || save.coins < item.price || (item.kind !== 'snack' && save.inventory[name] > 0)) return false
  save.coins -= item.price
  save.inventory[name] = (save.inventory[name] ?? 0) + 1
  return true
}
