import { CatRoam, ROAM_MAX_X, ROAM_MIN_X, ROAM_SCALE_BACK, ROAM_SCALE_FRONT, type RoamStage, type RoomSpot } from '../src/render/catRoam'
import { clearTreehouseAssets } from '../src/render/catHomeScene'
import { CatTowerRoam } from '../src/render/catTowerRoam'
import * as catArt from '../src/render/catArt'
import * as drawUtils from '../src/render/drawUtils'
import * as roomArt from '../src/render/roomArt'
import { createWebAdapter } from '../src/platform/webAdapter'
import { newCat } from '../src/core/catCare'
import { PuzzleEngine } from '../src/core/puzzleEngine'
import { afterEach, expect, it, vi } from 'vitest'
import { GameApp, HOME_BG_IMAGE, HOME_CAT_IMAGES } from '../src/game/gameApp'
import { levels } from '../src/data/levels'
import { newSave } from '../src/core/storage'
import type { Save } from '../src/core/types'
import type { Input, PlatformAdapter } from '../src/platform/adapter'

afterEach(()=>{ catArt.clearCatSprites(); clearTreehouseAssets(); roomArt.clearFurnitureAtlas(); vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals() })

// 常规玩法回归从已读教学的存档开始，首次体验用例显式传入全新存档。
function returningSave() {
  return {...newSave(),tutorials:{puzzleDone:true,hintIntroDone:true,homeGuideDone:true}}
}
function game(initial = returningSave(), overrides: Partial<PlatformAdapter> = {}) {
  vi.useFakeTimers()
  vi.spyOn(Math,'random').mockReturnValue(0)
  let input!: (event: Input)=>void
  let frame: (()=>void) | undefined
  let saved = initial
  const labels: string[] = []
  const strokes: string[] = []
  const fills: string[] = []
  const textX = new Map<string,number>()
  const textY = new Map<string,number>()
  const confetti: number[][] = []
  const samples: number[][] = []
  const images: CanvasImageSource[] = []
  const transforms: number[][] = []
  // 记录真正的绘制命令，借此核对实际显示的状态，不访问 GameApp 私有字段。
  const ctx = new Proxy({} as CanvasRenderingContext2D,{get:(target,prop)=>{
    if (prop==='createLinearGradient' || prop==='createRadialGradient') return ()=>({addColorStop(){}})
    if (prop==='stroke') return ()=>strokes.push(String(target.strokeStyle))
    if (prop==='fill') return ()=>fills.push(String(target.fillStyle))
    if (prop==='setTransform') return (...args:number[])=>{
      // 节流回调可能直接返回；仅在真正绘制新帧时替换记录，以保留屏幕上的图鉴内容。
      strokes.length=0
      fills.length=0
      labels.length=0
      images.length=0
      samples.length=0
      transforms.length=0
      textY.clear(); textX.clear()
      confetti.length=0
      transforms.push(args)
    }
    if (prop==='translate') return (x:number,y:number)=>confetti.push([x,y])
    if (prop==='fillText') return (s:string,_x:number,y:number)=>{
      labels.push(s); textX.set(s,_x); textY.set(s,y)
    }
    if (prop==='drawImage') return (img:CanvasImageSource,...coords:number[])=>{images.push(img); samples.push(coords)}
    return ()=>{}
  }})
  const loadImage=vi.fn(async()=>({width:540,height:960}) as HTMLImageElement)
  const play=vi.fn(), vibrate=vi.fn(), setMuted=vi.fn(), unlockAudio=vi.fn()
  // 使用实际 Web 适配器的增长模拟，只替换画布、时钟和存储以捕获可观察结果。
  vi.stubGlobal('document',{querySelector:()=>({})})
  new GameApp({
    ...createWebAdapter(),
    canvas:{width:0,height:0,getContext:()=>ctx},
    screen:()=>({width:430,height:944,dpr:2,left:20,right:410,top:50,bottom:894}),
    onResize(){}, onInput(fn){input=fn}, frame(fn){frame=fn},
    read:()=>JSON.stringify(initial), write:(_,raw)=>{saved=JSON.parse(raw) as Save},
    loadImage, play, setMuted, unlockAudio, vibrate, rewardedVideo:async()=>true, ...overrides
  })
  function step(ms=0) {
    vi.advanceTimersByTime(ms)
    if (frame) {
      const draw=frame
      frame=undefined
      draw()
    }
  }
  function send(kind:Input['kind'],x:number,y:number,id=1) {
    // 触点含左右留白及顶部安全区，以便同时检查输入与绘制的坐标换算。
    const screen=overrides.screen?.()
    input({kind,x:x+(screen?.left??20),y:y+(screen?.top??50),id})
  }
  function rawTap(x:number,y:number) { input({kind:'down',x,y,id:1}); input({kind:'up',x,y,id:1}); step() }
  function tap(x:number,y:number) { send('down',x,y); send('up',x,y); step() }
  async function settle() { await vi.advanceTimersByTimeAsync(0); step() }
  function tapLabel(title: string) {
    expect(labels).toContain(title)
    tap(textX.get(title)!,textY.get(title)!)
  }
  return {step,send,rawTap,tap,tapLabel,settle,loadImage,play,setMuted,unlockAudio,vibrate,labels,strokes,fills,images,samples,transforms,textX,textY,confetti,get save(){return saved}}
}

// 拼图专项用例也从实际首页触点开局，避免把默认场景改回拼图。
function puzzleGame(initial = returningSave(), overrides: Partial<PlatformAdapter> = {}) {
  const g=game(initial,overrides)
  g.step()
  g.tapLabel('关卡'+debug().levelId)
  return g
}

it('原图轻点关闭、锁关不可选、拖动整组与取消手势均走真实指针入口', async()=>{
  const g=puzzleGame()
  expect(g.labels).toContain('正在展开插画…')
  await g.settle()
  expect(g.images).toHaveLength(9)
  g.tap(195,808)
  expect(g.labels).toContain('轻点任意处收起原图')
  g.tap(2,2)
  expect(g.labels).not.toContain('轻点任意处收起原图')
  g.tap(28,34); g.tapLabel('返回首页'); g.tapLabel('关卡2')
  expect(g.labels).toContain('请先完成第 1 关')
  g.tapLabel('知道啦'); g.tapLabel('关卡1'); await g.settle()
  g.send('down',54,181); g.send('move',336,651); g.send('up',336,651,2); g.send('cancel',336,651)
  g.step(400)
  expect(debug()).toMatchObject({mergedEdges:0,steps:0})
  // 宿主可能只交付起点和终点；松手仍需识别跨屏拖拽。
  g.send('down',54,181); g.send('up',336,651); g.step(600)
  expect(debug().steps).toBe(1)
  g.tap(28,34); g.tapLabel('返回首页'); g.tapLabel('关卡1'); await g.settle()
  expect(debug()).toMatchObject({mergedEdges:0,steps:0})
  expect(g.images).toHaveLength(9)
  // 打开设置分别关闭音乐与音效后，整体静音态同步为 true。
  g.tap(28,34); g.tap(251,338); g.tap(251,418)
  expect(g.save).toMatchObject({musicMuted:true,sfxMuted:true,muted:true})
})

it('64 块典藏实盘支持跨屏点选、组内取消、边缘夹紧和拖拽接管',async()=>{
  const outline=vi.spyOn(drawUtils,'groupPath')
  const g=puzzleGame({...returningSave(),unlockedLevel:109})
  await g.settle()
  const x=(col:number)=>13+(col+.5)*364/8, y=(row:number)=>94+(row+.5)*648/8
  const tap=(col:number,row:number)=>g.tap(x(col),y(row))
  const goldBorder=()=>g.strokes.includes('#F4AB23')
  expect(g.images).toHaveLength(64)
  // 全盘起始为独立单块，真实裁切应保留 0.5px 紧挨内缩、加宽白边与细黑外缘。
  expect(outline).toHaveBeenCalledTimes(64)
  for (const call of outline.mock.calls) {
    expect(call[4]).toBeCloseTo(0.5)
  }
  expect(g.strokes.filter(color=>color==='#FFFFFF')).toHaveLength(64)
  expect(g.strokes.filter(color=>color==='#2A2A2A')).toHaveLength(64)
  // 关号决定开局，从相同的默认盘取得左上两块，再通过真实触点组成顶行连体。
  const [first,second]=new PuzzleEngine(levels[108]).pieces
  g.play.mockClear()
  g.send('down',x(first.curX),y(first.curY)); g.send('up',x(first.curX)+3,y(first.curY)+4); g.step()
  expect(goldBorder()).toBe(false)
  expect(g.play).not.toHaveBeenCalledWith('select')
  expect(g.play).not.toHaveBeenCalledWith('lift')
  tap(0,0); g.step(600)
  expect(debug()).toMatchObject({mergedEdges:0,steps:1})
  tap(second.curX,second.curY); tap(1,0); g.step(600)
  expect(debug()).toMatchObject({mergedEdges:1,steps:2})
  expect(g.vibrate).toHaveBeenLastCalledWith('light')
  expect(g.images).toHaveLength(63)
  // 两块合并后仅沿整组外轮廓采样一次，共边上没有第二张纹理或黑边。
  expect(g.samples.filter(sample=>sample[6]===364 && sample[7]===648)).toHaveLength(1)
  tap(0,0); tap(1,0)
  expect(goldBorder()).toBe(false)
  expect(debug()).toMatchObject({mergedEdges:1,steps:2})
  // 从连体右端点向左下角，横向位移必须夹为零，两个成员在底行仍属于同一组。
  tap(1,0); tap(0,7); g.step(600)
  expect(debug()).toMatchObject({mergedEdges:1,steps:3})
  tap(1,7); tap(0,7)
  expect(goldBorder()).toBe(false)
  tap(4,5)
  g.play.mockClear()
  g.send('down',x(0),y(7)); g.send('move',x(0)+6,y(7)); g.step()
  expect(goldBorder()).toBe(false)
  expect(g.fills).not.toContain('rgba(255,243,179,.54)')
  expect(g.play).not.toHaveBeenCalledWith('lift')
  g.send('up',x(5),y(0)); g.step(600)
  expect(g.play).toHaveBeenCalledWith('drop')
  tap(5,0); tap(6,0)
  expect(goldBorder()).toBe(false)
  expect(debug()).toMatchObject({mergedEdges:1,steps:4})
})

it('从提示入口拼完前十关与百关终点，完整画作展示 700 毫秒后结算且重玩不重复发奖',async()=>{
  // 依次验证 1–10 关全流程、第 100 关末关结算以及重玩第 1 关不重复发奖。
  const firstTen=levels.slice(0,10)
  const route=[...firstTen,levels[0]]
  const hintsLeft=route.reduce((sum,l)=>sum+l.cols*l.rows,0)
  const g=puzzleGame({...returningSave(),hintsLeft})
  for (const level of route) {
    await g.settle()
    expect(g.loadImage).toHaveBeenCalledWith(level.image)
    const stepsBefore=g.save.hintsLeft
    for (let i=0;i<level.cols*level.rows;i++) {
      g.tap(65,808)
      if (g.play.mock.lastCall?.[0]==='win') break
      g.step(220)
    }
    expect(g.play.mock.lastCall?.[0]).toBe('win')
    expect(g.vibrate).toHaveBeenLastCalledWith('heavy')
    expect(g.save.hintsLeft).toBeLessThan(stepsBefore)
    expect(g.save.completedLevels).toContain(level.id)
    expect(g.save.stamina).toEqual({hearts:5,nextRecoverAt:null})
    g.step(699)
    expect(debug().modal).toBeNull()
    expect(g.labels).not.toContain('通关成功')
    expect(g.samples).toHaveLength(1)
    g.step(1)
    expect(g.labels).toEqual(expect.arrayContaining(['通关成功','分享录屏',
      level.id===1?'领养小猫':'下一关']))
    if (level===levels[0] && g.save.completedLevels.length===10) {
      expect(g.labels).toContain('本关首通奖励已领取')
      break
    }
    if (level.id===1) {
      // 首关经返回地图也能继续下一关，领养闭环由独立用例覆盖。
      g.tap(37,34); g.tapLabel('关卡2')
    } else if (level.id===10) {
      g.tap(37,34)
      for (let k=0;k<3;k++) { g.send('down',195,700); g.send('move',195,120); g.send('up',195,120); g.step() }
      g.tapLabel('关卡1')
    } else g.tap(280,646)
  }
  expect(g.save.coins).toBe(firstTen.reduce((sum, l) => sum + l.rewardCoins, 0))
  expect(g.save.inventory).toEqual({})
  expect(g.save.magnetsLeft).toBe(11)

  // 验证第 184 关（9×9 共 81 块，5★ 压轴关）终点通关后按钮为「返回主页」且回到树顶第 46 页。
  const finale=puzzleGame({...returningSave(),unlockedLevel:184,hintsLeft:184})
  await finale.settle()
  for (let i=0;i<184;i++) {
    finale.tap(65,808)
    if (finale.play.mock.lastCall?.[0]==='win') break
    finale.step(220)
  }
  finale.step(700)
  expect(finale.labels).toEqual(expect.arrayContaining(['通关成功','返回主页','磁铁 ×1']))
  expect(finale.save.coins).toBe(220)
  expect(finale.save.magnetsLeft).toBe(2)
  expect(finale.save.inventory).toEqual({})
  finale.tap(280,646)
  expect(debug()).toMatchObject({mode:'map',mapPage:46})
})

it('广告点两次仅观看一次，未完成不增加次数，成功后提示才扣次',async()=>{
  const rewardedVideo=vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true)
  const g=puzzleGame({...returningSave(),hintsLeft:0},{rewardedVideo})
  await g.settle()
  expect(g.labels).toContain('广告+2')
  g.tap(65,808); g.tap(195,570); g.tap(195,570)
  await g.settle()
  expect(rewardedVideo).toHaveBeenCalledTimes(1)
  expect(g.save.hintsLeft).toBe(0)
  g.tap(195,570); await g.settle()
  expect(g.labels).toEqual(expect.arrayContaining(['提示','2']))
  g.tap(65,808)
  expect(g.save.hintsLeft).toBe(1)
})

