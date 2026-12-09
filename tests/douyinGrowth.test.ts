import { expect, it } from 'vitest'
import { claimMultiClearReward, claimShareReward, claimShopAdReward, claimSidebarReward, syncDaily, todayKey } from '../src/core/douyinGrowth'
import { newSave } from '../src/core/storage'

const today='2026-12-09', tomorrow='2026-12-10'

it('本地自然日午夜刷新，保留进度且不修改原存档',()=>{
  expect(todayKey(new Date(2026,0,2,0,1))).toBe('2026-01-02')
  const s=newSave(today)
  const earned=claimShopAdReward(claimShareReward(claimSidebarReward(s,today,true),today),today)
  expect(syncDaily(earned,today)).toBe(earned)
  expect(syncDaily(earned,tomorrow)).toEqual({...earned,daily:newSave(tomorrow).daily})
  expect(s).toEqual(newSave(today))
})
it('侧边栏来源及当日首领奖必须同时满足',()=>{
  const s=newSave(today)
  expect(claimSidebarReward(s,today,false)).toBe(s)
  const claimed=claimSidebarReward(s,today,true)
  expect(claimSidebarReward(claimed,today,true)).toBe(claimed)
  expect(claimSidebarReward(claimed,tomorrow,true)).toMatchObject({coins:40,inventory:{猫条:2}})
})
it('分享每日一次，小店每日三次且两种次数相互独立',()=>{
  let s=claimShareReward(newSave(today),today)
  expect(claimShareReward(s,today)).toBe(s)
  for(let i=0;i<4;i++) s=claimShopAdReward(s,today)
  expect(s).toMatchObject({coins:105,daily:{shopAdCount:3}})
  expect(claimShopAdReward(s,tomorrow)).toMatchObject({coins:135,daily:{shopAdCount:1,shareClaimed:false}})
})
it('五倍奖励只补四份，重复回调、重玩、非法倍率或金额不入账',()=>{
  const base={...newSave(today),coins:20}
  const claimed=claimMultiClearReward(base,20,5,false)
  expect(claimed.coins).toBe(100)
  expect(claimMultiClearReward(claimed,20,5,true)).toBe(claimed)
  for(const invalid of [0,-1,NaN,0.5,Number.MAX_SAFE_INTEGER]) {
    expect(claimMultiClearReward(base,invalid,5,false)).toBe(base)
    expect(claimMultiClearReward(base,20,invalid,false)).toBe(base)
  }
})
