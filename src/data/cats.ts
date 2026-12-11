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
  | { kind: 'room'; slot: RoomSlot }
)
export type ItemKind = Item['kind']
export const ROOM_SLOTS: readonly RoomSlot[] = ['wallpaper', 'rug', 'bed', 'furniture', 'cabinet', 'play', 'plant', 'decor', 'table', 'lamp', 'wallArt']
export interface FloorTheme {
  floor: number
  title: string
  shortTitle: string
  subtitle: string
  recommended: readonly string[]
}
// 固定 4 层主题猫咪小屋（底层生活、二层玩耍、三层休息、顶层观景）；背包优先展示本层主题配件，同时允许跨层自由混搭。
export const FLOOR_THEMES: readonly FloorTheme[] = [
  {
    floor: 0,
    title: '1F · 生活层',
    shortTitle: '生活层',
    subtitle: '食盆 · 饮水 · 推车 · 暖灯',
    recommended: [
      '陶瓷食盆', '猫咪小水碗', '自动饮水机', '猫粮收纳推车', '玄关暖光立灯', '猫咪食谱挂画',
      '小门花环', '猫爪圆地毯', '猫爪喂食柜', '甜品小吧台', '陶土小盆栽', '彩虹编织毯', '樱花墙纸'
    ]
  },
  {
    floor: 1,
    title: '2F · 玩耍层',
    shortTitle: '玩耍层',
    subtitle: '猫爬架 · 跑轮 · 隧道 · 跳板',
    recommended: [
      '原木猫爬架', '原木猫咪跑轮', '毛绒钻钻隧道', '墙面猫咪跳板', '彩球氛围落地灯', '毛线球花篮',
      '立式逗猫棒架', '猫抓板沙发', '木质猫爬架', '向日葵毯', '原木小书架', '彩旗吊灯'
    ]
  },
  {
    floor: 2,
    title: '3F · 休息层',
    shortTitle: '休息层',
    subtitle: '吊床 · 云朵床 · 香薰 · 夜灯',
    recommended: [
      '编织吊床', '云朵猫窝', '香薰床头小几', '月亮暖光小夜灯', '羽毛捕梦网', '助眠留声机柜',
      '软糯抱枕堆', '草莓软垫窝', '暖阳吊篮', '草莓猫爪毯', '垂吊绿萝架', '樱花墙纸', '花架绿植'
    ]
  },
  {
    floor: 3,
    title: '4F · 观景层',
    shortTitle: '观景层',
    subtitle: '望远镜 · 星星灯 · 茶几 · 星毯',
    recommended: [
      '观星望远镜', '暖黄星星灯', '云朵猫窝', '观星小茶几', '星月手绘挂毯', '星球玻璃夜灯',
      '多肉星空花盆', '星月云朵地毯', '星象地球仪柜', '吐司猫窝', '星空墙纸', '猫爪小挂钟', '墙面小搁板'
    ]
  }
]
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
  {name:'樱花墙纸', kind:'room', slot:'wallpaper', price:40}, {name:'星空墙纸', kind:'room', slot:'wallpaper', price:55},
  {name:'向日葵毯', kind:'room', slot:'rug', price:35}, {name:'彩虹编织毯', kind:'room', slot:'rug', price:50},
  {name:'木质猫爬架', kind:'room', slot:'furniture', price:65}, {name:'暖阳吊篮', kind:'room', slot:'furniture', price:75},
  {name:'花架绿植', kind:'room', slot:'decor', price:40}, {name:'彩旗吊灯', kind:'room', slot:'decor', price:45},
  // 精选 16 件贴纸绘本风新配件（分布在宽幅房间的 8 个预设槽位）
  {name:'云朵猫窝', kind:'room', slot:'bed', price:55},
  {name:'草莓软垫窝', kind:'room', slot:'bed', price:50},
  {name:'吐司猫窝', kind:'room', slot:'bed', price:45},
  {name:'编织吊床', kind:'room', slot:'furniture', price:70},
  {name:'原木猫爬架', kind:'room', slot:'furniture', price:80},
  {name:'猫爪喂食柜', kind:'room', slot:'cabinet', price:60},
  {name:'甜品小吧台', kind:'room', slot:'cabinet', price:75},
  {name:'原木小书架', kind:'room', slot:'cabinet', price:65},
  {name:'猫抓板沙发', kind:'room', slot:'play', price:55},
  {name:'毛线球花篮', kind:'room', slot:'play', price:40},
  {name:'猫爪圆地毯', kind:'room', slot:'rug', price:45},
  {name:'草莓猫爪毯', kind:'room', slot:'rug', price:45},
  {name:'陶土小盆栽', kind:'room', slot:'plant', price:30},
  {name:'垂吊绿萝架', kind:'room', slot:'plant', price:45},
  {name:'墙面小搁板', kind:'room', slot:'decor', price:40},
  {name:'猫爪小挂钟', kind:'room', slot:'decor', price:50},
  // 四层主题专属新增配件（观景 / 休息 / 玩耍 / 生活）
  {name:'观星望远镜', kind:'room', slot:'furniture', price:75},
  {name:'暖黄星星灯', kind:'room', slot:'decor', price:50},
  {name:'软糯抱枕堆', kind:'room', slot:'play', price:45},
  {name:'立式逗猫棒架', kind:'room', slot:'cabinet', price:55},
  {name:'陶瓷食盆', kind:'room', slot:'cabinet', price:40},
  {name:'猫咪小水碗', kind:'room', slot:'play', price:35},
  {name:'小门花环', kind:'room', slot:'decor', price:35},
  // 四层功能主题扩充贴纸绘本风配件（1F 生活 / 2F 玩耍 / 3F 休息 / 4F 观景）
  {name:'自动饮水机', kind:'room', slot:'table', price:50},
  {name:'猫粮收纳推车', kind:'room', slot:'furniture', price:65},
  {name:'玄关暖光立灯', kind:'room', slot:'lamp', price:45},
  {name:'猫咪食谱挂画', kind:'room', slot:'wallArt', price:38},
  {name:'原木猫咪跑轮', kind:'room', slot:'table', price:75},
  {name:'毛绒钻钻隧道', kind:'room', slot:'bed', price:50},
  {name:'墙面猫咪跳板', kind:'room', slot:'wallArt', price:55},
  {name:'彩球氛围落地灯', kind:'room', slot:'lamp', price:45},
  {name:'香薰床头小几', kind:'room', slot:'table', price:50},
  {name:'月亮暖光小夜灯', kind:'room', slot:'lamp', price:48},
  {name:'羽毛捕梦网', kind:'room', slot:'wallArt', price:42},
  {name:'助眠留声机柜', kind:'room', slot:'cabinet', price:65},
  {name:'观星小茶几', kind:'room', slot:'table', price:55},
  {name:'星月手绘挂毯', kind:'room', slot:'wallArt', price:48},
  {name:'星球玻璃夜灯', kind:'room', slot:'lamp', price:52},
  {name:'多肉星空花盆', kind:'room', slot:'plant', price:40},
  {name:'星月云朵地毯', kind:'room', slot:'rug', price:50},
  {name:'星象地球仪柜', kind:'room', slot:'cabinet', price:68}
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