it('图片失败自动重试一次，连续失败可手动重试，切关后迟到的旧图不会覆盖新棋盘',async()=>{
  const oldImage={width:1080,height:1920} as HTMLImageElement, newImage={width:1080,height:1920} as HTMLImageElement
  let resolveOld!: (img:CanvasImageSource)=>void
  const secondImage=vi.fn()
    .mockRejectedValueOnce(new Error('缺图1'))
    .mockRejectedValueOnce(new Error('缺图2'))
    .mockImplementationOnce(()=>new Promise(resolve=>{resolveOld=resolve}))
  const loadImage=(path:string)=>path===levels[1].image?secondImage():Promise.resolve(newImage)
  const g=puzzleGame({...returningSave(),unlockedLevel:2},{loadImage})
  await g.settle()
  expect(secondImage).toHaveBeenCalledTimes(2)
  expect(g.labels).toContain('插画加载失败，点此重试')
  g.tap(100,400); g.tap(28,34); g.tapLabel('返回首页'); g.tapLabel('关卡1')
  await g.settle()
  resolveOld(oldImage); await g.settle()
  // 空闲帧只画顶栏，用真实输入触发整盘重绘以检查当前纹理。
  g.tap(195,803); g.tap(2,2)
  expect(g.images).toContain(newImage)
  expect(g.images).not.toContain(oldImage)
})

it.each(levels)('第 $id 关的分片完整覆盖同一画框，源图居中等比取景',async(level)=>{
  const img={width:540,height:[1,2,4,10].includes(level.id)?960:864} as HTMLImageElement
  const g=puzzleGame({...returningSave(),unlockedLevel:level.id},{loadImage:async()=>img})
  await g.settle()
  const scale=Math.max(364/img.width,648/img.height)
  const sx=(img.width-364/scale)/2, sy=(img.height-648/scale)/2
  // 从绘制命令核对每一格的取样原点，宽高各自跟随同一个缩放率。
  const cells=new Set<string>()
  for (const [u,v,sw,sh,x,y,w,h] of g.samples) {
    expect(w).toBeCloseTo(364/level.cols)
    expect(h).toBeCloseTo(648/level.rows)
    expect(sw*scale).toBeCloseTo(w); expect(sh*scale).toBeCloseTo(h)
    expect(u).toBeCloseTo(sx+x/scale); expect(v).toBeCloseTo(sy+y/scale)
    cells.add(Math.round(x/w)+','+Math.round(y/h))
  }
  expect(g.samples).toHaveLength(level.cols*level.rows)
  for (let r=0;r<level.rows;r++) for (let c=0;c<level.cols;c++) expect(cells.has(c+','+r)).toBe(true)
})

it('纵向半格阈值按格高取整，功能坞按下与取消均有反馈', async()=>{
  const g=puzzleGame({...returningSave(),unlockedLevel:4})
  await g.settle()
  // 5×5 在 364×648 下的半格宽为 36.4px、半格高为 64.8px；用 64px 与 65px 区分两轴取整。
  g.send('down',54,150); g.send('up',54,214); g.step(400)
  expect(debug().steps).toBe(0)
  g.send('down',54,150); g.send('up',54,215); g.step(400)
  expect(debug().steps).toBe(1)
  const before=g.textY.get('原图')!
  expect(before).toBe(844-72+24.5)
  g.send('down',195,803); g.step()
  expect(g.textY.get('原图')).toBe(before+2)
  g.send('cancel',195,803); g.step()
  expect(g.textY.get('原图')).toBe(before)
  // 空闲动画继续刷新顶栏，但不会重复绘制静止的棋盘图片。
  g.step(100)
  expect(debug().steps).toBe(1); expect(g.images).toHaveLength(0)
})

it('首通选品种改名 → 猫窝全景进楼层、右侧背包喂食买衣穿戴（无亲密值）→ 拼图与重启恢复',async()=>{
  const g=puzzleGame({...returningSave(),hintsLeft:60,coins:20,inventory:{'猫条':1}})
  await g.settle()
  for (let i=0;i<60;i++) {
    g.tap(65,808)
    if (g.play.mock.lastCall?.[0]==='win') break
    g.step(220)
  }
  g.step(700)
  expect(g.labels).toContain('领养小猫')
  expect(g.labels).toContain('+0')
  g.step(600)
  expect(g.labels).toContain('+30')
  expect(g.labels).toContain('磁铁 ×1')
  expect(g.labels).not.toContain('· 猫条 ×1')
  expect(g.save.magnetsLeft).toBe(2)
  expect(g.save.inventory).toEqual({'猫条':1})
  g.tap(280,646)
  expect(g.labels).toContain('猫咪领养中心')
  g.tap(167,555) // 选第三张三花卡，再抽一个不同于默认值的萌名。
  expect(g.labels).toContain('花花')
  g.tap(270,481)
  expect(g.labels).toContain('锦团')
  g.tap(195,643)
  expect(g.play).toHaveBeenCalledWith('adopt')
  expect(g.vibrate).toHaveBeenLastCalledWith('heavy')
  // 默认进入固定四层主题全景小屋页面，全景清爽无背包按钮，左上回主页改为纯小屋图标，无底部四栏与亲密值条。
  expect(g.labels).toEqual(expect.arrayContaining(['猫咪小屋 · 1只猫','1F · 生活层','2F · 玩耍层','3F · 休息层','4F · 观景层']))
  expect(g.labels).not.toContain('← 回主页')
  expect(g.labels).not.toContain('背包')
  expect(g.labels).not.toContain('0 / 50')
  expect(g.labels).not.toContain('Lv.1')
  // 点击 1F 生活层进入单层互动房间，顶栏为纯图标返回+楼层切换，次行为可视化猫咪状态进度条
  g.tapLabel('1F · 生活层')
  expect(g.labels).toEqual(expect.arrayContaining(['锦团','1F 生活层','50','60','100%','装扮','互动']))
  expect(g.labels).not.toContain('← 全景')
  // 抚摸小猫：轻抚短距划动涨心情、不涨亲密值且不误触横向滑房（真实 71.5% 地板 + 梯形左边界后 1F 初始猫位于 (146, 639)）
  g.send('down',142,638); g.send('move',150,642); g.send('up',156,644); g.step()
  expect(g.play).toHaveBeenCalledWith('purr')
  expect(g.vibrate).toHaveBeenLastCalledWith('light')
  expect(g.save.cats[0].mood).toBe(68)
  expect(g.save.cats[0].affection).toBe(0)
  expect(g.labels).not.toContain('+6 亲密')
  // 点左侧「互动」打开喂食/逗猫/穿搭面板，喂猫条
  g.tapLabel('互动'); g.step(200)
  expect(g.labels).toEqual(expect.arrayContaining(['和 锦团 互动','喂食','逗猫','穿搭']))
  g.tapLabel('猫条')
  expect(g.play).toHaveBeenCalledWith('eat')
  expect(g.save.inventory['猫条']).toBe(0)
  expect(g.save.cats[0].hunger).toBe(74)
  // 切到「穿搭」直接购买并穿戴「小领结」
  g.tapLabel('穿搭'); g.step(50)
  g.tapLabel('小领结')
  expect(g.save.coins).toBe(25)
  g.tapLabel('小领结')
  expect(g.play).toHaveBeenCalledWith('equip')
  expect(g.save.cats[0]).toMatchObject({breed:'calico',name:'锦团',affection:0,hunger:74,equipped:{neck:'小领结'}})
  // 点顶部珊瑚粉圆球关闭面板、静音并返回全景（纯返回图标）再回主页（纯小屋图标）
  g.tap(361,406)
  g.tap(359,29); g.tap(29,27); g.tap(29,27); await g.settle()
  expect(debug()).toMatchObject({mode:'map',mapPage:1})
  const restored=game(g.save)
  await restored.settle(); restored.tapLabel('猫窝')
  expect(restored.labels).toContain('1F · 生活层')
  restored.tapLabel('1F · 生活层')
  expect(restored.labels).toEqual(expect.arrayContaining(['锦团','74']))
  restored.tapLabel('互动'); restored.step(200); restored.tapLabel('穿搭')
  expect(restored.labels).toContain('已穿')
  restored.tapLabel('小领结')
  expect(restored.save.cats[0].equipped).toEqual({})
  expect(restored.play).not.toHaveBeenCalled()
})

it('猫窝入口在未通关时提示，旧档可补领，多猫建多层楼并可切换返回主页',async()=>{
  const fresh=game()
  await fresh.settle(); fresh.tapLabel('猫窝')
  expect(fresh.labels).toContain('完成第 1 关拼图即可免费领养小猫！')
  fresh.tapLabel('知道啦')
  expect(debug().mode).toBe('map')
  const g=game({...returningSave(),unlockedLevel:3,coins:80})
  await g.settle()
  g.tapLabel('猫窝'); g.tap(340,190)
  expect(g.labels).not.toContain('猫咪领养中心')
  g.tapLabel('猫窝'); g.tap(195,643)
  expect(g.save.coins).toBe(80)
  expect(g.labels).toContain('猫咪小屋 · 1只猫')
  // 再领养一只银渐层（第6张卡），入住 2 楼
  g.tapLabel('领养中心'); g.tap(333,555); g.tap(195,643)
  expect(g.save.cats).toHaveLength(2)
  expect(g.save.cats[1].breed).toBe('silver')
  expect(g.save.coins).toBe(0)
  expect(g.labels).toEqual(expect.arrayContaining(['猫咪小屋 · 2只猫','1F · 生活层','2F · 玩耍层','3F · 休息层','4F · 观景层']))
  // 进入 1 楼后左侧可切猫，回全景再点领养中心提示金币不足
  g.tapLabel('1F · 生活层')
  g.tap(36,238)
  expect(g.save.selectedCatId).toBe(g.save.cats[0].id)
  g.tap(29,27)
  g.tapLabel('领养中心'); g.tap(195,643)
  expect(g.labels).toContain('还差 80 金币')
  g.tap(340,190); g.tap(29,27)
  expect(debug()).toMatchObject({mode:'map'})
})

it('短屏下左侧互动面板可喂食、买玩具并反复玩，取消或副指针不会提交操作',async()=>{
  const g=game({...returningSave(),completedLevels:[1],coins:50,inventory:{'猫条':1}},{
    screen:()=>({width:430,height:700,dpr:3,left:20,right:410,top:50,bottom:650})
  })
  await g.settle()
  g.tapLabel('猫窝'); g.tap(195,521)
  g.tapLabel('1F · 生活层')
  g.tapLabel('互动'); g.step(200); g.tapLabel('猫条')
  expect(g.save.inventory['猫条']).toBe(0)
  g.tapLabel('逗猫'); g.step(50)
  const bx=g.textX.get('毛线球')!, by=g.textY.get('毛线球')!
  g.send('down',bx,by); g.send('up',bx,by,2); g.send('cancel',bx,by)
  expect(g.save.coins).toBe(50)
  g.tapLabel('毛线球'); expect(g.save.coins).toBe(15)
  g.tapLabel('毛线球'); g.tapLabel('毛线球')
  expect(g.play).toHaveBeenCalledWith('play')
  expect(g.save.inventory['毛线球']).toBe(1)
  expect(g.save.cats[0].mood).toBe(98)
  expect(g.save.cats[0].affection).toBe(0)
  // 关闭背包后返回全景（700 屏下背包位于底部，点顶部珊瑚粉关闭球）
  g.tap(361,338); g.step(420)
  g.tap(29,27)
  expect(g.labels).not.toContain('毛线球')
  g.tap(29,27); expect(debug().steps).toBe(0)
})

// 调试端与模拟器一样只读取公开快照，状态变化均经触点或宿主回调。
const debug=()=> (globalThis as typeof globalThis & {__PINHAOMAO_DEBUG__:()=> {
  steps:number; remainingSec:number; mode:string; modal:string|null; coins:number; levelId:number; grid:{cols:number;rows:number}; daily:Save['daily']; recording:boolean
}}).__PINHAOMAO_DEBUG__()

it('主页猫爬架自动定位到最高解锁关，支持连续竖向拖拽与当前关定位，锁关提示与探针隔离',async()=>{
  const g=game({...returningSave(),unlockedLevel:23})
  await g.settle()
  expect(debug()).toMatchObject({mode:'map',mapPage:6,hearts:5,maxHearts:5,nextRecoverAt:null})
  expect(g.loadImage).toHaveBeenCalledWith(HOME_BG_IMAGE)
  for (const catImg of HOME_CAT_IMAGES) expect(g.loadImage).toHaveBeenCalledWith(catImg)
  expect(g.loadImage.mock.calls.length).toBeGreaterThanOrEqual(1 + HOME_CAT_IMAGES.length + 5)
  expect(g.loadImage.mock.calls.length).toBeLessThanOrEqual(1 + HOME_CAT_IMAGES.length + 11)
  expect(g.labels).not.toContain('上一页')
  expect(g.labels).not.toContain('下一页')
  expect(g.labels).not.toContain('«5')
  expect(g.labels).not.toContain('5»')
  expect(g.labels).not.toContain('领养中心')
  expect(g.labels).not.toContain('侧边栏礼')
  const copy=debug()
  copy.grid.cols=50; copy.daily.shopAdCount=100
  expect(debug().grid.cols).toBe(5); expect(debug().daily.shopAdCount).toBe(0)
  g.tapLabel('关卡24'); expect(g.labels).toContain('请先完成第 23 关'); g.tapLabel('知道啦')
  // 手指向下拖动（dy > 0）向上攀爬至更高关卡，拖动过程不触发进关，滑远后显示「当前关」定位胶囊。
  for (let i=0;i<60;i++) {
    g.send('down',195,120); g.send('move',195,700); g.send('up',195,700); g.step()
  }
  expect(debug().mode).toBe('map')
  expect(g.labels).toContain('关卡184')
  expect(g.labels).not.toContain('关卡185')
  expect(g.labels).toContain('↓ 当前关')
  g.tapLabel('↓ 当前关'); g.step(500)
  expect(debug()).toMatchObject({mode:'map',mapPage:6})
  g.tapLabel('关卡23'); await g.settle()
  expect(debug()).toMatchObject({mode:'puzzle',levelId:23,remainingSec:210})
  g.tap(28,34); g.tapLabel('返回首页'); expect(debug()).toMatchObject({mode:'map',mapPage:6,hearts:5})
})

it('从底部逐段滑到第 184 关，超清原画按需并发限流加载且高关卡可点',async()=>{
  const g=game({...returningSave(),unlockedLevel:184})
  await g.settle()
  expect(g.loadImage).not.toHaveBeenCalledWith(levels[0].image)
  const drag=(from:number,to:number)=>{
    g.send('down',195,from); g.send('up',195,to); g.step()
  }
  // 满解锁存档会定位在树顶，沿真实触点先回到底部，再验证完整上行路线。
  for (let i=0;i<60;i++) drag(700,120)
  expect(g.labels).toContain('关卡1')
  const seen=new Set<string>()
  for (let i=0;i<62;i++) {
    for (const label of g.labels) if (/^关卡\d+$/.test(label)) seen.add(label)
    drag(120,700)
  }
  await g.settle()
  expect(seen.size).toBe(184)
  expect(g.loadImage).toHaveBeenCalledWith(HOME_BG_IMAGE)
  for (const catImg of HOME_CAT_IMAGES) expect(g.loadImage).toHaveBeenCalledWith(catImg)
  // 全量直出 1080×1920 原画：1 张背景 + 8 只树猫 + 184 张唯一原画（零缩略图请求）。
  expect(g.loadImage.mock.calls.some((call: unknown[]) => String(call[0] ?? '').includes('thumbs'))).toBe(false)
  expect(g.loadImage).toHaveBeenCalledTimes(1 + HOME_CAT_IMAGES.length + 184)
  g.tapLabel('关卡184')
  expect(debug()).toMatchObject({mode:'puzzle',levelId:184,remainingSec:300})
})

