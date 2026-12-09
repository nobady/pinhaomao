import { AFFECTION_PERKS, affectionProgress, canAdoptFree, currentCat, puzzleCoinBonusRate } from '../core/catCare'
import type { Point, Save } from '../core/types'
import { breeds, items, type Item } from '../data/cats'
import { catBodyPose, catFace, drawCat, hitTestCat, itemArt, type CatMotion } from './catArt'
import { box, guideHand, heart, icon, inside, label, oval, sparkle, spotlight, type Ctx, type Rect } from './drawUtils'
import { enamel, raised } from './storybook'
import { CatRoam, ease, mix, type RoamStage, type RoomSpot } from './catRoam'
import { roomArt, wallMotif } from './roomArt'
import { macaron, theme as t } from './theme'

const tabs = [
  {kind:'snack', title:'喂食', art:'猫条', top:'#FCE2CA', bottom:'#F1BA8E', rim:'#C6885E', glow:'rgba(246,193,144,.48)'},
  {kind:'toy', title:'逗猫', art:'毛线球', top:'#DCF1E5', bottom:'#A1CEB5', rim:'#6B9B82', glow:'rgba(167,214,187,.48)'},
  {kind:'wearable', title:'装扮', art:'蝴蝶结', top:'#FBDDE2', bottom:'#EAAEB6', rim:'#BA7B84', glow:'rgba(238,176,184,.48)'},
  {kind:'shop', title:'小店', art:'', top:'#FCEBB9', bottom:'#ECC877', rim:'#BC9547', glow:'rgba(245,213,132,.50)'}
] as const
export type Tab = typeof tabs[number]['kind']

// 精简双行漂浮顶栏（总高 <= 86px），为阳光猫窝留出开阔舞台。
const back: Rect = {x:10,y:10,w:80,h:34}
const catName: Rect = {x:96,y:10,w:146,h:34}
const sound: Rect = {x:342,y:10,w:36,h:34}
const affectionBar: Rect = {x:10,y:50,w:252,h:34}
const guideSkip: Rect = {x:309,y:10,w:70,h:36}

// 左右墙面轻量圆形浮标（不占顶栏、不遮挡猫咪活动区；领养中心常驻猫窝右侧，已移除侧边栏礼）。
const portrait=(i: number): Rect=>({x:10,y:100+i*48,w:42,h:42})
const add: Rect = {x:320,y:98,w:62,h:56}
const record: Rect = {x:326,y:164,w:56,h:54}

// 可爱气泡式底部操作坞与云朵托盘。
const tabRect=(i: number,h: number): Rect=>({x:16+92*i,y:h-80,w:82,h:68})
const drawerTop=(h: number)=>h-226
const itemRect=(i: number,h: number): Rect=>({x:22+i*116,y:drawerTop(h)+43,w:108,h:86})
const pageRect=(next: boolean,h: number): Rect=>({x:next?338:266,y:drawerTop(h)+7,w:32,h:32})
const shopAd=(h: number): Rect=>({x:20,y:drawerTop(h)+9,w:236,h:28})
const wardrobeRect=(room:boolean,h:number): Rect=>({x:room?134:20,y:drawerTop(h)+9,w:108,h:28})
const perkClose=(h:number): Rect=>({x:108,y:h/2+157,w:174,h:39})

const guidePages=[
  ['摸摸小猫','轻点小猫可以摸头互动，','涨亲密度升级还会送小鱼干金币哦！'],
  ['喂食、逗猫与装扮','闯关送的猫条、玩具和装扮都在这里，','快给小猫喂零食或换新装扮吧！'],
  ['小店与继续拼图','赚来的小鱼干可在小店买更多道具，','点左上角「← 回主页」继续拼图闯关！']
]

interface RoomLayout {
  wy: number
  wh: number
  treeX: number
  treeY: number
  treeScale: number
  basketX: number
  basketY: number
  basketScale: number
  spots: RoomSpot[]
  tapTargets: Array<{ spot: RoomSpot; rect: Rect }>
}

function buildRoomLayout(floor: number, rug: number, decor: Save['room']): RoomLayout {
  const wy = 108
  const wh = Math.max(58, Math.min(156, floor - wy - 16))
  const sillY = wy + wh
  const treeX = 78, treeY = floor - 42, treeScale = 1.22
  const basketX = 282, basketY = floor - 48, basketScale = 1.2

  const spots: RoomSpot[] = []
  const tapTargets: Array<{ spot: RoomSpot; rect: Rect }> = []

  // 1) 阳光窗台（常驻可用，零家具也能跳上去晒太阳看风景）
  const windowSpot: RoomSpot = {
    id: 'window',
    kind: 'window',
    x: 124,
    y: sillY + 1,
    scale: 0.55,
    preferPose: 'perch',
    launchX: 126,
    launchDepth: 0.08
  }
  spots.push(windowSpot)
  tapTargets.push({ spot: windowSpot, rect: { x: 60, y: wy, w: 128, h: wh + 10 } })

  // 2) 木质猫爬架（已布置时激活，支持中层平台两段式优雅起落）
  if (decor.furniture === '木质猫爬架') {
    const treeSpot: RoomSpot = {
      id: 'tree',
      kind: 'tree',
      x: treeX - 13.5 * treeScale,
      y: treeY - 40 * treeScale + 2,
      scale: 0.54,
      preferPose: 'perch',
      launchX: treeX + 36,
      launchDepth: 0.1,
      midX: treeX + 14 * treeScale,
      midY: treeY - 9 * treeScale + 2,
      midScale: 0.58
    }
    spots.push(treeSpot)
    // 家具优先于背景窗台响应点击（猫爬架位于窗台下方偏左）
    tapTargets.unshift({ spot: treeSpot, rect: { x: treeX - 46, y: treeY - 54, w: 94, h: 106 } })
  }

  // 3) 暖阳吊篮（已布置时激活，小猫钻进吊篮蜷缩打盹随篮轻晃）
  if (decor.furniture === '暖阳吊篮') {
    const basketSpot: RoomSpot = {
      id: 'basket',
      kind: 'basket',
      x: basketX,
      y: basketY + 12,
      scale: 0.53,
      preferPose: 'nap',
      launchX: basketX - 16,
      launchDepth: 0.12
    }
    spots.push(basketSpot)
    tapTargets.unshift({ spot: basketSpot, rect: { x: basketX - 42, y: basketY - 48, w: 84, h: 96 } })
  }

  // 4) 地毯热点（常驻地板玩耍锚点，方便后续扩展更多猫家具）
  spots.push({
    id: 'rug',
    kind: 'rug',
    x: 195,
    y: rug + 6,
    scale: 0.68,
    preferPose: 'play',
    launchX: 195,
    launchDepth: 0.45
  })

  return { wy, wh, treeX, treeY, treeScale, basketX, basketY, basketScale, spots, tapTargets }
}

