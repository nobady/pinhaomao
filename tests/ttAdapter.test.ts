import { expect, it, vi } from 'vitest'
import { audioFiles } from '../src/core/audio'
import { createTTAdapter, type InnerAudioContext, type MiniGame } from '../src/platform/ttAdapter'

it('宿主安全区宽高不能覆盖屏幕宽高，胶囊下方仍可命中并留出安全间距',()=>{
  const safeArea = {left:0, top:40, right:390, bottom:813, width:390, height:773}
  const api: MiniGame={
    createImage:vi.fn(),
    createCanvas:()=>({width:0, height:0, getContext:()=>null}),
    getSystemInfoSync:()=>({windowWidth:390, windowHeight:844, pixelRatio:3, statusBarHeight:40, safeArea}),
    getMenuButtonBoundingClientRect:()=>({bottom:78}),
    onTouchStart:vi.fn(), onTouchMove:vi.fn(), onTouchEnd:vi.fn()
  }
  expect(createTTAdapter(api).screen()).toEqual({
    width:390, height:844, dpr:3, left:0, top:86, right:390, bottom:813, safeTop:40
  })
  // 胶囊坐标尚未就绪时，仍按 statusBarHeight 预留避让空间，同时保留状态栏 safeTop。
  api.getMenuButtonBoundingClientRect=()=>({bottom:0})
  expect(createTTAdapter(api).screen()).toMatchObject({top:90, safeTop:40})
})

it('以包内相对路径加载宿主图片，同时传播加载错误',async()=>{
  // 模拟赋 src 即命中缓存的设备，回调必须在赋值前初始化。
  const image={
    onload:()=>{}, onerror:()=>{}, path:'',
    set src(path:string) { this.path=path; if (path.includes('missing')) this.onerror(); else this.onload() }
  }
  const api: MiniGame={createImage:()=>image as unknown as HTMLImageElement,
    createCanvas:()=>({width:0,height:0,getContext:()=>null}),onTouchStart:vi.fn(),onTouchEnd:vi.fn(),onTouchMove:vi.fn()}
  const adapter=createTTAdapter(api)
  await expect(adapter.loadImage('puzzles/level-10.jpg')).resolves.toBe(image)
  expect(image.path).toBe('puzzles/level-10.jpg')
  await expect(adapter.loadImage('puzzles/missing.jpg')).rejects.toThrow('无法加载插画')
})

const host=():MiniGame=>({createImage:vi.fn(),createCanvas:()=>({width:0,height:0,getContext:()=>null}),
  onTouchStart:vi.fn(),onTouchMove:vi.fn(),onTouchEnd:vi.fn()})

it('真实广告位遵循先 show 后 load 重试规范，复用单例且完整看完才发奖，异常后弹出明确错误提示并可重试',async()=>{
  let close!: (res?:{isEnded?:boolean})=>void, error!: (err?:unknown)=>void
  const ad={load:vi.fn(async()=>{}),show:vi.fn(async()=>{}),
    onClose(fn:typeof close){close=fn},onError(fn:typeof error){error=fn}}
  const createRewardedVideoAd=vi.fn(()=>ad)
  const showToast=vi.fn()
  const adapter=createTTAdapter({...host(),createRewardedVideoAd,showToast},'real-slot')
  expect(createRewardedVideoAd).toHaveBeenCalledExactlyOnceWith({adUnitId:'real-slot'})
  for(const receipt of [undefined,{isEnded:false},{isEnded:true}]) {
    const result=adapter.rewardedVideo()
    await expect(adapter.rewardedVideo()).resolves.toBe(false)
    await vi.waitFor(()=>expect(ad.show).toHaveBeenCalledTimes(1))
    expect(ad.load).not.toHaveBeenCalled()
    close(receipt)
    expect(await result).toBe(receipt?.isEnded===true)
    ad.show.mockClear()
  }
  expect(createRewardedVideoAd).toHaveBeenCalledExactlyOnceWith({adUnitId:'real-slot'})
  // 首次 show 失败且同时触发 onError 时，不提前中断，自动调用 load() 再重试 show()
  ad.show.mockImplementationOnce(() => {
    error({errCode:1004,errMsg:'not ready'})
    return Promise.reject(new Error('not ready'))
  })
  const retried=adapter.rewardedVideo()
  await vi.waitFor(()=>expect(ad.show).toHaveBeenCalledTimes(2))
  expect(ad.load).toHaveBeenCalledTimes(1)
  close({isEnded:true})
  expect(await retried).toBe(true)
  ad.show.mockClear(); ad.load.mockClear()
  // show 与 load 均失败时安全返回 false 并通过 showToast 暴露错误码
  ad.show.mockRejectedValueOnce({errCode:1004,errMsg:'no ad'})
  ad.load.mockRejectedValueOnce({errCode:1004,errMsg:'no ad'})
  expect(await adapter.rewardedVideo()).toBe(false)
  expect(showToast).toHaveBeenCalledWith(expect.objectContaining({title:expect.stringContaining('1004')}))
  showToast.mockClear(); ad.show.mockClear()
  const result=adapter.rewardedVideo()
  await Promise.resolve()
  await Promise.resolve()
  error({errCode:1002,errMsg:'invalid ad unit'})
  expect(await result).toBe(false)
  expect(showToast).toHaveBeenCalledWith(expect.objectContaining({title:expect.stringContaining('1002')}))
  expect(await createTTAdapter(host(),'configured').rewardedVideo()).toBe(false)
})

