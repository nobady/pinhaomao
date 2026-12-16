import { afterEach, expect, it, vi } from 'vitest'
import { newCat } from '../src/core/catCare'
import { newSave } from '../src/core/storage'
import type { Point, Save } from '../src/core/types'
import { roomItems } from '../src/data/cats'
import { CatHomeScene, clearTreehouseAssets, setTreehouseAsset, TREEHOUSE_ASSETS, type TreehouseAsset } from '../src/render/catHomeScene'
import { CatRoam } from '../src/render/catRoam'
import { CatTowerRoam } from '../src/render/catTowerRoam'
import { dioramaRect, ISO_FLOOR_SPECS, isoBoundsAtDepth, isoToWorld, planIsoPath, roomStageWidth, wideRoomRect, worldToIso } from '../src/render/isoDiorama'
import * as catArt from '../src/render/catArt'
import { drawRibbonToast, drawSpeechBubble, drawStatPopBubble } from '../src/render/catBubbles'
import * as art from '../src/render/roomArt'

const h = 844
const bounds = { x: -20, y: -50, w: 430, h: 944 }
const cat = newCat('silver', '汤圆', 0)
const roomIds: readonly TreehouseAsset[] = ['room-1f', 'room-2f', 'room-3f', 'room-4f']
const roomImage = { width: 960, height: 1280, naturalWidth: 960, naturalHeight: 1280 } as HTMLImageElement
const narrowRoomImage = { width: 720, height: 1280, naturalWidth: 720, naturalHeight: 1280 } as HTMLImageElement

