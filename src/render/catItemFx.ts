import { box, heart, label, oval, sparkle, type Ctx } from './drawUtils'

const ink = '#63473F'
const cream = '#FFF7E8'

function finish(c: Ctx, color: string | CanvasGradient, width = 1.7) {
  c.closePath()
  c.fillStyle = color
  c.fill()
  c.strokeStyle = ink
  c.lineWidth = width
  c.stroke()
}

function curve(c: Ctx, x: number, y: number, cx: number, cy: number, ex: number, ey: number, color: string, width = 1.5) {
  c.beginPath()
  c.moveTo(x, y)
  c.quadraticCurveTo(cx, cy, ex, ey)
  c.strokeStyle = color
  c.lineWidth = width
  c.stroke()
}

// ── 36 种新增道具（13 零食 + 14 玩具 + 9 穿搭）的宫崎骏暖系手绘 Canvas 2D 图标 ──
export function drawExtendedItemArt(c: Ctx, name: string): boolean {
  switch (name) {
    // ══ 13 种新增喂食零食 ══
    case '三文鱼罐头':
      oval(c, 0, 7, 15, 6.5, '#D88B68')
      box(c, -15, -4, 30, 12, 3, '#E8A582', ink, 1.6)
      oval(c, 0, -4, 15, 6.5, '#F5C4A0')
      c.strokeStyle = ink; c.lineWidth = 1.5; c.beginPath(); c.ellipse(0, -4, 15, 6.5, 0, 0, Math.PI * 2); c.stroke()
      oval(c, 0, -4, 11, 4.4, '#F08365')
      curve(c, -7, -5, -1, -2, 6, -5, '#FFE4D0', 1.4)
      oval(c, 8, -11, 4.2, 2.2, '#D7D2CC')
      c.strokeStyle = ink; c.lineWidth = 1.2; c.beginPath(); c.ellipse(8, -11, 4.2, 2.2, 0, 0, Math.PI * 2); c.stroke()
      return true

    case '金枪鱼慕斯':
      oval(c, 0, 9, 16, 5.5, '#D7E6EE')
      c.strokeStyle = '#8AA8B8'; c.lineWidth = 1.4; c.beginPath(); c.ellipse(0, 9, 16, 5.5, 0, 0, Math.PI * 2); c.stroke()
      c.beginPath(); c.moveTo(-11, 7); c.quadraticCurveTo(-11, -10, 0, -12); c.quadraticCurveTo(11, -10, 11, 7); finish(c, '#F7B7B2', 1.6)
      oval(c, 0, -9, 6.5, 3.2, '#FFE8E4')
      oval(c, 0, -12.5, 3.2, 2.8, '#E67A7F')
      oval(c, 3.8, -13.5, 2.8, 1.4, '#7BAE7B')
      return true

    case '羊奶布丁':
      oval(c, 0, 10, 15.5, 5, '#E7D5BC')
      c.beginPath(); c.moveTo(-12, 9); c.lineTo(-9, -6); c.quadraticCurveTo(0, -11, 9, -6); c.lineTo(12, 9); finish(c, '#FFF5D6', 1.6)
      c.beginPath(); c.moveTo(-9, -6); c.quadraticCurveTo(0, -11, 9, -6); c.quadraticCurveTo(6, -1, 0, -3); c.quadraticCurveTo(-5, 0, -9, -6); finish(c, '#C98344', 1.2)
      oval(c, -4, 1, 2.2, 4.2, 'rgba(255,255,255,.72)')
      return true

    case '鲜虾肉泥':
      oval(c, 0, 8, 16, 6, '#F2DEC7')
      box(c, -14, 1, 28, 9, 4, '#E8C5A2', ink, 1.5)
      oval(c, 0, 1, 14, 5, '#F8B093')
      // 弯弯粉橙大鲜虾
      c.beginPath(); c.arc(0, -3, 9, Math.PI * 0.95, Math.PI * 2.15)
      c.strokeStyle = ink; c.lineWidth = 7.2; c.stroke()
      c.beginPath(); c.arc(0, -3, 9, Math.PI * 0.95, Math.PI * 2.15)
      c.strokeStyle = '#F28661'; c.lineWidth = 4.6; c.stroke()
      curve(c, -3, -11, 1, -12, 4, -9, '#FFE6D4', 1.5)
      return true

    case '舒芙蕾猫饼':
      oval(c, 0, 10, 16, 5, '#E9C9C9')
      box(c, -13, 1, 26, 9, 4.5, '#F2BE79', ink, 1.5)
      box(c, -11, -7, 22, 9, 4.5, '#F9D697', ink, 1.5)
      // 奶油猫耳与小草莓
      oval(c, 0, -9, 7, 3.8, cream)
      oval(c, -5, -12, 2.6, 3.2, '#F7A9A2')
      oval(c, 5, -12, 2.6, 3.2, '#F7A9A2')
      return true

    case '猫草饼干':
      for (const [ox, oy, rot] of [[-5, 3, -0.2], [5, -3, 0.22]]) {
        c.save(); c.translate(ox, oy); c.rotate(rot)
        oval(c, 0, 0, 11, 6.5, '#9EC485')
        c.strokeStyle = ink; c.lineWidth = 1.4; c.beginPath(); c.ellipse(0, 0, 11, 6.5, 0, 0, Math.PI * 2); c.stroke()
        oval(c, -4, -1, 1.2, 1.2, '#537345'); oval(c, 2, 1, 1.2, 1.2, '#537345')
        c.restore()
      }
      curve(c, 0, -8, -4, -15, -8, -14, '#7BAE65', 2.2)
      curve(c, 0, -8, 4, -16, 9, -13, '#6C9E58', 2.2)
      return true

    case '鸡肉肉松':
      c.beginPath(); c.moveTo(-14, 10); c.quadraticCurveTo(-12, -10, 0, -11); c.quadraticCurveTo(12, -10, 14, 10); finish(c, '#F2C374', 1.6)
      for (const [dx, dy] of [[-6, 1], [1, -4], [6, 2], [-2, 5], [4, -1], [-5, -5]]) {
        curve(c, dx - 3, dy, dx, dy - 2.5, dx + 3, dy + 1, '#C4843E', 1.4)
      }
      sparkle(c, -9, -10, 2.8, '#FFE599')
      return true

    case '蛋黄脆球':
      for (const [dx, dy, r] of [[-7, 4, 7.5], [7, 4, 7.5], [0, -6, 8]]) {
        oval(c, dx, dy, r, r, '#F2B84B')
        c.strokeStyle = ink; c.lineWidth = 1.5; c.beginPath(); c.arc(dx, dy, r, 0, Math.PI * 2); c.stroke()
        oval(c, dx - 2.3, dy - 2.4, r * 0.3, r * 0.26, '#FFF0B5')
      }
      return true

    case '奶酪小方':
      c.beginPath(); c.moveTo(-14, 9); c.lineTo(14, 9); c.lineTo(14, -4); c.lineTo(-4, -12); c.lineTo(-14, -2); finish(c, '#F9D464', 1.6)
      oval(c, -4, 2, 2.8, 2.4, '#DC9F30')
      oval(c, 6, 4, 2.2, 2, '#DC9F30')
      oval(c, 4, -3, 2, 1.7, '#DC9F30')
      return true

    case '木天蓼果':
      curve(c, -12, 10, 0, 2, 12, -10, '#8A6042', 3.4)
      for (const [dx, dy, a] of [[-5, 2, -0.4], [4, -5, 0.3]]) {
        c.save(); c.translate(dx, dy); c.rotate(a)
        oval(c, 0, 0, 6.2, 4.4, '#A8C97F')
        c.strokeStyle = ink; c.lineWidth = 1.3; c.beginPath(); c.ellipse(0, 0, 6.2, 4.4, 0, 0, Math.PI * 2); c.stroke()
        oval(c, -1.8, -1, 1.8, 1.1, '#E2F2C8')
        c.restore()
      }
      sparkle(c, -8, -8, 3.2, '#D2F09E')
      return true

    case '草莓酸奶杯':
      c.beginPath(); c.moveTo(-11, -5); c.lineTo(-8, 12); c.quadraticCurveTo(0, 14, 8, 12); c.lineTo(11, -5); finish(c, '#FFE8EE', 1.6)
      oval(c, 0, -5, 11.5, 4, '#F7A9B8')
      c.strokeStyle = ink; c.lineWidth = 1.4; c.beginPath(); c.ellipse(0, -5, 11.5, 4, 0, 0, Math.PI * 2); c.stroke()
      oval(c, 0, -9, 4.5, 5, '#E46A78')
      oval(c, -1, -13, 2.8, 1.4, '#7BAE65')
      return true

    case '鲜炖鸡汤':
      c.beginPath(); c.moveTo(-15, -2); c.quadraticCurveTo(-14, 12, 0, 12); c.quadraticCurveTo(14, 12, 15, -2); finish(c, '#E2B488', 1.6)
      oval(c, 0, -2, 15, 5.2, '#F7D88A')
      c.strokeStyle = ink; c.lineWidth = 1.4; c.beginPath(); c.ellipse(0, -2, 15, 5.2, 0, 0, Math.PI * 2); c.stroke()
      oval(c, -4, -2, 3, 1.8, '#FFF5D0')
      curve(c, -5, -10, -7, -14, -4, -17, 'rgba(255,255,255,.85)', 1.8)
      curve(c, 3, -9, 5, -13, 2, -17, 'rgba(255,255,255,.85)', 1.8)
      return true

    case '猫薄荷糖':
      oval(c, 0, 0, 10, 10, '#AEE2C8')
      c.strokeStyle = ink; c.lineWidth = 1.6; c.beginPath(); c.arc(0, 0, 10, 0, Math.PI * 2); c.stroke()
      curve(c, -6, 0, 0, -7, 6, 0, '#FFFFFF', 2)
      curve(c, -4, 4, 1, 7, 5, 2, '#62A885', 1.6)
      oval(c, -12, -2, 4, 5, '#CBEFD9'); oval(c, 12, 2, 4, 5, '#CBEFD9')
      return true

    // ══ 14 种新增逗猫玩具 ══
    case '激光笔':
      c.save(); c.rotate(-0.55)
      box(c, -15, -4, 24, 8, 3.5, '#D98E96', ink, 1.5)
      box(c, 7, -3, 5, 6, 1.5, '#E4D8CC', ink, 1.3)
      oval(c, -2, 0, 2.2, 2.2, '#FFF2C6')
      c.restore()
      oval(c, 13, -10, 4.5, 4.5, 'rgba(255,86,86,.35)')
      oval(c, 13, -10, 2.5, 2.5, '#F04E4E')
      return true

    case '电动小老鼠':
      oval(c, 0, 3, 12, 8, '#B8BCC4')
      c.strokeStyle = ink; c.lineWidth = 1.6; c.beginPath(); c.ellipse(0, 3, 12, 8, 0, 0, Math.PI * 2); c.stroke()
      oval(c, -6, -4, 4.5, 4.5, '#D7A3A8'); oval(c, 2, -5, 4.5, 4.5, '#D7A3A8')
      oval(c, 7, 1, 1.6, 1.6, ink); oval(c, 12, 3, 2, 1.6, '#E88B8C')
      curve(c, -12, 5, -18, 2, -16, -5, '#D9A7A4', 1.8)
      // 发条钥匙
      curve(c, -2, -6, -2, -12, -2, -12, '#D9A74E', 2.2)
      oval(c, -5, -12, 3, 2.4, '#F2C96B'); oval(c, 1, -12, 3, 2.4, '#F2C96B')
      return true

    case '弹簧羽毛球':
      oval(c, 0, 12, 12, 4, '#C89B71')
      curve(c, 0, 11, -7, 6, 5, 2, '#9A8C84', 1.8)
      curve(c, 5, 2, -6, -2, 2, -7, '#9A8C84', 1.8)
      oval(c, 2, -10, 6.5, 6.5, '#F5B567')
      c.strokeStyle = ink; c.lineWidth = 1.4; c.beginPath(); c.arc(2, -10, 6.5, 0, Math.PI * 2); c.stroke()
      oval(c, 9, -13, 3.2, 5.2, '#95C3B8')
      return true

    case '彩虹纸袋':
      c.beginPath(); c.moveTo(-12, 12); c.lineTo(-10, -9); c.lineTo(10, -9); c.lineTo(12, 12); finish(c, '#E6BF92', 1.6)
      curve(c, -5, -9, 0, -17, 5, -9, '#B57F54', 2)
      box(c, -9, -2, 18, 3, 1.5, '#F4A29E')
      box(c, -9, 2, 18, 3, 1.5, '#F7DC88')
      box(c, -9, 6, 18, 3, 1.5, '#9BD4C2')
      return true

    case '铃铛滚球':
      oval(c, 0, 0, 13, 13, '#8CC4D6')
      c.strokeStyle = ink; c.lineWidth = 1.6; c.beginPath(); c.arc(0, 0, 13, 0, Math.PI * 2); c.stroke()
      oval(c, 0, 0, 6.5, 6.5, '#F6CE69')
      oval(c, -4, -4, 2.5, 2.2, '#FFFFFF')
      curve(c, -12, 2, 0, 8, 12, 2, '#5C96AA', 1.6)
      return true

    case '会飞小蝴蝶':
      oval(c, -7, -3, 7, 5.5, '#F6CA72')
      oval(c, 7, -3, 7, 5.5, '#F6CA72')
      oval(c, -5, 5, 5, 4, '#F2A3A8')
      oval(c, 5, 5, 5, 4, '#F2A3A8')
      oval(c, 0, 1, 2.2, 7.5, ink)
      curve(c, -1, -6, -5, -13, -7, -12, ink, 1.2)
      curve(c, 1, -6, 5, -13, 7, -12, ink, 1.2)
      return true

    case '泡泡机':
      box(c, -12, -5, 19, 16, 5, '#A8D8EA', ink, 1.6)
      oval(c, 8, 1, 5, 6, '#F7B7C2')
      c.strokeStyle = ink; c.lineWidth = 1.4; c.beginPath(); c.ellipse(8, 1, 5, 6, 0, 0, Math.PI * 2); c.stroke()
      oval(c, 13, -10, 4.5, 4.5, 'rgba(184,235,255,.72)')
      oval(c, 12, -11, 1.5, 1.3, '#FFFFFF')
      oval(c, 5, -13, 3, 3, 'rgba(255,205,232,.78)')
      return true

    case '猫薄荷鱼':
      oval(c, -2, 0, 13, 7.5, '#E89B74')
      c.strokeStyle = ink; c.lineWidth = 1.6; c.beginPath(); c.ellipse(-2, 0, 13, 7.5, 0, 0, Math.PI * 2); c.stroke()
      c.beginPath(); c.moveTo(9, 0); c.lineTo(16, -6); c.lineTo(16, 6); finish(c, '#E89B74', 1.5)
      oval(c, -8, -1.5, 1.8, 1.8, ink)
      curve(c, -2, -5, 1, 0, -2, 5, '#FFF1D9', 1.8)
      curve(c, 3, -4, 5, 0, 3, 4, '#FFF1D9', 1.6)
      return true

    case '不倒翁鼠':
      oval(c, 0, 4, 11.5, 10.5, '#F4C6A0')
      c.strokeStyle = ink; c.lineWidth = 1.6; c.beginPath(); c.ellipse(0, 4, 11.5, 10.5, 0, 0, Math.PI * 2); c.stroke()
      oval(c, -7, -6, 4.8, 4.8, '#F4C6A0'); oval(c, 7, -6, 4.8, 4.8, '#F4C6A0')
      oval(c, -7, -6, 2.5, 2.5, '#F29FA4'); oval(c, 7, -6, 2.5, 2.5, '#F29FA4')
      oval(c, -4, 1, 1.6, 1.8, ink); oval(c, 4, 1, 1.6, 1.8, ink)
      oval(c, 0, 4, 2.2, 1.6, '#E27D82')
      return true

    case '摇摆弹簧棒':
      curve(c, -12, 13, -4, -8, 10, -10, '#8C7A72', 2.2)
      oval(c, -12, 13, 5, 3, '#E89B82')
      oval(c, 10, -10, 7, 7, '#F5B8C8')
      c.strokeStyle = ink; c.lineWidth = 1.4; c.beginPath(); c.arc(10, -10, 7, 0, Math.PI * 2); c.stroke()
      sparkle(c, 10, -10, 3, '#FFF8DC')
      return true

    case '响纸小团':
      c.beginPath()
      c.moveTo(-11, -3); c.lineTo(-5, -12); c.lineTo(4, -9); c.lineTo(12, -3)
      c.lineTo(9, 8); c.lineTo(-1, 12); c.lineTo(-11, 7)
      finish(c, '#DCE8F5', 1.5)
      curve(c, -6, -6, 0, 0, 7, -2, '#F7B5C8', 1.8)
      curve(c, -4, 5, 2, 2, 6, 6, '#F7DC88', 1.8)
      return true

    case '木质转盘球':
      oval(c, 0, 4, 16, 9, '#C79668')
      c.strokeStyle = ink; c.lineWidth = 1.5; c.beginPath(); c.ellipse(0, 4, 16, 9, 0, 0, Math.PI * 2); c.stroke()
      oval(c, 0, 3, 12, 6, '#E8C59A')
      oval(c, 0, 3, 6.5, 3.2, '#C79668')
      oval(c, 8.5, 1, 4.2, 4.2, '#EF847C')
      oval(c, -8.5, 5, 4.2, 4.2, '#86C4A8')
      return true

    case '软萌绒球串':
      curve(c, 0, -14, 0, -2, 0, 10, '#A8826E', 1.8)
      for (const [dx, dy, col] of [[-7, -4, '#F7B7C2'], [7, 1, '#B5DFC4'], [-1, 8, '#FCE09B']] as const) {
        oval(c, dx, dy, 6.2, 6.2, col)
        c.strokeStyle = ink; c.lineWidth = 1.3; c.beginPath(); c.arc(dx, dy, 6.2, 0, Math.PI * 2); c.stroke()
      }
      return true

    case '音乐八音盒':
      box(c, -12, -2, 24, 14, 4, '#D9A77A', ink, 1.6)
      box(c, -9, 1, 18, 8, 2.5, '#F6E0BE')
      oval(c, 0, -7, 6.5, 4, '#F7C97E')
      label(c, '♪', -8, -11, 12, '#A87AB8', true, 'center')
      label(c, '♫', 9, -12, 11, '#E27E8C', true, 'center')
      return true

    // ══ 9 种新增猫咪穿搭 ══
    case '珍珠丝带':
      curve(c, -16, -3, 0, 8, 16, -3, '#F2A7B8', 4.5)
      for (let i = -3; i <= 3; i++) {
        oval(c, i * 4.5, 1 + Math.cos(i * 0.45) * 3.5, 2.5, 2.5, '#FFFDF9')
      }
      heart(c, 0, 8, 4.5, '#E47B92')
      return true

    case '樱花披肩':
    case '樱花斗篷':
      c.beginPath(); c.moveTo(-11, -10); c.quadraticCurveTo(0, -13, 11, -10)
      c.lineTo(20, 12); c.quadraticCurveTo(0, 22, -20, 12); finish(c, '#F7B7C8', 1.7)
      for (const [dx, dy] of [[-8, 3], [6, 1], [-1, 10]]) oval(c, dx, dy, 3.2, 2.2, '#FFF2F6')
      curve(c, -10, -9, 0, -2, 10, -9, '#FFF5F8', 3.5)
      return true

    case '小蜜蜂背包':
    case '小蜜蜂背心':
      c.beginPath(); c.moveTo(-11, -10); c.quadraticCurveTo(0, -13, 11, -10)
      c.lineTo(18, 12); c.quadraticCurveTo(0, 20, -18, 12); finish(c, '#F8D462', 1.7)
      curve(c, -13, -1, 0, 4, 13, -1, '#584438', 3.4)
      curve(c, -16, 7, 0, 12, 16, 7, '#584438', 3.4)
      oval(c, -11, -7, 5, 3, 'rgba(255,255,255,.82)')
      oval(c, 11, -7, 5, 3, 'rgba(255,255,255,.82)')
      return true

    case '星空小翅膀':
    case '星空披风':
      c.beginPath(); c.moveTo(-11, -10); c.quadraticCurveTo(0, -13, 11, -10)
      c.lineTo(21, 13); c.quadraticCurveTo(0, 23, -21, 13); finish(c, '#6E74A6', 1.7)
      sparkle(c, -8, 4, 3, '#FFE88A'); sparkle(c, 7, 1, 2.5, '#FFFFFF'); sparkle(c, 1, 11, 2.8, '#FFE88A')
      curve(c, -10, -9, 0, -2, 10, -9, '#F3CA68', 3.2)
      return true

    case '皇冠发箍':
      c.beginPath()
      c.moveTo(-12, 6); c.lineTo(-14, -8); c.lineTo(-5, -1); c.lineTo(0, -12)
      c.lineTo(5, -1); c.lineTo(14, -8); c.lineTo(12, 6); finish(c, '#F7CE5E', 1.6)
      oval(c, 0, 1, 2.6, 2.6, '#E56D78')
      oval(c, -7, 2, 1.8, 1.8, '#7DC0D8'); oval(c, 7, 2, 1.8, 1.8, '#7DC0D8')
      return true

    case '贝雷帽':
      c.beginPath(); c.moveTo(-16, 4); c.bezierCurveTo(-20, -12, 16, -16, 17, 3)
      c.quadraticCurveTo(0, 8, -16, 4); finish(c, '#C77A84', 1.6)
      curve(c, 0, -10, 2, -14, 5, -15, ink, 2.2)
      oval(c, -6, -4, 5, 2.2, 'rgba(255,235,238,.35)')
      return true

    case '兔耳头套':
      for (const side of [-1, 1]) {
        c.save(); c.translate(side * 7, -8); c.rotate(side * 0.22)
        oval(c, 0, -5, 5, 11, '#FFF6F8')
        c.strokeStyle = ink; c.lineWidth = 1.5; c.beginPath(); c.ellipse(0, -5, 5, 11, 0, 0, Math.PI * 2); c.stroke()
        oval(c, 0, -4, 2.4, 7.2, '#F7B4C2')
        c.restore()
      }
      box(c, -14, -1, 28, 8, 4, '#FFF6F8', ink, 1.5)
      return true

    case '荷包蛋坐垫':
      oval(c, 0, 2, 22, 11, '#FFFDF7')
      c.strokeStyle = '#D5C3AE'; c.lineWidth = 1.4; c.beginPath(); c.ellipse(0, 2, 22, 11, 0, 0, Math.PI * 2); c.stroke()
      oval(c, 1, 1, 9, 5.8, '#F6C24E')
      oval(c, -2, -1, 2.6, 1.4, '#FFF3B5')
      return true

    case '樱花绒垫':
      for (let i = 0; i < 5; i++) {
        const a = (i * Math.PI * 2) / 5 - Math.PI / 2
        oval(c, Math.cos(a) * 10, Math.sin(a) * 5.2 + 1, 11, 6.2, '#F9C3D2')
      }
      oval(c, 0, 1, 6.5, 4, '#FFE68F')
      return true

    default:
      return false
  }
}