it('默认自动接入正式抖音激励视频广告位 4mu9a9cbnta264keg8，播放期间暂停并恢复背景音乐',async()=>{
  let close!: (res?:{isEnded?:boolean})=>void
  const ad={load:vi.fn(async()=>{}),show:vi.fn(async()=>{}),
    onClose(fn:typeof close){close=fn},onError(){}}
  const bgm: InnerAudioContext={src:'',loop:false,volume:1,play:vi.fn(),pause:vi.fn(),destroy:vi.fn()}
  const createRewardedVideoAd=vi.fn(()=>ad)
  const adapter=createTTAdapter({...host(),createRewardedVideoAd,createInnerAudioContext:()=>bgm})
  adapter.unlockAudio()
  expect(bgm.play).toHaveBeenCalledTimes(1)
  const result=adapter.rewardedVideo()
  await vi.waitFor(()=>expect(ad.show).toHaveBeenCalledTimes(1))
  expect(createRewardedVideoAd).toHaveBeenCalledExactlyOnceWith({adUnitId:'4mu9a9cbnta264keg8'})
  expect(bgm.pause).toHaveBeenCalledTimes(1)
  close({isEnded:true})
  expect(await result).toBe(true)
  expect(bgm.play).toHaveBeenCalledTimes(2)
})

it('开发包空广告位使用模拟观看，即使宿主提供真实广告能力',async()=>{
  vi.useFakeTimers()
  try {
    const createRewardedVideoAd=vi.fn()
    const result=createTTAdapter({...host(),createRewardedVideoAd},'').rewardedVideo()
    await vi.advanceTimersByTimeAsync(1400)
    expect(await result).toBe(true)
    expect(createRewardedVideoAd).not.toHaveBeenCalled()
  } finally { vi.useRealTimers() }
})

it('侧边栏区分能力检查、冷启动来源、跳转结果和热启动回执',async()=>{
  const api=host()
  const sidebar={launch_from:'homepage',location:'sidebar_card'}
  api.getLaunchOptionsSync=()=>sidebar
  api.checkScene=({scene,success})=>{expect(scene).toBe('sidebar');success({isExist:true})}
  api.navigateToScene=({scene,success})=>{expect(scene).toBe('sidebar');success()}
  const onShow=api.onShow=vi.fn<NonNullable<MiniGame['onShow']>>()
  const adapter=createTTAdapter(api)
  expect(await adapter.sidebarStatus()).toEqual({supported:true,fromSidebar:true})
  const listener=vi.fn(); adapter.onShow(listener)
  expect(await adapter.navigateToSidebar()).toBe(true); expect(listener).not.toHaveBeenCalled()
  const [show]=onShow.mock.calls[0]
  for(const info of [{launch_from:'homepage'},{location:'sidebar_card'},sidebar]) show(info)
  expect(listener.mock.calls).toEqual([[{fromSidebar:false}],[{fromSidebar:false}],[{fromSidebar:true}]])
  api.checkScene=({fail})=>fail()
  api.navigateToScene=()=>{throw Error()}
  expect(await adapter.sidebarStatus()).toEqual({supported:false,fromSidebar:true})
  expect(await adapter.navigateToSidebar()).toBe(false)
})

