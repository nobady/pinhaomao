import type { Point } from '../core/types'
import { box, icon, inside, kitten, label, oval, type Ctx, type Rect } from './drawUtils'
import { raised } from './storybook'
import { theme as t } from './theme'

export function giftPill(c: Ctx, r: Rect, claimed: boolean) {
  box(c,r.x,r.y,r.w,r.h,12,'#FFF0CD','#D4AE79')
  label(c,'侧边栏礼',r.x+r.w/2,r.y+r.h/2,13,t.ink,true,'center')
  if (!claimed) oval(c,r.x+r.w-3,r.y+3,4,4,'#CA6763')
}

const dismiss = {x:295,y:-139,w:45,h:42}
const collect = {x:68,y:77,w:254,h:44}
export class SidebarGift {
  note = ''
  actionAt(p: Point, h: number, claimed: boolean, eligible: boolean, supported: boolean) {
    // 弹层独占输入；未确认侧边栏来源时只提供导航。
    const local = {x:p.x,y:p.y-h/2}
    if (inside(local,dismiss)) return 'gift-close'
    if (!claimed && inside(local,collect)) {
      if (eligible) return 'gift-claim'
      if (supported) return 'gift-go'
    }
  }
  draw(c: Ctx,h: number,bounds: Rect,claimed: boolean,eligible: boolean,supported: boolean) {
    c.save()
    c.fillStyle='rgba(61,40,29,.58)'; c.fillRect(bounds.x,bounds.y,bounds.w,bounds.h)
    c.translate(0,h/2)
    raised(c,{x:35,y:-148,w:320,h:291},21,'#FFF8E5','#F1DCB9','#AE865F',4)
    box(c,41,-142,308,279,17,'','rgba(255,255,255,.68)',1.2)
    label(c,'侧边栏复访礼',195,-113,24,t.ink,true,'center')
    icon(c,'close',317,-118,17)
    kitten(c,142,-93,.85)
    box(c,82,-36,226,32,14,'#F7E3B1')
    label(c,'猫条 ×1 · 鱼干 +20',195,-20,17,t.ink,true,'center')
    label(c,claimed?'今日已领取，明天再来领猫条':eligible?'小猫等到你啦，收下今天的礼物吧': '打开抖音侧边栏，再点「拼好猫」回到猫窝',195,28,14,t.muted,false,'center',285)
    if (this.note && !claimed && !eligible) label(c,this.note,195,53,12,t.muted,false,'center')
    const active=!claimed && (eligible || supported)
    raised(c,collect,14,active?'#8EBB94':'#E5D9C1',active?'#558567':'#CEBEA3',active?'#517558':'#B6A88F',3)
    label(c,claimed?'今日已领取':eligible?'立即领取':supported?'去侧边栏进入':'当前版本暂不支持侧边栏',195,99,16,active?'#FFFBEA':t.muted,true,'center')
    c.restore()
  }
}
