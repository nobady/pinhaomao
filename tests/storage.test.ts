import { expect, it } from 'vitest'
import { newCat } from '../src/core/catCare'
import { levels } from '../src/data/levels'
import { newSave, readSave, reward } from '../src/core/storage'

it('首通奖励只入账一次，存档往返后仍然有效',()=>{
  const s=newSave()
  s.muted=true; s.musicMuted=true; s.sfxMuted=true
  s.hintsLeft=0
  // 保留阶段二使用的猫咪身份，以及玩家当前的选择。
  s.selectedCatId='cat-1'
  s.cats.push({...newCat('orange','团团',123),id:'cat-1'})
  for(const l of levels) {
    expect(reward(s,l,levels.length)).toBe(l.rewardCoins)
    expect(s.unlockedLevel).toBe(Math.min(l.id+1,levels.length))
    expect(reward(s,l,levels.length)).toBe(0)
  }
  expect(s.coins).toBe(25660)
  expect(s.inventory['逗猫棒']).toBe(1)
  expect(s.inventory['草帽']).toBe(1)
  expect(readSave(JSON.stringify(s),levels.length)).toEqual(s)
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