it.each([0.8,1.2])('缩放 %s 时，地图按屏幕像素区分轻点与累计 8px 拖拽',async(scale)=>{
  const width=390*scale, height=844*scale
  const g=game(returningSave(),{screen:()=>({width,height,dpr:2,left:0,right:width,top:0,bottom:height})})
  await g.settle()
  const x=g.textX.get('关卡1')!*scale, y=g.textY.get('关卡1')!*scale
  // 覆盖只收到抬手、往返后回到起点、阈值下轻微抖动三类宿主事件。
  g.send('down',x,y); g.send('up',x+8,y)
  expect(debug().mode).toBe('map')
  g.send('down',x,y); g.send('move',x+4,y); g.send('up',x,y)
  expect(debug().mode).toBe('map')
  g.send('down',x,y); g.send('up',x+7,y)
  expect(debug()).toMatchObject({mode:'puzzle',levelId:1})
})

it('顶栏左侧爱心命中补给，右侧余额和两者间隙均不触发补给，图鉴页隐藏顶栏设置/精力/金币',async()=>{
  const g=game({...returningSave(),coins:137})
  await g.settle()
  expect(g.textX.get('已满')).toBeGreaterThan(54)
  expect(g.textX.get('已满')).toBeLessThan(166)
  expect(g.textX.get('137')).toBeGreaterThan(172)
  expect(g.textX.get('137')).toBeLessThan(250)
  // 余额按规范只展示数值；验证其文字坐标及精力胶囊左右边缘，防止命中区沿用旧布局。
  g.tapLabel('137'); expect(debug().modal).toBeNull()
  for (const x of [53,167,172,250]) {
    g.tap(x,26); expect(debug().modal).toBeNull()
  }
  for (const x of [54,166]) {
    g.tap(x,26); expect(debug().modal).toBe('stamina')
    g.tap(328,298)
  }
  // 切入图鉴页后不展示也不响应顶栏设置、精力、金币。
  g.tapLabel('图鉴'); await g.settle()
  expect(g.labels).not.toContain('已满')
  expect(g.labels).not.toContain('137')
  g.tap(30,26); expect(debug().modal).toBeNull()
  g.tap(100,26); expect(debug().modal).toBeNull()
})

it('三档限时生效，侧边栏礼已移除且领养中心常驻猫窝',async()=>{
  // 普通关（25 关 6×6 3★）3 分半；困难非 9×9（50 关 8×8 5★）4 分钟；困难 9×9（70 关 9×9 5★）5 分钟。
  const normal=puzzleGame({...returningSave(),unlockedLevel:25})
  await normal.settle()
  expect(normal.labels).toContain('03:30')
  expect(debug().remainingSec).toBe(210)
  const hard4m=puzzleGame({...returningSave(),unlockedLevel:50})
  await hard4m.settle()
  expect(hard4m.labels).toContain('04:00')
  expect(debug().remainingSec).toBe(240)
  const hard5m=puzzleGame({...returningSave(),unlockedLevel:70})
  await hard5m.settle()
  expect(hard5m.labels).toContain('05:00')
  expect(debug().remainingSec).toBe(300)
  const g=game({...returningSave(),unlockedLevel:2,cats:[newCat('orange','团团',1)]})
  await g.settle()
  expect(g.labels).not.toContain('侧边栏礼')
  expect(g.labels).not.toContain('侧边礼')
  expect(g.labels).not.toContain('领养中心')
  g.tapLabel('猫窝')
  expect(g.labels).not.toContain('侧边礼')
  expect(g.labels).not.toContain('侧边栏礼')
  expect(g.labels).toContain('领养中心')
  g.tapLabel('领养中心')
  expect(debug()).toMatchObject({mode:'home',modal:'adoption'})
})

it('首通五倍广告取消后可重试、只补发一次，晒战绩保留首关领养入口',async()=>{
  const rewardedVideo=vi.fn().mockResolvedValueOnce(false).mockResolvedValue(true)
  const share=vi.fn().mockResolvedValue(true)
  const g=puzzleGame({...returningSave(),hintsLeft:60},{rewardedVideo,share})
  await g.settle()
  for(let i=0;i<60;i++){
    g.tap(65,808)
    if(g.play.mock.lastCall?.[0]==='win') break
    g.step(220)
  }
  g.step(700)
  expect(debug()).toMatchObject({modal:'reward',coins:30,unlockedLevel:2})
  // 540×960 原图居中取 540×810，铺满圆角卡片的四边，避免 contain 缩放露出白边。
  expect(g.samples.at(-1)).toEqual([0,75,540,810,-112,-168,224,336])
  g.tap(100,646); await g.settle(); expect(debug().coins).toBe(30)
  g.tap(100,646); g.tap(100,646); await g.settle(); g.tap(100,646)
  expect(g.labels).toContain('已五倍领取 ✓'); expect(rewardedVideo).toHaveBeenCalledTimes(2)
  g.step(600)
  expect(g.labels).toEqual(expect.arrayContaining(['+150','150']))
  // 金币已滚完后，长时间停留仍持续绘制不同帧的彩纸轨迹。
  g.step(4000)
  const positions=g.confetti.slice()
  g.step(500)
  expect(g.confetti).not.toEqual(positions)
  g.tap(195,718); await g.settle(); g.tap(195,718); await g.settle()
  expect(share).toHaveBeenCalledWith({title:expect.any(String),videoPath:'mock-cat-video.mp4'})
  expect(g.save).toMatchObject({coins:165,daily:{shareClaimed:true},inventory:{},magnetsLeft:2})
  g.tap(280,646); expect(debug().modal).toBe('adoption')
})

it('通关结算页在未掉落磁铁时居中显示金币且不展示磁铁胶囊，掉落磁铁时展示磁铁 ×1', async () => {
  // 1) 未掉落磁铁（Math.random = 0.99）
  const gMiss = puzzleGame({ ...returningSave(), hintsLeft: 60 })
  vi.spyOn(Math, 'random').mockReturnValue(0.99)
  await gMiss.settle()
  for (let i = 0; i < 60; i++) {
    gMiss.tap(65, 808)
    if (gMiss.play.mock.lastCall?.[0] === 'win') break
    gMiss.step(220)
  }
  gMiss.step(700); gMiss.step(600)
  expect(gMiss.labels).toContain('+30')
  expect(gMiss.labels).not.toContain('磁铁 ×1')
  expect(gMiss.save.magnetsLeft).toBe(1)
  expect(gMiss.save.inventory).toEqual({})
  expect(gMiss.textX.get('+30')!).toBeGreaterThan(195)

  // 2) 掉落磁铁（Math.random = 0）
  vi.restoreAllMocks()
  const gHit = puzzleGame({ ...returningSave(), hintsLeft: 60 })
  await gHit.settle()
  for (let i = 0; i < 60; i++) {
    gHit.tap(65, 808)
    if (gHit.play.mock.lastCall?.[0] === 'win') break
    gHit.step(220)
  }
  gHit.step(700); gHit.step(600)
  expect(gHit.labels).toEqual(expect.arrayContaining(['+30', '磁铁 ×1']))
  expect(gHit.save.magnetsLeft).toBe(2)
  expect(gHit.save.inventory).toEqual({})
  expect(gHit.textX.get('+30')!).toBeLessThan(180)
})

it('猫窝录屏计时、取消和重试视频分享、右侧背包小店三次广告持久化',async()=>{
  const share=vi.fn().mockResolvedValueOnce(false).mockResolvedValue(true)
  const rewardedVideo=vi.fn().mockResolvedValueOnce(false).mockResolvedValue(true)
  const g=game({...returningSave(),unlockedLevel:2,cats:[newCat('calico','花花',1)]},{share,rewardedVideo})
  await g.settle()
  g.tapLabel('猫窝'); g.tapLabel('晒猫'); await g.settle()
  expect(debug().recording).toBe(true)
  g.step(2100); expect(g.labels).toContain('00:02')
  g.tapLabel('00:02'); await g.settle()
  expect(debug()).toMatchObject({recording:false,coins:0})
  expect(g.labels).toContain('分享')
  g.tapLabel('分享'); await g.settle()
  expect(share).toHaveBeenLastCalledWith({title:expect.any(String),videoPath:'mock-cat-video.mp4'})
  expect(g.labels).toContain('首次分享 +15 小鱼干')
  g.tapLabel('1F · 生活层'); g.tapLabel('互动'); g.step(200)
  g.tapLabel('看广告免费领 +30 鱼干 (3/3)'); await g.settle()
  expect(debug().daily.shopAdCount).toBe(0)
  for(const left of [3,2,1]){ g.tapLabel('看广告免费领 +30 鱼干 ('+left+'/3)'); await g.settle() }
  expect(rewardedVideo).toHaveBeenCalledTimes(4)
  expect(g.save).toMatchObject({coins:105,daily:{shopAdCount:3,shareClaimed:true}})
  g.step(100)
  expect(g.labels).not.toContain('看广告免费领 +30 鱼干 (1/3)')
  const restored=puzzleGame(g.save)
  await restored.settle()
  expect(debug()).toMatchObject({coins:105,daily:{shopAdCount:3,shareClaimed:true}})
})

it('首次交互解锁音频并同步静音，点选静默且全场景 click/buy 音效与静音切换生效',async()=>{
  const g=puzzleGame({...returningSave(),unlockedLevel:2,cats:[newCat('orange','团团',1)]})
  await g.settle()
  expect(g.setMuted).toHaveBeenCalledWith(false)
  expect(g.unlockAudio).toHaveBeenCalledTimes(1)

  // 从地图开局已解锁音频，点选/取消点选碎片均静默不播 select 音效。
  const x=(col:number)=>13+(col+.5)*364/4, y=(row:number)=>94+(row+.5)*648/4
  g.play.mockClear()
  g.tap(x(0),y(0))
  expect(g.unlockAudio).toHaveBeenCalledTimes(1)
  expect(g.play).not.toHaveBeenCalled()
  // 再次轻点同一块取消选中，仍仅解锁一次且无音效。
  g.tap(x(0),y(0))
  expect(g.unlockAudio).toHaveBeenCalledTimes(1)
  expect(g.play).not.toHaveBeenCalled()

  // 返回地图、打开七日签到均播 click；领取签到奖励播 buy。
  g.tap(28,34); g.tapLabel('返回首页')
  expect(g.play).toHaveBeenLastCalledWith('click')
  g.tapLabel('七日签到')
  expect(g.play).toHaveBeenLastCalledWith('click')
  g.play.mockClear()
  g.tapLabel('领取今日奖励')
  expect(g.play).toHaveBeenCalledWith('buy')
  g.tap(328,298) // 关闭签到弹窗

  // 主页设置按钮：点击弹出独立音乐/音效双开关；双关后静默，再恢复并播 click。
  g.play.mockClear()
  g.tap(30,26)
  expect(debug().modal).toBe('settings')
  expect(g.labels).toContain('音乐')
  expect(g.labels).toContain('音效')
  g.tap(255,384) // 关闭音乐
  expect(g.save).toMatchObject({musicMuted:true,sfxMuted:false,muted:false})
  g.play.mockClear()
  g.tap(255,460) // 关闭音效
  expect(g.save).toMatchObject({musicMuted:true,sfxMuted:true,muted:true})
  expect(g.setMuted).toHaveBeenLastCalledWith(true)
  expect(g.play).not.toHaveBeenCalled()
  g.tapLabel('完成设置')
  expect(debug().modal).toBeNull()
  g.tapLabel('图鉴')
  expect(g.play).not.toHaveBeenCalled()
  g.tapLabel('主页')
  g.tap(30,26) // 重新打开首页设置并恢复音乐和音效
  g.tap(255,384)
  g.tap(255,460)
  expect(g.save).toMatchObject({musicMuted:false,sfxMuted:false,muted:false})
  expect(g.setMuted).toHaveBeenLastCalledWith(false)
  expect(g.play).toHaveBeenLastCalledWith('click')
  g.tapLabel('完成设置')

  // 进入猫窝：进 1F 打开左侧互动播 click，看广告领鱼干播 buy，关闭面板后分享领鱼干播 buy。
  g.tapLabel('猫窝')
  g.tapLabel('1F · 生活层')
  g.tapLabel('互动'); g.step(200)
  expect(g.play).toHaveBeenLastCalledWith('click')
  g.play.mockClear()
  g.tapLabel('看广告免费领 +30 鱼干 (3/3)'); await g.settle()
  expect(g.play).toHaveBeenCalledWith('buy')
  g.tap(361,406)
  g.play.mockClear()
  g.tapLabel('晒猫'); await g.settle() // 开始录屏
  g.tapLabel('00:00'); await g.settle() // 停止并分享获得首享鱼干
  expect(g.play).toHaveBeenCalledWith('buy')
})