it('录屏等待宿主回执、复用管理器，普通和视频分享按对应参数提交',async()=>{
  let start!:()=>void, stop!:(res:{videoPath?:string})=>void, error!:()=>void
  const manager={start:vi.fn(),stop:vi.fn(),onStart(fn:typeof start){start=fn},
    onStop(fn:typeof stop){stop=fn},onError(fn:typeof error){error=fn}}
  const api=host()
  api.getGameRecorderManager=vi.fn(()=>manager)
  api.shareAppMessage=vi.fn(({success})=>success())
  const adapter=createTTAdapter(api)
  const a=adapter.startRecord()
  expect(await adapter.startRecord()).toBe(false)
  start(); expect(await a).toBe(true)
  const result=adapter.stopRecord()
  stop({videoPath:'ttfile://cat.mp4'})
  expect(await result).toBe('ttfile://cat.mp4')
  expect(await adapter.share({title:'晒猫',videoPath:await result})).toBe(true)
  expect(api.shareAppMessage).toHaveBeenCalledWith({title:'晒猫',channel:'video',
    extra:{videoPath:'ttfile://cat.mp4',videoTopics:['拼好猫','猫咪拼图','抖音小游戏']},success:expect.any(Function),fail:expect.any(Function)})
  expect(await adapter.share({title:'晒战绩'})).toBe(true)
  expect(api.shareAppMessage).toHaveBeenLastCalledWith({title:'晒战绩',success:expect.any(Function),fail:expect.any(Function)})
  api.shareAppMessage=({fail})=>fail()
  expect(await adapter.share({title:'取消'})).toBe(false)
  const autoStop=vi.fn(), b=adapter.startRecord(autoStop)
  start(); expect(await b).toBe(true)
  stop({videoPath:'timeout.mp4'})
  expect(autoStop).toHaveBeenCalledWith('timeout.mp4')
  const c=adapter.startRecord()
  error(); expect(await c).toBe(false)
  expect(api.getGameRecorderManager).toHaveBeenCalledOnce()
})

it('InnerAudioContext 驱动 BGM 单例循环、SFX 自动回收、静音与前后台切换',()=>{
  type MockAudio = InnerAudioContext & {
    triggerEnd(): void
    triggerError(): void
    play: ReturnType<typeof vi.fn>
    pause: ReturnType<typeof vi.fn>
    stop: ReturnType<typeof vi.fn>
    destroy: ReturnType<typeof vi.fn>
  }
  const created: MockAudio[] = []
  const makeAudio = (): MockAudio => {
    let ended: (() => void) | undefined
    let erred: (() => void) | undefined
    const ctx: MockAudio = {
      src: '', loop: false, volume: 1,
      play: vi.fn(), pause: vi.fn(), stop: vi.fn(), destroy: vi.fn(),
      onEnded(fn) { ended = fn },
      onError(fn) { erred = fn },
      triggerEnd() { ended?.() },
      triggerError() { erred?.() }
    }
    created.push(ctx)
    return ctx
  }
  const api = host()
  const onShow = api.onShow = vi.fn<NonNullable<MiniGame['onShow']>>()
  const onHide = api.onHide = vi.fn<NonNullable<MiniGame['onHide']>>()
  api.createInnerAudioContext = vi.fn(makeAudio)

  const adapter = createTTAdapter(api)
  const hideSpy = vi.fn()
  adapter.onHide(hideSpy)

  // 首次解锁创建 BGM 单例并循环播放；重复解锁不会重复创建实例。
  adapter.unlockAudio()
  adapter.unlockAudio()
  expect(created).toHaveLength(1)
  const bgm = created[0]
  expect(bgm.src).toBe(audioFiles.bgm)
  expect(bgm.loop).toBe(true)
  expect(bgm.volume).toBeCloseTo(0.18)
  expect(bgm.play).toHaveBeenCalledTimes(1)

  // SFX 播放完毕或异常后及时 destroy，且不重复销毁；传入 pitchScale 亦平稳播放不报错。
  adapter.play('merge', 1.19)
  adapter.play('click')
  expect(created).toHaveLength(3)
  const [, mergeSfx, clickSfx] = created
  expect(mergeSfx.src).toBe(audioFiles.merge)
  expect(mergeSfx.loop).toBe(false)
  expect(mergeSfx.volume).toBeCloseTo(0.68)
  expect(mergeSfx.play).toHaveBeenCalledTimes(1)
  mergeSfx.triggerEnd()
  mergeSfx.triggerEnd()
  expect(mergeSfx.destroy).toHaveBeenCalledTimes(1)
  clickSfx.triggerError()
  expect(clickSfx.destroy).toHaveBeenCalledTimes(1)

  // 切后台暂停 BGM 并通知 onHide；回前台未静音自动恢复。
  const [hide] = onHide.mock.calls[0]
  const [show] = onShow.mock.calls[0]
  hide()
  expect(hideSpy).toHaveBeenCalledTimes(1)
  expect(bgm.pause).toHaveBeenCalledTimes(1)
  adapter.play('drop')
  expect(created).toHaveLength(3) // 后台状态不新开 SFX
  show({})
  expect(bgm.play).toHaveBeenCalledTimes(2)

  // 静音立即暂停 BGM 并销毁在播 SFX，期间切回前台也不会自动开声；取消静音恢复 BGM。
  adapter.play('buy')
  expect(created).toHaveLength(4)
  const buySfx = created[3]
  adapter.setMuted(true)
  expect(bgm.pause).toHaveBeenCalledTimes(2)
  expect(buySfx.stop).toHaveBeenCalledTimes(1)
  expect(buySfx.destroy).toHaveBeenCalledTimes(1)
  adapter.play('select')
  expect(created).toHaveLength(4)
  hide(); show({})
  expect(bgm.play).toHaveBeenCalledTimes(2)
  adapter.setMuted(false)
  expect(bgm.play).toHaveBeenCalledTimes(3)

  // 宿主缺失 createInnerAudioContext 时安全降级不报错。
  const legacy = createTTAdapter(host())
  expect(() => {
    legacy.unlockAudio()
    legacy.play('click')
    legacy.setMuted(true)
    legacy.setMuted(false)
  }).not.toThrow()
})

