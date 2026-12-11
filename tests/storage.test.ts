import { expect, it, vi } from 'vitest'
import { newCat } from '../src/core/catCare'
import { levels } from '../src/data/levels'
import { levelMagnetDropChance, newSave, readSave, reward } from '../src/core/storage'

it('首通奖励只入账一次，不再赠送装扮/玩具，存档往返后仍然有效',()=>{
  const s=newSave()
  s.muted=true; s.musicMuted=true; s.sfxMuted=true
  s.hintsLeft=0
  // 保留阶段二使用的猫咪身份，以及玩家当前的选择。
  s.selectedCatId='cat-1'
  s.cats.push({...newCat('orange','团团',123),id:'cat-1'})
  const expectedTotalCoins = levels.reduce((sum, l) => sum + l.rewardCoins, 0)
  for(const l of levels) {
    expect(reward(s,l,levels.length,{ rng: () => 0.99 })).toBe(l.rewardCoins)
    expect(s.unlockedLevel).toBe(Math.min(l.id+1,levels.length))
    expect(reward(s,l,levels.length,{ rng: () => 0 })).toBe(0)
  }
  expect(s.coins).toBe(expectedTotalCoins)
  expect(s.inventory).toEqual({})
  expect(s.magnetsLeft).toBe(1)
  expect(readSave(JSON.stringify(s),levels.length)).toEqual(s)
})

it('磁铁掉落概率随难度星级递增，首通按概率发放且重复通关不重复掉落',()=>{
  expect(levelMagnetDropChance(1)).toBe(0.15)
  expect(levelMagnetDropChance(2)).toBe(0.20)
  expect(levelMagnetDropChance(3)).toBe(0.25)
  expect(levelMagnetDropChance(4)).toBe(0.35)
  expect(levelMagnetDropChance(5)).toBe(0.45)

  // rng = 0 必掉磁铁且不赠送任何装扮/玩具
  const hitSave = newSave()
  const onHit = vi.fn()
  expect(reward(hitSave, levels[0], levels.length, { rng: () => 0, onMagnet: onHit })).toBe(levels[0].rewardCoins)
  expect(hitSave.magnetsLeft).toBe(2)
  expect(onHit).toHaveBeenCalledExactlyOnceWith(1)
  expect(hitSave.inventory).toEqual({})

  // 重复通关同一关：不送金币、不掉磁铁
  expect(reward(hitSave, levels[0], levels.length, { rng: () => 0, onMagnet: onHit })).toBe(0)
  expect(hitSave.coins).toBe(levels[0].rewardCoins)
  expect(hitSave.magnetsLeft).toBe(2)
  expect(onHit).toHaveBeenCalledTimes(1)

  // rng = 0.99 不掉磁铁，仅发放固定金币
  const missSave = newSave()
  const onMiss = vi.fn()
  expect(reward(missSave, levels[183], levels.length, { rng: () => 0.99, onMagnet: onMiss })).toBe(levels[183].rewardCoins)
  expect(missSave.coins).toBe(220)
  expect(missSave.magnetsLeft).toBe(1)
  expect(onMiss).not.toHaveBeenCalled()
  expect(missSave.inventory).toEqual({})
})

it('24小时限时全关解锁支持三猫进度持久化、跳关不污染永久解锁线及到期自动归零', async () => {
  const { effectiveUnlockAllAds, formatUnlockAllCountdown, isAllLevelsUnlocked, isLevelAccessible, recordUnlockAllAd, UNLOCK_ALL_DURATION_MS } = await import('../src/core/unlockAll')
  const t0 = 1_760_000_000_000
  let s = newSave()
  expect(effectiveUnlockAllAds(s, t0)).toBe(0)
  expect(isAllLevelsUnlocked(s, t0)).toBe(false)
  expect(isLevelAccessible(s, 50, t0)).toBe(false)

  // 看前 2 次广告只点亮小猫，尚不解锁高关
  const r1 = recordUnlockAllAd(s, t0)
  s = r1.save
  expect(r1.unlockedNow).toBe(false)
  expect(effectiveUnlockAllAds(s, t0)).toBe(1)
  expect(isLevelAccessible(s, 50, t0)).toBe(false)

  const r2 = recordUnlockAllAd(s, t0 + 1000)
  s = r2.save
  expect(r2.unlockedNow).toBe(false)
  expect(effectiveUnlockAllAds(s, t0 + 1000)).toBe(2)
  expect(readSave(JSON.stringify(s), levels.length).unlockAll).toEqual({ adsWatched: 2, expiresAt: null })

  // 第 3 次广告点亮全部三只小猫并激活 24 小时全关解锁
  const r3 = recordUnlockAllAd(s, t0 + 2000)
  s = r3.save
  expect(r3.unlockedNow).toBe(true)
  expect(isAllLevelsUnlocked(s, t0 + 2000)).toBe(true)
  expect(isLevelAccessible(s, 184, t0 + 2000)).toBe(true)
  expect(formatUnlockAllCountdown(s, t0 + 2000)).toBe('24:00:00')

  // 限时全解期间跳玩并通关第 50 关，奖励与图鉴正常入账但永久 unlockedLevel 仍保持 1
  expect(reward(s, levels[49], levels.length)).toBe(levels[49].rewardCoins)
  expect(s.completedLevels).toContain(50)
  expect(s.unlockedLevel).toBe(1)
  const restored = readSave(JSON.stringify(s), levels.length)
  expect(restored.unlockedLevel).toBe(1)
  expect(restored.unlockAll).toEqual(s.unlockAll)

  // 24 小时到期后自动失效、三只小猫归零可重新点亮
  const after24h = t0 + 2000 + UNLOCK_ALL_DURATION_MS
  expect(isAllLevelsUnlocked(restored, after24h)).toBe(false)
  expect(effectiveUnlockAllAds(restored, after24h)).toBe(0)
  expect(isLevelAccessible(restored, 50, after24h)).toBe(false)
  expect(formatUnlockAllCountdown(restored, after24h)).toBe('')
})
it('旧档、损坏字段和零次提示可以恢复',()=>{
  expect(readSave('{',10)).toEqual(newSave())
  // 丢失解锁字段时，根据完成记录补回进度并限定于已发布的关卡。
  expect(readSave('{"completedLevels":[2,2,20],"hintsLeft":0,"coins":-1,"inventory":{"猫条":3,"冻干":-1}}',10))
    .toEqual({...newSave(),tutorials:{...newSave().tutorials,hintIntroDone:true},unlockedLevel:3,completedLevels:[2],hintsLeft:0,inventory:{'猫条':3}})
})

