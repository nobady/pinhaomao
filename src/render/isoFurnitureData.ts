// 室内与装扮面板共用 roomArt 图集。这里只定义摆放、碰撞与互动，避免把旧原画的像素坐标带进环视镜头。
export interface RoomPlacement {
  readonly name: string
  readonly u: number
  readonly v: number
  /** 镜头中心的逻辑宽度，避障半径则以地板边长为单位。 */
  readonly width: number
  readonly radius: number
  readonly support: 'floor' | 'rug' | 'wall' | 'beam' | 'table'
  readonly spotU: number
  readonly spotV: number
  /** 台面离地高度，供猫的跳跃与家具绘制共用。 */
  readonly rise: number
  readonly spotFace: 1 | -1
}

export const ROOM_PLACEMENTS: Readonly<Record<string, RoomPlacement>> = {
  // 生活层将吃喝和清洁用品分开，门垫靠前。
  '猫粮储物货架': { name: '猫粮储物货架', u: 0.16, v: 0.12, width: 89, radius: 0.105, support: 'floor', spotU: 0.273, spotV: 0.28, rise: 0, spotFace: -1 },
  '双碗自动饮水台': { name: '双碗自动饮水台', u: 0.425, v: 0.13, width: 79, radius: 0.09, support: 'floor', spotU: 0.5, spotV: 0.29, rise: 0, spotFace: -1 },
  '猫耳造型猫砂盆': { name: '猫耳造型猫砂盆', u: 0.694, v: 0.15, width: 89, radius: 0.105, support: 'floor', spotU: 0.694, spotV: 0.15, rise: 0, spotFace: 1 },
  '清洁铲与小扫帚': { name: '清洁铲与小扫帚', u: 0.824, v: 0.34, width: 49, radius: 0.055, support: 'floor', spotU: 0.685, spotV: 0.36, rise: 0, spotFace: 1 },
  '储物木箱': { name: '储物木箱', u: 0.22, v: 0.54, width: 68, radius: 0.08, support: 'floor', spotU: 0.375, spotV: 0.55, rise: 0, spotFace: 1 },
  '进门爪印垫': { name: '进门爪印垫', u: 0.3, v: 0.793, width: 106, radius: 0, support: 'rug', spotU: 0.3, spotV: 0.793, rise: 0, spotFace: -1 },
  '猫碗与罐头组': { name: '猫碗与罐头组', u: 0.647, v: 0.787, width: 85, radius: 0.085, support: 'floor', spotU: 0.495, spotV: 0.755, rise: 0, spotFace: 1 },
  // 玩耍层的高台靠后，给隧道两端留出通道。
  '多层实木猫爬架': { name: '多层实木猫爬架', u: 0.15, v: 0.24, width: 84, radius: 0.11, support: 'floor', spotU: 0.23, spotV: 0.35, rise: 0, spotFace: 1 },
  '壁挂猫跳台': { name: '壁挂猫跳台', u: 0.78, v: 0.068, width: 84, radius: 0.0, support: 'wall', spotU: 0.72, spotV: 0.2, rise: 0, spotFace: -1 },
  '悬挂毛球玩具': { name: '悬挂毛球玩具', u: 0.246, v: 0.558, width: 49, radius: 0.085, support: 'floor', spotU: 0.4, spotV: 0.53, rise: 0, spotFace: -1 },
  '盆栽猫草': { name: '盆栽猫草', u: 0.828, v: 0.30, width: 39, radius: 0.08, support: 'floor', spotU: 0.68, spotV: 0.33, rise: 0, spotFace: 1 },
  '滚动毛线球与玩具鼠': { name: '滚动毛线球与玩具鼠', u: 0.265, v: 0.787, width: 74, radius: 0.09, support: 'floor', spotU: 0.41, spotV: 0.67, rise: 0, spotFace: -1 },
  '趣味穿行猫隧道': { name: '趣味穿行猫隧道', u: 0.548, v: 0.804, width: 86, radius: 0.11, support: 'floor', spotU: 0.56, spotV: 0.68, rise: 0, spotFace: -1 },
  '剑麻猫抓柱': { name: '剑麻猫抓柱', u: 0.741, v: 0.62, width: 38, radius: 0.075, support: 'floor', spotU: 0.59, spotV: 0.59, rise: 0, spotFace: 1 },
  // 休息层的吊床悬在左后方，睡窝分布在地毯周围。
  '甜甜圈毛绒猫窝': { name: '甜甜圈毛绒猫窝', u: 0.265, v: 0.764, width: 88, radius: 0.105, support: 'floor', spotU: 0.265, spotV: 0.764, rise: 0, spotFace: 1 },
  '编织猫吊床': { name: '编织猫吊床', u: 0.212, v: 0.153, width: 94, radius: 0, support: 'beam', spotU: 0.212, spotV: 0.153, rise: 94, spotFace: 1 },
  '猫头保暖睡窝': { name: '猫头保暖睡窝', u: 0.666, v: 0.157, width: 96, radius: 0.107, support: 'floor', spotU: 0.666, spotV: 0.157, rise: 0, spotFace: -1 },
  '云朵毛绒地毯': { name: '云朵毛绒地毯', u: 0.543, v: 0.558, width: 135, radius: 0, support: 'rug', spotU: 0.543, spotV: 0.558, rise: 0, spotFace: 1 },
  '蘑菇小夜灯': { name: '蘑菇小夜灯', u: 0.814, v: 0.406, width: 49, radius: 0.055, support: 'floor', spotU: 0.66, spotV: 0.398, rise: 0, spotFace: 1 },
  // 背板与后墙共面，猫的互动站位仍留在墙前。
  '编织壁挂饰': { name: '编织壁挂饰', u: 0.846, v: 0, width: 54, radius: 0, support: 'wall', spotU: 0.85, spotV: 0.176, rise: 0, spotFace: 1 },
  '藤编睡眠篮与软枕': { name: '藤编睡眠篮与软枕', u: 0.728, v: 0.758, width: 86, radius: 0.1, support: 'floor', spotU: 0.728, spotV: 0.758, rise: 0, spotFace: -1 },
  // 观景层让出拱窗，点心盘与茶几共用一个地面锚点。
  '观景软榻卧椅': { name: '观景软榻卧椅', u: 0.385, v: 0.145, width: 136, radius: 0.138, support: 'floor', spotU: 0.385, spotV: 0.145, rise: 33, spotFace: 1 },
  '观星黄铜望远镜': { name: '观星黄铜望远镜', u: 0.758, v: 0.164, width: 72, radius: 0.08, support: 'floor', spotU: 0.598, spotV: 0.226, rise: 0, spotFace: 1 },
  '阶梯多层花架': { name: '阶梯多层花架', u: 0.191, v: 0.482, width: 78, radius: 0.09, support: 'floor', spotU: 0.347, spotV: 0.48, rise: 0, spotFace: -1 },
  '树桩茶几与坐垫': { name: '树桩茶几与坐垫', u: 0.696, v: 0.726, width: 114, radius: 0.114, support: 'floor', spotU: 0.5, spotV: 0.734, rise: 0, spotFace: 1 },
  '复古挂式马灯': { name: '复古挂式马灯', u: 0.164, v: 0.05, width: 43, radius: 0, support: 'beam', spotU: 0.158, spotV: 0.235, rise: 0, spotFace: 1 },
  '悬挂藤蔓与盆栽': { name: '悬挂藤蔓与盆栽', u: 0.801, v: 0.26, width: 64, radius: 0, support: 'beam', spotU: 0.754, spotV: 0.381, rise: 0, spotFace: 1 },
  '下午茶点心盘': { name: '下午茶点心盘', u: 0.696, v: 0.726, width: 40, radius: 0.047, support: 'table', spotU: 0.528, spotV: 0.63, rise: 0, spotFace: 1 },
}
