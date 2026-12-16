import { describe, expect, it } from 'vitest'
import { ADOPTION_AD_REQUIREMENTS, ADOPTION_COIN_COSTS, ADOPTION_MILESTONES, adoptCat, buyItem, canAdoptByAd, canAdoptExtra, canAdoptFree, currentCat, feedCat, floorRoom, floorRoomPositions, levelsUntilNextAdoption, nextAdoptionAdProgress, nextAdoptionAdTarget, nextAdoptionCoinCost, nextAdoptionMilestone, petCat,
  hasExtraSnackPerk, puzzleCoinBonusRate, playWithCat, recordAdoptionAd, renameCat, sanitizeCatName, selectCat, setFloorRoomPos, toggleEquip, toggleFloorRoom } from '../src/core/catCare'
import { newSave, readSave, reward } from '../src/core/storage'
import { breeds, catSpritePath, findItem, FLOOR_THEMES, items } from '../src/data/cats'
import { levels } from '../src/data/levels'

function adopted() {
  const save=newSave()
  reward(save,levels[0],10)
  expect(adoptCat(save,'orange','橘宝',123)).toBe(true)
  return save
}

it('六种猫（含银渐层）均有独立绘本配色、精灵路径、性格、候选名和专属台词',()=>{
  expect(breeds.map(b=>[b.id,b.title,b.names[0]])).toEqual([
    ['orange','大橘','橘宝'],['ragdoll','布偶','雪球'],['calico','三花','花花'],
    ['tuxedo','奶牛','奥利奥'],['siamese','暹罗','摩卡'],['silver','银渐层','汤圆']
  ])
  expect(new Set(breeds.map(b=>b.coat)).size).toBe(6)
  for (const b of breeds) {
    expect(catSpritePath(b.id)).toBe('cats/'+b.id+'.png')
    expect(b.trait.length).toBeGreaterThan(0)
    expect(new Set(b.names).size).toBeGreaterThan(1)
    expect(b.lines.length).toBeGreaterThan(1)
  }
  const lines=breeds.flatMap(b=>b.lines)
  expect(new Set(lines).size).toBe(lines.length)
})

it('目录的价格、类别与穿戴槽位完整',()=>{
  expect(items.filter(i=>i.kind==='snack')).toHaveLength(16)
  expect(items.filter(i=>i.kind==='toy')).toHaveLength(16)
  expect(items.filter(i=>i.kind==='wearable')).toHaveLength(16)
  expect(items.filter(i=>i.kind==='room')).toHaveLength(28)
  expect(new Set(items.map(i=>i.name)).size).toBe(items.length)
  for (const item of items) {
    expect(item.price).toBeGreaterThan(0)
    if (item.kind === 'wearable' || item.kind === 'room') expect(item.slot).toBeTruthy()
  }
  expect(FLOOR_THEMES.map(f=>f.title)).toEqual(['1F · 生活层','2F · 玩耍层','3F · 休息层','4F · 观景层'])
  for (const theme of FLOOR_THEMES) {
    for (const name of theme.recommended) expect(findItem(name)?.kind).toBe('room')
  }
})

it('首只必须先通第一关；按 1/5/15/30/50/80 关阶梯里程碑发放免费名额直至领养全部 6 只猫，重复通关不计数',()=>{
  const save=newSave()
  save.coins=5000
  expect(ADOPTION_MILESTONES).toEqual([1,5,15,30,50,80])
  expect(canAdoptFree(save)).toBe(false)
  expect(canAdoptExtra(save)).toBe(false)
  expect(adoptCat(save,'siamese','摩卡',42)).toBe(false)
  let nextLevelIdx=0
  for (const [i,b] of breeds.entries()) {
    const milestone=ADOPTION_MILESTONES[i]
    expect(nextAdoptionMilestone(save)).toBe(milestone)
    // 先通到差 1 关，并重复通关同一关验证不会多计数。
    while (save.completedLevels.length < milestone - 1) {
      reward(save,levels[nextLevelIdx++],20)
    }
    if (i > 0) {
      reward(save,levels[nextLevelIdx - 1],20)
      expect(canAdoptFree(save)).toBe(false)
      expect(levelsUntilNextAdoption(save)).toBe(1)
    }
    reward(save,levels[nextLevelIdx++],20)
    const coins=save.coins
    expect(canAdoptFree(save)).toBe(true)
    expect(levelsUntilNextAdoption(save)).toBe(0)
    expect(adoptCat(save,b.id,' ',42)).toBe(true)
    expect(currentCat(save)).toMatchObject({breed:b.id,name:b.names[0],adoptedAt:42})
    expect(save.floorRooms.length).toBe(Math.max(4,i+1))
    expect(save.coins).toBe(coins)
  }
  expect(nextAdoptionMilestone(save)).toBeNull()
  expect(canAdoptFree(save)).toBe(false)
  expect(canAdoptExtra(save)).toBe(false)
  expect(adoptCat(save,'orange','重复',42)).toBe(false)
})