it('分层震动按 light/medium/heavy 透传给 tt.vibrateShort 且缺省或异常时安全降级',()=>{
  const api = host()
  const vibrateShort = api.vibrateShort = vi.fn()
  const adapter = createTTAdapter(api)
  adapter.vibrate()
  adapter.vibrate('light')
  adapter.vibrate('medium')
  adapter.vibrate('heavy')
  expect(vibrateShort.mock.calls).toEqual([
    [{ type: 'light' }],
    [{ type: 'light' }],
    [{ type: 'medium' }],
    [{ type: 'heavy' }]
  ])
  api.vibrateShort = () => { throw new Error('no motor') }
  expect(() => adapter.vibrate('heavy')).not.toThrow()
})

it('键盘仅确认时提交，收起、失败与缺失能力安全取消并解绑本次回调',async()=>{
  const api=host(), adapter=createTTAdapter(api)
  const options={title:'给小猫取名',value:'团团',maxLength:8}
  expect(await adapter.promptText(options)).toBeUndefined()
  const show=api.showKeyboard=vi.fn<NonNullable<MiniGame['showKeyboard']>>()
  const hide=api.hideKeyboard=vi.fn()
  const onConfirm=api.onKeyboardConfirm=vi.fn<NonNullable<MiniGame['onKeyboardConfirm']>>()
  const onComplete=api.onKeyboardComplete=vi.fn<NonNullable<MiniGame['onKeyboardComplete']>>()
  const offConfirm=api.offKeyboardConfirm=vi.fn(), offComplete=api.offKeyboardComplete=vi.fn()
  for (const action of ['confirm','cancel','fail']) {
    const pending=adapter.promptText(options)
    const confirm=onConfirm.mock.lastCall![0], complete=onComplete.mock.lastCall![0]
    expect(show.mock.lastCall![0]).toMatchObject({defaultValue:'团团',maxLength:8,multiple:false,confirmType:'done'})
    if (action==='confirm') confirm({value:'小麦'})
    if (action==='fail') show.mock.lastCall![0].fail()
    // 模拟确认后到达的 complete 及取消时仍带草稿值的宿主。
    complete({value:'草稿'})
    expect(await pending).toBe(action==='confirm'?'小麦':undefined)
    expect(offConfirm).toHaveBeenLastCalledWith(confirm)
    expect(offComplete).toHaveBeenLastCalledWith(complete)
  }
  expect(hide).toHaveBeenCalledTimes(3)
  expect(offConfirm).toHaveBeenCalledTimes(3)
  expect(offComplete).toHaveBeenCalledTimes(3)
})

