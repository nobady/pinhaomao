import { readFileSync } from 'node:fs'
import { afterEach, expect, it, vi } from 'vitest'
import { newCat } from '../src/core/catCare'
import { newSave } from '../src/core/storage'
import { AdoptionModal } from '../src/render/adoptionModal'
import type { Ctx } from '../src/render/drawUtils'
import { HOME_BOTTOM_ICONS_IMAGE, HomeMapScene } from '../src/render/homeMapScene'
import { adScale, mascotPose, PopupLayer, popupPose, rewardPose } from '../src/render/popupMotion'
import { currencyPill, popupButton, popupFont, popupText, setPopupFontFamily } from '../src/render/popupStyle'
import { POPUP_ART_RECTS, popupIcon, setPopupArtAtlas, setTimeoutCatSprite, TIMEOUT_CAT_CELL } from '../src/render/popupIcons'
import { PuzzleScene } from '../src/render/puzzleScene'
import { levels } from '../src/data/levels'
import { clearCatSprites, setCatSprite } from '../src/render/catArt'
import { createTTAdapter, type MiniGame } from '../src/platform/ttAdapter'
import { createWebAdapter } from '../src/platform/webAdapter'
import { breeds } from '../src/data/cats'

afterEach(() => {
  // 避免已注入的贴图或字体影响后续冷启动及矢量回退断言。
  setPopupArtAtlas()
  setTimeoutCatSprite()
  setPopupFontFamily()
  clearCatSprites()
  vi.unstubAllGlobals()
})

const bounds = { x: 0, y: 0, w: 390, h: 844 }
const frame = { elapsed: 1000, pressure: 0 }

// 按路径检查实际命令，避免仅凭源码中存在一条实心填充就错误放行另一条渐变路径。
function recorder() {
  const text: { value: string; font: string; color: string; alpha: number; x: number; y: number }[] = []
  const outlines: { value: string; color: string; width: number }[] = []
  const gradients: string[][] = []
  const unsafe: string[][] = []
  const colors: string[] = []
  const clips: number[][] = []
  const borders: { color: string; width: number }[] = []
  const images: { args: number[]; alpha: number }[] = []
  let opaque = false
  const gradient = () => {
    const stops: string[] = []
    return { stops, addColorStop: (_: number, v: string) => stops.push(v) }
  }
  const stack: number[] = []
  const ctx = new Proxy({
    globalAlpha: 1,
    save() { stack.push(ctx.globalAlpha) },
    restore() { ctx.globalAlpha = stack.pop() ?? 1 },
    beginPath() { opaque = false },
    createLinearGradient: gradient,
    createRadialGradient: gradient,
    fill() {
      const fill = ctx.fillStyle
      if (typeof fill === 'string') {
        colors.push(fill)
        opaque = /^#[0-9a-f]{6}$/i.test(fill)
      } else {
        // 只认可当前路径的实色铺底，不能把之前阴影或高光的填充算进来。
        const stops = (fill as unknown as { stops: string[] }).stops
        gradients.push(stops)
        if (!opaque) unsafe.push(stops)
      }
    },
    stroke() { borders.push({ color: String(ctx.strokeStyle), width: ctx.lineWidth }) },
    arcTo(...p: number[]) { clips.push(p) },
    fillRect() { colors.push(String(ctx.fillStyle)) },
    fillText(value: string, x: number, y: number) {
      text.push({ value, x, y, color: String(ctx.fillStyle), font: ctx.font, alpha: ctx.globalAlpha })
    },
    strokeText(value: string) { outlines.push({ value, color: String(ctx.strokeStyle), width: ctx.lineWidth }) },
    measureText: (s: string) => ({ width: s.length * 6 }),
    drawImage(_: CanvasImageSource, ...args: number[]) { images.push({ args, alpha: ctx.globalAlpha }) }
  }, { get(target, prop) { return prop in target ? Reflect.get(target, prop) : () => {} } }) as unknown as Ctx
  return { ctx, colors, unsafe, gradients, text, outlines, clips, images, borders }
}

