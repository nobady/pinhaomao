import { expect, it, vi } from 'vitest'
import { newCat } from '../src/core/catCare'
import { newSave } from '../src/core/storage'
import { FURNITURE_INTERACTIONS, getFurnitureInteraction, roomItems } from '../src/data/cats'
import { CAT_ANIM_LAYOUT, catBodyPose, resolveCatAnimFrame } from '../src/render/catArt'
import { CatHomeScene, clearTreehouseAssets, setTreehouseAsset } from '../src/render/catHomeScene'
import { CatRoam, type RoamStage, type RoomSpot } from '../src/render/catRoam'
import { CatTowerRoam, type TowerFurnitureSpot } from '../src/render/catTowerRoam'

it('全部 28 件猫屋家具均配置独立猫咪逐帧动作序列（28 套互不重复的专属帧序与特效）', () => {
  expect(roomItems).toHaveLength(28)
  const fxKinds = new Set<string>()
  const frameSignatures = new Set<string>()

  for (const item of roomItems) {
    const spec = getFurnitureInteraction(item.name)
    expect(spec, item.name).toBeDefined()
    expect(CAT_ANIM_LAYOUT[spec!.primaryAction], `${item.name}.primaryAction`).toBeDefined()
    expect(CAT_ANIM_LAYOUT[spec!.finishAction], `${item.name}.finishAction`).toBeDefined()
    expect(spec!.primaryFrames.length).toBeGreaterThanOrEqual(4)
    expect(spec!.finishFrames.length).toBeGreaterThanOrEqual(4)
    for (const slot of [...spec!.primaryFrames, ...spec!.finishFrames]) {
      expect(slot).toBeGreaterThanOrEqual(0)
      expect(slot).toBeLessThanOrEqual(55)
    }
    expect(spec!.fps).toBeGreaterThan(2)
    fxKinds.add(spec!.fxKind)
    frameSignatures.add(`${spec!.primaryFrames.join(',')}|${spec!.finishFrames.join(',')}`)
  }

  expect(Object.keys(FURNITURE_INTERACTIONS)).toHaveLength(28)
  expect(fxKinds.size).toBe(28)
  expect(frameSignatures.size).toBe(28)
})

it('每件家具驱动猫咪自身的独立帧序与身体倾角/位移编舞（抓柱仰身、饮水低头、高拍纵跃、追鼠猛扑、地毯翻滚各不相同）', () => {
  // 抓柱：前半段仰身直立抓挠（rot < -0.25，sy > 1.05），后半段舒展伸懒腰（slot 54，rot > 0.1）
  const scratchEarly = catBodyPose(300, undefined, 0, {
    face: 1, stride: 0, squash: 0, lift: 0, mode: 'selfPlay', spotId: '剑麻猫抓柱', spotProgress: 0.25
  })
  const scratchLate = catBodyPose(300, undefined, 0, {
    face: 1, stride: 0, squash: 0, lift: 0, mode: 'selfPlay', spotId: '剑麻猫抓柱', spotProgress: 0.75
  })
  const scratchFrameEarly = resolveCatAnimFrame(0, undefined, 0, {
    face: 1, stride: 0, squash: 0, lift: 0, mode: 'selfPlay', spotId: '剑麻猫抓柱', spotProgress: 0.25
  })
  const scratchFrameLate = resolveCatAnimFrame(0, undefined, 0, {
    face: 1, stride: 0, squash: 0, lift: 0, mode: 'selfPlay', spotId: '剑麻猫抓柱', spotProgress: 0.75
  })
  expect(scratchEarly.rot).toBeLessThan(-0.25)
  expect(scratchEarly.sy).toBeGreaterThan(1.05)
  expect(scratchLate.rot).toBeGreaterThan(0.1)
  expect(scratchFrameEarly.action).toBe('climb')
  expect(scratchFrameLate.action).toBe('roll')

  // 饮水台：低头倾角（rot > 0.15）+ 吐舌喝水帧（slot 21）
  const drinkPose = catBodyPose(320, undefined, 0, {
    face: 1, stride: 0, squash: 0, lift: 0, mode: 'drink', spotId: '双碗自动饮水台', spotProgress: 0.25
  })
  const drinkTongueFrame = resolveCatAnimFrame(220, undefined, 0, {
    face: 1, stride: 0, squash: 0, lift: 0, mode: 'drink', spotId: '双碗自动饮水台', spotProgress: 0.25
  })
  expect(drinkPose.rot).toBeGreaterThan(0.15)
  expect(drinkTongueFrame).toMatchObject({ action: 'drink', frame: 1 })

  // 悬挂毛球玩具：高跳仰拍（lift > 20, rot < -0.15）
  const batPose = catBodyPose(330, undefined, 0, {
    face: 1, stride: 0, squash: 0, lift: 0, mode: 'selfPlay', spotId: '悬挂毛球玩具', spotProgress: 0.3
  })
  expect(batPose.lift).toBeGreaterThan(20)
  expect(batPose.rot).toBeLessThan(-0.15)

  // 滚动毛线球与玩具鼠：蓄力前扑腾跃且保持在玩具一侧不踏上本体
  const pouncePose = catBodyPose(180, undefined, 0, {
    face: 1, stride: 0, squash: 0, lift: 0, mode: 'selfPlay', spotId: '滚动毛线球与玩具鼠', spotProgress: 0.3
  })
  expect(pouncePose.dx).toBeGreaterThan(5)
  expect(pouncePose.lift).toBeGreaterThan(8)

  // 云朵毛绒地毯：四爪朝天打滚帧（roll）+ 左右大倾角翻滚
  const cloudPose = catBodyPose(410, undefined, 0, {
    face: 1, stride: 0, squash: 0, lift: 0, mode: 'roll', spotId: '云朵毛绒地毯', spotProgress: 0.25
  })
  expect(Math.abs(cloudPose.rot)).toBeGreaterThan(0.15)
})

