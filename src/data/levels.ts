import type { Level, LevelStars } from '../core/types'

export type { LevelStars }

export const chapters = [
  '初遇启程', '暖光漫游', '四季喵趣', '午后光影', '星月奇境', '花径海风', '远航假日',
  '暖秋拾光', '冬夜炉火', '街巷烟火', '云端秘境', '校园时光', '庆典华章', '殿堂典藏'
]

// 按星级难度与 9×9 大盘规格分三档限时：
// - 普通关（1–3★）：210 秒（3 分半 / 03:30）
// - 困难/超难关（4–5★，非 9×9）：240 秒（4 分钟 / 04:00）
// - 困难/超难 9×9 关（4–5★ 且 9×9）：300 秒（5 分钟 / 05:00）
export const NORMAL_LEVEL_TIME_SEC = 210
export const MEDIUM_LEVEL_TIME_SEC = 240
export const HARD_LEVEL_TIME_SEC = 300
export const DEFAULT_LEVEL_TIME_SEC = NORMAL_LEVEL_TIME_SEC

export type LevelDifficulty = 'normal' | 'hard' | 'superHard'

export function levelTimeLimitSec(cols: number, rows: number, stars?: LevelStars): number {
  const effectiveStars = stars ?? levelStars(cols, rows)
  if (effectiveStars <= 3) return NORMAL_LEVEL_TIME_SEC
  if (cols >= 9 && rows >= 9) return HARD_LEVEL_TIME_SEC
  return MEDIUM_LEVEL_TIME_SEC
}

// 1–5 星难度评级以「画作视觉拼图难易度」为主（相似块混淆度、低纹理纯色留白占比、色调集中度），
// 网格规格仅作轻度修正：画面色块清晰分明的 8×8/9×9 同样可以是 2–3 星普通难度，而大面积相似色调的 6×6/7×7 亦可评为 4–5 星困难/超难。
export function levelStars(levelOrCols: Pick<Level, 'stars'> | number, rows?: number): LevelStars {
  if (typeof levelOrCols !== 'number') return levelOrCols.stars
  const count = levelOrCols * (rows ?? levelOrCols)
  if (count >= 64) return 5
  if (count >= 49) return 4
  if (count >= 36) return 3
  if (count >= 25) return 2
  return 1
}

export function levelDifficulty(levelOrCols: Pick<Level, 'stars'> | number, rows?: number): LevelDifficulty {
  const stars = levelStars(levelOrCols, rows)
  if (stars >= 5) return 'superHard'
  if (stars >= 4) return 'hard'
  return 'normal'
}

function level(
  id: number,
  name: string,
  cols: number,
  rows: number,
  stars: LevelStars,
  item: string,
  picture = id,
  timeLimitSec = levelTimeLimitSec(cols, rows, stars)
): Level {
  // 全部 139 关一对一绑定独立高清竖版猫咪插画（level-01.jpg ~ level-139.jpg），绝无重复。
  const image = 'puzzles/level-' + String(picture).padStart(2, '0') + '.jpg'
  return { id, name, cols, rows, stars, image, item, timeLimitSec, rewardCoins: Math.min(300, Math.max(20, 10 * id)) }
}

const firstItems = [
  '猫条', '小鱼干零食', '冻干', '毛线球', '逗猫棒',
  '蝴蝶结', '软垫', '草帽', '项圈', '小橘帽'
] as const

const extendedItems = [
  '猫条', '小鱼干零食', '冻干', '毛线球', '逗猫棒',
  '蝴蝶结', '小领结', '项圈', '草莓披风', '草帽',
  '小橘帽', '软垫', '樱花墙纸', '星空墙纸', '向日葵毯',
  '彩虹编织毯', '木质猫爬架', '暖阳吊篮', '花架绿植', '彩旗吊灯'
] as const