function drawBasketFrontLip(c: Ctx, x: number, y: number, scale: number) {
  // 覆盖在吊篮打盹小猫下缘的编织前檐，营造真实窝进吊篮的立体包裹感。
  c.save(); c.translate(x, y); c.scale(scale, scale)
  c.beginPath()
  c.moveTo(-31, 4); c.quadraticCurveTo(0, 16, 31, 4)
  c.bezierCurveTo(27, 34, -27, 34, -31, 4)
  c.fillStyle = '#DBB17F'; c.fill()
  c.strokeStyle = '#B98F66'; c.lineWidth = 1.4
  for (let i = -21; i <= 21; i += 7) {
    c.beginPath(); c.moveTo(i, 9); c.quadraticCurveTo(i + 4, 15, i * .7, 22); c.stroke()
  }
  c.beginPath(); c.moveTo(-27, 13); c.quadraticCurveTo(0, 26, 27, 13)
  c.strokeStyle = '#BE9368'; c.lineWidth = 2; c.stroke()
  c.restore()
}

function drawButterfly(c: Ctx, x: number, y: number, now: number) {
  const flap = Math.sin(now / 75)
  const w = 4.2 + 2.4 * Math.abs(flap)
  c.save(); c.translate(x, y); c.rotate(Math.sin(now / 260) * .22)
  oval(c, 0, 0, 12, 12, 'rgba(255,238,166,.26)')
  oval(c, -w * .75, -2.2, w, 4.2, '#F7D27D')
  oval(c, w * .75, -2.2, w, 4.2, '#F7D27D')
  oval(c, -w * .55, 2.6, w * .7, 3, '#F4A9A8')
  oval(c, w * .55, 2.6, w * .7, 3, '#F4A9A8')
  oval(c, 0, 0, 1.3, 4.2, '#6A4C41')
  sparkle(c, -w, -6, 2.6, '#FFF7D2')
  c.restore()
}

function miniBowl(c: Ctx, x: number, y: number) {
  c.save(); c.translate(x,y)
  oval(c,0,-2.5,6.5,2.6,'#C9854B')
  c.beginPath(); c.moveTo(-7,-2); c.lineTo(-5.5,5); c.quadraticCurveTo(0,7,5.5,5); c.lineTo(7,-2); c.closePath()
  c.fillStyle='#E39E67'; c.fill(); c.strokeStyle='#8E5B37'; c.lineWidth=1.2; c.stroke()
  oval(c,-1.5,-3,1.8,1.1,'#FFE0AE'); oval(c,2,-2.7,1.6,1,'#FFE0AE')
  c.restore()
}

function miniSmiley(c: Ctx, x: number, y: number) {
  c.save(); c.translate(x,y)
  oval(c,0,0,7,7,'#A2CEAE')
  oval(c,0,-.3,6.2,6.2,'#E2F3E4')
  c.strokeStyle='#4F7E60'; c.lineWidth=1.2; c.beginPath(); c.arc(0,0,6.5,0,Math.PI*2); c.stroke()
  oval(c,-2.3,-1.2,1,1.2,'#4F7E60'); oval(c,2.3,-1.2,1,1.2,'#4F7E60')
  c.beginPath(); c.moveTo(-2.6,1.6); c.quadraticCurveTo(0,4.2,2.6,1.6); c.stroke()
  c.restore()
}

function wallBadge(c: Ctx, r: Rect, title: string, top: string, bottom: string, rim: string, drawGlyph: (cx: number, cy: number) => void, dot = false) {
  const cx=r.x+r.w/2, cy=r.y+19
  c.save()
  c.shadowColor='rgba(105,72,49,.20)'; c.shadowBlur=6; c.shadowOffsetY=2
  oval(c,cx,cy,19.5,19.5,'#FFFDF7')
  c.restore()
  oval(c,cx,cy+1.2,17.5,17.5,rim)
  c.beginPath(); c.arc(cx,cy,17,0,Math.PI*2)
  c.fillStyle=enamel(c,cy-17,34,top,bottom); c.fill()
  c.strokeStyle='#FFFDF7'; c.lineWidth=2.2; c.stroke()
  drawGlyph(cx,cy)
  box(c,r.x+1,r.y+35,r.w-2,18,9,'rgba(255,250,244,.95)',rim,1.1)
  label(c,title,cx,r.y+44,10.5,macaron.ink,true,'center',r.w-6)
  if (dot) { oval(c,cx+14,cy-13,5,5,'#FFFDF7'); oval(c,cx+14,cy-13,3.6,3.6,'#D45550') }
}

