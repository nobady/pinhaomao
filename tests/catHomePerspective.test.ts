import { afterEach, expect, it, vi } from 'vitest'
import { newCat } from '../src/core/catCare'
import { newSave, saveKey } from '../src/core/storage'
import type { Point, Save } from '../src/core/types'
import { roomItems } from '../src/data/cats'
import { GameApp } from '../src/game/gameApp'
import type { Input } from '../src/platform/adapter'
import { CatHomeScene, clearTreehouseAssets, setTreehouseAsset, TREEHOUSE_ASSETS } from '../src/render/catHomeScene'
import { CatRoam, depthScale } from '../src/render/catRoam'
import * as art from '../src/render/roomArt'
import * as catArt from '../src/render/catArt'
import { PlayroomView, highStep, lowStep } from '../src/render/playroom'
import { CatTowerRoam } from '../src/render/catTowerRoam'

const h = 844
const bounds = { x: -20, y: -50, w: 430, h: 944 }
const cat = newCat('silver', '汤圆', 0)

afterEach(() => { clearTreehouseAssets(); art.clearFurnitureAtlas(); vi.useRealTimers(); vi.restoreAllMocks() })

function room(decor: Save['room'] = {}, positions: NonNullable<Save['floorRoomPos']>[number] = {}, floor = 0) {
  const save = newSave()
  save.cats = [cat]
  save.tutorials.homeGuideDone = true
  save.floorRooms[floor] = decor
  save.floorRoomPos = [{}, {}, {}, {}]
  save.floorRoomPos[floor] = positions
  const scene = new CatHomeScene(save, 0)
  scene.enterFloor(floor, 0)
  return scene
}

// 保留真实绘制命令的坐标变换，让断言能在同一屏幕坐标系比对原图、脚底与接触影。
function canvas() {
  type Project = (x: number, y: number) => Point
  let project: Project = (x, y) => ({ x, y })
  type Corner = Point & { radius: number }
  let path: Corner[] = []
  let clips: Corner[][] = []
  const stack: Array<{ project: Project; clips: Corner[][] }> = []
  const noop = () => {}
  const commands = {
    save() { stack.push({ project, clips }) },
    restore() { ({ project, clips } = stack.pop()!) },
    beginPath() { path = [] },
    arcTo(x: number, y: number, _x2: number, _y2: number, radius: number) {
      path.push({ ...project(x, y), radius })
    },
    clip() { clips = [...clips, path] },
    translate(dx: number, dy: number) {
      const prev = project
      project = (x, y) => prev(x + dx, y + dy)
    },
    scale(sx: number, sy: number) {
      const prev = project
      project = (x, y) => prev(x * sx, y * sy)
    },
    transform(a: number, b: number, c: number, d: number, e: number, f: number) {
      // 保留贴图三角形的仿射变换，才能从实际绘制指令还原屋檐接点。
      const prev = project
      project = (x, y) => prev(a * x + c * y + e, b * x + d * y + f)
    },
    rotate(a: number) {
      const prev = project
      project = (x, y) => prev(x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a))
    },
    drawImage: vi.fn((_img: HTMLImageElement, ..._args: number[]) => {}),
    createLinearGradient: () => ({ addColorStop: noop }),
    createRadialGradient: (_x: number, _y: number, _r: number, _cx: number, _cy: number, _radius: number) => ({ addColorStop: noop })
  }
  const ctx = new Proxy(commands, {
    get: (target, key) => Reflect.get(target, key) ?? noop
  }) as unknown as CanvasRenderingContext2D
  return { ctx, commands, clips: () => clips, path: () => path, at: (x: number, y: number) => project(x, y) }
}

const roomImage = { width: 1080, height: 1920 } as HTMLImageElement

it.each([600,844])('高度 %i，四层各七件家具按本层投影落位且均具备独立互动动作', height => {
  for (let floor=0; floor<4; floor++) {
    // 一二楼和三四楼各用一张图集，家具脚点按本层相机核对。
    setTreehouseAsset(floor < 2 ? 'room-surfaces' : 'room-upper-surfaces', roomImage)
    const pieces=roomItems.filter(item=>item.floor===floor)
    const decor=Object.fromEntries(pieces.map(item=>[item.slot,item.name]))
    const scene=room(decor,{},floor)
    const frames=pieces.map(item=>scene.slotGeometry(item.slot,height)!)
    expect(frames).toHaveLength(7)
    for (const f of frames) {
      expect(f.iso, f.item.name).toBeDefined()
      expect(f.w).toBeGreaterThan(20)
      expect(f.h).toBeGreaterThan(20)
      expect(f.x - f.w / 2).toBeGreaterThanOrEqual(-2)
      expect(f.x + f.w / 2).toBeLessThanOrEqual(f.roomW + 2)
      // 四层都在寻路地板上取脚点，再投影到同一个房间。地毯和桌面另有叠放顺序。
      const { u, v } = f.iso!
      expect(Math.min(u, v)).toBeGreaterThanOrEqual(0)
      expect(Math.max(u, v)).toBeLessThanOrEqual(1)
      const foot = new PlayroomView(height, 0, 0, floor).project(u, v)
      expect(f.groundY, f.item.name).toBeCloseTo(foot.y)
      if (f.support !== 'rug' && f.support !== 'table') expect(f.sortY).toBe(f.groundY)
      // 每个实物均有可执行动作，包括地垫、挂灯与墙饰。
      expect(scene.callCatToSpot(cat.id,f.item.name,height,0)?.preferPose).toBe(f.item.pose)
    }
  }
})

