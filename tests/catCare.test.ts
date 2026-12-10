import { describe, expect, it } from 'vitest'
import { adoptCat, buyItem, canAdoptExtra, canAdoptFree, currentCat, feedCat, floorRoom, floorRoomPositions, petCat,
  hasExtraSnackPerk, puzzleCoinBonusRate, playWithCat, renameCat, sanitizeCatName, selectCat, setFloorRoomPos, toggleEquip, toggleFloorRoom } from '../src/core/catCare'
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

it('目录的价格、类别与穿戴槽位完整，能直接读取全部关卡奖励',()=>{
  expect(items.map(i=>[i.name,i.price,i.slot??i.kind])).toEqual([
    ['猫条',15,'snack'],['小鱼干零食',20,'snack'],['冻干',25,'snack'],
    ['毛线球',35,'toy'],['逗猫棒',45,'toy'],['蝴蝶结',40,'neck'],['小领结',25,'neck'],
    ['项圈',60,'neck'],['草莓披风',30,'cape'],['草帽',55,'hat'],['小橘帽',70,'hat'],['软垫',50,'mat'],
    ['樱花墙纸',40,'wallpaper'],['星空墙纸',55,'wallpaper'],['向日葵毯',35,'rug'],['彩虹编织毯',50,'rug'],
    ['木质猫爬架',65,'furniture'],['暖阳吊篮',75,'furniture'],['花架绿植',40,'decor'],['彩旗吊灯',45,'decor'],
    ['云朵猫窝',55,'bed'],['草莓软垫窝',50,'bed'],['吐司猫窝',45,'bed'],
    ['编织吊床',70,'furniture'],['原木猫爬架',80,'furniture'],
    ['猫爪喂食柜',60,'cabinet'],['甜品小吧台',75,'cabinet'],['原木小书架',65,'cabinet'],
    ['猫抓板沙发',55,'play'],['毛线球花篮',40,'play'],
    ['猫爪圆地毯',45,'rug'],['草莓猫爪毯',45,'rug'],
    ['陶土小盆栽',30,'plant'],['垂吊绿萝架',45,'plant'],
    ['墙面小搁板',40,'decor'],['猫爪小挂钟',50,'decor'],
    ['观星望远镜',75,'furniture'],['暖黄星星灯',50,'decor'],
    ['软糯抱枕堆',45,'play'],['立式逗猫棒架',55,'cabinet'],
    ['陶瓷食盆',40,'cabinet'],['猫咪小水碗',35,'play'],['小门花环',35,'decor']
  ])
  expect(items.filter(i=>i.kind==='wearable')).toHaveLength(7)
  expect(items.filter(i=>i.kind==='room')).toHaveLength(31)
  expect(FLOOR_THEMES.map(f=>f.title)).toEqual(['1F · 生活层','2F · 玩耍层','3F · 休息层','4F · 观景层'])
  for (const theme of FLOOR_THEMES) {
    for (const name of theme.recommended) expect(findItem(name)?.kind).toBe('room')
  }
  for (const level of levels) expect(findItem(level.item)).toBeDefined()
})

it('首只必须先通第一关；每两关发放免费名额直至领养全部 6 只猫，重复通关不计数',()=>{
  const save=newSave()
  save.coins=800
  expect(canAdoptFree(save)).toBe(false)
  expect(canAdoptExtra(save)).toBe(false)
  expect(adoptCat(save,'siamese','摩卡',42)).toBe(false)
  for (const [i,b] of breeds.entries()) {
    if (i) {
      reward(save,levels[2*i-1],20)
      reward(save,levels[2*i-1],20)
      expect(canAdoptFree(save)).toBe(false)
    }
    reward(save,levels[2*i],20)
    const coins=save.coins
    expect(canAdoptFree(save)).toBe(true)
    expect(adoptCat(save,b.id,' ',42)).toBe(true)
    expect(currentCat(save)).toMatchObject({breed:b.id,name:b.names[0],adoptedAt:42})
    expect(save.floorRooms.length).toBe(Math.max(4,i+1))
    expect(save.coins).toBe(coins)
  }
  expect(canAdoptFree(save)).toBe(false)
  expect(canAdoptExtra(save)).toBe(false)
  expect(adoptCat(save,'orange','重复',42)).toBe(false)
})

