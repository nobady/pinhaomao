import { expect, it } from 'vitest'
import { PuzzleEngine } from '../src/core/puzzleEngine'
import { levels } from '../src/data/levels'

function layout(e: PuzzleEngine) {
  return e.pieces.map(p=>p.curY*e.level.cols+p.curX)
}
function checkBoard(e: PuzzleEngine) {
  // 用格子编号验证双射，并独立遍历任意两块，核对引擎重算的所有共边。
  const positions=layout(e)
  expect([...positions].sort((a,b)=>a-b)).toEqual(e.pieces.map(p=>p.id))
  const expected=[]
  for (const a of e.pieces) {
    expect(e.pieceAt(a.curX,a.curY)).toBe(a)
    for (const b of e.pieces.slice(a.id+1)) {
      const dx=b.origX-a.origX, dy=b.origY-a.origY
      if (Math.abs(dx)+Math.abs(dy)===1 && dx===b.curX-a.curX && dy===b.curY-a.curY)
        expected.push(a.id+','+b.id)
    }
  }
  expect(e.edges.map(edge=>edge.a+','+edge.b).sort()).toEqual(expected.sort())
  expect(e.isComplete()).toBe(positions.every((i,id)=>i===id))
}

it.each(levels)('第 $id 关不同种子开局零边，同种子复现', level=>{
  for (let seed=0;seed<32;seed++) {
    const e=new PuzzleEngine(level,seed)
    expect(e.edges).toEqual([])
    expect(e.groups).toHaveLength(level.cols*level.rows)
    expect(e.isComplete()).toBe(false)
    const initial=layout(e)
    e.hint(); e.shuffle(seed)
    expect(layout(e)).toEqual(initial)
    e.shuffle()
    expect(e.seed).not.toBe(seed)
    expect(e.steps).toBe(0)
    expect(e.edges).toEqual([])
  }
})

it('单格交换形成共边，按住新组任一成员都整体平移，按行补位',()=>{
  // 小盘固定种子便于逐格核对补位顺序，实际十关另做连续移动校验。
  const e=new PuzzleEngine({...levels[0],cols:2,rows:2},0)
  const p=e.pieces[0]
  const result=e.moveGroup(p.id,-p.curX,-p.curY)
  expect(result).toMatchObject({moved:true,steps:1,solved:false,newlyMergedEdges:[{a:0,b:1}]})
  expect(result.moves.map(m=>m.id)).toEqual([0,2])
  // 水平组占满整行。向右下拖出边界时，只能下移一行，底行两块按列回填。
  const before=layout(e)
  const slide=e.moveGroup(1,20,20)
  expect(slide.moves).toEqual([
    {id:0,from:{x:0,y:0},to:{x:0,y:1}}, {id:1,from:{x:1,y:0},to:{x:1,y:1}},
    {id:3,from:{x:0,y:1},to:{x:0,y:0}}, {id:2,from:{x:1,y:1},to:{x:1,y:0}}
  ])
  expect(slide.newlyMergedEdges).not.toContainEqual({a:0,b:1})
  expect(before).not.toEqual(layout(e))
  checkBoard(e)
  for (const [id,dx,dy] of [[1,0,99],[0,NaN,1],[-1,1,0]]) {
    expect(e.moveGroup(id,dx,dy)).toEqual({moved:false,moves:[],steps:2,solved:false,newlyMergedEdges:[]})
  }
})

it('L 形连体跨过自己的原格，重叠处不会参与补位',()=>{
  const e=new PuzzleEngine({...levels[1],cols:3,rows:3},0)
  for (let i=0;i<3;i++) e.hint()
  const group=e.groupOf(3)!
  expect(group.map(p=>p.id).sort()).toEqual([0,1,2,3])
  const result=e.moveGroup(3,0,1)
  // 原左中格保留在平移后的组内。只有三个新增目标格上的方块回填顶行。
  expect(result.moves.filter(m=>!group.includes(e.pieces[m.id]))).toEqual([
    {id:7,from:{x:1,y:1},to:{x:0,y:0}}, {id:4,from:{x:2,y:1},to:{x:1,y:0}},
    {id:5,from:{x:0,y:2},to:{x:2,y:0}}
  ])
  expect(result.newlyMergedEdges).toEqual([{a:4,b:5}])
  checkBoard(e)
})

