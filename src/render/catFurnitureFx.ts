import type { FurnitureFxKind } from '../data/cats'
import { label, oval, sparkle, type Ctx } from './drawUtils'

// 全部 28 件猫屋家具互动时环绕猫咪的轻巧氛围提示（家具本体保持静止，专注表现猫咪动作）。
export function drawFurnitureInteractionFx(
  c: Ctx,
  fxKind: FurnitureFxKind,
  sx: number,
  sy: number,
  sScale: number,
  face: number,
  clock: number,
  alpha = 1
) {
  const s = Math.max(0.28, sScale)
  const dir = face >= 0 ? 1 : -1
  c.save()

  switch (fxKind) {
    case 'aromaFish': {
      // 猫粮储物货架：向上飘起的鱼粮香气波纹与金色小星星
      const p = (clock % 1150) / 1150
      c.globalAlpha = alpha * Math.sin(p * Math.PI) * 0.88
      c.strokeStyle = '#E8A86B'
      c.lineWidth = Math.max(1.1, 2.0 * s)
      for (const ox of [-10, 6]) {
        const bx = sx + dir * (20 + ox) * s
        const by = sy - 16 * s - p * 22 * s
        c.beginPath()
        c.moveTo(bx, by + 10 * s)
        c.quadraticCurveTo(bx - 5 * s, by + 4 * s, bx + 4 * s, by - 4 * s)
        c.stroke()
      }
      sparkle(c, sx + dir * 24 * s, sy - 34 * s - p * 12 * s, 4.4 * s, '#FFD66B')
      break
    }

    case 'waterSplash': {
      // 双碗自动饮水台：水波纹扩散 + 跳跃小水滴
      const p = (clock % 640) / 640
      const mx = sx + dir * 38 * s
      const my = sy + 32 * s
      c.globalAlpha = alpha * (1 - p) * 0.85
      c.beginPath()
      c.ellipse(mx, my + 7 * s, (6 + p * 15) * s, (2.4 + p * 5) * s, 0, 0, Math.PI * 2)
      c.strokeStyle = '#7EC8F2'
      c.lineWidth = Math.max(1, 1.8 * s)
      c.stroke()
      c.globalAlpha = alpha * Math.sin(p * Math.PI)
      oval(c, mx - 5 * s, my - p * 14 * s, 2.8 * s, 3.8 * s, '#9AD9FF')
      oval(c, mx + 7 * s, my - 4 * s - p * 10 * s, 2.2 * s, 3.0 * s, '#D8F5FF')
      sparkle(c, mx + 2 * s, my - 12 * s, 3.5 * s, '#FFFFFF')
      break
    }

    case 'sandPuff': {
      // 猫耳造型猫砂盆：飞扬的小猫砂粒与柔和尘云
      const p = (clock % 580) / 580
      const ox = sx + dir * 22 * s
      const oy = sy + 28 * s
      c.globalAlpha = alpha * Math.sin(p * Math.PI) * 0.9
      for (let i = 0; i < 4; i++) {
        const t = (p + i * 0.22) % 1
        const px = ox + dir * (i * 5 + t * 18) * s
        const py = oy - Math.sin(t * Math.PI) * (16 + i * 3) * s
        oval(c, px, py, (2.2 + (i % 2)) * s, (1.8 + (i % 2)) * s, i % 2 === 0 ? '#E8CCA0' : '#D9B480')
      }
      oval(c, ox + dir * 10 * s, oy - p * 10 * s, 7 * s, 4.5 * s, 'rgba(244,226,196,.55)')
      break
    }

    case 'sweepDust': {
      // 清洁铲与小扫帚：左右扫动弧线与闪亮灰尘星点
      const p = (clock % 620) / 620
      const bx = sx + dir * 30 * s
      const by = sy + 26 * s
      c.globalAlpha = alpha * Math.sin(p * Math.PI) * 0.9
      c.strokeStyle = '#E6B97A'
      c.lineWidth = Math.max(1.2, 2.1 * s)
      c.beginPath()
      c.arc(bx, by, (10 + p * 10) * s, Math.PI * 0.85, Math.PI * 1.45)
      c.stroke()
      sparkle(c, bx + dir * (6 + p * 12) * s, by - (8 + p * 10) * s, 4.0 * s, '#FFE38E')
      oval(c, bx - dir * 8 * s, by - p * 8 * s, 4.5 * s, 3.2 * s, 'rgba(236,216,188,.62)')
      break
    }

    case 'cratePeek': {
      // 储物木箱：好奇问号/惊叹号与探箱微光
      const p = (clock % 1100) / 1100
      const qy = sy - 42 * s - Math.sin(p * Math.PI) * 14 * s
      c.globalAlpha = alpha * Math.sin(p * Math.PI) * 0.92
      label(c, p < 0.55 ? '?' : '!', sx + dir * 16 * s, qy, Math.max(9, 15 * s), '#E8835C', true, 'center')
      sparkle(c, sx + dir * 30 * s, sy - 24 * s, 3.6 * s, '#FFD26E')
      break
    }

    case 'pawStamps': {
      // 进门爪印垫：踩出粉嫩软爪印泡泡
      const p = (clock % 960) / 960
      for (const [ox, oy, delay] of [[-24, 34, 0], [22, 30, 0.45]] as const) {
        const t = (p + delay) % 1
        c.globalAlpha = alpha * Math.sin(t * Math.PI) * 0.86
        const px = sx + ox * s
        const py = sy + oy * s - t * 12 * s
        oval(c, px, py, 5.2 * s, 4.0 * s, '#F29EB2')
        oval(c, px - 4.5 * s, py - 4.5 * s, 2.0 * s, 2.3 * s, '#F29EB2')
        oval(c, px, py - 5.8 * s, 2.0 * s, 2.3 * s, '#F29EB2')
        oval(c, px + 4.5 * s, py - 4.5 * s, 2.0 * s, 2.3 * s, '#F29EB2')
      }
      break
    }

    case 'bowlFeast': {
      // 猫碗与罐头组：咔嚓碎屑 + 幸福小红心
      const p = (clock % 540) / 540
      const mx = sx + dir * 36 * s
      const my = sy + 28 * s
      c.globalAlpha = alpha * Math.sin(p * Math.PI)
      oval(c, mx - 5 * s, my - p * 12 * s, 2.8 * s, 2.2 * s, '#F2BE78')
      oval(c, mx + 6 * s, my - 4 * s - p * 10 * s, 2.3 * s, 2.0 * s, '#FFE2A6')
      sparkle(c, mx, my - 16 * s, 4.0 * s, '#FCE074')
      label(c, '♥', sx + dir * 18 * s, sy - 34 * s - p * 10 * s, Math.max(8, 12 * s), '#F28AA2', true, 'center')
      break
    }

    case 'crownPerch': {
      // 多层实木猫爬架：爬架大王闪亮金星环绕
      const p = (clock % 1300) / 1300
      c.globalAlpha = alpha * (0.55 + 0.45 * Math.sin(p * Math.PI * 2))
      sparkle(c, sx - 24 * s, sy - 42 * s - p * 8 * s, 4.8 * s, '#FFD45E')
      sparkle(c, sx + 26 * s, sy - 34 * s - (1 - p) * 8 * s, 3.8 * s, '#FFE999')
      sparkle(c, sx, sy - 54 * s, 5.4 * s, '#FFBE4F')
      break
    }

    case 'tunnelPop': {
      // 趣味穿行猫隧道：钻出瞬间的元气速度弧与粉色毛球弹跳
      const p = (clock % 680) / 680
      const tx = sx + dir * 34 * s
      const ty = sy + 8 * s
      c.globalAlpha = alpha * Math.sin(p * Math.PI) * 0.92
      c.strokeStyle = '#F29BB2'
      c.lineWidth = Math.max(1.2, 2.0 * s)
      for (const dy of [-8, 0, 8]) {
        c.beginPath()
        c.moveTo(tx - dir * 6 * s, ty + dy * s)
        c.lineTo(tx + dir * (10 + p * 8) * s, ty + dy * 1.3 * s)
        c.stroke()
      }
      oval(c, tx + dir * 12 * s, ty + 20 * s - Math.sin(p * Math.PI) * 14 * s, 5.2 * s, 5.2 * s, '#F59BB8')
      break
    }

    case 'ledgeStars': {
      // 壁挂猫跳台：凌空跳跃粉星与轻盈落脚小云
      const p = (clock % 820) / 820
      c.globalAlpha = alpha * Math.sin(p * Math.PI) * 0.9
      sparkle(c, sx - 24 * s, sy + 18 * s - p * 18 * s, 4.5 * s, '#FFD772')
      sparkle(c, sx + 24 * s, sy - 16 * s - p * 12 * s, 4.0 * s, '#B8E0FF')
      oval(c, sx, sy + 36 * s, (10 + p * 8) * s, 3.6 * s, 'rgba(255,248,236,.58)')
      break
    }

    case 'pomSwing': {
      // 悬挂毛球玩具：彩球击打星芒与飘落柔羽
      const p = (clock % 760) / 760
      const hx = sx + dir * 22 * s
      const hy = sy - 26 * s
      c.globalAlpha = alpha * Math.sin(p * Math.PI) * 0.95
      sparkle(c, hx, hy - p * 10 * s, 5.2 * s, '#FFD86E')
      sparkle(c, hx + dir * 16 * s, hy + 8 * s, 3.8 * s, '#C8A6F2')
      // 小羽毛飘落
      c.save()
      c.translate(hx + Math.sin(p * Math.PI * 2) * 10 * s, hy + p * 26 * s)
      c.rotate(Math.sin(p * Math.PI * 2) * 0.5)
      oval(c, 0, 0, 5.5 * s, 2.2 * s, '#F5B5C8')
      c.restore()
      break
    }

    case 'mouseChase': {
      // 滚动毛线球与玩具鼠：疾跑小发条鼠 + 滚球轨迹尘烟
      const p = (clock % 700) / 700
      const mx = sx + dir * (34 + Math.sin(p * Math.PI * 2) * 14) * s
      const my = sy + 34 * s
      c.globalAlpha = alpha * 0.95
      // 迷你玩具鼠轮廓
      oval(c, mx, my, 7.5 * s, 4.8 * s, '#B9B5BC')
      oval(c, mx - dir * 3 * s, my - 4.2 * s, 2.5 * s, 2.5 * s, '#F2B5C0')
      oval(c, mx + dir * 6.5 * s, my + 0.5 * s, 1.5 * s, 1.5 * s, '#E87B90')
      // 追逐弧线
      c.globalAlpha = alpha * (1 - p) * 0.8
      c.strokeStyle = '#E896A6'
      c.lineWidth = Math.max(1.1, 1.8 * s)
      c.beginPath()
      c.arc(sx - dir * 18 * s, my - 4 * s, (8 + p * 10) * s, Math.PI * 0.7, Math.PI * 1.3)
      c.stroke()
      break
    }

    case 'clawScratch': {
      // 剑麻猫抓柱：三道利落斜向猫爪抓痕 + 飞散麻绳绒丝
      const p = (clock % 440) / 440
      const gx = sx + dir * 34 * s
      const gy = sy + 2 * s
      c.globalAlpha = alpha * Math.sin(p * Math.PI) * 0.95
      c.strokeStyle = '#FFF5D6'
      c.lineWidth = Math.max(1.3, 2.4 * s)
      c.lineCap = 'round'
      for (const idx of [-1, 0, 1]) {
        const ox = gx + idx * 6 * s
        c.beginPath()
        c.moveTo(ox - dir * 4 * s, gy - 14 * s + p * 8 * s)
        c.lineTo(ox + dir * 5 * s, gy + 6 * s + p * 12 * s)
        c.stroke()
      }
      // 飞溅的剑麻小碎屑
      for (let i = 0; i < 3; i++) {
        const fx = gx + dir * (8 + i * 5 + p * 10) * s
        const fy = gy + (i * 6 - p * 14) * s
        oval(c, fx, fy, 2.6 * s, 1.2 * s, '#D9B07A')
      }
      break
    }

    case 'grassNibble': {
      // 盆栽猫草：嫩绿草叶飞舞 + 清新薄荷星光
      const p = (clock % 820) / 820
      const lx = sx + dir * 30 * s
      const ly = sy + 14 * s
      c.globalAlpha = alpha * Math.sin(p * Math.PI) * 0.92
      for (const [ox, ang] of [[-4, -0.4], [8, 0.35]] as const) {
        c.save()
        c.translate(lx + ox * s, ly - p * 20 * s)
        c.rotate(ang + p * 0.6)
        oval(c, 0, 0, 5.2 * s, 2.2 * s, '#7BC46E')
        c.restore()
      }
      sparkle(c, lx + 4 * s, ly - 18 * s - p * 8 * s, 3.8 * s, '#B8F2A2')
      break
    }

    case 'donutDream':
    case 'hammockDream':
    case 'caveWarmth':
    case 'pillowFeathers': {
      // 3F 四款睡窝/吊床/软枕：各带专属梦境符号（甜甜圈泡泡 / 吊床弯月 / 猫头暖心 / 枕头柔羽）+ 轻柔 z Z
      const p = (clock % 2100) / 2100
      c.globalAlpha = alpha * (1 - p) * 0.88
      label(c, 'z', sx + 26 * s, sy - 30 * s - p * 14 * s, Math.max(8, 11 * s), '#96735B', true, 'center')
      label(c, 'Z', sx + 36 * s, sy - 42 * s - p * 18 * s, Math.max(9, 13 * s), '#96735B', true, 'center')
      c.globalAlpha = alpha * Math.sin(p * Math.PI) * 0.85
      if (fxKind === 'donutDream') {
        oval(c, sx - 24 * s, sy - 32 * s - p * 14 * s, 5.5 * s, 5.5 * s, 'rgba(255,232,200,.72)')
        oval(c, sx - 16 * s, sy - 20 * s - p * 10 * s, 3.0 * s, 3.0 * s, 'rgba(255,245,228,.80)')
      } else if (fxKind === 'hammockDream') {
        label(c, '☾', sx - 24 * s, sy - 34 * s - p * 12 * s, Math.max(9, 13 * s), '#F5C45E', true, 'center')
      } else if (fxKind === 'caveWarmth') {
        label(c, '♥', sx - 20 * s, sy - 34 * s - p * 14 * s, Math.max(9, 13 * s), '#F08DA5', true, 'center')
      } else {
        c.save()
        c.translate(sx - 22 * s + Math.sin(p * Math.PI * 2) * 8 * s, sy - 24 * s - p * 16 * s)
        c.rotate(Math.sin(p * Math.PI * 2) * 0.45)
        oval(c, 0, 0, 5.6 * s, 2.3 * s, '#E6D6F7')
        c.restore()
      }
      break
    }

    case 'cloudFluff': {
      // 云朵毛绒地毯：软绵绵小白云朵团与翻肚皮星光
      const p = (clock % 1050) / 1050
      c.globalAlpha = alpha * Math.sin(p * Math.PI) * 0.88
      for (const [ox, oy] of [[-28, 12], [28, 8]] as const) {
        const cx = sx + ox * s
        const cy = sy + oy * s - p * 18 * s
        oval(c, cx, cy, 7.5 * s, 4.8 * s, 'rgba(255,255,255,.88)')
        oval(c, cx - 4 * s, cy + 1 * s, 4.5 * s, 3.5 * s, 'rgba(255,255,255,.88)')
        oval(c, cx + 4 * s, cy + 1 * s, 4.5 * s, 3.5 * s, 'rgba(255,255,255,.88)')
      }
      sparkle(c, sx, sy - 30 * s - p * 8 * s, 4.2 * s, '#FFF3B0')
      break
    }

    case 'lampGlow':
    case 'lanternFireflies': {
      // 蘑菇小夜灯 / 复古挂式马灯：漂浮暖金萤火虫光点
      const p = (clock % 1500) / 1500
      for (let i = 0; i < 3; i++) {
        const t = (p + i * 0.33) % 1
        const gx = sx + Math.sin((t * 2 + i) * Math.PI) * 26 * s
        const gy = sy - 10 * s - t * 36 * s
        c.globalAlpha = alpha * Math.sin(t * Math.PI) * 0.92
        oval(c, gx, gy, 4.8 * s, 4.8 * s, 'rgba(255,222,120,.38)')
        sparkle(c, gx, gy, 3.6 * s, fxKind === 'lampGlow' ? '#FFD27A' : '#FFF1A8')
      }
      break
    }

    case 'tasselBat': {
      // 编织壁挂饰：拍打流苏飞起的音符与毛线微光
      const p = (clock % 900) / 900
      c.globalAlpha = alpha * Math.sin(p * Math.PI) * 0.9
      label(c, '♪', sx + dir * 24 * s, sy - 28 * s - p * 18 * s, Math.max(9, 13 * s), '#C48FB8', true, 'center')
      sparkle(c, sx + dir * 18 * s, sy - 14 * s, 4.2 * s, '#F9D69B')
      break
    }

    case 'daybedStars': {
      // 观景软榻卧椅：窗边柔和星尘与小弯月
      const p = (clock % 1650) / 1650
      c.globalAlpha = alpha * Math.sin(p * Math.PI) * 0.9
      sparkle(c, sx - 20 * s, sy - 34 * s - p * 14 * s, 4.2 * s, '#FFE27A')
      sparkle(c, sx + 22 * s, sy - 28 * s - p * 10 * s, 3.4 * s, '#C6E2FF')
      label(c, '✦', sx + 4 * s, sy - 46 * s - p * 8 * s, Math.max(8, 11 * s), '#FFD470', true, 'center')
      break
    }

    case 'constellation': {
      // 观星黄铜望远镜：镜头射出的星轨与闪亮星座点
      const p = (clock % 1250) / 1250
      const bx = sx + dir * 22 * s
      const by = sy - 30 * s
      c.globalAlpha = alpha * Math.sin(p * Math.PI) * 0.95
      c.strokeStyle = 'rgba(255,232,146,.75)'
      c.lineWidth = Math.max(1, 1.5 * s)
      c.beginPath()
      c.moveTo(bx, by)
      c.lineTo(bx + dir * 16 * s, by - 14 * s)
      c.lineTo(bx + dir * 30 * s, by - 8 * s)
      c.stroke()
      sparkle(c, bx, by, 4.5 * s, '#FFE26A')
      sparkle(c, bx + dir * 16 * s, by - 14 * s, 5.2 * s, '#AEE2FF')
      sparkle(c, bx + dir * 30 * s, by - 8 * s, 3.8 * s, '#FFF4B8')
      break
    }

    case 'flowerPetals': {
      // 阶梯多层花架：飘落粉樱与鹅黄花瓣
      const p = (clock % 1400) / 1400
      for (let i = 0; i < 3; i++) {
        const t = (p + i * 0.32) % 1
        c.globalAlpha = alpha * Math.sin(t * Math.PI) * 0.9
        c.save()
        c.translate(sx + (i - 1) * 18 * s + Math.sin(t * Math.PI * 2) * 8 * s, sy - 26 * s + t * 34 * s)
        c.rotate(t * 2.4 + i)
        oval(c, 0, 0, 4.4 * s, 2.4 * s, i === 1 ? '#FFE08A' : '#F8AFC2')
        c.restore()
      }
      break
    }

    case 'teaSteam': {
      // 树桩茶几与坐垫：袅袅升起的暖茶香与惬意爱心
      const p = (clock % 1500) / 1500
      c.globalAlpha = alpha * Math.sin(p * Math.PI) * 0.85
      c.strokeStyle = 'rgba(255,250,242,.88)'
      c.lineWidth = Math.max(1.2, 2.0 * s)
      for (const ox of [-6, 8]) {
        const tx = sx + dir * 24 * s + ox * s
        const ty = sy - 8 * s - p * 22 * s
        c.beginPath()
        c.moveTo(tx, ty + 12 * s)
        c.quadraticCurveTo(tx - 5 * s, ty + 4 * s, tx + 4 * s, ty - 6 * s)
        c.stroke()
      }
      label(c, '♥', sx - dir * 16 * s, sy - 34 * s - p * 10 * s, Math.max(8, 12 * s), '#F296AA', true, 'center')
      break
    }

    case 'vineTouch': {
      // 悬挂藤蔓与盆栽：轻拍藤蔓飘落的翡翠小叶
      const p = (clock % 960) / 960
      c.globalAlpha = alpha * Math.sin(p * Math.PI) * 0.92
      for (let i = 0; i < 2; i++) {
        const t = (p + i * 0.4) % 1
        c.save()
        c.translate(sx + dir * (16 + i * 12) * s + Math.sin(t * Math.PI * 2) * 7 * s, sy - 28 * s + t * 30 * s)
        c.rotate(Math.sin(t * Math.PI * 2) * 0.7)
        oval(c, 0, 0, 5.2 * s, 2.6 * s, i === 0 ? '#74BF6B' : '#96D682')
        c.restore()
      }
      sparkle(c, sx + dir * 22 * s, sy - 26 * s, 3.8 * s, '#D8F8B8')
      break
    }

    case 'biscuitCrumbs': {
      // 下午茶点心盘：小鱼饼干碎屑与甜蜜金星
      const p = (clock % 600) / 600
      const mx = sx + dir * 30 * s
      const my = sy + 18 * s
      c.globalAlpha = alpha * Math.sin(p * Math.PI) * 0.95
      oval(c, mx - 5 * s, my - p * 12 * s, 2.8 * s, 2.2 * s, '#E9A762')
      oval(c, mx + 6 * s, my - 4 * s - p * 14 * s, 2.4 * s, 2.0 * s, '#FAD292')
      sparkle(c, mx + 2 * s, my - 18 * s, 4.4 * s, '#FFE169')
      break
    }
  }

  c.restore()
}