it('连续合体只播放原速卡榫声和轻触感，棋盘无浮字，非合体移动归零连击',async()=>{
  const g=puzzleGame({...returningSave(),unlockedLevel:184})
  await g.settle()
  const x=(col:number)=>13+(col+.5)*364/9, y=(row:number)=>94+(row+.5)*648/9
  const tap=(col:number,row:number)=>g.tap(x(col),y(row))
  // 用同构引擎找出第 184 关（9×9）顶行前四块 (0,0),(1,0),(2,0),(3,0) 的初始坐标，依次归位触发连续 3 次合体。
  const sim = new PuzzleEngine(levels[183])
  const movePieceTo = (origId: number, tx: number, ty: number) => {
    const p = sim.pieces[origId]
    const cx = p.curX, cy = p.curY
    sim.moveGroup(p.id, tx - cx, ty - cy)
    tap(cx, cy)
    tap(tx, ty)
  }

  // 1) 把 (0,0) 移到 (0,0)：非合体落位 -> drop + light 震动，combo = 0。
  g.play.mockClear(); g.vibrate.mockClear()
  movePieceTo(0, 0, 0)
  expect(g.play).toHaveBeenCalledWith('drop')
  expect(g.vibrate).toHaveBeenLastCalledWith('light')
  expect(debug()).toMatchObject({ combo: 0 })
  g.step(400)

  g.play.mockClear(); g.vibrate.mockClear()
  movePieceTo(1, 1, 0)
  expect(g.play).toHaveBeenCalledWith('merge')
  expect(g.vibrate).toHaveBeenLastCalledWith('light')
  expect(debug()).toMatchObject({ combo: 1 })
  g.step(260)
  expect(g.labels.some(text=>/合体|完美连合|手感火热|停不下来/.test(text))).toBe(false)
  g.step(700)

  g.play.mockClear(); g.vibrate.mockClear()
  movePieceTo(2, 2, 0)
  expect(g.play).toHaveBeenCalledWith('merge', 1.07)
  expect(g.vibrate).toHaveBeenLastCalledWith('light')
  expect(debug()).toMatchObject({ combo: 2 })
  g.step(260)
  expect(g.labels.some(text=>/合体|完美连合|手感火热|停不下来/.test(text))).toBe(false)
  g.step(700)

  g.play.mockClear(); g.vibrate.mockClear()
  movePieceTo(3, 3, 0)
  expect(g.play).toHaveBeenCalledWith('merge', 1.14)
  expect(g.vibrate).toHaveBeenLastCalledWith('light')
  expect(debug()).toMatchObject({ combo: 3 })
  g.step(260)
  expect(g.labels.some(text=>/合体|完美连合|手感火热|停不下来/.test(text))).toBe(false)
  g.step(700)

  // 5) 做一次不会产生新合体的交换 -> combo 归零。
  const a = sim.pieceAt(0, 8)!, b = sim.pieceAt(8, 8)!
  tap(a.curX, a.curY); tap(b.curX, b.curY)
  expect(debug()).toMatchObject({ combo: 0 })
})

it('Web 适配器保留分层震动、BGM 音量与可选播放速率',async()=>{
  const navVibrate = vi.fn()
  const sources: Array<{ buffer: unknown; loop: boolean; playbackRate: { value: number }; connect: ReturnType<typeof vi.fn>; start: ReturnType<typeof vi.fn> }> = []
  const gains: Array<{ gain: { value: number }; connect: ReturnType<typeof vi.fn> }> = []
  class MockAudioContext {
    state = 'running'
    destination = {}
    createGain() {
      const g = { gain: { value: 1 }, connect: vi.fn() }
      gains.push(g)
      return g
    }
    createBufferSource() {
      const s = { buffer: null, loop: false, playbackRate: { value: 1 }, connect: vi.fn(), start: vi.fn(), stop: vi.fn(), disconnect: vi.fn() }
      sources.push(s)
      return s
    }
    async decodeAudioData() { return { duration: 0.25 } }
    async resume() {}
    async suspend() {}
  }
  vi.stubGlobal('document', { querySelector: () => ({}), hidden: false })
  vi.stubGlobal('navigator', { vibrate: navVibrate })
  vi.stubGlobal('AudioContext', MockAudioContext)
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) })))

  const adapter = createWebAdapter()
  adapter.vibrate('light')
  adapter.vibrate('medium')
  adapter.vibrate('heavy')
  expect(navVibrate.mock.calls).toEqual([[8], [18], [[22, 40, 32]]])

  adapter.unlockAudio()
  expect(gains[0].gain.value).toBeCloseTo(0.15) // BGM
  expect(gains[1].gain.value).toBeCloseTo(0.58) // SFX

  adapter.play('merge', 1.19)
  await vi.waitFor(() => expect(sources.some(s => s.playbackRate.value === 1.19)).toBe(true))
})

it.each(['drag','select'])('首关九宫格演示零步零边，%s 接管后恢复工具并持久化',async(action)=>{
  const g=puzzleGame(newSave())
  await g.settle()
  expect(g.labels).toContain('拖动图片完成拼图')
  expect(g.images).toHaveLength(10) // 九块实盘，另有一张同源浮动切图。
  g.step(960); g.step(950)
  g.tap(65,808)
  expect(debug()).toMatchObject({grid:{cols:3,rows:3},steps:0,mergedEdges:0})
  expect(g.save.hintsLeft).toBe(3)
  if (action==='drag') {
    g.send('down',68,204); g.send('move',138,205); g.step()
    expect(g.save.tutorials.puzzleDone).toBe(true)
    g.send('up',197,205); g.step()
    expect(debug()).toMatchObject({steps:1})
  } else g.tap(68,204)
  expect(g.labels).toEqual(expect.arrayContaining(['提示','原图','磁铁']))
  expect(g.labels).not.toContain('选关')
  expect(g.labels).not.toContain('重洗')
  expect(g.save.tutorials.puzzleDone).toBe(true)
  const restored=puzzleGame(g.save)
  await restored.settle()
  expect(restored.labels).not.toContain('拖动图片完成拼图')
})

it('首次进入第二关，点击高亮按钮只关闭说明且重启不再弹出',async()=>{
  const light=vi.spyOn(drawUtils,'spotlight')
  const g=puzzleGame({...newSave(),completedLevels:[1]})
  await g.settle()
  expect(debug().modal).toBe('hintIntro')
  // 聚光窗必须落在左下新的第一个真实按钮（提示）。
  expect(light.mock.lastCall?.[2]).toEqual([{x:15,y:772,w:116,h:48}])
  expect(g.labels).toEqual(expect.arrayContaining(['使用后提示一次正确的拼图位置','点击任意位置继续']))
  g.tap(73,803)
  expect(g.save).toMatchObject({hintsLeft:3,tutorials:{hintIntroDone:true}})
  expect(debug()).toMatchObject({modal:null,steps:0})
  const restored=puzzleGame(g.save)
  await restored.settle(); expect(debug().modal).toBeNull()
  restored.tap(73,803); expect(restored.save.hintsLeft).toBe(2)
})

it.each(['finish','skip'])('自取名领养、猫窝教学 %s、进楼层重命名与重启持久化',async(route)=>{
  const promptText=vi.fn().mockResolvedValueOnce('  小云  ').mockResolvedValueOnce(undefined).mockResolvedValueOnce('  橘子  ')
  const g=game({...newSave(),unlockedLevel:3,completedLevels:[1,2]}, {promptText})
  await g.settle(); g.tapLabel('猫窝'); g.tap(113,480); await g.settle()
  expect(promptText).toHaveBeenLastCalledWith({title:'给小猫取名',value:'橘宝',maxLength:8})
  expect(g.labels).toContain('小云')
  g.tap(195,643)
  expect(g.labels).toEqual(expect.arrayContaining(['四层主题猫咪小屋','1/3','下一步','跳过']))
  g.tap(45,29); g.tap(330,803); g.tap(195,480)
  expect(debug()).toMatchObject({mode:'home',modal:'homeGuide'})
  expect(g.save.cats[0]).toMatchObject({name:'小云',affection:0})
  if (route==='finish') {
    g.tap(250,g.textY.get('下一步')!)
    expect(g.labels).toEqual(expect.arrayContaining(['左侧装扮与互动','2/3']))
    g.tap(250,g.textY.get('下一步')!)
    expect(g.labels).toEqual(expect.arrayContaining(['缩放视野与互动','3/3']))
    expect(g.save.tutorials.homeGuideDone).toBe(false)
    g.tap(250,g.textY.get('开始逛猫窝！')!)
  } else g.tap(340,29)
  expect(g.save.tutorials.homeGuideDone).toBe(true)
  // 进入 1 楼后点次行可视化状态栏中的猫名改名
  g.tapLabel('1F · 生活层')
  g.tap(62,69); await g.settle()
  expect(g.save.cats[0].name).toBe('小云')
  g.tap(102,69); await g.settle()
  expect(g.labels).toContain('已改名为 橘子')
  const restored=game(g.save)
  await restored.settle(); restored.tapLabel('猫窝')
  expect(debug()).toMatchObject({mode:'home',modal:null})
  restored.tapLabel('1F · 生活层')
  expect(restored.labels).toContain('橘子')
})

it('开局未挪动不计时，挪动第一块后开始倒计时并保留毫秒余量，原图/设置/后台暂停',async()=>{
  let hide!:()=>void, show!:(info:{fromSidebar:boolean})=>void
  const g=puzzleGame({...newSave(),cats:[newCat('calico','花花',1)]},{onHide:fn=>{hide=fn},onShow:fn=>{show=fn}})
  await g.settle()
  // 未挪动任何拼图块前不开始计时（哪怕等待 5 秒且选中过卡片未交换）。
  g.step(5000)
  expect(g.labels).toContain('03:30')
  g.tap(68,204)
  g.step(5000)
  expect(debug()).toMatchObject({steps:0,remainingSec:210})
  // 挪动第一块卡片（交换两格）后立即开始计时，并在原图弹窗期间暂停保留毫秒余量。
  g.tap(195,204)
  expect(debug().steps).toBe(1)
  g.step(650); g.tap(195,804); g.step(3000)
  expect(debug().remainingSec).toBe(210)
  g.tap(2,2); g.step(350)
  expect(g.labels).toContain('03:29')
  // 打开设置弹窗立即暂停倒计时，点继续游戏后无缝续计。
  g.tap(28,34); g.step(25000)
  expect(debug()).toMatchObject({modal:'settings',remainingSec:209})
  g.tapLabel('继续游戏')
  expect(debug()).toMatchObject({mode:'puzzle',modal:null,remainingSec:209,hearts:5})
  g.step(2000)
  expect(debug().remainingSec).toBe(207)
  hide(); g.step(6500); show({fromSidebar:false}); g.step(1000)
  expect(debug()).toMatchObject({mode:'puzzle',remainingSec:206,hearts:5})
  // 第 2 关关闭提示引导后未挪动卡片仍不计时，挪动第一块后才开始扣时。
  const second=puzzleGame({...newSave(),unlockedLevel:2})
  await second.settle(); second.step(6500)
  expect(debug()).toMatchObject({modal:'hintIntro',remainingSec:210})
  second.tap(73,804); second.step(5000)
  expect(debug()).toMatchObject({modal:null,steps:0,remainingSec:210})
  second.tap(73,804); second.step(1000)
  expect(debug()).toMatchObject({steps:1,remainingSec:209})
})

it('拖动中归零拦住迟到松手，完整观看才续 120 秒，重挑战重置棋盘',async()=>{
  let complete!:(ok:boolean)=>void
  const rewardedVideo=vi.fn(()=>new Promise<boolean>(resolve=>{complete=resolve}))
  const g=puzzleGame({...returningSave(),unlockedLevel:2},{rewardedVideo})
  await g.settle()
  g.tap(73,804); g.step(181000)
  expect(debug()).toMatchObject({steps:1,remainingSec:29})
  expect(g.labels).toContain('00:29')
  g.send('down',70,204); g.send('move',160,204); g.step(29000)
  g.send('up',240,204)
  expect(debug()).toMatchObject({modal:'timeout',remainingSec:0,steps:1})
  expect(g.labels).toContain('挑战失败，扣除 1 颗爱心（剩余 4 / 5）')
  expect(g.save.stamina.hearts).toBe(4)
  g.tap(195,432); g.tap(195,432); g.step(9500)
  expect(rewardedVideo).toHaveBeenCalledTimes(1)
  complete(false); await g.settle()
  expect(debug()).toMatchObject({modal:'timeout',remainingSec:0})
  g.tap(195,432); complete(true); await g.settle()
  expect(debug()).toMatchObject({modal:null,remainingSec:120,steps:1,hearts:4})
  g.step(120000); g.tap(195,504); await g.settle()
  expect(g.save.stamina.hearts).toBe(3)
  expect(debug()).toMatchObject({modal:null,remainingSec:210,steps:0,mergedEdges:0})
})

it('短屏 5×5 关仍为标准竖卡片，HUD 只展示倒计时与一行入口',async()=>{
  const g=puzzleGame({...returningSave(),unlockedLevel:4},{
    screen:()=>({width:390,height:600,dpr:2,left:0,right:390,top:0,bottom:600})
  })
  await g.settle()
  expect(g.samples).toHaveLength(25)
  for (const draw of g.samples) expect(draw[7]/draw[6]).toBeGreaterThanOrEqual(1.30)
  expect(g.labels).toContain('04:00')
  expect(g.labels.some(text=>/合体|步|4×5/.test(text))).toBe(false)
})

it('多层全景猫咪上下楼走动，进不同楼层独立装扮并经重启恢复',async()=>{
  // 1) CatTowerRoam 跨楼层爬楼梯与串门状态验证
  const towerCat=new CatTowerRoam(0,0,0)
  let t=0, sawClimb=false, reachedUpper=false
  for (let i=0;i<160;i++) {
    t+=120
    const p=towerCat.pose(t,3,false)
    if (p.mode==='climb') sawClimb=true
    if (p.floorProgress>0.8) reachedUpper=true
    if (sawClimb && reachedUpper) break
  }
  expect(sawClimb).toBe(true)
  expect(reachedUpper).toBe(true)

  // 2) 全景固定显示 4 层主题楼层，分别进入 1F 生活层与 2F 玩耍层独立装扮，互不干扰且重启恢复
  const cats=[newCat('orange','橘宝',0),newCat('calico','小满',1)]
  const g=game({...returningSave(),completedLevels:[1],cats,selectedCatId:'orange',coins:300,inventory:{草帽:1,陶瓷食盆:1,原木猫爬架:1,星空墙纸:1}})
  const draw=vi.spyOn(catArt,'drawCat'), furnishing=vi.spyOn(roomArt,'roomArt')
  const latest=(id:string)=>draw.mock.calls.filter(call=>call[1].id===id).at(-1)!
  await g.settle(); g.tapLabel('猫窝')
  expect(g.labels).toEqual(expect.arrayContaining(['猫咪小屋 · 2只猫','1F · 生活层','2F · 玩耍层','3F · 休息层','4F · 观景层']))

  // 进入 1F 生活层：穿戴草帽 + 布置 1F 主题推荐陶瓷食盆 + 购买并布置猫咪小水碗
  g.tapLabel('1F · 生活层')
  g.step(200)
  const [,,,ox,oy]=latest('orange')
  g.tap(ox,oy)
  expect(g.save.cats[0].mood).toBe(68)
  expect(g.play).toHaveBeenLastCalledWith('purr')
  g.tapLabel('互动'); g.step(200); g.tapLabel('穿搭'); g.step(400)
  expect(latest('orange')[3]).toBeCloseTo(195, 0) // 底部面板展开时，穿搭特写小猫居中展示在上方开阔舞台
  expect(latest('orange')[4]).toBeLessThan(380)
  g.tapLabel('草帽')
  expect(g.save.cats[0].equipped.hat).toBe('草帽')
  g.tap(361,406); g.step(50)

  // 打开左侧「装扮」：点击已有陶瓷食盆直接一键摆上固定位置；未拥有猫咪小水碗一键购买并摆上固定位置
  g.tapLabel('装扮'); g.step(200)
  expect(g.labels).toEqual(expect.arrayContaining(['1F 生活层 · 装扮','本层已摆 0/11']))
  g.tapLabel('陶瓷食盆'); g.step(50)
  expect(g.labels).toContain('1F 生活层 · 装扮')
  expect(g.labels).toContain('本层已摆 1/11')
  expect(g.labels).not.toContain('✓ 确认摆放')
  g.tapLabel('猫咪小水碗'); g.step(50)
  expect(g.save.floorRooms[0]).toEqual({cabinet:'陶瓷食盆',play:'猫咪小水碗'})
  expect(g.save.floorRooms[1]).toEqual({})

  // 关闭面板返回全景，再进入 2F 玩耍层单独一键布置原木猫爬架（1F 保持食盆+水碗不变）
  g.tap(361,406); g.step(50)
  g.tap(29,27)
  g.tapLabel('2F · 玩耍层')
  g.tapLabel('装扮'); g.step(200)
  expect(g.labels).toContain('2F 玩耍层 · 装扮')
  g.tapLabel('原木猫爬架'); g.step(50)
  expect(g.save.floorRooms[0]).toEqual({cabinet:'陶瓷食盆',play:'猫咪小水碗'})
  expect(g.save.floorRooms[1]).toEqual({furniture:'原木猫爬架'})

  // 重启恢复：全景与各楼层独立装扮完整保留
  const restored=game(g.save)
  await restored.settle(); furnishing.mockClear(); restored.tapLabel('猫窝')
  expect(furnishing.mock.calls.some(c=>c[1]==='原木猫爬架')).toBe(true)
  restored.tapLabel('1F · 生活层')
  expect(restored.save.floorRooms[0]).toEqual({cabinet:'陶瓷食盆',play:'猫咪小水碗'})
  expect(restored.save.floorRooms[1]).toEqual({furniture:'原木猫爬架'})
})

