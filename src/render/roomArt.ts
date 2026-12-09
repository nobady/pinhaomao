// 房间实物与货架缩略图使用同一套局部坐标，换上后能直接认出所购图案。
import { box, oval, sparkle, type Ctx } from './drawUtils'

function thread(c: Ctx,x: number,y: number,cx: number,cy: number,ex: number,ey: number,color: string,width=1.4) {
  c.beginPath(); c.moveTo(x,y); c.quadraticCurveTo(cx,cy,ex,ey)
  c.strokeStyle=color; c.lineWidth=width; c.stroke()
}
function flower(c: Ctx,x: number,y: number,size: number,color: string) {
  c.save(); c.translate(x,y)
  for (let i=0;i<5;i++) {
    oval(c,0,-size*.5,size*.34,size*.54,color); c.rotate(2*Math.PI/5)
  }
  oval(c,0,0,size*.23,size*.23,'#E6AD51'); c.restore()
}

export function wallMotif(c: Ctx, name: string, x: number,y: number) {
  if (name==='樱花墙纸') {
    flower(c,x,y,5,'#F5BAC2'); oval(c,x+10,y+7,2,1.4,'#DFA5AD')
  } else {
    oval(c,x,y,5,5,'#FFE7A6'); oval(c,x+2,y-2,4.6,4.6,'#BACDDE')
    sparkle(c,x+13,y+7,2.5,'#FFF4D2')
  }
}

export function roomArt(c: Ctx, name: string,x: number,y: number,sx: number,sy=sx) {
  c.save(); c.translate(x,y); c.scale(sx,sy)
  switch (name) {
    case '樱花墙纸': case '星空墙纸':
      box(c,-34,-25,68,50,5,name==='樱花墙纸'?'#FFE1DE':'#BACDDE','#B09D95')
      for (const dx of [-19,7]) for (const dy of [-12,8]) wallMotif(c,name,dx,dy)
      break
    case '向日葵毯':
      // 平面花瓣先画成圆，场景从纵向压缩形成地面透视。
      for (let i=0;i<18;i++) {
        c.save(); c.rotate(i*Math.PI/9); oval(c,0,-26,8,15,i%2?'#F5CA60':'#E9AF4E'); c.restore()
      }
      oval(c,0,0,24,24,'#BA8252'); oval(c,0,0,20,20,'#D79E61')
      for (let i=-2;i<=2;i++) for (let j=-2;j<=2;j++)
        if (i*i+j*j<7) oval(c,i*7,j*7,1.6,2,'#A87249')
      break
    case '彩虹编织毯': {
      const bands=['#CE8E83','#E6AB80','#EDD28C','#AAB99A','#8DAFAA','#CDA7AE']
      box(c,-40,-29,80,58,4,'#F0DABB')
      bands.forEach((color,i)=>box(c,-38,-27+i*9,76,8,2,color))
      for (let i=-35;i<=35;i+=5) for (const side of [-1,1])
        thread(c,i,side*28,i+1,side*32,i-1,side*36,'#D6B99B',1.7)
      break
    }
    case '木质猫爬架':
      box(c,-35,31,70,8,4,'#CC9A6B','#977152')
      for (const [px,top] of [[-20,-34],[14,-2]]) {
        box(c,px,top,9,32-top,3,'#E6C49B','#B38B61')
        for (let dy=top+3;dy<29;dy+=5) thread(c,px,dy,px+4,dy+3,px+9,dy+2,'#BE986E')
      }
      box(c,-36,-40,45,10,5,'#D9AC7A','#916B4E')
      box(c,-7,-9,42,9,4,'#E8BC8A','#916B4E')
      thread(c,1,-30,4,-21,3,-14,'#AA8762'); oval(c,3,-11,4,4,'#B7767A')
      break
    case '暖阳吊篮':
      for (const side of [-1,1]) thread(c,0,-52,side*20,-29,side*31,2,'#AB8860',2.5)
      oval(c,0,3,32,22,'#BC9166'); oval(c,0,-1,28,16,'#87684F')
      oval(c,1,1,24,10,'#E8B4A6')
      c.beginPath(); c.moveTo(-32,0); c.quadraticCurveTo(0,13,32,0)
      c.bezierCurveTo(28,34,-28,34,-32,0); c.fillStyle='#DBB17F'; c.fill()
      for (let i=-21;i<=21;i+=7) thread(c,i,7,i+4,14,i*.7,21,'#B98F66')
      thread(c,-27,11,0,25,27,11,'#BE9368',2); break
    case '花架绿植':
      for (const px of [-23,20]) box(c,px,-6,4,42,1,'#AD805D')
      for (const [px,py] of [[-12,-6],[12,22]]) {
        box(c,-26,py+2,52,5,2,'#CDA174')
        box(c,px-7,py-9,14,12,3,'#D29477')
        for (let i=0;i<5;i++) {
          const ex=px+Math.sin(i*2)*12,ey=py-15-i*3
          thread(c,px,py-8,px,ey+6,ex,ey,'#759273')
          if (py>0) flower(c,ex,ey,4,'#FFF1D2')
          else {
            oval(c,ex,ey,5,8,i%2?'#7EA28A':'#97B89A')
            thread(c,ex,ey+6,ex-1,ey,ex+1,ey-5,'#D0D7AC',.9)
          }
        }
      }
      break
    case '彩旗吊灯':
      thread(c,-43,-12,0,14,43,-12,'#99805E')
      for (let i=0;i<9;i++) {
        const px=-36+i*9,py=1-px*px/145
        if (i%2) {
          oval(c,px,py+5,4.3,5.3,'rgba(251,208,120,.32)'); oval(c,px,py+4,2,2.8,'#FFE7A1')
        } else {
          c.beginPath(); c.moveTo(px-3,py); c.lineTo(px+4,py); c.lineTo(px,py+8); c.closePath()
          c.fillStyle=['#D9948C','#A7BFA4','#DEB76D'][i%3]; c.fill()
        }
      }
  }
  c.restore()
}