it('未达里程碑时支持阶梯小鱼干提前领养（300/600/1000/1600/2400）与阶梯看广告提前领养（1/2/2/3/3次），选猫与互动规则正常',()=>{
  const s=adopted()
  // 第 2 只猫小鱼干提前领养门槛为 300
  expect(nextAdoptionCoinCost(s)).toBe(ADOPTION_COIN_COSTS[1])
  expect(nextAdoptionAdTarget(s)).toBe(ADOPTION_AD_REQUIREMENTS[1])
  s.coins=ADOPTION_COIN_COSTS[1] - 1
  expect(canAdoptExtra(s)).toBe(false)
  expect(adoptCat(s,'calico','花花',1)).toBe(false)
  s.coins++
  expect(adoptCat(s,'orange','重名',1)).toBe(false)
  expect(s.coins).toBe(ADOPTION_COIN_COSTS[1])
  expect(canAdoptExtra(s)).toBe(true)
  expect(adoptCat(s,'silver','汤圆',1,'coins')).toBe(true)
  expect(s.coins).toBe(0)
  expect(selectCat(s,'不存在')).toBe(false)
  expect(currentCat(s)?.name).toBe('汤圆')
  expect(selectCat(s,s.cats[0].id)).toBe(true)
  petCat(s)
  expect(s.cats.map(c=>c.mood)).toEqual([68,60])
  expect(s.cats.map(c=>c.affection)).toEqual([0,0])

  // 第 3 只猫（广告需要 2 次）：看第 1 次进度 1/2 不可领养；看满 2 次免小鱼干领养且进度自动清零。
  expect(nextAdoptionCoinCost(s)).toBe(ADOPTION_COIN_COSTS[2])
  expect(nextAdoptionAdTarget(s)).toBe(2)
  expect(canAdoptByAd(s)).toBe(false)
  expect(recordAdoptionAd(s)).toEqual({watched:1,target:2,ready:false})
  expect(nextAdoptionAdProgress(s)).toBe(1)
  expect(canAdoptByAd(s)).toBe(false)
  expect(adoptCat(s,'ragdoll','雪球',2,'ad')).toBe(false)
  expect(recordAdoptionAd(s)).toEqual({watched:2,target:2,ready:true})
  expect(canAdoptByAd(s)).toBe(true)
  expect(adoptCat(s,'ragdoll','雪球',2,'ad')).toBe(true)
  expect(s.cats).toHaveLength(3)
  expect(s.coins).toBe(0)
  expect(s.adoptionAdProgress).toBe(0)
  expect(nextAdoptionAdTarget(s)).toBe(2)
  expect(nextAdoptionCoinCost(s)).toBe(1000)
})