it.each([600,844])('高度 %i 搁盘跟随在摆茶几升降，实际绘制在茶几之后',height=>{
  const decor: Save['room']={play:'下午茶点心盘'}
  const scene=room(decor,{},3)
  const ground=scene.slotGeometry('play',height)!
  decor.table='树桩茶几与坐垫'
  const tray=scene.slotGeometry('play',height)!, table=scene.slotGeometry('table',height)!
  expect(Math.abs(tray.x - table.x)).toBeLessThan(table.w * 0.25)
  expect(tray.y).toBeLessThan(ground.y)
  expect(tray.sortY).toBeGreaterThan(table.sortY)
  const draw=vi.spyOn(art,'roomArt')
  scene.draw(canvas().ctx,height,{x:0,y:0,w:390,h:height},0)
  expect(draw.mock.calls.map(c=>c[1])).toEqual(['树桩茶几与坐垫','下午茶点心盘'])
  // 收回茶几后，即使仍然拥有，也必须落回地面原位。
  delete decor.table
  expect(scene.slotGeometry('play',height)).toEqual(ground)
})

it.each([600, 844])('高度 %i，全景猫屋的家具与行走线对齐原画，满装时门垫避开外梯', height => {
  const save = newSave()
  save.cats = [cat]
  save.tutorials.homeGuideDone = true
  save.floorRooms = [0, 1, 2, 3].map(floor => Object.fromEntries(
    roomItems.filter(item => item.floor === floor).map(item => [item.slot, item.name])
  ))
  const house = { width: 720, height: 1280 } as HTMLImageElement
  setTreehouseAsset('house-bg', house)
  const c = canvas()
  const frames = new Map<string, { left: number; right: number; top: number; foot: number }>()
  vi.spyOn(art, 'roomArt').mockImplementation((_ctx, name, x, y, sx, sy = sx) => {
    // 记录经过画布平移的真实精灵边缘，让校验覆盖全景调用处的像素偏移。
    const size = art.roomArtSize(name)
    const a = c.at(x - size.w * sx / 2, y - size.h * sy / 2)
    const b = c.at(x + size.w * sx / 2, y + size.h * sy / 2)
    frames.set(name, { left: a.x, right: b.x, top: a.y, foot: b.y })
  })
  new CatHomeScene(save, 0).draw(c.ctx, height, { x: 0, y: 0, w: 390, h: height }, 0)
  const [, x, y, w, h] = c.commands.drawImage.mock.calls.find(([img]) => img === house)!
  const zones = [[.814,.838,.856], [.671,.692,.708], [.520,.540,.556], [.374,.390,.402]]
  expect(frames.size).toBe(28)
  for (const [floor, [back, walk, bottom]] of zones.entries()) {
    const pieces = roomItems.filter(item => item.floor === floor)
    const boxes = pieces.map(item => frames.get(item.name)!)
    const roomW = w * .536
    expect(new CatTowerRoam(0, floor, 0).pose(0, 4, true).ny).toBe(walk)
    // 任一边回到后墙或缩成小点，都不能满足全景可读性与左右覆盖。
    const centers = boxes.map(b => ((b.left + b.right) / 2 - x - w * .232) / roomW)
    expect(Math.min(...centers)).toBeLessThanOrEqual(.26)
    expect(Math.max(...centers)).toBeGreaterThanOrEqual(.74)
    expect(Math.max(...boxes.map(b => (b.right - b.left) / roomW))).toBeGreaterThanOrEqual(36 / 220)
    for (const [i, item] of pieces.entries()) {
      const box = boxes[i]
      if (item.slot !== 'wallArt' && !['编织猫吊床', '复古挂式马灯', '下午茶点心盘'].includes(item.name)) {
        const depth = ((box.foot - y) / h - back) / (bottom - back)
        expect(depth, item.name).toBeGreaterThanOrEqual(.28)
        expect(depth, item.name).toBeLessThan(1)
        const inset = .15 - .09 * depth
        expect(box.left, item.name).toBeGreaterThan(x + w * .232 + roomW * inset)
        expect(box.right, item.name).toBeLessThan(x + w * .232 + roomW * (1 - inset))
      }
      for (const other of pieces.slice(i + 1)) {
        if (item.slot === 'table' && other.name === '下午茶点心盘') continue
        const b = frames.get(other.name)!
        const overlap = Math.min(box.right - b.left, b.right - box.left, box.foot - b.top, b.foot - box.top)
        expect(overlap, item.name + ' / ' + other.name).toBeLessThanOrEqual(0)
      }
    }
  }
  // 1F 扶手伸入门内，4F 拱窗从原图 y≈328px 开始，两处均须露出完整轮廓。
  expect(frames.get('进门爪印垫')!.left).toBeGreaterThan(x + w * 244 / 720)
  expect(frames.get('复古挂式马灯')!.foot).toBeLessThan(y + h * 328 / 1280)
  const table = frames.get('树桩茶几与坐垫')!, tray = frames.get('下午茶点心盘')!
  expect(tray.left + tray.right).toBeCloseTo(table.left + table.right)
  expect(tray.foot).toBeCloseTo(table.top + (table.foot - table.top) * 32 / 102)
})