it('自主动作无需亲密值门槛即可自由连跳与扑球，且 540×360 精灵图集正确绘制',()=>{
  vi.spyOn(Math,'random').mockReturnValue(0)
  const cat=newCat('silver','汤圆',0)
  const roam=new CatRoam(0,0), walk=roam.pose(770,cat,false)
  expect(walk.mode).toBe('walk'); expect(walk.stride).not.toBe(0)
  expect(roam.pose(2800,cat,false).mode).toBe('hop')
  for (const start of [2800,3320]) {
    const mid=roam.pose(start+198,cat,false)
    expect(mid.lift).toBeGreaterThan(27)
    expect(mid.hopPhase).toBeGreaterThan(0.3)
    expect(roam.pose(start+455,cat,false).squash).toBeGreaterThan(.11)
  }
  expect(roam.pose(3840,cat,false)).toMatchObject({mode:'walk',face:-walk.face})

  // 验证 640×480 4×3 动画精灵图集注册后，drawCat 走 4 帧迈步裁切且 catFace 走第 2 行表情裁切
  const spriteImg={width:640,height:480,naturalWidth:640,naturalHeight:480} as HTMLImageElement
  catArt.setCatSprite('silver',spriteImg)
  const drawImage=vi.fn()
  const mockCtx=new Proxy({} as CanvasRenderingContext2D,{get:(_,p)=>p==='drawImage'?drawImage:p==='createLinearGradient'?()=>({addColorStop(){}}):()=>{}})
  const silverProfile={id:'silver' as const,title:'银渐层',trait:'',names:[],lines:[],coat:'',patch:'',eye:'',tint:''}
  catArt.drawCat(mockCtx,silverProfile,{},100,100,1,0)
  expect(drawImage).toHaveBeenCalledWith(spriteImg,0,0,160,160,expect.any(Number),expect.any(Number),expect.any(Number),expect.any(Number))
  // 坐姿随时间交替切到 (3,2) 摇尾巴帧，避免静止时尾巴僵硬不动
  drawImage.mockClear()
  catArt.drawCat(mockCtx,silverProfile,{},100,100,1,500)
  expect(drawImage).toHaveBeenCalledWith(spriteImg,480,320,160,160,expect.any(Number),expect.any(Number),expect.any(Number),expect.any(Number))
  // 走路时按 stridePhase 依次切到第 1 行的 4 个不同迈步帧（x=0,160,320,480; y=160）
  const walkCols: number[] = []
  for (let step=0;step<4;step++) {
    drawImage.mockClear()
    catArt.drawCat(mockCtx,silverProfile,{},100,100,1,0,undefined,0,'',{face:1,stride:1,squash:0,lift:0,mode:'walk',stridePhase:step*Math.PI/2+0.1})
    walkCols.push(drawImage.mock.calls[0][1])
    expect(drawImage.mock.calls[0][2]).toBe(160)
  }
  expect(walkCols).toEqual([0,160,320,480])
  drawImage.mockClear()
  catArt.catFace(mockCtx,silverProfile,50,50,1,0,'pet')
  expect(drawImage).toHaveBeenCalledWith(spriteImg,0,320,160,160,expect.any(Number),expect.any(Number),expect.any(Number),expect.any(Number))
})

it('单层房间内四足行走/跳跃渲染正常，且彻底移除亲密值与成长礼显示',async()=>{
  const cat={...newCat('siamese','摩卡',0),equipped:{neck:'蝴蝶结',cape:'草莓披风',hat:'草帽'}}
  const g=game({...returningSave(),completedLevels:[1],cats:[cat],selectedCatId:'siamese',coins:100})
  const draw=vi.spyOn(catArt,'drawCat')
  await g.settle()
  g.tapLabel('猫窝')
  g.tapLabel('1F · 生活层')
  expect(g.labels).toEqual(expect.arrayContaining(['摩卡','50','60','装扮','互动']))
  expect(g.labels.some(l=>l.includes('Lv.') || l.includes('亲密'))).toBe(false)
  g.step(800)
  const walkCall=draw.mock.calls.at(-1)!
  expect(walkCall[10]).toMatchObject({mode:'walk'})
  expect(catArt.isQuadrupedPose(walkCall[7],walkCall[10])).toBe(true)
  g.step(2200)
  const hopCall=draw.mock.calls.at(-1)!
  expect(hopCall[10]?.mode).toBe('hop')
  expect(catArt.isQuadrupedPose(hopCall[7],hopCall[10])).toBe(true)
})

it('CatRoam 支持全屏地板探索、透视缩放以及窗台/猫爬架/吊篮跳跃起落',()=>{
  const cat=newCat('orange','团团',0)
  const windowSpot: RoomSpot={id:'window',kind:'window',x:124,y:265,scale:0.55,preferPose:'perch',launchX:126,launchDepth:0.08}
  const treeSpot: RoomSpot={id:'tree',kind:'tree',x:61.5,y:345,scale:0.54,preferPose:'perch',launchX:114,launchDepth:0.1,midX:95,midY:383,midScale:0.58}
  const basketSpot: RoomSpot={id:'basket',kind:'basket',x:282,y:398,scale:0.53,preferPose:'nap',launchX:266,launchDepth:0.12}
  const stage: RoamStage={floorTop:442,floorBottom:718,spots:[windowSpot,treeSpot,basketSpot]}

  // 1) 全屏地板范围与后景 0.58× → 前景 0.78× 透视缩放
  vi.spyOn(Math,'random').mockReturnValue(0)
  const leftCat=new CatRoam(0,0)
  const backPose=leftCat.pose(2799,cat,false,{...stage,spots:[]})
  expect(backPose.x).toBeGreaterThanOrEqual(ROAM_MIN_X)
  expect(backPose.x).toBeLessThan(60)
  expect(backPose.y).toBeCloseTo(442,0)
  expect(backPose.scale).toBeCloseTo(ROAM_SCALE_BACK,2)

  vi.spyOn(Math,'random').mockReturnValue(0.999)
  const rightCat=new CatRoam(1,0)
  const frontPose=rightCat.pose(3129,cat,false,{...stage,spots:[]})
  expect(frontPose.x).toBeLessThanOrEqual(ROAM_MAX_X)
  expect(frontPose.x).toBeGreaterThan(330)
  expect(frontPose.y).toBeCloseTo(718,0)
  expect(frontPose.scale).toBeCloseTo(ROAM_SCALE_FRONT,2)

  // 2) 跳上阳光窗台 → 揣手手栖息（perch）→ 优雅跳回地面
  vi.spyOn(Math,'random').mockReturnValue(0)
  const jumper=new CatRoam(0,0)
  jumper.goToSpot(windowSpot,stage,0)
  let t=0, sawJump=false, sawPerch=false, sawReturnFloor=false
  for (let i=0;i<160;i++) {
    t+=100
    const p=jumper.pose(t,cat,false,stage)
    if (p.mode==='jump' && p.lift>10) sawJump=true
    if (p.mode==='perch' && p.spotId==='window') {
      sawPerch=true
      expect(p.x).toBe(windowSpot.x); expect(p.y).toBe(windowSpot.y); expect(p.scale).toBe(windowSpot.scale)
    }
    if (sawPerch && p.mode==='walk' && !p.spotId) { sawReturnFloor=true; break }
  }
  expect(sawJump).toBe(true); expect(sawPerch).toBe(true); expect(sawReturnFloor).toBe(true)

  // 3) 木质猫爬架两段跳上顶层、再跳进暖阳吊篮打盹（nap），卸下吊篮时安全跳回地面
  jumper.goToSpot(treeSpot,stage,t)
  let sawTreePerch=false
  for (let i=0;i<100;i++) {
    t+=100
    const p=jumper.pose(t,cat,false,stage)
    if (p.mode==='perch' && p.spotId==='tree') {
      sawTreePerch=true; expect(p.y).toBe(treeSpot.y); break
    }
  }
  expect(sawTreePerch).toBe(true)

  jumper.goToSpot(basketSpot,stage,t)
  let sawBasketNap=false
  for (let i=0;i<120;i++) {
    t+=100
    const p=jumper.pose(t,cat,false,stage)
    if (p.mode==='nap' && p.spotId==='basket') {
      sawBasketNap=true; expect(p.x).toBe(basketSpot.x); expect(p.y).toBe(basketSpot.y); break
    }
  }
  expect(sawBasketNap).toBe(true)

  // 卸下吊篮后立刻安全跳下，不悬空
  const afterRemove=jumper.pose(t+50,cat,false,{...stage,spots:[windowSpot]})
  expect(afterRemove.mode).toBe('jump')
})

it('单层楼内点击窗台/木质猫爬架/暖阳吊篮主动呼唤小猫跃上，且高台处仍可精准撸猫',async()=>{
  const cat={...newCat('ragdoll','雪球',0),equipped:{neck:'蝴蝶结',cape:'草莓披风',hat:'小橘帽'}}
  const g=game({
    ...returningSave(),completedLevels:[1],cats:[cat],selectedCatId:'ragdoll',
    inventory:{'木质猫爬架':1,'蝴蝶结':1,'草莓披风':1,'小橘帽':1},
    room:{furniture:'木质猫爬架'},
    floorRooms:[{furniture:'木质猫爬架'}]
  })
  const draw=vi.spyOn(catArt,'drawCat')
  const latest=()=>draw.mock.calls.at(-1)!
  await g.settle()
  g.tapLabel('猫窝')
  g.tapLabel('1F · 生活层')

  // 1) 向左轻滑进入中厅阳光窗台区域，轻点窗台呼唤小猫跳上栖息
  g.send('down',300,320); g.send('move',160,320); g.send('move',20,320); g.send('up',20,320); g.step(60)
  g.tap(261,330)
  expect(g.labels).toContain('跃上阳光窗台看风景啦！')
  let perchedOnWindow=false
  for (let i=0;i<50;i++) {
    g.step(120)
    const call=latest()
    if (call[10]?.mode==='perch' && call[4]<500) { perchedOnWindow=true; break }
  }
  expect(perchedOnWindow).toBe(true)
  // 在窗台高处精准点击小猫触发撸猫反馈（涨心情，不涨亲密）
  const [,,,wx,wy]=latest()
  g.tap(wx,wy)
  expect(g.play).toHaveBeenLastCalledWith('purr')
  expect(g.save.cats[0].mood).toBe(68)
  expect(g.save.cats[0].affection).toBe(0)

  // 2) 继续向左滑动进入右侧家具区，再轻点固定位猫爬架让小猫跃上顶层观景台
  g.step(1200)
  g.send('down',300,220); g.send('move',160,220); g.send('move',20,220); g.send('up',20,220); g.step(60)
  g.tap(177,589)
  expect(g.labels).toContain('嗖地爬上原木猫爬架啦！')
  let perchedOnTree=false
  for (let i=0;i<60;i++) {
    g.step(120)
    const call=latest()
    if (call[10]?.mode==='perch' && call[4]<560) { perchedOnTree=true; break }
  }
  expect(perchedOnTree).toBe(true)

  // 3) 布置暖阳吊篮并滑动到右侧点击吊篮，小猫跳进吊篮蜷缩打盹（nap）并可精准撸猫
  const g2=game({
    ...returningSave(),completedLevels:[1],cats:[newCat('tuxedo','奥利奥',0)],selectedCatId:'tuxedo',
    inventory:{'暖阳吊篮':1},
    room:{furniture:'暖阳吊篮'},
    floorRooms:[{furniture:'暖阳吊篮'}]
  })
  draw.mockClear()
  await g2.settle()
  g2.tapLabel('猫窝')
  g2.tapLabel('1F · 生活层')
  for (let s=0;s<2;s++) {
    g2.send('down',300,320); g2.send('move',160,320); g2.send('move',20,320); g2.send('up',20,320); g2.step(60)
  }
  g2.tap(177,584)
  expect(g2.labels).toContain('钻进编织吊床摇啊摇~')
  let nappingInBasket=false
  for (let i=0;i<60;i++) {
    g2.step(120)
    const call=draw.mock.calls.at(-1)!
    if (call[10]?.mode==='nap') { nappingInBasket=true; break }
  }
  expect(nappingInBasket).toBe(true)
  const [,,,bx,by]=draw.mock.calls.at(-1)!
  g2.tap(bx,by)
  expect(g2.play).toHaveBeenLastCalledWith('purr')
  expect(g2.save.cats[0].mood).toBe(68)
})

