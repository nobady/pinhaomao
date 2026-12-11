import { afterEach, expect, it, vi } from 'vitest'
import { newCat } from '../src/core/catCare'
import { newSave, saveKey } from '../src/core/storage'
import type { Point, RoomSlot, Save } from '../src/core/types'
import { GameApp } from '../src/game/gameApp'
import type { Input } from '../src/platform/adapter'
import { CatHomeScene, clearTreehouseAssets, setTreehouseAsset, TREEHOUSE_ASSETS } from '../src/render/catHomeScene'
import { CatRoam, depthScale } from '../src/render/catRoam'
import * as art from '../src/render/roomArt'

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

const roomImage = { width: 1152, height: 720 } as HTMLImageElement

const FULL_FLOOR_DECORS: ReadonlyArray<{
  floor: number
  baseboard: number
  windowSpans: ReadonlyArray<readonly [number, number]>
  decor: Save['room']
}> = [
  {
    floor: 0,
    baseboard: 0.715,
    windowSpans: [[0.38, 0.62]],
    decor: {
      wallpaper: '樱花墙纸',
      rug: '猫爪圆地毯',
      bed: '云朵猫窝',
      furniture: '猫粮收纳推车',
      cabinet: '猫爪喂食柜',
      play: '猫咪小水碗',
      plant: '陶土小盆栽',
      table: '自动饮水机',
      lamp: '玄关暖光立灯',
      wallArt: '猫咪食谱挂画',
      decor: '小门花环'
    }
  },
  {
    floor: 1,
    baseboard: 0.722,
    windowSpans: [[0.22, 0.43], [0.57, 0.78]],
    decor: {
      rug: '向日葵毯',
      bed: '毛绒钻钻隧道',
      furniture: '原木猫爬架',
      cabinet: '立式逗猫棒架',
      play: '毛线球花篮',
      plant: '陶土小盆栽',
      table: '原木猫咪跑轮',
      lamp: '彩球氛围落地灯',
      wallArt: '墙面猫咪跳板',
      decor: '彩旗吊灯'
    }
  },
  {
    floor: 2,
    baseboard: 0.762,
    windowSpans: [[0.23, 0.47]],
    decor: {
      wallpaper: '樱花墙纸',
      rug: '草莓猫爪毯',
      bed: '草莓软垫窝',
      furniture: '编织吊床',
      cabinet: '助眠留声机柜',
      play: '软糯抱枕堆',
      plant: '垂吊绿萝架',
      table: '香薰床头小几',
      lamp: '月亮暖光小夜灯',
      wallArt: '羽毛捕梦网',
      decor: '花架绿植'
    }
  },
  {
    floor: 3,
    baseboard: 0.715,
    windowSpans: [[0.31, 0.69]],
    decor: {
      wallpaper: '星空墙纸',
      rug: '星月云朵地毯',
      bed: '吐司猫窝',
      furniture: '观星望远镜',
      cabinet: '星象地球仪柜',
      play: '软糯抱枕堆',
      plant: '多肉星空花盆',
      table: '观星小茶几',
      lamp: '星球玻璃夜灯',
      wallArt: '星月手绘挂毯',
      decor: '猫爪小挂钟'
    }
  }
]

const FLOOR_SLOTS: readonly RoomSlot[] = ['rug', 'bed', 'furniture', 'cabinet', 'play', 'plant', 'table', 'lamp']