it('1-10 关直读主包，11+ 关与远端换装直连 CDN，猫窝按需加载 cathome 分包并支持失败重试',async()=>{
  const api=host()
  const sources: string[] = []
  api.createImage = () => {
    const img: { src?: string; onload?: () => void; onerror?: () => void } = {}
    Object.defineProperty(img, 'src', {
      set(v: string) { sources.push(v); queueMicrotask(() => img.onload?.()) }
    })
    return img as unknown as HTMLImageElement
  }
  let failOnce = true
  const loadSubpackage = api.loadSubpackage = vi.fn(({ name, success, fail }) => {
    if (name === 'cathome' && failOnce) { failOnce = false; fail?.(new Error('net')); return }
    success?.()
  })
  const adapter = createTTAdapter(api)
  await adapter.loadImage('ui/home-bg.jpg')
  await adapter.loadImage('puzzles/level-01.jpg')
  await adapter.loadImage('puzzles/level-10.jpg')
  expect(loadSubpackage).not.toHaveBeenCalled()
  expect(sources.slice(-3)).toEqual(['ui/home-bg.jpg', 'puzzles/level-01.jpg', 'puzzles/level-10.jpg'])

  // 第 11 关起使用的 1080×1920 超清原画全部直连远端 HTTP/2 CDN，不再加载任何缩略图分包。
  await adapter.loadImage('puzzles/level-11.jpg')
  await adapter.loadImage('puzzles/level-184.jpg')
  expect(loadSubpackage).not.toHaveBeenCalled()
  expect(sources.slice(-2)).toEqual([
    'https://cdn.louis2ufei.com/pinhaomao/puzzles/level-11.jpg',
    'https://cdn.louis2ufei.com/pinhaomao/puzzles/level-184.jpg'
  ])

  // 猫窝宽房与家具精灵图按需加载独立 cathome 分包：首次网络失败不缓存错误，重试成功后再复用缓存。
  await expect(adapter.loadImage('cats/sub/room-1f.jpg')).rejects.toThrow()
  await adapter.loadImage('cats/sub/room-1f.jpg')
  await adapter.loadImage('cats/sub/furniture-1f.png')
  expect(loadSubpackage).toHaveBeenCalledTimes(2)
  expect(loadSubpackage).toHaveBeenLastCalledWith(expect.objectContaining({ name: 'cathome' }))
  expect(sources.slice(-2)).toEqual(['subpackages/cathome/room-1f.jpg', 'subpackages/cathome/furniture-1f.png'])

  // 全景与房间共用同一个分包请求，原始素材键保持兼容。
  await adapter.loadImage('cats/cat-house-4f-bg.jpg')
  expect(sources.at(-1)).toBe('subpackages/cathome/cat-house-4f-bg.jpg')
  expect(loadSubpackage).toHaveBeenCalledTimes(2)

  // 远端换装皮肤 cats/outfits/ 默认直连 cdn.louis2ufei.com 静态 CDN 且不触发分包；显式置空 CDN 时高关与换装均安全拒载。
  // 穿搭整猫图按需进入独立分包，避免挤占猫窝预算。
  await adapter.loadImage('cats/sub/silver-outfit-strawberry.png')
  expect(sources.at(-1)).toBe('subpackages/catoutfits/silver-outfit-strawberry.png')
  expect(loadSubpackage).toHaveBeenLastCalledWith(expect.objectContaining({ name: 'catoutfits' }))
  const subCallsBefore = loadSubpackage.mock.calls.length
  await adapter.loadImage('cats/outfits/orange-outfit-bunny.png')
  expect(loadSubpackage.mock.calls.length).toBe(subCallsBefore)
  expect(sources.at(-1)).toBe('https://cdn.louis2ufei.com/pinhaomao/cats/outfits/orange-outfit-bunny.png')

  const offlineAdapter = createTTAdapter(api, '', '')
  await expect(offlineAdapter.loadImage('cats/outfits/orange-outfit-bunny.png')).rejects.toThrow('远端 CDN 未配置')
  await expect(offlineAdapter.loadImage('puzzles/level-11.jpg')).rejects.toThrow('远端 CDN 未配置')

  const customCdnAdapter = createTTAdapter(api, '', 'https://cdn.example.com/pinhaomao/')
  await customCdnAdapter.loadImage('cats/outfits/calico-outfit-sakura.png')
  await customCdnAdapter.loadImage('puzzles/level-50.jpg')
  expect(sources.slice(-2)).toEqual([
    'https://cdn.example.com/pinhaomao/cats/outfits/calico-outfit-sakura.png',
    'https://cdn.example.com/pinhaomao/puzzles/level-50.jpg'
  ])
})