it('老存档携带越界或旋转/翻转的 floorRoomPos 时，渲染严格回归固定合理位置且零旋转', () => {
  setTreehouseAsset('room-surfaces', roomImage)
  const decor: Save['room'] = {
    rug: '进门爪印垫',
    play: '猫碗与罐头组',
    cabinet: '猫粮储物货架',
    furniture: '猫耳造型猫砂盆',
    table: '双碗自动饮水台'
  }
  const cleanScene = room(decor, {}, 0)
  const legacyScene = room(decor, {
    rug: { nx: 0.96, ny: 0.12, rot: 90, flip: true },
    play: { nx: 0.04, ny: 0.25, rot: -45, flip: true },
    cabinet: { nx: 0.95, ny: 0.18, rot: 135, flip: true },
    furniture: { nx: 0.05, ny: 0.10, rot: 60 },
    table: { nx: 0.50, ny: 0.92, rot: 180, flip: true }
  }, 0)

  for (const slot of ['rug', 'play', 'cabinet', 'furniture', 'table'] as const) {
    expect(legacyScene.slotGeometry(slot, h)).toEqual(cleanScene.slotGeometry(slot, h))
  }

  // 验证实际绘制传递给 roomArt 的坐标与清洁布局完全一致且无旋转变换
  const drawSpy = vi.spyOn(art, 'roomArt')
  cleanScene.setRoomZoom(1, h)
  legacyScene.setRoomZoom(1, h)
  cleanScene.draw(canvas().ctx, h, bounds, 0)
  const cleanCalls = drawSpy.mock.calls.map(c => [c[1], c[2], c[3], c[4], c[5]])
  drawSpy.mockClear()
  legacyScene.draw(canvas().ctx, h, bounds, 0)
  const legacyCalls = drawSpy.mock.calls.map(c => [c[1], c[2], c[3], c[4], c[5]])
  expect(legacyCalls).toEqual(cleanCalls)
})

it('在房间内长按家具（>= 600ms）并拖动不会进入拖动摆放态，也不修改任何家具坐标', async () => {
  vi.useFakeTimers()
  const save = newSave()
  save.cats = [cat]
  save.selectedCatId = cat.id
  save.completedLevels = [1]
  save.unlockedLevel = 2
  save.tutorials.homeGuideDone = true
  save.inventory = { 猫碗与罐头组: 1, 猫粮储物货架: 1 }
  save.floorRooms[0] = { play: '猫碗与罐头组', cabinet: '猫粮储物货架' }
  const storage = new Map([[saveKey, JSON.stringify(save)]])
  let input!: (event: Input) => void
  let frame!: () => void
  const labels: string[] = []
  const play = vi.fn()
  const ctx = new Proxy({} as CanvasRenderingContext2D, {
    get(_, prop) {
      if (prop === 'setTransform') return () => { labels.length = 0 }
      if (prop === 'fillText') return (s: string) => { labels.push(s) }
      if (prop === 'createLinearGradient' || prop === 'createRadialGradient') return () => ({ addColorStop() {} })
      return () => {}
    }
  })
  new GameApp({
    canvas: { width: 390, height: h, getContext: () => ctx },
    screen: () => ({ width: 390, height: h, dpr: 1, left: 0, top: 0, right: 390, bottom: h }),
    onInput(fn) { input = fn }, frame(fn) { frame = fn }, onShow() {}, onHide() {}, onResize() {},
    read: k => storage.get(k), write(k, v) { storage.set(k, v) },
    loadImage: async path => ({ width: path.includes('/room-') ? 720 : 540, height: path.includes('/room-') ? 1280 : 960 }) as HTMLImageElement,
    play, setMuted() {}, vibrate() {}, unlockAudio() {}, promptText: async () => undefined,
    rewardedVideo: async () => false, sidebarStatus: async () => ({ fromSidebar: false, supported: false }),
    navigateToSidebar: async () => false, startRecord: async () => false, stopRecord: async () => undefined,
    share: async () => false
  })
  const step = (ms = 0) => { vi.advanceTimersByTime(ms); frame() }
  const send = (kind: Input['kind'], x: number, y: number) => input({ kind, x, y, id: 1 })
  await vi.advanceTimersByTimeAsync(0)
  step()
  send('down', 325, 810); send('up', 325, 810); step()
  await vi.advanceTimersByTimeAsync(0)
  step(200)
  // 点击 1F · 生活层进入房间
  send('down', 195, 670); send('up', 195, 670); step(100)

  // 计算 1F 猫碗与罐头组在初始视野的屏幕坐标，长按 700ms 并大幅拖动
  const refScene = room({ play: '猫碗与罐头组', cabinet: '猫粮储物货架' }, {}, 0)
  setTreehouseAsset('room-surfaces', roomImage)
  const bowlGeo = refScene.slotGeometry('play', h)!
  const bowlScreen = refScene.worldToScreen(bowlGeo.x, bowlGeo.y, h)
  play.mockClear()
  send('down', bowlScreen.x, bowlScreen.y)
  step(700)
  expect(play).not.toHaveBeenCalledWith('lift')
  expect(labels).not.toContain('拖动自由摆放 · 松手放下（靠边自动滑房）')
  expect(labels).not.toContain('✓ 确认摆放')
  send('move', bowlScreen.x + 80, bowlScreen.y - 40); step(40)
  send('up', bowlScreen.x + 80, bowlScreen.y - 40); step(40)
  expect(play).not.toHaveBeenCalledWith('drop')
  const latestSave = JSON.parse(storage.get(saveKey)!) as Save
  expect(latestSave.floorRoomPos?.[0]?.play).toBeUndefined()
})