it('提前领养校验差一币、恰好够和已有品种，选猫只接受已有身份且互动仅涨心情不涨亲密',()=>{
  const s=adopted()
  s.coins=79
  expect(canAdoptExtra(s)).toBe(false)
  expect(adoptCat(s,'calico','花花',1)).toBe(false)
  s.coins++
  expect(adoptCat(s,'orange','重名',1)).toBe(false)
  expect(s.coins).toBe(80)
  expect(canAdoptExtra(s)).toBe(true)
  expect(adoptCat(s,'silver','汤圆',1)).toBe(true)
  expect(s.coins).toBe(0)
  expect(selectCat(s,'不存在')).toBe(false)
  expect(currentCat(s)?.name).toBe('汤圆')
  expect(selectCat(s,s.cats[0].id)).toBe(true)
  petCat(s)
  expect(s.cats.map(c=>c.mood)).toEqual([68,60])
  expect(s.cats.map(c=>c.affection)).toEqual([0,0])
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
    cat.mood=95; cat.hunger=98
    expect(petCat(s)).toEqual({mood:5,hunger:0})
    expect(feedCat(s,'猫条')).toEqual({mood:0,hunger:2})
    expect(s.coins).toBe(20)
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
      expect(toggleEquip(s,item.name,0)).toBe(true)
      expect(item.kind==='room'?floorRoom(s,0)[item.slot]:s.cats[0].equipped[item.slot!]).toBe(item.name)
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

  it('每层楼独立装扮，已购家具仅作用于当前层且重启持久化',()=>{
    const s=adopted()
    s.coins=600
    expect(adoptCat(s,'silver','汤圆',200)).toBe(true)
    for (const name of ['樱花墙纸','星空墙纸','木质猫爬架','暖阳吊篮']) {
      expect(buyItem(s,name)).toBe(true)
    }
    // 1 楼装扮樱花墙纸 + 木质猫爬架；2 楼装扮星空墙纸 + 暖阳吊篮
    expect(toggleFloorRoom(s,0,'樱花墙纸')).toBe(true)
    expect(toggleFloorRoom(s,0,'木质猫爬架')).toBe(true)
    expect(toggleFloorRoom(s,1,'星空墙纸')).toBe(true)
    expect(toggleFloorRoom(s,1,'暖阳吊篮')).toBe(true)
    expect(floorRoom(s,0)).toEqual({wallpaper:'樱花墙纸',furniture:'木质猫爬架'})
    expect(floorRoom(s,1)).toEqual({wallpaper:'星空墙纸',furniture:'暖阳吊篮'})
    // 卸下 2 楼吊篮不影响 1 楼装扮
    expect(toggleFloorRoom(s,1,'暖阳吊篮')).toBe(true)
    expect(floorRoom(s,0)).toEqual({wallpaper:'樱花墙纸',furniture:'木质猫爬架'})
    expect(floorRoom(s,1)).toEqual({wallpaper:'星空墙纸'})
    // 持久化并恢复
    const restored=readSave(JSON.stringify(s),30)
    expect(restored.floorRooms[0]).toEqual({wallpaper:'樱花墙纸',furniture:'木质猫爬架'})
    expect(restored.floorRooms[1]).toEqual({wallpaper:'星空墙纸'})
  })

  it('8 个预设房间槽位独立并存，四层装扮互不覆盖且重启持久化',()=>{
    const s=adopted()
    s.coins=2000
    const set1=['樱花墙纸','猫爪圆地毯','云朵猫窝','原木猫爬架','猫爪喂食柜','猫抓板沙发','陶土小盆栽','墙面小搁板']
    for (const name of set1) {
      expect(buyItem(s,name)).toBe(true)
      expect(toggleFloorRoom(s,0,name)).toBe(true)
    }
    expect(buyItem(s,'草莓软垫窝')).toBe(true)
    expect(buyItem(s,'甜品小吧台')).toBe(true)
    expect(toggleFloorRoom(s,3,'草莓软垫窝')).toBe(true)
    expect(toggleFloorRoom(s,3,'甜品小吧台')).toBe(true)
    expect(floorRoom(s,0)).toEqual({
      wallpaper:'樱花墙纸',rug:'猫爪圆地毯',bed:'云朵猫窝',furniture:'原木猫爬架',
      cabinet:'猫爪喂食柜',play:'猫抓板沙发',plant:'陶土小盆栽',decor:'墙面小搁板'
    })
    expect(floorRoom(s,3)).toEqual({bed:'草莓软垫窝',cabinet:'甜品小吧台'})
    const restored=readSave(JSON.stringify(s),30)
    expect(restored.floorRooms[0]).toEqual(floorRoom(s,0))
    expect(restored.floorRooms[3]).toEqual({bed:'草莓软垫窝',cabinet:'甜品小吧台'})
  })

  it('家具自定义坐标按楼层归一化保存与夹紧，经重启持久化且忽略壁纸与非法值',()=>{
    const s=adopted()
    expect(setFloorRoomPos(s,0,'wallpaper',{nx:0.5,ny:0.5})).toBe(false)
    expect(setFloorRoomPos(s,0,'bed',{nx:Number.NaN,ny:0.5})).toBe(false)
    expect(setFloorRoomPos(s,0,'bed',{nx:0.6425,ny:0.725})).toBe(true)
    expect(setFloorRoomPos(s,2,'decor',{nx:1.5,ny:-0.2})).toBe(true)
    expect(floorRoomPositions(s,0).bed).toEqual({nx:0.6425,ny:0.725})
    expect(floorRoomPositions(s,2).decor).toEqual({nx:0.97,ny:0.08})
    const restored=readSave(JSON.stringify(s),30)
    expect(floorRoomPositions(restored,0).bed).toEqual({nx:0.6425,ny:0.725})
    expect(floorRoomPositions(restored,2).decor).toEqual({nx:0.97,ny:0.08})
  })
})

it('仅记录解锁关的旧档也能补领首猫，直接喂背包里的旧零食，并迁移旧房间到 1 楼',()=>{
  const s=readSave('{"unlockedLevel":3,"coins":32,"inventory":{"冻干":2,"樱花墙纸":1},"room":{"wallpaper":"樱花墙纸"}}',10)
  expect(canAdoptFree(s)).toBe(true)
  expect(adoptCat(s,'ragdoll','雪球',200)).toBe(true)
  expect(feedCat(s,'冻干')).toBeDefined()
  expect(s.inventory['冻干']).toBe(1)
  expect(s.coins).toBe(32)
  expect(floorRoom(s,0)).toEqual({wallpaper:'樱花墙纸'})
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
