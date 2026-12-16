export interface Point { x: number; y: number }
export interface Piece {
  readonly id: number
  readonly origX: number
  readonly origY: number
  curX: number
  curY: number
}
export type LevelStars = 1 | 2 | 3 | 4 | 5
export interface Level {
  id: number
  name: string
  cols: number
  rows: number
  // 按画作视觉拼图难易度（相似块混淆度、纯色留白占比与色调集中度）综合评定的 1–5 星，不再单一绑定块数。
  stars: LevelStars
  image: string
  // 关卡存秒数，运行时保留毫秒余量，频繁暂停不会吃掉零头。
  timeLimitSec: number
  rewardCoins: number
}
// 事件记录格子快照；下一步即使移动同一块，也不会污染正在播放的动画。
export interface Move { id: number; from: Point; to: Point }
export interface MergeEdge { a: number; b: number }
export interface MoveResult {
  moved: boolean
  moves: Move[]
  newlyMergedEdges: MergeEdge[]
  solved: boolean
  steps: number
}
export type Breed = 'orange' | 'ragdoll' | 'calico' | 'tuxedo' | 'siamese' | 'silver'
export type Slot = 'neck' | 'cape' | 'hat' | 'mat'
// 墙纸只存在于历史退款数据，新家具固定使用所属楼层的实物槽。
export type RoomSlot = 'rug' | 'bed' | 'furniture' | 'cabinet' | 'play' | 'plant' | 'decor' | 'table' | 'lamp' | 'wallArt'
export interface RoomPos { nx: number; ny: number; rot?: number; flip?: boolean }
export interface Cat {
  id: string
  breed: Breed
  name: string
  affection: number
  hunger: number
  mood: number
  // 槽位独立保存，同一件永久物品可以给多只猫搭配。
  equipped: Partial<Record<Slot, string>>
  adoptedAt: number
}
export interface UnlockAllState {
  adsWatched: number
  expiresAt: number | null
}
export interface Save {
  // 体力使用绝对时间戳；签到则以本地自然日为界。
  stamina: { hearts: number; nextRecoverAt: number | null }
  checkIn: { claimedDays: number; lastDate: string | null }
  // 首页「解锁全部」看 3 次广告点亮 3 只小猫，限时 24 小时解锁全部关卡。
  unlockAll: UnlockAllState
  // 兼容旧档的一楼房间布置；每层楼的独立装扮保存在 floorRooms。
  room: Partial<Record<RoomSlot, string>>
  floorRooms: Partial<Record<RoomSlot, string>>[]
  // 每层楼装饰品长按自由拖动后的归一化坐标（0..1）；未拖动时自动落回预设固定位。
  floorRoomPos?: Partial<Record<RoomSlot, RoomPos>>[]
  tutorials: { puzzleDone: boolean; hintIntroDone: boolean; homeGuideDone: boolean }
  // 每日三项奖励独立计数，存档迁移时只补当天的字段。
  daily: { date: string; sidebarClaimed: boolean; shareClaimed: boolean; shopAdCount: number }
  coins: number
  inventory: Record<string, number>
  cats: Cat[]
  selectedCatId?: string
  // 未达免费领养关数时，观看激励视频提前领养的累计次数（领养成功后清零）。
  adoptionAdProgress?: number
  // 版本字段区分插关前后的地图编号，避免重复迁移通关记录。
  levelOrderVersion: number
  unlockedLevel: number
  completedLevels: number[]
  hintsLeft: number
  magnetsLeft: number
  muted: boolean
  musicMuted: boolean
  sfxMuted: boolean
}
export const key = (x: number, y: number) => x + ',' + y