afterEach(() => {
  clearTreehouseAssets()
  art.clearFurnitureAtlas()
  art.clearIsoFurnitureAtlas()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

function room(decor: Save['room'] = {}, floor = 0) {
  const save = newSave()
  save.cats = [cat]
  save.tutorials.homeGuideDone = true
  save.floorRooms[floor] = decor
  const scene = new CatHomeScene(save, 0)
  scene.enterFloor(floor, 0)
  return scene
}

function canvas() {
  type Project = (x: number, y: number) => Point
  let project: Project = (x, y) => ({ x, y })
  const stack: Project[] = []
  const noop = () => {}
  const drawCalls: Array<{ img: HTMLImageElement; args: number[]; box: { x0: number; y0: number; x1: number; y1: number } }> = []
  const commands = {
    save() { stack.push(project) },
    restore() { project = stack.pop()! },
    translate(dx: number, dy: number) {
      const prev = project
      project = (x, y) => prev(x + dx, y + dy)
    },
    scale(sx: number, sy: number) {
      const prev = project
      project = (x, y) => prev(x * sx, y * sy)
    },
    rotate(a: number) {
      const prev = project
      project = (x, y) => prev(x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a))
    },
    drawImage: vi.fn((img: HTMLImageElement, ...args: number[]) => {
      const [dx, dy, dw, dh] = args.length >= 8 ? args.slice(4, 8) : args.slice(0, 4)
      const p0 = project(dx, dy)
      const p1 = project(dx + dw, dy + dh)
      drawCalls.push({
        img,
        args,
        box: {
          x0: Math.min(p0.x, p1.x),
          y0: Math.min(p0.y, p1.y),
          x1: Math.max(p0.x, p1.x),
          y1: Math.max(p0.y, p1.y)
        }
      })
    }),
    createLinearGradient: () => ({ addColorStop: noop }),
    createRadialGradient: () => ({ addColorStop: noop })
  }
  const ctx = new Proxy(commands, {
    get: (target, key) => Reflect.get(target, key) ?? noop
  }) as unknown as CanvasRenderingContext2D
  return { ctx, commands, drawCalls }
}

it('TREEHOUSE_ASSETS 完整声明四层固定 45° 空房盒景、全景树屋与吊篮资源', () => {
  expect(TREEHOUSE_ASSETS.map(a => a.id).sort()).toEqual([
    'basket-back', 'basket-front', 'house-bg', 'room-1f', 'room-2f', 'room-3f', 'room-4f'
  ])
})

it.each([600, 844])('高度 %i，四层全部 28 件家具精准落在固定 45° 盒景内并具备独立互动动作', height => {
  for (let floor = 0; floor < 4; floor++) {
    setTreehouseAsset(roomIds[floor], roomImage)
    const pieces = roomItems.filter(item => item.floor === floor)
    const decor = Object.fromEntries(pieces.map(item => [item.slot, item.name]))
    const scene = room(decor, floor)
    const box = dioramaRect(scene.roomWidth(height), height)
    const wide = wideRoomRect(scene.roomWidth(height), height)
    const spec = ISO_FLOOR_SPECS[floor]
    const frames = pieces.map(item => scene.slotGeometry(item.slot, height)!)
    expect(frames).toHaveLength(7)
    for (const f of frames) {
      expect(f.iso, f.item.name).toBeDefined()
      expect(f.w).toBeGreaterThan(20)
      expect(f.h).toBeGreaterThan(20)
      expect(f.x - f.w / 2).toBeGreaterThanOrEqual(wide.x - 2)
      expect(f.x + f.w / 2).toBeLessThanOrEqual(wide.x + wide.w + 2)
      const foot = isoToWorld(spec.diamond, f.iso!.u, f.iso!.v, box.w, box.h)
      expect(f.groundY, f.item.name).toBeCloseTo(box.y + foot.y, 4)
      if (f.support === 'wall' || f.support === 'beam') {
        expect(f.sortY).toBeLessThan(f.floor)
      } else if (f.support === 'rug') {
        expect(f.sortY).toBeLessThan(f.floor)
      } else if (f.support === 'floor') {
        expect(f.sortY).toBe(f.groundY)
      }
      expect(scene.callCatToSpot(cat.id, f.item.name, height, 0)?.preferPose).toBe(f.item.pose)
    }
  }
})

it.each([600, 844])('高度 %i，4F 下午茶点心盘随树桩茶几升降且不悬空', height => {
  const decor: Save['room'] = { play: '下午茶点心盘' }
  const scene = room(decor, 3)
  const ground = scene.slotGeometry('play', height)!
  decor.table = '树桩茶几与坐垫'
  const tray = scene.slotGeometry('play', height)!
  const table = scene.slotGeometry('table', height)!
  expect(Math.abs(tray.x - table.x)).toBeLessThan(table.w * 0.25)
  expect(tray.y).toBeLessThan(ground.y)
  expect(tray.sortY).toBeGreaterThan(table.sortY)

  const draw = vi.spyOn(art, 'roomArt')
  scene.draw(canvas().ctx, height, { x: 0, y: 0, w: 390, h: height }, 0)
  expect(draw.mock.calls.map(c => c[1])).toEqual(['树桩茶几与坐垫', '下午茶点心盘'])

  delete decor.table
  const returned = scene.slotGeometry('play', height)!
  expect(returned.y).toBeCloseTo(ground.y, 4)
  expect(returned.support).toBe('floor')
})

it('固定 45° 方案 2A 按屏高 Cover 宽幅平移：roomScrollX 在 [0, maxScrollX] 平滑移动，28 件家具世界坐标 100% 焊死零漂移', () => {
  const expectedRoomW = roomStageWidth(h)
  const expectedMax = expectedRoomW - 390
  const expectedCenter = Math.round(expectedMax * 0.5)
  for (let floor = 0; floor < 4; floor++) {
    setTreehouseAsset(roomIds[floor], roomImage)
    const pieces = roomItems.filter(item => item.floor === floor)
    const decor = Object.fromEntries(pieces.map(item => [item.slot, item.name]))
    const scene = room(decor, floor)
    expect(scene.roomWidth(h)).toBe(expectedRoomW)
    expect(scene.maxRoomScrollX(h)).toBe(expectedMax)

    const before = pieces.map(p => {
      const g = scene.slotGeometry(p.slot, h)!
      return { name: p.name, x: g.x, y: g.y, w: g.w, h: g.h }
    })

    // 首次绘制进入默认居中位 roomScrollX = expectedCenter
    const isoSpy = vi.spyOn(art, 'drawIsoFurniture')
    const isoAtlas = { width: 830, height: 160, naturalWidth: 830, naturalHeight: 160 } as HTMLImageElement
    art.setIsoFurnitureAtlas(isoAtlas, `iso${floor + 1}f` as 'iso1f' | 'iso2f' | 'iso3f' | 'iso4f')
    scene.draw(canvas().ctx, h, bounds, 0)
    expect(scene.roomScrollX).toBe(expectedCenter)
    expect(scene.roomScrollY).toBe(0)
    expect(scene.roomZoom).toBe(1)
    const centerDraws = isoSpy.mock.calls.map(([, name, x, y, w, bh]) => ({ name, x, y, w, h: bh }))

    // 向右拖动、尝试竖向位移与缩放、惯性滑动：仅 roomScrollX 在 [0, expectedMax] 变化，严禁俯仰/缩放
    scene.scrollRoomBy(40, h, -180)
    expect(scene.roomScrollX).toBe(expectedCenter + 40)
    expect(scene.roomScrollY).toBe(0)
    scene.setRoomZoom(1.4, h)
    expect(scene.roomZoom).toBe(1)
    scene.flingRoom(900, -400)
    let t = Date.now()
    for (let i = 0; i < 12; i++) {
      t += 32
      scene.stepScroll(t, h)
    }
    expect(scene.roomScrollX).toBeGreaterThan(expectedCenter + 40)
    expect(scene.roomScrollX).toBeLessThanOrEqual(expectedMax)
    expect(scene.roomScrollY).toBe(0)

    isoSpy.mockClear()
    scene.scrollRoomBy(-(expectedMax + 100), h, 220)
    expect(scene.roomScrollX).toBe(0)
    expect(scene.roomScrollY).toBe(0)
    scene.draw(canvas().ctx, h, bounds, 2400)
    const leftDraws = isoSpy.mock.calls.map(([, name, x, y, w, bh]) => ({ name, x, y, w, h: bh }))

    const after = pieces.map(p => {
      const g = scene.slotGeometry(p.slot, h)!
      return { name: p.name, x: g.x, y: g.y, w: g.w, h: g.h }
    })
    expect(after).toEqual(before)
    expect(centerDraws).toHaveLength(7)
    expect(leftDraws).toEqual(centerDraws)
  }
})

it('方案 2A：960×1280 宽幅原画按屏高 Cover 铺满整屏与安全区，彻底消除全面屏上下 V 字镜像假地板', () => {
  setTreehouseAsset('room-1f', roomImage)
  const scene = room({}, 0)
  const roomW = roomStageWidth(h)
  const maxScroll = roomW - 390
  const centerScroll = Math.round(maxScroll * 0.5)
  const expectedWide = wideRoomRect(roomW, h)
  expect(expectedWide).toEqual({ x: 0, y: -48, w: roomW, h: h + 96 })

  // 1) 四种代表屏高（含 390×600 矮屏）标准安全区 [-44..h+44] 内完全由原画直接覆盖，零上下镜像折返条！
  for (const height of [600, 844, 880, 900]) {
    const rw = roomStageWidth(height)
    const wide = wideRoomRect(rw, height)
    const phoneBounds = { x: 0, y: -44, w: 390, h: height + 88 }
    const s = room({}, 0)
    const cPhone = canvas()
    s.draw(cPhone.ctx, height, phoneBounds, 0)
    const phoneDraws = cPhone.drawCalls.filter(call => call.img === roomImage)
    expect(phoneDraws, `390×${height} 应仅 1 次原画绘制，零上下镜像`).toHaveLength(1)
    expect(phoneDraws[0].args, `390×${height} wideRect`).toEqual([wide.x, wide.y, wide.w, wide.h])
  }

  // 2) 滚至最左（0）与最右（maxScroll），即便超大安全区 bounds=(-20,-50,430,944) 也 100% 覆盖无黑边
  for (const scrollX of [0, maxScroll]) {
    scene.scrollRoomBy(scrollX - scene.roomScrollX, h)
    const c = canvas()
    scene.draw(c.ctx, h, bounds, 0)
    const draws = c.drawCalls.filter(call => call.img === roomImage)
    expect(Math.min(...draws.map(d => d.box.x0))).toBeLessThanOrEqual(bounds.x + 1e-4)
    expect(Math.max(...draws.map(d => d.box.x1))).toBeGreaterThanOrEqual(bounds.x + bounds.w - 1e-4)
    expect(Math.min(...draws.map(d => d.box.y0))).toBeLessThanOrEqual(bounds.y + 1e-4)
    expect(Math.max(...draws.map(d => d.box.y1))).toBeGreaterThanOrEqual(bounds.y + bounds.h - 1e-4)
  }

  // 3) 兼容旧 720×1280 窄图：绘制在中央 dioramaRect 并自动补齐安全区镜像
  setTreehouseAsset('room-1f', narrowRoomImage)
  scene.scrollRoomBy(centerScroll - scene.roomScrollX, h)
  const cNarrow = canvas()
  scene.draw(cNarrow.ctx, h, bounds, 0)
  const narrowDraws = cNarrow.drawCalls.filter(call => call.img === narrowRoomImage)
  const expectedCore = dioramaRect(roomW, h)
  expect(narrowDraws.find(d => d.args.length === 4)?.args).toEqual([expectedCore.x, expectedCore.y, expectedCore.w, expectedCore.h])
})

it('占位假图不会替代真实 720×1280 盒景原画，且同光源分层家具图集优先绘制', () => {
  const placeholder = { width: 540, height: 960 } as HTMLImageElement
  setTreehouseAsset('room-1f', placeholder)
  const litterItem = roomItems.find(item => item.name === '猫耳造型猫砂盆')!
  const scene = room({ [litterItem.slot]: litterItem.name }, 0)
  const c1 = canvas()
  scene.draw(c1.ctx, h, bounds, 0)
  expect(c1.drawCalls.some(d => d.img === placeholder)).toBe(false)

  const isoAtlas = { width: 827, height: 160, naturalWidth: 827, naturalHeight: 160 } as HTMLImageElement
  art.setIsoFurnitureAtlas(isoAtlas, 'iso1f')
  const fallbackSpy = vi.spyOn(art, 'roomArt')
  const c2 = canvas()
  scene.draw(c2.ctx, h, bounds, 0)
  expect(c2.drawCalls.some(d => d.img === isoAtlas)).toBe(true)
  expect(fallbackSpy).not.toHaveBeenCalled()
})

it('左/中/右三种平移位置下，点击静态家具与 4F 观景窗均可精确反解世界坐标命中', () => {
  setTreehouseAsset('room-4f', roomImage)
  const pieces = roomItems.filter(item => item.floor === 3)
  const decor = Object.fromEntries(pieces.map(item => [item.slot, item.name]))
  const scene = room(decor, 3)
  scene.callCatToSpot(cat.id, '阶梯多层花架', h, 0)
  scene.draw(canvas().ctx, h, bounds, 4000)

  const roomW = roomStageWidth(h)
  const maxScroll = roomW - 390
  const centerScroll = Math.round(maxScroll * 0.5)
  const core = dioramaRect(roomW, h)
  const telescope = scene.slotGeometry('lamp', h)!
  const winWorld = { x: core.x + core.w * 0.372, y: core.y + core.h * 0.558 }
  const stumpRimWorld = { x: core.x + core.w * 0.855, y: core.y + core.h * 0.805 }

  for (const scrollX of [0, centerScroll, maxScroll]) {
    scene.scrollRoomBy(scrollX - scene.roomScrollX, h)
    scene.draw(canvas().ctx, h, bounds, 4000)
    const pt = scene.worldToScreen(telescope.x, telescope.y, h)
    if (pt.x > 66 && pt.x < 322) {
      expect(scene.actionAt(pt, h, 4000), `scrollX=${scrollX}`).toBe('spot-' + telescope.item.name)
    }
    const winPt = scene.worldToScreen(winWorld.x, winWorld.y, h)
    if (winPt.x > 66 && winPt.x < 322) {
      expect(scene.actionAt(winPt, h, 4000), `window scrollX=${scrollX}`).toBe('spot-window')
    }
    const stumpPt = scene.worldToScreen(stumpRimWorld.x, stumpRimWorld.y, h)
    if (stumpPt.x > 66 && stumpPt.x < 322) {
      expect(scene.actionAt(stumpPt, h, 4000), `table scrollX=${scrollX}`).toBe('spot-树桩茶几与坐垫')
    }
  }

  // 即使模拟拖动，也不出现旋转回正按钮
  scene.scrollRoomBy(180, h, 80)
  expect(scene.actionAt({ x: 352, y: 201 }, h, 100)).not.toBe('reset-orbit')
})

it('惯性滚动中聚焦猫咪，平滑回中并使聚焦猫稳稳停在屏幕 x=195', () => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date(2026, 5, 1, 12))
  setTreehouseAsset('room-1f', roomImage)
  const scene = room({}, 0)
  const cats = vi.spyOn(catArt, 'drawCat')
  const expectedCenter = Math.round((roomStageWidth(h) - 390) * 0.5)
  scene.draw(canvas().ctx, h, bounds, 0)
  scene.scrollRoomBy(80, h)
  scene.flingRoom(900)
  expect(scene.roomScrollX).toBe(expectedCenter + 80)

  scene.focusCat(cat.id, h, 1000)
  for (let t = 1000; t <= 1400; t += 32) {
    scene.stepScroll(t, h)
  }
  expect(scene.roomScrollX).toBe(expectedCenter)
  cats.mockClear()
  scene.draw(canvas().ctx, h, bounds, 1400)
  expect(cats.mock.calls[0][3]).toBeCloseTo(195, 0)
})

