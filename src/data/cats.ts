import type { Breed, RoomSlot, Slot } from '../core/types'

interface BreedProfile {
  id: Breed; title: string; trait: string; names: string[]; lines: string[]
  coat: string; patch: string; eye: string; tint: string
}

export const breeds: BreedProfile[] = [
  {id:'orange', title:'大橘', trait:'黏人的小吃货，最爱挨着你晒太阳。', names:['橘宝','柿饼','年糕','金桔'],
    lines:['把今天的阳光分你一半。','再靠近一点，就一点！','你的袖口有太阳的味道。'],
    coat:'#F1BC78', patch:'#C37A43', eye:'#869454', tint:'#F9E3BC'},
  {id:'ragdoll', title:'布偶', trait:'慢悠悠的小棉花，会把心事听完。', names:['雪球','云朵','奶盖','绵绵'],
    lines:['把心事放在我的绒毛里。','我们一起慢慢眨眼吧。','给你留了一小片云。'],
    coat:'#FFF5E3', patch:'#A9948E', eye:'#72B3CF', tint:'#DDEBF1'},
  {id:'calico', title:'三花', trait:'花园里的探险家，连落叶都想认识。', names:['花花','锦团','小满','栗子'],
    lines:['猜猜今天又发现了什么？','把这朵小花送给你。','一起听叶子沙沙响。'],
    coat:'#FFF2DA', patch:'#CE8959', eye:'#AD9A56', tint:'#F4DFCD'},
  {id:'tuxedo', title:'奶牛', trait:'穿燕尾服的小淘气，追起线球特别认真。', names:['奥利奥','墨点','芝麻','小墨'],
    lines:['我的白手套借你牵。','刚才那个漂亮的扑跳，看见了吗？','今天也穿好了小礼服。'],
    coat:'#514C50', patch:'#37383F', eye:'#A7B877', tint:'#E2E6D8'},
  {id:'siamese', title:'暹罗', trait:'爱聊天的小影子，总有悄悄话要说。', names:['摩卡','可可','豆豆','拿铁'],
    lines:['喵，你回来啦！','耳朵凑过来，有个秘密。','明天也来听我讲话吧。'],
    coat:'#EAD3AC', patch:'#70554D', eye:'#68ADC9', tint:'#EADCD4'},
  {id:'silver', title:'银渐层', trait:'软乎乎的小银团，翡翠眼睛总亮晶晶的。', names:['汤圆','糯米','银宝','团子'],
    lines:['今天也要一起晒窗边日光浴呀。','尾巴轻轻摇一下，好心情就来啦。','蹭蹭你的掌心，软乎乎的对不对？'],
    coat:'#E7EAEE', patch:'#666B73', eye:'#5EA86A', tint:'#E3EDE8'}
]
export const catSpritePath = (breed: Breed) => 'cats/' + breed + '.png'
export const catAnimSpritePath = (breed: Breed) => 'cats/sub/' + breed + '-anim.png'
export type Item = { name: string; price: number } & (
  | { kind: 'snack' | 'toy'; slot?: undefined }
  | { kind: 'wearable'; slot: Slot }
  | RoomItem
)
export type FurniturePose = 'perch' | 'nap' | 'play' | 'drink' | 'eat' | 'peek' | 'stargaze' | 'relax' | 'roll'
export interface RoomItem {
  kind: 'room'
  name: string
  slot: RoomSlot
  floor: number
  price: number
  pose: FurniturePose
  line: string
}
// 每层依图集阅读顺序列出七件，面板、互动与购买均从同一目录取值。
export const roomItems: RoomItem[] = [
  { kind: 'room', floor: 0, slot: 'cabinet', name: '猫粮储物货架', price: 65, pose: 'eat', line: '踮起爪爪闻一闻，今天吃哪袋鱼粮呀？' },
  { kind: 'room', floor: 0, slot: 'table', name: '双碗自动饮水台', price: 50, pose: 'drink', line: '咕噜咕噜喝了一口新鲜流动水~' },
  { kind: 'room', floor: 0, slot: 'furniture', name: '猫耳造型猫砂盆', price: 60, pose: 'peek', line: '钻进猫耳小屋，认真刨一刨猫砂~' },
  { kind: 'room', floor: 0, slot: 'decor', name: '清洁铲与小扫帚', price: 35, pose: 'play', line: '小扫帚沙沙响，我也伸爪帮个忙！' },
  { kind: 'room', floor: 0, slot: 'plant', name: '储物木箱', price: 45, pose: 'peek', line: '木箱藏着什么？探个脑袋瞧一瞧~' },
  { kind: 'room', floor: 0, slot: 'rug', name: '进门爪印垫', price: 30, pose: 'roll', line: '在小门垫上滚一滚，盖个软爪印！' },
  { kind: 'room', floor: 0, slot: 'play', name: '猫碗与罐头组', price: 40, pose: 'eat', line: '罐头开饭啦，把小碗舔干净~' },
  { kind: 'room', floor: 1, slot: 'furniture', name: '多层实木猫爬架', price: 80, pose: 'perch', line: '嗖地爬上实木猫爬架，最高层归我啦！' },
  { kind: 'room', floor: 1, slot: 'bed', name: '趣味穿行猫隧道', price: 55, pose: 'peek', line: '从这头钻进去，另一头冒出小胡须！' },
  { kind: 'room', floor: 1, slot: 'wallArt', name: '壁挂猫跳台', price: 60, pose: 'perch', line: '踩稳小跳台，再跳高一层！' },
  { kind: 'room', floor: 1, slot: 'decor', name: '悬挂毛球玩具', price: 45, pose: 'play', line: '小毛球晃呀晃，两只爪爪一起拍！' },
  { kind: 'room', floor: 1, slot: 'play', name: '滚动毛线球与玩具鼠', price: 40, pose: 'play', line: '毛线球追着小老鼠，我来追它们！' },
  { kind: 'room', floor: 1, slot: 'cabinet', name: '剑麻猫抓柱', price: 50, pose: 'play', line: '左爪右爪磨一磨，伸个大懒腰~' },
  { kind: 'room', floor: 1, slot: 'plant', name: '盆栽猫草', price: 35, pose: 'eat', line: '嫩嫩的猫草，偷偷啃一小口~' },
  { kind: 'room', floor: 2, slot: 'bed', name: '甜甜圈毛绒猫窝', price: 55, pose: 'nap', line: '蜷成一个甜甜圈，刚好窝进绒绒里~' },
  { kind: 'room', floor: 2, slot: 'furniture', name: '编织猫吊床', price: 75, pose: 'nap', line: '跳进编织吊床，摇着摇着就睡啦~' },
  { kind: 'room', floor: 2, slot: 'cabinet', name: '猫头保暖睡窝', price: 60, pose: 'nap', line: '钻进暖暖的小猫头，呼噜呼噜~' },
  { kind: 'room', floor: 2, slot: 'rug', name: '云朵毛绒地毯', price: 45, pose: 'roll', line: '抱住软云朵，翻个肚皮晒一晒！' },
  { kind: 'room', floor: 2, slot: 'lamp', name: '蘑菇小夜灯', price: 48, pose: 'relax', line: '蘑菇灯亮啦，把小爪子烘得暖暖的~' },
  { kind: 'room', floor: 2, slot: 'wallArt', name: '编织壁挂饰', price: 42, pose: 'play', line: '流苏轻轻晃，尾巴也跟着摆呀摆~' },
  { kind: 'room', floor: 2, slot: 'play', name: '藤编睡眠篮与软枕', price: 52, pose: 'nap', line: '鼻尖埋进小软枕，篮子里好香呀~' },
  { kind: 'room', floor: 3, slot: 'bed', name: '观景软榻卧椅', price: 70, pose: 'perch', line: '跳上窗边软榻，一起数数小星星！' },
  { kind: 'room', floor: 3, slot: 'furniture', name: '观星黄铜望远镜', price: 80, pose: 'stargaze', line: '凑到黄铜望远镜前看星星啦！' },
  { kind: 'room', floor: 3, slot: 'plant', name: '阶梯多层花架', price: 55, pose: 'relax', line: '一层一层闻花香，胡须上也沾了春天~' },
  { kind: 'room', floor: 3, slot: 'table', name: '树桩茶几与坐垫', price: 65, pose: 'relax', line: '踩踩茶几旁的小坐垫，陪你喝下午茶~' },
  { kind: 'room', floor: 3, slot: 'lamp', name: '复古挂式马灯', price: 50, pose: 'relax', line: '抬头眯眯眼，马灯像颗金色小星星~' },
  { kind: 'room', floor: 3, slot: 'decor', name: '悬挂藤蔓与盆栽', price: 45, pose: 'play', line: '叶尖在风里点头，我也伸爪碰碰它~' },
  { kind: 'room', floor: 3, slot: 'play', name: '下午茶点心盘', price: 42, pose: 'eat', line: '偷尝一口小饼干，胡须沾上饼干屑啦！' },
]
export type ItemKind = Item['kind']
export const ROOM_SLOTS: readonly RoomSlot[] = ['rug', 'bed', 'furniture', 'cabinet', 'play', 'plant', 'decor', 'table', 'lamp', 'wallArt']
export interface FloorTheme {
  floor: number
  title: string
  shortTitle: string
  subtitle: string
  recommended: readonly string[]
}
export const FLOOR_THEMES: readonly FloorTheme[] = [
  { floor: 0, title: '1F · 生活层', shortTitle: '生活层', subtitle: '货架 · 饮水 · 猫砂 · 门垫' },
  { floor: 1, title: '2F · 玩耍层', shortTitle: '玩耍层', subtitle: '爬架 · 隧道 · 跳台 · 抓柱' },
  { floor: 2, title: '3F · 休息层', shortTitle: '休息层', subtitle: '甜甜圈窝 · 吊床 · 睡窝 · 夜灯' },
  { floor: 3, title: '4F · 观景层', shortTitle: '观景层', subtitle: '软榻 · 望远镜 · 花架 · 树桩茶几' },
].map(theme => ({ ...theme, recommended: roomItems.filter(item => item.floor === theme.floor).map(item => item.name) }))
export const floorTheme = (floorIndex: number): FloorTheme =>
  FLOOR_THEMES[Math.max(0, Math.min(FLOOR_THEMES.length - 1, floorIndex))]
