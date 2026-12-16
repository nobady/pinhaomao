import { readFileSync, readdirSync } from 'node:fs'
import { expect, it, vi } from 'vitest'
import { newSave } from '../src/core/storage'
import { levels } from '../src/data/levels'
import { enableCrispSampling, groupPath } from '../src/render/drawUtils'
import { HomeMapScene } from '../src/render/homeMapScene'
import { PuzzleScene } from '../src/render/puzzleScene'

it('渲染层禁止虚线，拼图场景禁止调用木框',()=>{
  // 扫描所有渲染模块，冷门弹窗和以后新增的场景也受同一条样式约束。
  const dir=new URL('../src/render/',import.meta.url)
  for (const file of readdirSync(dir).filter(name=>name.endsWith('.ts'))) {
    const source=readFileSync(new URL(file,dir),'utf8')
    expect(source,file).not.toMatch(/\b(?:stitch|setLineDash|roundRect)\s*\(/)
    // 领养页和爱心页会重绘背后的场景，兼容性检查覆盖整个渲染层。
    expect(source,file).not.toMatch(/\.(?:shadowBlur|filter)\s*=/)
    if (file==='puzzleScene.ts') expect(source).not.toMatch(/\boakFrame\b/)
  }
})

it.each([600,844])('%i 高度的棋盘与底栏按同一逻辑坐标留白',height=>{
  const scene=new PuzzleScene(levels[2],newSave())
  scene.layout(height)
  const {x,y,cellW,cellH}=scene.board
  expect(y).toBe(94)
  expect(cellH).toBe((height-196)/scene.level.rows)
  const width=cellW*scene.level.cols
  expect(width).toBeCloseTo(Math.min(364,cellH*scene.level.cols/1.30))
  expect(x).toBeCloseTo((390-width)/2)
  // 从按钮上方跨入第一行像素，确保棋盘下方的留白不接收工具点击。
  expect(scene.actionAt({x:195,y:height-73})).toBeUndefined()
  expect(scene.actionAt({x:195,y:height-72})).toBe('original')
})

it('相邻两块合体仅裁切一圈外边，共边没有黑缝',()=>{
  const arcTo=vi.fn()
  const path: Pick<CanvasRenderingContext2D,'beginPath'|'moveTo'|'arcTo'|'closePath'>={
    beginPath(){},moveTo(){},arcTo,closePath:vi.fn()
  }
  groupPath(path as CanvasRenderingContext2D,[{x:0,y:0},{x:1,y:0}],40,60,2)
  // 外缘内缩 2px，保留四个外角。沿 x=40 的内部边画线会拆出额外轮廓。
  expect(path.closePath).toHaveBeenCalledTimes(1)
  expect(arcTo.mock.calls.map(([x,y])=>[x,y])).toEqual([[2,2],[78,2],[78,58],[2,58]])
})

it('开启高质采样并按真实渲染倍率烘焙首页关卡卡',()=>{
  const ctx = { imageSmoothingEnabled: false, imageSmoothingQuality: 'low' as ImageSmoothingQuality }
  enableCrispSampling(ctx as unknown as CanvasRenderingContext2D)
  expect(ctx.imageSmoothingEnabled).toBe(true)
  expect(ctx.imageSmoothingQuality).toBe('high')

  const sizes: Array<[number, number]> = []
  const makeMockCtx = () => new Proxy({
    imageSmoothingEnabled: false,
    imageSmoothingQuality: 'low' as ImageSmoothingQuality,
    createLinearGradient: () => ({ addColorStop() {} }),
    createRadialGradient: () => ({ addColorStop() {} })
  }, {
    get: (target, key) => key in target ? Reflect.get(target, key) : () => {}
  }) as unknown as CanvasRenderingContext2D
  const offCtx = makeMockCtx()
  const createCanvas = (w: number, h: number) => {
    sizes.push([w, h])
    return { width: w, height: h, getContext: () => offCtx }
  }
  const map = new HomeMapScene(newSave(), createCanvas)
  map.setRenderDpr(3.5)
  map.draw(makeMockCtx(), 844, { x: 0, y: 0, w: 390, h: 844 }, 0, new Map())
  // 卡片离屏尺寸严格按 3.5× 物理像素生成（CARD_CACHE_W=158 -> 553, CARD_CACHE_H=138 -> 483）
  expect(sizes.some(([w, h]) => w === Math.round(158 * 3.5) && h === Math.round(138 * 3.5))).toBe(true)
  expect(offCtx.imageSmoothingQuality).toBe('high')
})