it('单层超宽全景房间支持大范围左右滑动、10 槽固定装扮与 1152×720 渲染，长按家具不触发拖动摆放',async()=>{
  const atlasImg={width:540,height:540} as HTMLImageElement
  const roomImg={width:1152,height:720} as HTMLImageElement
  const houseImg={width:720,height:1280} as HTMLImageElement
  const g=game({
    ...returningSave(),completedLevels:[1],cats:[newCat('silver','汤圆',0)],selectedCatId:'silver',
    inventory:{'云朵猫窝':1,'猫爪喂食柜':1,'原木猫爬架':1,'猫抓板沙发':1,'猫爪圆地毯':1,'陶土小盆栽':1,'墙面小搁板':1},
    floorRooms:[{bed:'云朵猫窝',cabinet:'猫爪喂食柜',furniture:'原木猫爬架',play:'猫抓板沙发',rug:'猫爪圆地毯',plant:'陶土小盆栽',decor:'墙面小搁板'},{},{},{}]
  },{
    loadImage:vi.fn(async(path:string)=>{
      if (path.includes('furniture-atlas')) return atlasImg
      if (path.includes('room-')) return roomImg
      if (path.includes('cat-house-4f-bg')) return houseImg
      return {width:540,height:960} as HTMLImageElement
    })
  })
  await g.settle()
  g.tapLabel('猫窝'); await g.settle()
  // 全景层使用 4 层贴纸小屋整图与家具精灵图
  expect(g.images).toContain(houseImg)
  expect(g.images).toContain(atlasImg)

  // 进入 1F 超宽全景房：验证 1152×720 房间背景与 540×540 家具图集均被绘制
  g.tapLabel('1F · 生活层'); g.step(60)
  expect(g.images).toContain(roomImg)
  expect(g.images).toContain(atlasImg)

  // 1) 短按固定位的云朵猫窝（worldX=324, scrollX=134 -> screenX=190, y=704）呼唤小猫打盹
  g.tap(190,704)
  expect(g.labels).toContain('钻进软乎乎猫窝打盹啦~')

  // 2) 长按云朵猫窝（>= 600ms）并拖动不会进入自由拖动摆放态，也不写入任何 floorRoomPos
  g.play.mockClear()
  g.send('down',190,704)
  g.step(650)
  expect(g.play).not.toHaveBeenCalledWith('lift')
  expect(g.labels).not.toContain('拖动自由摆放 · 松手放下（靠边自动滑房）')
  g.send('move',290,680); g.step(40)
  g.send('up',290,680); g.step(40)
  expect(g.play).not.toHaveBeenCalledWith('drop')
  expect(g.save.floorRoomPos?.[0]?.bed).toBeUndefined()

  // 3) 连续向左大幅滑动到最右侧游乐角并轻点固定位猫抓板沙发（worldX=999）
  for (let s=0;s<3;s++) {
    g.send('down',300,260); g.send('move',140,260); g.send('move',20,260); g.send('up',20,260); g.step(60)
  }
  g.tap(125,712)
  expect(g.labels).toContain('跑去游乐角撒欢玩耍啦！')
})

it('单层布置支持按钮与双指捏合镜头缩放（背包展开时也可直接缩放），且 4F 观景层推荐望远镜与星星灯',async()=>{
  const g=game({
    ...returningSave(),completedLevels:[1],cats:[newCat('ragdoll','雪球',0)],selectedCatId:'ragdoll',
    inventory:{'观星望远镜':1,'暖黄星星灯':1,'云朵猫窝':1,'星空墙纸':1},
    floorRooms:[{},{},{},{furniture:'观星望远镜',decor:'暖黄星星灯',bed:'云朵猫窝'}]
  })
  await g.settle()
  g.tapLabel('猫窝')
  g.tapLabel('4F · 观景层'); g.step(60)
  expect(g.labels).toEqual(expect.arrayContaining(['4F 观景层','100%','－','＋']))

  // 1) 装扮面板展开时，点击左上方 － / ＋ / 100% 缩放视野且不关闭面板，并仅展示 4F 观景层专属配件
  g.tapLabel('装扮'); g.step(200)
  expect(g.labels).toEqual(expect.arrayContaining(['4F 观景层 · 装扮','本层已摆 3/11','观星望远镜','暖黄星星灯','云朵猫窝']))
  g.tapLabel('－')
  expect(g.labels).toContain('80%')
  expect(g.labels).toContain('4F 观景层 · 装扮') // 缩放不会误关面板
  g.tapLabel('＋'); g.tapLabel('＋')
  expect(g.labels).toContain('120%')
  g.tapLabel('120%') // 点百分比一键复位 100%
  expect(g.labels).toContain('100%')

  // 关闭背包后测试双指捏合缩放（两指张开放大，捏合缩小）
  g.tap(361,406); g.step(60)
  g.send('down',150,400,1); g.send('down',240,400,2)
  g.send('move',120,400,1); g.send('move',270,400,2); g.step(40)
  expect(g.labels).toContain('160%')
  g.send('move',170,400,1); g.send('move',220,400,2); g.step(40)
  expect(g.labels).toContain('56%')
  g.send('up',170,400,1); g.send('up',220,400,2); g.step(40)

  // 缩小到 60% 全局视野后轻滑一次即可在屏内精准点到右侧的观星望远镜，验证缩放态命中准确！
  g.tapLabel('56%') // 先复位 100%
  g.tapLabel('－'); g.tapLabel('－') // 60% 全局视野
  expect(g.labels).toContain('60%')
  g.send('down',300,320); g.send('move',160,320); g.send('move',20,320); g.send('up',20,320); g.step(60)
  g.tap(225,521)
  expect(g.labels).toContain('凑到观星望远镜前看星星啦！')
})

it('四层扩充功能主题装饰（边几/氛围灯/挂画/隧道/跑轮/推车）加载多图集并支持固定位点选互动',async()=>{
  const atlas1={width:540,height:540} as HTMLImageElement
  const atlas2={width:540,height:540} as HTMLImageElement
  const atlas3={width:540,height:540} as HTMLImageElement
  const roomImg={width:1152,height:720} as HTMLImageElement
  const houseImg={width:720,height:1280} as HTMLImageElement
  const g=game({
    ...returningSave(),completedLevels:[1],cats:[newCat('orange','橘宝',0)],selectedCatId:'orange',
    inventory:{
      '自动饮水机':1,'猫粮收纳推车':1,'玄关暖光立灯':1,'猫咪食谱挂画':1,
      '原木猫咪跑轮':1,'毛绒钻钻隧道':1,'墙面猫咪跳板':1,'彩球氛围落地灯':1,
      '香薰床头小几':1,'月亮暖光小夜灯':1,'羽毛捕梦网':1,'助眠留声机柜':1,
      '观星小茶几':1,'星月手绘挂毯':1,'星球玻璃夜灯':1,'多肉星空花盆':1,'星月云朵地毯':1,'星象地球仪柜':1
    },
    floorRooms:[
      {table:'自动饮水机',furniture:'猫粮收纳推车',lamp:'玄关暖光立灯',wallArt:'猫咪食谱挂画'},
      {table:'原木猫咪跑轮',bed:'毛绒钻钻隧道',wallArt:'墙面猫咪跳板',lamp:'彩球氛围落地灯'},
      {table:'香薰床头小几',lamp:'月亮暖光小夜灯',wallArt:'羽毛捕梦网',cabinet:'助眠留声机柜'},
      {table:'观星小茶几',wallArt:'星月手绘挂毯',lamp:'星球玻璃夜灯',plant:'多肉星空花盆',rug:'星月云朵地毯',cabinet:'星象地球仪柜'}
    ]
  },{
    loadImage:vi.fn(async(path:string)=>{
      if (path.includes('furniture-atlas-2')) return atlas2
      if (path.includes('furniture-atlas-3')) return atlas3
      if (path.includes('furniture-atlas')) return atlas1
      if (path.includes('room-')) return roomImg
      if (path.includes('cat-house-4f-bg')) return houseImg
      return {width:540,height:960} as HTMLImageElement
    })
  })
  await g.settle()
  g.tapLabel('猫窝'); await g.settle()
  expect(g.images).toContain(atlas2)
  expect(g.images).toContain(atlas3)

  // 1F 生活层：进入后向左滑至中右侧点击固定位自动饮水机（worldX=857, worldY=650）触发喝水互动
  g.tapLabel('1F · 生活层'); g.step(60)
  for (let s=0;s<2;s++) {
    g.send('down',300,300); g.send('move',120,300); g.send('up',120,300); g.step(60)
  }
  g.tap(360,650)
  expect(g.labels).toContain('咕噜咕噜喝了一口新鲜流动水~')

  // 切换到 2F 玩耍层（点顶栏右侧切换箭头）：点击固定位毛绒钻钻隧道（worldX=405, scrollX=134 -> screenX=271）
  g.tap(215,27); g.step(60)
  expect(g.labels).toContain('2F 玩耍层')
  g.tap(271,708)
  expect(g.labels).toContain('嗖地一下钻进毛绒隧道探险啦！')
  g.tapLabel('装扮'); g.step(200)
  expect(g.labels).toEqual(expect.arrayContaining(['原木猫爬架','原木猫咪跑轮','毛绒钻钻隧道','墙面猫咪跳板','彩球氛围落地灯']))
})

it('单层左侧装扮仅展示本层家具，未拥有一键买并摆到固定位，已拥有一键装上/收起且无自由摆放条',async()=>{
  const g=game({
    ...returningSave(),completedLevels:[1],cats:[newCat('ragdoll','雪球',0)],selectedCatId:'ragdoll',coins:200,
    inventory:{'陶瓷食盆':1,'小门花环':1,'观星望远镜':1}
  })
  await g.settle()
  g.tapLabel('猫窝')
  expect(g.labels).not.toContain('背包') // 全景页不展示背包
  g.tapLabel('1F · 生活层'); g.step(60)
  expect(g.labels).toEqual(expect.arrayContaining(['装扮','互动']))

  // 1) 打开 1F 装扮：只显示 1F 专属家具（已拥有的 4F 观星望远镜绝不混入 1F），支持「已拥有 / 可购买」筛选
  g.tapLabel('装扮'); g.step(200)
  expect(g.labels).toEqual(expect.arrayContaining(['1F 生活层 · 装扮','本层已摆 0/11','全部','已拥有','可购买','陶瓷食盆','小门花环']))
  expect(g.labels).not.toContain('观星望远镜')
  g.tapLabel('已拥有'); g.step(50)
  expect(g.labels).toEqual(expect.arrayContaining(['陶瓷食盆','小门花环']))
  expect(g.labels).not.toContain('自动饮水机')
  expect(g.labels).not.toContain('观星望远镜')
  g.tapLabel('可购买'); g.step(50)
  expect(g.labels).toContain('自动饮水机')
  expect(g.labels).not.toContain('陶瓷食盆')
  g.tapLabel('全部'); g.step(50)

  // 2) 纵向拖动滚动不误买/误摆，上方舞台平移不误关装扮面板
  const coinsBefore=g.save.coins
  g.send('down',195,740); g.send('move',195,560); g.send('up',195,560); g.step(120)
  expect(g.save.coins).toBe(coinsBefore)
  expect(g.save.floorRooms[0]).toEqual({})
  g.send('down',260,240); g.send('move',140,240); g.send('up',140,240); g.step(60)
  expect(g.labels).toContain('1F 生活层 · 装扮')

  // 3) 滚回顶部点击已拥有的「陶瓷食盆」：直接一键摆上固定位置，不弹旋转/翻转/确认摆放栏
  g.send('down',195,580); g.send('move',195,780); g.send('up',195,780); g.step(120)
  g.tapLabel('陶瓷食盆'); g.step(50)
  expect(g.labels).toContain('1F 生活层 · 装扮')
  expect(g.labels).not.toContain('✓ 确认摆放')
  expect(g.labels).not.toContain('⇄ 翻转')
  expect(g.save.floorRooms[0].cabinet).toBe('陶瓷食盆')
  expect(g.save.floorRoomPos?.[0]?.cabinet).toBeUndefined()

  // 4) 再次点击已摆放的「陶瓷食盆」：一键收起
  g.tapLabel('陶瓷食盆'); g.step(50)
  expect(g.save.floorRooms[0].cabinet).toBeUndefined()

  // 5) 点击未拥有的「自动饮水机」：购买后一步到位直接摆放到 1F 固定位置
  g.tapLabel('可购买'); g.step(50)
  g.tapLabel('自动饮水机'); g.step(50)
  expect(g.save.coins).toBe(150)
  expect(g.save.inventory['自动饮水机']).toBe(1)
  expect(g.save.floorRooms[0].table).toBe('自动饮水机')
  expect(g.play).toHaveBeenCalledWith('buy')
})

it('6 个猫咪品种抚摸分别播放专属温柔喵叫 + 打呼噜，点击饮水机/食盆/跑轮走近执行专属动作不坐在物品上',async()=>{
  // 1) 验证不同品种点击抚摸播放各自专属喵叫并叠加温柔打呼噜声 purr
  const cats=[newCat('orange','橘宝',0),newCat('ragdoll','雪球',1),newCat('silver','汤圆',2)]
  const g=game({
    ...returningSave(),completedLevels:[1],cats,selectedCatId:'orange',
    inventory:{'自动饮水机':1,'陶瓷食盆':1,'原木猫咪跑轮':1},
    floorRooms:[{table:'自动饮水机',cabinet:'陶瓷食盆'},{table:'原木猫咪跑轮'},{},{}]
  })
  const draw=vi.spyOn(catArt,'drawCat')
  const latest=(id:string)=>draw.mock.calls.filter(call=>call[1].id===id).at(-1)!
  await g.settle()
  g.tapLabel('猫窝'); g.tapLabel('1F · 生活层'); g.step(120)

  const [,,,ox,oy]=latest('orange')
  g.play.mockClear()
  g.tap(ox,oy)
  expect(g.play.mock.calls.map(c=>c[0])).toEqual(['meowOrange','purr'])

  // 切到布偶猫（左侧第 2 枚猫头像位于 y=262..302）并轻点抚摸：播放布偶专属喵叫 + purr
  g.tap(36,282); g.step(80)
  const [,,,rx,ry]=latest('ragdoll')
  g.play.mockClear()
  g.tap(rx,ry)
  expect(g.play.mock.calls.map(c=>c[0])).toEqual(['meowRagdoll','purr'])

  // 2) 向右平移到 1F 固定位自动饮水机（worldX=857, worldY=650）：播放喝水声 drink，猫咪走到饮水机左侧进入 drink 动作
  for (let s=0;s<3;s++) {
    g.send('down',300,300); g.send('move',120,300); g.send('up',120,300); g.step(60)
  }
  g.play.mockClear()
  g.tap(190,650)
  expect(g.play).toHaveBeenCalledWith('drink')
  expect(g.labels).toContain('咕噜咕噜喝了一口新鲜流动水~')
  for (let i=0;i<35;i++) g.step(120)
  const drinkingCall=latest('ragdoll')
  expect(drinkingCall[10]?.mode).toBe('drink')
  // 自动饮水机位于 screenX≈190，猫咪站在其左侧喝水，不再坐到物品正上方！
  expect(drinkingCall[3]).toBeLessThan(175)

  // 3) 切到 2F 玩耍层（点顶栏右侧切换箭头）点击固定位原木猫咪跑轮（worldX=857, worldY=644）：猫咪走入跑轮进入奔跑动作 run
  g.tap(215,27); g.step(60)
  for (let s=0;s<3;s++) {
    g.send('down',300,220); g.send('move',120,220); g.send('up',120,220); g.step(60)
  }
  g.tap(190,644)
  expect(g.labels).toContain('跳上原木跑轮哒哒哒跑起来啦！')
  for (let i=0;i<40;i++) g.step(120)
  expect(latest('ragdoll')[10]?.mode).toBe('run')
})

