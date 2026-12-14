import type { Level, LevelStars } from '../core/types'

export type { LevelStars }

export const chapters = [
  '初遇启程', '暖光漫游', '四季喵趣', '午后光影', '星月奇境', '花径海风', '远航假日',
  '暖秋拾光', '冬夜炉火', '街巷烟火', '云端秘境', '校园时光', '庆典华章',
  '游园欢歌', '童话梦旅', '星光剧场', '田园诗画', '星河盛宴', '天海漫游', '殿堂典藏'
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

// 按关卡难度星级与网格规格分档计算首通固定金币奖励：
// 严格保证任意高星级 > 任意低星级，同星级内更大网格略高。
export function levelRewardCoins(stars: LevelStars, cols: number, rows = cols): number {
  const side = Math.max(cols, rows)
  switch (stars) {
    case 1:
      return 30 + (side >= 7 ? 10 : side >= 5 ? 5 : 0)
    case 2:
      return 50 + (side >= 9 ? 20 : side === 8 ? 15 : side === 7 ? 10 : side === 6 ? 5 : 0)
    case 3:
      return 80 + (side >= 9 ? 25 : side === 8 ? 18 : side === 7 ? 12 : side === 6 ? 6 : 0)
    case 4:
      return 120 + (side >= 9 ? 30 : side === 8 ? 22 : side === 7 ? 14 : side === 6 ? 7 : 0)
    case 5:
      return 180 + (side >= 9 ? 40 : side === 8 ? 28 : side === 7 ? 16 : 8)
  }
}

// 图片编号固定对应已发布的 CDN 文件；数组位置才是玩家在地图上看到的关号。
const levelSpecs: readonly (readonly [picture: number, name: string, side: number, stars: LevelStars])[] = [
  // 第 1 章·初遇启程 (1–10)
  [1, '初见小猫', 3, 1], [2, '葡萄藤院', 4, 1], [3, '溪桥戏鱼', 4, 1], [4, '莓果鱼干桌', 5, 4], [5, '花见喵会', 5, 3],
  [6, '霓虹夜市', 6, 3], [7, '窗台午睡', 5, 4], [8, '橡果林间', 6, 4], [9, '月下初逢', 6, 3], [10, '喵星毕业礼', 7, 2],
  // 第 2 章·暖光漫游 (11–20)
  [11, '水晶音乐盒', 8, 5], [12, '马戏团萌喵', 6, 4], [13, '钟楼广场', 5, 3], [14, '绣球花下', 6, 3], [15, '雨夜猫咪书店', 7, 4],
  [186, '沙发共读', 5, 2], [16, '夹猫娃娃机', 6, 3], [17, '琥珀图书馆', 6, 4], [18, '可颂烘焙坊', 6, 2], [19, '阳光猫爬架', 8, 5],
  // 第 3 章·四季喵趣 (21–30)
  [20, '紫藤摇椅', 5, 2], [21, '流星温泉', 8, 5], [22, '菜园浇水日', 6, 3], [23, '午后甜品宴', 5, 3], [24, '星河观测台', 8, 5],
  [25, '春雨屋檐', 6, 2], [26, '纸鸢小径', 6, 4], [27, '鲜花推车市', 7, 2], [200, '庭院披萨窑', 6, 2], [28, '雪市棉花糖', 7, 4],
  // 第 4 章·午后光影 (31–40)
  [29, '风铃山谷', 6, 3], [30, '唱片小馆', 6, 3], [31, '壁炉毛毯', 6, 4], [32, '雪人庭院', 6, 3], [33, '苹果果园', 7, 3],
  [34, '窗畔草莓糕', 8, 4], [35, '暖阳绘本屋', 7, 3], [36, '喵星全家福', 6, 4], [37, '操场晨跑喵', 7, 3], [190, '柳塘观锦鲤', 7, 3],
  // 第 5 章·星月奇境 (41–50)
  [38, '布偶花房', 8, 5], [39, '花径偶遇', 7, 2], [40, '冬至汤圆', 8, 4], [41, '圣诞暖市', 5, 1], [42, '玻璃观光梯', 7, 4],
  [43, '冰沙小摊', 7, 3], [44, '试衣镜小喵', 8, 5], [45, '猫咪野餐日', 7, 4], [185, '彩菇森林', 6, 2], [46, '玫瑰吊篮', 7, 3],
  // 第 6 章·花径海风 (51–60)
  [47, '教堂猫婚礼', 7, 4], [48, '竹篮野炊', 6, 3], [49, '逐星原野', 8, 5], [50, '夜读守望者', 8, 5], [51, '月下稻田', 8, 5],
  [52, '海盐面包', 7, 4], [53, '秘境花园', 7, 4], [54, '帆船甲板', 8, 3], [55, '梦境书塔', 8, 4], [56, '月光甜点师', 6, 3],
  // 第 7 章·远航假日 (61–70)
  [57, '草莓采摘棚', 7, 4], [58, '摇椅暖院落', 7, 3], [194, '风车薰衣草田', 8, 4], [59, '门廊望趣', 7, 4], [60, '单车面包街', 7, 2],
  [61, '三角梅花院', 5, 1], [62, '松果手作', 8, 3], [63, '月光码头', 8, 5], [64, '青团茶铺', 8, 2], [65, '潮汐礁石', 8, 3],
  // 第 8 章·暖秋拾光 (71–80)
  [66, '麦田风车', 8, 5], [67, '金山写生喵', 7, 3], [68, '枫叶书屋', 6, 3], [69, '云端摩天舱', 7, 3], [70, '贝壳沙滩', 9, 4],
  [196, '海崖落日', 8, 5], [71, '冬夜红灯笼', 7, 3], [72, '鱼铺小掌柜', 8, 3], [73, '萤火森林', 8, 5], [74, '竹篮暖阳', 8, 3],
  // 第 9 章·冬夜炉火 (81–90)
  [75, '黄昏咖啡座', 7, 4], [76, '蓝被窝布偶', 7, 3], [77, '复古黑胶铺', 8, 2], [78, '风筝草坡', 8, 3], [79, '初雪窗台', 7, 4],
  [199, '暖灯麻将桌', 8, 4], [80, '新春挂灯笼', 7, 3], [81, '高台瞭望', 8, 5], [82, '星图藏书阁', 7, 4], [83, '喵喵婚礼', 8, 2],
  // 第 10 章·街巷烟火 (91–100)
  [84, '木屋织梦夜', 8, 4], [85, '梦幻旋转马', 8, 5], [86, '白雪公主喵', 7, 2], [87, '樱花猫庭', 7, 3], [88, '果园野餐日', 8, 5],
  [189, '老街挑担喵', 8, 5], [89, '转角花店', 7, 4], [90, '蓝白灯塔', 7, 3], [91, '浮空茶亭', 8, 3], [92, '手账文具', 9, 4],
  // 第 11 章·云端秘境 (101–110)
  [93, '保龄球喵馆', 8, 3], [94, '树下捉迷藏', 9, 5], [95, '秋雨咖啡', 8, 4], [96, '云端猫岛', 8, 3], [97, '冰晶花房', 8, 4],
  [98, '摩天轮游园', 7, 2], [99, '藏书捉迷藏', 8, 4], [192, '火星勘探队', 8, 4], [100, '流星草坡', 8, 4], [101, '紫藤花廊', 9, 3],
  // 第 12 章·校园时光 (111–120)
  [102, '霓虹滚冰场', 8, 5], [103, '热可可吧', 8, 4], [104, '云端猫城', 8, 3], [105, '星光独奏会', 8, 4], [106, '跳房子小巷', 8, 3],
  [107, '泡汤小憩', 9, 5], [108, '彩虹滑梯', 9, 5], [109, '喵喵生日会', 5, 1], [191, '草坡手拉手', 8, 3], [110, '暖风晾台', 9, 3],
  // 第 13 章·庆典华章 (121–130)
  [111, '旋转茶杯夜', 8, 4], [112, '暹罗甜品师', 9, 4], [113, '银河鱼市', 8, 2], [114, '时光钟表铺', 8, 5], [115, '喵星接力赛', 8, 4],
  [116, '圣诞喵星夜', 8, 3], [117, '热气球港', 9, 4], [118, '落日海岸车', 8, 3], [119, '殿堂大满贯', 9, 5], [120, '云海灯塔', 8, 5],
  // 第 14 章·游园欢歌 (131–140)
  [121, '星空露营', 9, 3], [195, '小镇烟花夜', 9, 4], [122, '甜品单车行', 8, 4], [123, '猫猫温泉日', 8, 4], [124, '玫瑰宫廷舞', 9, 3],
  [125, '鲷鱼烧摊', 8, 2], [126, '初雪暖炉', 8, 5], [127, '金箔画室', 9, 4], [128, '甜甜圈萌街', 9, 4], [129, '绒球集市', 9, 3],
  // 第 15 章·童话梦旅 (141–150)
  [130, '雨夜小伞', 9, 2], [131, '书香自习室', 9, 3], [132, '星夜猫咪咖啡馆', 8, 4], [133, '奶牛猫书房', 9, 3], [187, '玫瑰夹道', 8, 5],
  [134, '蓝色网球赛', 9, 5], [135, '彩虹栈桥', 9, 3], [136, '满月归家路', 8, 5], [137, '草莓奶油宴', 8, 3], [138, '油菜花田', 8, 3],
  // 第 16 章·星光剧场 (151–160)
  [139, '海风晚宴', 9, 4], [140, '奶油小厨房', 9, 5], [141, '旧物邮局', 8, 3], [142, '星海露营夜', 9, 4], [143, '丰收喵宴', 9, 4],
  [144, '椰林吊床', 9, 3], [197, '月下海崖小屋', 8, 4], [145, '暖炉茶室', 9, 5], [146, '农院扑趣', 8, 2], [147, '芭蕾喵舞台', 9, 3],
  // 第 17 章·田园诗画 (161–170)
  [148, '林间荡秋千', 8, 3], [149, '星尘列车', 9, 4], [150, '超市推车喵', 8, 4], [151, '草地追蝶', 8, 4], [152, '金稻田捕趣', 9, 5],
  [153, '大提琴喵乐团', 9, 4], [154, '玻璃温室', 8, 3], [155, '纸箱新伙伴', 9, 3], [156, '放学林荫路', 9, 2], [157, '鱼干下午茶', 9, 5],
  // 第 18 章·星河盛宴 (171–180)
  [158, '暮色花房', 9, 4], [159, '草莓茶会', 8, 3], [160, '繁星剧场', 9, 5], [161, '植树节小喵', 8, 2], [188, '鲜果街摊', 8, 3],
  [162, '星夜典藏馆', 9, 5], [163, '公园投喂喵', 9, 3], [164, '温泉雪夜', 9, 5], [165, '豪华猫爬架乐园', 9, 4], [166, '樱桃采摘日', 9, 3],
  // 第 19 章·天海漫游 (181–190)
  [167, '桂花糖铺', 9, 2], [168, '夜兰花房', 8, 4], [193, '太空舷窗', 9, 3], [169, '雨后寻书', 8, 2], [170, '雪夜星灯', 8, 4],
  [171, '织布工坊', 9, 3], [172, '极光温泉', 8, 5], [173, '香槟舞会夜', 9, 4], [174, '向日葵花房', 9, 3], [198, '月下花房求婚', 9, 4],
  // 第 20 章·殿堂典藏 (191–200)
  [175, '屋顶天台', 9, 4], [176, '南瓜派屋', 9, 4], [177, '树荫野餐', 9, 2], [178, '郁金香扑蝶', 9, 4], [179, '游园套圈乐', 9, 2],
  [180, '聚光钢琴喵', 5, 1], [181, '晚市汤锅摊', 8, 2], [182, '百猫大集合', 9, 5], [183, '喵星礼赞', 9, 3], [184, '喵星合唱团', 9, 5]
]

export type LevelSpecTuple = readonly [picture: number, name: string, side: number, stars: LevelStars]

export interface RemoteLevelsManifest {
  version: number
  chapters: readonly string[]
  levels: readonly LevelSpecTuple[]
  assetHashes?: Readonly<Record<string, string>>
}

export const REMOTE_LEVELS_MANIFEST_PATH = 'levels-manifest.json'
export const REMOTE_LEVELS_CACHE_KEY = 'pinhaomao.remoteLevels.v1'
export const BUILTIN_LEVEL_COUNT = levelSpecs.length
const BUILTIN_CHAPTERS: readonly string[] = [...chapters]

function buildLevelList(specs: readonly LevelSpecTuple[]): Level[] {
  return specs.map(([picture, name, side, stars], index) => ({
    id: index + 1, name, cols: side, rows: side, stars,
    image: 'puzzles/level-' + String(picture).padStart(2, '0') + '.jpg',
    timeLimitSec: levelTimeLimitSec(side, side, stars),
    rewardCoins: levelRewardCoins(stars, side)
  }))
}

export const levels: Level[] = buildLevelList(levelSpecs)

// 184 关版的存档关号就是图片编号，插关后按原画找回图鉴和永久解锁位置。
export const levelIdByPicture = new Map(levelSpecs.map(([picture], index) => [picture, index + 1]))

const ASSET_HASH_RE = /^[0-9a-f]{4,16}$/i

export function exportLocalLevelsManifest(
  assetHashes: Readonly<Record<string, string>> = {},
  version = BUILTIN_LEVEL_COUNT
): RemoteLevelsManifest {
  return {
    version,
    chapters: [...BUILTIN_CHAPTERS],
    levels: levelSpecs.map(([picture, name, side, stars]) => [picture, name, side, stars] as const),
    assetHashes: { ...assetHashes }
  }
}

export function validateRemoteLevelsManifest(raw: unknown): RemoteLevelsManifest | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const obj = raw as Record<string, unknown>
  const version = obj.version
  if (typeof version !== 'number' || !Number.isSafeInteger(version) || version < 1) return undefined
  if (!Array.isArray(obj.levels) || obj.levels.length < BUILTIN_LEVEL_COUNT) return undefined

  const seenPictures = new Set<number>()
  const parsedLevels: LevelSpecTuple[] = []
  for (const row of obj.levels) {
    if (!Array.isArray(row) || row.length < 4) return undefined
    const [picture, name, side, stars] = row
    if (typeof picture !== 'number' || !Number.isSafeInteger(picture) || picture < 1) return undefined
    if (seenPictures.has(picture)) return undefined
    if (typeof name !== 'string' || !name.trim() || name.trim().length > 24) return undefined
    if (typeof side !== 'number' || !Number.isSafeInteger(side) || side < 3 || side > 9) return undefined
    if (typeof stars !== 'number' || !Number.isSafeInteger(stars) || stars < 1 || stars > 5) return undefined
    // 与本地星级网格铁律保持完全一致：5★ 必为 8×8/9×9，1★ 必为 3×3..5×5
    if (stars === 5 && side < 8) return undefined
    if (stars === 1 && side > 5) return undefined
    seenPictures.add(picture)
    parsedLevels.push([picture, name.trim(), side, stars as LevelStars])
  }

  const requiredChapters = Math.ceil(parsedLevels.length / 10)
  const rawChapters = Array.isArray(obj.chapters)
    ? obj.chapters.filter((ch): ch is string => typeof ch === 'string' && ch.trim().length > 0).map(ch => ch.trim())
    : []
  const finalChapters: string[] = []
  for (let i = 0; i < requiredChapters; i++) {
    finalChapters.push(rawChapters[i] ?? BUILTIN_CHAPTERS[i] ?? `新篇拾光 ${i + 1}`)
  }

  const cleanedHashes: Record<string, string> = {}
  if (obj.assetHashes && typeof obj.assetHashes === 'object' && !Array.isArray(obj.assetHashes)) {
    for (const [key, val] of Object.entries(obj.assetHashes as Record<string, unknown>)) {
      if (typeof val === 'string' && ASSET_HASH_RE.test(val) && /^(?:puzzles|cards)\/level-\d+\.jpg$/.test(key)) {
        cleanedHashes[key] = val.toLowerCase()
      }
    }
  }

  return {
    version,
    chapters: finalChapters,
    levels: parsedLevels,
    assetHashes: cleanedHashes
  }
}

