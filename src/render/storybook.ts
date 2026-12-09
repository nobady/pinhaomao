import { box, icon, oval, sparkle, type Ctx, type Rect } from './drawUtils'

// 共用高光、表面与底边三层，让木框、糖果按钮和弹窗的光线都来自左上。
export function enamel(c: Ctx, y: number, h: number, top: string, bottom: string) {
  const g = c.createLinearGradient(0,y,0,y+h)
  g.addColorStop(0,top); g.addColorStop(1,bottom)
  return g
}
export function raised(c: Ctx, r: Rect, radius: number, top: string, bottom: string, rim: string, depth = 4) {
  const {x,y,w,h}=r
  box(c,x,y+depth,w,h,radius,rim)
  box(c,x,y,w,h,radius,enamel(c,y,h,top,bottom),rim,1.3)
  box(c,x+2,y+1.7,w-4,h-4,radius-2,'','rgba(255,248,209,.58)',1)
}

// 背景铺到物理屏幕边缘，刘海、宿主胶囊和底部手势区也能延续同一张手账纸。
export function paper(c: Ctx, bounds: Rect, height: number, now: number) {
  const {x,y,w,h}=bounds
  const g=c.createLinearGradient(0,0,0,height)
  g.addColorStop(0,'#FFF7E6'); g.addColorStop(.5,'#FDE9C7'); g.addColorStop(1,'#F5D6A7')
  c.fillStyle=g; c.fillRect(x,y,w,h)
  const light=c.createRadialGradient(100,0,4,100,0,250)
  light.addColorStop(0,'rgba(255,255,230,.87)'); light.addColorStop(1,'rgba(255,255,230,0)')
  c.fillStyle=light; c.fillRect(x,y,w,h)
  c.beginPath()
  // 共用绝对坐标定格纸纹，局部重绘或设备改变安全区时格线仍然连续。
  for (let i=Math.floor((x-h-Math.abs(y))/24)*24;i<x+w+h+Math.abs(y);i+=24) {
    c.moveTo(i+y,y); c.lineTo(i+y+h,y+h)
    c.moveTo(i-y,y); c.lineTo(i-y-h,y+h)
  }
  c.lineWidth=.8; c.strokeStyle='rgba(177,122,67,.105)'; c.stroke()
  for (let i=0;i<10;i++) {
    const px=(i*89+28)%389+5*Math.sin(now/2600+i), py=(13+i*31)%101+4*Math.cos(now/2100+i)
    oval(c,px,py,4+i%3,4+i%3,'rgba(255,214,126,.24)')
    sparkle(c,px,py,2.4+i%3,'rgba(255,255,231,.94)')
  }
}

export function oakFrame(c: Ctx, r: Rect) {
  const {x,y,w,h}=r
  c.save(); c.shadowColor='rgba(92,54,25,.26)'; c.shadowBlur=6; c.shadowOffsetY=3
  box(c,x-7,y-7,w+14,h+14,10,'#A26B44'); c.restore()
  box(c,x-7,y-7,w+14,h+14,10,enamel(c,y-7,h+14,'#EDC28A','#BD8051'),'#97603F',1.3)
  box(c,x-5.5,y-5.5,w+11,h+11,8.5,'','#FFF0C4',1.2)
  // 顺木纹压进细线，只在窄边上落笔，给插画留下完整的视觉中心。
  c.lineWidth=.8; c.strokeStyle='rgba(125,69,34,.30)'; c.beginPath()
  for (const edge of [y-3.5,y+h+3.5]) {
    for (let i=0;i<4;i++) {
      const start=x+w*(.046+i*.238)
      c.moveTo(start,edge); c.bezierCurveTo(start+w*.066,edge-1.6,start+w*.11,edge+1.6,start+w*.173,edge)
    }
  }
  c.stroke()
  box(c,x-3,y-3,w+6,h+6,5,'#FFF2CC','#AA7449',1)
  box(c,x-.5,y-.5,w+1,h+1,3,'#9D7255','#C6996E',1)
  for (const px of [x-3.2,x+w+3.2]) for (const py of [y-3.4,y+h+3.4]) {
    oval(c,px,py,2.2,2.2,'#936137'); oval(c,px,py-.4,1.65,1.65,'#E9BA70')
    oval(c,px-.4,py-.85,.65,.55,'#FFF4BD')
  }
}

// 图标用墨线包住彩色纸片，即使缩放到窄屏也能从轮廓识别拼图操作。
export function toolArt(c: Ctx, kind: string, x: number, y: number) {
  c.save(); c.translate(x,y); c.lineJoin='round'; c.lineCap='round'; c.lineWidth=1.7
  if (kind==='levels') {
    box(c,-15,-10,29,24,4,'#AD7048','#71492F',1.5)
    box(c,-13,-12,26,23,3,'#FFF1C9','#71492F',1.6)
    box(c,-13,-13,6,25,2,'#D79260','#885536',1)
    icon(c,'paw',3,-2,13,'#A5633D')
    c.fillStyle='#6A9782'; c.fillRect(5,7,4,7)
  } else if (kind==='original') {
    box(c,-16,-12,32,25,3,'#FFF0CD','#456D70',1.8)
    box(c,-12.5,-8.5,25,17,1,'#A9DCE3')
    oval(c,6,-4,3,3,'#FFE79E')
    c.beginPath(); c.moveTo(-12,8); c.lineTo(-4,-4); c.lineTo(2,3); c.lineTo(6,-1); c.lineTo(12,8)
    c.closePath(); c.fillStyle='#528F81'; c.fill()
  } else if (kind==='magnet') {
    // 经典红蓝 U 形吸铁石：左红右蓝磁臂 + 银灰磁极 + 暖金星光。
    c.lineWidth=7.5; c.lineCap='butt'
    c.beginPath(); c.moveTo(-9,-10); c.lineTo(-9,2); c.arc(0,2,9,Math.PI,Math.PI*0.5,true)
    c.strokeStyle='#C84C49'; c.stroke()
    c.beginPath(); c.moveTo(9,-10); c.lineTo(9,2); c.arc(0,2,9,0,Math.PI*0.5,false)
    c.strokeStyle='#4280B8'; c.stroke()
    box(c,-12.8,-13,7.6,5.5,1.5,'#EFECE2','#6B5546',1.2)
    box(c,5.2,-13,7.6,5.5,1.5,'#EFECE2','#6B5546',1.2)
    sparkle(c,0,-13,3.8,'#FFF3B2')
  } else {
    oval(c,0,-3,17,17,'rgba(255,242,168,.19)')
    c.beginPath(); c.moveTo(-5,7); c.bezierCurveTo(-5,3,-11,3,-11,-4)
    c.bezierCurveTo(-11,-18,11,-18,11,-4); c.bezierCurveTo(11,2,5,4,5,7); c.closePath()
    c.fillStyle='#FFE787'; c.fill(); c.strokeStyle='#806139'; c.lineWidth=1.8; c.stroke()
    oval(c,-4,-7,2.4,3.3,'#FFF9D2')
    c.beginPath(); c.moveTo(-3,-1); c.lineTo(0,3); c.lineTo(3,-1); c.moveTo(0,3); c.lineTo(0,7)
    c.strokeStyle='#BD8B3E'; c.lineWidth=1.4; c.stroke()
    box(c,-5,7,10,6,2,'#F6DFAC','#6B6544',1.3)
    sparkle(c,15,-11,3.6,'#FFF5BE')
  }
  c.restore()
}