it.each([600, 844, 920])('高度 %i 贴图加载前后保持同一投影，旧版占位图不参与采样', height => {
  const scene = room({ cabinet: '猫粮储物货架' })
  scene.scrollRoomBy(42, height, 75)
  const c = canvas(), position = scene.slotGeometry('cabinet', height)
  const placeholder = { width: 720, height: 1280 } as HTMLImageElement
  setTreehouseAsset('room-surfaces', placeholder)
  scene.draw(c.ctx, height, bounds, 0)
  expect(c.commands.drawImage.mock.calls.some(([img]) => img === placeholder)).toBe(false)
  setTreehouseAsset('room-surfaces', roomImage)
  scene.draw(c.ctx, height, bounds, 60)
  expect(c.commands.drawImage.mock.calls.some(([img]) => img === roomImage)).toBe(true)
  expect(scene.slotGeometry('cabinet', height)).toEqual(position)
})

it('猫咪从后往前逐段变大，超出两端的深度钳制到端点', () => {
  const sizes = Array.from({ length: 21 }, (_, i) => depthScale(i / 20))
  for (let i = 1; i < sizes.length; i++) expect(sizes[i]).toBeGreaterThan(sizes[i - 1])
  expect(depthScale(-1)).toBe(sizes[0])
  expect(depthScale(2)).toBe(sizes[20])
})

it.each([0, 1, 2, 3])('楼层索引 %i 横纵转镜与松手后，家具画面、触区和存档一致', floor => {
  const item = roomItems.find(i => i.floor === floor && i.slot === 'furniture')!
  const decor = { furniture: item.name }
  const scene = room(decor, {}, floor)
  const piece = () => scene.slotGeometry('furniture', h)!
  const start = piece()
  const c = canvas()
  // 绘制中心直接对应触点，挂件也不能再叠加时间偏移。
  const draw = vi.spyOn(PlayroomView.prototype, 'drawFurniture')
  scene.scrollRoomBy(-40, h, 95)
  scene.flingRoom(1200, 900)
  scene.stepScroll(500, h)
  scene.draw(c.ctx, h, bounds, 500)
  const [, f] = draw.mock.calls.at(-1)!
  expect(Math.abs(start.x - f.x)).toBeGreaterThan(5)
  expect(f.groundY).toBeLessThan(start.groundY)
  expect(scene.actionAt(scene.worldToScreen(f.x, f.y, h), h, 500)).toBe('spot-' + item.name)
  scene.scrollRoomBy(-680, h, -95)
  expect(piece().x).toBeCloseTo(start.x)
  expect(piece().groundY).toBeCloseTo(start.groundY)
  expect(decor).toEqual({ furniture: item.name })
})

it.each([.55, 1, 1.2])('手动缩放 %f 仍锁定满屏，转镜不平移视口', zoom => {
  const scene = room()
  scene.setRoomZoom(zoom, h)
  scene.scrollRoomBy(180, h, 60)
  scene.draw(canvas().ctx, h, bounds, 500)
  expect(scene.roomZoom).toBe(1)
  expect(scene.worldToScreen(0, 0, h)).toEqual({ x: 0, y: 0 })
  expect(scene.worldToScreen(390, h, h)).toEqual({ x: 390, y: h })
})

it('门垫旋转四分之一圈后长边与触区一同转向', () => {
  const scene = room({ rug: '进门爪印垫' })
  scene.scrollRoomBy(180, h)
  const mat = scene.slotGeometry('rug', h)!
  // 以真实地板上的长短边取点，侧看时屏幕纵深已经透视缩短。
  const { u, v } = mat.iso!
  const view = new PlayroomView(h, -Math.PI / 2)
  expect(view.hitsFurniture(mat, view.project(u, v + .11))).toBe(false)
  expect(view.hitsFurniture(mat, view.project(u + .11, v))).toBe(true)
})

it('四楼窗台触区随拱窗转动，背向镜头时消失', () => {
  const scene = room({}, {}, 3)
  const point = { x: 195, y: 371 }
  // 下三层相同位置是墙面，不能触发阁楼窗台互动。
  for (const floor of [0, 1, 2]) expect(room({}, {}, floor).actionAt(point, h, 0)).not.toBe('spot-window')
  expect(scene.actionAt(point, h, 0)).toBe('spot-window')
  scene.scrollRoomBy(70, h)
  expect(scene.actionAt(point, h, 0)).not.toBe('spot-window')
  const view = new PlayroomView(h, -70 * Math.PI / 360, 0, 3)
  expect(scene.actionAt(view.project(.51, 0, .5), h, 0)).toBe('spot-window')
  scene.scrollRoomBy(290, h)
  expect(scene.actionAt(point, h, 0)).not.toBe('spot-window')
})

