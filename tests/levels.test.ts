import { PuzzleEngine } from '../src/core/puzzleEngine'
import { findItem } from '../src/data/cats'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { validateLevel } from '../src/core/levelValidator'
import { chapters, levelDifficulty, levels, levelStars, levelThumbImage, levelTimeLimitSec } from '../src/data/levels'

const CHAPTER_RANGES: readonly (readonly [number, number])[] = [
  [0, 10], [10, 20], [20, 30], [30, 40], [40, 50], [50, 60], [60, 70],
  [70, 80], [80, 90], [90, 100], [100, 110], [110, 120], [120, 130], [130, 139]
]

it('139 关十四章节编号连续且命名唯一，按画作视觉难易度评定 1–5 星并升级网格至 9×9', () => {
  expect(chapters).toHaveLength(14)
  expect(levels).toHaveLength(139)
  expect(levels.map(l => l.id)).toEqual(Array.from({ length: 139 }, (_, i) => i + 1))
  expect(new Set(levels.map(l => l.name)).size).toBe(139)
  const first = levels.slice(0, 10)
  // 首章前 5 关快速热身（3×3 → 4×4 → 4×4 → 5×5 → 5×5），全游统一采用 N×N 等比网格直至 9×9（81 块）。
  expect(first.map(l => [l.cols, l.rows])).toEqual([
    [3, 3], [4, 4], [4, 4], [5, 5], [5, 5], [6, 6], [5, 5], [6, 6], [6, 6], [7, 7]
  ])
  // 星级由图片视觉难易度主导（非单纯按块数），且整体挑战感显著提升（4–5 星困难/超难约占 50%）。
  const hardPlus = levels.filter(l => levelStars(l) >= 4).length
  expect(hardPlus / levels.length).toBeGreaterThanOrEqual(0.45)
  expect(hardPlus / levels.length).toBeLessThanOrEqual(0.55)
  // 全部 139 关均为 N×N 等比网格（无 5×6 / 6×7 等异形切分），且存在画面清晰分明的 9×9 普通关（<=3★）与高混淆度中小格困难/超难关（>=4★）。
  expect(levels.every(l => l.cols === l.rows && l.cols <= 9)).toBe(true)
  expect(levels.some(l => l.cols === 9 && l.rows === 9 && levelStars(l) <= 3)).toBe(true)
  expect(levels.some(l => l.cols * l.rows <= 49 && levelStars(l) >= 4)).toBe(true)
  expect(levels.every(l => l.timeLimitSec === levelTimeLimitSec(l.cols, l.rows, l.stars))).toBe(true)
  // 前十关掉落顺序保持稳定，且首关保留标志性开篇名称（其余关卡跨风格交错混排，相邻关主题与色调不重复）。
  expect(first.map(l => l.item)).toEqual(['猫条', '小鱼干零食', '冻干', '毛线球', '逗猫棒', '蝴蝶结', '软垫', '草帽', '项圈', '小橘帽'])
  expect(first[0].name).toBe('初见小猫')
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

// 三档限时边界：普通（1–3★）统一 3 分半（210s）；困难/超难（4–5★）中 9×9 为 5 分钟（300s），其他规格为 4 分钟（240s）。
it.each([
  [3, 3, 1, 210],
  [6, 6, 3, 210],
  [9, 9, 3, 210],
  [5, 5, 4, 240],
  [7, 7, 4, 240],
  [8, 8, 5, 240],
  [9, 9, 4, 300],
  [9, 9, 5, 300]
] as const)('%i × %i（%i★）限时 %i 秒', (cols, rows, stars, seconds) => {
  expect(levelTimeLimitSec(cols, rows, stars)).toBe(seconds)
})

it.each(levels)('第 $id 关具备完整配置和真实 JPEG 插画', level => {
  expect(() => validateLevel(level)).not.toThrow()
  expect((648 / level.rows) / (364 / level.cols)).toBeGreaterThanOrEqual(1.30)
  expect(level.timeLimitSec).toBe(levelTimeLimitSec(level.cols, level.rows, level.stars))
  expect(level.image).toBe('puzzles/level-' + String(level.id).padStart(2, '0') + '.jpg')
  // 读取首尾标志也能拦住空文件、误命名的 PNG 和截断文件。
  expect(findItem(level.item)).toBeDefined()
  const jpg = readFileSync(new URL('../public/' + level.image, import.meta.url))
  expect(jpg.readUInt16BE(0)).toBe(0xffd8)
  expect(jpg.readUInt16BE(jpg.length - 2)).toBe(0xffd9)
  const thumbPath = levelThumbImage(level)
  if (level.id > 10) {
    const thumb = readFileSync(new URL('../public/' + thumbPath, import.meta.url))
    expect(thumb.readUInt16BE(0)).toBe(0xffd8)
    expect(thumb.readUInt16BE(thumb.length - 2)).toBe(0xffd9)
  } else {
    expect(thumbPath).toBe(level.image)
  }
})

it.each([{ timeLimitSec: 59 }, { timeLimitSec: NaN }, { rows: 4 }, { cols: 4, rows: 3 }, { cols: 0 }, { cols: 2.5 }, { rows: NaN }, { rows: 17 }, { cols: 11 }, { stars: 0 as never }, { stars: 6 as never }, { id: 0 }, { id: 140 }, { image: 'level-01.jpg' }, { rewardCoins: -1 }, { item: '' }])(
  '拦截非法配置 %o', change => expect(() => validateLevel({ ...levels[0], ...change })).toThrow())

it('十四章整体难度稳步递增并含波浪解压关，默认开局唯一且全部插画路径可用', () => {
  const chapterAvg = CHAPTER_RANGES.map(([start, end]) =>
    levels.slice(start, end).reduce((s, l) => s + l.cols * l.rows, 0) / (end - start)
  )
  for (let c = 1; c < chapterAvg.length; c++) expect(chapterAvg[c]).toBeGreaterThanOrEqual(chapterAvg[c - 1] - 1.2)
  for (const [start, end] of CHAPTER_RANGES) {
    const counts = levels.slice(start, end).map(l => l.cols * l.rows)
    expect(counts.some((n, i) => i > 0 && n < counts[i - 1])).toBe(true)
  }
  // 同网格、同画作也不能产生重复的默认排列。
  const engines = levels.map(l => new PuzzleEngine(l))
  expect(new Set(engines.map(e => e.seed)).size).toBe(139)
  expect(new Set(engines.map(e => e.pieces.map(p => p.curX + ',' + p.curY).join('|'))).size).toBe(139)
  expect(() => validateLevel({ ...levels[0], image: 'puzzles/level-139.jpg' })).not.toThrow()
  expect(() => validateLevel({ ...levels[0], image: 'puzzles/level-140.jpg' })).toThrow()
})

it('139 关高清插画内容 SHA-256 哈希 100% 互不相同且满足抖音主包与 10 关/分包体积红线', () => {
  const hashes = new Set<string>()
  const packBytes = Array.from({ length: Math.ceil(levels.length / 10) }, () => 0)
  let totalBytes = 0
  for (const level of levels) {
    const buf = readFileSync(new URL('../public/' + level.image, import.meta.url))
    expect(buf.readUInt16BE(0)).toBe(0xffd8)
    expect(buf.readUInt16BE(buf.length - 2)).toBe(0xffd9)
    hashes.add(createHash('sha256').update(buf).digest('hex'))
    packBytes[Math.floor((level.id - 1) / 10)] += buf.length
    totalBytes += buf.length
  }
  expect(hashes.size).toBe(139)
  // 主包（1–10 关 <= 2.4 MB）及 13 个分包（每包 10 关 <= 3.0 MB），总插画 <= 27 MB，兼顾 810×1440 高清锐利与抖音 4MB/30MB 红线。
  expect(packBytes[0]).toBeLessThanOrEqual(2.4 * 1024 * 1024)
  for (const size of packBytes) expect(size).toBeLessThanOrEqual(3.0 * 1024 * 1024)
  expect(totalBytes).toBeLessThanOrEqual(27 * 1024 * 1024)
})
