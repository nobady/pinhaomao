import type { Level } from './types'

export function validateLevel(level: Level): void {
  // 首批关卡上限为 10 列 10 行，先拒绝非法尺寸，避免创建空盘或超大数组。
  const legalSide = (n: number, max: number) => Number.isInteger(n) && n >= 2 && n <= max
  if (!legalSide(level.cols, 10) || !legalSide(level.rows, 10)) throw new Error('关卡网格尺寸无效')
  // 行列相差一也可能过扁，按基准画框再检查实际单块比例。
  if ((level.rows !== level.cols && level.rows !== level.cols + 1) ||
      (604 / level.rows) / (364 / level.cols) < 1.30) throw new Error('拼图块必须为竖长方形')
  if (!Number.isSafeInteger(level.timeLimitSec) || level.timeLimitSec < 60) throw new Error('关卡时限无效')
  if (!Number.isSafeInteger(level.id) || level.id < 1 || level.id > 139 || !level.name.trim() || !level.item.trim())
    throw new Error('关卡编号、名称或道具无效')
  if (!Number.isInteger(level.stars) || level.stars < 1 || level.stars > 5)
    throw new Error('关卡星级难度无效')
  // 核心只验证包内路径格式，实际资源存在性由关卡清单测试在文件系统中检查。
  if (!/^puzzles\/level-(?:0[1-9]|[1-9]\d|1[0-2]\d|13[0-9])\.jpg$/.test(level.image))
    throw new Error('关卡图片路径无效')
  if (!Number.isSafeInteger(level.rewardCoins) || level.rewardCoins < 1) throw new Error('关卡奖励无效')
}
