import { breeds, findItem } from '../data/cats'
import type { Breed, Cat, Save } from './types'

export const adoptionCost = 80
export const affectionProgress = (value: number) => {
  const level = 1 + Math.floor(value / 50)
  return { level, current: value % 50, needed: 50, total: value, nextTarget: level * 50 }
}
// 展示与结算共用同一档位；五级以后延续最高加成，只发常规升级鱼干。
export const AFFECTION_PERKS = [
  {level:2, coins:20, gift:'小领结', rate:.1, detail:'猫窝欢快连跳'},
  {level:3, coins:30, gift:'向日葵毯', rate:.2, detail:'主动撒娇爱心气泡'},
  {level:4, coins:40, gift:'木质猫爬架', rate:.3, detail:'首通额外随机零食 ×1'},
  {level:5, coins:60, gift:'彩旗吊灯', rate:.5, detail:'专属暖金星环'}
] as const
function highestLevel(save: Save) {
  return Math.max(1,...save.cats.map(cat=>affectionProgress(cat.affection).level))
}
export function puzzleCoinBonusRate(save: Save) {
  return AFFECTION_PERKS[Math.min(5,highestLevel(save))-2]?.rate ?? 0
}
export function hasExtraSnackPerk(save: Save) { return highestLevel(save)>=4 }

export const currentCat = (save: Save) => save.cats.find(cat => cat.id === save.selectedCatId)
export const firstLevelCleared = (save: Save) => save.completedLevels.includes(1) || save.unlockedLevel > 1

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
  return true
}
export function selectCat(save: Save, id: string) {
  if (!save.cats.some(cat => cat.id === id)) return false
  save.selectedCatId = id
  return true
}
function care(save: Save, cat: Cat, affection: number, mood: number, hunger = 0) {
  const before = affectionProgress(cat.affection).level
  // 只奖励本次跨过的等级；饱食与心情满值后仍可获得亲密度。
  mood = Math.min(100 - cat.mood, mood)
  hunger = Math.min(100 - cat.hunger, hunger)
  cat.affection += affection
  cat.mood += mood
  cat.hunger += hunger
  let bonus = 0
  for (let level=before+1; level<=affectionProgress(cat.affection).level; level++) {
    const perk=AFFECTION_PERKS.find(p=>p.level===level)
    bonus+=perk?.coins ?? 20
    if (perk) {
      // 永久物品全家共享，购买在先或另一只猫已经送过时折现。
      if (save.inventory[perk.gift]>0) bonus+=15
      else save.inventory[perk.gift]=1
    }
  }
  save.coins += bonus
  return {affection, mood, hunger, bonus}
}
export function petCat(save: Save) {
  const cat = currentCat(save)
  if (cat) return care(save, cat, 6, 8)
}
export function feedCat(save: Save, name: string) {
  const cat = currentCat(save)
  if (!cat || findItem(name)?.kind !== 'snack' || !(save.inventory[name] > 0)) return
  save.inventory[name]--
  return care(save, cat, 14, 6, 24)
}
export function playWithCat(save: Save, name: string) {
  const cat = currentCat(save)
  if (cat && findItem(name)?.kind === 'toy' && save.inventory[name] > 0) return care(save, cat, 10, 16)
}
export function toggleEquip(save: Save, name: string) {
  const item=findItem(name), cat=currentCat(save)
  if (!cat || !item?.slot || !(save.inventory[name]>0)) return false
  // 房间和穿搭共享背包，但卸下或替换时只修改对应的对象。
  if (item.kind==='room') {
    if (save.room[item.slot]===name) delete save.room[item.slot]
    else save.room[item.slot]=name
  } else if (cat.equipped[item.slot]===name) delete cat.equipped[item.slot]
  else cat.equipped[item.slot]=name
  return true
}
export function buyItem(save: Save, name: string) {
  const item = findItem(name)
  if (!item || save.coins < item.price || (item.kind !== 'snack' && save.inventory[name] > 0)) return false
  save.coins -= item.price
  save.inventory[name] = (save.inventory[name] ?? 0) + 1
  return true
}
