import { PuzzleEngine } from '../src/core/puzzleEngine'
import { findItem } from '../src/data/cats'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { validateLevel } from '../src/core/levelValidator'
import { chapters, levels, levelTimeLimitSec } from '../src/data/levels'

it('一百关十章节编号连续且命名唯一，采用舒缓波浪式网格节奏与三档限时', () => {
  expect(chapters).toHaveLength(10)
  expect(levels).toHaveLength(100)
  expect(levels.map(l=>l.id)).toEqual(Array.from({length:100},(_,i)=>i+1))
  expect(new Set(levels.map(l=>l.name)).size).toBe(100)
  const first=levels.slice(0,10)
  expect(levels.slice(0,30).map(l=>[l.cols,l.rows])).toEqual([
    [3,3],[3,3],[4,4],[4,4],[4,5],[4,4],[4,5],[4,5],[5,5],[4,5],
    [4,5],[5,5],[5,5],[4,4],[5,6],[4,5],[5,5],[5,6],[4,5],[5,6],
    [5,5],[5,6],[4,5],[6,6],[5,5],[6,6],[5,6],[4,5],[6,7],[6,7]
  ])
  // 31–100 关上限为 8×8（64 块），告别手机端过密的 10×10 蚂蚁块，每章第 10 关为章末 Boss 关。
  expect(levels.every(l=>l.cols<=8 && l.rows<=8)).toBe(true)
  expect([40,50,60,70,80,90,100].map(id=>[levels[id-1].cols,levels[id-1].rows])).toEqual([
    [7,7],[7,7],[7,8],[7,8],[8,8],[8,8],[8,8]
  ])
  expect(levels.every(l=>l.timeLimitSec===levelTimeLimitSec(l.cols,l.rows))).toBe(true)
  // 沿用原来的道具与前十关名称顺序，避免已解锁关卡与收藏物错配。
  expect(first.map(l=>l.item)).toEqual(['猫条','小鱼干零食','冻干','毛线球','逗猫棒','蝴蝶结','软垫','草帽','项圈','小橘帽'])
  expect(first.map(l=>l.name)).toEqual(['初见小猫','鱼干下午茶','布偶花房','奶牛猫书房','暹罗甜品师',
    '猫猫温泉日','雨夜猫咪书店','猫咪野餐日','豪华猫爬架乐园','星夜猫咪咖啡馆'])
})

// 26 和 43 块单独守住三档限时的边界。
it.each([[5,5,210],[1,26,270],[6,7,270],[1,43,330]])('%i × %i 块限时 %i 秒', (cols,rows,seconds)=>{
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

it('十章整体难度逐章递增并含波浪解压关，默认开局唯一且百关独立插画路径可用',()=>{
  const chapterAvg=Array.from({length:10},(_,c)=>
    levels.slice(c*10,(c+1)*10).reduce((s,l)=>s+l.cols*l.rows,0)/10
  )
  // 章节均块数从首章至末章稳步抬升（非倒退），且每章内含起伏波谷（轻松解压关）。
  for (let c=1;c<10;c++) expect(chapterAvg[c]).toBeGreaterThanOrEqual(chapterAvg[c-1])
  for (let c=0;c<10;c++) {
    const counts=levels.slice(c*10,(c+1)*10).map(l=>l.cols*l.rows)
    expect(counts.some((n,i)=>i>0 && n<counts[i-1])).toBe(true)
  }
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
