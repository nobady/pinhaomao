import type { Point, Save } from '../core/types'
import { roomItems, type RoomItem } from '../data/cats'
import { dioramaRect, ISO_FLOOR_SPECS, isoToWorld } from './isoDiorama'
import { ROOM_PLACEMENTS, type RoomPlacement } from './isoFurnitureData'
import { roomArtSize } from './roomArt'

interface Placement {
  nx: number
  depth: number
  width: number
}

export type LayoutViewMode = 'room' | 'overview'

// 全景猫屋微缩布局（2.5D 树屋每层内宽约 2.1:1，无 1F–3F 背窗约束，按示例图 1:1 饱满比例铺满左右空间）
const overviewPlacements: Record<string, Placement> = {
  // 1F 生活层：货架与木箱靠墙，门垫和猫碗留在前排。
  // 原画 1F 楼梯内侧扶手伸至 x=244px，门垫左缘需落在扶手右侧。
  '进门爪印垫': { nx: 0.255, depth: 0.75, width: 0.108 },
  '猫粮储物货架': { nx: 0.220, depth: 0.34, width: 0.170 },
  '双碗自动饮水台': { nx: 0.410, depth: 0.38, width: 0.150 },
  '猫耳造型猫砂盆': { nx: 0.580, depth: 0.36, width: 0.145 },
  '清洁铲与小扫帚': { nx: 0.704, depth: 0.40, width: 0.085 },
  '储物木箱': { nx: 0.830, depth: 0.45, width: 0.118 },
  '猫碗与罐头组': { nx: 0.440, depth: 0.88, width: 0.140 },
  // 2F 玩耍层：毛球架和猫草有落地底座，跳台单独挂墙。
  '壁挂猫跳台': { nx: 0.700, depth: 0.32, width: 0.185 },
  '多层实木猫爬架': { nx: 0.216, depth: 0.42, width: 0.172 },
  '悬挂毛球玩具': { nx: 0.462, depth: 0.39, width: 0.100 },
  '盆栽猫草': { nx: 0.785, depth: 0.41, width: 0.092 },
  '滚动毛线球与玩具鼠': { nx: 0.231, depth: 0.92, width: 0.087 },
  '趣味穿行猫隧道': { nx: 0.600, depth: 0.80, width: 0.170 },
  '剑麻猫抓柱': { nx: 0.880, depth: 0.82, width: 0.086 },
  // 3F 休息层：夜灯与右前睡篮横向错开，露出灯脚。
  '编织壁挂饰': { nx: 0.300, depth: 0.30, width: 0.115 },
  '云朵毛绒地毯': { nx: 0.580, depth: 0.84, width: 0.170 },
  '猫头保暖睡窝': { nx: 0.423, depth: 0.41, width: 0.140 },
  '编织猫吊床': { nx: 0.670, depth: 0.21, width: 0.168 },
  '蘑菇小夜灯': { nx: 0.743, depth: 0.45, width: 0.087 },
  '甜甜圈毛绒猫窝': { nx: 0.232, depth: 0.76, width: 0.148 },
  '藤编睡眠篮与软枕': { nx: 0.862, depth: 0.89, width: 0.135 },
  // 4F 观景层：花架和藤蔓靠左，右前茶盘与茶几共用落地点。
  '复古挂式马灯': { nx: 0.500, depth: 0.13, width: 0.054 },
  '阶梯多层花架': { nx: 0.185, depth: 0.65, width: 0.150 },
  '观景软榻卧椅': { nx: 0.460, depth: 0.43, width: 0.209 },
  '观星黄铜望远镜': { nx: 0.630, depth: 0.47, width: 0.114 },
  '悬挂藤蔓与盆栽': { nx: 0.307, depth: 0.51, width: 0.088 },
  '树桩茶几与坐垫': { nx: 0.821, depth: 0.82, width: 0.192 },
  '下午茶点心盘': { nx: 0.821, depth: 0.82, width: 0.092 }
}

export interface PlacedFurniture {
  item: RoomItem
  x: number
  y: number
  w: number
  h: number
  footY: number
  groundY: number
  sortY: number
  support: 'floor' | 'rug' | 'wall' | 'beam' | 'table'
  /** 单层房间的地板坐标与互动站位。全景使用独立的微缩布局。 */
  iso?: RoomPlacement
  /** 地毯和壁饰的透视四角，同时限定显示与触摸范围。 */
  quad?: Point[]
}

// 单层先在寻路地板上摆放，再由环视镜头投影。全景仍按树屋正立面布局。
export function placeFurniture(
  decor: Save['room'],
  floorIndex: number,
  roomW: number,
  h: number,
  floor: number,
  bottom: number,
  mode: LayoutViewMode = 'room'
): PlacedFurniture[] {
  if (mode === 'room') {
    const fIdx = Math.max(0, Math.min(3, floorIndex))
    const box = dioramaRect(roomW, h)
    const spec = ISO_FLOOR_SPECS[fIdx]
    const result: PlacedFurniture[] = []
    for (const item of roomItems) {
      if (item.floor !== fIdx || decor[item.slot] !== item.name) continue
      const iso = ROOM_PLACEMENTS[item.name]
      if (!iso) continue
      const size = roomArtSize(item.name)
      const pt = isoToWorld(spec.diamond, iso.u, iso.v, box.w, box.h)
      const groundY = box.y + pt.y
      // 收起茶几后点心盘恢复落地占位，不能继续悬空或遗漏避障。
      const support = iso.support === 'table' && decor.table !== '树桩茶几与坐垫' ? 'floor' : iso.support
      result.push({ item, x: box.x + pt.x, y: groundY, w: iso.width, h: iso.width * size.h / size.w,
        footY: groundY, groundY, sortY: groundY, support, iso })
    }
    return result
  }

  const table = overviewPlacements
  const result: PlacedFurniture[] = []
  for (const item of roomItems) {
    if (item.floor !== floorIndex || decor[item.slot] !== item.name) continue
    const p = table[item.name]
    const size = roomArtSize(item.name)
    const groundY = floor + (bottom - floor) * p.depth
    const w = p.width * roomW
    const height = w * size.h / size.w
    let x = roomW * p.nx, footY = groundY, sortY = groundY
    let support: PlacedFurniture['support'] = 'floor'
    if (item.slot === 'wallArt' || item.name === '复古挂式马灯') {
      support = item.slot === 'wallArt' ? 'wall' : 'beam'
      footY = h * p.depth + height / 2
      sortY = floor - 2
    } else if (item.name === '编织猫吊床') {
      support = 'beam'
      footY = groundY - h * 0.15
    } else if (item.slot === 'rug') {
      support = 'rug'
      sortY = floor - 1
    } else if (item.name === '下午茶点心盘') {
      const teaTable = result.find(f => f.item.slot === 'table')
      if (teaTable) {
        support = 'table'
        x = teaTable.x
        footY = teaTable.y - teaTable.h / 2 + teaTable.h * (71 - 39) / (141 - 39)
        sortY = teaTable.sortY + 0.5
      }
    }
    result.push({ item, x, y: footY - height / 2, w, h: height, footY, groundY, sortY, support })
  }
  return result.sort((a, b) => a.sortY - b.sortY)
}