// 全 139 关统一采用 N×N 等比网格（3×3 / 4×4 / 5×5 / 6×6 / 7×7 / 8×8 / 9×9，无 5×6/6×7 等异形切分），
// 第 4 位为基于画作真实视觉混淆度评定的 1–5 星难度（4–5 星挑战关占比约 50%）。
const levelSpecs: readonly (readonly [string, number, number, LevelStars])[] = [
  // 第 1 章·初遇启程 (1–10)
  ['初见小猫', 3, 3, 1], ['葡萄藤院', 4, 4, 1], ['溪桥戏鱼', 4, 4, 1], ['莓果鱼干桌', 5, 5, 4], ['花见喵会', 5, 5, 3],
  ['霓虹夜市', 6, 6, 3], ['窗台午睡', 5, 5, 4], ['橡果林间', 6, 6, 4], ['月下初逢', 6, 6, 3], ['喵星毕业礼', 7, 7, 2],
  // 第 2 章·暖光漫游 (11–20)
  ['喵星礼赞', 5, 5, 3], ['星空露营', 6, 6, 3], ['松果手作', 6, 6, 3], ['奶油小厨房', 7, 7, 5], ['浮空茶亭', 5, 5, 3],
  ['暹罗甜品师', 6, 6, 4], ['月下稻田', 6, 6, 5], ['苹果果园', 7, 7, 3], ['织布工坊', 6, 6, 3], ['流星草坡', 7, 7, 4],
  // 第 3 章·四季喵趣 (21–30)
  ['青团茶铺', 6, 6, 2], ['金箔画室', 6, 6, 4], ['樱花猫庭', 5, 5, 3], ['甜品单车行', 7, 7, 4], ['草莓茶会', 6, 6, 3],
  ['海盐面包', 7, 7, 4], ['树下捉迷藏', 6, 6, 5], ['风铃山谷', 7, 7, 3], ['壁炉毛毯', 6, 6, 4], ['雨夜猫咪书店', 8, 8, 4],
  // 第 4 章·午后光影 (31–40)
  ['农院扑趣', 6, 6, 2], ['唱片小馆', 7, 7, 3], ['极光温泉', 7, 7, 5], ['竹篮野炊', 6, 6, 3], ['枫叶书屋', 7, 7, 3],
  ['月光甜点师', 6, 6, 3], ['草地追蝶', 7, 7, 4], ['超市推车喵', 8, 8, 4], ['喵喵婚礼', 6, 6, 2], ['彩虹滑梯', 8, 8, 5],
  // 第 5 章·星月奇境 (41–50)
  ['竹篮暖阳', 6, 6, 3], ['椰林吊床', 7, 7, 3], ['彩虹栈桥', 6, 6, 3], ['冬至汤圆', 7, 7, 4], ['油菜花田', 7, 7, 3],
  ['晚市汤锅摊', 7, 7, 2], ['泡汤小憩', 8, 8, 5], ['转角花店', 6, 6, 4], ['云端猫城', 8, 8, 3], ['殿堂大满贯', 8, 8, 5],
  // 第 6 章·花径海风 (51–60)
  ['丰收喵宴', 7, 7, 4], ['潮汐礁石', 7, 7, 3], ['玫瑰吊篮', 7, 7, 3], ['圣诞暖市', 6, 6, 1], ['风筝草坡', 8, 8, 3],
  ['雨夜小伞', 7, 7, 2], ['梦境书塔', 7, 7, 4], ['猫猫温泉日', 8, 8, 4], ['雪夜星灯', 6, 6, 4], ['黄昏咖啡座', 8, 8, 4],
  // 第 7 章·远航假日 (61–70)
  ['放学林荫路', 7, 7, 2], ['渔港夕阳', 8, 8, 5], ['旧物邮局', 6, 6, 3], ['秘境花园', 8, 8, 4], ['银河鱼市', 7, 7, 2],
  ['果园野餐日', 8, 8, 5], ['桂花糖铺', 7, 7, 2], ['月光码头', 8, 8, 5], ['喵喵生日会', 7, 7, 1], ['高台瞭望', 9, 9, 5],
  // 第 8 章·暖秋拾光 (71–80)
  ['温泉雪夜', 7, 7, 5], ['豪华猫爬架乐园', 8, 8, 4], ['暖风晾台', 8, 8, 3], ['门廊望趣', 7, 7, 4], ['春雨屋檐', 8, 8, 2],
  ['暮色花房', 7, 7, 4], ['水晶音乐盒', 8, 8, 5], ['云端猫岛', 7, 7, 3], ['布偶花房', 8, 8, 5], ['热可可吧', 9, 9, 4],
  // 第 9 章·冬夜炉火 (81–90)
  ['麦田风车', 7, 7, 5], ['流星温泉', 8, 8, 5], ['玻璃温室', 7, 7, 3], ['单车面包街', 9, 9, 2], ['星夜猫咪咖啡馆', 7, 7, 4],
  ['蓝白灯塔', 8, 8, 3], ['时光钟表铺', 8, 8, 5], ['星尘列车', 7, 7, 4], ['绣球花下', 8, 8, 3], ['暖炉茶室', 9, 9, 5],
  // 第 10 章·街巷烟火 (91–100)
  ['纸箱新伙伴', 8, 8, 3], ['冬夜红灯笼', 8, 8, 3], ['帆船甲板', 7, 7, 3], ['紫藤摇椅', 9, 9, 2], ['钟楼广场', 8, 8, 3],
  ['星夜典藏馆', 9, 9, 5], ['向日葵花房', 7, 7, 3], ['海风晚宴', 8, 8, 4], ['书香自习室', 8, 8, 3], ['萤火森林', 9, 9, 5],
  // 第 11 章·云端秘境 (101–110)
  ['初雪窗台', 8, 8, 4], ['南瓜派屋', 9, 9, 4], ['繁星剧场', 8, 8, 5], ['紫藤花廊', 9, 9, 3], ['阳光猫爬架', 7, 7, 5],
  ['鱼铺小掌柜', 8, 8, 3], ['花径偶遇', 9, 9, 2], ['手账文具', 8, 8, 4], ['星图藏书阁', 9, 9, 4], ['绒球集市', 8, 8, 3],
  // 第 12 章·校园时光 (111–120)
  ['奶牛猫书房', 8, 8, 3], ['云海灯塔', 9, 9, 5], ['树荫野餐', 8, 8, 2], ['星河观测台', 9, 9, 5], ['操场晨跑喵', 8, 8, 3],
  ['藏书捉迷藏', 9, 9, 4], ['纸鸢小径', 8, 8, 4], ['圣诞喵星夜', 9, 9, 3], ['冰晶花房', 8, 8, 4], ['夜兰花房', 9, 9, 4],
  // 第 13 章·庆典华章 (121–130)
  ['屋顶天台', 8, 8, 4], ['鲜花推车市', 9, 9, 2], ['秋雨咖啡', 8, 8, 4], ['贝壳沙滩', 9, 9, 4], ['雨后寻书', 9, 9, 2],
  ['琥珀图书馆', 8, 8, 4], ['热气球港', 9, 9, 4], ['雪人庭院', 8, 8, 3], ['午后甜品宴', 9, 9, 3], ['初雪暖炉', 9, 9, 5],
  // 第 14 章·殿堂典藏 (131–139)
  ['逐星原野', 8, 8, 5], ['郁金香扑蝶', 9, 9, 4], ['鲷鱼烧摊', 8, 8, 2], ['冰沙小摊', 9, 9, 3], ['猫咪野餐日', 9, 9, 4],
  ['落日海岸车', 8, 8, 3], ['夜读守望者', 9, 9, 5], ['鱼干下午茶', 9, 9, 5], ['栗子烤房', 9, 9, 3]
]

export const levels: Level[] = levelSpecs.map(([name, cols, rows, stars], idx) => {
  const id = idx + 1
  const item = idx < firstItems.length ? firstItems[idx] : extendedItems[(idx - firstItems.length) % extendedItems.length]
  return level(id, name, cols, rows, stars, item)
})

// 首页地图与图鉴优先读取本地轻量缩略图（1–10 关直接复用主包原画，11+ 关走独立本地 thumbs 分包 0ms 秒出不闪占位图）。
export function levelThumbImage(item: Pick<Level, 'id' | 'image'>): string {
  if (item.id <= 10) return item.image
  return `puzzles/thumbs/level-${String(item.id).padStart(2, '0')}.jpg`
}