function room(
  c: Ctx,
  bounds: Rect,
  floor: number,
  rug: number,
  bottom: number,
  now: number,
  decor: Save['room'],
  layout: RoomLayout,
  basketSway: number
) {
  const sky=decor.wallpaper==='星空墙纸', pink=decor.wallpaper==='樱花墙纸'
  c.fillStyle=enamel(c,0,bottom,sky?'#A8BFD6':pink?'#F5D6D6':'#FCEFD7',sky?'#E1E8EB':pink?'#FCE9DC':'#F3D8B2')
  c.fillRect(bounds.x,bounds.y,bounds.w,bounds.h)
  for (let x=12;x<390;x+=24) {
    c.fillStyle='rgba(255,255,247,.26)'; c.fillRect(x,0,2,floor)
  }
  if (decor.wallpaper) {
    // 花纹错行排布，保留窗框与家具前后的遮挡关系。
    for (let y=106,row=0;y<floor-5;y+=36,row++) for (let x=12+(row%2)*21;x<388;x+=44)
      wallMotif(c,decor.wallpaper,x,y)
  }
  c.fillStyle=enamel(c,floor,bottom-floor,'#DDB48D','#EBC8A0')
  c.fillRect(bounds.x,floor,bounds.w,bounds.y+bounds.h-floor)
  box(c,0,floor-8,390,8,2,'#C29772')
  for (let i=0;i<7;i++) {
    const py=floor+24+i*36
    if (py>bounds.y+bounds.h) break
    c.fillStyle='#D1A883'; c.fillRect(0,py,390,1); c.fillRect((i*97)%320,py,1,36)
  }
  // 阳光窗台置于左中空墙，附带暖木宽窗台板供小猫跃上揣手看风景。
  const { wy, wh } = layout
  raised(c,{x:64,y:wy,w:120,h:wh},12,'#DFC7A7','#BD9876','#AC8568',3)
  box(c,70,wy+6,108,wh-12,8,enamel(c,wy,wh,'#B7DBDA','#F9E6BA'))
  oval(c,148,wy+22,10,10,'#FFF2C6')
  c.fillStyle='#FAE6C7'; c.fillRect(122,wy+6,4,wh-12); c.fillRect(71,wy+wh*.54,105,4)
  const sway=Math.sin(now/1250)*2.8
  for (const side of [0,1]) {
    c.save(); c.translate(side?182:66,wy+2); c.scale(side?-1:1,1)
    c.beginPath(); c.moveTo(-3,-2); c.lineTo(34,-2); c.quadraticCurveTo(28+sway,wh*.4,12,wh*.58)
    c.quadraticCurveTo(14+sway,wh*.82,19+sway,wh); c.lineTo(-3,wh); c.closePath()
    c.fillStyle='#ECBAA1'; c.fill(); c.strokeStyle='#CE9C87'; c.lineWidth=1.5; c.stroke()
    c.fillStyle='#A8936E'; c.fillRect(-1,wh*.55,15,3); c.restore()
  }
  // 突出暖木窗台台面
  raised(c,{x:58,y:wy+wh-3,w:132,h:9},4,'#EED6B4','#CFA77E','#A9815F',2.5)
  c.beginPath(); c.moveTo(92,wy+wh+6); c.lineTo(156,wy+wh+6); c.lineTo(310,bottom); c.lineTo(78,bottom)
  c.fillStyle='rgba(255,246,199,.32)'; c.fill()
  // 阳光光束里轻盈飘动的金色小光点
  for (let i=0;i<5;i++) {
    const mx=118+i*32+Math.sin(now/1100+i*1.9)*14
    const my=wy+wh+28+((i*53+now/38)%(Math.max(60,bottom-wy-wh-60)))
    oval(c,mx,my,3.4,3.4,'rgba(255,244,196,.42)')
    sparkle(c,mx,my,2.2,'rgba(255,252,232,.78)')
  }

  const fy=wy+26
  raised(c,{x:244,y:fy,w:55,h:48},5,'#D9AF80','#C2976D','#AC815B',2)
  box(c,249,fy+5,45,38,2,'#E7EBD7')
  catFace(c,breeds[2],272,fy+27,.27,720)
  // 叶片围绕茎顶分布，花盆坐落在墙脚。
  for (let i=0;i<7;i++) {
    const px=347+Math.sin(i*2)*12, py=floor-18-i*3
    c.beginPath(); c.moveTo(346,floor-13); c.quadraticCurveTo(347,py+2,px,py-7)
    c.strokeStyle='#7D9276'; c.lineWidth=2; c.stroke()
    oval(c,px,py-9,5,9,i%2?'#8BA58B':'#A4B794')
  }
  box(c,331,floor-18,32,22,6,'#C88F71','#A9785F')
  box(c,328,floor-23,38,8,3,'#E4AB88','#AD8069')

  const rw=Math.min(165,96+(bottom-floor)*.36), rh=Math.min(31,(bottom-floor)*.18)
  if (decor.rug) {
    roomArt(c,decor.rug,195,rug,rw/41,rh/35)
  } else {
    oval(c,195,rug+3,rw,rh,'#BD947D')
    oval(c,195,rug,rw,rh,'#E5B8A0')
    for (let i=0;i<64;i++) {
      const a=i*Math.PI/32
      oval(c,195+(rw-8)*Math.cos(a),rug+(rh-4)*Math.sin(a),2.3,.85,'#FBE0BD')
    }
  }
  if (decor.furniture==='木质猫爬架') {
    roomArt(c,decor.furniture,layout.treeX,layout.treeY,layout.treeScale)
  }
  if (decor.furniture==='暖阳吊篮') {
    const bx=layout.basketX+basketSway, by=layout.basketY
    c.beginPath(); c.moveTo(layout.basketX,88); c.lineTo(bx,by-60)
    c.strokeStyle='#AC8762'; c.lineWidth=2.2; c.stroke()
    roomArt(c,decor.furniture,bx,by,layout.basketScale)
  }
  if (decor.decor==='花架绿植') roomArt(c,decor.decor,decor.furniture==='木质猫爬架'?286:58,floor-29,.92)
  if (decor.decor==='彩旗吊灯') roomArt(c,decor.decor,195,112,4.45,1.8)
}