it('猫咪在 45° 菱形地板内自由漫步与跨层全景树屋巡逻保持稳定', () => {
  const roam = new CatRoam(0, 0)
  const stage = { floorTop: 460, floorBottom: 680, spots: [], minX: 80, maxX: 310 }
  for (let t = 0; t <= 5000; t += 250) {
    const p = roam.pose(t, cat, false, stage)
    expect(p.x).toBeGreaterThanOrEqual(79)
    expect(p.x).toBeLessThanOrEqual(311)
  }

  const tower = new CatTowerRoam(0, 0, 0, cat.id)
  const tp = tower.pose(1200, 4, false)
  expect(tp.floor).toBeGreaterThanOrEqual(0)
  expect(tp.floor).toBeLessThan(4)
})

it('满摆时透明像素不抢占点击：390×844 下 4F 观景窗/茶几桌沿与 1F 猫砂盆精准命中', () => {
  const roomW = roomStageWidth(h)
  const maxScroll = roomW - 390
  const centerScroll = Math.round(maxScroll * 0.5)
  const core = dioramaRect(roomW, h)

  // 4F 满摆
  setTreehouseAsset('room-4f', roomImage)
  const pieces4f = roomItems.filter(item => item.floor === 3)
  const decor4f = Object.fromEntries(pieces4f.map(item => [item.slot, item.name]))
  const scene4f = room(decor4f, 3)
  scene4f.callCatToSpot(cat.id, '阶梯多层花架', h, 0)
  scene4f.draw(canvas().ctx, h, bounds, 4000)

  const winPt = scene4f.worldToScreen(core.x + core.w * 0.372, core.y + core.h * 0.558, h)
  expect(scene4f.actionAt(winPt, h, 4000)).toBe('spot-window')
  // 树桩茶几右缘靠右，先右滑到可见安全区内验证透明点心盘角落不抢占茶几点击
  scene4f.scrollRoomBy(maxScroll - scene4f.roomScrollX, h)
  scene4f.draw(canvas().ctx, h, bounds, 4000)
  const stumpPt = scene4f.worldToScreen(core.x + core.w * 0.855, core.y + core.h * 0.805, h)
  expect(scene4f.actionAt(stumpPt, h, 4000)).toBe('spot-树桩茶几与坐垫')

  // 1F 满摆（左/中/右三种平移位置下 24×24 掩码均精准命中猫砂盆）
  setTreehouseAsset('room-1f', roomImage)
  const pieces1f = roomItems.filter(item => item.floor === 0)
  const decor1f = Object.fromEntries(pieces1f.map(item => [item.slot, item.name]))
  const scene1f = room(decor1f, 0)
  scene1f.callCatToSpot(cat.id, '进门爪印垫', h, 0)
  scene1f.scrollRoomBy(0, h)
  const litterEdgeWorld = { x: core.x + core.w * 0.684, y: core.y + core.h * 0.587 }
  for (const scrollX of [0, centerScroll, maxScroll]) {
    scene1f.scrollRoomBy(scrollX - scene1f.roomScrollX, h)
    scene1f.draw(canvas().ctx, h, bounds, 4000)
    const pt = scene1f.worldToScreen(litterEdgeWorld.x, litterEdgeWorld.y, h)
    if (pt.x > 66 && pt.x < 322) {
      expect(scene1f.actionAt(pt, h, 4000), `1F scrollX=${scrollX}`).toBe('spot-猫耳造型猫砂盆')
    }
  }
})

