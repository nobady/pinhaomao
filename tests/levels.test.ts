import { PuzzleEngine } from '../src/core/puzzleEngine'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { validateLevel } from '../src/core/levelValidator'
import { chapters, levelDifficulty, levelRewardCoins, levels, levelStars, levelTimeLimitSec } from '../src/data/levels'

interface JpegInfo {
  marker: number
  width: number
  height: number
  precision: number
  components: Array<[id: number, h: number, v: number]>
}

function jpegInfo(buf: Buffer): JpegInfo {
  let offset = 2
  while (offset + 4 < buf.length) {
    if (buf[offset] !== 0xff) break
    while (offset < buf.length && buf[offset] === 0xff) offset++
    const marker = buf[offset++]
    if (marker === 0xd8 || marker === 0xd9 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue
    const len = buf.readUInt16BE(offset)
    if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
      const precision = buf[offset + 2]
      const height = buf.readUInt16BE(offset + 3)
      const width = buf.readUInt16BE(offset + 5)
      const ncomp = buf[offset + 7]
      const components: Array<[number, number, number]> = []
      for (let i = 0; i < ncomp; i++) {
        const id = buf[offset + 8 + i * 3]
        const hv = buf[offset + 9 + i * 3]
        components.push([id, hv >> 4, hv & 0x0f])
      }
      // 采样因子相同的渐进 JPEG 也可能解码失败，单独校验基线帧标记。
      return { marker, width, height, precision, components }
    }
    offset += len
  }
  throw new Error('未找到 JPEG 尺寸标记')
}

it('200 关二十章节编号连续且命名唯一，按画作视觉难易度评定 1–5 星并升级网格至 9×9', () => {
  expect(chapters).toHaveLength(20)
  expect(levels).toHaveLength(200)
  expect(levels.map(l => l.id)).toEqual(Array.from({ length: 200 }, (_, i) => i + 1))
  expect(new Set(levels.map(l => l.name)).size).toBe(200)
  expect(levels.some(l => l.name === '栗子烤房')).toBe(false)
  // 第 20 章压轴两关保持 9×9、5★、270s（4 分半）最高难度
  expect(levels[197]).toMatchObject({ id: 198, name: '百猫大集合', cols: 9, rows: 9, stars: 5, timeLimitSec: 270 })
  expect(levels[199]).toMatchObject({ id: 200, name: '喵星合唱团', cols: 9, rows: 9, stars: 5, timeLimitSec: 270 })
  const first = levels.slice(0, 10)
  // 首章前 5 关快速热身（3×3 → 4×4 → 4×4 → 5×5 → 5×5），全游统一采用 N×N 等比网格直至 9×9（81 块）。
  expect(first.map(l => [l.cols, l.rows])).toEqual([
    [3, 3], [4, 4], [4, 4], [5, 5], [5, 5], [6, 6], [5, 5], [6, 6], [6, 6], [7, 7]
  ])
  // 星级由图片视觉难易度主导（非单纯按块数），且整体挑战感显著提升（4–5 星困难/超难约占 50%）。
  const hardPlus = levels.filter(l => levelStars(l) >= 4).length
  expect(hardPlus / levels.length).toBeGreaterThanOrEqual(0.45)
  expect(hardPlus / levels.length).toBeLessThanOrEqual(0.55)
  // 全部 200 关均为 N×N 等比网格（无 5×6 / 6×7 等异形切分），且严守星级与网格匹配红线：
  // - 5★ 超难关必须是 8×8 或 9×9；
  // - 1★ 轻松关必须是小网格（3×3 ~ 5×5，绝不出现 8×8 / 9×9）；
  // - 同时保留画面清晰分明的 9×9 普通关（2–3★）与高混淆度中小格困难关（4★）。
  expect(levels.every(l => l.cols === l.rows && l.cols <= 9)).toBe(true)
  expect(levels.filter(l => l.stars === 5).every(l => l.cols === 8 || l.cols === 9)).toBe(true)
  expect(levels.filter(l => l.stars === 1).every(l => l.cols <= 5)).toBe(true)
  expect(levels.some(l => l.cols === 9 && l.rows === 9 && levelStars(l) <= 3)).toBe(true)
  expect(levels.some(l => l.cols * l.rows <= 49 && levelStars(l) >= 4)).toBe(true)
  expect(levels.every(l => l.timeLimitSec === levelTimeLimitSec(l.cols, l.rows, l.stars))).toBe(true)
  expect(levels.every(l => l.rewardCoins === levelRewardCoins(l.stars, l.cols, l.rows))).toBe(true)
  expect(first[0].name).toBe('初见小猫')
})

