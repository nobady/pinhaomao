import { describe, expect, it } from 'vitest'
import { breeds, roomItems } from '../src/data/cats'
import { clearCatRigMemory, drawRiggedCat, solveCatBones } from '../src/render/catRig'
import { DioramaParallax, ISO_FLOOR_SPECS, isoBoundsAtDepth, isoToWorld, planIsoPath, worldToIso } from '../src/render/isoDiorama'

function mockCtx() {
  const noop = () => {}
  return new Proxy({
    createLinearGradient: () => ({ addColorStop: noop }),
    createRadialGradient: () => ({ addColorStop: noop })
  }, {
    get: (target, key) => Reflect.get(target, key) ?? noop
  }) as unknown as CanvasRenderingContext2D
}

describe('45° 等距立体微缩盒景空间几何与绕行寻路', () => {
  const diamond = ISO_FLOOR_SPECS[0].diamond

  it('isoToWorld 与 worldToIso 在整个菱形地板内亚像素精确互逆', () => {
    for (const u of [0.1, 0.3, 0.5, 0.7, 0.9]) {
      for (const v of [0.1, 0.3, 0.5, 0.7, 0.9]) {
        const pt = isoToWorld(diamond, u, v, 475, 844)
        const back = worldToIso(diamond, pt.x, pt.y, 475, 844)
        expect(back.u).toBeCloseTo(u, 3)
        expect(back.v).toBeCloseTo(v, 3)
      }
    }
  })

  it('isoBoundsAtDepth 随等距纵深在菱形腰部最宽、前后尖角收窄', () => {
    const back = isoBoundsAtDepth(diamond, 0.06, 475, 844)
    const waist = isoBoundsAtDepth(diamond, 0.24, 475, 844)
    const front = isoBoundsAtDepth(diamond, 0.85, 475, 844)
    expect(waist.maxX - waist.minX).toBeGreaterThan(back.maxX - back.minX)
    expect(waist.maxX - waist.minX).toBeGreaterThan(front.maxX - front.minX)
    expect(front.y).toBeGreaterThan(waist.y)
    expect(waist.y).toBeGreaterThan(back.y)
  })

  it('planIsoPath 遇到家具障碍自动规划绕行中间航点，无障碍时直行', () => {
    const clear = planIsoPath({ u: 0.2, v: 0.2 }, { u: 0.8, v: 0.8 }, [{ u: 0.2, v: 0.8, radius: 0.14 }])
    expect(clear).toHaveLength(1)

    const blocked = planIsoPath({ u: 0.2, v: 0.2 }, { u: 0.8, v: 0.8 }, [{ u: 0.5, v: 0.5, radius: 0.16 }])
    expect(blocked).toHaveLength(2)
    // 中间航点必须避开障碍中心至少 radius 以上
    expect(Math.hypot(blocked[0].u - 0.5, blocked[0].v - 0.5)).toBeGreaterThan(0.16)
    expect(blocked[1]).toEqual({ u: 0.8, v: 0.8 })
  })

  it('DioramaParallax 三层视差严格满足 背景 < 盒景 < 前景，松手后平滑回中', () => {
    const p = new DioramaParallax()
    p.nudge(40, 20)
    const s1 = p.step(100)
    const s2 = p.step(160)
    expect(Math.abs(s2.fgX)).toBeGreaterThan(Math.abs(s2.boxX))
    expect(Math.abs(s2.boxX)).toBeGreaterThan(Math.abs(s2.bgX))
    expect(s2.boxX).toBeGreaterThan(s1.boxX)
    p.release()
    let cur = s2
    for (let t = 200; t <= 1200; t += 40) cur = p.step(t)
    expect(Math.abs(cur.boxX)).toBeLessThan(0.2)
  })
})

describe('60fps 柔动多部件骨骼猫引擎', () => {
  it('6 个品种 × 全部 28 件家具专属编舞及各类情绪动作均可零报错绘制并呈现独立姿态差异', () => {
    clearCatRigMemory()
    const ctx = mockCtx()
    for (const breed of breeds) {
      drawRiggedCat(ctx, {
        breed: breed.id,
        equipped: { hat: '皇冠发箍', neck: '项圈', cape: '草莓披风' },
        x: 200, y: 500, scale: 0.65, now: 1000, face: 1, mode: 'walk', stride: 0.9, squash: 0, lift: 0,
        catKey: `test-${breed.id}`
      })
    }
    for (const item of roomItems) {
      const p = solveCatBones({
        breed: 'orange', x: 200, y: 500, scale: 0.65, now: 1200, face: 1,
        mode: item.pose === 'play' ? 'selfPlay' : item.pose,
        stride: 0, squash: 0, lift: 0, spotId: item.name, spotProgress: 0.25
      })
      expect(Number.isFinite(p.bodyY)).toBe(true)
      expect(Number.isFinite(p.headRot)).toBe(true)
      drawRiggedCat(ctx, {
        breed: 'orange', x: 200, y: 500, scale: 0.65, now: 1200, face: 1,
        mode: item.pose === 'play' ? 'selfPlay' : item.pose,
        stride: 0, squash: 0, lift: 0, spotId: item.name, spotProgress: 0.25,
        catKey: 'furn-test'
      })
    }

    // 校验站立/趴地/打滚/抓柱仰身骨骼参数显著区分
    const hungry = solveCatBones({ breed: 'orange', x: 0, y: 0, scale: 1, now: 1000, face: 1, motion: 'hungry', stride: 0, squash: 0, lift: 0 })
    const scratch = solveCatBones({ breed: 'orange', x: 0, y: 0, scale: 1, now: 1000, face: 1, mode: 'selfPlay', spotId: '剑麻猫抓柱', spotProgress: 0.2, stride: 0, squash: 0, lift: 0 })
    const nap = solveCatBones({ breed: 'orange', x: 0, y: 0, scale: 1, now: 1000, face: 1, mode: 'nap', stride: 0, squash: 0, lift: 0 })
    expect(hungry.bodySy).toBeLessThan(0.85)
    expect(scratch.bodyRot).toBeLessThan(-0.25)
    expect(nap.isLoaf).toBe(true)
    expect(nap.eyeStyle).toBe('sleepy')
  })
})

it('连续落地家具挡路时，每一段都避开占地圆', () => {
  const blocks = [{ u: .31, v: .5, radius: .13 }, { u: .68, v: .46, radius: .15 }]
  const start = { u: .1, v: .5 }, end = { u: .9, v: .5 }
  const path = [start, ...planIsoPath(start, end, blocks)]
  expect(path.at(-1)).toEqual(end)
  for (let i = 1; i < path.length; i++) {
    // 检查整段而非只检查拐点，防止两个合法点之间的连线切进障碍物。
    const a = path[i - 1], b = path[i]
    for (let j = 0; j <= 100; j++) {
      const u = a.u + (b.u - a.u) * j / 100, v = a.v + (b.v - a.v) * j / 100
      for (const ob of blocks) expect(Math.hypot(ob.u - u, ob.v - v)).toBeGreaterThanOrEqual(ob.radius)
    }
  }
})