describe('背包、互动与楼层独立装扮',()=>{
  it('未领养不会使用库存，类别错误或没有库存时不改动存档',()=>{
    const s=newSave()
    s.inventory={'猫条':1,'项圈':1,'毛线球':1}
    const before=JSON.stringify(s)
    expect(petCat(s)).toBeUndefined()
    expect(feedCat(s,'猫条')).toBeUndefined()
    expect(playWithCat(s,'毛线球')).toBeUndefined()
    expect(toggleEquip(s,'项圈')).toBe(false)
    expect(JSON.stringify(s)).toBe(before)
    const home=adopted(), original=JSON.stringify(home)
    for (const name of ['未知','项圈','毛线球','冻干']) expect(feedCat(home,name)).toBeUndefined()
    for (const name of ['猫条','冻干','逗猫棒']) expect(playWithCat(home,name)).toBeUndefined()
    expect(toggleEquip(home,'猫条')).toBe(false)
    expect(toggleEquip(home,'软垫')).toBe(false)
    expect(JSON.stringify(home)).toBe(original)
  })

  it('去掉亲密值与升级返币，饱食与心情封顶并返回真实增长',()=>{
    const s=adopted(), cat=s.cats[0]
    s.inventory['猫条']=1
    cat.mood=95; cat.hunger=98
    expect(petCat(s)).toEqual({mood:5,hunger:0})
    expect(feedCat(s,'猫条')).toEqual({mood:0,hunger:2})
    expect(s.coins).toBe(levels[0].rewardCoins)
    expect(s.inventory['猫条']).toBe(0)
    expect(feedCat(s,'猫条')).toBeUndefined()
    expect(cat).toMatchObject({affection:0,mood:100,hunger:100})
    expect(puzzleCoinBonusRate(s)).toBe(0)
    expect(hasExtraSnackPerk(s)).toBe(false)
  })

  it.each(items)('$name 恰价可买；重复购买按消耗品或永久物品处理',item=>{
    const s=adopted()
    s.inventory={}; s.coins=item.price-1
    expect(buyItem(s,item.name)).toBe(false)
    expect(s.coins).toBe(item.price-1)
    s.coins++
    expect(buyItem(s,item.name)).toBe(true)
    expect(s.coins).toBe(0)
    s.coins=item.price
    expect(buyItem(s,item.name)).toBe(item.kind==='snack')
    if (item.kind==='snack') {
      expect(feedCat(s,item.name)?.hunger).toBeGreaterThan(0)
      expect(s.coins).toBe(0)
    } else if (item.kind==='toy') {
      expect(playWithCat(s,item.name)?.mood).toBeGreaterThan(0)
    } else {
      const floor=item.kind==='room' ? item.floor : 0
      expect(toggleEquip(s,item.name,floor)).toBe(true)
      expect(item.kind==='room'?floorRoom(s,floor)[item.slot]:s.cats[0].equipped[item.slot!]).toBe(item.name)
    }
    expect(s.inventory[item.name]).toBe(1)
    if (item.kind!=='snack') expect(s.coins).toBe(item.price)
    expect(buyItem(s,'未知')).toBe(false)
  })

  it('四个槽位叠穿，同槽替换与卸下保留永久所有权且通关不篡改背包',()=>{
    const s=adopted()
    s.coins=500
    for (const name of ['软垫','项圈','草莓披风','小橘帽','小领结']) {
      buyItem(s,name); toggleEquip(s,name)
    }
    expect(s.cats[0].equipped).toEqual({mat:'软垫',neck:'小领结',cape:'草莓披风',hat:'小橘帽'})
    reward(s,levels[6],10)
    expect(s.inventory['软垫']).toBe(1)
    toggleEquip(s,'小领结')
    expect(s.cats[0].equipped).toEqual({mat:'软垫',cape:'草莓披风',hat:'小橘帽'})
    expect(s.inventory['项圈']).toBe(1)
    expect(s.inventory['小领结']).toBe(1)
  })

  it('四层各买齐七件，跨层摆放失败，单件收起与重读不影响其他楼层',()=>{
    const s=adopted()
    s.coins=3000
    for (const theme of FLOOR_THEMES) {
      expect(theme.recommended).toHaveLength(7)
      for (const name of theme.recommended) {
        expect(buyItem(s,name)).toBe(true)
        expect(toggleFloorRoom(s,(theme.floor+1)%4,name)).toBe(false)
        expect(toggleFloorRoom(s,theme.floor,name)).toBe(true)
      }
      expect(Object.values(floorRoom(s,theme.floor)).sort()).toEqual([...theme.recommended].sort())
    }
    expect(toggleFloorRoom(s,1,'多层实木猫爬架')).toBe(true)
    const restored=readSave(JSON.stringify(s),30)
    expect(restored.floorRooms).toEqual(s.floorRooms)
    expect(restored.floorRooms.map(room=>Object.keys(room).length)).toEqual([7,6,7,7])
  })

  it('存档只保留在摆物件的合法位置，并夹紧越界坐标',()=>{
    const s=adopted()
    s.inventory={猫耳造型猫砂盆:1,编织猫吊床:1}
    toggleFloorRoom(s,0,'猫耳造型猫砂盆')
    toggleFloorRoom(s,2,'编织猫吊床')
    expect(setFloorRoomPos(s,0,'furniture',{nx:NaN,ny:.5})).toBe(false)
    expect(setFloorRoomPos(s,0,'furniture',{nx:.6425,ny:.725})).toBe(true)
    expect(setFloorRoomPos(s,2,'furniture',{nx:1.5,ny:-.2})).toBe(true)
    const restored=readSave(JSON.stringify(s),30)
    expect(floorRoomPositions(restored,0).furniture).toEqual({nx:.6425,ny:.725})
    expect(floorRoomPositions(restored,2).furniture).toEqual({nx:.97,ny:.08})
  })
})

it('仅记录解锁关的旧档也能补领首猫，直接喂背包里的旧零食，并兑换旧墙纸',()=>{
  const s=readSave('{"unlockedLevel":3,"coins":32,"inventory":{"冻干":2,"樱花墙纸":1},"room":{"wallpaper":"樱花墙纸"}}',10)
  expect(canAdoptFree(s)).toBe(true)
  expect(adoptCat(s,'ragdoll','雪球',200)).toBe(true)
  expect(feedCat(s,'冻干')).toBeDefined()
  expect(s.inventory['冻干']).toBe(1)
  expect(s.coins).toBe(72)
  expect(floorRoom(s,0)).toEqual({})
})

it('猫名去首尾空白并限八个码点，空名和未选猫均不写入',()=>{
  const s=adopted()
  expect(sanitizeCatName('  橘猫😺一二三四五六  ')).toBe('橘猫😺一二三四五')
  expect(sanitizeCatName('　 ')).toBeUndefined()
  expect(renameCat(newSave(),'小满')).toBe(false)
  expect(renameCat(s,' ')).toBe(false)
  expect(currentCat(s)?.name).toBe('橘宝')
  expect(renameCat(s,'  小满  ')).toBe(true)
  expect(renameCat(s,'小满')).toBe(false)
  expect(readSave(JSON.stringify(s),30).cats[0].name).toBe('小满')
})