// 名称直接沿用首通掉落的背包键，老玩家无需兑换道具；零食/玩具/穿搭各扩充至 16 种，并配备独立互动演出。
export const items: Item[] = [
  // ── 16 种喂食零食（前 3 项沿用旧档兼容键） ──
  {name:'猫条', kind:'snack', price:15},
  {name:'小鱼干零食', kind:'snack', price:20},
  {name:'冻干', kind:'snack', price:25},
  {name:'三文鱼罐头', kind:'snack', price:28},
  {name:'金枪鱼慕斯', kind:'snack', price:26},
  {name:'羊奶布丁', kind:'snack', price:22},
  {name:'鲜虾肉泥', kind:'snack', price:30},
  {name:'舒芙蕾猫饼', kind:'snack', price:24},
  {name:'猫草饼干', kind:'snack', price:18},
  {name:'鸡肉肉松', kind:'snack', price:22},
  {name:'蛋黄脆球', kind:'snack', price:20},
  {name:'奶酪小方', kind:'snack', price:24},
  {name:'木天蓼果', kind:'snack', price:28},
  {name:'草莓酸奶杯', kind:'snack', price:25},
  {name:'鲜炖鸡汤', kind:'snack', price:32},
  {name:'猫薄荷糖', kind:'snack', price:26},

  // ── 16 种逗猫玩具（前 2 项沿用旧档兼容键） ──
  {name:'毛线球', kind:'toy', price:35},
  {name:'逗猫棒', kind:'toy', price:45},
  {name:'激光笔', kind:'toy', price:50},
  {name:'电动小老鼠', kind:'toy', price:58},
  {name:'弹簧羽毛球', kind:'toy', price:42},
  {name:'彩虹纸袋', kind:'toy', price:32},
  {name:'铃铛滚球', kind:'toy', price:38},
  {name:'会飞小蝴蝶', kind:'toy', price:55},
  {name:'泡泡机', kind:'toy', price:60},
  {name:'猫薄荷鱼', kind:'toy', price:48},
  {name:'不倒翁鼠', kind:'toy', price:44},
  {name:'摇摆弹簧棒', kind:'toy', price:46},
  {name:'响纸小团', kind:'toy', price:30},
  {name:'木质转盘球', kind:'toy', price:64},
  {name:'软萌绒球串', kind:'toy', price:40},
  {name:'音乐八音盒', kind:'toy', price:68},

  // ── 16 种猫咪穿搭（帽 5 / 颈饰 4 / 披肩背饰 4 / 坐垫 3；前 7 项沿用旧档兼容键） ──
  {name:'蝴蝶结', kind:'wearable', slot:'neck', price:40},
  {name:'小领结', kind:'wearable', slot:'neck', price:25},
  {name:'项圈', kind:'wearable', slot:'neck', price:60},
  {name:'珍珠丝带', kind:'wearable', slot:'neck', price:55},
  {name:'草莓披风', kind:'wearable', slot:'cape', price:30},
  {name:'樱花披肩', kind:'wearable', slot:'cape', price:52},
  {name:'小蜜蜂背包', kind:'wearable', slot:'cape', price:48},
  {name:'星空小翅膀', kind:'wearable', slot:'cape', price:65},
  {name:'草帽', kind:'wearable', slot:'hat', price:55},
  {name:'小橘帽', kind:'wearable', slot:'hat', price:70},
  {name:'皇冠发箍', kind:'wearable', slot:'hat', price:75},
  {name:'贝雷帽', kind:'wearable', slot:'hat', price:58},
  {name:'兔耳头套', kind:'wearable', slot:'hat', price:66},
  {name:'软垫', kind:'wearable', slot:'mat', price:50},
  {name:'荷包蛋坐垫', kind:'wearable', slot:'mat', price:56},
  {name:'樱花绒垫', kind:'wearable', slot:'mat', price:62},
  ...roomItems
]
export const findItem = (name: string) => items.find(item => item.name === name)

