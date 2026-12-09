import { validateLevel } from './levelValidator'
import { key, type Level, type MergeEdge, type Move, type MoveResult, type Piece, type Point } from './types'

export class PuzzleEngine {
  readonly pieces: Piece[]
  groups: Piece[][] = []
  edges: MergeEdge[] = []
  steps = 0
  seed = 0
  private board: Piece[] = []

  // 使用关号区分默认开局，同一幅插画在其他章节也有独立排列。
  constructor(readonly level: Level, seed = level.id) {
    validateLevel(level)
    this.pieces = Array.from({ length: level.cols * level.rows }, (_, id) => ({
      id, origX: id % level.cols, origY: Math.floor(id / level.cols), curX: 0, curY: 0
    }))
    this.shuffle(seed)
  }

  shuffle(seed = (this.seed + 1) >>> 0) {
    this.seed = seed >>> 0
    let state = this.seed
    const order = [...this.pieces]
    for (let attempt = 0; ; attempt++) {
      if (attempt === 96) {
        // 逆序排列中每一条邻边的位移均与原图相反，有限次尝试后仍保证零边。
        order.splice(0, order.length, ...[...this.pieces].reverse())
      } else {
        for (let i = order.length - 1; i > 0; i--) {
          state = (Math.imul(state, 1664525) + 1013904223) >>> 0
          const j = Math.floor((state / 0x100000000) * (i + 1))
          ;[order[i], order[j]] = [order[j], order[i]]
        }
      }
      const cols = this.level.cols
      // 候选盘只需发现第一条合体边就可淘汰，避免为废弃排列反复构建连通分量。
      const joined = order.some((p, i) => {
        const right = (i + 1) % cols ? order[i + 1] : undefined
        const below = order[i + cols]
        return (right && right.origY === p.origY && right.origX === p.origX + 1) ||
          (below && below.origX === p.origX && below.origY === p.origY + 1)
      })
      if (!joined) break
    }
    this.board = order
    order.forEach((p, i) => { p.curX = i % this.level.cols; p.curY = Math.floor(i / this.level.cols) })
    this.regroup()
    this.steps = 0
  }

