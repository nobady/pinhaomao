import { expect, it } from 'vitest'
import { claimCheckIn } from '../src/core/checkIn'
import { claimShopAdReward, todayKey } from '../src/core/douyinGrowth'
import { newSave } from '../src/core/storage'
import { addHeart, consumeHeart, formatHeartCountdown, freshStamina, HEART_RECOVER_MS, MAX_HEARTS, syncStamina } from '../src/core/stamina'

const start=new Date(2026,0,1,12).getTime(), interval=HEART_RECOVER_MS
const initial=()=>newSave(todayKey(start))

it('初始满五颗；首次扣血启动两小时时钟，连续失败不延后恢复',()=>{
  const s=initial(), full={hearts:5,nextRecoverAt:null}
  expect(MAX_HEARTS).toBe(5); expect(interval).toBe(7_200_000)
  expect(s.stamina).toEqual(full); expect(freshStamina()).toEqual(full)
  expect(syncStamina(s,start)).toBe(s); expect(formatHeartCountdown(s.stamina,start)).toBe('已满')
  const first=consumeHeart(s,start), second=consumeHeart(first.save,start+15000)
  expect(first.consumed).toBe(true); expect(first.save.stamina).toEqual({hearts:4,nextRecoverAt:start+interval})
  expect(second.save.stamina).toEqual({hearts:3,nextRecoverAt:start+interval})
  expect(formatHeartCountdown(second.save.stamina,start+15000)).toBe('01:59:45')
  expect(syncStamina(second.save,start+interval-1)).toBe(second.save)
  expect(formatHeartCountdown(second.save.stamina,start+interval-1)).toBe('00:00:01')
  expect(s.stamina).toEqual(full)
})

it('零血不能再扣，离线按完整周期恢复，封顶清除时钟',()=>{
  const empty={...initial(),stamina:{hearts:0,nextRecoverAt:start+interval}}
  expect(consumeHeart(empty,start)).toEqual({save:empty,consumed:false})
  expect(syncStamina(empty,start+interval).stamina).toEqual({hearts:1,nextRecoverAt:start+2*interval})
  expect(syncStamina(empty,start+3.5*interval).stamina).toEqual({hearts:3,nextRecoverAt:start+4*interval})
  expect(syncStamina(empty,start+100*interval).stamina).toEqual(freshStamina())
  // 截止瞬间先恢复再扣，新的恢复时钟仍指向下一个整周期。
  expect(consumeHeart(empty,start+interval)).toMatchObject({consumed:true,save:{stamina:{hearts:0,nextRecoverAt:start+2*interval}}})
})

it('加血先同步，福利的两种广告共享配额，已满不浪费广告名额',()=>{
  const s={...initial(),stamina:{hearts:1,nextRecoverAt:start+interval}}
  expect(addHeart(s,1,start+interval).stamina).toEqual({hearts:3,nextRecoverAt:start+2*interval})
  expect(addHeart(s,99,start).stamina).toEqual(freshStamina())
  expect(addHeart(s,-1,start)).toBe(s)
  const day=todayKey(start)
  const a=claimShopAdReward(s,day,'heart',start)
  expect(a).toMatchObject({coins:0,stamina:{hearts:2,nextRecoverAt:start+interval},daily:{shopAdCount:1}})
  const b=claimShopAdReward(claimShopAdReward(a,day,'coins',start),day,'heart',start)
  expect(b).toMatchObject({coins:30,stamina:{hearts:3},daily:{shopAdCount:3}})
  expect(claimShopAdReward(b,day,'heart',start)).toBe(b)
  const full=initial()
  expect(claimShopAdReward(full,day,'heart',start)).toBe(full)
})

it('七日累计领取全部四种奖励，重启同日不能重复领，漏签保留进度',()=>{
  let s=initial()
  for (let day=0;day<7;day++) {
    const now=new Date(2026,0,1+2*day,23,59).getTime()
    // 爱心奖励当天先模拟一次失败，以观察奖励到账并停止原恢复计时。
    if (day===3) s=consumeHeart(s,now).save
    const before=s
    s=claimCheckIn(s,now)
    expect(s.checkIn).toEqual({claimedDays:day+1,lastDate:todayKey(now)})
    expect(claimCheckIn(s,now+1000)).toBe(s)
    expect(before.checkIn.claimedDays).toBe(day)
    if (day===3) expect(s.stamina).toEqual(freshStamina())
  }
  expect(s).toMatchObject({coins:30,hintsLeft:6,inventory:{猫条:3}})
  expect(claimCheckIn(s,new Date(2026,1,1).getTime())).toBe(s)
})