export type CatAnimKey =
  | 'idle' | 'sit' | 'sleep' | 'eat'
  | 'happy' | 'drink' | 'meow' | 'purr'
  | 'walk' | 'play' | 'climb' | 'roll'

export interface ItemInteractionSpec {
  // 前半段主动作与后半段收尾动作（与 12 套猫咪真实动画逐一绑定）
  primaryAction: CatAnimKey
  finishAction: CatAnimKey
  // 猫咪物理辅助位移动效风格
  moveStyle: 'still' | 'hop' | 'dash' | 'leap' | 'roll' | 'sway'
  // 专属可爱台词
  line: string
}

// 全部 16 种零食 + 16 种玩具的独立互动动作与台词表
export const ITEM_INTERACTIONS: Readonly<Record<string, ItemInteractionSpec>> = {
  // ── 16 种喂食专属互动 ──
  '猫条':       { primaryAction: 'drink', finishAction: 'purr',  moveStyle: 'still', line: '挤猫条啦！吧唧吧唧舔干净~' },
  '小鱼干零食': { primaryAction: 'eat',   finishAction: 'happy', moveStyle: 'hop',   line: '咔嚓咔嚓！酥脆小鱼干真香~' },
  '冻干':       { primaryAction: 'eat',   finishAction: 'happy', moveStyle: 'hop',   line: '啊呜接住小冻干，肉香满满！' },
  '三文鱼罐头': { primaryAction: 'eat',   finishAction: 'purr',  moveStyle: 'still', line: '哇开罐头啦！埋头炫三文鱼~' },
  '金枪鱼慕斯': { primaryAction: 'drink', finishAction: 'purr',  moveStyle: 'sway',  line: '绵密金枪鱼慕斯，幸福到眯眼~' },
  '羊奶布丁':   { primaryAction: 'drink', finishAction: 'purr',  moveStyle: 'sway',  line: 'Duang~ 软乎乎羊奶布丁好甜！' },
  '鲜虾肉泥':   { primaryAction: 'eat',   finishAction: 'happy', moveStyle: 'hop',   line: '弹牙大鲜虾！开心到原地蹦跶~' },
  '舒芙蕾猫饼': { primaryAction: 'eat',   finishAction: 'purr',  moveStyle: 'sway',  line: '像咬了一口软绵绵的云朵蛋糕~' },
  '猫草饼干':   { primaryAction: 'eat',   finishAction: 'roll',  moveStyle: 'roll',  line: '脆脆猫草香气上头，打个滚~' },
  '鸡肉肉松':   { primaryAction: 'eat',   finishAction: 'happy', moveStyle: 'hop',   line: '下起肉松小雨啦，全部接住！' },
  '蛋黄脆球':   { primaryAction: 'play',  finishAction: 'eat',   moveStyle: 'hop',   line: '先拨一下滚圆蛋黄球，再啊呜！' },
  '奶酪小方':   { primaryAction: 'eat',   finishAction: 'purr',  moveStyle: 'sway',  line: '浓香拉丝小奶酪，呼噜呼噜~' },
  '木天蓼果':   { primaryAction: 'meow',  finishAction: 'roll',  moveStyle: 'roll',  line: '木天蓼太上头啦！满地翻肚皮~' },
  '草莓酸奶杯': { primaryAction: 'drink', finishAction: 'happy', moveStyle: 'still', line: '舔舔草莓酸奶，胡须沾了白奶泡~' },
  '鲜炖鸡汤':   { primaryAction: 'drink', finishAction: 'purr',  moveStyle: 'sway',  line: '咕噜咕噜喝热鸡汤，全身暖洋洋~' },
  '猫薄荷糖':   { primaryAction: 'happy', finishAction: 'roll',  moveStyle: 'roll',  line: '薄荷香气飘起来啦，晕乎乎打滚~' },

  // ── 16 种逗猫玩具专属互动 ──
  '毛线球':     { primaryAction: 'play',  finishAction: 'happy', moveStyle: 'dash',  line: '滚吧毛线球！看我连环小猫拳~' },
  '逗猫棒':     { primaryAction: 'climb', finishAction: 'happy', moveStyle: 'leap',  line: '飞起来抓羽毛啦，差点就够到！' },
  '激光笔':     { primaryAction: 'walk',  finishAction: 'play',  moveStyle: 'dash',  line: '小红点别跑！左右冲刺猛扑！' },
  '电动小老鼠': { primaryAction: 'play',  finishAction: 'happy', moveStyle: 'dash',  line: '逮到你啦发条小老鼠，哼哼！' },
  '弹簧羽毛球': { primaryAction: 'play',  finishAction: 'play',  moveStyle: 'hop',   line: '左拍拍右拍拍，弹来弹去超好玩！' },
  '彩虹纸袋':   { primaryAction: 'play',  finishAction: 'happy', moveStyle: 'hop',   line: '沙沙钻进纸袋躲猫猫，探头吓你！' },
  '铃铛滚球':   { primaryAction: 'play',  finishAction: 'happy', moveStyle: 'dash',  line: '叮铃铃~ 追着会唱歌的小球跑！' },
  '会飞小蝴蝶': { primaryAction: 'climb', finishAction: 'happy', moveStyle: 'leap',  line: '小蝴蝶飞好高，腾空一跃扑住它！' },
  '泡泡机':     { primaryAction: 'play',  finishAction: 'happy', moveStyle: 'leap',  line: '啪！啪！戳破七彩大泡泡啦~' },
  '猫薄荷鱼':   { primaryAction: 'roll',  finishAction: 'roll',  moveStyle: 'roll',  line: '抱紧胖鱼鱼翻肚皮疯狂踢踹！' },
  '不倒翁鼠':   { primaryAction: 'play',  finishAction: 'meow',  moveStyle: 'sway',  line: '咦？一爪推倒怎么又摇起来啦！' },
  '摇摆弹簧棒': { primaryAction: 'climb', finishAction: 'play',  moveStyle: 'leap',  line: '绒球甩得好快，看我空中拦截！' },
  '响纸小团':   { primaryAction: 'play',  finishAction: 'roll',  moveStyle: 'hop',   line: '沙沙沙~ 踩响纸团的声音太解压！' },
  '木质转盘球': { primaryAction: 'play',  finishAction: 'happy', moveStyle: 'sway',  line: '球在轨道里转圈圈，盯住连拍！' },
  '软萌绒球串': { primaryAction: 'happy', finishAction: 'play',  moveStyle: 'hop',   line: '踮脚拍拍头顶三颗毛绒小球！' },
  '音乐八音盒': { primaryAction: 'meow',  finishAction: 'purr',  moveStyle: 'sway',  line: '听着八音盒叮咚小曲摇尾巴打呼~' }
}