it('4F 单摆下午茶点心盘时 floorMap 生成 0.115 避障且 CatRoam 实际漫步全程不进入 0.09 半径区，合摆茶几时不重复', () => {
  const decor: Save['room'] = { play: '下午茶点心盘' }
  const scene = room(decor, 3)
  const soloMap = scene.roomFloorMap(h)
  const trayObs = soloMap.obstacles.find(o => o.name === '下午茶点心盘')
  expect(trayObs).toBeDefined()
  expect(trayObs!.radius).toBeGreaterThanOrEqual(0.115)
  expect(soloMap.key).toContain('下午茶点心盘')

  // 1) 等距规划校验：起点到终点直穿茶盘中心 (u=0.9397, v=0.5551) 时，planIsoPath 须绕行而非直穿
  const from = { u: 0.90, v: 0.40 }
  const to = { u: 0.90, v: 0.72 }
  const route = planIsoPath(from, to, soloMap.obstacles)
  expect(route.length).toBeGreaterThan(1)
  const waypoints = [from, ...route]
  for (let i = 1; i < waypoints.length; i++) {
    const a = waypoints[i - 1], b = waypoints[i]
    const du = b.u - a.u, dv = b.v - a.v
    const len2 = du * du + dv * dv || 1
    const t = Math.max(0, Math.min(1, ((trayObs!.u - a.u) * du + (trayObs!.v - a.v) * dv) / len2))
    const dist = Math.hypot(a.u + du * t - trayObs!.u, a.v + dv * t - trayObs!.v)
    expect(dist).toBeGreaterThanOrEqual(trayObs!.radius - 1e-6)
  }

  // 2) 实际 CatRoam 漫步轨迹校验：沿贴近茶盘的对角路线全程采样，世界坐标反解 (u, v) 均严格 >= 0.09
  const box = soloMap.box
  const floorTop = Math.round(box.y + soloMap.diamond.top.y * box.h + (soloMap.diamond.bottom.y - soloMap.diamond.top.y) * box.h * 0.14)
  const floorBottom = Math.round(box.y + soloMap.diamond.bottom.y * box.h - (soloMap.diamond.bottom.y - soloMap.diamond.top.y) * box.h * 0.10)
  const span = Math.max(40, floorBottom - floorTop)
  const roamStage = {
    floorTop,
    floorBottom,
    spots: [],
    floorMap: soloMap,
    minX: box.x + 24,
    maxX: box.x + box.w - 24
  }
  const roam = new CatRoam(0, 0)
  // 模拟从左下方走到右上方（经过茶盘附近的典型路径），验证 100% 采样点距离茶盘 >= 0.09
  const startPt = { x: box.x + 205, y: 675 }
  const targetSpot = {
    id: 'probe', kind: 'play' as const, x: box.x + 305, y: 570,
    scale: 0.52, preferPose: 'play' as const, approach: 'walk' as const
  }
  roam.placeAt(startPt.x, (startPt.y - floorTop) / span, roamStage, 0, 0)
  roam.goToSpot(targetSpot, roamStage, 0)
  let minIsoDist = Infinity
  for (let ms = 0; ms <= 2000; ms += 4) {
    const p = roam.pose(ms, cat, false, roamStage)
    const uv = worldToIso(soloMap.diamond, p.x - box.x, p.y - box.y, box.w, box.h)
    minIsoDist = Math.min(minIsoDist, Math.hypot(uv.u - trayObs!.u, uv.v - trayObs!.v))
  }
  expect(minIsoDist).toBeGreaterThanOrEqual(0.09)

  // 合摆树桩茶几后，茶盘位于桌面（support === 'table'），不重复生成地面障碍
  decor.table = '树桩茶几与坐垫'
  const stackedMap = scene.roomFloorMap(h)
  expect(stackedMap.obstacles.some(o => o.name === '下午茶点心盘')).toBe(false)
  expect(stackedMap.obstacles.some(o => o.name === '树桩茶几与坐垫')).toBe(true)
})

