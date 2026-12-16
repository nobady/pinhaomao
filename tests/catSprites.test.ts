import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { ACTIVE_ANCHOR_SLOTS, ATLAS_ANCHOR_KEYS, lookupAtlasWearableAnchor } from '../src/data/catAnchors'
import { breeds, catAnimSpritePath, catSpritePath, getItemInteraction, items } from '../src/data/cats'
import { ANIM_WEARABLE_ANCHORS, CAT_ANIM_LAYOUT, CAT_OUTFIT_SKINS, catBodyPose, clearCatSprites, drawCat, isCatOutfitSlotLoading, markCatOutfitSkinFailed, markCatOutfitSkinLoading, resolveCatAnimFrame, resolveCatOutfitSkin, setCatAnimSprite, setCatOutfitSkin, setWearableAtlas, WEARABLE_ATLAS_ASSETS, type CatAnimAction } from '../src/render/catArt'
import { FURNITURE_ATLAS_ASSETS, ISO_FURNITURE_ATLAS_ASSETS } from '../src/render/roomArt'

const ROOT = resolve(__dirname, '..')

function readPngSize(filePath: string): { width: number; height: number } {
  const buf = readFileSync(filePath)
  // PNG signature + IHDR width/height big-endian uint32 at bytes 16..23
  expect(buf.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a')
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20)
  }
}