export const getItemInteraction = (name: string): ItemInteractionSpec | undefined => ITEM_INTERACTIONS[name]

export type FurnitureChoreography =
  | 'tiptoe'
  | 'lap'
  | 'dig'
  | 'sweep'
  | 'knead'
  | 'roll'
  | 'chomp'
  | 'climbPerch'
  | 'tunnelDash'
  | 'wallHop'
  | 'batHigh'
  | 'pounce'
  | 'scratch'
  | 'curlNap'
  | 'hammockSwing'
  | 'burrow'
  | 'warmBask'
  | 'peekGaze'
  | 'sniffBloom'
  | 'teaSit'
  | 'gazeUp'

export type FurnitureFxKind =
  | 'aromaFish'
  | 'waterSplash'
  | 'sandPuff'
  | 'sweepDust'
  | 'cratePeek'
  | 'pawStamps'
  | 'bowlFeast'
  | 'crownPerch'
  | 'tunnelPop'
  | 'ledgeStars'
  | 'pomSwing'
  | 'mouseChase'
  | 'clawScratch'
  | 'grassNibble'
  | 'donutDream'
  | 'hammockDream'
  | 'caveWarmth'
  | 'cloudFluff'
  | 'lampGlow'
  | 'tasselBat'
  | 'pillowFeathers'
  | 'daybedStars'
  | 'constellation'
  | 'flowerPetals'
  | 'teaSteam'
  | 'lanternFireflies'
  | 'vineTouch'
  | 'biscuitCrumbs'