it.each(FULL_FLOOR_DECORS)('第 $floor 层（满装 10 槽）在 600 与 844 高度下全部落脚稳坐梯形地板且零遮挡', cfg => {
  setTreehouseAsset(TREEHOUSE_ASSETS[cfg.floor + 1].id, roomImage)
  for (const height of [600, 844]) {
    const scene = room(cfg.decor, {}, cfg.floor)
    const exactWallY = height * cfg.baseboard
    const standingSlots: RoomSlot[] = [...FLOOR_SLOTS]
    if (cfg.decor.decor === '花架绿植') standingSlots.push('decor')

    for (const slot of standingSlots) {
      const geo = scene.slotGeometry(slot, height)
      // 严禁悬空：真实落脚点必须严格落在对应楼层踢脚线以下、屏底 96% 以内
      expect(geo.footY, `F${cfg.floor + 1} ${slot} footY`).toBeGreaterThanOrEqual(exactWallY)
      expect(geo.footY, `F${cfg.floor + 1} ${slot} footY <= bottom`).toBeLessThanOrEqual(geo.bottom)
      // 严禁压楼梯/穿墙：水平中心严格落在对应纵深的梯形木地板边界内
      expect(geo.x, `F${cfg.floor + 1} ${slot} x >= trapMinX`).toBeGreaterThan(geo.trapMinX)
      expect(geo.x, `F${cfg.floor + 1} ${slot} x <= trapMaxX`).toBeLessThan(geo.trapMaxX)
    }

    // 墙饰与挂画不糊在窗户玻璃正中，且稳稳落在墙面区域（高于踢脚线）
    const wallArtGeo = scene.slotGeometry('wallArt', height)
    expect(wallArtGeo.y).toBeLessThan(exactWallY - 40)
    const wallArtNx = wallArtGeo.x / wallArtGeo.roomW
    for (const [wL, wR] of cfg.windowSpans) {
      expect(wallArtNx <= wL || wallArtNx >= wR, `F${cfg.floor + 1} wallArt nx=${wallArtNx} 避开窗玻璃`).toBe(true)
    }
    if (cfg.decor.decor && cfg.decor.decor !== '花架绿植' && cfg.decor.decor !== '彩旗吊灯' && cfg.decor.decor !== '暖黄星星灯') {
      const decGeo = scene.slotGeometry('decor', height)
      expect(decGeo.y).toBeLessThan(exactWallY - 40)
      const decNx = decGeo.x / decGeo.roomW
      for (const [wL, wR] of cfg.windowSpans) {
        expect(decNx <= wL || decNx >= wR, `F${cfg.floor + 1} decor nx=${decNx} 避开窗玻璃`).toBe(true)
      }
    }

    // 同排后景槽位水平间距充足，满装 10 槽不打架
    const backRowSlots: RoomSlot[] = ['lamp', 'plant', 'cabinet', 'furniture']
    if (cfg.decor.decor === '花架绿植') backRowSlots.push('decor')
    const backXs = backRowSlots.map(s => scene.slotGeometry(s, height).x).sort((a, b) => a - b)
    for (let i = 1; i < backXs.length; i++) {
      expect(backXs[i] - backXs[i - 1], `F${cfg.floor + 1} 后排间距`).toBeGreaterThanOrEqual(75)
    }

    // 前景猫窝与玩乐角分置左右且远大于后排尺度
    const bedGeo = scene.slotGeometry('bed', height)
    const playGeo = scene.slotGeometry('play', height)
    expect(Math.abs(playGeo.x - bedGeo.x)).toBeGreaterThan(height * 0.45)
  }
})

it('同槽位不同体量家具（食盆/猫爬架/吊篮/望远镜/星星灯等）均严格贴地且不越界', () => {
  setTreehouseAsset('room-1f', roomImage)
  const variants: Save['room'][] = [
    { cabinet: '陶瓷食盆', furniture: '原木猫爬架', play: '猫咪小水碗', decor: '暖黄星星灯' },
    { cabinet: '立式逗猫棒架', furniture: '木质猫爬架', play: '猫抓板沙发', decor: '花架绿植' },
    { cabinet: '甜品小吧台', furniture: '暖阳吊篮', play: '软糯抱枕堆', decor: '墙面小搁板' },
    { cabinet: '猫爪喂食柜', furniture: '编织吊床', play: '毛线球花篮', decor: '小门花环' }
  ]
  for (const decor of variants) {
    const scene = room(decor, {}, 0)
    const exactWallY = h * 0.715
    for (const slot of ['cabinet', 'furniture', 'play'] as const) {
      const geo = scene.slotGeometry(slot, h)
      expect(geo.footY).toBeGreaterThanOrEqual(exactWallY)
      expect(geo.footY).toBeLessThanOrEqual(geo.bottom)
      expect(geo.x).toBeGreaterThan(geo.trapMinX)
      expect(geo.x).toBeLessThan(geo.trapMaxX)
    }
    if (decor.decor === '花架绿植') {
      const geo = scene.slotGeometry('decor', h)
      expect(geo.footY).toBeGreaterThanOrEqual(exactWallY)
      expect(geo.x).toBeGreaterThan(geo.trapMinX)
      expect(geo.x).toBeLessThan(geo.trapMaxX)
    }
  }
})