it('正视时前排食盆按脚点遮住后排货架', () => {
  setTreehouseAsset('room-surfaces', roomImage)
  const scene = room({ cabinet: '猫粮储物货架', play: '猫碗与罐头组' }, {}, 0)
  const backShelf = scene.slotGeometry('cabinet', h)!
  const frontBowl = scene.slotGeometry('play', h)!
  expect(frontBowl.sortY).toBeGreaterThan(backShelf.sortY)
})

it('点击固定位食盆后，猫咪走近切入进食的那一帧仍在可行走梯形边界内', () => {
  setTreehouseAsset('room-surfaces', roomImage)
  const scene = room({ cabinet: '猫粮储物货架' }, {}, 0)
  const poses = vi.spyOn(CatRoam.prototype, 'pose')
  scene.callCatToSpot(cat.id, '猫粮储物货架', h, 0)
  scene.draw(canvas().ctx, h, bounds, 1600)
  const pose = poses.mock.results[0].value
  const stage = poses.mock.calls[0][3]!
  expect(pose.mode).toBe('eat')
  expect(pose.x).toBeGreaterThanOrEqual(stage.xBoundsAtDepth!(pose.depth).minX)
  expect(pose.x).toBeLessThanOrEqual(stage.xBoundsAtDepth!(pose.depth).maxX)
})

it('全景中后排货架、行走的猫和前排食盆按脚点交错绘制', () => {
  const save = newSave()
  save.cats = [cat]
  save.tutorials.homeGuideDone = true
  save.floorRooms[0] = { cabinet: '猫粮储物货架', play: '猫碗与罐头组' }
  const order: string[] = []
  vi.spyOn(art, 'roomArt').mockImplementation((_ctx, name) => { order.push(name) })
  vi.spyOn(catArt, 'drawCat').mockImplementation(() => { order.push('猫') })
  new CatHomeScene(save, 0).draw(canvas().ctx, h, bounds, 0)
  expect(order).toEqual(['猫粮储物货架', '猫', '猫碗与罐头组'])
})

it.each([600, 844])('玩耍层高度 %i 转动镜头后，点按真实画面中的跳台仍命中原槽位', height => {
  setTreehouseAsset('room-surfaces', roomImage)
  const scene = room({ wallArt: '壁挂猫跳台' }, {}, 1)
  const c = canvas()
  let screen = { x: 0, y: 0 }
  // 从实际画布变换反推触点，避免正反变换同时漏掉视差却误通过。
  vi.spyOn(PlayroomView.prototype, 'drawFurniture').mockImplementation((_ctx, f) => {
    screen = c.at(f.x, f.y)
  })
  scene.draw(c.ctx, height, bounds, 500)
  const before = screen.x
  scene.scrollRoomBy(60, height, 20)
  scene.draw(c.ctx, height, bounds, 550)
  expect(screen.x).toBeLessThan(before - 3)
  expect(scene.actionAt(screen, height, 550)).toBe('spot-壁挂猫跳台')
})

it.each([600, 844])('二楼高度 %i 的俯仰有上下限，斜滑后仍能点击跳台，松手不回弹', height => {
  const scene = room({ wallArt: '壁挂猫跳台' }, {}, 1)
  const shelf = () => scene.slotGeometry('wallArt', height)!
  const start = shelf()
  const c = canvas()
  scene.scrollRoomBy(40, height, height)
  const high = shelf()
  expect(high.groundY).toBeLessThan(start.groundY)
  expect(high.x).toBeLessThan(start.x)
  scene.scrollRoomBy(0, height, height)
  expect(shelf().groundY).toBeCloseTo(high.groundY)
  scene.flingRoom(10, 1000)
  scene.stepScroll(1200, height)
  scene.draw(c.ctx, height, bounds, 1200)
  expect(scene.actionAt(high, height, 1200)).toBe('spot-壁挂猫跳台')
  scene.scrollRoomBy(0, height, -height)
  const low = shelf()
  expect(low.groundY).toBeGreaterThan(start.groundY)
  expect(low.h).toBeGreaterThan(high.h)
  scene.scrollRoomBy(0, height, -height)
  expect(shelf().groundY).toBeCloseTo(low.groundY)
  scene.draw(c.ctx, height, bounds, 1400)
  expect(scene.actionAt(low, height, 1400)).toBe('spot-壁挂猫跳台')
})