export interface FurnitureInteractionSpec {
  primaryAction: CatAnimKey
  finishAction: CatAnimKey
  // 从 56 帧（0..55）猫咪精灵表中精选的专属逐帧动作序列，让每件家具呈现肉眼可辨的独立猫姿
  primaryFrames: readonly number[]
  finishFrames: readonly number[]
  fps: number
  choreography: FurnitureChoreography
  fxKind: FurnitureFxKind
}

// 全部 28 件猫屋家具的猫咪独立动作演出表（家具保持静止，专注表现每件家具下猫咪自身的动作、姿态倾角与帧序差异）。
export const FURNITURE_INTERACTIONS: Readonly<Record<string, FurnitureInteractionSpec>> = {
  // ── 1F 生活层 ──
  '猫粮储物货架':     { primaryAction: 'climb', finishAction: 'eat',   primaryFrames: [44, 45, 46, 45], finishFrames: [13, 14, 15, 6],  fps: 5.5, choreography: 'tiptoe',       fxKind: 'aromaFish' },
  '双碗自动饮水台':   { primaryAction: 'drink', finishAction: 'purr',  primaryFrames: [20, 21, 22, 21], finishFrames: [23, 29, 30, 31], fps: 5.2, choreography: 'lap',          fxKind: 'waterSplash' },
  '猫耳造型猫砂盆':   { primaryAction: 'play',  finishAction: 'happy', primaryFrames: [38, 43, 39, 43], finishFrames: [55, 6, 17, 19],  fps: 7.4, choreography: 'dig',          fxKind: 'sandPuff' },
  '清洁铲与小扫帚':   { primaryAction: 'play',  finishAction: 'meow',  primaryFrames: [45, 40, 45, 41], finishFrames: [24, 25, 26, 27], fps: 7.2, choreography: 'sweep',        fxKind: 'sweepDust' },
  '储物木箱':         { primaryAction: 'climb', finishAction: 'meow',  primaryFrames: [44, 45, 44, 46], finishFrames: [25, 26, 44, 27], fps: 5.6, choreography: 'tiptoe',       fxKind: 'cratePeek' },
  '进门爪印垫':       { primaryAction: 'roll',  finishAction: 'purr',  primaryFrames: [54, 50, 54, 51], finishFrames: [28, 29, 30, 31], fps: 5.2, choreography: 'knead',        fxKind: 'pawStamps' },
  '猫碗与罐头组':     { primaryAction: 'eat',   finishAction: 'happy', primaryFrames: [12, 13, 14, 15], finishFrames: [17, 18, 19, 7],  fps: 6.0, choreography: 'chomp',        fxKind: 'bowlFeast' },

  // ── 2F 玩耍层 ──
  '多层实木猫爬架':   { primaryAction: 'happy', finishAction: 'sit',   primaryFrames: [16, 17, 18, 19], finishFrames: [4, 5, 6, 7],     fps: 5.8, choreography: 'climbPerch',   fxKind: 'crownPerch' },
  '趣味穿行猫隧道':   { primaryAction: 'walk',  finishAction: 'play',  primaryFrames: [38, 39, 35, 36], finishFrames: [44, 40, 42, 25], fps: 7.8, choreography: 'tunnelDash',   fxKind: 'tunnelPop' },
  '壁挂猫跳台':       { primaryAction: 'climb', finishAction: 'sit',   primaryFrames: [46, 47, 48, 49], finishFrames: [4, 6, 7, 5],     fps: 7.0, choreography: 'wallHop',      fxKind: 'ledgeStars' },
  '悬挂毛球玩具':     { primaryAction: 'climb', finishAction: 'play',  primaryFrames: [38, 17, 48, 18], finishFrames: [45, 46, 48, 19], fps: 7.2, choreography: 'batHigh',      fxKind: 'pomSwing' },
  '滚动毛线球与玩具鼠': { primaryAction: 'play', finishAction: 'walk', primaryFrames: [38, 39, 40, 41], finishFrames: [42, 43, 34, 36], fps: 8.2, choreography: 'pounce',       fxKind: 'mouseChase' },
  '剑麻猫抓柱':       { primaryAction: 'climb', finishAction: 'roll',  primaryFrames: [45, 46, 45, 47], finishFrames: [54, 54, 29, 30], fps: 8.4, choreography: 'scratch',      fxKind: 'clawScratch' },
  '盆栽猫草':         { primaryAction: 'eat',   finishAction: 'roll',  primaryFrames: [12, 21, 14, 15], finishFrames: [50, 51, 52, 53], fps: 5.6, choreography: 'chomp',        fxKind: 'grassNibble' },

  // ── 3F 休息层 ──
  '甜甜圈毛绒猫窝':   { primaryAction: 'roll',  finishAction: 'sleep', primaryFrames: [50, 54, 50, 8],  finishFrames: [8, 9, 10, 11],   fps: 3.4, choreography: 'curlNap',      fxKind: 'donutDream' },
  '编织猫吊床':       { primaryAction: 'sleep', finishAction: 'purr',  primaryFrames: [8, 9, 10, 11],   finishFrames: [9, 10, 29, 30],  fps: 2.6, choreography: 'hammockSwing', fxKind: 'hammockDream' },
  '猫头保暖睡窝':     { primaryAction: 'sit',   finishAction: 'sleep', primaryFrames: [4, 7, 29, 8],    finishFrames: [8, 9, 10, 11],   fps: 2.8, choreography: 'burrow',       fxKind: 'caveWarmth' },
  '云朵毛绒地毯':     { primaryAction: 'roll',  finishAction: 'happy', primaryFrames: [51, 52, 53, 52], finishFrames: [54, 17, 18, 19], fps: 6.2, choreography: 'roll',         fxKind: 'cloudFluff' },
  '蘑菇小夜灯':       { primaryAction: 'sit',   finishAction: 'purr',  primaryFrames: [4, 5, 28, 29],   finishFrames: [29, 30, 31, 28], fps: 3.6, choreography: 'warmBask',     fxKind: 'lampGlow' },
  '编织壁挂饰':       { primaryAction: 'play',  finishAction: 'meow',  primaryFrames: [44, 45, 17, 45], finishFrames: [24, 25, 26, 6],  fps: 6.4, choreography: 'batHigh',      fxKind: 'tasselBat' },
  '藤编睡眠篮与软枕': { primaryAction: 'purr',  finishAction: 'sleep', primaryFrames: [54, 28, 29, 30], finishFrames: [8, 9, 10, 11],   fps: 3.0, choreography: 'curlNap',      fxKind: 'pillowFeathers' },

  // ── 4F 观景层 ──
  '观景软榻卧椅':     { primaryAction: 'roll',  finishAction: 'purr',  primaryFrames: [54, 50, 28, 29], finishFrames: [29, 30, 31, 7],  fps: 3.6, choreography: 'warmBask',     fxKind: 'daybedStars' },
  '观星黄铜望远镜':   { primaryAction: 'climb', finishAction: 'happy', primaryFrames: [44, 45, 44, 25], finishFrames: [17, 18, 19, 6],  fps: 5.4, choreography: 'peekGaze',     fxKind: 'constellation' },
  '阶梯多层花架':     { primaryAction: 'idle',  finishAction: 'purr',  primaryFrames: [0, 44, 2, 44],   finishFrames: [28, 29, 30, 3],  fps: 4.4, choreography: 'sniffBloom',   fxKind: 'flowerPetals' },
  '树桩茶几与坐垫':   { primaryAction: 'sit',   finishAction: 'purr',  primaryFrames: [4, 5, 6, 7],     finishFrames: [28, 29, 30, 7],  fps: 3.8, choreography: 'teaSit',       fxKind: 'teaSteam' },
  '复古挂式马灯':     { primaryAction: 'meow',  finishAction: 'happy', primaryFrames: [44, 24, 25, 44], finishFrames: [6, 17, 7, 29],   fps: 4.6, choreography: 'gazeUp',       fxKind: 'lanternFireflies' },
  '悬挂藤蔓与盆栽':   { primaryAction: 'climb', finishAction: 'happy', primaryFrames: [45, 46, 17, 45], finishFrames: [18, 19, 6, 7],   fps: 6.4, choreography: 'batHigh',      fxKind: 'vineTouch' },
  '下午茶点心盘':     { primaryAction: 'eat',   finishAction: 'happy', primaryFrames: [12, 21, 13, 15], finishFrames: [29, 17, 19, 7],  fps: 5.8, choreography: 'chomp',        fxKind: 'biscuitCrumbs' }
}

export const getFurnitureInteraction = (name: string): FurnitureInteractionSpec | undefined =>
  FURNITURE_INTERACTIONS[name]