  pieceAt(x: number, y: number): Piece | undefined {
    if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 ||
        x >= this.level.cols || y >= this.level.rows) return
    return this.board[y * this.level.cols + x]
  }

  private regroup() {
    const edges: MergeEdge[] = []
    const neighbors: Piece[][] = this.pieces.map(() => [])
    for (const a of this.board) {
      // 只查右、下即可覆盖每条共边一次，原图中的方向也必须一致。
      for (const b of [this.pieceAt(a.curX + 1, a.curY), this.pieceAt(a.curX, a.curY + 1)]) {
        if (b && b.curX - a.curX === b.origX - a.origX && b.curY - a.curY === b.origY - a.origY) {
          edges.push({ a: a.id, b: b.id })
          neighbors[a.id].push(b)
          neighbors[b.id].push(a)
        }
      }
    }
    this.edges = edges
    this.groups = []
    const seen = new Set<Piece>()
    for (const first of this.board) {
      if (seen.has(first)) continue
      const group = [first]
      seen.add(first)
      for (const p of group) {
        for (const n of neighbors[p.id]) {
          if (seen.has(n)) continue
          seen.add(n)
          group.push(n)
        }
      }
      this.groups.push(group)
    }
  }

  groupOf(id: number) { return this.groups.find(group => group.some(p => p.id === id)) }
  isComplete() { return this.groups.length === 1 }

  clampOffset(group: Piece[], dx: number, dy: number): Point {
    if (!group.length || !Number.isFinite(dx) || !Number.isFinite(dy)) return { x: 0, y: 0 }
    // 预览和提交共享包围盒约束，越界拖动只会贴住最近的合法格。
    const xs = group.map(p => p.curX), ys = group.map(p => p.curY)
    return {
      x: Math.max(-Math.min(...xs), Math.min(Math.round(dx), this.level.cols - 1 - Math.max(...xs))),
      y: Math.max(-Math.min(...ys), Math.min(Math.round(dy), this.level.rows - 1 - Math.max(...ys)))
    }
  }

  moveGroup(id: number, dx: number, dy: number): MoveResult {
    const group = this.groupOf(id) ?? []
    const { x, y } = this.clampOffset(group, dx, dy)
    if (!x && !y) return this.commit([])
    const moves = group.map(p => this.move(p, p.curX + x, p.curY + y))
    const index = (p: Point) => p.y * this.level.cols + p.x
    const src = new Set(moves.map(m => index(m.from)))
    const dest = new Set(moves.map(m => index(m.to)))
    // 同一行优先从左到右补位；重叠区域本身已由平移覆盖，不能再次领取。
    const holes = this.board.filter((_, i) => src.has(i) && !dest.has(i))
    const displaced = this.board.filter((_, i) => dest.has(i) && !src.has(i))
    displaced.forEach((p, i) => moves.push(this.move(p, holes[i].curX, holes[i].curY)))
    return this.commit(moves)
  }

  hint(): MoveResult {
    const p = this.pieces.find(p => p.curX !== p.origX || p.curY !== p.origY)
    if (!p) return this.commit([])
    // 单块归位至少增加一块正确位置，目标格的原占用者必然也尚未归位。
    const other = this.pieceAt(p.origX, p.origY)!
    return this.commit([this.move(p, p.origX, p.origY), this.move(other, p.curX, p.curY)])
  }

  magnet(): MoveResult {
    // 磁铁一次自动拼好最多 2 块未归位拼图，并合并为单次平滑过渡，严守棋盘双射不变量。
    const initial = new Map(this.pieces.map(p => [p.id, { x: p.curX, y: p.curY }]))
    const before = new Set(this.edges.map(e => key(e.a, e.b)))
    let placed = 0
    for (let i = 0; i < 2; i++) {
      const p = this.pieces.find(piece => piece.curX !== piece.origX || piece.curY !== piece.origY)
      if (!p) break
      const other = this.pieceAt(p.origX, p.origY)!
      const fromX = p.curX, fromY = p.curY
      p.curX = p.origX
      p.curY = p.origY
      other.curX = fromX
      other.curY = fromY
      this.board[p.curY * this.level.cols + p.curX] = p
      this.board[other.curY * this.level.cols + other.curX] = other
      placed++
    }
    if (!placed) return this.commit([])
    const moves: Move[] = []
    for (const p of this.pieces) {
      const from = initial.get(p.id)!
      if (from.x !== p.curX || from.y !== p.curY) moves.push({ id: p.id, from, to: { x: p.curX, y: p.curY } })
    }
    this.steps++
    this.regroup()
    const newlyMergedEdges = this.edges.filter(e => !before.has(key(e.a, e.b)))
    return { moved: true, moves, newlyMergedEdges, solved: this.isComplete(), steps: this.steps }
  }

  private move(p: Piece, x: number, y: number): Move {
    return { id: p.id, from: { x: p.curX, y: p.curY }, to: { x, y } }
  }

  private commit(moves: Move[]): MoveResult {
    let newlyMergedEdges: MergeEdge[] = []
    if (moves.length) {
      const before = new Set(this.edges.map(e => key(e.a, e.b)))
      // 先完整收集起终点再写棋盘，交换双方永远不会读到对方的半成品位置。
      for (const { id, to } of moves) {
        const p = this.pieces[id]
        p.curX = to.x
        p.curY = to.y
        this.board[to.y * this.level.cols + to.x] = p
      }
      this.steps++
      this.regroup()
      newlyMergedEdges = this.edges.filter(e => !before.has(key(e.a, e.b)))
    }
    return { moved: !!moves.length, moves, newlyMergedEdges, solved: this.isComplete(), steps: this.steps }
  }
}
