import { levelIdByPicture } from '../data/levels'
import { checkInRewards } from './checkIn'
import { freshStamina, MAX_HEARTS } from './stamina'
import { freshUnlockAll, UNLOCK_ALL_REQUIRED_ADS } from './unlockAll'
import { freshDaily, todayKey } from './douyinGrowth'
import { ensureFloorRooms, hasExtraSnackPerk, newCat, normalizeRoomRot, puzzleCoinBonusRate } from './catCare'
import { breeds, findItem, items, ROOM_SLOTS } from '../data/cats'
import type { Level, LevelStars, RoomPos, Save } from './types'

export const saveKey = 'pinhaomao.save.v1'
export const newSave = (today = todayKey()): Save => ({
  levelOrderVersion: 2, daily: freshDaily(today), stamina: freshStamina(), checkIn: { claimedDays: 0, lastDate: null },
  unlockAll: freshUnlockAll(),
  tutorials: { puzzleDone: false, hintIntroDone: false, homeGuideDone: false },
  coins: 0, room: {}, floorRooms: [{}, {}, {}, {}], inventory: {}, cats: [], adoptionAdProgress: 0, unlockedLevel: 1, completedLevels: [], hintsLeft: 3, magnetsLeft: 1,
  muted: false, musicMuted: false, sfxMuted: false
})
const counter = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0

// 冻结下架当时的原价，避免以后调整新家具售价影响老玩家退款。
const legacyFurniturePrices: Record<string, number> = {
  樱花墙纸: 40, 星空墙纸: 55, 向日葵毯: 35, 彩虹编织毯: 50, 木质猫爬架: 65,
  暖阳吊篮: 75, 花架绿植: 40, 彩旗吊灯: 45, 云朵猫窝: 55, 草莓软垫窝: 50,
  吐司猫窝: 45, 编织吊床: 70, 原木猫爬架: 80, 猫爪喂食柜: 60, 甜品小吧台: 75,
  原木小书架: 65, 猫抓板沙发: 55, 毛线球花篮: 40, 猫爪圆地毯: 45, 草莓猫爪毯: 45,
  陶土小盆栽: 30, 垂吊绿萝架: 45, 墙面小搁板: 40, 猫爪小挂钟: 50, 观星望远镜: 75,
  暖黄星星灯: 50, 软糯抱枕堆: 45, 立式逗猫棒架: 55, 陶瓷食盆: 40, 猫咪小水碗: 35,
  小门花环: 35, 自动饮水机: 50, 猫粮收纳推车: 65, 玄关暖光立灯: 45, 猫咪食谱挂画: 38,
  原木猫咪跑轮: 75, 毛绒钻钻隧道: 50, 墙面猫咪跳板: 55, 彩球氛围落地灯: 45, 香薰床头小几: 50,
  月亮暖光小夜灯: 48, 羽毛捕梦网: 42, 助眠留声机柜: 65, 观星小茶几: 55, 星月手绘挂毯: 48,
  星球玻璃夜灯: 52, 多肉星空花盆: 40, 星月云朵地毯: 50, 星象地球仪柜: 68,
}