it('CatRoam 在点击 play 类家具到位后保留 spotId 与 spotProgress，不再退化成通用毛线球', () => {
  const roam = new CatRoam(0, 0)
  const cat = newCat('orange', '橘宝', 0)
  const spot: RoomSpot = {
    id: '剑麻猫抓柱', kind: 'play', x: 260, y: 650, scale: 0.72,
    preferPose: 'play', approach: 'walk', faceDir: 1, line: '左爪右爪磨一磨，伸个大懒腰~'
  }
  const stage: RoamStage = { floorTop: 500, floorBottom: 760, spots: [spot] }
  roam.placeAt(260, 0.58, stage, 100, 0)
  roam.goToSpot(spot, stage, 100)

  const early = roam.pose(600, cat, false, stage)
  expect(early.spotId).toBe('剑麻猫抓柱')
  expect(early.mode).toBe('selfPlay')
  expect(early.spotProgress).toBeGreaterThan(0)
  expect(early.spotProgress).toBeLessThan(0.5)
  expect(early.line).toBe(spot.line)

  const late = roam.pose(3600, cat, false, stage)
  expect(late.spotId).toBe('剑麻猫抓柱')
  expect(late.spotProgress).toBeGreaterThan(0.58)
})

it('全景猫屋 CatTowerRoam 会主动寻找本层已摆家具并触发专属 spotId 动作与台词', () => {
  const rand = vi.spyOn(Math, 'random').mockReturnValue(0.1)
  try {
    const tower = new CatTowerRoam(0, 0, 0, 'cat-1')
    const spots: TowerFurnitureSpot[][] = [[
      { name: '双碗自动饮水台', nx: 0.42, ny: 0.838, pose: 'drink', line: '咕噜咕噜喝了一口新鲜流动水~', faceDir: 1 }
    ]]
    let hitSpot = false
    for (let t = 500; t <= 16000; t += 450) {
      const p = tower.pose(t, 1, false, undefined, spots)
      if (p.spotId === '双碗自动饮水台') {
        hitSpot = true
        expect(p.mode).toBe('drink')
        expect(p.spotProgress).toBeGreaterThanOrEqual(0)
        expect(p.line).toBe('咕噜咕噜喝了一口新鲜流动水~')
        break
      }
    }
    expect(hitSpot).toBe(true)
  } finally {
    rand.mockRestore()
  }
})

it('四层 17 件旁站互动家具在真实梯形地板限位后均不与目标家具及相邻落地家具重叠', () => {
  const roomImage = { width: 720, height: 1280 } as HTMLImageElement
  // 坐上/钻进/平铺地垫类家具属于合理接触，其余 17 件旁站家具猫身必须位于家具外缘或前方开阔地板
  const insideOrOnTop = new Set([
    '多层实木猫爬架', '壁挂猫跳台', '观景软榻卧椅', '编织猫吊床',
    '猫耳造型猫砂盆', '趣味穿行猫隧道', '甜甜圈毛绒猫窝', '猫头保暖睡窝', '藤编睡眠篮与软枕',
    '进门爪印垫', '云朵毛绒地毯'
  ])
  for (const h of [600, 844]) {
  try {
    for (let floor = 0; floor < 4; floor++) {
      // 用本层的室内贴图校验家具互动间距，覆盖阁楼不同的梁高。
      setTreehouseAsset(`room-${floor + 1}f` as 'room-1f' | 'room-2f' | 'room-3f' | 'room-4f', roomImage)
      const pieces = roomItems.filter(item => item.floor === floor)
      const decor = Object.fromEntries(pieces.map(item => [item.slot, item.name]))
      const save = newSave()
      const cat = newCat('orange', '橘宝', 0)
      save.cats = [cat]
      save.selectedCatId = cat.id
      save.tutorials.homeGuideDone = true
      save.floorRooms[floor] = decor
      const scene = new CatHomeScene(save, 0)
      scene.enterFloor(floor, 0)

      const geos = pieces.map(item => scene.slotGeometry(item.slot, h)!)
      for (const target of geos) {
        if (insideOrOnTop.has(target.item.name)) continue
        const spot = scene.callCatToSpot(cat.id, target.item.name, h, 100)!
        expect(spot, target.item.name).toBeDefined()
        const iso = target.iso!
        expect(iso, target.item.name).toBeDefined()
        // 宽幅 960×1280 房间内校验猫咪专属互动落点落在可见地板宽幅范围内，且与目标/相邻落地家具保持清晰间距、零叠压穿模！
        expect(spot.x, target.item.name).toBeGreaterThanOrEqual(24)
        expect(spot.x, target.item.name).toBeLessThanOrEqual(scene.roomWidth(h) - 24)

        for (const other of geos) {
          const oIso = other.iso!
          if (!oIso || oIso.support === 'wall' || oIso.support === 'beam' || oIso.support === 'rug' || oIso.radius <= 0.01) continue
          const distUV = Math.hypot(iso.spotU - oIso.u, iso.spotV - oIso.v)
          const minDist = other.item.name === target.item.name ? Math.max(0.10, oIso.radius - 0.01) : oIso.radius + 0.06
          expect(
            distUV,
            `${floor + 1}F 互动「${target.item.name}」spot=(${iso.spotU},${iso.spotV}) 与「${other.item.name}」(${oIso.u},${oIso.v}) 等距间距不足`
          ).toBeGreaterThanOrEqual(minDist)
        }
      }
    }
  } finally {
    clearTreehouseAssets()
  }
  }
})
