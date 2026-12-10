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
export type Item = { name: string; price: number } & (
  | { kind: 'snack' | 'toy'; slot?: undefined }
  | { kind: 'wearable'; slot: Slot }
  | { kind: 'room'; slot: RoomSlot }
)
export type ItemKind = Item['kind']
export const ROOM_SLOTS: readonly RoomSlot[] = ['wallpaper', 'rug', 'bed', 'furniture', 'cabinet', 'play', 'plant', 'decor']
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
    subtitle: '食盆 · 水碗 · 小门 · 地毯',
    recommended: ['陶瓷食盆', '猫咪小水碗', '小门花环', '猫爪圆地毯', '猫爪喂食柜', '甜品小吧台', '陶土小盆栽', '彩虹编织毯']
  },
  {
    floor: 1,
    title: '2F · 玩耍层',
    shortTitle: '玩耍层',
    subtitle: '猫爬架 · 毛线球 · 逗猫棒',
    recommended: ['原木猫爬架', '毛线球花篮', '立式逗猫棒架', '猫抓板沙发', '木质猫爬架', '向日葵毯', '原木小书架']
  },
  {
    floor: 2,
    title: '3F · 休息层',
    shortTitle: '休息层',
    subtitle: '吊床 · 云朵床 · 抱枕',
    recommended: ['编织吊床', '云朵猫窝', '软糯抱枕堆', '草莓软垫窝', '暖阳吊篮', '草莓猫爪毯', '垂吊绿萝架']
  },
  {
    floor: 3,
    title: '4F · 观景层',
    shortTitle: '观景层',
    subtitle: '猫窝 · 望远镜 · 星星灯',
    recommended: ['观星望远镜', '暖黄星星灯', '云朵猫窝', '吐司猫窝', '星空墙纸', '猫爪小挂钟', '墙面小搁板']
  }
]
export const floorTheme = (floorIndex: number): FloorTheme =>
  FLOOR_THEMES[Math.max(0, Math.min(FLOOR_THEMES.length - 1, floorIndex))]
// 名称直接沿用首通掉落的背包键，老玩家无需兑换道具；后 16 项为贴纸绘本风宽幅楼层精选配件。
export const items: Item[] = [
  {name:'猫条', kind:'snack', price:15}, {name:'小鱼干零食', kind:'snack', price:20},
  {name:'冻干', kind:'snack', price:25}, {name:'毛线球', kind:'toy', price:35},
  {name:'逗猫棒', kind:'toy', price:45}, {name:'蝴蝶结', kind:'wearable', slot:'neck', price:40},
  {name:'小领结', kind:'wearable', slot:'neck', price:25}, {name:'项圈', kind:'wearable', slot:'neck', price:60},
  {name:'草莓披风', kind:'wearable', slot:'cape', price:30}, {name:'草帽', kind:'wearable', slot:'hat', price:55},
  {name:'小橘帽', kind:'wearable', slot:'hat', price:70}, {name:'软垫', kind:'wearable', slot:'mat', price:50},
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
  {name:'小门花环', kind:'room', slot:'decor', price:35}
]
export const findItem = (name: string) => items.find(item => item.name === name)
