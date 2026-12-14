import { afterEach, expect, it, vi } from 'vitest'
import {
  applyRemoteLevelsManifest,
  BUILTIN_LEVEL_COUNT,
  chapters,
  exportLocalLevelsManifest,
  levelIdByPicture,
  levels,
  REMOTE_LEVELS_CACHE_KEY,
  REMOTE_LEVELS_MANIFEST_PATH,
  resetLevelsToBuiltin,
  validateRemoteLevelsManifest
} from '../src/data/levels'
import { newSave, saveKey } from '../src/core/storage'
import { GameApp } from '../src/game/gameApp'
import { createTTAdapter, type MiniGame } from '../src/platform/ttAdapter'

afterEach(() => {
  resetLevelsToBuiltin()
  vi.restoreAllMocks()
})

it('validateRemoteLevelsManifest 严格校验关卡数不缩减、编号唯一、星级网格合规与安全哈希', () => {
  const base = exportLocalLevelsManifest({ 'puzzles/level-11.jpg': 'a1b2c3d4' })
  expect(validateRemoteLevelsManifest(base)?.levels).toHaveLength(BUILTIN_LEVEL_COUNT)

  // 合法追加第 201 关与第 21 章
  const extended = {
    version: 201,
    chapters: [...base.chapters, '极光星愿'],
    levels: [...base.levels, [201, '极光猫屋', 8, 5]],
    assetHashes: {
      'puzzles/level-201.jpg': 'deadbeef',
      'cards/level-201.jpg': 'cafebabe',
      'invalid/path.jpg': '12345678'
    }
  }
  const ok = validateRemoteLevelsManifest(extended)
  expect(ok).toBeDefined()
  expect(ok!.levels).toHaveLength(201)
  expect(ok!.chapters).toHaveLength(21)
  expect(ok!.assetHashes).toEqual({
    'puzzles/level-201.jpg': 'deadbeef',
    'cards/level-201.jpg': 'cafebabe'
  })

  // 非法情况全部拒绝
  expect(validateRemoteLevelsManifest({ ...base, levels: base.levels.slice(0, 10) })).toBeUndefined()
  expect(validateRemoteLevelsManifest({ ...extended, levels: [...base.levels, [1, '重号关', 6, 3]] })).toBeUndefined()
  expect(validateRemoteLevelsManifest({ ...extended, levels: [...base.levels, [201, '违例五星', 6, 5]] })).toBeUndefined()
  expect(validateRemoteLevelsManifest({ ...extended, levels: [...base.levels, [201, '违例一星', 8, 1]] })).toBeUndefined()
})

it('applyRemoteLevelsManifest 原地扩充 levels 与 chapters 并可完整回退内置关卡', () => {
  const base = exportLocalLevelsManifest()
  const res = applyRemoteLevelsManifest({
    version: 202,
    chapters: [...base.chapters, '远航新篇'],
    levels: [...base.levels, [201, '雪夜温泉喵', 7, 3], [202, '花海漫步', 8, 5]],
    assetHashes: { 'puzzles/level-201.jpg': '11223344', 'cards/level-202.jpg': '55667788' }
  })
  expect(res.applied).toBe(true)
  expect(res.total).toBe(202)
  expect(res.added).toBe(2)
  expect(levels).toHaveLength(202)
  expect(levels[200]).toMatchObject({ id: 201, name: '雪夜温泉喵', image: 'puzzles/level-201.jpg', cols: 7, stars: 3 })
  expect(levels[201]).toMatchObject({ id: 202, name: '花海漫步', image: 'puzzles/level-202.jpg', cols: 8, stars: 5 })
  expect(chapters[20]).toBe('远航新篇')
  expect(levelIdByPicture.get(202)).toBe(202)

  resetLevelsToBuiltin()
  expect(levels).toHaveLength(BUILTIN_LEVEL_COUNT)
  expect(chapters).toHaveLength(Math.ceil(BUILTIN_LEVEL_COUNT / 10))
})

