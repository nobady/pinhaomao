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
    coat:'#EAD3AC', patch:'#70554D', eye:'#68ADC9', tint:'#EADCD4'}
]
export type Item = { name: string; price: number } & (
  | { kind: 'snack' | 'toy'; slot?: undefined }
  | { kind: 'wearable'; slot: Slot }
  | { kind: 'room'; slot: RoomSlot }
)
export type ItemKind = Item['kind']
// 名称直接沿用首通掉落的背包键，老玩家无需兑换道具。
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
  {name:'花架绿植', kind:'room', slot:'decor', price:40}, {name:'彩旗吊灯', kind:'room', slot:'decor', price:45}
]
export const findItem = (name: string) => items.find(item => item.name === name)
