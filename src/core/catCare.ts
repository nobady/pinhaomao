import { breeds, findItem } from '../data/cats'
import type { Breed, Cat, RoomPos, RoomSlot, Save } from './types'

export const adoptionCost = 80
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

export function canAdoptFree(save: Save) {
  // 旧档可能只记录最高解锁关。顺序解锁的前置关也计入免费名额。
  const cleared = Math.max(save.unlockedLevel - 1, save.completedLevels.length)
  return firstLevelCleared(save) && save.cats.length < breeds.length && cleared >= 1 + 2 * save.cats.length
}
export function canAdoptExtra(save: Save) {
  return save.cats.length > 0 && save.cats.length < breeds.length && firstLevelCleared(save)
    && (canAdoptFree(save) || save.coins >= adoptionCost)
}
export function newCat(breed: Breed, name: string, adoptedAt: number): Cat {
  return {id:breed, breed, name, affection:0, hunger:50, mood:60, equipped:{}, adoptedAt}
}
export function adoptCat(save: Save, breed: Breed, name: string, now: number) {
  const profile = breeds.find(b => b.id === breed)
  const free = canAdoptFree(save)
  // 先验证品种、名额和余额，再同时扣费、登记和切换，重复确认不会重复扣款。
  if (!profile || save.cats.some(cat => cat.breed === breed) || (!free && !canAdoptExtra(save))) return false
  const cat = newCat(breed, sanitizeCatName(name) ?? profile.names[0], now)
  while (save.cats.some(other => other.id === cat.id)) cat.id += '-1'
  if (!free) save.coins -= adoptionCost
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