const panels = [
  ['checkIn', '七日签到'], ['unlockAll', '解锁全部关卡'], ['welfare', '福利礼包'],
  ['stamina', '爱心补充'], ['adoption', '猫咪领养中心']
] as const

it.each(panels)('%s 共享标题、关闭钮、遮罩和圆体，全部渐变在实心底之上', (key, title) => {
  const save = newSave()
  save.tutorials.puzzleDone = true
  save.stamina.hearts = 3
  save.checkIn.claimedDays = 3
  save.unlockedLevel = 3
  save.cats = [newCat('orange', '大橘', 10)]
  const rec = recorder()
  const map = new HomeMapScene(save)
  const layer = new PopupLayer()
  layer.draw(rec.ctx, bounds, 844, 0, key, (c, f) => {
    if (key === 'adoption') new AdoptionModal(save).draw(c, 844, 0, f)
    else {
      map.open(key)
      map.drawPanel(c, 844, 0, f, key)
    }
  })
  expect(rec.colors).toContain('rgba(106,61,68,.19)')
  expect(rec.colors).toContain('#FFF8EE')
  expect(rec.gradients).toContainEqual(['#FFB5BF', '#FA6683'])
  expect(rec.gradients).toContainEqual(['#FFD5E2', '#F4A2BC'])
  expect(rec.borders).toContainEqual({ color: '#7E5849', width: 2.6 })
  expect(rec.unsafe).toEqual([])
  expect(rec.gradients.flat().every(v => /^#[0-9A-F]{6}$/i.test(v))).toBe(true)
  expect(rec.text.find(t => t.value === title)).toMatchObject({ color: '#5B3B31', font: expect.stringMatching(/^700 2[26]px/) })
  for (const t of rec.text) {
    expect(t.font).toContain('"Nunito", "PingFang SC"')
    expect(t.value).not.toMatch(/[\p{Extended_Pictographic}✓✔]/u)
  }
  if (key === 'adoption') {
    // 只允许里程碑行出现 6 个半径 7.25 的圆角节点，每个由四段圆弧组成。
    expect(rec.clips.filter(v => v[4] === 7.25 && Math.abs(v[1] - 438) < 8)).toHaveLength(24)
    expect(rec.gradients).toContainEqual(['#7ED69B', '#4FBF7A'])
    expect(rec.colors).toContain('#F0E2DC')
  }
})

it('弹窗与动态消息不混入系统表情或依赖不兼容的画布 API', () => {
  for (const file of ['render/popupStyle', 'render/popupMotion', 'render/popupIcons', 'render/adoptionModal', 'render/homeMapScene', 'game/gameApp']) {
    const source = readFileSync(new URL('../src/' + file + '.ts', import.meta.url), 'utf8')
    expect(source, file).not.toMatch(/[\p{Extended_Pictographic}✓✔]|\.(?:shadowBlur|filter)\s*=|\.(?:roundRect|setLineDash)\s*\(/u)
  }
})

it('签到七天均为彩色，广告按钮按用途着色，禁用后移除高光和描边', () => {
  const save = newSave()
  save.checkIn.claimedDays = 3
  const rec = recorder()
  const map = new HomeMapScene(save)
  map.open('checkIn')
  map.drawPanel(rec.ctx, 844, 1, frame, 'checkIn')
  expect(rec.colors).toEqual(expect.arrayContaining(['#D7F0D1', '#FCDDE6', '#FDF0C0', '#FFDFE6']))
  for (let i = 1; i <= 7; i++) expect(rec.text.find(t => t.value === '第' + i + '天')?.alpha).toBe(1)
  expect(rec.text.filter(t => t.value === '已领取')).toHaveLength(3)
  expect(rec.text.filter(t => t.value === '可领')).toHaveLength(1)
  expect(rec.outlines).toContainEqual({ value: '领取今日奖励', width: 3.4, color: '#692F20' })
  const r = { x: 5, y: 5, w: 210, h: 44 }
  for (const enabled of [true, false]) {
    const result = recorder()
    popupButton(result.ctx, r, frame, 'ad', '看广告', 'yellow', { enabled, icon: 'play' })
    expect(result.text[0].color).toBe(enabled ? '#FFFFFF' : '#84665E')
    expect(result.colors.includes('rgba(255,255,255,.24)')).toBe(enabled)
    if (enabled) {
      expect(result.gradients).toContainEqual(['#FFF1A7', '#FFB444'])
      expect(result.outlines).toContainEqual({ value: '看广告', width: 3.4, color: '#692F20' })
    }
  }
})

it.each([600, 667, 844])('%i 高度下实际点击四角，五窗关闭、主按钮和改名热区至少 44×44', h => {
  const save = newSave()
  save.stamina.hearts = 2
  save.coins = 600
  save.unlockedLevel = 3
  const map = new HomeMapScene(save)
  const hit = (x: number, y: number, expected: string, modal?: AdoptionModal) => {
    for (const dx of [-21.999, 21.999]) for (const dy of [-21.999, 21.999]) {
      const point = { x: x + dx, y: y + dy }
      expect(modal ? modal.actionAt(point, h) : map.actionAt(point, h, 1)).toBe(expected)
    }
  }
  const mid = h / 2
  hit(110, 26, 'stamina')
  for (const key of ['checkIn', 'unlockAll', 'welfare', 'stamina'] as const) {
    map.open(key)
    // 关闭热区按面板自身上沿校准，四角都必须落在同一动作上。
    hit(key === 'stamina' ? 328 : 334, mid - (key === 'stamina' ? 124 : key === 'welfare' ? 114 : 145), 'panel-close')
    if (key === 'checkIn') hit(195, mid + 218.5, 'claim-checkIn')
    if (key === 'unlockAll') hit(195, mid + 129, 'unlock-all-ad')
    if (key === 'stamina') hit(195, mid + 151.5, 'heart-ad')
    if (key === 'welfare') {
      hit(301, mid + 37, 'shop-ad')
      hit(301, mid + 122, 'heart-ad')
    }
    map.close()
  }
  // 600px 高时领养中心略微缩小，测量的是视口坐标而非缩放前的局部尺寸。
  const s = Math.min(1, (h - 20) / 586)
  const modal = new AdoptionModal(save)
  const localHit = (x: number, y: number, expected: string) => hit(195 + (x - 195) * s, mid + (y - 284) * s, expected, modal)
  localHit(338, 33, 'dismiss')
  localHit(124, 284, 'edit-name')
  localHit(289, 284, 'rename')
  localHit(166, 345, 'breed-calico')
  localHit(195, 515, 'confirm')
  save.cats.push(newCat('orange', '大橘', 1))
  localHit(115, 515, 'adopt-ad')
  localHit(280, 515, 'confirm-coins')
})

it('220ms 回弹、150ms 淡出、猫摇晃两次、广告呼吸、80ms 压下与释放均按帧时钟结束', () => {
  expect(popupPose(0).scale).toBeCloseTo(.92)
  expect(popupPose(0).alpha).toBe(0)
  expect(popupPose(130).scale).toBeGreaterThan(1)
  expect(popupPose(220)).toEqual({ scale: 1, alpha: 1 })
  expect(popupPose(75, true).alpha).toBe(.5)
  expect(popupPose(150, true)).toEqual({ scale: .95, alpha: 0 })
  expect(mascotPose(0).y).toBeLessThan(0)
  expect([67, 202, 337, 472].map(t => Math.sign(mascotPose(t).tilt))).toEqual([1, -1, 1, -1])
  expect(mascotPose(540).tilt).toBeCloseTo(0)
  expect([0, 1000, 2000].map(adScale)).toEqual([1, 1.02, 1])
  const layer = new PopupLayer()
  layer.press('claim-checkIn', 10)
  expect([10, 50, 90].map(t => layer.frame(t).pressure)).toEqual([0, .5, 1])
  layer.press(undefined, 90)
  expect(layer.frame(170).pressure).toBe(0)
})

it('退场复用最后一次合成图，重开打断旧淡出，离屏失败仍然直绘', () => {
  const rec = recorder(), off = recorder()
  const create = vi.fn(() => ({ width: 780, height: 1200, getContext: () => off.ctx }))
  const layer = new PopupLayer(create)
  const paint = vi.fn()
  layer.draw(rec.ctx, bounds, 844, 0, 'checkIn', paint)
  layer.draw(rec.ctx, bounds, 844, 220, 'checkIn', paint)
  layer.draw(rec.ctx, bounds, 844, 300)
  layer.draw(rec.ctx, bounds, 844, 375)
  expect(rec.images.map(i => i.alpha)).toEqual([0, 1, 1, .5])
  expect(paint).toHaveBeenCalledTimes(2)
  layer.draw(rec.ctx, bounds, 844, 400, 'welfare', paint)
  expect(rec.images.at(-1)?.alpha).toBe(0)
  layer.draw(rec.ctx, bounds, 844, 650)
  layer.draw(rec.ctx, bounds, 844, 800)
  expect(layer.visible).toBe(false)
  expect(create).toHaveBeenCalledTimes(1)
  const fallback = new PopupLayer(() => { throw new Error('离屏不足') })
  fallback.draw(rec.ctx, bounds, 844, 500, 'welfare', paint)
  // 只检查对象身份，代理会为未知属性返回新函数，不能用递归相等比较。
  expect(paint.mock.lastCall?.[0]).toBe(rec.ctx)
})

it.each(['fish', 'heart'] as const)('%s 从奖励卡沿弧线飞 500ms，随后目标数字放大并归位', kind => {
  const flight = { start: 100, amount: 1, kind, x: 68, offsetY: 122 }
  const endX = kind === 'fish' ? 187 : 73
  const pose = (t: number) => rewardPose(flight, 844, 100 + t, endX, 26)
  expect(pose(0)).toMatchObject({ x: 68, y: 544, flying: true })
  expect(pose(250).y).toBeLessThan((544 + 26) / 2)
  expect(pose(500)).toMatchObject({ x: endX, y: 26, flying: false })
  expect(pose(640).jump).toBeCloseTo(1.18)
  expect(pose(780)).toMatchObject({ jump: 1, done: true })
})

it('顶栏时间在比例数字字体下保持相同横坐标，胶囊渐变也先铺实底', () => {
  const { ctx, text, unsafe } = recorder()
  ctx.measureText = v => ({ width: v === '1' ? 4 : v.length * 8 } as TextMetrics)
  for (const value of ['00:11:11', '00:08:08']) popupText(ctx, value, 100, 30)
  expect(text.slice(0, 8).map(t => t.x)).toEqual(text.slice(8).map(t => t.x))
  currencyPill(ctx, { x: 0, y: 0, w: 78, h: 34 }, 'fish', 100090)
  expect(unsafe).toEqual([])
})

it('图鉴与主页切换时选中按钮上浮 3px 且三枚猫头/枕形底栏图标保持清晰满不透明度', () => {
  const map = new HomeMapScene(newSave())
  const atlas = { width: 720, height: 180 } as HTMLImageElement
  const images = new Map([[HOME_BOTTOM_ICONS_IMAGE, atlas]])
  const samples = (section: 'map' | 'album') => {
    const rec = recorder()
    map.section = section
    map.draw(rec.ctx, 844, bounds, 10, images)
    return rec.images.slice(-3)
  }
  const home = samples('map'), album = samples('album')
  expect(home.map(i => i.alpha)).toEqual([1, 1, 1])
  expect(album.map(i => i.alpha)).toEqual([1, 1, 1])
  expect(home[0].args[5] - album[0].args[5]).toBeCloseTo(3)
  expect(album[1].args[5] - home[1].args[5]).toBeCloseTo(3)
})

// 直接读取源文件的 IHDR，替换错图时即使渲染器成功回退也要让测试失败。
it('九张手绘素材均在实际 PNG 边界内，矩形无空区域或相互重叠', () => {
  const file = readFileSync(new URL('../public/ui/popup-art.png', import.meta.url))
  expect(file.toString('ascii', 1, 4)).toBe('PNG')
  const width = file.readUInt32BE(16), height = file.readUInt32BE(20)
  expect([width, height]).toEqual([638, 513])
  const rects = Object.values(POPUP_ART_RECTS)
  expect(rects).toHaveLength(9)
  rects.forEach(([x, y, w, h], i) => {
    expect([x, y, w, h].every(Number.isInteger)).toBe(true)
    expect(x >= 0 && y >= 0 && w > 0 && h > 0).toBe(true)
    expect(x + w).toBeLessThanOrEqual(width)
    expect(y + h).toBeLessThanOrEqual(height)
    for (const [a, b, u, v] of rects.slice(0, i)) {
      expect(x + w <= a || a + u <= x || y + h <= b || b + v <= y).toBe(true)
    }
  })
})

it('四个活动窗按原图等比取样，签到七天奖品和两张福利卡与实际发奖一致', () => {
  const art = POPUP_ART_RECTS
  setPopupArtAtlas({ naturalWidth: 638, naturalHeight: 513 } as HTMLImageElement)
  const map = new HomeMapScene(newSave())
  function samples(key: 'checkIn' | 'welfare' | 'stamina' | 'unlockAll') {
    const rec = recorder()
    map.open(key)
    map.drawPanel(rec.ctx, 600, 123, frame, key)
    expect(rec.unsafe).toEqual([])
    return rec.images.map(({ args }) => {
      expect(args[6] / args[7]).toBeCloseTo(args[2] / args[3])
      return args.slice(0, 4)
    })
  }
  expect(samples('checkIn')).toEqual([art.cat_checkin, art.icon_fish, art.icon_snack_cat, art.icon_bulb,
    art.big_heart, art.icon_fish, art.icon_snack_bar, art.icon_bulb])
  expect(samples('unlockAll')).toEqual([art.cat_unlock])
  expect(samples('welfare')).toEqual([art.cat_welfare, art.icon_fish, art.big_heart])
  expect(samples('stamina')).toEqual([art.cat_heart, art.big_heart])
})

it('图集缺席、尺寸异常、纹理失效和重置后都能当帧画出矢量爱心', () => {
  const atlas = { width: 638, height: 513 } as HTMLImageElement
  const rec = recorder()
  const draw = () => popupIcon(rec.ctx, 'heart', 100, 100, 124)
  draw()
  setPopupArtAtlas({ width: 1, height: 1 } as HTMLImageElement)
  draw()
  setPopupArtAtlas(atlas)
  draw()
  expect(rec.images).toHaveLength(1)
  expect(rec.images[0].args.slice(6)).toEqual([124, 106.02])
  rec.ctx.drawImage = () => { throw new Error('纹理已回收') }
  draw()
  setPopupArtAtlas()
  draw()
  expect(rec.colors.filter(v => v === '#F75969')).toHaveLength(4)
  expect(rec.unsafe).toEqual([])
})

it('领养卡六个品种各自读取主包整帧，切换选择后仍然等比且全不透明', () => {
  const rec = recorder()
  const sprites = breeds.map(() => ({ width: 640, height: 480 } as HTMLImageElement))
  breeds.forEach((b, i) => setCatSprite(b.id, sprites[i]))
  const modal = new AdoptionModal(newSave())
  modal.choose('breed-silver')
  const draw = vi.spyOn(rec.ctx, 'drawImage')
  modal.draw(rec.ctx, 600, 100, frame)
  // 排除动态预览大猫，只核对卡片中完整的 160×160 坐姿帧。
  const cards = draw.mock.calls.filter(args => args.length === 9 && Number(args[7]) <= 60)
  expect(cards).toHaveLength(6)
  cards.forEach((args, i) => {
    expect(args[0]).toBe(sprites[i])
    expect(args.slice(1, 5)).toEqual([0, 0, 160, 160])
    expect(args[7]).toBe(args[8])
    expect(args[7]).toBeGreaterThanOrEqual(50)
  })
  expect(rec.images.every(img => img.alpha === 1)).toBe(true)
  expect(rec.colors).toContain('#FFB1CA')
})

it('默认沿用项目系统圆体字族，自定义字体注入与重置均安全生效', () => {
  const fallback = popupFont(19, 700)
  expect(fallback).toMatch(/^700 19px "Nunito", "PingFang SC"/)
  setPopupFontFamily('宿主字体 88')
  const map = new HomeMapScene(newSave())
  for (const [key] of panels) {
    const rec = recorder()
    if (key === 'adoption') new AdoptionModal(newSave()).draw(rec.ctx, 844, 0, frame)
    else map.drawPanel(rec.ctx, 844, 0, frame, key)
    expect(rec.text.length).toBeGreaterThan(0)
    for (const t of rec.text) expect(t.font).toContain('px "宿主字体 88", "Nunito"')
  }
  setPopupFontFamily(' ')
  expect(popupFont(19, 700)).toBe(fallback)
  setPopupFontFamily()
  expect(popupFont(19, 700)).toBe(fallback)
})

it('抖音以包内路径注册并传回宿主分配名，空值、接口缺席和同步异常均安全降级', async () => {
  const api: MiniGame = {
    createImage: vi.fn(), createCanvas: () => ({ width: 0, height: 0, getContext: () => null }),
    onTouchStart: vi.fn(), onTouchEnd: vi.fn(), onTouchMove: vi.fn()
  }
  const path = 'ui/popup-round.ttf'
  const adapter = createTTAdapter(api)
  await expect(adapter.loadFont!(path)).resolves.toBeUndefined()
  const load = vi.fn(() => 'tt-family-891')
  api.loadFont = load
  await expect(adapter.loadFont!(path)).resolves.toBe('tt-family-891')
  expect(load).toHaveBeenCalledExactlyOnceWith(path)
  api.loadFont = () => ''
  await expect(adapter.loadFont!(path)).resolves.toBeUndefined()
  api.loadFont = () => { throw new Error('不支持字体') }
  await expect(adapter.loadFont!(path)).resolves.toBeUndefined()
})

it('Web 只有在字体解码且注册成功后才返回字体名', async () => {
  const add = vi.fn(), load = vi.fn().mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('解码失败'))
  vi.stubGlobal('document', { querySelector: () => ({}), fonts: { add } })
  vi.stubGlobal('FontFace', undefined)
  const adapter = createWebAdapter()
  const path = 'ui/popup-round.ttf'
  await expect(adapter.loadFont!(path)).resolves.toBeUndefined()
  const face = { load }
  const ctor = vi.fn(() => face)
  vi.stubGlobal('FontFace', ctor)
  await expect(adapter.loadFont!(path)).resolves.toBe('PinhaomaoRound')
  expect(ctor).toHaveBeenCalledWith('PinhaomaoRound', 'url(ui/popup-round.ttf)')
  expect(add).toHaveBeenCalledExactlyOnceWith(face)
  await expect(adapter.loadFont!(path)).resolves.toBeUndefined()
  expect(add).toHaveBeenCalledTimes(1)
})

it('短屏四只顶饰进场、回弹和呼吸均在离屏画布内，爪子与面板相接', () => {
  setPopupArtAtlas({ width: 638, height: 513 } as HTMLImageElement)
  const map = new HomeMapScene(newSave())
  // 最矮逻辑高度为 600，375×600 的安全区换算后为 624，离屏合成高度固定为 600。
  for (const h of [600, 624]) {
    for (const key of ['checkIn', 'unlockAll', 'stamina', 'welfare'] as const) {
      for (const elapsed of [0, 25, 67, 130, 202, 337, 472, 540, 1290]) {
        const { ctx } = recorder()
        const moves: number[][] = []
        ctx.translate = (x, y) => moves.push([x, y])
        let top = Infinity
        ctx.drawImage = (_img, ...args: number[]) => {
          // 首次采样为顶饰。把绕前爪旋转后的两个上角投影回合成层，取较高的一个。
          if (top !== Infinity) return
          const pose = mascotPose(elapsed)
          const anchorY = moves.at(-1)![1]
          const [x, y, w, height] = args.slice(4)
          top = anchorY + y * pose.breath * Math.cos(pose.tilt) - Math.abs(w / 2 * Math.sin(pose.tilt))
          expect(x + w / 2).toBeCloseTo(0)
          expect(y + height).toBeGreaterThan(0)
        }
        map.drawPanel(ctx, h, 0, { elapsed, pressure: 0 }, key)
        expect(Number.isFinite(top)).toBe(true)
        expect(top - (h / 2 - 300)).toBeGreaterThan(8)
      }
    }
  }
})

function timeoutFixture() {
  const save = newSave()
  save.tutorials.puzzleDone = true
  save.stamina.hearts = 3
  const scene = new PuzzleScene(levels[0], save)
  const base = recorder()
  scene.modal = undefined
  scene.draw(base.ctx, 1000, undefined, bounds)
  scene.modal = 'timeout'
  scene.timeoutOpenedAt = 1000
  scene.timeoutHeartsBefore = 4
  scene.timeoutHeartsAfter = 3
  scene.timeoutHeartBroken = true
  scene.timeoutLoss = '挑战失败，扣除 1 颗爱心'
  expect(scene.animating(1500)).toBe(true)

  setTimeoutCatSprite({ width: 520, height: 360 } as HTMLImageElement)
  return (offset: number) => {
    const rec = recorder()
    const { ctx } = rec
    // 只取水滴实底填充前的局部平移和缩放，排除按钮呼吸、爱心碎片和白色高光。
    const drops: { x: number; y: number; sx: number; sy: number; alpha: number }[] = []
    let x = 0, y = 0, sx = 1, sy = 1
    ctx.translate = (tx, ty) => { x = tx; y = ty }
    ctx.scale = (a, b) => { sx = a; sy = b }
    const fill = ctx.fill
    ctx.fill = () => {
      if (ctx.fillStyle === '#9BD8FD') drops.push({ x, y, sx, sy, alpha: ctx.globalAlpha })
      fill()
    }
    scene.draw(ctx, 1000 + offset, undefined, bounds)
    // 逐帧与原拼图页比对，任何新增的无实底渐变都会报错。
    expect(rec.unsafe, offset + 'ms').toEqual(base.unsafe)
    expect(rec.gradients.filter(g => g[0] === '#E2F6FF')).toEqual(
      drops.map(() => ['#E2F6FF', '#9BD8FD', '#65B5EE']))
    const cat = rec.images.filter(img => img.args.at(-2) === 154)
    return { ...rec, cat, drops }
  }
}

it('时间到啦使用四格布偶猫，入场、爱心碎裂与循环各阶段均兼容 Helium', () => {
  const file = readFileSync(new URL('../public/ui/timeout-cat.png', import.meta.url))
  expect(file.toString('ascii', 1, 4)).toBe('PNG')
  expect([file.readUInt32BE(16), file.readUInt32BE(20)]).toEqual([520, 360])
  expect(TIMEOUT_CAT_CELL).toEqual({ w: 260, h: 180 })
  const source = readFileSync(new URL('../src/render/puzzleScene.ts', import.meta.url), 'utf8')
  // 仅检查失败弹窗区域，通关奖励等无关页面保留原有文案。
  expect(source.slice(source.indexOf('private drawTimeoutCat('))).not.toMatch(/[\p{Extended_Pictographic}✓✔]|\.(?:shadowBlur|filter)\s*=|\.(?:roundRect|setLineDash)\s*\(/u)
  const sample = timeoutFixture()
  for (const offset of [0, 350, 510, 690, 1260, 2400]) {
    const rec = sample(offset)
    expect(rec.cat).toHaveLength(1)
    expect(rec.text.map(t => t.value)).toEqual(expect.arrayContaining(['时间到啦', '挑战失败，扣除 1 颗爱心', '看广告续时 +1分钟', '重新挑战', '返回主页']))
  }
  // 4.35s 起每 2.8s 循环，前 1.5s 睁眼，随后闭眼再恢复。
  for (const [offset, sx, sy] of [[250, 0, 0], [2200, 260, 0], [5500, 0, 180], [9000, 260, 180], [9950, 0, 180]]) {
    const rec = sample(offset)
    expect(rec.cat.map(img => img.args)).toEqual([[sx, sy, 260, 180, 118, 110, 154, 107]])
    expect(rec.cat[0].alpha).toBeCloseTo(Math.min(1, offset / 350))
    expect(rec.colors.filter(c => c === 'rgba(160,222,255,.46)')).toHaveLength(sx ? 2 : 0)
  }
  // 旧单图不能被当作图集裁切。
  setTimeoutCatSprite({ width: 320, height: 221 } as HTMLImageElement)
  expect(sample(4100).cat.map(img => img.args)).toEqual([[118, 110, 154, 107]])
})

it('闭眼淡切与垂耳叹气有中间帧，回弹时爪底始终停在同一高度', () => {
  const sample = timeoutFixture()
  for (const offset of [1530, 5930, 7000]) {
    expect(sample(offset).cat.map(img => img.alpha)).toEqual([1, 0.5])
  }
  const mid = sample(4100).cat
  expect(mid.map(img => img.args.slice(0, 2))).toEqual([[260, 0], [260, 135], [0, 180], [0, 315]])
  expect(mid[0].args[5]).toBeCloseTo(111.8)
  expect(mid[2].alpha).toBeCloseTo(0.5)
  for (const offset of [3900, 4100, 4300]) {
    const paws = sample(offset).cat.filter(img => img.args[3] === 45)
    expect(paws).toHaveLength(2)
    for (const { args } of paws) {
      expect(args[5]).toBe(mid[1].args[5])
      expect(args[5] + args[7]).toBeCloseTo(217)
    }
  }
  expect(sample(4350).cat[0].args[5]).toBe(110)
})

it('双眼相隔 300ms 蓄泪，水滴滑过胶囊后垂直加速、淡出、间歇再现', () => {
  const sample = timeoutFixture()
  const left = 118 + 154 * 0.33, right = 118 + 154 * 0.67
  const eyeY = 110 + 107 * 0.62
  const growing = sample(2700).drops
  expect(growing).toHaveLength(1)
  expect(growing[0].x).toBeCloseTo(left)
  expect(growing[0].y).toBeCloseTo(eyeY + 2)
  expect(growing[0].sx).toBeCloseTo(0.5)
  const [full, delayed] = sample(2900).drops
  expect(full.y).toBeCloseTo(eyeY + 4)
  expect(full.sx).toBe(1)
  expect(delayed.x).toBeCloseTo(right)
  expect(delayed.sx).toBeLessThan(full.sx)
  const slide = sample(3550)
  expect(slide.borders.some(b => b.color === 'rgba(158,219,253,.55)')).toBe(true)
  const edge = slide.drops[0]
  expect(edge.x).toBeLessThan(left)
  expect(edge.y).toBeCloseTo(eyeY + 48)
  expect(edge.sy).toBeCloseTo(1.25)
  const falling = [3650, 3750, 3850].map(t => sample(t).drops[0])
  expect(falling.every(d => d.x === edge.x)).toBe(true)
  expect(falling[2].y - falling[1].y).toBeGreaterThan(falling[1].y - falling[0].y)
  expect(falling[2].alpha).toBeLessThan(falling[0].alpha)
  expect(sample(3979).drops[0].y).toBeCloseTo(eyeY + 92, 0)
  expect(sample(3980).drops).toHaveLength(1)
  expect(sample(4500).drops).toHaveLength(0)
  expect(sample(5300).drops[0].y).toBeCloseTo(110 + 107 * 0.64 + 4)
  // 9s 时右眼水滴已越过胶囊下沿，仍在扣血文案上方可见。
  const air = sample(9000).drops
  expect(air).toHaveLength(1)
  expect(air[0].x).toBeGreaterThan(right)
  expect(air[0].y).toBeGreaterThan(255)
  expect(air[0].y).toBeLessThan(290)
  expect(air[0].alpha).toBeGreaterThan(0)
})