// ── 四款披风/斗篷/背心：以脖颈领口为锚点画在猫咪身体表层（避开头部、小爪与尾巴），走跳全程贴身飘动 ──
export function drawStyledCape(
  c: Ctx,
  name: string,
  flutter: number,
  x: number,
  y: number,
  scaleX: number,
  scaleY: number,
  sideFacing = true
) {
  c.save()
  c.translate(x, y)
  c.scale(scaleX, scaleY)
  const mainFill = name === '樱花斗篷' ? '#F5AFC3'
    : name === '小蜜蜂背心' ? '#F7D25C'
    : name === '星空披风' ? '#6B72A4'
    : '#D56F77'
  const collar = name === '樱花斗篷' ? '#FFF4F7'
    : name === '小蜜蜂背心' ? '#584438'
    : name === '星空披风' ? '#F3CA68'
    : '#7EA276'
  const hem = name === '樱花斗篷' ? '#FFE8F0'
    : name === '小蜜蜂背心' ? '#FCE79A'
    : name === '星空披风' ? '#F3CA68'
    : '#F8D4B4'

  if (sideFacing) {
    // 侧面走跳/吃喝/扑抓：从脖颈领口向后自然披覆整个猫背，尾端随步伐轻盈飘起，露出四爪与高翘尾巴
    c.beginPath()
    c.moveTo(4, -2)
    c.quadraticCurveTo(-16, -9, -40, -1 - flutter * 5)
    c.bezierCurveTo(-48, 10 - flutter * 3, -44, 22 - flutter * 2, -26, 25 - flutter)
    c.quadraticCurveTo(-8, 26, 5, 11)
    c.quadraticCurveTo(8, 4, 4, -2)
    finish(c, mainFill, 1.7)

    // 柔和下摆花边
    curve(c, -38, 17 - flutter * 2, -20, 25 - flutter, 2, 12, hem, 1.8)

    if (name === '小蜜蜂背心') {
      curve(c, -32, 3 - flutter * 2, -16, 8 - flutter, 1, 3, '#584438', 3.6)
      curve(c, -36, 13 - flutter * 2, -18, 18 - flutter, -1, 13, '#584438', 3.6)
      // 可爱半透明小蜂翅贴在背脊上方
      oval(c, -21, -7 - flutter * 2, 8, 4.4, 'rgba(255,255,255,.86)')
      c.strokeStyle = '#9E8D78'; c.lineWidth = 1.1; c.beginPath(); c.ellipse(-21, -7 - flutter * 2, 8, 4.4, -0.2, 0, Math.PI * 2); c.stroke()
    } else if (name === '星空披风') {
      sparkle(c, -28, 7 - flutter * 2, 3.2, '#FFE88A')
      sparkle(c, -14, 15 - flutter, 2.6, '#FFFFFF')
      sparkle(c, -6, 5, 2.4, '#FFE88A')
    } else if (name === '樱花斗篷') {
      for (const [sx, sy] of [[-28, 8], [-15, 5], [-7, 14], [-22, 17]]) oval(c, sx, sy - flutter * 1.5, 3.2, 2.2, '#FFF2F6')
    } else {
      for (const [sx, sy] of [[-30, 8], [-18, 4], [-6, 12], [-22, 18], [-11, 16]]) oval(c, sx, sy - flutter * 1.5, 1.5, 2.3, '#FFE3AB')
    }
    // 贴合猫脖颈的弧形小领口
    curve(c, 3, -3, 6, 4, 4, 12, collar, 4.2)
  } else {
    // 正面 3/4 站立/端坐/开心/打呼：从下巴脖颈自然垂落成小斗篷/小裙摆，包覆双肩与后背，露出萌脸与前爪！
    c.beginPath()
    c.moveTo(-14, -1)
    c.quadraticCurveTo(0, 4, 13, -1)
    c.bezierCurveTo(21, 9, 20, 21, 11, 25)
    c.quadraticCurveTo(-8, 30, -34, 22 - flutter * 2)
    c.bezierCurveTo(-40, 14 - flutter * 2, -30, 3, -14, -1)
    finish(c, mainFill, 1.7)

    // 蓬蓬小裙摆/斗篷滚边
    curve(c, -31, 20 - flutter * 2, -8, 28, 12, 23, hem, 1.8)

    if (name === '小蜜蜂背心') {
      curve(c, -26, 7, -4, 12, 15, 7, '#584438', 3.4)
      curve(c, -31, 16, -6, 21, 14, 16, '#584438', 3.4)
      oval(c, -24, -1, 7, 4, 'rgba(255,255,255,.84)')
    } else if (name === '星空披风') {
      sparkle(c, -18, 11, 3.2, '#FFE88A')
      sparkle(c, 4, 12, 2.6, '#FFFFFF')
      sparkle(c, -8, 20, 2.8, '#FFE88A')
    } else if (name === '樱花斗篷') {
      for (const [sx, sy] of [[-19, 10], [3, 10], [-7, 19], [-25, 17]]) oval(c, sx, sy, 3.2, 2.2, '#FFF2F6')
    } else {
      for (const [sx, sy] of [[-20, 10], [-5, 12], [7, 11], [-14, 20], [2, 19]]) oval(c, sx, sy, 1.5, 2.3, '#FFE3AB')
    }
    // 环绕脖颈的立体领口饰边
    curve(c, -14, -1, 0, 6, 13, -1, collar, 4.4)
  }
  c.restore()
}