it('levelRewardCoins 严格随星级与网格递增，高星级恒高于低星级', () => {
  expect(levelRewardCoins(1, 3)).toBe(30)
  expect(levelRewardCoins(1, 5)).toBe(35)
  expect(levelRewardCoins(1, 7)).toBe(40)
  expect(levelRewardCoins(2, 5)).toBe(50)
  expect(levelRewardCoins(2, 6)).toBe(55)
  expect(levelRewardCoins(2, 7)).toBe(60)
  expect(levelRewardCoins(2, 8)).toBe(65)
  expect(levelRewardCoins(2, 9)).toBe(70)
  expect(levelRewardCoins(3, 5)).toBe(80)
  expect(levelRewardCoins(3, 6)).toBe(86)
  expect(levelRewardCoins(3, 7)).toBe(92)
  expect(levelRewardCoins(3, 8)).toBe(98)
  expect(levelRewardCoins(3, 9)).toBe(105)
  expect(levelRewardCoins(4, 5)).toBe(120)
  expect(levelRewardCoins(4, 6)).toBe(127)
  expect(levelRewardCoins(4, 7)).toBe(134)
  expect(levelRewardCoins(4, 8)).toBe(142)
  expect(levelRewardCoins(4, 9)).toBe(150)
  expect(levelRewardCoins(5, 6)).toBe(188)
  expect(levelRewardCoins(5, 7)).toBe(196)
  expect(levelRewardCoins(5, 8)).toBe(208)
  expect(levelRewardCoins(5, 9)).toBe(220)

  const grids = [3, 4, 5, 6, 7, 8, 9]
  for (const s of [1, 2, 3, 4, 5] as const) {
    for (let i = 1; i < grids.length; i++) {
      expect(levelRewardCoins(s, grids[i])).toBeGreaterThanOrEqual(levelRewardCoins(s, grids[i - 1]))
    }
    if (s < 5) {
      const maxCur = Math.max(...grids.map(g => levelRewardCoins(s, g)))
      const minNext = Math.min(...grids.map(g => levelRewardCoins((s + 1) as 2 | 3 | 4 | 5, g)))
      expect(minNext).toBeGreaterThan(maxCur)
    }
  }
})

// 关卡显式图片星级优先于默认网格估算：1–3 星为 normal、4 星为 hard、5 星为 superHard。
it.each([
  [1, 'normal'],
  [2, 'normal'],
  [3, 'normal'],
  [4, 'hard'],
  [5, 'superHard']
] as const)(
  '显式 %i 星对应难度档位 %s', (stars, expected) => {
    const sample = { ...levels[0], cols: 9, rows: 9, stars }
    expect(levelStars(sample)).toBe(stars)
    expect(levelDifficulty(sample)).toBe(expected)
  }
)

// 三档限时边界：普通（1–3★）统一 3 分钟（180s）；困难/超难（4–5★）中 9×9 为 4 分半（270s），其他规格为 3 分半（210s）。
it.each([
  [3, 3, 1, 180],
  [6, 6, 3, 180],
  [9, 9, 3, 180],
  [5, 5, 4, 210],
  [7, 7, 4, 210],
  [8, 8, 5, 210],
  [9, 9, 4, 270],
  [9, 9, 5, 270]
] as const)('%i × %i（%i★）限时 %i 秒', (cols, rows, stars, seconds) => {
  expect(levelTimeLimitSec(cols, rows, stars)).toBe(seconds)
})

it.each(levels)('第 $id 关具备完整配置和真实 JPEG 插画', level => {
  expect(() => validateLevel(level)).not.toThrow()
  expect((648 / level.rows) / (364 / level.cols)).toBeGreaterThanOrEqual(1.30)
  expect(level.timeLimitSec).toBe(levelTimeLimitSec(level.cols, level.rows, level.stars))
  // 首章离线可玩，后续关卡按画作编号读取 CDN 资源。
  if (level.id <= 10) expect(level.image).toBe('puzzles/level-' + String(level.id).padStart(2, '0') + '.jpg')
  // 读取首尾标志与 SOF 编码参数，拦住空文件、截断文件及非标准色度采样（必须为标准 8-bit 4:2:0）。
  const jpg = readFileSync(new URL('../public/' + level.image, import.meta.url))
  expect(jpg.readUInt16BE(0)).toBe(0xffd8)
  expect(jpg.readUInt16BE(jpg.length - 2)).toBe(0xffd9)
  expect(jpegInfo(jpg)).toEqual({
    marker: 0xc0,
    width: 1080,
    height: 1920,
    precision: 8,
    components: [[1, 2, 2], [2, 1, 1], [3, 1, 1]]
  })
})