export class CatHomeScene {
  recordSince?: number
  videoPath?: string
  tab?: Tab
  page=0
  openedAt=0
  feedback?: {text: string; since: number; motion?: CatMotion; item?: string; line?: string; popText?: string}
  guideStep=0
  constructor(readonly save: Save, private readonly enteredAt: number, readonly fromPuzzle = false) {
    if (!save.tutorials.homeGuideDone) this.guideStep=1
  }
  wardrobe: 'wearable'|'room'='wearable'
  perksOpen=false
  perkMessage=''
  roomFlash=-Infinity
  private walks=new Map<string,CatRoam>()
  private cameraAt=0
  private openFrom=0
  private focusFrom=new Map<string,number>()
  private get fitting() { return this.tab==='wearable' && this.wardrobe==='wearable' }
  private catalog() {
    const kind=this.tab==='wearable'?this.wardrobe:this.tab
    return kind==='shop'?items:items.filter(i=>i.kind===kind)
  }
  private drawerAmount(now:number) {
    return mix(this.openFrom,this.tab?1:0,ease((now-this.cameraAt)/420))
  }
  private focus(id:string,now:number) {
    return mix(this.focusFrom.get(id)??0,this.fitting && id===this.save.selectedCatId?1:0,ease((now-this.cameraAt)/420))
  }
  startTransition(now:number) {
    // 快速反复点标签或在试衣时切换猫咪，从屏幕上的实际插值继续过渡。
    this.focusFrom=new Map(this.save.cats.map(cat=>[cat.id,this.focus(cat.id,now)]))
    this.openFrom=this.drawerAmount(now); this.cameraAt=now
  }
  toggleTab(kind: Tab, now: number) {
    this.startTransition(now)
    this.tab=this.tab===kind?undefined:kind
    if (this.tab==='wearable') this.wardrobe='wearable'
    this.openedAt=now; this.page=0
  }
  setWardrobe(room:boolean,now:number) {
    this.startTransition(now); this.wardrobe=room?'room':'wearable'; this.page=0
  }
  hold(id:string,now:number) { this.walks.get(id)?.hold(now) }
  private stage(h:number,now:number) {
    const bottom=h-88-144*this.drawerAmount(now)
    const floor=160+(bottom-160)*.46
    const rug=160+(bottom-160)*.68
    const floorTop=floor+8
    const floorBottom=Math.max(floorTop+28,bottom-38)
    const layout=buildRoomLayout(floor,rug,this.save.room)
    return {bottom,floor,rug,floorTop,floorBottom,layout}
  }
  private ensureWalk(id: string, index: number, now: number) {
    let walk=this.walks.get(id)
    if (!walk) { walk=new CatRoam(index,now); this.walks.set(id,walk) }
    return walk
  }
  callCatToSpot(catId: string, spotId: string, h: number, now: number): RoomSpot | undefined {
    const idx=this.save.cats.findIndex(c=>c.id===catId)
    if (idx<0) return undefined
    const st=this.stage(h,now)
    const spot=st.layout.spots.find(s=>s.id===spotId)
    if (!spot) return undefined
    const walk=this.ensureWalk(catId,idx,now)
    const roamStage: RoamStage={floorTop:st.floorTop,floorBottom:st.floorBottom,spots:st.layout.spots}
    walk.goToSpot(spot,roamStage,now)
    return spot
  }
  private basketSway(now: number) {
    const occupied=this.save.cats.some(cat=>this.walks.get(cat.id)?.currentSpotId==='basket')
    return Math.sin(now/(occupied?920:1500))*(occupied?5.2:1.4)
  }
  private actors(h:number,now:number) {
    const st=this.stage(h,now)
    const {bottom,floorTop,floorBottom,layout}=st
    const main=this.save.selectedCatId!
    const focus=this.focus(main,now)
    const occupied=new Set<string>()
    for (const cat of this.save.cats) {
      const sid=this.walks.get(cat.id)?.currentSpotId
      if (sid) occupied.add(sid)
    }
    const basketSway=this.basketSway(now)
    return this.save.cats.map((cat,i)=>{
      const walk=this.ensureWalk(cat.id,i,now)
      const f=this.focus(cat.id,now)
      const othersOccupied=new Set(occupied)
      if (walk.currentSpotId) othersOccupied.delete(walk.currentSpotId)
      const roamStage: RoamStage={floorTop,floorBottom,spots:layout.spots,occupiedSpots:othersOccupied}
      const roam=walk.pose(now,cat,!!this.guideStep || f>.001,roamStage)
      const inBasket=roam.spotId==='basket' && (roam.mode==='nap' || roam.mode==='perch')
      const swayX=inBasket?basketSway:0
      const scale=mix(roam.scale,Math.min(1.18,(bottom-150)/175),f)
      const roamCenterY=roam.y-62*roam.scale
      const x=mix(roam.x+swayX,195,f), y=mix(roamCenterY,(120+bottom)/2+12,f)
      const feetY=y+62*scale
      const age=this.feedback?now-this.feedback.since:Infinity
      const motion=cat.id===main && age<1050?this.feedback?.motion:undefined
      const clock=now+i*431
      // 被摸/吃播/试衣特写/教学期间切换回正面坐姿；其余时刻呈现 3/4 跑跳团子或高台揣手面包猫。
      const sitting=!!motion || f>.01 || !!this.guideStep
      const body={...roam,face:sitting?1:roam.face,mode:sitting?undefined:roam.mode,lift:sitting?0:roam.lift}
      return {cat,roam,body,motion,clock,x,y,feetY,scale,focus:f,inBasket:inBasket && !sitting,alpha:1-Math.max(0,focus-f)}
    }).sort((a,b)=>a.focus-b.focus || a.feetY-b.feetY)
  }
  private guideButton(h: number,now:number): Rect {
    // 第一步的卡片在猫头上方，其余两步移到底栏上方，让聚光目标始终可见。
    const actor=this.actors(h,now).find(a=>a.cat.id===this.save.selectedCatId)!
    const top=this.guideStep===1 ? Math.max(56,actor.y-95*actor.scale-161) : h-268
    return {x:185,y:top+97,w:154,h:43}
  }
  actionAt(p: Point,h: number,now: number) {
    if (this.perksOpen) return inside(p,perkClose(h))?'perks-close':undefined
    if (this.guideStep) {
      if (inside(p,guideSkip)) return 'guide-skip'
      if (inside(p,this.guideButton(h,now))) return 'guide-next'
      return
    }
    if (inside(p,affectionBar)) return 'perks-open'
    if (inside(p,catName)) return 'edit-name'
    if (inside(p,back)) return 'back'
    if (inside(p,sound)) return 'sound'
    if (inside(p,record)) return 'record'
    if (this.save.cats.length<breeds.length && inside(p,add)) return 'adoption'
    if (this.save.cats.length>1) {
      const i=this.save.cats.findIndex((_,idx)=>inside(p,portrait(idx)))
      if (i>=0) return 'select-'+this.save.cats[i].id
    }
    const tab=tabs.find((_,i)=>inside(p,tabRect(i,h)))
    if (tab) return 'tab-'+tab.kind
    const top=drawerTop(h)
    if (this.tab) {
      const list=this.catalog()
      // 展开时只让露出的按钮和物品响应，抽屉后方的轻抚不会误买。
      if (p.y>=top+this.drawerOffset(now)) {
        if (this.tab==='wearable') {
          if (inside(p,wardrobeRect(false,h))) return 'wardrobe-cat'
          if (inside(p,wardrobeRect(true,h))) return 'wardrobe-room'
        }
        if (this.tab==='shop' && inside(p,shopAd(h)) && this.save.daily.shopAdCount<3) return 'shop-ad'
        if (this.page>0 && inside(p,pageRect(false,h))) return 'previous'
        if ((this.page+1)*3<list.length && inside(p,pageRect(true,h))) return 'more'
        const item=list.slice(this.page*3,this.page*3+3).find((_,i)=>inside(p,itemRect(i,h)))
        if (item) return 'item-'+item.name
      }
    }
    if (this.tab && p.y>=top) return
    // 与绘制共用当前位置，按逆景深优先命中前景/高台小猫，忽略已淡出的伙伴。
    for (const a of this.actors(h,now).reverse()) {
      if (a.alpha<=.5) continue
      const body=catBodyPose(a.clock,a.motion,now-(this.feedback?.since??now),a.body)
      const dx=((p.x-a.x)/a.scale-body.dx)/body.sx
      const dy=((p.y-a.y)/a.scale-62+body.lift)/body.sy+62
      if (hitTestCat(dx,dy,body.quad)) return 'pet-'+a.cat.id
    }
    // 全景模式下轻点窗台 / 木质猫爬架 / 暖阳吊篮，主动呼唤当前小猫跃上去玩耍！
    if (!this.fitting) {
      const { layout } = this.stage(h, now)
      for (const target of layout.tapTargets) {
        if (inside(p, target.rect)) return 'spot-' + target.spot.id
      }
    }
  }
  private drawerOffset(now: number) {
    return 142*(1-Math.min(1,Math.max(0,(now-this.openedAt)/180)))**2
  }
  draw(c: Ctx, h: number, bounds: Rect, now: number, pressed?: string) {
    const cat=currentCat(this.save)!
    const level=affectionProgress(cat.affection)
    const {floor,rug,bottom,layout}=this.stage(h,now)
    const actors=this.actors(h,now)
    const basketSway=this.basketSway(now)

    // 1) 房间背景、暖木窗台、家具与光斑
    room(c,bounds,floor,rug,bottom,now,this.save.room,layout,basketSway)

    // 2) 猫咪漫步、窗台/猫爬架/吊篮跳跃与互动舞台（严格位于顶栏和底部操作坞之下）
    const fx=this.feedback, age=fx?now-fx.since:Infinity
    const {x,y,scale}=actors.find(a=>a.cat===cat)!
    for (const a of actors) {
      if (a.alpha<=0) continue
      const active=a.cat===cat, m=a.motion
      const {roam:r}=a
      c.save(); c.globalAlpha=a.alpha
      if (a.focus>0) {
        const glow=c.createRadialGradient(a.x,a.y,8,a.x,a.y,132*a.scale)
        glow.addColorStop(0,'rgba(255,238,166,'+.94*a.focus+')')
        glow.addColorStop(1,'rgba(255,222,135,0)')
        c.fillStyle=glow; c.fillRect(a.x-158,a.y-158,316,316)
      }
      if (a.focus>0 || a.cat.affection>=200) {
        // 五级星环常驻；试衣时星尘随特写一起渐显。
        c.save(); c.globalAlpha=a.alpha*Math.max(a.focus,a.cat.affection>=200?1:0)
        for (let j=0;j<10;j++) {
          const phase=now/2200+j*Math.PI/5
          sparkle(c,a.x+Math.cos(phase)*73*a.scale,a.y+Math.sin(phase)*89*a.scale,2+j%3,'#E8B75E')
        }
        c.restore()
      }
      drawCat(c,breeds.find(b=>b.id===a.cat.breed)!,a.cat.equipped,a.x,a.y,a.scale,a.clock,
        m,age,fx?.item,a.body)
      // 窝在吊篮里时叠画编织前檐，小猫真实蜷缩在篮中随篮摇晃。
      if (a.inBasket && this.save.room.furniture==='暖阳吊篮') {
        drawBasketFrontLip(c,layout.basketX+basketSway,layout.basketY,layout.basketScale)
      }
      if (a.body.mode==='selfPlay') {
        if (r.playProp==='butterfly') {
          drawButterfly(c,a.x+r.face*(46+14*r.play)*a.scale,a.y+(4-20*r.play)*a.scale,a.clock)
        } else {
          const bx=a.x+r.face*(46+16*r.play)*a.scale, by=a.y+48*a.scale
          c.save(); c.translate(bx,by); c.rotate(r.face*r.play*2.6); itemArt(c,'毛线球',0,0,.62); c.restore()
        }
      }
      if (a.body.mode==='hop' || a.body.mode==='jump') {
        sparkle(c,a.x-r.face*36*a.scale,a.y-20*a.scale-r.lift*a.scale,3+Math.min(4,r.lift/14),'#E4AA52')
      }
      if (a.body.mode==='nap') {
        const zPhase=(a.clock%2200)/2200
        c.save(); c.globalAlpha=a.alpha*(1-zPhase)*.85
        label(c,'z',a.x+32*a.scale,a.y-34*a.scale-zPhase*16,11,'#96735B',true,'center')
        label(c,'Z',a.x+41*a.scale,a.y-46*a.scale-zPhase*20,13,'#96735B',true,'center')
        c.restore()
      }
      if (r.line && !m && !this.guideStep && !(active && age<2500)) {
        const by=Math.max(104,a.y-70*a.scale-14), bx=Math.max(58,Math.min(332,a.x))
        box(c,bx-52,by-10,104,20,10,'rgba(255,249,235,.94)','#DBC29E')
        label(c,r.line,bx,by,11,t.ink,false,'center',96)
        if (a.cat.affection>=100) heart(c,bx+46,by-8,4,'#D58088')
      }
      c.restore()
    }
    if (now-this.roomFlash<800) {
      const p=(now-this.roomFlash)/800
      c.save(); c.globalAlpha=1-p
      for (let i=0;i<22;i++) sparkle(c,18+i*17,floor+Math.sin(i*9)*56-p*35,3+i%4,'#FFDC82')
      c.restore()
    }

    // 3) 精简清透两行漂浮顶栏（总高 <= 86px）+ 左右墙面圆形浮标，始终清晰不被猫咪遮挡
    const backDy=pressed==='back'?1.5:0
    raised(c,{...back,y:back.y+backDy},17,'#FFF9EC','#F1DAB8','#B9936D',2-backDy*.5)
    label(c,this.fromPuzzle?'← 回拼图':'← 回主页',back.x+back.w/2,back.y+17+backDy,13,t.ink,true,'center',back.w-8)

    raised(c,catName,17,'#FFFDF6','#F8EAD4','#C7A882',2)
    catFace(c,breeds.find(b=>b.id===cat.breed)!,catName.x+18,catName.y+18,.165,now)
    label(c,cat.name,catName.x+33,catName.y+17.5,14,t.ink,true,'left',60)
    box(c,catName.x+93,catName.y+8,31,18,9,'#E6F1E3','#9BB89D')
    label(c,'Lv.'+level.level,catName.x+108.5,catName.y+17.5,10,t.green,true,'center',28)
    icon(c,'pencil',catName.x+134,catName.y+17,13,t.muted)

    raised(c,{x:248,y:10,w:88,h:34},17,'#FFF3C8','#F2D48E','#C09958',2)
    icon(c,'fish',266,27,16,'#966027')
    label(c,String(this.save.coins),304,27.5,14,t.ink,true,'center',52)

    const sDy=pressed==='sound'?1.5:0
    raised(c,{...sound,y:sound.y+sDy},17,'#FFFDF6','#F3E1C4','#BE9D79',2-sDy*.5)
    icon(c,this.save.muted?'mute':'sound',sound.x+sound.w/2,sound.y+17+sDy,18,t.ink)

    raised(c,affectionBar,17,'#FFF8F5','#FCEAE5','#D9A8A4',2)
    heart(c,24,67,6,'#D46B76')
    label(c,'Lv.'+level.level,34,67.5,12,'#9D4E57',true,'left',30)
    box(c,67,63,68,8,4,'#EED6D2')
    const fillW=Math.max(level.current>0?6:0,68*level.current/level.needed)
    if (fillW>0) box(c,67,63,fillW,8,4,enamel(c,63,8,'#EE969F','#D66C79'))
    label(c,level.total+' / '+level.nextTarget,197,67.5,11,'#84504A',true,'right',56)
    const rate=puzzleCoinBonusRate(this.save)
    box(c,203,55,53,24,12,enamel(c,55,24,'#FFEAB2','#F1C96D'),'#C89A48',1.1)
    label(c,rate?'+'+Math.round(rate*100)+'% 礼':'礼',229.5,67.5,11,'#7E5422',true,'center',48)

    raised(c,{x:268,y:51,w:54,h:32},16,'#FFFBF2','#F7E7CD','#D3B189',2)
    miniBowl(c,284,67)
    label(c,String(cat.hunger),307,67.5,12,'#885B37',true,'center',26)

    raised(c,{x:327,y:51,w:53,h:32},16,'#F6FBF6','#E2F0E4','#A5C4AE',2)
    miniSmiley(c,342,67)
    label(c,String(cat.mood),364,67.5,12,'#48775A',true,'center',24)

    if (this.save.cats.length>1) {
      this.save.cats.forEach((other,i)=>{
        const r=portrait(i), selected=cat===other, cx=r.x+r.w/2, cy=r.y+r.h/2
        if (selected) oval(c,cx,cy,22,22,'rgba(130,185,146,.38)')
        oval(c,cx,cy,20,20,'#FFFDF7')
        oval(c,cx,cy,18,18,selected?'#DCECD6':'#F6E9D2')
        catFace(c,breeds.find(b=>b.id===other.breed)!,cx,cy+2,.22,now)
        c.beginPath(); c.arc(cx,cy,18,0,Math.PI*2)
        c.strokeStyle=selected?'#6E9D7C':'#CFAF89'; c.lineWidth=selected?2.2:1.2; c.stroke()
      })
    }

    if (this.save.cats.length<breeds.length) {
      wallBadge(c,add,'领养中心',macaron.lemonLight,macaron.peach,'#D98E7E',(cx,cy)=>{
        catFace(c,breeds[0],cx-2,cy+2,.17,now)
        oval(c,cx+11,cy-9,6.5,6.5,'#6CA07E')
        c.strokeStyle='#FFFDF7'; c.lineWidth=1.8; c.beginPath()
        c.moveTo(cx+8,cy-9); c.lineTo(cx+14,cy-9); c.moveTo(cx+11,cy-12); c.lineTo(cx+11,cy-6); c.stroke()
      },canAdoptFree(this.save))
    }

    const recording=this.recordSince!==undefined
    const sec=Math.floor(Math.max(0,now-(this.recordSince ?? now))/1000)
    const time=[Math.floor(sec/60),sec%60].map(v=>String(v).padStart(2,'0')).join(':')
    wallBadge(c,record,recording?time:this.videoPath?'分享':'晒猫',
      recording?'#DF6D6B':'#FFE8DA',recording?'#BC484A':'#F4C3A8',recording?'#943537':'#BE876E',
      (cx,cy)=>{
        box(c,cx-9,cy-6,14,12,3,recording?'#FFF5E8':'#9F684D')
        c.beginPath(); c.moveTo(cx+5,cy-3); c.lineTo(cx+11,cy-6); c.lineTo(cx+11,cy+6); c.lineTo(cx+5,cy+3); c.closePath()
        c.fillStyle=recording?'#FFF5E8':'#9F684D'; c.fill()
        oval(c,cx-2,cy,3,3,recording?'#C44B4E':'#FCE2B8')
        if (recording) oval(c,cx+12,cy-12,3.5+Math.sin(now/220),3.5+Math.sin(now/220),'#FFE3D4')
      })

    // 4) 台词气泡与「+X 亲密」浮标（上下错开，绝不重叠）
    if (fx && age<2500) {
      const py=Math.max(134,y-92*scale-12)
      if (fx.popText && age<1350) {
        const p=age/1350, popY=Math.max(98,py-29-p*18), popX=Math.max(76,Math.min(314,x))
        c.save(); c.globalAlpha=p<.7?1:1-(p-.7)/.3
        box(c,popX-54,popY-12,108,24,12,'#FFF6E8','#E29B9F',1.4)
        label(c,fx.popText,popX,popY,12.5,'#B64D58',true,'center',100)
        c.restore()
      }
      box(c,72,py-13,246,26,13,'rgba(255,250,238,.96)','#D9C1A2')
      label(c,fx.line??fx.text,195,py,12.5,t.ink,true,'center',232)
      if (fx.line) {
        const ty=Math.min(bottom-10,y+62*scale+15)-Math.min(6,age/160)
        box(c,88,ty-10,214,20,10,'rgba(255,244,224,.94)')
        label(c,fx.text,195,ty,11.5,'#975B4E',true,'center',204)
      }
      if (fx.motion && age<1100) {
        const p=age/1100
        c.save(); c.globalAlpha=1-p
        for (let i=0;i<(fx.motion==='adopt'?28:8);i++) {
          const px=x+Math.sin(i*7.3)*scale*(32+p*72), fy=y-15+(i%4)*8-54*p
          if (fx.motion==='pet' || (i%3===0 && fx.motion!=='equip')) heart(c,px,fy,6,'#C77B83')
          else if (fx.motion==='adopt') { c.fillStyle=t.palette[i%t.palette.length]; c.fillRect(px,fy,4,8) }
          else sparkle(c,px,fy,5,'#DFAD62')
        }
        c.restore()
      }
    }

    // 5) 云朵奶油气泡物品托盘 + 马卡龙圆润浮雕底部操作坞
    if (this.tab) this.drawer(c,h,now)
    tabs.forEach((tab,i)=>{
      const r=tabRect(i,h), active=this.tab===tab.kind, lift=active?-6:0, dy=pressed==='tab-'+tab.kind?2:0
      const bx=r.x+12, by=r.y+2+lift+dy, bw=58, bh=48
      if (active) {
        c.save()
        c.shadowColor=tab.glow; c.shadowBlur=14
        box(c,bx-3,by-3,bw+6,bh+6,24,tab.glow)
        c.restore()
      }
      c.save()
      c.shadowColor='rgba(116,78,52,.22)'; c.shadowBlur=7; c.shadowOffsetY=3
      box(c,bx,by+3,bw,bh,22,tab.rim)
      c.restore()
      box(c,bx,by,bw,bh,22,enamel(c,by,bh,tab.top,tab.bottom),'#FFFDF7',3)
      box(c,bx+5,by+3.5,bw-10,12,8,'rgba(255,255,250,.38)')
      const icx=bx+bw/2, icy=by+bh/2
      if (tab.art) itemArt(c,tab.art,icx,icy,.82)
      else {
        box(c,icx-12,icy-1,24,13,3,'#FFF6E2','#966847',1.5)
        box(c,icx-14,icy-10,28,10,4,'#DC7E73','#96544B',1.5)
        c.fillStyle='#FFF5DC'
        c.fillRect(icx-8,icy-9,4.5,8); c.fillRect(icx+3.5,icy-9,4.5,8)
        box(c,icx-4,icy+4,8,8,2,'#C28C63')
      }
      label(c,tab.title,r.x+r.w/2,r.y+61+lift*.35+dy*.5,12.5,active?'#6A3F2B':t.ink,true,'center')
    })

    // 用短暂的暖光淡入迎接归家，按钮从第一帧起即可点击。
    const fade=1-Math.min(1,Math.max(0,(now-this.enteredAt)/200))
    if (fade>0) {
      c.save(); c.globalAlpha=fade*.72; c.fillStyle='#FFF4DE'
      c.fillRect(bounds.x,bounds.y,bounds.w,bounds.h); c.restore()
    }
    if (this.perksOpen) this.drawPerks(c,h,bounds,level.level)
    if (this.guideStep) this.drawGuide(c,h,bounds,now)
  }
  private drawGuide(c: Ctx,h: number,bounds: Rect,now: number) {
    const step=this.guideStep, {x,y,scale}=this.actors(h,now).find(a=>a.cat.id===this.save.selectedCatId)!
    const targets=step===1 ? [{x:x-59*scale,y:y-95*scale,w:133*scale,h:165*scale}]
      : step===2 ? [{...tabRect(0,h),w:tabRect(2,h).x+tabRect(2,h).w-tabRect(0,h).x}]
      : [tabRect(3,h),back]
    spotlight(c,bounds,targets,now)
    for (const r of targets) guideHand(c,r.x+r.w*.6,r.y+r.h*.68+4*Math.sin(now/220))
    raised(c,guideSkip,14,'#FFF4D9','#EDD6AD','#AF8B62',2)
    label(c,'跳过',344,28,14,t.ink,true,'center')
    const next=this.guideButton(h,now), top=next.y-97
    raised(c,{x:30,y:top,w:330,h:149},16,'#FFF9E8','#F5E2C1','#C3A075',4)
    box(c,36,top+5,318,137,12,'','#DEC39A')
    const [title,first,second]=guidePages[step-1]
    label(c,title,51,top+26,20,t.ink,true)
    label(c,first,51,top+57,15,t.ink)
    label(c,second,51,top+78,15,t.ink)
    for (let i=1;i<=3;i++) oval(c,55+i*12,top+119,3.5,3.5,i===step?'#906431':'#D9BF97')
    label(c,step+'/3',110,top+119,13,t.muted,true)
    raised(c,next,12,'#94B79D','#68977D','#557F68',2)
    label(c,step===3?'开始撸猫！':'下一步',next.x+next.w/2,next.y+21,16,'#FFF9E8',true,'center')
  }
  private drawPerks(c:Ctx,h:number,bounds:Rect,level:number) {
    c.fillStyle='rgba(69,50,45,.48)'; c.fillRect(bounds.x,bounds.y,bounds.w,bounds.h)
    const top=h/2-208
    raised(c,{x:19,y:top,w:352,h:418},18,'#FFF8E5','#F5E3C5','#AC8967',4)
    label(c,'亲密成长礼',195,top+32,24,t.ink,true,'center')
    label(c,this.perkMessage || '拼图首通享全家最高加成',195,top+59,13,t.muted,false,'center',310)
    AFFECTION_PERKS.forEach((p,i)=>{
      const y=top+77+i*62, done=level>=p.level, next=level+1===p.level
      box(c,33,y,324,56,10,done?'#E5EFDF':next?'#FFF0C3':'#FBF3E6',next?'#C39950':'#DAC8AD')
      label(c,'Lv.'+p.level+' · '+(p.level-1)*50+' 亲密',45,y+17,14,t.ink,true)
      box(c,182,y+8,72,19,9,'#F7E3B1','#DEC082')
      label(c,'金币+'+Math.round(p.rate*100)+'%',218,y+18,11,'#876332',true,'center')
      label(c,done?'✓ 已达成':next?'下一级':'待解锁',344,y+17,12,done?t.green:t.muted,true,'right')
      label(c,p.gift+' · +'+p.coins+' 鱼干',45,y+39,12,t.ink,false,'left',146)
      label(c,p.detail,344,y+39,12,t.ink,false,'right',148)
    })
    label(c,'已有赠品折 15 鱼干 · 五级后每升一级送 20 鱼干',195,top+344,12,t.muted,false,'center')
    const r=perkClose(h)
    raised(c,r,13,'#A3C4A5','#7FA68B','#698770',2)
    label(c,'知道啦',195,r.y+20,16,'#FFF9E8',true,'center')
  }
  private drawer(c: Ctx,h: number,now: number) {
    const list=this.catalog(), top=drawerTop(h), pages=Math.ceil(list.length/3)
    c.save(); c.beginPath(); c.rect(0,top+this.drawerOffset(now)-6,390,152); c.clip()
    c.save()
    c.shadowColor='rgba(110,76,48,.18)'; c.shadowBlur=12; c.shadowOffsetY=3
    box(c,10,top,370,138,22,enamel(c,top,138,'#FFFDF7','#FFF3DC'),'#E2C9A4',1.6)
    c.restore()
    if (this.tab==='shop') {
      const r=shopAd(h), left=3-this.save.daily.shopAdCount
      box(c,r.x,r.y,r.w,r.h,14,enamel(c,r.y,r.h,left?'#FFE9B0':'#EFE4CE',left?'#F2C978':'#DDD0B6'),left?'#C99A4E':'#C2B397',1.2)
      label(c,'看广告免费领 +30 鱼干 (剩余 '+left+'/3)',r.x+r.w/2,r.y+14.5,12,t.ink,true,'center',224)
    } else if (this.tab==='wearable') {
      for (const room of [false,true]) {
        const r=wardrobeRect(room,h), selected=room===(this.wardrobe==='room')
        box(c,r.x,r.y,r.w,r.h,14,selected?'#9EC1A6':'#F9ECDA',selected?'#6F9478':'#DEC6A4',1.2)
        label(c,room?'房间装扮':'猫咪穿搭',r.x+r.w/2,r.y+14.5,13,selected?'#FFFDF7':t.ink,true,'center')
      }
    } else {
      const caption=this.tab==='snack'?'喂食':'逗猫'
      box(c,20,top+9,68,26,13,'#F9ECDA','#E0C8A6')
      label(c,caption,54,top+22.5,13,t.ink,true,'center')
    }
    if (pages>1) {
      for (const next of [false,true]) {
        const r=pageRect(next,h), cx=r.x+r.w/2, cy=r.y+r.h/2, dir=next?1:-1
        const enabled=next?this.page+1<pages:this.page>0
        oval(c,cx,cy,13,13,enabled?'#F7E8CE':'#F5EFE2')
        c.beginPath(); c.moveTo(cx-3*dir,cy-5); c.lineTo(cx+3*dir,cy); c.lineTo(cx-3*dir,cy+5)
        c.strokeStyle=enabled?t.ink:'#CDBEA9'
        c.lineWidth=2; c.stroke()
      }
      label(c,(this.page+1)+'/'+pages,318,top+23,11.5,t.muted,true,'center')
    }
    list.slice(this.page*3,this.page*3+3).forEach((item,i)=>this.card(c,item,itemRect(i,h)))
    c.restore()
  }
  private card(c: Ctx,item: Item,r: Rect) {
    const n=this.save.inventory[item.name]??0
    const equipped=item.kind==='room'?this.save.room[item.slot]===item.name:
      item.kind==='wearable' && currentCat(this.save)?.equipped[item.slot]===item.name
    const shop=this.tab==='shop'
    const ownedPermanent=n>0 && item.kind!=='snack'
    const showPrice=(shop && !ownedPermanent) || (!shop && !n)
    box(c,r.x,r.y,r.w,r.h,16,equipped?'#EEF7EA':'#FFFDF7',equipped?'#88B490':'#E7D2B3',equipped?1.8:1.2)
    if (item.kind==='room') roomArt(c,item.name,r.x+r.w/2,r.y+39,.46)
    else itemArt(c,item.name,r.x+r.w/2,r.y+38,.95)
    label(c,item.name,r.x+r.w/2,r.y+72,12.5,t.ink,true,'center',r.w-10)
    const bx=r.x+r.w-6, by=r.y+6
    if (equipped) {
      box(c,bx-36,by,36,19,9.5,'#84B38E')
      label(c,item.kind==='room'?'已摆':'已穿',bx-18,by+10,10.5,'#FFFDF7',true,'center')
    } else if (showPrice) {
      box(c,bx-44,by,44,19,9.5,'#FCE4A2','#D4A754')
      icon(c,'fish',bx-34,by+9.5,11,'#966027')
      label(c,String(item.price),bx-16,by+10,10.5,'#784E20',true,'center',24)
    } else if (item.kind==='snack') {
      box(c,bx-32,by,32,19,9.5,'#F8D6BA','#D39970')
      label(c,'×'+n,bx-16,by+10,10.5,'#7D4829',true,'center')
    } else {
      box(c,bx-36,by,36,19,9.5,'#E6F0E4','#A5C3A9')
      label(c,'已有',bx-18,by+10,10.5,t.green,true,'center')
    }
  }
}
