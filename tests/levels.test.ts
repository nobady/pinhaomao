import { PuzzleEngine } from '../src/core/puzzleEngine'
import { findItem } from '../src/data/cats'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { validateLevel } from '../src/core/levelValidator'
import { chapters, levels, levelTimeLimitSec } from '../src/data/levels'

it('一百关十章节编号连续且命名唯一，前三十关沿用原梯度', () => {
  expect(chapters).toHaveLength(10)
  expect(levels).toHaveLength(100)
  expect(levels.map(l=>l.id)).toEqual(Array.from({length:100},(_,i)=>i+1))
  expect(new Set(levels.map(l=>l.name)).size).toBe(100)
  const first=levels.slice(0,10)
  expect(levels.slice(0,30).map(l=>[l.cols,l.rows])).toEqual([
    [3,3],[4,4],[4,5],[5,5],[5,6],[6,6],[6,6],[6,7],[7,7],[7,7],
    [7,7],[7,8],[7,8],[8,8],[8,8],[8,8],[8,9],[8,9],[9,9],[9,9],
    [9,9],[9,9],[9,10],[9,10],[9,10],[10,10],[10,10],[10,10],[10,10],[10,10]
  ])
  expect(levels.slice(30).every(l=>l.cols===10 && l.rows===10)).toBe(true)
  expect(levels.slice(0,8).every(l=>l.timeLimitSec===210)).toBe(true)
  expect(levels.slice(8,18).every(l=>l.timeLimitSec===270)).toBe(true)
  expect(levels.slice(18).every(l=>l.timeLimitSec===330)).toBe(true)
  // 密度升级沿用原来的道具顺序，避免已解锁关卡与收藏物错配。
  expect(first.map(l=>l.item)).toEqual(['猫条','小鱼干零食','冻干','毛线球','逗猫棒','蝴蝶结','软垫','草帽','项圈','小橘帽'])
  expect(first.map(l=>l.name)).toEqual(['初见小猫','鱼干下午茶','布偶花房','奶牛猫书房','暹罗甜品师',
    '猫猫温泉日','雨夜猫咪书店','猫咪野餐日','豪华猫爬架乐园','星夜猫咪咖啡馆'])
})

// 43 和 73 块没有对应的正式关卡，用合成数量单独守住跨档的第一块。
it.each([[6,7,210],[1,43,270],[8,9,270],[1,73,330]])('%i × %i 块限时 %i 秒', (cols,rows,seconds)=>{
  expect(levelTimeLimitSec(cols,rows)).toBe(seconds)
})

it.each(levels)('第 $id 关具备完整配置和真实 JPEG 插画', level => {
  expect(()=>validateLevel(level)).not.toThrow()
  expect((648/level.rows)/(364/level.cols)).toBeGreaterThanOrEqual(1.30)
  expect(level.timeLimitSec).toBe(levelTimeLimitSec(level.cols, level.rows))
  expect(level.image).toBe('puzzles/level-'+String(level.id).padStart(2,'0')+'.jpg')
  // 读取首尾标志也能拦住空文件、误命名的 PNG 和截断文件。
  expect(findItem(level.item)).toBeDefined()
  const jpg=readFileSync(new URL('../public/'+level.image,import.meta.url))
  expect(jpg.readUInt16BE(0)).toBe(0xffd8)
  expect(jpg.readUInt16BE(jpg.length-2)).toBe(0xffd9)
})

it.each([{timeLimitSec:59},{timeLimitSec:NaN},{rows:4},{cols:4,rows:3},{cols:0},{cols:2.5},{rows:NaN},{rows:17},{cols:11},{id:0},{id:101},{image:'level-01.jpg'},{rewardCoins:-1},{item:''}])(
  '拦截非法配置 %o', change=>expect(()=>validateLevel({...levels[0],...change})).toThrow())

it('十章密度逐级递增且默认开局唯一，百关独立插画路径可用',()=>{
  const sizes=levels.map(l=>l.cols*l.rows)
  expect(sizes).toEqual([...sizes].sort((a,b)=>a-b))
  // 同网格、同画作也不能产生重复的默认排列。
  const engines=levels.map(l=>new PuzzleEngine(l))
  expect(new Set(engines.map(e=>e.seed)).size).toBe(100)
  expect(new Set(engines.map(e=>e.pieces.map(p=>p.curX+','+p.curY).join('|'))).size).toBe(100)
  expect(()=>validateLevel({...levels[0],image:'puzzles/level-100.jpg'})).not.toThrow()
  expect(()=>validateLevel({...levels[0],image:'puzzles/level-101.jpg'})).toThrow()
})

it('100 关插画内容 SHA-256 哈希 100% 互不相同且满足抖音主包与分包体积红线',()=>{
  const hashes = new Set<string>()
  const packBytes = [0, 0, 0, 0, 0]
  let totalBytes = 0
  for (const level of levels) {
    const buf = readFileSync(new URL('../public/' + level.image, import.meta.url))
    expect(buf.readUInt16BE(0)).toBe(0xffd8)
    expect(buf.readUInt16BE(buf.length - 2)).toBe(0xffd9)
    hashes.add(createHash('sha256').update(buf).digest('hex'))
    packBytes[Math.floor((level.id - 1) / 20)] += buf.length
    totalBytes += buf.length
  }
  expect(hashes.size).toBe(100)
  // 主包（1-20 关）及 4 个分包（21-100 关）每包图片均 <= 3.5 MB，总包 <= 18 MB，兼顾高清锐利与抖音分包限制。
  for (const size of packBytes) expect(size).toBeLessThanOrEqual(3.5 * 1024 * 1024)
  expect(totalBytes).toBeLessThanOrEqual(18 * 1024 * 1024)
})