it.each([667,844])('%i 高度下地图、图鉴翻页、完整原画、分品种领养与猫窝导航可点',async(height)=>{
  const cat={...newCat('orange','团团',0),affection:55}
  const g=game({...returningSave(),completedLevels:[1],cats:[cat]},{
    screen:()=>({width:390,height,dpr:2,left:0,right:390,top:0,bottom:height})
  })
  await g.settle()
  expect(g.images.length).toBeGreaterThanOrEqual(5)
  // 下移底部导航至 78px 后，同步预取首页原画、8 张水彩小猫贴图与当前视口关卡超清图（667 屏前 5 关、844 屏前 6 关），不额外加载离屏大图。
  expect(g.loadImage.mock.calls).toEqual([
    [HOME_BG_IMAGE],
    ...HOME_CAT_IMAGES.map(src => [src]),
    ...levels.slice(0,height===667?5:6).map(level=>[level.image])
  ])
  expect(g.labels).not.toContain('领养中心')
  g.tapLabel('图鉴'); await g.settle()
  expect(debug().mode).toBe('album'); expect(g.images).toHaveLength(6)
  g.tapLabel('关卡2'); expect(g.labels).toContain('完成本关即可收藏这幅画作'); g.tapLabel('知道啦')
  g.tapLabel('关卡1')
  expect(debug().modal).toBe('artwork')
  const draw=g.samples.at(-1)!
  expect(draw).toHaveLength(4); expect(draw[2]/draw[3]).toBeCloseTo(540/960)
  g.tapLabel('轻点返回图鉴')
  // 翻页栏位于底栏上方安全区（y 远高于 h - 78），支持按钮翻页、左右滑屏翻页与全部/已收藏筛选。
  expect(g.textY.get('上一页')!).toBeLessThan(height - 105)
  expect(g.labels).toContain('已收藏 1 / 184')
  g.tapLabel('已收藏'); await g.settle()
  expect(g.labels).toContain('关卡1'); expect(g.labels).not.toContain('关卡2')
  g.tapLabel('全部'); await g.settle()
  // 左滑卡片区自然翻到第 2 页，再点 5» 跳至末页第 31 页（关卡 184）。
  g.send('down',300,320); g.send('up',120,320); g.step(); await g.settle()
  expect(g.labels).toContain('2 / 31')
  for (let i=0;i<6;i++) g.tapLabel('5»')
  expect(g.labels).toContain('关卡184'); expect(g.labels).toContain('31 / 31')
  g.tapLabel('上一页'); expect(g.labels).toContain('30 / 31')
  g.tapLabel('猫咪图鉴'); expect(g.labels).toContain('团团 · 亲密 Lv.2')
  g.tapLabel('布偶'); expect(debug().modal).toBe('adoption'); expect(g.labels).toContain('雪球')
  g.tap(340,(height-530)/2+33); g.tapLabel('去猫窝 ›')
  expect(debug().mode).toBe('home')
  g.tapLabel('领养中心'); expect(debug().modal).toBe('adoption')
  g.tap(340,(height-530)/2+33)
  g.tap(29,27)
  expect(debug().mode).toBe('map'); g.tapLabel('猫窝'); expect(debug().mode).toBe('home')
})

it('主页猫窝首次解锁提示，七日签到同日重启防重领并跨自然日继续',async()=>{
  const g=game()
  await g.settle()
  g.tapLabel('猫窝'); expect(g.labels).toContain('完成第 1 关拼图即可免费领养小猫！'); g.tapLabel('知道啦')
  g.tapLabel('七日签到'); g.tapLabel('领取今日奖励'); g.tapLabel('今日已领取')
  expect(g.save).toMatchObject({coins:10,checkIn:{claimedDays:1}})
  const restored=game({...g.save,completedLevels:[1]})
  await restored.settle()
  restored.tapLabel('猫窝'); expect(debug().modal).toBe('adoption'); restored.tap(340,190)
  restored.tapLabel('七日签到'); restored.tapLabel('今日已领取')
  expect(restored.save.coins).toBe(10)
  restored.step(24*60*60*1000)
  restored.tapLabel('领取今日奖励')
  expect(restored.save).toMatchObject({coins:10,inventory:{猫条:1},checkIn:{claimedDays:2}})
})

it('零血开局拦截，补给倒计时实时恢复后允许进入，退出不扣血',async()=>{
  const g=game({...returningSave(),stamina:{hearts:0,nextRecoverAt:Date.now()+15000}})
  await g.settle()
  g.tapLabel('关卡1'); expect(debug()).toMatchObject({mode:'map',hearts:0,modal:'stamina'})
  expect(g.labels).toContain('爱心不足'); expect(g.labels).toContain('恢复计时 · 00:00:15')
  g.step(1000); expect(g.labels).toContain('恢复计时 · 00:00:14')
  g.step(14000); g.tapLabel('进入关卡'); await g.settle()
  expect(debug()).toMatchObject({mode:'puzzle',hearts:1,modal:null})
  g.tap(28,34); g.tapLabel('返回首页'); expect(debug()).toMatchObject({mode:'map',hearts:1})
})

it('最后一颗爱心超时落盘，零血可广告续原盘，重挑战必须补血',async()=>{
  const rewardedVideo=vi.fn().mockResolvedValueOnce(true).mockResolvedValueOnce(false).mockResolvedValue(true)
  const initial=returningSave()
  initial.daily.shopAdCount=3 // 福利额度用完，仍能观看开局救急视频。
  const g=puzzleGame({...initial,stamina:{hearts:1,nextRecoverAt:Date.now()+7_200_000}},{rewardedVideo})
  await g.settle(); g.tapLabel('提示'); g.step(210000)
  expect(debug()).toMatchObject({modal:'timeout',hearts:0,steps:1})
  expect(g.save.stamina.hearts).toBe(0)
  g.tapLabel('🎬 看广告续时 +2分钟'); await g.settle()
  expect(debug()).toMatchObject({modal:null,hearts:0,steps:1,remainingSec:120})
  g.step(120000); g.tapLabel('重新挑战')
  expect(debug().modal).toBe('stamina')
  g.tapLabel('🎬 看广告恢复 +1 爱心'); await g.settle()
  expect(debug()).toMatchObject({modal:'stamina',hearts:0})
  g.tapLabel('🎬 看广告恢复 +1 爱心'); await g.settle(); g.tapLabel('进入关卡'); await g.settle()
  expect(debug()).toMatchObject({mode:'puzzle',modal:null,hearts:1,steps:0,remainingSec:210})
  g.step(10000); expect(debug().remainingSec).toBe(210)
  g.tap(73,804); g.step(210000); g.tapLabel('返回主页')
  expect(debug()).toMatchObject({mode:'map',hearts:0})
})

it('爱心胶囊与礼包共享小店广告次数，满血与超额不请求广告',async()=>{
  const rewardedVideo=vi.fn().mockResolvedValue(true)
  const g=game({...returningSave(),stamina:{hearts:3,nextRecoverAt:Date.now()+7200000}},{rewardedVideo})
  await g.settle()
  g.tap(113,32); g.tapLabel('🎬 看广告恢复 +1 爱心'); await g.settle(); g.tap(328,298)
  g.tapLabel('福利礼包'); g.tapLabel('🎬 看广告恢复 +1 爱心'); await g.settle()
  g.tapLabel('🎬 看广告恢复 +1 爱心'); g.tapLabel('🎬 看广告领 +30 鱼干'); await g.settle()
  g.tapLabel('🎬 看广告领 +30 鱼干')
  expect(g.save).toMatchObject({stamina:{hearts:5,nextRecoverAt:null},coins:30,daily:{shopAdCount:3}})
  expect(rewardedVideo).toHaveBeenCalledTimes(3)
})

it('拼图页极简顶栏、磁铁自动拼两块与激励补磁铁、游戏设置独立音乐音效及重新开始扣血',async()=>{
  const rewardedVideo=vi.fn().mockResolvedValue(true)
  const g=puzzleGame({...returningSave(),unlockedLevel:2,magnetsLeft:1},{rewardedVideo})
  await g.settle()
  // 顶栏仅保留关卡号、图片名称与倒计时；底栏顺序为 提示、原图、磁铁，无选关与重洗。
  expect(g.labels).toEqual(expect.arrayContaining(['关卡2',levels[1].name,'03:30','提示','原图','磁铁']))
  expect(g.labels).not.toContain('选关')
  expect(g.labels).not.toContain('重洗')

  // 点击磁铁：消耗 1 次磁铁并推进 1 步，用完再点弹出补充磁铁广告并看广告 +1。
  g.tapLabel('磁铁')
  expect(g.save.magnetsLeft).toBe(0)
  expect(debug().steps).toBe(1)
  g.step(250)
  g.tapLabel('磁铁')
  expect(debug().modal).toBe('magnetAd')
  expect(g.labels).toContain('补充磁铁道具')
  g.tap(195,572); await g.settle()
  expect(g.save.magnetsLeft).toBe(1)
  expect(debug().modal).toBeNull()

  // 打开游戏设置弹窗：独立切换音乐与音效，重新开始扣除 1 颗爱心并重开棋盘。
  g.step(2000)
  expect(debug().remainingSec).toBe(208)
  g.tap(28,34)
  expect(debug().modal).toBe('settings')
  expect(g.labels).toEqual(expect.arrayContaining(['游戏设置','音乐','音效','返回首页','重新开始','继续游戏']))
  g.step(5000)
  expect(debug().remainingSec).toBe(208) // 设置弹窗内倒计时保持暂停
  g.tap(251,338) // 仅关闭音乐，音效仍开启
  expect(g.save).toMatchObject({musicMuted:true,sfxMuted:false,muted:false})
  g.tap(251,418) // 关闭音效
  expect(g.save).toMatchObject({musicMuted:true,sfxMuted:true,muted:true})
  g.tapLabel('继续游戏')
  expect(debug()).toMatchObject({modal:null,remainingSec:208})
  g.tap(28,34); g.tapLabel('重新开始'); await g.settle()
  expect(debug()).toMatchObject({mode:'puzzle',modal:null,steps:0,remainingSec:210,hearts:4})
})

it('抖音手机端首页地图、弹窗与拼图页均保持 safeTop+6px 不下移，仅切入图鉴恢复胶囊安全区',async()=>{
  const screen={width:390,height:844,dpr:3,left:0,right:390,top:86,bottom:813,safeTop:40}
  const g=game(returningSave(),{screen:()=>screen})
  await g.settle()
  // 首页地图顶部右侧避让胶囊，起点贴近 safeTop+6=46（物理平移 3*46=138），大幅压缩顶部空白。
  expect(g.transforms.at(-1)?.[5]).toBe(138)
  // 打开七日签到 / 福利礼包 / 解锁全部居中弹窗时，顶部栏保持 safeTop+6=46 不向下跳动。
  for (const [px, py, modalName] of [[39, 46 + 82, 'checkIn'], [351, 46 + 82, 'welfare'], [351, 46 + 144, 'unlockAll']] as const) {
    g.rawTap(px, py)
    expect(debug().modal).toBe(modalName)
    expect(g.transforms.at(-1)?.[5]).toBe(138)
    g.rawTap(330, 46 + 767 / 2 - 146)
    expect(debug().modal).toBeNull()
    expect(g.transforms.at(-1)?.[5]).toBe(138)
  }
  // 切入图鉴页（全宽顶部标签）自动恢复胶囊下方安全区 top=86（物理平移 3*86=258），再切回主页恢复紧凑顶栏。
  g.rawTap(65,783); await g.settle()
  expect(debug().mode).toBe('album')
  expect(g.transforms.at(-1)?.[5]).toBe(258)
  g.rawTap(195,783); await g.settle()
  expect(debug().mode).toBe('map')
  expect(g.transforms.at(-1)?.[5]).toBe(138)
  g.rawTap(95,640); await g.settle()
  // 进入拼图页后顶起点保持 safeTop+6=46（物理平移 3*46=138），标题安全居中于 x=155（右端 256 避让胶囊）。
  expect(debug().mode).toBe('puzzle')
  expect(g.transforms.at(-1)?.[5]).toBe(138)
  expect(g.textX.get('初见小猫')).toBeLessThanOrEqual(200)
  // 净棋盘高 = (813 - 46) - 196 = 571，3×3 单格高 571/3、宽 364/3。
  expect(g.samples[0][7]).toBeCloseTo(571/3)
  expect(g.samples[0][6]).toBeCloseTo(364/3)
  // 物理触点 y = (safeTop+6=46) + 34 = 80 精准命中设置按钮，与绘制坐标完全一致。
  g.rawTap(28,80)
  expect(debug().modal).toBe('settings')
  // 拼图页打开体力补给居中弹窗同样保持 safeTop+6=46 不下移，关闭后回到设置弹窗。
  g.rawTap(80,46+133+(767-844)/2)
  expect(debug().modal).toBe('stamina')
  expect(g.transforms.at(-1)?.[5]).toBe(138)
  g.rawTap(328,46+767/2-124)
  expect(debug().modal).toBe('settings')
  expect(g.transforms.at(-1)?.[5]).toBe(138)
})

it('首页背景原画 ui/home-bg.jpg 预加载一次并缓存，滑动/切页不重复解码，加载失败安全降级',async()=>{
  const bgImg={width:1080,height:1920} as HTMLImageElement
  const levelImg={width:540,height:960} as HTMLImageElement
  const loadImage=vi.fn(async(path:string)=>path===HOME_BG_IMAGE?bgImg:levelImg)
  const g=game(returningSave(),{loadImage})
  await g.settle()
  // 首页地图模式下绘制首页原画，且切入图鉴与滚动地图后不重复请求 ui/home-bg.jpg。
  expect(g.images).toContain(bgImg)
  g.send('down',195,120); g.send('move',195,460); g.send('up',195,460); g.step()
  expect(g.images).toContain(bgImg)
  g.tapLabel('图鉴'); await g.settle()
  expect(g.images).not.toContain(bgImg)
  g.tapLabel('主页'); await g.settle()
  expect(g.images).toContain(bgImg)
  expect(loadImage.mock.calls.filter(([src])=>src===HOME_BG_IMAGE)).toHaveLength(1)
  for (const catSrc of HOME_CAT_IMAGES) {
    expect(loadImage.mock.calls.filter(([src])=>src===catSrc)).toHaveLength(1)
  }

  // 原画加载失败时降级为柔和渐变兜底，绝不阻塞进关与交互。
  const failBg=vi.fn(async(path:string)=>{
    if (path===HOME_BG_IMAGE) throw new Error('bg missing')
    return levelImg
  })
  const fallback=game(returningSave(),{loadImage:failBg})
  await fallback.settle()
  expect(debug().mode).toBe('map')
  expect(fallback.images).not.toContain(bgImg)
  expect(fallback.labels).toContain('关卡1')
  fallback.tapLabel('关卡1'); await fallback.settle()
  expect(debug()).toMatchObject({mode:'puzzle',levelId:1})
})