describe('猫咪 6×12 动画精灵母版与运行时图集校验', () => {
  it('assets/cats/manifest.json 完整收录 6 个品种 × 12 个动作共 72 张 512px 母版图', () => {
    const manifestPath = resolve(ROOT, 'assets/cats/manifest.json')
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf-8')) as {
      frameWidth: number
      frameHeight: number
      footBaseline: number
      totalSheets: number
      sprites: Array<{
        breed: string
        action: CatAnimAction
        path: string
        frames: number
        frameWidth: number
        frameHeight: number
        sheetWidth: number
        sheetHeight: number
        footBaseline: number
      }>
    }

    expect(manifest.frameWidth).toBe(512)
    expect(manifest.frameHeight).toBe(512)
    expect(manifest.footBaseline).toBe(0.9)
    expect(manifest.totalSheets).toBe(72)
    expect(manifest.sprites).toHaveLength(72)

    const seen = new Set<string>()
    for (const entry of manifest.sprites) {
      const key = `${entry.breed}/${entry.action}`
      expect(seen.has(key)).toBe(false)
      seen.add(key)

      const expectedFrames = CAT_ANIM_LAYOUT[entry.action].frames
      expect(entry.frames).toBe(expectedFrames)
      expect(entry.sheetWidth).toBe(expectedFrames * 512)
      expect(entry.sheetHeight).toBe(512)
      expect(entry.footBaseline).toBe(0.9)

      const actual = readPngSize(resolve(ROOT, entry.path))
      expect(actual).toEqual({ width: entry.sheetWidth, height: 512 })
    }
  })

  it('全部 6 个品种的运行时主包预览图（640×480）与分包 12 动作图集（1280×1120）齐全', () => {
    expect(breeds).toHaveLength(6)
    for (const b of breeds) {
      const previewSize = readPngSize(resolve(ROOT, 'public', catSpritePath(b.id)))
      expect(previewSize).toEqual({ width: 640, height: 480 })

      const animSize = readPngSize(resolve(ROOT, 'public', catAnimSpritePath(b.id)))
      expect(animSize).toEqual({ width: 1280, height: 1120 })
    }
    for (const a of WEARABLE_ATLAS_ASSETS) {
      const sz = readPngSize(resolve(ROOT, 'public', a.path))
      const expected = a.id === 'w3' ? 360 : 480
      expect(sz).toEqual({ width: expected, height: a.id === 'w3' ? 180 : 480 })
    }
    for (const f of FURNITURE_ATLAS_ASSETS) {
      const sz = readPngSize(resolve(ROOT, 'public', f.path))
      // 四层家具均按 3×3 排入 540px 图集。
      expect(sz).toEqual({ width: 540, height: 540 })
    }
    for (const iso of ISO_FURNITURE_ATLAS_ASSETS) {
      const sz = readPngSize(resolve(ROOT, 'public', iso.path))
      expect(sz.width).toBeGreaterThanOrEqual(480)
      expect(sz.height).toBeGreaterThanOrEqual(120)
    }
    for (const skin of CAT_OUTFIT_SKINS) {
      const sz = readPngSize(resolve(ROOT, 'public', skin.path))
      expect(sz).toEqual({ width: 1280, height: 1120 })
    }
  })

  it('resolveCatOutfitSkin 完整覆盖 5 套大件 × 6 品种共 30 套整猫一体皮肤，换下后回退基础猫', () => {
    clearCatSprites()
    const fakeAtlas = { naturalWidth: 1280, naturalHeight: 1120, width: 1280, height: 1120 } as unknown as HTMLImageElement
    expect(CAT_OUTFIT_SKINS).toHaveLength(30)
    for (const skin of CAT_OUTFIT_SKINS) {
      setCatOutfitSkin(skin.id, fakeAtlas)
    }

    const bakedCapes = ['草莓披风', '樱花披肩', '小蜜蜂背包', '星空小翅膀'] as const
    for (const b of breeds) {
      for (const cape of bakedCapes) {
        const hit = resolveCatOutfitSkin(b.id, { cape, neck: '小领结' })
        expect(hit?.bakedSlot).toBe('cape')
        expect(hit?.spec.breed).toBe(b.id)
        expect(hit?.spec.itemName).toBe(cape)
      }
      const bunnyHit = resolveCatOutfitSkin(b.id, { hat: '兔耳头套' })
      expect(bunnyHit?.bakedSlot).toBe('hat')
      expect(bunnyHit?.spec.breed).toBe(b.id)
      expect(resolveCatOutfitSkin(b.id, { hat: '草帽', neck: '蝴蝶结' })).toBeUndefined()
    }

    clearCatSprites()
    expect(resolveCatOutfitSkin('tuxedo', { cape: '草莓披风' })).toBeUndefined()
  })

  it('resolveCatAnimFrame 完整覆盖全部 12 种猫咪动作且帧号永不越界', () => {
    const basePose = { face: 1, stride: 0, squash: 0, lift: 0 }
    const cases: Array<{ expected: CatAnimAction; res: ReturnType<typeof resolveCatAnimFrame> }> = [
      { expected: 'idle',  res: resolveCatAnimFrame(500, undefined, 0, { ...basePose, mode: 'idle' }) },
      { expected: 'sit',   res: resolveCatAnimFrame(500, undefined, 0, { ...basePose, mode: 'perch' }) },
      { expected: 'sleep', res: resolveCatAnimFrame(500, undefined, 0, { ...basePose, mode: 'nap' }) },
      { expected: 'eat',   res: resolveCatAnimFrame(500, undefined, 0, { ...basePose, mode: 'eat' }) },
      { expected: 'happy', res: resolveCatAnimFrame(500, 'adopt', 100) },
      { expected: 'drink', res: resolveCatAnimFrame(500, undefined, 0, { ...basePose, mode: 'drink' }) },
      { expected: 'meow',  res: resolveCatAnimFrame(500, 'pet', 180) },
      { expected: 'purr',  res: resolveCatAnimFrame(500, 'pet', 620) },
      { expected: 'walk',  res: resolveCatAnimFrame(500, undefined, 0, { ...basePose, mode: 'walk', stridePhase: 2.5 }) },
      { expected: 'play',  res: resolveCatAnimFrame(500, 'play', 200) },
      { expected: 'climb', res: resolveCatAnimFrame(500, undefined, 0, { ...basePose, mode: 'climb', stridePhase: 1.8 }) },
      { expected: 'roll',  res: resolveCatAnimFrame(500, undefined, 0, { ...basePose, mode: 'roll' }) }
    ]

    const covered = new Set<CatAnimAction>()
    for (const c of cases) {
      expect(c.res.action).toBe(c.expected)
      expect(c.res.frame).toBeGreaterThanOrEqual(0)
      expect(c.res.frame).toBeLessThan(CAT_ANIM_LAYOUT[c.expected].frames)
      covered.add(c.res.action)
    }
    expect(covered.size).toBe(12)
  })

  it('喂食/逗猫/穿搭均已扩充至 16 种，全部 32 种零食与玩具都有专属两段互动动作，且逐帧穿搭锚点动态随动', () => {
    const snacks = items.filter(i => i.kind === 'snack')
    const toys = items.filter(i => i.kind === 'toy')
    const wearables = items.filter(i => i.kind === 'wearable')
    expect(snacks).toHaveLength(16)
    expect(toys).toHaveLength(16)
    expect(wearables).toHaveLength(16)

    for (const s of snacks) {
      const fx = getItemInteraction(s.name)
      expect(fx, `missing snack interaction: ${s.name}`).toBeDefined()
      expect(resolveCatAnimFrame(500, 'eat', 300, undefined, s.name).action).toBe(fx!.primaryAction)
      expect(resolveCatAnimFrame(500, 'eat', 2000, undefined, s.name).action).toBe(fx!.finishAction)
    }
    for (const toy of toys) {
      const fx = getItemInteraction(toy.name)
      expect(fx, `missing toy interaction: ${toy.name}`).toBeDefined()
      expect(resolveCatAnimFrame(500, 'play', 300, undefined, toy.name).action).toBe(fx!.primaryAction)
      expect(resolveCatAnimFrame(500, 'play', 2000, undefined, toy.name).action).toBe(fx!.finishAction)
    }
    // 激光笔等 dash 玩具会驱动猫咪左右冲刺换向，猫薄荷鱼驱动打滚
    expect(catBodyPose(500, 'play', 600, undefined, '激光笔').dx).not.toBe(0)
    expect(resolveCatAnimFrame(500, 'play', 400, undefined, '猫薄荷鱼').action).toBe('roll')
    expect(resolveCatAnimFrame(500, 'play', 400, undefined, '会飞小蝴蝶').action).toBe('climb')

    // 全部 12 套动作均具备逐帧穿搭锚点，且跳跃/进食/玩耍/行走时脖颈与帽子坐标随帧真实移动不僵死
    for (const [action, spec] of Object.entries(CAT_ANIM_LAYOUT) as Array<[CatAnimAction, { frames: number }]>) {
      const anchors = ANIM_WEARABLE_ANCHORS[action]
      expect(anchors).toHaveLength(spec.frames)
      // 脖颈均真实对齐在新立绘头部正下方（nx >= 0.56，而非旧版错误居中的 0.50）
      for (const a of anchors) {
        expect(a.neck[0]).toBeGreaterThanOrEqual(0.56)
      }
    }
    // 跳跃/扑抓帧之间脖颈 Y 随身位显著变化
    const happyNeckYs = new Set(ANIM_WEARABLE_ANCHORS.happy.map(a => a.neck[1]))
    const playNeckYs = new Set(ANIM_WEARABLE_ANCHORS.play.map(a => a.neck[1]))
    expect(happyNeckYs.size).toBeGreaterThanOrEqual(3)
    expect(playNeckYs.size).toBeGreaterThanOrEqual(4)
  })

  it('一体皮肤加载期间不降级渲染旧贴纸，加载成功后切换整猫皮肤，失败后安全回退', () => {
    clearCatSprites()
    const baseAnim = { naturalWidth: 1280, naturalHeight: 1120, width: 1280, height: 1120, tag: 'base' } as unknown as HTMLImageElement
    const sakuraAtlas = { naturalWidth: 1280, naturalHeight: 1120, width: 1280, height: 1120, tag: 'sakura' } as unknown as HTMLImageElement
    const w2Atlas = { naturalWidth: 480, naturalHeight: 480, width: 480, height: 480, tag: 'w2' } as unknown as HTMLImageElement
    const wsAtlas = { naturalWidth: 480, naturalHeight: 480, width: 480, height: 480, tag: 'ws' } as unknown as HTMLImageElement
    setCatAnimSprite('orange', baseAnim)
    setWearableAtlas(w2Atlas, 'w2')
    setWearableAtlas(wsAtlas, 'ws')

    const orange = breeds.find(b => b.id === 'orange')!
    const captureImages = (equipped: { cape?: string; hat?: string }) => {
      const drawn: HTMLImageElement[] = []
      const ctx = new Proxy({} as CanvasRenderingContext2D, {
        get: (_, prop) => {
          if (prop === 'drawImage') return (img: HTMLImageElement) => drawn.push(img)
          return () => {}
        }
      })
      drawCat(ctx, orange, equipped, 100, 100, 1, 500)
      return drawn
    }

    // 1) 加载中：仅绘制基础猫，绝不闪现旧版 w2 披肩贴纸或 ws 兔耳贴纸
    markCatOutfitSkinLoading('orange-sakura')
    markCatOutfitSkinLoading('orange-bunny')
    expect(isCatOutfitSlotLoading('orange', 'cape', '樱花披肩')).toBe(true)
    expect(captureImages({ cape: '樱花披肩' })).toEqual([baseAnim])
    expect(captureImages({ hat: '兔耳头套' })).toEqual([baseAnim])

    // 2) 加载完成：直接渲染贴身一体皮肤，且不叠画旧贴纸
    setCatOutfitSkin('orange-sakura', sakuraAtlas)
    expect(isCatOutfitSlotLoading('orange', 'cape', '樱花披肩')).toBe(false)
    expect(captureImages({ cape: '樱花披肩' })).toEqual([sakuraAtlas])

    // 3) 加载失败（如离线/无 CDN）：回退至本地水彩贴纸避免空白
    markCatOutfitSkinFailed('orange-bunny')
    expect(isCatOutfitSlotLoading('orange', 'hat', '兔耳头套')).toBe(false)
    expect(captureImages({ hat: '兔耳头套' })).toEqual([baseAnim, wsAtlas])
    clearCatSprites()
  })

  it('四种颈饰（蝴蝶结/小领结/项圈/珍珠丝带）具备清晰贴合尺寸与正/侧双视角切换', () => {
    clearCatSprites()
    const baseAnim = { naturalWidth: 1280, naturalHeight: 1120, width: 1280, height: 1120 } as unknown as HTMLImageElement
    const w1Atlas = { naturalWidth: 480, naturalHeight: 480, width: 480, height: 480 } as unknown as HTMLImageElement
    const wsAtlas = { naturalWidth: 480, naturalHeight: 480, width: 480, height: 480 } as unknown as HTMLImageElement
    setCatAnimSprite('orange', baseAnim)
    setWearableAtlas(w1Atlas, 'w1')
    setWearableAtlas(wsAtlas, 'ws')
    const orange = breeds.find(b => b.id === 'orange')!

    const renderNeck = (neck: string, side: boolean) => {
      const draws: Array<{ img: HTMLImageElement; dw: number; dh: number; dx: number; dy: number }> = []
      const ctx = new Proxy({} as CanvasRenderingContext2D, {
        get: (_, prop) => {
          if (prop === 'drawImage') {
            return (img: HTMLImageElement, _sx: number, _sy: number, _sw: number, _sh: number, dx: number, dy: number, dw: number, dh: number) => {
              draws.push({ img, dx, dy, dw, dh })
            }
          }
          return () => {}
        }
      })
      drawCat(
        ctx,
        orange,
        { neck },
        100,
        100,
        1,
        500,
        undefined,
        0,
        '',
        side ? { face: 1, stride: 1, squash: 0, lift: 0, mode: 'walk', stridePhase: 0.4 } : undefined
      )
      return draws.at(-1)!
    }

    for (const bow of ['蝴蝶结', '小领结']) {
      const front = renderNeck(bow, false)
      const side = renderNeck(bow, true)
      expect(front.img).toBe(w1Atlas)
      expect(side.img).toBe(wsAtlas)
      expect(front.dw).toBeGreaterThanOrEqual(34)
      expect(side.dw).toBeGreaterThanOrEqual(30)
    }
    for (const collar of ['项圈', '珍珠丝带']) {
      const front = renderNeck(collar, false)
      const side = renderNeck(collar, true)
      expect(front.img).toBe(w1Atlas)
      expect(side.img).toBe(wsAtlas)
      // 围脖类饰品宽度足以自然环抱猫颈，侧面以喉部铃铛/蝴蝶结为右偏枢轴向后颈包覆
      expect(front.dw).toBeGreaterThanOrEqual(46)
      expect(side.dw).toBeGreaterThanOrEqual(48)
      expect(Math.abs(side.dx / side.dw)).toBeGreaterThan(0.65)
    }
    clearCatSprites()
  })

  it('36 套猫咪图集（6 品种 × 基础猫与 5 套一体皮肤）均具备逐帧精准头顶/喉部锚点且行走/待机零抖动', () => {
    expect(ACTIVE_ANCHOR_SLOTS).toHaveLength(46)
    expect(ATLAS_ANCHOR_KEYS).toHaveLength(36)
    const expectedKeys = [
      ...breeds.map(b => b.id),
      ...CAT_OUTFIT_SKINS.map(s => s.id)
    ]
    for (const key of expectedKeys) {
      expect(ATLAS_ANCHOR_KEYS).toContain(key)
      for (const sl of ACTIVE_ANCHOR_SLOTS) {
        const pose = lookupAtlasWearableAnchor(key, sl)
        expect(pose, `missing anchor for ${key} slot ${sl}`).toBeDefined()
        const [nx, ny] = pose!.neck
        const [hx, hy] = pose!.hat
        expect(nx).toBeGreaterThanOrEqual(0.48)
        expect(nx).toBeLessThanOrEqual(0.85)
        expect(hx).toBeGreaterThanOrEqual(0.48)
        expect(hx).toBeLessThanOrEqual(0.85)
        // 头顶到喉部纵向跨度合理（低头吃喝/伏地扑球允许俯身压缩，直立/行走严格 >= 0.29）
        const minSpan = [12, 14, 20, 21, 22, 38, 43].includes(sl) ? 0.21 : 0.29
        expect(ny - hy).toBeGreaterThanOrEqual(minSpan)
      }
      // 静止/行走循环内（walk 32..37）相邻帧无剧烈跳变
      const walkHatXs = [32, 33, 34, 35, 36, 37].map(s => lookupAtlasWearableAnchor(key, s)!.hat[0])
      expect(Math.max(...walkHatXs) - Math.min(...walkHatXs)).toBeLessThanOrEqual(0.03)
    }

    // 三花星空小翅膀（calico-wings）行走帧头颈比橘猫基础图集明显偏前，按图集独立取点且 4 款帽子均正/侧贴合
    const calicoWingsWalk = lookupAtlasWearableAnchor('calico-wings', 32)!
    const orangeWalk = lookupAtlasWearableAnchor('orange', 32)!
    expect(calicoWingsWalk.neck[0]).toBeGreaterThan(orangeWalk.neck[0] + 0.03)

    clearCatSprites()
    const wingsAtlas = { naturalWidth: 1280, naturalHeight: 1120, width: 1280, height: 1120 } as unknown as HTMLImageElement
    const w1Atlas = { naturalWidth: 480, naturalHeight: 480, width: 480, height: 480 } as unknown as HTMLImageElement
    const wsAtlas = { naturalWidth: 480, naturalHeight: 480, width: 480, height: 480 } as unknown as HTMLImageElement
    setCatOutfitSkin('calico-wings', wingsAtlas)
    setWearableAtlas(w1Atlas, 'w1')
    setWearableAtlas(wsAtlas, 'ws')
    const calico = breeds.find(b => b.id === 'calico')!
    for (const hat of ['草帽', '小橘帽', '皇冠发箍', '贝雷帽']) {
      for (const side of [false, true]) {
        const draws: Array<{ img: HTMLImageElement; dw: number }> = []
        const ctx = new Proxy({} as CanvasRenderingContext2D, {
          get: (_, prop) => {
            if (prop === 'drawImage') {
              return (img: HTMLImageElement, _sx: number, _sy: number, _sw: number, _sh: number, _dx: number, _dy: number, dw: number) => {
                draws.push({ img, dw })
              }
            }
            return () => {}
          }
        })
        drawCat(
          ctx,
          calico,
          { cape: '星空小翅膀', hat },
          100,
          100,
          1,
          500,
          undefined,
          0,
          '',
          side ? { face: 1, stride: 1, squash: 0, lift: 0, mode: 'walk', stridePhase: 0.4 } : undefined
        )
        const hatDraw = draws.at(-1)!
        expect(hatDraw.img).toBe(side ? wsAtlas : w1Atlas)
        expect(hatDraw.dw).toBeGreaterThanOrEqual(44)
      }
    }
    clearCatSprites()
  })
})