it.each([[0, 600, .58, -1], [1, 844, 0, 0], [1, 844, -1.17, 1], [2, 844, 2.65, .4], [3, 844, 0, 0], [3, 844, -1.17, 1]])(
  '楼层索引 %i、高度 %i、环视 %f、俯仰 %f 时屋檐与相邻墙顶共用角点', (floor, height, yaw, tilt) => {
    const c = canvas()
    const roof: Point[] = [], wall: Point[] = []
    // 同一图集两层的墙面上下排列，天花左右排列。
    const slot = floor % 2
    c.commands.drawImage.mockImplementation((_, x, y, w, h) => {
      // 去掉采样外扩的 1 像素。屋面左下角和相邻墙面右上角都在三角形的公共对角线上。
      if (x === 1 + slot * 540 && Math.round(y + h - 1) === 1502) roof.push(c.at(0, h - 2))
      const right = Math.round(x + w - 1)
      const row = y - slot * 640
      if ((row === 1 || row === 321) && (right === 538 || right === 1078)) wall.push(c.at(w - 2, 0))
    })
    const view = new PlayroomView(height, yaw, tilt, floor)
    view.draw(c.ctx, { x: 0, y: 0, w: 390, h: height }, roomImage)
    const visible = wall.filter(p => p.x > 0 && p.x < 390)
    expect(visible.length).toBeGreaterThan(0)
    for (const p of visible) expect(roof.some(q => Math.hypot(p.x - q.x, p.y - q.y) < .01)).toBe(true)
    if (yaw === 0) {
      // 正面保留两侧墙，后墙至少占 390 逻辑宽度中的 300，屋顶不再占据上三分之一。
      const xs = visible.map(p => p.x)
      expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThanOrEqual(300)
      expect(visible[0].y).toBeLessThan(height * .27)
    }
  })

it('二楼七件家具摆满后仍留出中央活动区', () => {
  const pieces = roomItems.filter(item => item.floor === 1)
  const scene = room(Object.fromEntries(pieces.map(item => [item.slot, item.name])), {}, 1)
  for (const item of pieces) {
    // 按避障半径检查净空，避免只缩小画面却仍让猫绕远路。
    const { u, v, radius } = scene.slotGeometry(item.slot, h)!.iso!
    expect(Math.hypot(u - .5, v - .5) - radius, item.name).toBeGreaterThan(.15)
  }
})

it('同一视角连续换层时，墙和天花只使用本层图集中的对应区域', () => {
  const scene = room()
  const c = canvas()
  const upper = { ...roomImage } as HTMLImageElement
  setTreehouseAsset('room-surfaces', roomImage)
  // 上层图集迟到时也不能临时借用下层的墙。
  scene.enterFloor(3, 0)
  scene.draw(c.ctx, h, bounds, 0)
  expect(c.commands.drawImage.mock.calls.some(([img]) => img === roomImage)).toBe(false)
  setTreehouseAsset('room-upper-surfaces', upper)
  for (const floor of [0, 1, 2, 3, 0]) {
    scene.switchFloor(1, 100)
    c.commands.drawImage.mockClear()
    scene.draw(c.ctx, h, bounds, 100)
    const tiles = c.commands.drawImage.mock.calls.filter(([img]) => img === roomImage || img === upper)
    const slot = floor % 2
    expect(tiles.every(([img]) => img === (floor < 2 ? roomImage : upper))).toBe(true)
    // 正面后墙的第一格、屋顶的左沿都带一像素的采样余量。
    expect(tiles.some(([, x, y]) => x === 1 && y === 1 + slot * 640)).toBe(true)
    expect(tiles.some(([, x, y]) => x === 1 + slot * 540 && y >= 1280 && y < 1504)).toBe(true)
  }
})

it('二楼水彩贴图只在视角变化时重绘，转镜复用离屏画布', () => {
  const save = newSave()
  save.cats = [cat]
  save.tutorials.homeGuideDone = true
  const offscreen = canvas(), main = canvas()
  const factory = vi.fn((width: number, height: number) => ({ width, height, getContext: () => offscreen.ctx }))
  const scene = new CatHomeScene(save, 0, false, factory)
  scene.enterFloor(1, 0)
  const atlas = { width: 1080, height: 1920 } as HTMLImageElement
  setTreehouseAsset('room-surfaces', atlas)
  scene.draw(main.ctx, h, bounds, 500)
  // 环视时屋顶、墙面和地板由三个独立的纹理区投影，缝边采样也不得越界。
  const images = offscreen.commands.drawImage.mock.calls.filter(([img]) => img === atlas)
  expect(images.some(([, , y]) => y >= 640 && y < 1280)).toBe(true)
  expect(images.some(([, , y]) => y >= 1280 && y < 1504)).toBe(true)
  expect(images.some(([, , y]) => y >= 1504)).toBe(true)
  expect(images.every(([, x, y, w, height]) =>
    x >= 0 && y >= 0 && x + w <= atlas.width && y + height <= atlas.height)).toBe(true)
  offscreen.commands.drawImage.mockClear()
  scene.draw(main.ctx, h, bounds, 520)
  expect(offscreen.commands.drawImage).not.toHaveBeenCalled()
  scene.scrollRoomBy(0, h, 160)
  scene.draw(main.ctx, h, bounds, 540)
  expect(offscreen.commands.drawImage).toHaveBeenCalled()
  expect(factory).toHaveBeenCalledTimes(1)
})