it.each(['1f', '2f', '3f', '4f'])('猫屋固定 45° 宽幅空房底图 room-%s.jpg 为 960×1280 的 8 位基线 4:2:0 JPEG', floor => {
  // 固定 45° 宽幅实景空房需同时锁住 3:4（960×1280）尺寸与标准 4:2:0 基线解码格式（严防鸿蒙/移动端拒解）。
  const file = new URL('../public/cats/sub/room-' + floor + '.jpg', import.meta.url)
  expect(jpegInfo(readFileSync(file))).toEqual({
    marker: 0xc0, width: 960, height: 1280, precision: 8,
    components: [[1, 2, 2], [2, 1, 1], [3, 1, 1]]
  })
})

it.each([{ timeLimitSec: 59 }, { timeLimitSec: NaN }, { rows: 4 }, { cols: 4, rows: 3 }, { cols: 0 }, { cols: 2.5 }, { rows: NaN }, { rows: 17 }, { cols: 11 }, { stars: 0 as never }, { stars: 6 as never }, { id: 0 }, { id: 201 }, { image: 'level-01.jpg' }, { rewardCoins: -1 }])(
  '拦截非法配置 %o', change => expect(() => validateLevel({ ...levels[0], ...change })).toThrow())

it('二十章整体难度稳步递增并含波浪解压关，默认开局唯一且全部插画路径可用', () => {
  const chapterLevels = chapters.map((_, index) => levels.slice(index * 10, index * 10 + 10))
  const chapterAvg = chapterLevels.map(group => group.reduce((sum, l) => sum + l.cols * l.rows, 0) / group.length)
  for (let c = 1; c < chapterAvg.length; c++) expect(chapterAvg[c]).toBeGreaterThanOrEqual(chapterAvg[c - 1] - 2.0)
  for (const group of chapterLevels) {
    // 每章都有从密格回落的舒缓关，终章同样保留换气的空间。
    const counts = group.map(l => l.cols * l.rows)
    expect(counts.some((n, i) => i > 0 && n < counts[i - 1])).toBe(true)
  }
  // 同网格、同画作也不能产生重复的默认排列。
  const engines = levels.map(l => new PuzzleEngine(l))
  expect(new Set(engines.map(e => e.seed)).size).toBe(200)
  expect(new Set(engines.map(e => e.pieces.map(p => p.curX + ',' + p.curY).join('|'))).size).toBe(200)
  expect(() => validateLevel({ ...levels[0], image: 'puzzles/level-200.jpg' })).not.toThrow()
  expect(() => validateLevel({ ...levels[0], image: 'puzzles/level-201.jpg' })).toThrow()
})

it('200 关 1080×1920 超清插画内容 SHA-256 哈希 100% 互不相同且满足抖音主包体积红线', () => {
  const hashes = new Set<string>()
  let mainPackBytes = 0
  let cdnTotalBytes = 0
  for (const level of levels) {
    const buf = readFileSync(new URL('../public/' + level.image, import.meta.url))
    expect(buf.readUInt16BE(0)).toBe(0xffd8)
    expect(buf.readUInt16BE(buf.length - 2)).toBe(0xffd9)
    expect(jpegInfo(buf)).toEqual({
      marker: 0xc0,
      width: 1080,
      height: 1920,
      precision: 8,
      components: [[1, 2, 2], [2, 1, 1], [3, 1, 1]]
    })
    hashes.add(createHash('sha256').update(buf).digest('hex'))
    if (level.id <= 10) mainPackBytes += buf.length
    else cdnTotalBytes += buf.length
  }
  expect(hashes.size).toBe(200)
  // 1–10 关打入抖音主包，严格控制在 <= 2.10 MB（保证 dist-tt 主包总计 <= 3.85 MB < 4 MB 红线）；
  // 11–200 关全量走远端 HTTP/2 CDN，单张高质量超清直出，不占抖音包体配额。
  expect(mainPackBytes).toBeLessThanOrEqual(2.10 * 1024 * 1024)
  expect(cdnTotalBytes).toBeLessThanOrEqual(140 * 1024 * 1024)
})