// ── 全部 16 种零食 + 16 种玩具的专属互动舞台特效（p ∈ [0, 1]，约 2.6 秒完整演出！） ──
export function drawItemInteractionFx(
  c: Ctx,
  motion: 'eat' | 'play',
  item: string,
  p: number,
  now: number,
  drawItem: (c: Ctx, name: string, x: number, y: number, scale?: number) => void
) {
  if (!item) return
  const fade = p < 0.85 ? 1 : Math.max(0, (1 - p) / 0.15)
  const wave = Math.sin(p * Math.PI)
  c.save()
  c.globalAlpha = fade

  // ════ 16 种喂食专属舞台演出 ════
  if (motion === 'eat') {
    switch (item) {
      case '猫条': {
        // 倾斜猫条在嘴前轻挤，不断挤出奶油肉泥并飘爱心
        const squeeze = Math.sin(p * Math.PI * 5) * 4
        c.save(); c.translate(64 - wave * 12, 12 + squeeze * 0.4); c.rotate(-0.62)
        drawItem(c, item, 0, 0, 1.05)
        c.restore()
        oval(c, 42, 18 + squeeze * 0.3, 6.5, 3.6, '#FFF1D9')
        for (let i = 0; i < 3; i++) {
          const hp = (p * 2.2 + i * 0.33) % 1
          heart(c, 36 + i * 10, 6 - hp * 46, 4.5, '#F28A96')
        }
        break
      }
      case '小鱼干零食':
      case '猫草饼干': {
        // 抛物线进嘴 + 咔嚓碎屑飞舞（猫草额外飘嫩绿叶子！）
        if (p < 0.52) {
          const t = p / 0.52
          drawItem(c, item, 74 * (1 - t) + 28 * t, 28 - Math.sin(t * Math.PI) * 44, 1.0 - t * 0.35)
        }
        if (p > 0.25) {
          const cp = (p - 0.25) / 0.75
          for (let i = 0; i < 7; i++) {
            const a = -2.4 + i * 0.45
            const dist = 16 + cp * 48
            oval(c, 32 + Math.cos(a) * dist, 14 + Math.sin(a) * dist + cp * 24, 2.8, 2.2, item === '猫草饼干' ? '#8AC475' : '#E7B36E')
          }
        }
        break
      }
      case '冻干':
      case '鸡肉肉松': {
        // 3 颗冻干连跳 / 肉松小雨飘落进嘴
        for (let i = 0; i < 5; i++) {
          const fp = Math.max(0, Math.min(1, p * 1.6 - i * 0.14))
          if (fp <= 0 || fp >= 1) continue
          const sx = item === '冻干' ? 76 - fp * 44 : 14 + i * 15 + Math.sin(fp * 7 + i) * 6
          const sy = item === '冻干' ? 12 - Math.sin(fp * Math.PI) * 42 : -62 + fp * 92
          if (item === '冻干') box(c, sx - 4, sy - 4, 8, 8, 2.5, '#EABB87', '#A67652', 1.1)
          else oval(c, sx, sy, 4.5, 2.4, '#F2C374')
        }
        if (p > 0.45) sparkle(c, 42, -16 - (p - 0.45) * 28, 5, '#FFE07A')
        break
      }
      case '三文鱼罐头':
      case '鲜炖鸡汤':
      case '鲜虾肉泥':
      case '奶酪小方': {
        // 美味小碗放在地面前方，袅袅热气飘带持续上升
        drawItem(c, item, 58, 49, 1.05)
        for (let i = 0; i < 3; i++) {
          const sp = (p * 2.4 + i * 0.33) % 1
          c.save(); c.globalAlpha = fade * Math.sin(sp * Math.PI) * 0.85
          const sx = 48 + i * 9 + Math.sin(sp * Math.PI * 2) * 5
          const sy = 34 - sp * 42
          curve(c, sx, sy, sx + 4, sy - 6, sx - 1, sy - 12, '#FFF8E8', 2.2)
          c.restore()
        }
        sparkle(c, 58, 24 - wave * 14, 4.5, '#FFE48C')
        break
      }
      case '羊奶布丁':
      case '金枪鱼慕斯':
      case '草莓酸奶杯': {
        // Q 弹晃动小甜品碟 + 甜美泡泡（草莓酸奶带可爱白奶渍泡泡）
        const wobble = Math.sin(now / 70) * 0.12 * (1 - p * 0.5)
        c.save(); c.translate(58, 48); c.scale(1 + wobble, 1 - wobble)
        drawItem(c, item, 0, 0, 1.05)
        c.restore()
        for (let i = 0; i < 4; i++) {
          const bp = (p * 2.1 + i * 0.25) % 1
          oval(c, 44 + i * 7, 24 - bp * 46, 4.5 - bp * 1.5, 4.5 - bp * 1.5, item === '草莓酸奶杯' ? 'rgba(255,212,224,.82)' : 'rgba(255,248,220,.82)')
        }
        break
      }
      case '蛋黄脆球': {
        // 脆球先咕噜滚到小猫脚前再弹起被吃掉！
        if (p < 0.65) {
          const t = p / 0.65
          const bx = 92 - t * 44
          const by = 52 - Math.abs(Math.sin(t * Math.PI * 2.5)) * 18
          c.save(); c.translate(bx, by); c.rotate(-t * Math.PI * 4)
          drawItem(c, item, 0, 0, 0.88)
          c.restore()
        } else {
          for (let i = 0; i < 5; i++) sparkle(c, 42 + Math.cos(i * 1.3) * 18, 22 + Math.sin(i * 1.3) * 14, 4, '#FFD666')
        }
        break
      }
      case '舒芙蕾猫饼': {
        // 松软云朵蛋糕 + 飘出奶白软云
        drawItem(c, item, 58, 48, 1.02)
        for (let i = 0; i < 3; i++) {
          const cp = (p * 1.8 + i * 0.3) % 1
          oval(c, 46 + i * 10, 26 - cp * 44, 7, 4.5, 'rgba(255,252,245,.86)')
        }
        break
      }
      case '木天蓼果':
      case '猫薄荷糖': {
        // 梦幻旋转薄荷叶与星星光环，配猫咪满地打滚！
        drawItem(c, item, 58, 48, 0.96)
        for (let i = 0; i < 6; i++) {
          const ang = now / 280 + (i * Math.PI * 2) / 6
          const rx = Math.cos(ang) * 46, ry = Math.sin(ang) * 20 - 8
          sparkle(c, rx, ry, 4.2, item === '猫薄荷糖' ? '#9EE5C6' : '#D5F096')
        }
        break
      }
      default: {
        const fly = Math.min(1, p / 0.55)
        drawItem(c, item, 64 * (1 - fly), 38 - 44 * fly - 18 * Math.sin(fly * Math.PI), 0.95 - 0.35 * fly)
      }
    }
    c.restore()
    return
  }

  // ════ 16 种逗猫玩具专属舞台演出 ════
  switch (item) {
    case '毛线球': {
      // 毛线球拖着丝线左右弹跳滚动！
      const rollX = 56 + Math.sin(p * Math.PI * 3.5) * 32
      const rollY = 50 - Math.abs(Math.sin(p * Math.PI * 4)) * 18
      curve(c, 18, 56, (18 + rollX) * 0.5, 42 + Math.sin(now / 120) * 10, rollX, rollY, '#B87683', 2.2)
      c.save(); c.translate(rollX, rollY); c.rotate(p * Math.PI * 6)
      drawItem(c, item, 0, 0, 0.95)
      c.restore()
      break
    }
    case '逗猫棒':
    case '摇摆弹簧棒': {
      // 逗猫棒 / 弹簧棒在头顶前方划 8 字优美甩动，引发猫咪腾空跃抓！
      const sx = 54 + Math.sin(p * Math.PI * 4) * 30
      const sy = -28 + Math.sin(p * Math.PI * 8) * 18
      c.save(); c.translate(sx, sy); c.rotate(Math.sin(p * Math.PI * 4) * 0.45)
      drawItem(c, item, 0, 0, 1.05)
      c.restore()
      sparkle(c, sx - 6, sy + 10, 4.2, '#FFE084')
      break
    }
    case '激光笔': {
      // 红色光束 + 地面极速折返闪烁的小红点！
      const lx = Math.sin(p * Math.PI * 5) * 62 + 12
      const ly = 54 + Math.cos(p * Math.PI * 3) * 8
      c.save(); c.globalAlpha = fade * 0.35
      c.strokeStyle = '#FF5C5C'; c.lineWidth = 2.2
      c.beginPath(); c.moveTo(95, -52); c.lineTo(lx, ly); c.stroke()
      c.restore()
      oval(c, lx, ly, 9, 4.5, 'rgba(255,72,72,.35)')
      oval(c, lx, ly, 4.2, 2.6, '#FF3E3E')
      oval(c, lx, ly, 1.8, 1.2, '#FFF2F2')
      break
    }
    case '电动小老鼠': {
      // 发条小老鼠绕着猫前后高速窜跑 + 尾后小烟尘
      const dir = Math.cos(p * Math.PI * 4) >= 0 ? 1 : -1
      const mx = Math.sin(p * Math.PI * 4) * 66 + 10
      const my = 53 + Math.sin(p * Math.PI * 8) * 3
      oval(c, mx - dir * 16, my + 2, 6, 3.5, 'rgba(255,248,235,.65)')
      c.save(); c.translate(mx, my); c.scale(dir, 1)
      drawItem(c, item, 0, 0, 0.92)
      c.restore()
      break
    }
    case '弹簧羽毛球': {
      // 固定底座上的弹簧左右高频弹晃！
      const bend = Math.sin(p * Math.PI * 10) * 20
      oval(c, 64, 58, 13, 4.5, '#C89B71')
      curve(c, 64, 56, 64 + bend * 0.5, 36, 64 + bend, 18, '#9A8C84', 2.2)
      oval(c, 64 + bend, 14, 7.5, 7.5, '#F5B567')
      oval(c, 70 + bend, 10, 3.5, 6, '#95C3B8')
      break
    }
    case '彩虹纸袋': {
      // 纸袋沙沙剧烈晃动 + 冒出欢乐星星
      const shake = Math.sin(p * Math.PI * 12) * 0.14
      c.save(); c.translate(64, 42); c.rotate(shake)
      drawItem(c, item, 0, 0, 1.35)
      c.restore()
      sparkle(c, 64 + Math.sin(now / 90) * 16, 12, 4.2, '#F7DC88')
      break
    }
    case '铃铛滚球': {
      // 彩球滚动 + 持续飘出叮当音符 ♪
      const bx = 54 + Math.sin(p * Math.PI * 3.5) * 28
      c.save(); c.translate(bx, 50); c.rotate(p * Math.PI * 6)
      drawItem(c, item, 0, 0, 0.95)
      c.restore()
      for (let i = 0; i < 3; i++) {
        const np = (p * 2.5 + i * 0.33) % 1
        label(c, '♪', bx + (i - 1) * 12, 34 - np * 36, 12, '#6BA8BC', true, 'center')
      }
      break
    }
    case '会飞小蝴蝶': {
      // 金色蝴蝶绕头顶 8 字翩翩起舞！
      const bx = Math.sin(p * Math.PI * 4) * 52 + 12
      const by = -38 + Math.cos(p * Math.PI * 6) * 16
      const flap = 0.72 + 0.32 * Math.abs(Math.sin(now / 60))
      sparkle(c, bx - 10, by + 6, 3.2, '#FFE899')
      c.save(); c.translate(bx, by); c.scale(flap, 1)
      drawItem(c, item, 0, 0, 0.98)
      c.restore()
      break
    }
    case '泡泡机': {
      // 泡泡机不断吐出七彩透明泡泡，靠近猫爪自动啪啪绽放星花！
      drawItem(c, item, 74, 44, 1.0)
      for (let i = 0; i < 6; i++) {
        const bp = (p * 1.9 + i * 0.17) % 1
        const px = 64 - bp * 72 + Math.sin(bp * 8 + i) * 8
        const py = 36 - bp * 84
        if (bp < 0.82) {
          const r = 5 + (i % 3) * 2.2
          oval(c, px, py, r, r, i % 2 === 0 ? 'rgba(182,232,255,.55)' : 'rgba(255,204,230,.55)')
          c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineWidth = 1.2
          c.beginPath(); c.arc(px, py, r, 0, Math.PI * 2); c.stroke()
          oval(c, px - r * 0.32, py - r * 0.32, r * 0.28, r * 0.22, '#FFFFFF')
        } else {
          sparkle(c, px, py, 5, '#FFF5C8')
        }
      }
      break
    }
    case '猫薄荷鱼': {
      // 猫咪翻肚皮抱在怀里狂踹的胖鱼鱼 + 漫天爱心！
      const kick = Math.sin(p * Math.PI * 14) * 0.22
      c.save(); c.translate(14, 24 + Math.sin(p * Math.PI * 7) * 5); c.rotate(0.4 + kick)
      drawItem(c, item, 0, 0, 1.05)
      c.restore()
      for (let i = 0; i < 4; i++) {
        const hp = (p * 2.3 + i * 0.25) % 1
        heart(c, -18 + i * 16, 12 - hp * 54, 4.8, '#F28A96')
      }
      break
    }
    case '不倒翁鼠': {
      // 底部圆心大幅左右摇晃永不倒！
      const tilt = Math.sin(p * Math.PI * 8) * 0.58 * (1 - p * 0.3)
      c.save(); c.translate(60, 56); c.rotate(tilt); c.translate(0, -14)
      drawItem(c, item, 0, 0, 1.05)
      c.restore()
      break
    }
    case '响纸小团': {
      // 纸团被连续拍飞弹跳 + 沙沙星光！
      const tx = 48 + Math.abs(Math.sin(p * Math.PI * 3)) * 26
      const ty = 52 - Math.abs(Math.sin(p * Math.PI * 6)) * 28
      c.save(); c.translate(tx, ty); c.rotate(p * Math.PI * 8)
      drawItem(c, item, 0, 0, 0.95)
      c.restore()
      sparkle(c, tx, ty - 14, 4.5, '#C8E6FF')
      break
    }
    case '木质转盘球': {
      // 地面木质轨道 + 两颗彩球高速绕椭圆轨道旋转！
      drawItem(c, item, 62, 52, 1.15)
      const a = p * Math.PI * 8
      oval(c, 62 + Math.cos(a) * 14, 54 + Math.sin(a) * 6.5, 4.2, 4.2, '#EF847C')
      oval(c, 62 + Math.cos(a + Math.PI) * 14, 54 + Math.sin(a + Math.PI) * 6.5, 4.2, 4.2, '#86C4A8')
      break
    }
    case '软萌绒球串': {
      // 头顶垂落的三颗马卡龙绒球左右摆动！
      const swing = Math.sin(p * Math.PI * 7) * 0.35
      c.save(); c.translate(46, -54); c.rotate(swing)
      curve(c, 0, 0, 0, 20, 0, 40, '#A8826E', 1.8)
      drawItem(c, item, 0, 42, 1.0)
      c.restore()
      break
    }
    case '音乐八音盒': {
      // 地面复古八音盒 + 柔和音符飘向半空，配猫咪哼鸣打呼！
      drawItem(c, item, 62, 48, 1.05)
      for (let i = 0; i < 4; i++) {
        const np = (p * 1.9 + i * 0.25) % 1
        const nx = 54 + Math.sin(np * Math.PI * 2 + i) * 14 - np * 24
        const ny = 30 - np * 64
        label(c, i % 2 === 0 ? '♪' : '♫', nx, ny, 13, i % 2 === 0 ? '#A87AB8' : '#E27E8C', true, 'center')
      }
      break
    }
    default: {
      const tx = 67 - 55 * wave, ty = 5 + 12 * Math.sin(p * 8)
      c.save(); c.translate(tx, ty); c.rotate(Math.sin(p * 9) * 0.6)
      drawItem(c, item, 0, 0)
      c.restore()
    }
  }
  c.restore()
}