let activeManifestVersion = BUILTIN_LEVEL_COUNT

export function getActiveLevelsVersion(): number {
  return activeManifestVersion
}

/** 校验并原地合入远端热更关卡清单（不缩减内置关卡，不破坏所有持有 levels 引用的场景）。 */
export function applyRemoteLevelsManifest(raw: unknown): {
  applied: boolean
  version: number
  total: number
  added: number
  assetHashes: Record<string, string>
} {
  const manifest = validateRemoteLevelsManifest(raw)
  if (!manifest) {
    return { applied: false, version: activeManifestVersion, total: levels.length, added: 0, assetHashes: {} }
  }
  const prevTotal = levels.length
  const nextLevels = buildLevelList(manifest.levels)
  levels.splice(0, levels.length, ...nextLevels)
  chapters.splice(0, chapters.length, ...manifest.chapters)
  levelIdByPicture.clear()
  manifest.levels.forEach(([picture], index) => levelIdByPicture.set(picture, index + 1))
  activeManifestVersion = Math.max(activeManifestVersion, manifest.version)
  return {
    applied: true,
    version: activeManifestVersion,
    total: levels.length,
    added: Math.max(0, levels.length - prevTotal),
    assetHashes: { ...(manifest.assetHashes ?? {}) }
  }
}

export function resetLevelsToBuiltin() {
  levels.splice(0, levels.length, ...buildLevelList(levelSpecs))
  chapters.splice(0, chapters.length, ...BUILTIN_CHAPTERS)
  levelIdByPicture.clear()
  levelSpecs.forEach(([picture], index) => levelIdByPicture.set(picture, index + 1))
  activeManifestVersion = BUILTIN_LEVEL_COUNT
}

const PUZZLE_PATH_RE = /^puzzles\/level-(\d+)\.jpg$/

/** 首页地图卡片与图鉴列表用的 3× 轻量精准卡图路径：1–10 号直读主包原画，11 号起走 CDN cards/（约 45–55 KB）。 */
export function levelCardImage(levelOrImage: Pick<Level, 'image'> | string): string {
  const img = typeof levelOrImage === 'string' ? levelOrImage : levelOrImage.image
  const m = PUZZLE_PATH_RE.exec(img)
  if (!m) return img
  const pic = Number(m[1])
  if (!Number.isInteger(pic) || pic <= 10) return img
  return 'cards/level-' + m[1] + '.jpg'
}