export function readSave(raw: string | undefined, total: number, today = todayKey()): Save {
  const save = newSave(today)
  if (!raw) return save
  try {
    const data = JSON.parse(raw)
    if (!data || typeof data !== 'object') return save
    // 逐字段恢复，旧版缺项或单个损坏的计数不应抹掉已有进度。
    // 旧档缺项与过期任务都沿用当天默认值，合法的同日计数限制在每日上限内。
    if (data.daily?.date === today) {
      save.daily.sidebarClaimed = data.daily.sidebarClaimed === true
      save.daily.shareClaimed = data.daily.shareClaimed === true
      if (counter(data.daily.shopAdCount)) save.daily.shopAdCount = Math.min(3, data.daily.shopAdCount)
    }
    // 缺失或损坏的恢复时间不能让低血量旧档永远卡住，按新档满血修复。
    const stamina = data.stamina
    if (counter(stamina?.hearts) && stamina.hearts < MAX_HEARTS && counter(stamina.nextRecoverAt)) {
      save.stamina = { hearts: stamina.hearts, nextRecoverAt: stamina.nextRecoverAt }
    }
    const check = data.checkIn
    if (counter(check?.claimedDays) && check.claimedDays > 0 && typeof check.lastDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(check.lastDate)) {
      save.checkIn = { claimedDays: Math.min(checkInRewards.length, check.claimedDays), lastDate: check.lastDate }
    }
    const ua = data.unlockAll
    if (ua && typeof ua === 'object') {
      const expiresAt = counter(ua.expiresAt) && ua.expiresAt > 0 ? ua.expiresAt : null
      const adsWatched = counter(ua.adsWatched) ? Math.min(UNLOCK_ALL_REQUIRED_ADS, ua.adsWatched) : 0
      save.unlockAll = { adsWatched: expiresAt ? UNLOCK_ALL_REQUIRED_ADS : adsWatched, expiresAt }
    }
    if (counter(data.coins)) save.coins = data.coins
    if (counter(data.adoptionAdProgress)) save.adoptionAdProgress = Math.min(3, data.adoptionAdProgress)
    if (counter(data.hintsLeft)) save.hintsLeft = data.hintsLeft
    if (counter(data.magnetsLeft)) save.magnetsLeft = data.magnetsLeft
    const legacyMuted = data.muted === true
    save.musicMuted = typeof data.musicMuted === 'boolean' ? data.musicMuted : legacyMuted
    save.sfxMuted = typeof data.sfxMuted === 'boolean' ? data.sfxMuted : legacyMuted
    save.muted = save.musicMuted && save.sfxMuted
    // 无版本号的旧档最多有 184 关，先用当时的编号修复进度，再映射到同一幅画。
    const legacyOrder = data.levelOrderVersion === undefined
    const savedTotal = legacyOrder ? Math.min(total, 184) : total
    if (Array.isArray(data.completedLevels)) {
      save.completedLevels = [...new Set<number>(data.completedLevels.filter((n: unknown) => counter(n) && n >= 1 && n <= savedTotal))]
    }
    // 老档只根据实际通关记录推断拼图教学；猫窝指引独立，未看过即可补看。
    const flags = data.tutorials
    save.tutorials.puzzleDone = typeof flags?.puzzleDone === 'boolean' ? flags.puzzleDone : save.completedLevels.includes(1)
    save.tutorials.hintIntroDone = typeof flags?.hintIntroDone === 'boolean' ? flags.hintIntroDone : save.completedLevels.includes(2)
    save.tutorials.homeGuideDone = flags?.homeGuideDone === true
    // 连续首通自动补齐解锁进度（兼容旧档 1–10 满关升至 11），但不因 24h 限时全解跳关而永久解锁中间未玩关卡。
    const completedSet = new Set(save.completedLevels)
    let contiguousUnlocked = 1
    while (completedSet.has(contiguousUnlocked) && contiguousUnlocked < savedTotal) contiguousUnlocked++
    const rawUnlocked = counter(data.unlockedLevel) ? data.unlockedLevel : Math.max(1, ...save.completedLevels.map(n => n + 1))
    save.unlockedLevel = Math.min(savedTotal, Math.max(1, rawUnlocked, contiguousUnlocked))
    if (legacyOrder) {
      // 新插入的画可在原解锁线以内补玩；只有旧版确实完成的画才进入图鉴。
      save.completedLevels = save.completedLevels
        .map(id => levelIdByPicture.get(id))
        .filter((id): id is number => id !== undefined && id <= total)
      const mappedUnlocked = levelIdByPicture.get(save.unlockedLevel) ?? save.unlockedLevel
      save.unlockedLevel = Math.min(total, Math.max(1, mappedUnlocked))
    }
    if (data.inventory && typeof data.inventory === 'object' && !Array.isArray(data.inventory)) {
      save.inventory = Object.fromEntries(Object.entries(data.inventory).filter(([, n]) => counter(n))) as Record<string, number>
    }
    // room 曾是首层镜像，同一永久家具也能出现在多层；摆放记录只补足一份缺失库存。
    const oldFloors = Array.isArray(data.floorRooms) ? data.floorRooms.slice(0, 4) : []
    const placed = new Set([data.room, ...oldFloors].flatMap(room =>
      room && typeof room === 'object' && !Array.isArray(room) ? Object.values(room) : []))
    for (const [name, price] of Object.entries(legacyFurniturePrices)) {
      const qty = Math.max(save.inventory[name] ?? 0, placed.has(name) ? 1 : 0)
      save.coins = Math.min(Number.MAX_SAFE_INTEGER, save.coins + qty * price)
      delete save.inventory[name]
    }
    // 旧档保留空房间；非法槽位、错类及背包里没有的物品逐项忽略。
    const sanitizeRoom = (rawRoom: unknown, floor: number) => {
      const cleaned: Save['room'] = {}
      if (!rawRoom || typeof rawRoom !== 'object') return cleaned
      const src = rawRoom as Record<string, unknown>
      for (const slot of ROOM_SLOTS) {
        const val = src[slot]
        const item = typeof val === 'string' ? findItem(val) : undefined
        if (item?.kind === 'room' && item.floor === floor && item.slot === slot && save.inventory[item.name] > 0) cleaned[slot] = item.name
      }
      return cleaned
    }
    const legacyRoom = sanitizeRoom(data.room, 0)
    if (Array.isArray(data.floorRooms) && data.floorRooms.length > 0) {
      save.floorRooms = oldFloors.map(sanitizeRoom)
    } else {
      save.floorRooms = [legacyRoom]
    }
    save.room = save.floorRooms[0]
    if (Array.isArray(data.floorRoomPos) && data.floorRoomPos.length > 0) {
      save.floorRoomPos = data.floorRoomPos.slice(0, 4).map((rawPos: unknown, floor: number) => {
        const cleaned: Partial<Record<(typeof ROOM_SLOTS)[number], RoomPos>> = {}
        if (!rawPos || typeof rawPos !== 'object') return cleaned
        const src = rawPos as Record<string, unknown>
        for (const slot of ROOM_SLOTS) {
          // 清空已撤下家具的旧位置，同槽新家具只保留有效记录。
          if (!save.floorRooms[floor]?.[slot]) continue
          const p = src[slot] as { nx?: unknown; ny?: unknown; rot?: unknown; flip?: unknown } | undefined
          if (p && typeof p.nx === 'number' && typeof p.ny === 'number' && Number.isFinite(p.nx) && Number.isFinite(p.ny)) {
            const next: RoomPos = {
              nx: Math.max(0.03, Math.min(0.97, p.nx)),
              ny: Math.max(0.08, Math.min(0.97, p.ny))
            }
            if (typeof p.rot === 'number' && Number.isFinite(p.rot)) {
              const rot = normalizeRoomRot(p.rot)
              if (rot !== 0) next.rot = rot
            }
            if (p.flip === true) next.flip = true
            cleaned[slot] = next
          }
        }
        return cleaned
      })
    }
    if (Array.isArray(data.cats)) {
      for (const old of data.cats) {
        if (!old || typeof old.breed !== 'string') continue
        // 阶段一预留字段曾使用中文品种名，保留原猫名、身份和当前选择。
        const profile = breeds.find(b => b.id === old.breed || b.title === old.breed ||
          b.title + '猫' === old.breed || (b.id === 'orange' && old.breed === '橘猫'))
        if (!profile || save.cats.some(cat => cat.breed === profile.id)) continue
        const name = typeof old.name === 'string' && old.name.trim() ? old.name : profile.names[0]
        const cat = newCat(profile.id, name, counter(old.adoptedAt) ? old.adoptedAt : 0)
        if (typeof old.id === 'string' && old.id) cat.id = old.id
        while (save.cats.some(other => other.id === cat.id)) cat.id += '-1'
        if (counter(old.affection)) cat.affection = old.affection
        if (counter(old.hunger)) cat.hunger = Math.min(100, old.hunger)
        if (counter(old.mood)) cat.mood = Math.min(100, old.mood)
        // 只恢复已解锁且槽位吻合的装扮，损坏的单件不会影响其他装扮。
        for (const slot of ['neck','cape','hat','mat'] as const) {
          const item = old.equipped?.[slot]
          if (findItem(item)?.slot === slot && save.inventory[item] > 0) cat.equipped[slot] = item
        }
        save.cats.push(cat)
      }
    }
    if (save.cats.length) save.selectedCatId =
      save.cats.find(cat => cat.id === data.selectedCatId)?.id ?? save.cats[0].id
    ensureFloorRooms(save)
  } catch { /* 损坏的 JSON 仍可从初始进度开始游戏。 */ }
  return save
}