it('旧猫的中文品种、身份和选中项迁移，缺项补齐后再次读取完全一致',()=>{
  const raw={coins:65,inventory:{'猫条':4,'草帽':1,'旧纪念卡':2},completedLevels:[1,2],muted:true,
    selectedCatId:'old-id',cats:[{breed:'布偶猫',name:'绵绵'},
      {id:'old-id',breed:'橘猫',name:'团团',hunger:0,mood:140,affection:52,
        equipped:{neck:'草帽',hat:'草帽',mat:'软垫'}}]}
  const s=readSave(JSON.stringify(raw),10)
  expect(s).toMatchObject({coins:65,inventory:raw.inventory,completedLevels:[1,2],unlockedLevel:3,
    selectedCatId:'old-id',cats:[newCat('ragdoll','绵绵',0),
      {...newCat('orange','团团',0),id:'old-id',hunger:0,mood:100,affection:52,equipped:{hat:'草帽'}}]})
  expect(readSave(JSON.stringify(s),10)).toEqual(s)
  // 坏的当前选择回退到第一只，不能让已领养玩家打开空舞台。
  expect(readSave(JSON.stringify({...raw,selectedCatId:'missing'}),10).selectedCatId).toBe(s.cats[0].id)
})

it('阶段二满关档解锁第十一关；同日限额修复、隔日仅重置任务',()=>{
  const old={coins:550,unlockedLevel:10,completedLevels:Array.from({length:10},(_,i)=>i+1),inventory:{猫条:4}}
  const s=readSave(JSON.stringify(old),30,'2026-01-01')
  expect(s).toMatchObject({...old,unlockedLevel:11,daily:newSave('2026-01-01').daily})
  s.daily={...s.daily,sidebarClaimed:true,shopAdCount:42}
  expect(readSave(JSON.stringify(s),30,'2026-01-01').daily).toEqual({...s.daily,shopAdCount:3})
  expect(readSave(JSON.stringify(s),30,'2026-01-02')).toEqual({...s,daily:newSave('2026-01-02').daily})
})

it('旧档按各自通关记录迁移教学，显式标记和猫窝首次指引独立',()=>{
  const defaults=newSave().tutorials
  expect(readSave('{}',30).tutorials).toEqual(defaults)
  expect(readSave('{"completedLevels":[1]}',30).tutorials).toEqual({...defaults,puzzleDone:true})
  const legacy=readSave('{"completedLevels":[1,2],"coins":83,"inventory":{"冻干":2}}',30)
  expect(legacy).toMatchObject({coins:83,inventory:{冻干:2},tutorials:{puzzleDone:true,hintIntroDone:true,homeGuideDone:false}})
  // 缺项和无效类型分别回退，而明确存下的布尔值优先于推断。
  expect(readSave(JSON.stringify({...legacy,tutorials:{puzzleDone:false,hintIntroDone:1,homeGuideDone:true}}),30).tutorials)
    .toEqual({puzzleDone:false,hintIntroDone:true,homeGuideDone:true})
})

it('无 room 的旧档保留进度，房间只恢复已拥有且槽位匹配的物品',()=>{
  const old={coins:57,completedLevels:[1],inventory:{樱花墙纸:1,暖阳吊篮:1,花架绿植:0}}
  expect(readSave(JSON.stringify(old),30)).toMatchObject({...old,room:{}})
  const room={wallpaper:'樱花墙纸',rug:'暖阳吊篮',furniture:'暖阳吊篮',decor:'花架绿植',hat:'草帽'}
  const s=readSave(JSON.stringify({...old,room}),30)
  expect(s.room).toEqual({wallpaper:'樱花墙纸',furniture:'暖阳吊篮'})
  expect(readSave(JSON.stringify(s),30)).toEqual(s)
})

it('迁移爱心与签到，低血量和累计日期跨日重读仍保留',()=>{
  const old={coins:132,completedLevels:[1,2],inventory:{冻干:3}}
  const s=readSave(JSON.stringify(old),30)
  expect(s).toMatchObject({...old,stamina:{hearts:5,nextRecoverAt:null},checkIn:{claimedDays:0,lastDate:null}})
  s.stamina={hearts:0,nextRecoverAt:1_800_000_000_000}
  s.checkIn={claimedDays:3,lastDate:'2026-04-01'}
  expect(readSave(JSON.stringify(s),30,'2026-04-02')).toMatchObject({...old,stamina:s.stamina,checkIn:s.checkIn})
  // 无法恢复的计时数据只回退体力字段，保留其他有效奖励与进度。
  expect(readSave(JSON.stringify({...s,stamina:{hearts:2,nextRecoverAt:null}}),30)).toMatchObject({...old,stamina:{hearts:5,nextRecoverAt:null},checkIn:s.checkIn})
})