it.each([0, 1, 2, 3])('楼层索引 %i 空房没有额外摆件或隐形障碍，装上和收起只影响本层', floor => {
  const decor: Save['room'] = {}
  const scene = room(decor, {}, floor)
  const c = canvas()
  const draw = vi.spyOn(PlayroomView.prototype, 'drawFurniture')
  const poses = vi.spyOn(CatRoam.prototype, 'pose')
  const item = roomItems.find(i => i.floor === floor && i.slot === 'cabinet') ?? roomItems.find(i => i.floor === floor)!
  // 仅加载房屋表面和全景所需资源，空房不得偷偷合入另一套摆件。
  expect(TREEHOUSE_ASSETS.map(a => a.id).sort()).toEqual(['basket-back','basket-front','house-bg','room-surfaces','room-upper-surfaces'])
  scene.draw(c.ctx, h, bounds, 0)
  expect(draw).not.toHaveBeenCalled()
  expect(poses.mock.calls.at(-1)![3]!.floorMap!.obstacles).toEqual([])
  decor[item.slot] = item.name
  scene.draw(c.ctx, h, bounds, 100)
  expect(draw.mock.calls.map(([, f]) => f.item.name)).toEqual([item.name])
  delete decor[item.slot]
  draw.mockClear()
  scene.draw(c.ctx, h, bounds, 200)
  expect(draw).not.toHaveBeenCalled()
  expect(poses.mock.calls.at(-1)![3]!.floorMap!.obstacles).toEqual([])
})

it('二楼转半圈交换前后遮挡，松手保留角度，整圈回到原位', () => {
  // 不依赖原画加载成功，避免冷启动期间镜头和命中区域跳动。
  const scene = room({ wallArt: '壁挂猫跳台', bed: '趣味穿行猫隧道' }, {}, 1)
  const shelf = () => scene.slotGeometry('wallArt', h)!
  const tunnel = () => scene.slotGeometry('bed', h)!
  const start = shelf()
  expect(start.sortY).toBeLessThan(tunnel().sortY)
  scene.scrollRoomBy(360, h)
  const opposite = shelf()
  expect(opposite.x).toBeLessThan(start.x)
  expect(opposite.sortY).toBeGreaterThan(tunnel().sortY)
  expect(opposite.w).toBeGreaterThan(start.w)
  scene.flingRoom(900)
  scene.stepScroll(1600, h)
  expect(shelf().x).toBeCloseTo(opposite.x)
  scene.scrollRoomBy(360, h)
  expect(shelf().x).toBeCloseTo(start.x)
  expect(shelf().groundY).toBeCloseTo(start.groundY)
})

it('玩耍层穿过隧道时管身挡住猫，出洞后经低台跳上猫爬架', () => {
  setTreehouseAsset('room-surfaces', roomImage)
  const scene = room({ bed: '趣味穿行猫隧道', furniture: '多层实木猫爬架' }, {}, 1)
  const c = canvas()
  const poses = vi.spyOn(CatRoam.prototype, 'pose')
  const pipe = scene.slotGeometry('bed', h)!
  const tree = scene.slotGeometry('furniture', h)!.iso!
  const cats = vi.spyOn(catArt, 'drawCat')
  const view = new PlayroomView(h, 0)
  let entered = false, hidden = false, emerged = false, low = false, high = false
  for (let now = 0; now <= 7600; now += 80) {
    scene.draw(c.ctx, h, bounds, now)
    const pose = poses.mock.results.at(-1)!.value
    // 脚点从画布实绘参数读取，不能拿寻路平面的坐标直接与屏幕比较。
    const [,,, x, y, scale] = cats.mock.calls.at(-1)!
    const feet = y + 62 * scale
    if (pose.mode === 'peek') {
      if (pose.spotProgress < .1) entered = x > pipe.x
      if (!hidden && pose.spotProgress > .47 && pose.spotProgress < .53) {
        const p = scene.worldToScreen(pipe.x, pipe.y, h)
        expect(scene.actionAt(p, h, now)).toBe('spot-趣味穿行猫隧道')
        hidden = true
      }
      if (pose.spotProgress > .9) emerged = x < pipe.x
    }
    if (pose.mode === 'jump' && pose.lift === 0 && pose.rise === lowStep) {
      const foot = view.project(tree.u + .05, tree.v)
      expect(feet).toBeCloseTo(foot.y - lowStep * foot.scale)
      low = true
    }
    if (pose.mode === 'perch' && pose.rise === highStep) {
      const foot = view.project(tree.u - .05, tree.v)
      expect(feet).toBeCloseTo(foot.y - highStep * foot.scale)
      high = true
    }
  }
  expect({ entered, hidden, emerged, low, high }).toEqual({ entered: true, hidden: true, emerged: true, low: true, high: true })
})

it('旋转或俯仰偏离正视角后露出回正罗盘钮，点击后 320ms 丝滑回正并自动隐藏', () => {
  const scene = room({ furniture: '猫耳造型猫砂盆' }, {}, 0)
  const resetCenter = { x: 352, y: 201 }
  // 默认正视角不显示回正钮
  expect(scene.isOrbitOffset).toBe(false)
  expect(scene.actionAt(resetCenter, h, 0)).not.toBe('reset-orbit')
  // 环视与俯仰偏离后露出回正钮
  scene.scrollRoomBy(120, h, 80)
  expect(scene.isOrbitOffset).toBe(true)
  expect(scene.actionAt(resetCenter, h, 100)).toBe('reset-orbit')
  // 触发平滑回正并在 320ms 后严格归零
  scene.resetOrbit(100)
  expect(scene.stepScroll(260, h)).toBe(true)
  expect(scene.stepScroll(460, h)).toBe(false)
  expect(scene.isOrbitOffset).toBe(false)
  expect(scene.actionAt(resetCenter, h, 460)).not.toBe('reset-orbit')
})