it('老存档携带越界或旋转/翻转的 floorRoomPos 时，渲染严格回归固定合理位置且零旋转', () => {
  setTreehouseAsset('room-1f', roomImage)
  const decor: Save['room'] = {
    rug: '猫爪圆地毯',
    bed: '云朵猫窝',
    cabinet: '陶瓷食盆',
    furniture: '猫粮收纳推车',
    wallArt: '猫咪食谱挂画'
  }
  const cleanScene = room(decor, {}, 0)
  const legacyScene = room(decor, {
    rug: { nx: 0.96, ny: 0.12, rot: 90, flip: true },
    bed: { nx: 0.04, ny: 0.25, rot: -45, flip: true },
    cabinet: { nx: 0.95, ny: 0.18, rot: 135, flip: true },
    furniture: { nx: 0.05, ny: 0.10, rot: 60 },
    wallArt: { nx: 0.50, ny: 0.92, rot: 180, flip: true }
  }, 0)

  for (const slot of ['rug', 'bed', 'cabinet', 'furniture', 'wallArt'] as const) {
    expect(legacyScene.slotGeometry(slot, h)).toEqual(cleanScene.slotGeometry(slot, h))
  }

  // 验证实际绘制传递给 roomArt 的坐标与清洁布局完全一致且无旋转变换
  const drawSpy = vi.spyOn(art, 'roomArt')
  cleanScene.setRoomZoom(0.55, h)
  legacyScene.setRoomZoom(0.55, h)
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
  save.inventory = { 云朵猫窝: 1, 陶瓷食盆: 1 }
  save.floorRooms[0] = { bed: '云朵猫窝', cabinet: '陶瓷食盆' }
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
    loadImage: async path => ({ width: path.includes('/room-') ? 1152 : 540, height: path.includes('/room-') ? 720 : 960 }) as HTMLImageElement,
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

  // 计算 1F 云朵猫窝在初始视野的屏幕坐标，长按 700ms 并大幅拖动
  const refScene = room({ bed: '云朵猫窝', cabinet: '陶瓷食盆' }, {}, 0)
  setTreehouseAsset('room-1f', roomImage)
  const bedGeo = refScene.slotGeometry('bed', h)
  const bedScreen = refScene.worldToScreen(bedGeo.x, bedGeo.y, h)
  play.mockClear()
  send('down', bedScreen.x, bedScreen.y)
  step(700)
  expect(play).not.toHaveBeenCalledWith('lift')
  expect(labels).not.toContain('拖动自由摆放 · 松手放下（靠边自动滑房）')
  expect(labels).not.toContain('✓ 确认摆放')
  send('move', bedScreen.x + 80, bedScreen.y - 40); step(40)
  send('up', bedScreen.x + 80, bedScreen.y - 40); step(40)
  expect(play).not.toHaveBeenCalledWith('drop')
  const latestSave = JSON.parse(storage.get(saveKey)!) as Save
  expect(latestSave.floorRoomPos?.[0]?.bed).toBeUndefined()
})

it.each([667, 844])('高度 %i 的兜底地板从 71.5%% 开始绘制', height => {
  const scene = room()
  const c = canvas()
  const fill = vi.fn()
  c.ctx.fillRect = fill
  scene.draw(c.ctx, height, { x: 0, y: 0, w: 390, h: height }, 0)
  const floor = Math.round(height * .715)
  expect(fill.mock.calls.some(([, y, w, ht]) => y === floor && w >= 390 && y + ht >= height)).toBe(true)
})

it('猫咪从后往前逐段变大，超出两端的深度钳制到端点', () => {
  const sizes = Array.from({ length: 21 }, (_, i) => depthScale(i / 20))
  for (let i = 1; i < sizes.length; i++) expect(sizes[i]).toBeGreaterThan(sizes[i - 1])
  expect(depthScale(-1)).toBe(sizes[0])
  expect(depthScale(2)).toBe(sizes[20])
})