it('远端 CDN 资源按内容短哈希自动拼接 ?v=<hash>，缺省回退原 URL，主包与分包绝不带 query',async()=>{
  const api = host()
  const sources: string[] = []
  api.createImage = () => {
    const img: { src?: string; onload?: () => void; onerror?: () => void } = {}
    Object.defineProperty(img, 'src', {
      set(v: string) { sources.push(v); queueMicrotask(() => img.onload?.()) }
    })
    return img as unknown as HTMLImageElement
  }
  const loadSubpackage = api.loadSubpackage = vi.fn(({ success }) => success?.())
  const adapter = createTTAdapter(api, '', 'https://cdn.louis2ufei.com/pinhaomao/', {
    'puzzles/level-11.jpg': 'a1b2c3d4',
    'cards/level-11.jpg': 'c0ffee88',
    'cards/level-05.jpg': '55555555',
    'puzzles/level-184.jpg': ' 9f8e7d6c ',
    'cats/outfits/orange-outfit-bunny.png': 'deadbeef',
    'puzzles/level-50.jpg': '   ',
    // 即使误配置主包与分包文件，本地路径也绝对不允许拼接 ?v=。
    'puzzles/level-01.jpg': '11111111',
    'puzzles/level-10.jpg': '22222222',
    'ui/home-bg.jpg': '33333333',
    'cats/sub/room-1f.jpg': '44444444'
  })

  await adapter.loadImage('puzzles/level-11.jpg')
  await adapter.loadImage('cards/level-11.jpg')
  await adapter.loadImage('cards/level-05.jpg')
  await adapter.loadImage('puzzles/level-184.jpg')
  await adapter.loadImage('cats/outfits/orange-outfit-bunny.png')
  expect(sources.slice(-5)).toEqual([
    'https://cdn.louis2ufei.com/pinhaomao/puzzles/level-11.jpg?v=a1b2c3d4',
    'https://cdn.louis2ufei.com/pinhaomao/cards/level-11.jpg?v=c0ffee88',
    'puzzles/level-05.jpg',
    'https://cdn.louis2ufei.com/pinhaomao/puzzles/level-184.jpg?v=9f8e7d6c',
    'https://cdn.louis2ufei.com/pinhaomao/cats/outfits/orange-outfit-bunny.png?v=deadbeef'
  ])

  // 未命中哈希表或哈希为空白时，安全回退为不带 ?v= 的普通 CDN URL。
  await adapter.loadImage('puzzles/level-12.jpg')
  await adapter.loadImage('puzzles/level-50.jpg')
  await adapter.loadImage('cats/outfits/calico-outfit-sakura.png')
  expect(sources.slice(-3)).toEqual([
    'https://cdn.louis2ufei.com/pinhaomao/puzzles/level-12.jpg',
    'https://cdn.louis2ufei.com/pinhaomao/puzzles/level-50.jpg',
    'https://cdn.louis2ufei.com/pinhaomao/cats/outfits/calico-outfit-sakura.png'
  ])

  // 主包与分包本地路径铁律：绝不拼接 ?v=...
  await adapter.loadImage('puzzles/level-01.jpg')
  await adapter.loadImage('puzzles/level-10.jpg')
  await adapter.loadImage('ui/home-bg.jpg')
  await adapter.loadImage('cats/sub/room-1f.jpg')
  expect(loadSubpackage).toHaveBeenCalledTimes(1)
  expect(sources.slice(-4)).toEqual([
    'puzzles/level-01.jpg',
    'puzzles/level-10.jpg',
    'ui/home-bg.jpg',
    'subpackages/cathome/room-1f.jpg'
  ])
})

