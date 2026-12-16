import type { Save } from '../core/types'
import { roomItems, type RoomItem } from '../data/cats'
import { dioramaRect, ISO_FLOOR_SPECS, isoToWorld } from './isoDiorama'
import { ISO_FURNITURE_SLICES, type IsoFurnitureSlice } from './isoFurnitureData'
import { roomArtSize } from './roomArt'

interface Placement {
  nx: number
  depth: number
  width: number
}

export type LayoutViewMode = 'room' | 'overview'

// 全景猫屋微缩布局（2.5D 树屋每层内宽约 2.1:1，无 1F–3F 背窗约束，按示例图 1:1 饱满比例铺满左右空间）
const overviewPlacements: Record<string, Placement> = {
  '进门爪印垫': { nx: 0.255, depth: 0.75, width: 0.108 },
  '猫粮储物货架': { nx: 0.220, depth: 0.34, width: 0.170 },
  '双碗自动饮水台': { nx: 0.410, depth: 0.38, width: 0.150 },
  '猫耳造型猫砂盆': { nx: 0.580, depth: 0.36, width: 0.145 },
  '清洁铲与小扫帚': { nx: 0.704, depth: 0.40, width: 0.085 },
  '储物木箱': { nx: 0.830, depth: 0.45, width: 0.118 },
  '猫碗与罐头组': { nx: 0.440, depth: 0.88, width: 0.140 },
  '壁挂猫跳台': { nx: 0.700, depth: 0.32, width: 0.185 },
  '多层实木猫爬架': { nx: 0.216, depth: 0.42, width: 0.172 },
  '悬挂毛球玩具': { nx: 0.462, depth: 0.39, width: 0.100 },
  '盆栽猫草': { nx: 0.785, depth: 0.41, width: 0.092 },
  '滚动毛线球与玩具鼠': { nx: 0.231, depth: 0.92, width: 0.087 },
  '趣味穿行猫隧道': { nx: 0.600, depth: 0.80, width: 0.170 },
  '剑麻猫抓柱': { nx: 0.880, depth: 0.82, width: 0.086 },
  '编织壁挂饰': { nx: 0.300, depth: 0.30, width: 0.115 },
  '云朵毛绒地毯': { nx: 0.580, depth: 0.84, width: 0.170 },
  '猫头保暖睡窝': { nx: 0.423, depth: 0.41, width: 0.140 },
  '编织猫吊床': { nx: 0.670, depth: 0.21, width: 0.168 },
  '蘑菇小夜灯': { nx: 0.743, depth: 0.45, width: 0.087 },
  '甜甜圈毛绒猫窝': { nx: 0.232, depth: 0.76, width: 0.148 },
  '藤编睡眠篮与软枕': { nx: 0.862, depth: 0.89, width: 0.135 },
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
  /** 固定 45° 等距立体微缩盒景模式携带同光源分层切片与等距网格坐标 */
  iso?: IsoFurnitureSlice
}

// 单层房间走固定 45° 立体微缩盒景同光源精确分层布局（家具 100% 静态贴墙贴地）；全景四层猫屋沿用树屋正立面微缩布局。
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
      const slice = ISO_FURNITURE_SLICES[item.name]
      if (!slice) continue
      const [nx, ny, nw, nh] = slice.dst
      const w = nw * box.w
      const height = nh * box.h
      const x = box.x + (nx + nw * 0.5) * box.w
      let y = box.y + (ny + nh * 0.5) * box.h
      const footWorld = isoToWorld(spec.diamond, slice.u, slice.v, box.w, box.h)
      const groundY = box.y + footWorld.y
      let footY = slice.support === 'wall' || slice.support === 'beam' ? y + height * 0.5 : groundY
      let support: PlacedFurniture['support'] = slice.support
      let sortY = groundY
      if (support === 'wall' || support === 'beam') {
        sortY = floor - 2
      } else if (support === 'rug') {
        sortY = floor - 1
      } else if (item.name === '下午茶点心盘') {
        const teaTable = result.find(f => f.item.slot === 'table')
        if (teaTable) {
          support = 'table'
          sortY = teaTable.sortY + 0.5
          footY = y + height * 0.5
        } else {
          // 未摆树桩茶几时落回地面木地板，绝不悬空
          support = 'floor'
          y += height * 0.72
          footY = groundY
          sortY = groundY
        }
      }
      result.push({ item, x, y, w, h: height, footY, groundY, sortY, support, iso: slice })
    }
    return result.sort((a, b) => a.sortY - b.sortY)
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