function renderRoomFrame(height: number, zoom: number, pan: number) {
  const scene = room()
  setTreehouseAsset('room-1f', roomImage)
  scene.setRoomZoom(zoom, height)
  scene.scrollRoomBy(pan, height, pan)
  const c = canvas()
  const screen = { ...bounds, h: height + 100 }
  const strokes: ReturnType<typeof c.path>[] = []
  const paperFills: Array<{ start: Point; end: Point }> = []
  const gradients = new Map<CanvasGradient, string[]>()
  c.ctx.createLinearGradient = () => {
    const colors: string[] = []
    const gradient = { addColorStop(_stop: number, color: string) { colors.push(color) } }
    gradients.set(gradient, colors)
    return gradient
  }
  c.ctx.fillRect = (x, y, w, ht) => {
    const colors = gradients.get(c.ctx.fillStyle as CanvasGradient)
    if (images.length === 0 && !c.clips().length && colors?.includes('#FDEFF4') && colors.includes('#F7ECFA')) {
      paperFills.push({ start: c.at(x, y), end: c.at(x + w, y + ht) })
    }
  }
  c.ctx.stroke = () => { strokes.push(c.path()) }
  const images: Array<{
    sx: number; sy: number; sw: number; sh: number; start: Point; right: Point; end: Point
    clips: ReturnType<typeof c.clips>
  }> = []
  c.commands.drawImage.mockImplementation((img, ...args) => {
    if (img !== roomImage) return
    const [sx, sy, sw, sh, x, y, w, ht] = args.length === 8 ? args : [
      0, 0, img.width, img.height, args[0], args[1], args[2] ?? img.width, args[3] ?? img.height
    ]
    images.push({ sx, sy, sw, sh, start: c.at(x, y), right: c.at(x + w, y),
      end: c.at(x + w, y + ht), clips: c.clips() })
  })
  scene.draw(c.ctx, height, screen, 0)
  const topLeft = scene.worldToScreen(0, 0, height)
  const bottomRight = scene.worldToScreen(scene.roomWidth(height), height, height)
  const borders = strokes.filter(path => path.length === 4 &&
    Math.abs(path[0].x - bottomRight.x) < 10 && Math.abs(path[0].y - topLeft.y) < 10 &&
    Math.abs(path[2].x - topLeft.x) < 10 && Math.abs(path[2].y - bottomRight.y) < 10)
  return { images, paperFills, borders, topLeft, bottomRight, screen }
}

it.each([-2000, 2000])('55%% 横移 %i 时粉奶底衬铺满安全区，原画只绘一次并收入双层圆角框', pan => {
  const { images, paperFills, borders, topLeft, bottomRight, screen } = renderRoomFrame(h, .55, pan)
  expect(paperFills.some(({ start, end }) => start.x <= screen.x && start.y <= screen.y &&
    end.x >= screen.x + screen.w && end.y >= screen.y + screen.h)).toBe(true)
  expect(borders.length).toBeGreaterThanOrEqual(2)
  expect(images).toHaveLength(1)
  const image = images[0]
  expect(image.clips).toHaveLength(1)
  const corners = image.clips[0]
  const expectedCorners = [
    { x: bottomRight.x, y: topLeft.y }, bottomRight, { x: topLeft.x, y: bottomRight.y }, topLeft
  ]
  expect(corners).toHaveLength(4)
  for (const point of expectedCorners) {
    expect(corners.some(corner => Math.hypot(corner.x - point.x, corner.y - point.y) < .01)).toBe(true)
  }
  expect(corners.every(corner => corner.radius > 0)).toBe(true)
  expect(image.start.y).toBeCloseTo(topLeft.y)
  expect(image.end.y).toBeCloseTo(bottomRight.y)
  expect(image.start.x).toBeLessThanOrEqual(Math.max(topLeft.x, screen.x) + .01)
  expect(image.end.x).toBeGreaterThanOrEqual(Math.min(bottomRight.x, screen.x + screen.w) - .01)
  expect(image.sy).toBeCloseTo(0)
  expect(image.sh).toBeCloseTo(roomImage.height)
  expect(image.sx).toBeGreaterThanOrEqual(0)
  expect(image.sx + image.sw).toBeLessThanOrEqual(roomImage.width + 1e-6)
  if (pan < 0) expect(image.sx).toBeCloseTo(0)
  else expect(image.sx + image.sw).toBeCloseTo(roomImage.width)
})