it('按住原图在棋盘上 1:1 半透明叠影透视并暂停计时，松手恢复不弹窗；轻点仍开全屏原图',async()=>{
  const g=puzzleGame({...returningSave(),unlockedLevel:3})
  await g.settle()
  expect(g.labels).toContain('按住透视')
  // 先走一步开启倒计时
  g.tap(58,175); g.tap(149,175); g.step(600)
  expect(debug().steps).toBe(1)
  const beforeSec=debug().remainingSec

  // 按住「原图」超过 150ms：棋盘叠显半透明原图与提示条，且期间倒计时暂停。
  g.send('down',195,803); g.step(180)
  expect(debug().modal).toBeNull()
  expect(g.labels).toContain('原图透视中 · 松手恢复')
  expect(g.images.length).toBeGreaterThanOrEqual(17) // 16 块拼图 + 1 次全盘半透明原图叠影
  g.step(5000)
  expect(debug().remainingSec).toBe(beforeSec)

  // 松手立即关闭透视且不弹出全屏原图弹窗。
  g.send('up',195,803); g.step()
  expect(debug().modal).toBeNull()
  expect(g.labels).not.toContain('原图透视中 · 松手恢复')

  // 快速轻点「原图」（< 150ms）仍正常打开全屏原图预览弹窗。
  g.send('down',195,803); g.step(40); g.send('up',195,803); g.step()
  expect(debug().modal).toBe('original')
  expect(g.labels).toContain('轻点任意处收起原图')
  g.tap(195,400)
  expect(debug().modal).toBeNull()
})

it('首页地图四层离屏画布缓存开启后，滑屏复用位图且总离屏画布数受 LRU 上限严格约束',async()=>{
  let created = 0
  const makeOffscreenCtx = () => new Proxy({
    createLinearGradient: () => ({ addColorStop() {} }),
    createRadialGradient: () => ({ addColorStop() {} }),
    measureText: (s: string) => ({ width: s.length * 8 })
  } as Record<string, unknown>, {
    get(target, prop) { return prop in target ? target[prop as string] : () => {} }
  }) as unknown as CanvasRenderingContext2D
  const createCanvas = vi.fn((width: number, height: number) => {
    created++
    const ctx = makeOffscreenCtx()
    return { width, height, getContext: () => ctx }
  })
  const g = game({...returningSave(), unlockedLevel: 1}, {
    screen: () => ({ width: 390, height: 844, dpr: 3, left: 0, right: 390, top: 50, bottom: 818, safeTop: 44 }),
    createCanvas
  })
  await g.settle()
  // 主画布已全部由离屏缓存位图直出，滑屏每帧不再向主画布重复执行 fillText 文本测量与绘制。
  expect(g.labels.length).toBe(0)
  expect(g.images.length).toBeGreaterThanOrEqual(6)
  const afterBoot = created
  // 连续跨过 20+ 关卡滚动：受 LRU 上限（16 张卡片 + 树卷轴 + 顶栏 + 底栏 <= 19）保护，绝不无限分配画布。
  for (let i = 0; i < 10; i++) {
    g.send('down', 195, 160); g.send('move', 195, 620); g.send('up', 195, 620); g.step(20)
  }
  expect(created).toBeGreaterThanOrEqual(afterBoot)
  expect(created).toBeLessThanOrEqual(19)
})

it('首页每关使用纯图形五星难度显示，不渲染「困难 / 超难」文字角标',async()=>{
  const boss = game({...returningSave(), unlockedLevel: 14})
  await boss.settle()
  expect(boss.labels).toContain('关卡14')
  expect(boss.labels).toContain('当前')
  expect(boss.labels).not.toContain('困难')
  expect(boss.labels).not.toContain('超难')
  // 1–4 星卡片与 5 星高难卡片均渲染了实心金色五角星（#FFD65A / #FFE270），且与「当前」互不重叠。
  expect(boss.fills).toContain('#FFD65A')
  expect(boss.fills).toContain('#FFE270')
})

it('首页「解锁全部」侧边栏弹出三猫点亮页，看 3 次广告点亮后 24 小时内畅玩全部关卡，到期自动恢复锁定', async () => {
  const rewardedVideo = vi.fn()
    .mockResolvedValueOnce(false) // 第 1 次取消不点亮
    .mockResolvedValueOnce(true)  // 点亮第 1 只
    .mockResolvedValueOnce(true)  // 点亮第 2 只
    .mockResolvedValueOnce(true)  // 点亮第 3 只，激活 24 小时全关解锁
  const g = game(returningSave(), { rewardedVideo })
  await g.settle()

  // 初始仅解锁第 1 关，点第 3 关被拦截；右侧侧边栏展示「解锁全部」。
  expect(g.labels).toContain('解锁全部')
  g.tapLabel('关卡3')
  expect(g.labels).toContain('请先完成第 2 关')
  g.tapLabel('知道啦')

  // 点击侧边栏打开可爱三猫点亮弹窗
  g.tapLabel('解锁全部')
  expect(debug().modal).toBe('unlockAll')
  expect(g.labels).toEqual(expect.arrayContaining(['解锁全部关卡', '第 1 只', '第 2 只', '第 3 只', '🎬 看广告点亮小猫 (0/3)']))

  // 未完整看完广告不点亮
  g.tapLabel('🎬 看广告点亮小猫 (0/3)'); await g.settle()
  expect(g.save.unlockAll.adsWatched).toBe(0)
  expect(g.labels).toContain('完整看完广告即可领取')

  // 依次完整观看 3 次广告点亮三只小猫
  g.tapLabel('🎬 看广告点亮小猫 (0/3)'); await g.settle()
  expect(g.save.unlockAll.adsWatched).toBe(1)
  expect(g.labels).toEqual(expect.arrayContaining(['已点亮', '第 2 只', '第 3 只', '🎬 看广告点亮小猫 (1/3)']))

  g.tapLabel('🎬 看广告点亮小猫 (1/3)'); await g.settle()
  expect(g.save.unlockAll.adsWatched).toBe(2)
  expect(g.labels).toContain('🎬 看广告点亮第 3 只 · 立即解锁')

  g.tapLabel('🎬 看广告点亮第 3 只 · 立即解锁'); await g.settle()
  expect(g.save.unlockAll.adsWatched).toBe(3)
  expect(g.save.unlockAll.expiresAt).toBeGreaterThan(Date.now())
  expect(g.labels).toContain('去畅玩全部关卡')
  expect(g.labels.some(t => t.includes('全部 184 关已解锁'))).toBe(true)

  // 关闭弹窗后，侧边栏变为「全关畅玩」，原先锁住的第 3 关可直接进入游玩！
  g.tapLabel('去畅玩全部关卡')
  expect(debug().modal).toBeNull()
  expect(g.labels).toContain('全关畅玩')
  g.tapLabel('关卡3'); await g.settle()
  expect(debug()).toMatchObject({ mode: 'puzzle', levelId: 3 })

  // 返回首页并快进 24 小时后，限时解锁自动失效，第 3 关重新恢复锁定且入口切回「解锁全部」。
  g.tap(28, 34); g.tapLabel('返回首页')
  g.step(24 * 60 * 60 * 1000 + 2000)
  expect(g.labels).toContain('解锁全部')
  g.tapLabel('关卡3')
  expect(g.labels).toContain('请先完成第 2 关')
})

it('首页 8 只树干小猫随机排布并持续播放动态，轻点小猫播放呼噜音效且不误触进关', async () => {
  const g = game(returningSave())
  await g.settle()
  // 验证首页可见区域内存在小猫贴图且可触发抚摸交互（不进入关卡、播放 purr）
  let petted = false
  for (let y = 180; y <= 660 && !petted; y += 20) {
    for (const x of [55, 95, 130, 255, 295, 335]) {
      const before = g.play.mock.calls.length
      g.tap(x, y)
      if (debug().mode === 'puzzle') {
        g.tap(28, 34); g.tapLabel('返回首页'); await g.settle()
        continue
      }
      if (debug().modal) {
        g.tapLabel('知道啦')
        continue
      }
      if (g.play.mock.calls.slice(before).some(([name]) => name === 'purr')) {
        petted = true
        break
      }
    }
  }
  expect(petted).toBe(true)
  expect(debug().mode).toBe('map')
  // 推进多帧确认动态渲染与抚摸粒子正常收尾无报错
  g.step(200); g.step(600)
  expect(debug().mode).toBe('map')
})

it('打开穿搭页预加载当前猫咪一体皮肤，切换樱花披肩加载期间绝不闪现旧贴纸，就绪后无缝展示一体皮肤',async()=>{
  const baseAnim={width:1280,height:1120,naturalWidth:1280,naturalHeight:1120} as HTMLImageElement
  const sakuraAtlas={width:1280,height:1120,naturalWidth:1280,naturalHeight:1120} as HTMLImageElement
  const w2Atlas={width:480,height:480,naturalWidth:480,naturalHeight:480} as HTMLImageElement
  const roomImg={width:1152,height:720,naturalWidth:1152,naturalHeight:720} as HTMLImageElement
  const houseImg={width:720,height:1280,naturalWidth:720,naturalHeight:1280} as HTMLImageElement
  let resolveSakura!: (img: HTMLImageElement)=>void
  const sakuraPromise=new Promise<HTMLImageElement>(resolve=>{resolveSakura=resolve})
  const loadImage=vi.fn((path:string)=>{
    if (path==='cats/outfits/orange-outfit-sakura.png') return sakuraPromise
    if (path==='cats/sub/orange-anim.png') return Promise.resolve(baseAnim)
    if (path==='cats/sub/wearables-2.png') return Promise.resolve(w2Atlas)
    if (path.includes('room-')) return Promise.resolve(roomImg)
    if (path.includes('cat-house-4f-bg')) return Promise.resolve(houseImg)
    return Promise.resolve({width:540,height:960} as HTMLImageElement)
  })
  const g=game({
    ...returningSave(),completedLevels:[1],cats:[newCat('orange','橘宝',0)],selectedCatId:'orange',
    inventory:{'樱花披肩':1}
  },{loadImage})
  await g.settle()
  g.tapLabel('猫窝'); await g.settle()
  // 已拥有樱花披肩时进入猫窝即开始后台预热远端皮肤
  expect(loadImage).toHaveBeenCalledWith('cats/outfits/orange-outfit-sakura.png')
  g.tapLabel('1F · 生活层'); g.step(60)
  // 打开互动→穿搭页，触发当前品种全部 5 套一体皮肤预热
  g.tapLabel('互动'); g.step(120)
  g.tapLabel('穿搭'); g.step(50)
  expect(loadImage).toHaveBeenCalledWith('cats/sub/orange-outfit-strawberry.png')
  expect(loadImage).toHaveBeenCalledWith('cats/outfits/orange-outfit-bee.png')
  expect(loadImage).toHaveBeenCalledWith('cats/outfits/orange-outfit-wings.png')
  expect(loadImage).toHaveBeenCalledWith('cats/outfits/orange-outfit-bunny.png')

  // 即使樱花披肩尚未下载完就点击穿戴，也绝不把旧版 wearables-2 贴纸画到猫咪身上（仅面板卡片图标本身可能使用 w2）
  g.tapLabel('樱花披肩'); g.step(50)
  expect(g.save.cats[0].equipped.cape).toBe('樱花披肩')
  // 关闭互动面板，只观察舞台上的猫咪绘制：w2 旧贴纸不出现，仅基础猫身
  g.tap(361,406); g.step(50)
  expect(g.images).toContain(baseAnim)
  expect(g.images).not.toContain(w2Atlas)
  expect(g.images).not.toContain(sakuraAtlas)

  // 远端一体皮肤下载完成后立即重绘，直接切换为整猫一体皮肤
  resolveSakura(sakuraAtlas)
  await g.settle()
  expect(g.images).toContain(sakuraAtlas)
  expect(g.images).not.toContain(w2Atlas)
})

it('11+ 关全链路直出 1080×1920 超清原画（零缩略图），进关与图鉴单次失败自动重试一次后直出高清',async()=>{
  const hd50 = {width:1080,height:1920} as HTMLImageElement
  const hd51 = {width:1080,height:1920} as HTMLImageElement
  let lv50Attempts = 0
  let resolveHd50Retry!: (img: HTMLImageElement) => void
  const loadImage = vi.fn((path: string) => {
    if (path === 'puzzles/level-50.jpg') {
      lv50Attempts++
      // 首次加载模拟瞬时网络抖动失败，自动重试第 2 次后返回超清原画
      if (lv50Attempts <= 2) return Promise.reject(new Error('net'))
      return new Promise<HTMLImageElement>(r => { resolveHd50Retry = r })
    }
    if (path === 'puzzles/level-51.jpg') return Promise.resolve(hd51)
    return Promise.resolve({width:1080,height:1920} as HTMLImageElement)
  })
  const g = game({...returningSave(), unlockedLevel: 50, completedLevels: [49]}, {loadImage})
  await g.settle()
  // 全程不再请求任何 thumbs 路径，首页直接加载并预热 50 / 51 关超清原画
  expect(loadImage.mock.calls.some(([p]) => p.includes('thumbs'))).toBe(false)
  expect(loadImage).toHaveBeenCalledWith('puzzles/level-50.jpg')
  expect(loadImage).toHaveBeenCalledWith('puzzles/level-51.jpg')

  // 点进第 50 关：第 2 次失败后自动重试第 3 次（此时处于加载中，无模糊占位图）
  g.tapLabel('关卡50'); await g.settle()
  expect(debug()).toMatchObject({mode:'puzzle', levelId:50})
  expect(lv50Attempts).toBe(3)
  expect(g.labels).toContain('正在展开插画…')

  // 自动重试拿到 1080×1920 超清原画后直接渲染棋盘并预热下 2 关（51、52）
  resolveHd50Retry(hd50)
  await g.settle()
  expect(g.images).toContain(hd50)
  expect(loadImage).toHaveBeenCalledWith('puzzles/level-52.jpg')
})