it('回归：4F 单摆下午茶点心盘在固定随机序列与三种屏高下，10000ms 全程采样均严格 >= 0.09', () => {
  const randomSeq = [0.9, 0.97337, 0.42, 0.69, 0.48901, 0.97575, 0.23]
  for (const height of [600, 844, 900]) {
    let idx = 0
    const randSpy = vi.spyOn(Math, 'random').mockImplementation(() => randomSeq[idx++ % randomSeq.length])
    try {
      const scene = room({ play: '下午茶点心盘' }, 3)
      const soloMap = scene.roomFloorMap(height)
      const trayObs = soloMap.obstacles.find(o => o.name === '下午茶点心盘')
      expect(trayObs, `h=${height} tray obstacle`).toBeDefined()
      const box = soloMap.box
      const floor = Math.round(box.y + soloMap.diamond.top.y * box.h)
      const bottom = Math.round(box.y + soloMap.diamond.bottom.y * box.h)
      const floorSpan = Math.max(80, bottom - floor)
      const floorTop = floor + Math.round(floorSpan * 0.14)
      const floorBottom = Math.max(floorTop + 44, bottom - Math.round(floorSpan * 0.10))
      const mid = isoBoundsAtDepth(soloMap.diamond, 0.5, box.w, box.h, 0.14)
      const roamStage = {
        floorTop,
        floorBottom,
        spots: [],
        floorMap: soloMap,
        minX: box.x + mid.minX,
        maxX: box.x + mid.maxX,
        xBoundsAtDepth: (depth: number) => {
          const y = floorTop + (floorBottom - floorTop) * depth
          const d = (y - floor) / (bottom - floor)
          const b = isoBoundsAtDepth(soloMap.diamond, d, box.w, box.h, 0.07)
          return { minX: box.x + b.minX, maxX: box.x + b.maxX }
        }
      }
      const roam = new CatRoam(0, 0)
      let minIsoDist = Infinity
      for (let ms = 0; ms <= 10000; ms += 16) {
        const p = roam.pose(ms, cat, false, roamStage)
        const uv = worldToIso(soloMap.diamond, p.x - box.x, p.y - box.y, box.w, box.h)
        minIsoDist = Math.min(minIsoDist, Math.hypot(uv.u - trayObs!.u, uv.v - trayObs!.v))
      }
      expect(minIsoDist, `390×${height} minIsoDist`).toBeGreaterThanOrEqual(0.09)
    } finally {
      randSpy.mockRestore()
    }
  }
})