it('GameApp 后台热更合并新关卡、推进满关玩家解锁线，并支持离线冷启恢复缓存关卡', async () => {
  const base = exportLocalLevelsManifest()
  const remoteManifest = {
    version: 201,
    chapters: [...base.chapters, '星海新章'],
    levels: [...base.levels, [201, '樱花热气球', 8, 5]],
    assetHashes: { 'puzzles/level-201.jpg': 'abcd1234', 'cards/level-201.jpg': 'ef567890' }
  }

  const save = newSave()
  save.completedLevels = Array.from({ length: BUILTIN_LEVEL_COUNT }, (_, i) => i + 1)
  save.unlockedLevel = BUILTIN_LEVEL_COUNT
  const storage = new Map([[saveKey, JSON.stringify(save)]])
  const mergedHashes: Array<Readonly<Record<string, string>>> = []
  const fetchJson = vi.fn(async (path: string) => {
    expect(path).toBe(REMOTE_LEVELS_MANIFEST_PATH)
    return remoteManifest
  })

  const makeCtx = () => new Proxy({} as CanvasRenderingContext2D, {
    get(_, prop) {
      if (prop === 'createLinearGradient' || prop === 'createRadialGradient') return () => ({ addColorStop() {} })
      return () => {}
    }
  })

  const makeApp = (fetcher: (path: string) => Promise<unknown>) => {
    let frame!: () => void
    new GameApp({
      canvas: { width: 390, height: 844, getContext: () => makeCtx() },
      screen: () => ({ width: 390, height: 844, dpr: 1, left: 0, top: 0, right: 390, bottom: 844 }),
      onInput() {}, frame(fn) { frame = fn }, onShow() {}, onHide() {}, onResize() {},
      read: k => storage.get(k), write(k, v) { storage.set(k, v) },
      loadImage: async () => ({ width: 540, height: 960 }) as HTMLImageElement,
      fetchJson: fetcher,
      mergeAssetHashes: h => mergedHashes.push(h),
      play() {}, setMuted() {}, vibrate() {}, unlockAudio() {}, promptText: async () => undefined,
      rewardedVideo: async () => false, sidebarStatus: async () => ({ fromSidebar: false, supported: false }),
      navigateToSidebar: async () => false, startRecord: async () => false, stopRecord: async () => undefined,
      share: async () => false
    })
    return () => frame()
  }

  const tick = makeApp(fetchJson)
  await Promise.resolve()
  await Promise.resolve()
  tick()

  expect(fetchJson).toHaveBeenCalledTimes(1)
  expect(levels).toHaveLength(201)
  expect(mergedHashes).toContainEqual(remoteManifest.assetHashes)
  expect(storage.has(REMOTE_LEVELS_CACHE_KEY)).toBe(true)
  const savedAfter = JSON.parse(storage.get(saveKey)!)
  expect(savedAfter.unlockedLevel).toBe(201)

  // 模拟离线冷启动：重置内存关卡并让远端拉取失败，仍能从本地缓存无损恢复 201 关与进度
  resetLevelsToBuiltin()
  expect(levels).toHaveLength(200)
  const offlineTick = makeApp(async () => { throw new Error('offline') })
  await Promise.resolve()
  offlineTick()
  expect(levels).toHaveLength(201)
  expect(JSON.parse(storage.get(saveKey)!).unlockedLevel).toBe(201)
})

it('ttAdapter 支持 fetchJson 拉取热更清单并动态合并新关图片 CDN 短哈希', async () => {
  const imageSrcs: string[] = []
  let requestedUrl = ''
  const tt: MiniGame = {
    createCanvas: () => ({ width: 390, height: 844, getContext: () => ({}) as CanvasRenderingContext2D }),
    createImage: () => {
      const img = {
        width: 540, height: 960,
        onload: null as null | (() => void),
        onerror: null as null | (() => void),
        set src(v: string) {
          imageSrcs.push(v)
          queueMicrotask(() => this.onload?.())
        },
        get src() { return imageSrcs.at(-1) ?? '' }
      }
      return img as unknown as HTMLImageElement
    },
    onTouchStart() {}, onTouchMove() {}, onTouchEnd() {},
    request(opts) {
      requestedUrl = opts.url
      opts.success?.({ statusCode: 200, data: { version: 201, ok: true } })
    }
  }

  const adapter = createTTAdapter(tt, '', 'https://cdn.example.com/pinhaomao', {})
  const data = await adapter.fetchJson!(REMOTE_LEVELS_MANIFEST_PATH)
  expect(requestedUrl).toMatch(/^https:\/\/cdn\.example\.com\/pinhaomao\/levels-manifest\.json\?t=\d+$/)
  expect(data).toEqual({ version: 201, ok: true })

  adapter.mergeAssetHashes!({ 'puzzles/level-201.jpg': 'aa11bb22', 'cards/level-201.jpg': 'cc33dd44' })
  await adapter.loadImage('puzzles/level-201.jpg')
  await adapter.loadImage('cards/level-201.jpg')
  expect(imageSrcs).toContain('https://cdn.example.com/pinhaomao/puzzles/level-201.jpg?v=aa11bb22')
  expect(imageSrcs).toContain('https://cdn.example.com/pinhaomao/cards/level-201.jpg?v=cc33dd44')
})