it.each(levels)('第 $id 关连续移动、重叠平移与提示保持双射，提示最终收敛',level=>{
  const e=new PuzzleEngine(level,17)
  let state=71
  const random=(n:number)=>{
    state=(Math.imul(state,1664525)+1013904223)>>>0
    return Math.floor(state/0x100000000*n)
  }
  for (let i=0;i<120;i++) {
    const before=layout(e), steps=e.steps
    const edges=new Set(e.edges.map(edge=>JSON.stringify(edge)))
    const result=e.moveGroup(random(e.pieces.length),random(2*level.cols-1)-(level.cols-1),random(2*level.rows-1)-(level.rows-1))
    const after=layout(e)
    expect(result.steps).toBe(steps+Number(result.moved))
    const ids=after.flatMap((pos,id)=>pos!==before[id]?[id]:[])
    expect(result.moves.map(m=>m.id).sort((a,b)=>a-b)).toEqual(ids)
    expect(result.newlyMergedEdges).toEqual(e.edges.filter(edge=>!edges.has(JSON.stringify(edge))))
    checkBoard(e)
  }
  let previous=layout(e).filter((pos,id)=>pos===id).length
  while (!e.isComplete()) {
    const result=e.hint()
    expect(result.moves).toHaveLength(2)
    const correct=layout(e).filter((pos,id)=>pos===id).length
    expect(correct).toBeGreaterThan(previous)
    expect(result.solved).toBe(correct===e.pieces.length)
    previous=correct
    checkBoard(e)
  }
  expect(e.groups).toHaveLength(1)
  expect(e.hint()).toEqual({moved:false,solved:true,moves:[],steps:e.steps,newlyMergedEdges:[]})
})

it('100 块大盘的大连体跨行夹紧并覆盖自身，所有成员保持相对位置',()=>{
  const e=new PuzzleEngine({...levels[29],cols:10,rows:10},41)
  // 用提示拼出横跨棋盘的大连体，再推动与原位置重叠的整组，覆盖随机走子不易形成的大连体。
  while (e.groupOf(0)!.length<e.level.cols*8) e.hint()
  const group=e.groupOf(0)!
  const before=layout(e)
  const offset=e.clampOffset(group,20,20)
  expect(offset.x).toBe(0)
  expect(offset.y).toBeGreaterThan(0)
  e.moveGroup(group[group.length-1].id,20,20)
  for (const p of group) expect(p.curY*e.level.cols+p.curX).toBe(before[p.id]+e.level.cols*offset.y)
  checkBoard(e)
})

it('方块方向固定，原图坐标在交换后不变',()=>{
  const e=new PuzzleEngine(levels[8],8)
  e.hint()
  for (const p of e.pieces) {
    expect(Object.keys(p).sort()).toEqual(['curX','curY','id','origX','origY'])
    expect(p.origY*e.level.cols+p.origX).toBe(p.id)
  }
  expect(Object.getOwnPropertyNames(PuzzleEngine.prototype).join(' ')).not.toMatch(/rotat|angle/i)
})

it('磁铁单次自动拼好 2 块并保持棋盘双射，残局仅余 1 步可平滑收尾通关',()=>{
  const engine=new PuzzleEngine(levels[1],17)
  const before=engine.pieces.filter(p=>p.curX===p.origX && p.curY===p.origY).length
  const r=engine.magnet()
  expect(r.moved).toBe(true)
  expect(r.steps).toBe(1)
  const after=engine.pieces.filter(p=>p.curX===p.origX && p.curY===p.origY).length
  expect(after-before).toBeGreaterThanOrEqual(2)
  checkBoard(engine)
  for (let i=0;i<16 && !engine.isComplete();i++) {
    engine.magnet()
    checkBoard(engine)
  }
  expect(engine.isComplete()).toBe(true)
  expect(engine.magnet().moved).toBe(false)
})