it('方案 1A：cathome 分包加载中时，全景页显示温馨绘本加载卡片且不绘制裸露棕底爪印占位方块', () => {
  const save = newSave()
  save.cats = [cat]
  save.tutorials.homeGuideDone = true
  const scene = new CatHomeScene(save, 0)
  scene.catHomeLoading = true
  const texts: string[] = []
  const fallbackSpy = vi.spyOn(art, 'roomArt')
  const noop = () => {}
  const ctx = new Proxy({
    fillText(s: string) { texts.push(s) },
    measureText: (s: string) => ({ width: s.length * 10 }),
    createLinearGradient: () => ({ addColorStop: noop }),
    createRadialGradient: () => ({ addColorStop: noop })
  }, {
    get(target, key) { return Reflect.get(target, key) ?? noop }
  }) as unknown as CanvasRenderingContext2D

  scene.draw(ctx, h, bounds, 500)
  expect(texts.some(t => t.startsWith('正在布置温馨猫屋'))).toBe(true)
  expect(fallbackSpy).not.toHaveBeenCalled()

  // 边界回归：当树屋底图先于家具图集解码完成（catHomeLoading 仍为 true），绝不闪现 28 个棕色爪印占位块！
  setTreehouseAsset('house-bg', { width: 1080, height: 1920, naturalWidth: 1080, naturalHeight: 1920 } as HTMLImageElement)
  scene.draw(ctx, h, bounds, 800)
  expect(fallbackSpy).not.toHaveBeenCalled()
})