it.each([2, 3])('楼层索引 %i 挂件、绳结和摆放反馈在不同时刻使用相同的画布坐标', floor => {
  const pieces = roomItems.filter(item => item.floor === floor)
  const scene = room(Object.fromEntries(pieces.map(item => [item.slot, item.name])), {}, floor)
  const atlas = { width: 540, height: 540 } as HTMLImageElement
  art.setFurnitureAtlas(atlas, floor === 2 ? 'f3f' : 'f4f')
  scene.highlightSlot(floor === 2 ? 'furniture' : 'lamp', 100)
  scene.scrollRoomBy(38, h, 67)
  // 捕获目标矩形经真实画布变换后的角点，避免只验证布局、遗漏绘制时的额外拉伸。
  const frame = (now: number) => {
    const c = canvas()
    const points: Point[] = []
    c.commands.drawImage.mockImplementation((image, _x, _y, _w, _h, x, y, w, height) => {
      if (image === atlas) points.push(c.at(x, y), c.at(x + w, y + height))
    })
    scene.draw(c.ctx, h, bounds, now)
    return points
  }
  const start = frame(100)
  expect(start.length).toBeGreaterThan(10)
  expect(frame(255)).toEqual(start)
  expect(frame(1450)).toEqual(start)
})

it('聚焦放大过程中手动转镜会锁住上一帧倍率和偏移，退出后恢复当前角度', () => {
  const scene = room({ cabinet: '猫粮储物货架' })
  const c = canvas()
  scene.focusCat(cat.id, h, 0)
  scene.draw(c.ctx, h, bounds, 80)
  const origin = scene.worldToScreen(0, 0, h)
  const end = scene.worldToScreen(390, h, h)
  expect(end.x - origin.x).toBeGreaterThan(390)
  scene.scrollRoomBy(80, h, 40)
  scene.draw(c.ctx, h, bounds, 900)
  expect(scene.worldToScreen(0, 0, h)).toEqual(origin)
  expect(scene.worldToScreen(390, h, h)).toEqual(end)
  const piece = scene.slotGeometry('cabinet', h)
  scene.clearCatFocus()
  scene.draw(c.ctx, h, bounds, 2100)
  expect(scene.worldToScreen(390, h, h)).toEqual({ x: 390, y: h })
  expect(scene.slotGeometry('cabinet', h)).toEqual(piece)
})

it('壁挂饰与后墙共面，侧视时按投影边界命中，背面无隐形触区', () => {
  const scene = room({ wallArt: '编织壁挂饰' }, {}, 2)
  for (const dx of [0, 83, 360]) {
    // 分别从正视、斜视与背面检查墙体正反向，避免错误沿用屏幕矩形。
    scene.enterFloor(2, 0)
    scene.scrollRoomBy(dx, h, 50)
    const view = new PlayroomView(h, -dx * Math.PI / 360, 50 / (h * .28), 2)
    const art = scene.slotGeometry('wallArt', h)!
    const { u, width } = art.iso!
    const left = view.project(u - width / 828, 0, h * .435 * .78 / 414)
    // 乘除顺序不同会产生浮点尾差，按远小于一个像素的误差判断。
    expect(art.quad![0].x).toBeCloseTo(left.x, 8)
    expect(art.quad![0].y).toBeCloseTo(left.y, 8)
    expect(view.hitsFurniture(art, art)).toBe(dx !== 360)
  }
})

it.each([0, 1, 2, 3])('楼层索引 %i 全部七件家具在整圈环视和俯仰极值下不偏离各自地板锚点', floor => {
  const pieces = roomItems.filter(item => item.floor === floor)
  const scene = room(Object.fromEntries(pieces.map(item => [item.slot, item.name])), {}, floor)
  for (const tilt of [-1, 0, 1]) {
    scene.enterFloor(floor, 0)
    scene.scrollRoomBy(0, h, tilt * h)
    const start = pieces.map(item => scene.slotGeometry(item.slot, h)!)
    for (let step = 1; step <= 24; step++) {
      scene.scrollRoomBy(30, h)
      const view = new PlayroomView(h, -step * Math.PI / 12, tilt, floor)
      for (const original of start) {
        const f = scene.slotGeometry(original.item.slot, h)!
        const { u, v, width, rise } = f.iso!
        const foot = view.project(u, v)
        expect(f.groundY).toBeCloseTo(foot.y, 7)
        if (step === 24) {
          for (const key of ['x', 'y', 'w', 'h'] as const) expect(f[key]).toBeCloseTo(original[key], 7)
        }
        // 平面、爬架与隧道有独立的投影包围盒，其余道具按脚点和托面校验。
        if (f.quad || f.item.name === '趣味穿行猫隧道' || f.item.name === '多层实木猫爬架' || f.item.name === '壁挂猫跳台') continue
        expect(f.x).toBeCloseTo(foot.x, 7)
        expect(f.w).toBeCloseTo(width * foot.scale, 7)
        if (f.support === 'table') expect(f.y + f.h * .36).toBeCloseTo(view.project(u, v, 48 / 414).y)
        if (rise) expect(f.y + f.h * (f.support === 'beam' ? .29 : .08)).toBeCloseTo(view.project(u, v, rise / 414).y)
      }
    }
  }
})