it.each([600, 844, 920])('55%% 在逻辑高度 %i 时原画横纵正向等比', height => {
  const { images } = renderRoomFrame(height, .55, 0)
  expect(images).toHaveLength(1)
  const { sw, sh, start, right, end } = images[0]
  expect(right.y).toBeCloseTo(start.y)
  expect(right.x).toBeCloseTo(end.x)
  const dx = right.x - start.x, dy = end.y - right.y
  expect(Math.min(dx, dy, sw, sh)).toBeGreaterThan(0)
  expect(Math.abs(dx / sw - dy / sh) * roomImage.width).toBeLessThan(1)
})

it.each([.995, 1, 1.2])('缩放 %f 时隐藏画框，原画覆盖含安全区的全屏', zoom => {
  for (const pan of [-2000, 2000]) {
    const { images, borders, screen } = renderRoomFrame(h, zoom, pan)
    expect(images).toHaveLength(1)
    expect(images[0].clips).toHaveLength(0)
    expect(borders).toHaveLength(0)
    const { start, end } = images[0]
    const gap = Math.max(start.x - screen.x, start.y - screen.y,
      screen.x + screen.w - end.x, screen.y + screen.h - end.y)
    expect.soft(gap, '镜头边界 ' + pan + ' 的最大露底宽度').toBeLessThanOrEqual(.5)
  }
})

it('4F 踢脚线横条只在原画加载前绘制', () => {
  const scene = room({}, {}, 3)
  const floorY = Math.round(h * .715)
  for (const loaded of [false, true]) {
    if (loaded) setTreehouseAsset('room-4f', roomImage)
    const c = canvas()
    const stripes: number[] = []
    c.ctx.fillRect = (x, y, w, ht) => {
      const start = c.at(x, y), end = c.at(x + w, y + ht)
      if (start.x <= 0 && end.x >= 390 && start.y < floorY && end.y > floorY && ht < 60) stripes.push(ht)
    }
    scene.draw(c.ctx, h, bounds, 0)
    expect(c.commands.drawImage.mock.calls.filter(([img]) => img === roomImage)).toHaveLength(loaded ? 1 : 0)
    expect(stripes.length > 0).toBe(!loaded)
  }
})

it('固定布局中前景落地家具较后排落地家具呈现真实近大远小透视缩放', () => {
  setTreehouseAsset('room-1f', roomImage)
  const scene = room({ plant: '陶土小盆栽', bed: '云朵猫窝' }, {}, 0)
  scene.setRoomZoom(0.55, h)
  const draw = vi.spyOn(art, 'roomArt')
  scene.draw(canvas().ctx, h, bounds, 0)
  const plantScale = draw.mock.calls.find(call => call[1] === '陶土小盆栽')![4]
  const bedScale = draw.mock.calls.find(call => call[1] === '云朵猫窝')![4]
  expect(bedScale).toBeGreaterThan(plantScale)
})

it('点击固定位食盆后，猫咪走近切入进食的那一帧仍在可行走梯形边界内', () => {
  setTreehouseAsset('room-1f', roomImage)
  const scene = room({ cabinet: '陶瓷食盆' }, {}, 0)
  const poses = vi.spyOn(CatRoam.prototype, 'pose')
  scene.callCatToSpot(cat.id, 'cabinet', h, 0)
  scene.draw(canvas().ctx, h, bounds, 1600)
  const pose = poses.mock.results[0].value
  const stage = poses.mock.calls[0][3]!
  expect(pose.mode).toBe('eat')
  expect(pose.x).toBeGreaterThanOrEqual(stage.xBoundsAtDepth!(pose.depth).minX)
  expect(pose.x).toBeLessThanOrEqual(stage.xBoundsAtDepth!(pose.depth).maxX)
})