export interface RewardOptions {
  rng?: () => number
  onMagnet?: (count: number) => void
  onExtraSnack?: (name: string) => void
}

// 按关卡难度星级计算首通概率掉落磁铁的概率（难度越高概率越高）。
export function levelMagnetDropChance(stars: LevelStars): number {
  switch (stars) {
    case 1: return 0.15
    case 2: return 0.20
    case 3: return 0.25
    case 4: return 0.35
    case 5: return 0.45
  }
}

export function reward(
  save: Save,
  level: Level,
  total: number,
  extra?: ((name: string) => void) | RewardOptions
) {
  // 首通奖励与解锁一次写入，重复进入结算或重玩不会重复入账金币或掉落磁铁。
  if (save.completedLevels.includes(level.id)) return 0
  const opts = typeof extra === 'function' ? { onExtraSnack: extra } : extra
  const coins = level.rewardCoins + Math.round(level.rewardCoins * puzzleCoinBonusRate(save))
  save.coins += coins
  save.completedLevels.push(level.id)
  // 仅当通关当前进度内关卡时推进永久解锁线；限时全解跳玩高关仍照常入账图鉴与奖励，不破坏 24 小时到期机制。
  if (level.id <= save.unlockedLevel) {
    save.unlockedLevel = Math.max(save.unlockedLevel, Math.min(total, level.id + 1))
    const doneSet = new Set(save.completedLevels)
    while (doneSet.has(save.unlockedLevel) && save.unlockedLevel < total) save.unlockedLevel++
  }
  const rng = opts?.rng ?? Math.random
  if (rng() < levelMagnetDropChance(level.stars)) {
    save.magnetsLeft += 1
    opts?.onMagnet?.(1)
  }
  if (hasExtraSnackPerk(save)) {
    // 猫窝满级亲密被动特权（如有启用时触发）；普通首通默认绝不送装扮/玩具/家具/零食。
    const snacks = items.filter(item => item.kind === 'snack')
    const snack = snacks[Math.floor(rng() * snacks.length)].name
    save.inventory[snack] = (save.inventory[snack] ?? 0) + 1
    opts?.onExtraSnack?.(snack)
  }
  return coins
}
