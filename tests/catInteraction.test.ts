import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { newCat } from '../src/core/catCare'
import { newSave, readSave, saveKey } from '../src/core/storage'
import type { Cat, Point, Save } from '../src/core/types'
import { items } from '../src/data/cats'
import { levels } from '../src/data/levels'
import { GameApp } from '../src/game/gameApp'
import type { Input } from '../src/platform/adapter'
import * as art from '../src/render/catArt'
import * as bubbles from '../src/render/catBubbles'
import { CatHomeScene, clearTreehouseAssets, setTreehouseAsset, TREEHOUSE_ASSETS } from '../src/render/catHomeScene'
import { clearFurnitureAtlas } from '../src/render/roomArt'

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date(2026, 5, 1, 12))
  vi.spyOn(Math, 'random').mockReturnValue(.5)
})
afterEach(() => {
  art.clearCatSprites()
  art.clearItemAtlases()
  clearTreehouseAssets()
  clearFurnitureAtlas()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

// 保存每帧文字的最终屏幕坐标。托盘有独立的入场变换，直接点击 fillText 的局部坐标会掩盖错位。
function canvas() {
  type Project = (x: number, y: number) => Point
  const identity: Project = (x, y) => ({ x, y })
  let project = identity
  const stack: Project[] = []
  const labels = new Map<string, Point>()
  const transform = (fn: Project) => {
    const previous = project
    project = (x, y) => { const p = fn(x, y); return previous(p.x, p.y) }
  }
  const atlasSlots: number[] = []
  const commands = {
    setTransform() { project = identity; labels.clear(); atlasSlots.length = 0 },
    save() { stack.push(project) },
    restore() { project = stack.pop()! },
    translate(x: number, y: number) { transform((a, b) => ({ x: a + x, y: b + y })) },
    scale(x: number, y: number) { transform((a, b) => ({ x: a * x, y: b * y })) },
    rotate(r: number) {
      transform((x, y) => ({ x: x * Math.cos(r) - y * Math.sin(r), y: x * Math.sin(r) + y * Math.cos(r) }))
    },
    drawImage(img: HTMLImageElement, sx: number, sy: number, sw: number, sh: number) {
      // 从送给画布的源裁片识别动作帧，以免只验证动作名而漏掉画师未使用它。
      if (img.width === 1280 && img.height === 1120 && sw === 160 && sh === 160) {
        atlasSlots.push(sy / 160 * 8 + sx / 160)
      }
    },
    fillText(s: string, x: number, y: number) { labels.set(s, project(x, y)) },
    createLinearGradient: () => ({ addColorStop() {} }),
    createRadialGradient: () => ({ addColorStop() {} })
  }
  const ctx = new Proxy(commands, {
    get(target, key) { return Reflect.get(target, key) ?? (() => {}) }
  }) as unknown as CanvasRenderingContext2D
  return { ctx, labels, atlasSlots }
}

function cat(hunger: number, mood: number, breed: Cat['breed'] = 'orange') {
  return { ...newCat(breed, breed === 'orange' ? '橘宝' : '雪球', 1), hunger, mood }
}

async function room(cats: Cat[], inventory: Save['inventory'] = {}, height = 844) {
  const save = newSave()
  Object.assign(save, { cats, inventory, selectedCatId: cats[0].id, completedLevels: [1], unlockedLevel: 2 })
  save.tutorials.homeGuideDone = true
  const storage = new Map([[saveKey, JSON.stringify(save)]])
  let input!: (event: Input) => void
  let frame!: () => void
  const { ctx, labels, atlasSlots } = canvas()
  const draw = vi.spyOn(art, 'drawCat')
  new GameApp({
    canvas: { width: 390, height, getContext: () => ctx },
    screen: () => ({ width: 390, height, dpr: 1, left: 0, top: 0, right: 390, bottom: height }),
    onInput(fn) { input = fn }, frame(fn) { frame = fn }, onShow() {}, onHide() {}, onResize() {},
    read: k => storage.get(k), write(k, v) { storage.set(k, v) },
    // 模拟成功加载宽幅房间和 8×7 动画图集，确保使用原画对应的地板线。
    loadImage: async path => {
      const [width, h] = path.endsWith('-anim.png') ? [1280, 1120]
        : path.includes('/room-') ? [1152, 720] : [540, 960]
      return { width, height: h } as HTMLImageElement
    },
    play() {}, setMuted() {}, vibrate() {}, unlockAudio() {}, promptText: async () => undefined,
    rewardedVideo: async () => false, sidebarStatus: async () => ({ fromSidebar: false, supported: false }),
    navigateToSidebar: async () => false, startRecord: async () => false, stopRecord: async () => undefined,
    share: async () => false
  })
  function step(ms = 0) {
    vi.advanceTimersByTime(ms)
    draw.mockClear()
    frame()
  }
  function send(kind: Input['kind'], x: number, y: number) { input({ kind, x, y, id: 1 }) }
  function tap(x: number, y: number) { send('down', x, y); send('up', x, y); step() }
  function tapLabel(label: string) {
    const p = labels.get(label)
    expect(p, label).toBeDefined()
    tap(p!.x, p!.y)
  }
  function focus(index = 0) { tap(36, 238 + index * 44); step(400) }
  function body(breed: Cat['breed'] = 'orange') {
    const call = draw.mock.calls.find(c => c[1].id === breed)
    expect(call, '本帧应绘出被选的猫 ' + breed).toBeDefined()
    const [,,, x, y, scale,, motion] = call!
    return { x, y, scale, motion, feet: y + 62 * scale }
  }
  const restored = () => readSave(storage.get(saveKey), levels.length)
  await vi.advanceTimersByTimeAsync(0)
  step()
  tapLabel('猫窝')
  await vi.advanceTimersByTimeAsync(0)
  step(240)
  tapLabel('1F · 生活层')
  step(240)
  return { labels, atlasSlots, step, send, tap, tapLabel, focus, body, restored }
}

const hungryLine = '主人，我太饿啦~'
const emoLine = '主人，我 emo 了，陪我玩会吧~'
const happyLine = '主人，我今天很开心~'
const fullLine = '主人，我很饱~'
const feedBtn = '饥饿·喂食'
const playBtn = '开心·陪玩'

it.each([
  { hunger: 60, mood: 100, line: hungryLine, motion: 'hungry', pose: 'sleep', feed: true, play: false },
  { hunger: 100, mood: 60, line: emoLine, motion: 'coax', pose: 'meow', feed: false, play: true },
  { hunger: 60, mood: 60, line: hungryLine, motion: 'hungry', pose: 'sleep', feed: true, play: true },
  { hunger: 80, mood: 85, line: happyLine, motion: 'roll', pose: 'roll', feed: true, play: true },
  { hunger: 99, mood: 100, line: happyLine, motion: 'roll', pose: 'roll', feed: true, play: false },
  { hunger: 100, mood: 99, line: happyLine, motion: 'roll', pose: 'roll', feed: false, play: true },
  { hunger: 100, mood: 100, line: happyLine, motion: 'roll', pose: 'roll', feed: false, play: false }
] as const)('饱食 $hunger、心情 $mood 的台词、动作与 < 100 互动按钮规则', async s => {
  const g = await room([cat(s.hunger, s.mood)])
  g.focus()
  expect(g.labels.has(s.line)).toBe(true)
  expect(g.labels.has(feedBtn)).toBe(s.feed)
  expect(g.labels.has(playBtn)).toBe(s.play)
  expect(g.body().motion).toBe(s.motion)
  const frames = art.CAT_ANIM_LAYOUT[s.pose]
  expect(g.atlasSlots.some(slot => slot >= frames.start && slot < frames.start + frames.frames)).toBe(true)
  if (s.hunger <= 60 && s.mood <= 60) expect(g.labels.has('肚子咕噜噜，也想主人陪我玩~')).toBe(true)
})

it('hunger=80, mood=85 时点击饥饿与开心按钮可自由切换喂食与陪玩互动托盘', async () => {
  const g = await room([cat(80, 85)], { 猫条: 1, 毛线球: 1 })
  g.focus()
  expect(g.labels.has(happyLine)).toBe(true)
  expect(g.labels.has(feedBtn)).toBe(true)
  expect(g.labels.has(playBtn)).toBe(true)
  g.tapLabel(feedBtn); g.step(200)
  expect(g.labels.has('快捷喂食')).toBe(true)
  expect(g.labels.has('猫条')).toBe(true)
  g.tapLabel(playBtn); g.step(200)
  expect(g.labels.has('快捷陪玩')).toBe(true)
  expect(g.labels.has('毛线球')).toBe(true)
})

it('hunger=99, mood=100 仅显示饥饿入口，喂满到 100 后按钮消失并自动收起托盘', async () => {
  const g = await room([cat(99, 100)], { 猫条: 2 })
  g.focus()
  expect(g.labels.has(feedBtn)).toBe(true)
  expect(g.labels.has(playBtn)).toBe(false)
  g.tapLabel(feedBtn); g.step(200)
  expect(g.labels.has('快捷喂食')).toBe(true)
  g.tapLabel('猫条'); g.step(50)
  expect(g.restored().cats[0].hunger).toBe(100)
  expect(g.labels.has(feedBtn)).toBe(false)
  expect(g.labels.has('快捷喂食')).toBe(false)
  expect(g.labels.has(fullLine)).toBe(true)
  expect(g.body().motion).toBe('happy')
})

it('hunger=100, mood=99 仅显示开心入口，玩满到 100 后按钮消失并自动收起托盘', async () => {
  const g = await room([cat(100, 99)], { 毛线球: 1 })
  g.focus()
  expect(g.labels.has(feedBtn)).toBe(false)
  expect(g.labels.has(playBtn)).toBe(true)
  g.tapLabel(playBtn); g.step(200)
  expect(g.labels.has('快捷陪玩')).toBe(true)
  g.tapLabel('毛线球'); g.step(50)
  expect(g.restored().cats[0].mood).toBe(100)
  expect(g.labels.has(playBtn)).toBe(false)
  expect(g.labels.has('快捷陪玩')).toBe(false)
  expect(g.labels.has(happyLine)).toBe(true)
  expect(g.body().motion).toBe('roll')
})

it('直接点击房间内小猫本体后同步聚焦并露出饥饿/开心按钮，可直接点开互动托盘', async () => {
  const g = await room([cat(80, 80)], { 猫条: 1, 毛线球: 1 })
  const pos = g.body()
  g.tap(pos.x, pos.y)
  g.step(360)
  // 摸头 +8 心情 -> 88 < 100，饱食 80 < 100，两枚头顶入口均立即出现
  expect(g.restored().cats[0]).toMatchObject({ hunger: 80, mood: 88 })
  expect(g.labels.has(feedBtn)).toBe(true)
  expect(g.labels.has(playBtn)).toBe(true)
  g.tapLabel(feedBtn); g.step(200)
  expect(g.labels.has('快捷喂食')).toBe(true)
  g.tapLabel('猫条'); g.step(50)
  expect(g.restored().cats[0].hunger).toBe(100)
  expect(g.labels.has(feedBtn)).toBe(false)
  expect(g.labels.has(playBtn)).toBe(true)
})

it('点击顶部状态栏饥饿/开心分段：< 100 直接弹出对应互动托盘，满 100 不弹托盘仅给提示', async () => {
  const g = await room([cat(80, 85)], { 猫条: 1, 毛线球: 1 })
  // 状态栏中段（饱食/饥饿）x=152, y=69；右段（心情/开心）x=224, y=69
  g.tap(152, 69); g.step(200)
  expect(g.labels.has('快捷喂食')).toBe(true)
  g.tap(224, 69); g.step(200)
  expect(g.labels.has('快捷陪玩')).toBe(true)

  // 满值 100 时点击状态栏不弹托盘，只展示可爱轻提示
  const full = await room([cat(100, 100)], { 猫条: 1, 毛线球: 1 })
  full.tap(152, 69); full.step(100)
  expect(full.labels.has('快捷喂食')).toBe(false)
  expect(full.labels.has('已经吃得饱饱的啦~')).toBe(true)
  full.tap(224, 69); full.step(100)
  expect(full.labels.has('快捷陪玩')).toBe(false)
  expect(full.labels.has('现在超级开心呀~')).toBe(true)
})

it('连续点击同一头像或切回另一只猫，分别按猫轮换打滚与开心', async () => {
  const g = await room([cat(100, 100), cat(100, 100, 'ragdoll')])
  for (const [index, breed, line, motion] of [
    [0, 'orange', happyLine, 'roll'], [0, 'orange', fullLine, 'happy'],
    [1, 'ragdoll', happyLine, 'roll'], [0, 'orange', happyLine, 'roll'], [1, 'ragdoll', fullLine, 'happy']
  ] as const) {
    g.focus(index)
    expect(g.restored().selectedCatId).toBe(breed)
    expect(g.body(breed).motion).toBe(motion)
    expect(g.body(breed).x).toBeCloseTo(195, 0)
    expect(g.labels.has(line)).toBe(true)
  }
})

it.each([1, 2])('%i 只猫时点击头像，猫身对准屏幕中心并留在地板上', async count => {
  const cats = [cat(60, 60), cat(60, 60, 'ragdoll')].slice(0, count)
  const g = await room(cats)
  g.focus(count - 1)
  const b = g.body(cats[count - 1].breed)
  expect(b.x).toBeCloseTo(195, 0)
  expect(b.feet).toBeGreaterThanOrEqual(844 * .715)
  expect(b.feet).toBeLessThan(844 * .96)
  expect(Math.abs(b.y - 422), '猫身中心 y=' + b.y).toBeLessThanOrEqual(70 * b.scale)
})

it.each([
  { action: feedBtn, tray: '快捷喂食', own: '猫条', absent: '冻干', other: '毛线球', line: fullLine, remaining: playBtn },
  { action: playBtn, tray: '快捷陪玩', own: '毛线球', absent: '激光笔', other: '猫条', line: happyLine, remaining: feedBtn }
])('$action 只列有库存的同类物品，升至 100 后存档并隐藏自身按钮', async s => {
  const g = await room([cat(80, 80), cat(85, 90, 'ragdoll')], { [s.own]: 1, [s.absent]: 0, [s.other]: 1 })
  g.focus(1)
  g.tapLabel(s.action)
  g.step(200)
  expect(g.labels.has(s.tray)).toBe(true)
  expect([...g.labels.keys()].filter(name => items.some(item => item.name === name))).toEqual([s.own])
  g.tapLabel(s.own)
  const saved = g.restored()
  const feed = s.action === feedBtn
  expect(saved.cats[1]).toMatchObject({ hunger: feed ? 100 : 85, mood: feed ? 96 : 100 })
  expect(saved.cats[0]).toMatchObject({ hunger: 80, mood: 80 })
  expect(saved.inventory[s.own]).toBe(feed ? 0 : 1)
  expect(saved.inventory[s.other]).toBe(1)
  expect(g.labels.has(s.line)).toBe(true)
  expect(g.labels.has(s.action)).toBe(false)
  expect(g.labels.has(s.remaining)).toBe(true)
})

it.each([
  { action: feedBtn, item: '猫条', hunger: 70, mood: 100, mid: 94 },
  { action: playBtn, item: '毛线球', hunger: 100, mood: 78, mid: 94 }
])('$action 未满 100 可留在托盘连续互动，满 100 后自动隐藏', async s => {
  const g = await room([cat(s.hunger, s.mood)], { [s.item]: 2 })
  g.focus()
  g.tapLabel(s.action)
  g.step(200)
  g.tapLabel(s.item)
  expect(g.restored().cats[0][s.action === feedBtn ? 'hunger' : 'mood']).toBe(s.mid)
  expect(g.labels.has(s.action)).toBe(true)
  g.tapLabel(s.item)
  expect(g.restored().cats[0][s.action === feedBtn ? 'hunger' : 'mood']).toBe(100)
  expect(g.labels.has(s.action)).toBe(false)
})

it.each([
  [feedBtn, '快捷喂食', '背包里还没有零食啦~', '去小店买零食 ›', '猫条', '毛线球'],
  [playBtn, '快捷陪玩', '还没有逗猫玩具哦~', '去小店买玩具 ›', '毛线球', '猫条']
])('空库存的%s可一键进入对应互动商店', async (action, tray, message, shopBtn, first, other) => {
  const g = await room([cat(60, 60)], { [other]: 1, [first]: 0 })
  g.focus()
  g.tapLabel(action)
  g.step(200)
  expect(g.labels.has(message)).toBe(true)
  g.tapLabel(shopBtn)
  g.step(200)
  expect(g.labels.has('和 橘宝 互动')).toBe(true)
  expect(g.labels.has(first)).toBe(true)
  expect(g.labels.has(other)).toBe(false)
  expect(g.labels.has(tray)).toBe(false)
})

it('横滑到最后一张卡，滑动不误喂，关闭钮和托盘外空白都能收起', async () => {
  const snacks = items.filter(item => item.kind === 'snack').map(i => i.name)
  const last = snacks[snacks.length - 1]
  const g = await room([cat(0, 60)], Object.fromEntries(snacks.map(name => [name, 2])))
  g.focus()
  g.tapLabel(feedBtn)
  g.step(200)
  expect(g.labels.has(last)).toBe(false)
  for (let i = 0; i < 5; i++) {
    g.send('down', 345, 785); g.send('move', 40, 785); g.send('up', 40, 785)
    g.step(80)
  }
  expect(g.restored().cats[0].hunger).toBe(0)
  expect(g.labels.has(snacks[0])).toBe(false)
  g.tapLabel(last)
  expect(g.restored().inventory[last]).toBe(1)
  g.tap(365, 715)
  expect(g.labels.has('快捷喂食')).toBe(false)
  g.tapLabel(feedBtn)
  g.step(200)
  g.tap(385, 300)
  expect(g.labels.has('快捷喂食')).toBe(false)
})

it('托盘入场时点击画面上的关闭钮，不应选中下方的卡片或留下托盘', async () => {
  const snacks = items.filter(i => i.kind === 'snack').slice(0, 5)
  const g = await room([cat(60, 61)], Object.fromEntries(snacks.map(i => [i.name, 1])))
  g.focus()
  g.tapLabel(feedBtn)
  g.step(60)
  const title = g.labels.get('快捷喂食')!
  g.tap(365, title.y - 13.5)
  expect.soft(g.labels.has('快捷喂食')).toBe(false)
  expect(g.restored().inventory[snacks[4].name]).toBe(1)
})

it('390×600 的 3F 原画上，快捷托盘与聚焦猫脚底分离', async () => {
  const g = await room([cat(60, 60)], {}, 600)
  g.tap(215, 27); g.tap(215, 27)
  expect(g.labels.has('3F 休息层')).toBe(true)
  g.focus()
  g.tapLabel(feedBtn)
  g.step(200)
  const trayTop = g.labels.get('快捷喂食')!.y - 18.5
  expect(g.body().feet).toBeLessThanOrEqual(trayTop)
})

it('房间仍在横向惯性滚动时点头像，聚焦完成后应稳定居中', async () => {
  const g = await room([cat(60, 60)])
  g.send('down', 285, 360)
  g.step(24)
  g.send('move', 160, 360)
  g.send('up', 160, 360)
  vi.advanceTimersByTime(16)
  g.tap(36, 238)
  for (let i = 0; i < 25; i++) g.step(32)
  expect(g.body().x).toBeCloseTo(195, 0)
})

it('喂食完成几秒后，数值增量反馈消失并保留猫咪状态', async () => {
  const g = await room([cat(60, 60)], { 猫条: 1 })
  g.focus()
  g.tapLabel(feedBtn)
  g.step(200)
  g.tapLabel('猫条')
  const change = '饱食 +24 · 心情 +6'
  expect(g.labels.has(change)).toBe(true)
  g.step(10000)
  expect(g.labels.has(fullLine)).toBe(true)
  expect(g.labels.has(change)).toBe(false)
})

it.each(['happy', 'emo', 'hungry', 'neutral', 'toast'] as const)('%s 气泡在两侧屏边、测宽失效和弹出峰值时仍可绘制', mood => {
  const { ctx, labels } = canvas()
  let points = 0
  const check = (...values: (number | boolean | undefined)[]) => {
    if (values.some(v => typeof v === 'number' && !Number.isFinite(v))) throw new Error('非有限绘图参数 ' + values)
    points++
  }
  for (const key of ['arc', 'arcTo', 'moveTo', 'lineTo', 'quadraticCurveTo', 'bezierCurveTo', 'fillRect'] as const) {
    ctx[key] = check
  }
  ctx.measureText = () => ({ width: NaN }) as TextMetrics
  const text = mood === 'toast' ? '饱食 +24 · 心情 +6' : '主人，我今天很开心~'
  for (const cx of [-90, 480]) {
    for (const age of [0, 161, 300]) {
      labels.clear()
      if (mood === 'toast') {
        bubbles.drawRibbonToast(ctx, 195, 108, text, 500, 1300, age)
      } else {
        const r = bubbles.drawSpeechBubble(ctx, {
          cx, bottomY: 200, text, subText: mood === 'neutral' ? undefined : '蹭蹭主人~',
          mood, now: 1300, ageMs: age, tailTargetX: cx, compact: mood === 'neutral'
        })
        expect(r.x).toBeGreaterThanOrEqual(0)
        expect(r.x + r.w).toBeLessThanOrEqual(390)
        expect(r.w).toBeGreaterThan(0)
      }
      const center = labels.get(text)!
      expect(center.x).toBeGreaterThan(0)
      expect(center.x).toBeLessThan(390)
      expect(center.y).toBeGreaterThan(86)
      expect(center.y).toBeLessThan(600)
    }
  }
  expect(points).toBeGreaterThan(0)
})

it.each([
  { floor: 0, wall: .715, back: [.235, .705], front: [.075, .925] },
  { floor: 1, wall: .722, back: [.245, .825], front: [.075, .925] },
  { floor: 2, wall: .762, back: [.175, .715], front: [.075, .925] },
  { floor: 3, wall: .715, back: [.205, .710], front: [.075, .925] }
])('楼层 $floor 在缩小、放大和两端镜头下聚焦，落脚留在原画梯形内，按钮避开顶栏与左栏', f => {
  const h = 844
  const save = newSave()
  save.cats = [cat(60, 60)]
  save.tutorials.homeGuideDone = true
  const scene = new CatHomeScene(save, 0)
  scene.enterFloor(f.floor, 0)
  setTreehouseAsset(TREEHOUSE_ASSETS[f.floor + 1].id, { width: 1152, height: 720 } as HTMLImageElement)
  const { ctx } = canvas()
  const cats = vi.spyOn(art, 'drawCat')
  const buttons = vi.spyOn(bubbles, 'drawQuickActionBtn')
  for (const zoom of [.55, 1, 1.2]) {
    for (const pan of [-3000, 3000]) {
      scene.setRoomZoom(zoom, h)
      scene.scrollRoomBy(pan, h)
      scene.focusCat(save.cats[0].id, h, 1000)
      for (let t = 1000; t <= 2000; t += 40) scene.stepScroll(t, h)
      cats.mockClear()
      buttons.mockClear()
      scene.draw(ctx, h, { x: 0, y: 0, w: 390, h }, 2000)
      const [,,, x, y, scale] = cats.mock.calls[0]
      expect(x).toBeCloseTo(195, 0)
      const feet = scene.screenToWorld({ x, y: y + 62 * scale }, h)
      const d = (feet.y / h - f.wall) / (.96 - f.wall)
      expect(d).toBeGreaterThanOrEqual(0)
      expect(d).toBeLessThanOrEqual(1)
      const nx = feet.x / scene.roomWidth(h)
      expect(nx).toBeGreaterThan(f.back[0] + d * (f.front[0] - f.back[0]))
      expect(nx).toBeLessThan(f.back[1] + d * (f.front[1] - f.back[1]))
      expect(buttons.mock.calls).toHaveLength(2)
      for (const [, r, kind] of buttons.mock.calls) {
        expect(r.x).toBeGreaterThan(66)
        expect(r.y).toBeGreaterThan(86)
        expect(r.x + r.w).toBeLessThan(322)
        expect(scene.actionAt({ x: r.x + r.w / 2, y: r.y + r.h / 2 }, h, 2000)).toBe('quick-' + kind)
      }
    }
  }
})
