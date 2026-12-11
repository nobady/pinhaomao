import { adoptionCost, canAdoptExtra, canAdoptFree } from '../core/catCare'
import type { Point, Save } from '../core/types'
import { breeds } from '../data/cats'
import { catFace, drawCat } from './catArt'
import { box, icon, inside, label, oval, sparkle, type Ctx, type Rect } from './drawUtils'
import { raised } from './storybook'
import { macaron } from './theme'

const card = (i: number): Rect => ({x:30+55.5*i,y:362,w:52,h:69})
const confirm = {x:37,y:464,w:316,h:43}, rename = {x:220,y:307,w:101,h:34}
const close = {x:316,y:12,w:46,h:44}
const nameField = {x:38,y:305,w:174,h:38}

export class AdoptionModal {
  profile: typeof breeds[number]
  name: string
  constructor(private readonly save: Save) {
    this.profile=breeds.find(b=>!this.owned(b.id)) ?? breeds[0]
    this.name=this.profile.names[0]
  }
  private owned(id: string) { return this.save.cats.some(cat=>cat.breed===id) }
  actionAt(point: Point, height: number) {
    // 卡片始终位于安全区中央，命中和绘制使用相同的原点。
    const p={x:point.x,y:point.y-(height-530)/2}
    if (inside(p,close)) return 'dismiss'
    if (inside(p,nameField)) return 'edit-name'
    if (inside(p,rename)) return 'rename'
    if (inside(p,confirm) && (canAdoptFree(this.save) || canAdoptExtra(this.save))) return 'confirm'
    const i=breeds.findIndex((b,i)=>!this.owned(b.id) && inside(p,card(i)))
    if (i>=0) return 'breed-'+breeds[i].id
  }
  choose(action: string) {
    if (action==='rename') {
      // 排除现名再抽取，即使随机源总返回同一值也能立即换名。
      const choices=this.profile.names.filter(n=>n!==this.name)
      this.name=choices[Math.floor(Math.random()*choices.length)]
    } else {
      const b=breeds.find(b=>action==='breed-'+b.id && !this.owned(b.id))
      if (b) { this.profile=b; this.name=b.names[0] }
    }
  }
  draw(c: Ctx, height: number, bounds: Rect, now: number, shade: boolean) {
    if (shade) { c.fillStyle='rgba(76,56,88,.54)'; c.fillRect(bounds.x,bounds.y,bounds.w,bounds.h) }
    c.save(); c.translate(0,(height-530)/2)
    // 顶部一对圆润小猫耳（与主页绘本弹窗、猫窝面板完全统一）
    for (const [ex, dir] of [[86, -1], [304, 1]] as const) {
      c.save()
      c.beginPath()
      c.moveTo(ex - 20, 12); c.quadraticCurveTo(ex + dir * 5, -20, ex + 20, 12); c.closePath()
      c.fillStyle = macaron.peachLight; c.fill()
      c.strokeStyle = '#DBA5B8'; c.lineWidth = 1.6; c.stroke()
      c.beginPath()
      c.moveTo(ex - 11, 10); c.quadraticCurveTo(ex + dir * 3, -9, ex + 11, 10); c.closePath()
      c.fillStyle = '#FAC3D3'; c.fill()
      c.restore()
    }
    raised(c,{x:17,y:3,w:356,h:519},24,'#FFFDFB','#FCEEF4','#DBA5B8',5)
    box(c,22,8,346,509,20,'','rgba(255,255,255,.78)',1.2)
    icon(c,'paw',38,35,14,'#EC7B97')
    label(c,'猫咪领养中心',52,35,22,macaron.ink,true)
    const closeCircle: Rect = { x: 325, y: 18, w: 30, h: 30 }
    raised(c, closeCircle, 15, '#FBB7C5', '#EA7C96', '#CE627D', 2)
    box(c, closeCircle.x + 2, closeCircle.y + 2, closeCircle.w - 4, closeCircle.h - 4, 13, '', 'rgba(255,255,255,.72)', 1)
    icon(c,'close',340,33,14,macaron.white)
    box(c,34,65,322,214,18,this.profile.tint,'#DFB9C5',1.3)
    box(c,36.5,67.5,317,209,16,'','rgba(255,255,255,.68)',1.2)
    // 预览台复用猫窝中的猫咪，领养前后的花纹和比例一致。
    oval(c,195,216,93,17,'rgba(255,252,246,.76)')
    drawCat(c,this.profile,{},195,169,1.06,now)
    sparkle(c,88,135,7,'#FFF9E3'); sparkle(c,290,186,5,'#FFF9E3')
    label(c,this.profile.title,195,254,20,macaron.ink,true,'center')
    label(c,this.profile.trait,195,294,14,macaron.inkSoft,false,'center')
    // 猫名留出独立宽度，八字昵称也不会挤走编辑提示或随机按钮。
    box(c,nameField.x,nameField.y,nameField.w,nameField.h,12,'#FFFDFB','#D8B4C2',1.4)
    label(c,this.name,48,325,17,macaron.ink,true,'left',99)
    icon(c,'pencil',158,324,16,macaron.inkSoft)
    label(c,'自定义',169,325,12,macaron.inkSoft)
    raised(c,rename,13,macaron.lemonLight,macaron.peach,'#D99488',2)
    box(c,rename.x+3,rename.y+3,rename.w-6,rename.h-6,10,'','rgba(255,255,255,.68)',1.2)
    label(c,'换个萌名',270,324,14,macaron.ink,true,'center')
    breeds.forEach((b,i)=>{
      const r=card(i), active=b===this.profile
      box(c,r.x,r.y,r.w,r.h,12,active?macaron.mintLight:'#FFF9F4',active?'#7CB47D':'#DFC3CE',active?2.2:1.1)
      catFace(c,b,r.x+r.w/2,r.y+26,.31,now)
      label(c,b.title,r.x+r.w/2,r.y+54,11.5,macaron.ink,active,'center',r.w-4)
      if (this.owned(b.id)) icon(c,'check',r.x+r.w-10,r.y+10,11,'#559668')
    })
    const free=canAdoptFree(this.save), ready=free || canAdoptExtra(this.save)
    const terms=free?'本次免费领养':'满 '+(1+2*this.save.cats.length)+' 关免费 · 提前领养 '+adoptionCost+' 金币'
    label(c,terms,195,447,13,macaron.inkSoft,false,'center')
    raised(c,confirm,15,ready?macaron.mintLight:'#E6DCE8',ready?macaron.mint:'#CEC1D4',ready?'#73AA76':'#A799B0',3)
    box(c,confirm.x+3.5,confirm.y+3.5,confirm.w-7,confirm.h-7,12,'','rgba(255,255,255,.68)',1.2)
    label(c,ready?'确认领养带回家':'还差 '+(adoptionCost-this.save.coins)+' 金币',195,486,17,ready?'#2F5239':macaron.inkSoft,true,'center')
    c.restore()
  }
}