it('远程图自动设 crossOrigin、超时必释放不悬挂、直连失败/0尺寸坏图自动降级 tt.downloadFile 且校检 statusCode===200', async () => {
  vi.useFakeTimers()
  try {
    // 1) 远程 HTTPS 设置 crossOrigin=anonymous，主包本地路径绝不设置 crossOrigin。
    const created: Array<{ src: string; crossOrigin?: string; width: number; height: number; onload: (() => void) | null; onerror: (() => void) | null }> = []
    const api = host()
    api.createImage = () => {
      const img = {
        src: '',
        crossOrigin: undefined as string | undefined,
        width: 1080,
        height: 1920,
        onload: null as (() => void) | null,
        onerror: null as (() => void) | null
      }
      const proxy = new Proxy(img, {
        set(target, prop, value) {
          ;(target as Record<PropertyKey, unknown>)[prop] = value
          if (prop === 'src') queueMicrotask(() => target.onload?.())
          return true
        }
      })
      created.push(img)
      return proxy as unknown as HTMLImageElement
    }
    const adapter = createTTAdapter(api, '', 'https://cdn.louis2ufei.com/pinhaomao', { 'puzzles/level-186.jpg': 'abcd1234' })
    await adapter.loadImage('puzzles/level-01.jpg')
    await adapter.loadImage('puzzles/level-186.jpg')
    expect(created[0].crossOrigin).toBeUndefined()
    expect(created[1].crossOrigin).toBe('anonymous')
    expect(created[1].src).toBe('https://cdn.louis2ufei.com/pinhaomao/puzzles/level-186.jpg?v=abcd1234')

    // 2) 无 downloadFile 时，createImage 永不回调会在 12s 超时并清理回调，绝不永久悬挂。
    const hangApi = host()
    let hungImg!: { onload: (() => void) | null; onerror: (() => void) | null; src: string }
    hangApi.createImage = () => {
      hungImg = { onload: null, onerror: null, src: '' }
      return hungImg as unknown as HTMLImageElement
    }
    const hangAdapter = createTTAdapter(hangApi, '', 'https://cdn.louis2ufei.com/pinhaomao')
    const hungPromise = hangAdapter.loadImage('puzzles/level-11.jpg')
    const caught = hungPromise.catch(e => e)
    await vi.advanceTimersByTimeAsync(12_000)
    const err = await caught
    expect(err).toBeInstanceOf(Error)
    expect((err as Error).message).toContain('超时')
    expect(hungImg.onload).toBeNull()
    expect(hungImg.onerror).toBeNull()

    // 3) 直连 HTTPS 失败或返回 0×0 坏图时，自动降级调用 tt.downloadFile 下载临时文件加载（临时文件绝不设 crossOrigin）。
    const fallbackApi = host()
    const seenImgs: Array<{ src: string; crossOrigin?: string }> = []
    let mode: 'error' | 'zero' | 'timeout' = 'error'
    fallbackApi.createImage = () => {
      const rec = {
        src: '',
        crossOrigin: undefined as string | undefined,
        width: 1080,
        height: 1920,
        onload: null as (() => void) | null,
        onerror: null as (() => void) | null
      }
      seenImgs.push(rec)
      const proxy = new Proxy(rec, {
        set(target, prop, value) {
          ;(target as Record<PropertyKey, unknown>)[prop] = value
          if (prop === 'src') {
            const v = String(value)
            if (v.startsWith('https://')) {
              if (mode === 'error') queueMicrotask(() => target.onerror?.())
              else if (mode === 'zero') {
                target.width = 0
                target.height = 0
                queueMicrotask(() => target.onload?.())
              }
              // mode === 'timeout'：不触发回调，等待超时自动降级
            } else {
              target.width = 1080
              target.height = 1920
              queueMicrotask(() => target.onload?.())
            }
          }
          return true
        }
      })
      return proxy as unknown as HTMLImageElement
    }
    const downloadFile = fallbackApi.downloadFile = vi.fn(({ url, success }) => {
      success?.({ statusCode: 200, tempFilePath: 'ttfile://temp/dl-' + url.slice(-8) + '.jpg' })
    })
    const fbAdapter = createTTAdapter(fallbackApi, '', 'https://cdn.louis2ufei.com/pinhaomao')

    mode = 'error'
    const imgFromErr = await fbAdapter.loadImage('puzzles/level-12.jpg')
    expect(imgFromErr.width).toBe(1080)
    expect(downloadFile).toHaveBeenCalledTimes(1)
    expect(seenImgs.at(-1)?.src).toMatch(/^ttfile:\/\/temp\//)
    expect(seenImgs.at(-1)?.crossOrigin).toBeUndefined()

    // 0×0 坏图触发 onload 视为失败并自动降级 downloadFile。
    mode = 'zero'
    const imgFromZero = await fbAdapter.loadImage('puzzles/level-13.jpg')
    expect(imgFromZero.width).toBe(1080)
    expect(downloadFile).toHaveBeenCalledTimes(2)

    // 直连超时也会自动降级 downloadFile 成功返回。
    mode = 'timeout'
    const timeoutFallback = fbAdapter.loadImage('puzzles/level-14.jpg')
    await vi.advanceTimersByTimeAsync(12_000)
    const imgFromTimeout = await timeoutFallback
    expect(imgFromTimeout.width).toBe(1080)
    expect(downloadFile).toHaveBeenCalledTimes(3)

    // downloadFile 返回非 200 状态码时严格拒载。
    mode = 'error'
    fallbackApi.downloadFile = vi.fn(({ success }) => {
      success?.({ statusCode: 404, tempFilePath: 'ttfile://temp/404.jpg' })
    })
    await expect(fbAdapter.loadImage('puzzles/level-15.jpg')).rejects.toThrow('404')

    // 主包本地图返回 0×0 坏图直接拒载且不走 downloadFile。
    const localZeroApi = host()
    localZeroApi.createImage = () => {
      const rec = { width: 0, height: 0, naturalWidth: 0, naturalHeight: 0, onload: null as (() => void) | null, onerror: null as (() => void) | null, src: '' }
      return new Proxy(rec, {
        set(target, prop, value) {
          ;(target as Record<PropertyKey, unknown>)[prop] = value
          if (prop === 'src') queueMicrotask(() => target.onload?.())
          return true
        }
      }) as unknown as HTMLImageElement
    }
    const dlSpy = localZeroApi.downloadFile = vi.fn()
    await expect(createTTAdapter(localZeroApi).loadImage('puzzles/level-01.jpg')).rejects.toThrow('尺寸无效')
    expect(dlSpy).not.toHaveBeenCalled()
  } finally {
    vi.useRealTimers()
  }
})

it('分包请求若宿主无回调，25s 自动超时释放占位并支持后续重试成功', async () => {
  vi.useFakeTimers()
  try {
    const api = host()
    let attempt = 0
    api.loadSubpackage = vi.fn(({ success }) => {
      attempt++
      // 第 1 次模拟宿主彻底不触发 success / fail，第 2 次正常成功。
      if (attempt >= 2) success?.()
    })
    api.createImage = () => {
      const img: { width: number; height: number; src?: string; onload?: () => void } = { width: 960, height: 1280 }
      Object.defineProperty(img, 'src', {
        set() { queueMicrotask(() => img.onload?.()) }
      })
      return img as unknown as HTMLImageElement
    }
    const adapter = createTTAdapter(api)
    const hung = adapter.loadImage('cats/sub/house-bg.jpg')
    const caught = hung.catch((e: Error) => e.message)
    await vi.advanceTimersByTimeAsync(25_050)
    expect(await caught).toContain('分包加载超时')

    // 超时后缓存已清除，再次请求可以重新拉起分包并加载成功。
    const recovered = await adapter.loadImage('cats/sub/house-bg.jpg')
    expect(recovered.width).toBe(960)
    expect(api.loadSubpackage).toHaveBeenCalledTimes(2)
  } finally {
    vi.useRealTimers()
  }
})

it('录屏启动、停止与分享若宿主不触发回调，均自动超时解锁且防止延迟 onStart 幽灵录屏', async () => {
  vi.useFakeTimers()
  try {
    let onStart!: () => void
    let onStop!: (res: { videoPath?: string }) => void
    let onHide!: () => void
    let onShow!: (info: { launch_from?: string; location?: string }) => void
    const manager = {
      start: vi.fn(),
      stop: vi.fn(),
      onStart(fn: typeof onStart) { onStart = fn },
      onStop(fn: typeof onStop) { onStop = fn },
      onError() {}
    }
    const api = host()
    api.getGameRecorderManager = vi.fn(() => manager)
    api.onHide = vi.fn(fn => { onHide = fn })
    api.onShow = vi.fn(fn => { onShow = fn })
    api.shareAppMessage = vi.fn() // 模拟宿主丢弃 success/fail 回调

    const adapter = createTTAdapter(api)

    // 1) startRecord 无回调时 2.5s 自动超时返回 false，且延迟到达的 onStart 会立即 stop 防止锁死。
    const pStart = adapter.startRecord()
    await vi.advanceTimersByTimeAsync(2550)
    expect(await pStart).toBe(false)
    const stopsAfterTimeout = manager.stop.mock.calls.length
    onStart()
    expect(manager.stop.mock.calls.length).toBe(stopsAfterTimeout + 1)

    // 2) 超时恢复后可重新正常启动；若 stopRecord 无回调，3s 后自动超时返回 undefined。
    const pStart2 = adapter.startRecord()
    onStart()
    expect(await pStart2).toBe(true)
    const pStop = adapter.stopRecord()
    await vi.advanceTimersByTimeAsync(3050)
    expect(await pStop).toBeUndefined()

    // 3) share 停留前台无响应时 5s 自动超时返回 false。
    const pShare1 = adapter.share({ title: '晒猫' })
    await vi.advanceTimersByTimeAsync(5050)
    expect(await pShare1).toBe(false)

    // 4) share 切后台（用户在抖音编辑文案）期间不误超时，回前台后若漏发回调 2s 自动解锁。
    const pShare2 = adapter.share({ title: '晒猫', videoPath: 'ttfile://cat.mp4' })
    onHide()
    await vi.advanceTimersByTimeAsync(15_000)
    let settled = false
    void pShare2.then(() => { settled = true })
    await Promise.resolve()
    expect(settled).toBe(false)
    onShow({})
    await vi.advanceTimersByTimeAsync(2050)
    expect(await pShare2).toBe(false)
  } finally {
    vi.useRealTimers()
  }
})
