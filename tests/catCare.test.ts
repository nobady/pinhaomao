import { describe, expect, it } from 'vitest'
import { adoptCat, affectionProgress, buyItem, canAdoptExtra, canAdoptFree, currentCat, feedCat, petCat,
  hasExtraSnackPerk, puzzleCoinBonusRate, playWithCat, renameCat, sanitizeCatName, selectCat, toggleEquip } from '../src/core/catCare'
import { newSave, readSave, reward } from '../src/core/storage'
import { breeds, findItem, items } from '../src/data/cats'
import { levels } from '../src/data/levels'

function adopted() {
  const save=newSave()
  reward(save,levels[0],10)
  expect(adoptCat(save,'orange','橘宝',123)).toBe(true)
  return save
}

it('五种猫均有独立绘本配色、性格、候选名和专属台词',()=>{
  expect(breeds.map(b=>[b.id,b.title,b.names[0]])).toEqual([
    ['orange','大橘','橘宝'],['ragdoll','布偶','雪球'],['calico','三花','花花'],
    ['tuxedo','奶牛','奥利奥'],['siamese','暹罗','摩卡']
  ])
  expect(new Set(breeds.map(b=>b.coat)).size).toBe(5)
  for (const b of breeds) {
    expect(b.trait.length).toBeGreaterThan(0)
    expect(new Set(b.names).size).toBeGreaterThan(1)
    expect(b.lines.length).toBeGreaterThan(1)
  }
  const lines=breeds.flatMap(b=>b.lines)
  expect(new Set(lines).size).toBe(lines.length)
})

it('目录的价格、类别与穿戴槽位完整，能直接读取全部十关奖励',()=>{
  expect(items.map(i=>[i.name,i.price,i.slot??i.kind])).toEqual([
    ['猫条',15,'snack'],['小鱼干零食',20,'snack'],['冻干',25,'snack'],
    ['毛线球',35,'toy'],['逗猫棒',45,'toy'],['蝴蝶结',40,'neck'],['小领结',25,'neck'],
    ['项圈',60,'neck'],['草莓披风',30,'cape'],['草帽',55,'hat'],['小橘帽',70,'hat'],['软垫',50,'mat'],
    ['樱花墙纸',40,'wallpaper'],['星空墙纸',55,'wallpaper'],['向日葵毯',35,'rug'],['彩虹编织毯',50,'rug'],
    ['木质猫爬架',65,'furniture'],['暖阳吊篮',75,'furniture'],['花架绿植',40,'decor'],['彩旗吊灯',45,'decor']
  ])
  expect(items.filter(i=>i.kind==='wearable')).toHaveLength(7)
  for (const level of levels) expect(findItem(level.item)).toBeDefined()
})

it('首只必须先通第一关；1、3、5、7、9 关发放免费名额，重复通关不计数',()=>{
  const save=newSave()
  save.coins=800
  expect(canAdoptFree(save)).toBe(false)
  expect(canAdoptExtra(save)).toBe(false)
  expect(adoptCat(save,'siamese','摩卡',42)).toBe(false)
  for (const [i,b] of breeds.entries()) {
    if (i) {
      reward(save,levels[2*i-1],10)
      reward(save,levels[2*i-1],10)
      expect(canAdoptFree(save)).toBe(false)
    }
    reward(save,levels[2*i],10)
    const coins=save.coins
    expect(canAdoptFree(save)).toBe(true)
    expect(adoptCat(save,b.id,' ',42)).toBe(true)
    expect(currentCat(save)).toMatchObject({breed:b.id,name:b.names[0],adoptedAt:42})
    expect(save.coins).toBe(coins)
  }
  expect(canAdoptFree(save)).toBe(false)
  expect(canAdoptExtra(save)).toBe(false)
  expect(adoptCat(save,'orange','重复',42)).toBe(false)
})

it('提前领养校验差一币、恰好够和已有品种，选猫只接受已有身份',()=>{
  const s=adopted()
  s.coins=79
  expect(canAdoptExtra(s)).toBe(false)
  expect(adoptCat(s,'calico','花花',1)).toBe(false)
  s.coins++
  expect(adoptCat(s,'orange','重名',1)).toBe(false)
  expect(s.coins).toBe(80)
  expect(canAdoptExtra(s)).toBe(true)
  expect(adoptCat(s,'calico','花花',1)).toBe(true)
  expect(s.coins).toBe(0)
  expect(selectCat(s,'不存在')).toBe(false)
  expect(currentCat(s)?.name).toBe('花花')
  expect(selectCat(s,s.cats[0].id)).toBe(true)
  petCat(s)
  expect(s.cats.map(c=>c.affection)).toEqual([6,0])
})