it('抖音真机 Helium Canvas 气泡不透明回归：渐变填充前必须先执行纯色不透明 hex 底填充', () => {
  const check = (label: string, drawFn: (ctx: CanvasRenderingContext2D) => void) => {
    const fills: string[] = []
    let currentFill: unknown = '#000000'
    const noop = () => {}
    const ctx = new Proxy({
      get fillStyle() { return currentFill },
      set fillStyle(v: unknown) { currentFill = v },
      fill() {
        if (typeof currentFill === 'string') fills.push(currentFill)
        else fills.push('GRADIENT')
      },
      measureText: (s: string) => ({ width: s.length * 12 }),
      createLinearGradient: () => ({ addColorStop: noop }),
      createRadialGradient: () => ({ addColorStop: noop })
    }, {
      get(target, key) {
        if (key in target) return Reflect.get(target, key)
        return noop
      },
      set(target, key, value) {
        if (key in target) { Reflect.set(target, key, value); return true }
        return true
      }
    }) as unknown as CanvasRenderingContext2D
    drawFn(ctx)
    const gradIdx = fills.indexOf('GRADIENT')
    expect(gradIdx, `${label} 应包含渐变填充`).toBeGreaterThan(0)
    const prev = fills[gradIdx - 1]
    expect(prev, `${label} 渐变前须先用不透明 #hex 铺底重置 Helium 透明度`).toMatch(/^#[0-9A-Fa-f]{6}$/)
  }

  check('drawSpeechBubble', ctx => drawSpeechBubble(ctx, { cx: 195, bottomY: 360, text: '呼噜呼噜真舒服～', mood: 'happy', now: 1000, ageMs: 300, tailTargetX: 195 }))
  check('drawRibbonToast', ctx => drawRibbonToast(ctx, 195, 104, '已请汤圆去垫子上踩奶～', 214, 1000, 300))
  check('drawStatPopBubble', ctx => drawStatPopBubble(ctx, 195, 340, '心情 +15', 300))
})

it('1F 进门爪印垫/储物木箱/猫碗与罐头组落位不被旧对称扫描线向内挤偏', () => {
  setTreehouseAsset('room-1f', roomImage)
  const pieces = roomItems.filter(item => item.floor === 0)
  const decor = Object.fromEntries(pieces.map(item => [item.slot, item.name]))
  const scene = room(decor, 0)
  const mat = scene.slotGeometry('rug', h)!
  const cats = vi.spyOn(catArt, 'drawCat')

  scene.callCatToSpot(cat.id, '进门爪印垫', h, 0)
  for (let t = 60; t <= 2400; t += 60) {
    scene.draw(canvas().ctx, h, bounds, t)
  }
  cats.mockClear()
  scene.draw(canvas().ctx, h, bounds, 2460)
  const matScreen = scene.worldToScreen(mat.x, mat.y, h)
  // 爪印垫位于宽幅左翼门前，召回后猫咪应稳稳踩在完整垫子中心（x 偏差 <= 4px，绝不被狭框夹偏）
  expect(Math.abs(cats.mock.calls[0][3] - matScreen.x)).toBeLessThanOrEqual(4)
})

it('3F 藤编睡眠篮与 4F 下午茶点心盘互动时，猫咪绝不被篮子/茶几盖住或被底沿裁剪', () => {
  for (const [floor, targetName, furnNames] of [
    [2, '藤编睡眠篮与软枕', ['藤编睡眠篮与软枕']],
    [3, '下午茶点心盘', ['树桩茶几与坐垫', '下午茶点心盘']]
  ] as const) {
    setTreehouseAsset(`room-${floor + 1}f` as TreehouseAsset, roomImage)
    const pieces = roomItems.filter(item => item.floor === floor)
    const decor = Object.fromEntries(pieces.map(item => [item.slot, item.name]))
    const scene = room(decor, floor)
    scene.callCatToSpot(cat.id, targetName, h, 0)
    for (let t = 60; t <= 2400; t += 60) {
      scene.draw(canvas().ctx, h, bounds, t)
    }
    const order: string[] = []
    const isoSpy = vi.spyOn(art, 'drawIsoFurniture').mockImplementation((_c, name) => {
      order.push('furn:' + name)
      return true
    })
    const catSpy = vi.spyOn(catArt, 'drawCat').mockImplementation(() => {
      order.push('cat')
    })
    scene.draw(canvas().ctx, h, bounds, 2460)
    isoSpy.mockRestore()
    catSpy.mockRestore()
    const catIdx = order.indexOf('cat')
    expect(catIdx, `${targetName} 猫咪须绘制`).toBeGreaterThan(-1)
    for (const fn of furnNames) {
      const furnIndices = order.map((v, idx) => (v === 'furn:' + fn ? idx : -1)).filter(idx => idx >= 0)
      expect(furnIndices, `${targetName} 不应对 ${fn} 叠绘底沿覆盖猫咪`).toHaveLength(1)
      expect(catIdx, `${targetName} 猫咪须绘制在 ${fn} 之上`).toBeGreaterThan(furnIndices[0])
    }
  }
})
