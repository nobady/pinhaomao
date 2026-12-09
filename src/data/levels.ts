import type { Level } from '../core/types'

export const chapters = [
  '暖阳初遇', '午后喵趣', '星夜大师', '春风花径', '海风假日',
  '秋日烘焙', '冬日暖炉', '猫咪街巷', '云端奇旅', '殿堂典藏'
]

// 按关卡方块数（cols * rows）分三档限时：
// 正常（<= 42 块，1–8 关）：210 秒（3 分半 / 03:30）
// 中等（43–72 块，9–18 关）：270 秒（4 分半 / 04:30）
// 高难（>= 73 块，19–100 关）：330 秒（5 分半 / 05:30）
export const NORMAL_LEVEL_TIME_SEC = 210
export const MEDIUM_LEVEL_TIME_SEC = 270
export const HARD_LEVEL_TIME_SEC = 330
export const DEFAULT_LEVEL_TIME_SEC = NORMAL_LEVEL_TIME_SEC

export function levelTimeLimitSec(cols: number, rows: number): number {
  const count = cols * rows
  if (count <= 42) return NORMAL_LEVEL_TIME_SEC
  if (count <= 72) return MEDIUM_LEVEL_TIME_SEC
  return HARD_LEVEL_TIME_SEC
}

function level(id: number, name: string, cols: number, rows: number, item: string, picture = id, timeLimitSec = levelTimeLimitSec(cols, rows)): Level {
  // 全部 100 关一对一绑定独立竖版猫咪插画（level-01.jpg ~ level-100.jpg），绝无重复。
  const image = 'puzzles/level-' + String(picture).padStart(2, '0') + '.jpg'
  return { id, name, cols, rows, timeLimitSec, image, item, rewardCoins: Math.min(300, Math.max(20, 10 * id)) }
}

// 4–10 章（31–100 关）标题清单，每十关对应一个独立主题章节。
const extendedNames = [
  // 第四章·春风花径 (31–40)
  '樱花猫庭', '青团茶铺', '风筝草坡', '竹篮野炊', '春雨屋檐', '紫藤花廊', '纸鸢小径', '油菜花田', '暖风晾台', '花见喵会',
  // 第五章·海风假日 (41–50)
  '贝壳沙滩', '冰沙小摊', '蓝白灯塔', '渔港夕阳', '帆船甲板', '椰林吊床', '海盐面包', '潮汐礁石', '星空露营', '海风晚宴',
  // 第六章·秋日烘焙 (51–60)
  '栗子烤房', '枫叶书屋', '南瓜派屋', '桂花糖铺', '麦田风车', '暖炉茶室', '苹果果园', '橡果林间', '秋雨咖啡', '丰收喵宴',
  // 第七章·冬日暖炉 (61–70)
  '初雪窗台', '壁炉毛毯', '热可可吧', '雪人庭院', '松果手作', '温泉雪夜', '绒球集市', '冰晶花房', '冬至汤圆', '雪夜星灯',
  // 第八章·猫咪街巷 (71–80)
  '转角花店', '旧物邮局', '唱片小馆', '鲷鱼烧摊', '手账文具', '织布工坊', '玻璃温室', '屋顶天台', '钟楼广场', '霓虹夜市',
  // 第九章·云端奇旅 (81–90)
  '热气球港', '彩虹栈桥', '浮空茶亭', '星尘列车', '月光码头', '风铃山谷', '云海灯塔', '萤火森林', '梦境书塔', '云端猫岛',
  // 第十章·殿堂典藏 (91–100)
  '金箔画室', '秘境花园', '水晶音乐盒', '时光钟表铺', '星河观测台', '琥珀图书馆', '极光温泉', '繁星剧场', '喵星礼赞', '百关大满贯'
]

const extendedItems = [
  '猫条', '小鱼干零食', '冻干', '毛线球', '逗猫棒',
  '蝴蝶结', '小领结', '项圈', '草莓披风', '草帽',
  '小橘帽', '软垫', '樱花墙纸', '星空墙纸', '向日葵毯',
  '彩虹编织毯', '木质猫爬架', '暖阳吊篮', '花架绿植', '彩旗吊灯'
]

// 前 30 关保持原有关卡编号、名称、梯度与掉落不变，确保老存档无缝沿用；全 100 关按方块数三档限时（210s / 270s / 330s）。
export const levels: Level[] = [
  level(1, '初见小猫', 3, 3, '猫条'),
  level(2, '鱼干下午茶', 4, 4, '小鱼干零食'),
  level(3, '布偶花房', 4, 5, '冻干'),
  level(4, '奶牛猫书房', 5, 5, '毛线球'),
  level(5, '暹罗甜品师', 5, 6, '逗猫棒'),
  level(6, '猫猫温泉日', 6, 6, '蝴蝶结'),
  level(7, '雨夜猫咪书店', 6, 6, '软垫'),
  level(8, '猫咪野餐日', 6, 7, '草帽'),
  level(9, '豪华猫爬架乐园', 7, 7, '项圈'),
  level(10, '星夜猫咪咖啡馆', 7, 7, '小橘帽'),
  level(11, '窗台午睡', 7, 7, '猫条'),
  level(12, '鱼铺小掌柜', 7, 8, '小领结'),
  level(13, '绣球花下', 7, 8, '蝴蝶结'),
  level(14, '藏书捉迷藏', 8, 8, '毛线球'),
  level(15, '草莓茶会', 8, 8, '草莓披风'),
  level(16, '泡汤小憩', 8, 8, '冻干'),
  level(17, '雨后寻书', 8, 9, '逗猫棒'),
  level(18, '草地追蝶', 8, 9, '草帽'),
  level(19, '高台瞭望', 9, 9, '软垫'),
  level(20, '黄昏咖啡座', 9, 9, '小橘帽'),
  level(21, '月下初逢', 9, 9, '项圈'),
  level(22, '银河鱼市', 9, 9, '冻干'),
  level(23, '夜兰花房', 9, 10, '草莓披风'),
  level(24, '星图藏书阁', 9, 10, '小领结'),
  level(25, '月光甜点师', 9, 10, '蝴蝶结'),
  level(26, '流星温泉', 10, 10, '软垫'),
  level(27, '夜读守望者', 10, 10, '项圈'),
  level(28, '逐星原野', 10, 10, '草帽'),
  level(29, '云端猫城', 10, 10, '草莓披风'),
  level(30, '星夜典藏馆', 10, 10, '小橘帽'),
  ...extendedNames.map((name, i) => {
    const id = 31 + i
    return level(id, name, 10, 10, extendedItems[i % extendedItems.length])
  })
]