describe('背包、升级和互动',()=>{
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

  it('临界升级一次返币，饱食与心情封顶并返回真实增长',()=>{
    const s=adopted(), cat=s.cats[0]
    cat.affection=44; cat.mood=95; cat.hunger=98
    expect(affectionProgress(49)).toEqual({level:1,current:49,needed:50,total:49,nextTarget:50})
    expect(petCat(s)).toEqual({affection:6,mood:5,hunger:0,bonus:20})
    expect(affectionProgress(cat.affection)).toEqual({level:2,current:0,needed:50,total:50,nextTarget:100})
    expect(affectionProgress(56)).toEqual({level:2,current:6,needed:50,total:56,nextTarget:100})
    expect(affectionProgress(112)).toEqual({level:3,current:12,needed:50,total:112,nextTarget:150})
    expect(affectionProgress(168)).toEqual({level:4,current:18,needed:50,total:168,nextTarget:200})
    expect(affectionProgress(230)).toEqual({level:5,current:30,needed:50,total:230,nextTarget:250})
    expect(feedCat(s,'猫条')).toEqual({affection:14,mood:0,hunger:2,bonus:0})
    expect(s.coins).toBe(40)
    expect(s.inventory['猫条']).toBe(0)
    expect(feedCat(s,'猫条')).toBeUndefined()
    expect(cat).toMatchObject({affection:64,mood:100,hunger:100})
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
      expect(feedCat(s,item.name)?.affection).toBeGreaterThan(6)
      expect(s.coins).toBe(0)
    } else if (item.kind==='toy') {
      expect(playWithCat(s,item.name)?.mood).toBeGreaterThan(0)
      expect(playWithCat(s,item.name)?.affection).toBeGreaterThan(0)
    } else {
      expect(toggleEquip(s,item.name)).toBe(true)
      expect(item.kind==='room'?s.room[item.slot]:s.cats[0].equipped[item.slot!]).toBe(item.name)
    }
    expect(s.inventory[item.name]).toBe(1)
    if (item.kind!=='snack') expect(s.coins).toBe(item.price)
    expect(buyItem(s,'未知')).toBe(false)
  })

  it('四个槽位叠穿，同槽替换、卸下和首通重复掉落都保留永久所有权',()=>{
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
})

it('仅记录解锁关的旧档也能补领首猫，直接喂背包里的旧零食',()=>{
  const s=readSave('{"unlockedLevel":3,"coins":32,"inventory":{"冻干":2}}',10)
  expect(canAdoptFree(s)).toBe(true)
  expect(adoptCat(s,'ragdoll','雪球',200)).toBe(true)
  expect(feedCat(s,'冻干')).toBeDefined()
  expect(s.inventory['冻干']).toBe(1)
  expect(s.coins).toBe(32)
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

it.each([
  [50,20,'小领结',.1], [100,30,'向日葵毯',.2], [150,40,'木质猫爬架',.3], [200,60,'彩旗吊灯',.5]
] as const)('跨过 %i 亲密送永久礼，重复礼折币；最高等级决定全家首通收益',(threshold,coins,gift,rate)=>{
  for (const owned of [false,true]) {
    const s=adopted(), cat=s.cats[0]
    cat.affection=threshold-1
    if (owned) s.inventory[gift]=1
    const upgrade=coins+(owned?15:0)
    expect(petCat(s)?.bonus).toBe(upgrade)
    expect(s.coins).toBe(20+upgrade)
    expect(s.inventory[gift]).toBe(1)
    // 切到低等级的另一只猫，拼图仍享最高加成。
    s.unlockedLevel=4; adoptCat(s,'calico','小满',100)
    expect(currentCat(s)?.affection).toBe(0)
    expect(puzzleCoinBonusRate(s)).toBe(rate)
    expect(hasExtraSnackPerk(s)).toBe(threshold>=150)
    const count=()=>items.filter(i=>i.kind==='snack').reduce((n,i)=>n+(s.inventory[i.name]??0),0)
    const before=count()
    expect(reward(s,levels[1],30)).toBe(20+20*rate)
    expect(s.coins).toBe(40+upgrade+20*rate)
    expect(count()-before).toBe(threshold>=150?2:1)
    const snapshot=JSON.stringify(s)
    expect(reward(s,levels[1],30)).toBe(0)
    expect(JSON.stringify(s)).toBe(snapshot)
  }
})
it('五级后每级送 20 鱼干并保留最高权益',()=>{
  const s=adopted(); s.cats[0].affection=249
  expect(petCat(s)?.bonus).toBe(20)
  expect(puzzleCoinBonusRate(s)).toBe(.5)
  expect(hasExtraSnackPerk(s)).toBe(true)
})
it('房间四槽独立切换、卸下保留所有权',()=>{
  const s=adopted(); s.coins=500
  for (const item of items.filter(i=>i.kind==='room')) {
    expect(toggleEquip(s,item.name)).toBe(false)
    expect(buyItem(s,item.name)).toBe(true)
    expect(toggleEquip(s,item.name)).toBe(true)
    expect(s.room[item.slot]).toBe(item.name)
  }
  expect(s.room).toEqual({wallpaper:'星空墙纸',rug:'彩虹编织毯',furniture:'暖阳吊篮',decor:'彩旗吊灯'})
  toggleEquip(s,'木质猫爬架'); toggleEquip(s,'木质猫爬架')
  expect(s.room).toEqual({wallpaper:'星空墙纸',rug:'彩虹编织毯',decor:'彩旗吊灯'})
  expect(s.inventory['木质猫爬架']).toBe(1); expect(s.cats[0].equipped).toEqual({})
})
