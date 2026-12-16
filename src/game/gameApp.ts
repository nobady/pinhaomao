import { ALBUM_VIEW_TOP, HOME_BG_IMAGE, HOME_BOTTOM_ICONS_IMAGE, HOME_CAT_IMAGES, HomeMapScene, MAP_NAV_H, MAP_VIEW_TOP } from '../render/homeMapScene'
export { HOME_BG_IMAGE, HOME_BOTTOM_ICONS_IMAGE, HOME_CAT_IMAGES }
import { claimCheckIn } from '../core/checkIn'
import { addHeart, consumeHeart, MAX_HEARTS, syncStamina } from '../core/stamina'
import { isLevelAccessible, recordUnlockAllAd, UNLOCK_ALL_REQUIRED_ADS } from '../core/unlockAll'
import { claimMultiClearReward, claimShareReward, claimShopAdReward, syncDaily, todayKey } from '../core/douyinGrowth'
import { ttConfig } from '../platform/ttConfig'
import { adoptCat, buyItem, currentCat, feedCat, firstLevelCleared, floorRoom, petCat, placeFloorRoom, playWithCat, recordAdoptionAd, renameCat, sanitizeCatName, selectCat, toggleEquip, toggleFloorRoom } from '../core/catCare'
import { breeds, catAnimSpritePath, catSpritePath, findItem, floorTheme, getItemInteraction } from '../data/cats'
import { PopupLayer } from '../render/popupMotion'
import { POPUP_ART_IMAGE, setPopupArtAtlas, setTimeoutCatSprite, TIMEOUT_CAT_IMAGE } from '../render/popupIcons'
import { AdoptionModal } from '../render/adoptionModal'
import { CAT_OUTFIT_SKINS, getCatOutfitSkin, ITEM_ATLAS_ASSETS, markCatOutfitSkinFailed, markCatOutfitSkinLoading, motionDuration, setCatAnimSprite, setCatOutfitSkin, setCatSprite, setItemAtlas, setWearableAtlas, WEARABLE_ATLAS_ASSETS, type CatOutfitSkinSpec } from '../render/catArt'
import { CatHomeScene, getTreehouseAsset, OVERVIEW_TOP, setTreehouseAsset, TREEHOUSE_ASSETS, type DecorFilter, type InteractTab } from '../render/catHomeScene'
import { FURNITURE_ATLAS_ASSETS, hasFurnitureAtlas, ISO_FURNITURE_ATLAS_ASSETS, setFurnitureAtlas, setIsoFurnitureAtlas } from '../render/roomArt'
import { catMeowSound, type Sound } from '../core/audio'
import { readSave, reward, saveKey } from '../core/storage'
import type { Breed, Level, MoveResult, Point, Save } from '../core/types'
import { applyRemoteLevelsManifest, levelCardImage, levels, REMOTE_LEVELS_CACHE_KEY, REMOTE_LEVELS_MANIFEST_PATH } from '../data/levels'
import type { Input, PlatformAdapter, Screen, VibrateStyle } from '../platform/adapter'
import { enableCrispSampling, inside, type Ctx } from '../render/drawUtils'
import { EXTEND_TIME_MS, PuzzleScene, WIN_CELEBRATION_MS } from '../render/puzzleScene'

const PUZZLE_IMAGE_RE = /^puzzles\/level-(\d+)\.jpg$/
const LEVEL_ASSET_RE = /^(?:puzzles|cards)\/level-(\d+)\.jpg$/
function isPuzzleImagePath(path: string): boolean {
  return PUZZLE_IMAGE_RE.test(path)
}
function isLocalPuzzleImage(path: string): boolean {
  const m = LEVEL_ASSET_RE.exec(path)
  if (!m) return true
  const pictureId = Number(m[1])
  return !Number.isInteger(pictureId) || pictureId <= 10
}

export class GameApp {
  private scene?: PuzzleScene
  private readonly map: HomeMapScene
  private height = 844
  // 图片路径可跨章复用，同时打开图鉴和关卡也只解码一次。
  private images = new Map<string, HTMLImageElement>()
  private loading = new Map<string, Promise<HTMLImageElement>>()
  private home?: CatHomeScene
  private adoption?: AdoptionModal
  private readonly popup: PopupLayer
  private sidebarDate?: string
  private busy = false
  private hidden = false
  private clockAt?: number
  private finishRecording?: () => Promise<string | undefined>
  private readonly save: Save
  private readonly ctx: Ctx
  private screen!: Screen
  private left = 0
  private top = 0
  private scale = 1
  private requested = false
  private fullPaint = true
  private lastPaint = 0
  private pointer?: number
  private pressed?: string
  private mapDrag?: { axis: 'x' | 'y' | 'bp' | 'qt'; startX: number; startY: number; lastX: number; lastY: number; lastAt: number; velRefX: number; velRefY: number; velRefAt: number; moved: number; dragging: boolean; velocity: number }
  private albumSwipe?: { startX: number; startY: number }
  private peekHold?: { pointerId: number; timer: ReturnType<typeof setTimeout> }
  private readonly hdPrewarmQueue: string[] = []
  private hdPrewarmInFlight = 0
  private readonly failedAt = new Map<string, number>()
  private readonly autoRetried = new Set<string>()
  private mapScrollDir: -1 | 1 = 1
  private lastScrollLoadAt = 0
  private static readonly MAX_HD_PREWARM_CONCURRENCY = 6
  private static readonly MAX_HD_PREWARM_QUEUE = 24
  private static readonly MAX_PUZZLE_IMAGE_CACHE = 28
  private static readonly FAILED_RETRY_COOLDOWN_MS = 3000
  private static readonly SCROLL_LOAD_INTERVAL_MS = 120
  private touches = new Map<number, { x: number; y: number }>()
  private pinch?: { startDist: number; startZoom: number }
  private audioUnlocked = false
  private catHomeCoreReady = false
  private catHomeCorePending?: Promise<void>
  private catHomeRetryCount = 0
  private catHomeRetryTimer?: ReturnType<typeof setTimeout>
  private lastRemoteLevelSyncAt = 0
  private static readonly REMOTE_LEVEL_SYNC_INTERVAL_MS = 5 * 1000

  constructor(private readonly platform: PlatformAdapter) {
    this.popup = new PopupLayer(platform.createCanvas?.bind(platform))
    const ctx=platform.canvas.getContext('2d')
    if (!ctx) throw new Error('设备未提供二维画布')
    this.ctx=ctx
    // 启动前先同步恢复本地已缓存的远端热更关卡，确保 201+ 热更关存档在离线冷启时零丢失。
    try {
      const cachedManifest = platform.read(REMOTE_LEVELS_CACHE_KEY)
      if (cachedManifest) {
        const res = applyRemoteLevelsManifest(JSON.parse(cachedManifest))
        if (res.applied && Object.keys(res.assetHashes).length > 0) {
          platform.mergeAssetHashes?.(res.assetHashes)
        }
      }
    } catch { /* 本地热更缓存损坏时安全回退内置 200 关。 */ }
    this.save=readSave(platform.read(saveKey),levels.length)
    this.syncAudio()
    this.map=new HomeMapScene(this.save, platform.createCanvas ? (w, h) => platform.createCanvas!(w, h) : undefined)
    this.resize()
    void this.syncRemoteLevels(true)
    // 方案 1A：首屏渲染稳定后在后台静默预载 cathome 分包（不阻塞 85% 首启，进猫屋即秒开且不闪占位方块）。
    setTimeout(() => {
      if (!this.hidden && !this.scene && !this.home) this.preloadCatSprites()
    }, 1200)
    const launchDate = todayKey()
    let shown = false
    platform.onHide(()=>{
      this.tick(Date.now())
      this.hidden=true
      this.popup.press(undefined, Date.now())
      this.clockAt=undefined
      this.scene?.cancelGesture()
      this.pressed=undefined
      this.pointer=undefined
      this.mapDrag=undefined
      this.touches.clear()
      this.pinch=undefined
      this.cancelPeekHold()
    })
    platform.onShow(info => {
      this.hidden=false
      // 热启动来源优先于较晚完成的冷启动能力查询。
      shown = true
      this.refreshDay()
      this.sidebarDate = info.fromSidebar ? todayKey() : undefined
      void this.syncRemoteLevels(false)
      if (!this.scene && !this.home) this.loadPage()
      this.repaint()
    })
    void platform.sidebarStatus().then(status => {
      if (!shown && status.fromSidebar) this.sidebarDate = launchDate
      this.repaint()
    }).catch(() => { /* 旧宿主仍可正常拼图。 */ })
    this.scheduleMidnight()
    // 只提供新快照；即使调试端编辑嵌套对象，也不会取得游戏状态的引用。
    Object.defineProperty(globalThis,'__PINHAOMAO_DEBUG__',{
      configurable:true, value:()=>this.snapshot(), writable:false
    })
    this.logState('boot')
    platform.onResize(()=>this.resize())
    platform.onInput(e=>this.input(e))
    platform.onWheel?.(deltaY=>{
      if (this.hidden) return
      if (this.canDragBackpack && this.home) {
        this.home.scrollBackpackBy((deltaY*0.65)/this.scale,this.height)
        this.repaint()
        return
      }
      if (this.canDragQuickTray && this.home) {
        this.home.scrollQuickTrayBy((deltaY*0.65)/this.scale,this.height)
        this.repaint()
        return
      }
      if (this.canDragFloorRoom && this.home) {
        this.home.scrollRoomBy((deltaY*0.65)/this.scale,this.height)
        this.repaint()
        return
      }
      if (this.canDragHomeOverview && this.home) {
        this.home.scrollBy((-deltaY*0.65)/this.scale,this.height)
        this.repaint()
        return
      }
      if (!this.canDragMap) return
      // Web 端鼠标滚轮向上滚动（deltaY < 0）向高关攀爬，向下滚动回到低关。
      const step = (-deltaY*0.65)/this.scale
      if (step !== 0) this.mapScrollDir = step > 0 ? 1 : -1
      this.map.scrollBy(step,this.height)
      this.loadPage(true)
      this.repaint()
    })
  }
  private logState(event: string) {
    try { console.info('[PINHAOMAO_STATE]', event, JSON.stringify(this.snapshot())) } catch {}
  }
  private get fromSidebar() { return this.sidebarDate === todayKey() }
  private snapshot() {
    const scene=this.scene, level=scene?.level ?? levels[this.save.unlockedLevel-1], engine=scene?.engine
    return {
      mode:this.home?'home':scene?'puzzle':this.map.section,levelId:level.id,grid:{cols:level.cols,rows:level.rows},
      mergedEdges:engine?.edges.length ?? 0,totalEdges:(level.cols-1)*level.rows+(level.rows-1)*level.cols,
      steps:engine?.steps ?? 0,remainingSec:scene?.remainingSec ?? 0,coins:this.save.coins,catsCount:this.save.cats.length,
      hearts:this.save.stamina.hearts,maxHearts:MAX_HEARTS,nextRecoverAt:this.save.stamina.nextRecoverAt,mapPage:this.map.mapPage,
      scrollY:Math.round(this.map.scrollY),
      modal:this.adoption?'adoption':this.home?.guideStep?'homeGuide':this.home?.backpackOpen?'backpack':this.home?null:this.map.panel ?? (this.map.artwork?'artwork':scene?.modal) ?? null,
      homeView:this.home?.viewMode ?? null,
      activeFloor:this.home?.activeFloor ?? null,
      daily:{...this.save.daily},fromSidebar:this.fromSidebar,
      recording:this.home?.recordSince!==undefined,unlockedLevel:this.save.unlockedLevel,
      combo:scene?.combo ?? 0,
      extendAdsUsed:scene?.extendAdsUsed ?? 0
    }
  }
  private updateSave(next: Save) {
    if (next===this.save) return false
    // 场景持有同一个存档对象，只在领取成功或日期变化时提交一次。
    Object.assign(this.save,next)
    this.persist()
    return true
  }
  private refreshDay() { this.updateSave(syncDaily(this.save,todayKey())) }
  private scheduleMidnight() {
    const midnight=new Date()
    midnight.setHours(24,0,0,0)
    setTimeout(()=>{
      this.refreshDay()
      this.repaint()
      this.scheduleMidnight()
    },Math.max(1,midnight.getTime()-Date.now()))
  }
  private touchImage(path: string, img: HTMLImageElement) {
    this.images.delete(path)
    this.images.set(path, img)
  }
  private isCoolingDown(path: string, now = Date.now()): boolean {
    const at = this.failedAt.get(path)
    if (at === undefined) return false
    if (now - at >= GameApp.FAILED_RETRY_COOLDOWN_MS) {
      this.failedAt.delete(path)
      return false
    }
    return true
  }
  private evictPuzzleImagesIfNeeded() {
    let puzzleCount = 0
    for (const k of this.images.keys()) {
      if (isPuzzleImagePath(k)) puzzleCount++
    }
    if (puzzleCount <= GameApp.MAX_PUZZLE_IMAGE_CACHE) return
    // 永久保护当前游玩关、图鉴赏析关、当前可视区卡片与所有 UI/猫咪/家具图集，仅淘汰最久未用的离屏关卡原画以防真机 OOM。
    const pinned = new Set<string>()
    if (this.scene) pinned.add(this.scene.level.image)
    if (this.map.artwork) pinned.add(this.map.artwork.image)
    for (const lv of this.map.visibleLevels) pinned.add(lv.image)
    for (const [k, img] of [...this.images.entries()]) {
      if (puzzleCount <= GameApp.MAX_PUZZLE_IMAGE_CACHE) break
      if (!isPuzzleImagePath(k) || pinned.has(k)) continue
      this.images.delete(k)
      puzzleCount--
      try {
        img.onload = null
        img.onerror = null
        if (typeof img.src === 'string' && img.src) img.src = ''
      } catch { /* 忽略只读或模拟图片属性。 */ }
    }
  }
  private image(path: string) {
    const cached=this.images.get(path)
    if (cached) {
      this.touchImage(path, cached)
      return Promise.resolve(cached)
    }
    let request=this.loading.get(path)
    if (!request) {
      request=this.platform.loadImage(path).then(
        image=>{
          this.loading.delete(path)
          this.failedAt.delete(path)
          this.autoRetried.delete(path)
          this.touchImage(path, image)
          if (isPuzzleImagePath(path)) this.evictPuzzleImagesIfNeeded()
          return image
        },
        err=>{
          this.loading.delete(path)
          this.failedAt.set(path, Date.now())
          throw err
        }
      )
      this.loading.set(path,request)
    }
    return request
  }
  private imageWithRetry(path: string, retries = 1): Promise<HTMLImageElement> {
    return this.image(path).catch(err => {
      if (retries > 0) return this.imageWithRetry(path, retries - 1)
      throw err
    })
  }
  private preloadCatSprites() {
    for (const b of breeds) {
      const path = catSpritePath(b.id)
      const cached = this.images.get(path)
      if (cached) { setCatSprite(b.id, cached) }
      else {
        void this.image(path).then(img => {
          setCatSprite(b.id, img)
          this.repaint()
        }).catch(() => { /* 精灵图缺席时自动使用矢量兜底绘制。 */ })
      }
      const animPath = catAnimSpritePath(b.id)
      const cachedAnim = this.images.get(animPath)
      if (cachedAnim) { setCatAnimSprite(b.id, cachedAnim) }
      else {
        void this.image(animPath).then(img => {
          setCatAnimSprite(b.id, img)
          this.repaint()
        }).catch(() => { /* 分包动画图集缺席时自动回退到主包 4×3 精灵图。 */ })
      }
    }
    const coreLoads: Array<Promise<unknown>> = []
    for (const asset of TREEHOUSE_ASSETS) {
      const cached = this.images.get(asset.path)
      if (cached) { setTreehouseAsset(asset.id, cached); continue }
      const p = this.image(asset.path).then(img => {
        setTreehouseAsset(asset.id, img)
        this.repaint()
      }).catch(() => { /* 树屋图缺席时自动使用柔和绘本兜底。 */ })
      if (asset.id === 'house-bg') coreLoads.push(p)
    }
    for (const atlas of FURNITURE_ATLAS_ASSETS) {
      const cachedAtlas = this.images.get(atlas.path)
      if (cachedAtlas) {
        setFurnitureAtlas(cachedAtlas, atlas.id)
      } else {
        const p = this.image(atlas.path).then(img => {
          setFurnitureAtlas(img, atlas.id)
          this.repaint()
        }).catch(() => { /* 家具图集缺席时自动使用矢量兜底绘制。 */ })
        coreLoads.push(p)
      }
    }
    if (coreLoads.length === 0) {
      this.catHomeCoreReady = true
      this.catHomeRetryCount = 0
      if (this.catHomeRetryTimer !== undefined) {
        clearTimeout(this.catHomeRetryTimer)
        this.catHomeRetryTimer = undefined
      }
      if (this.home) this.home.catHomeLoading = false
    } else if (!this.catHomeCorePending) {
      if (this.home) this.home.catHomeLoading = true
      this.catHomeCorePending = Promise.all(coreLoads).then(() => {
        this.catHomeCoreReady = Boolean(
          getTreehouseAsset('house-bg') && [0, 1, 2, 3].every(f => hasFurnitureAtlas(f))
        )
        this.catHomeCorePending = undefined
        if (this.catHomeCoreReady) {
          this.catHomeRetryCount = 0
        } else if (this.home && this.catHomeRetryCount < 3 && this.catHomeRetryTimer === undefined) {
          // 弱网下首次分包超时/失败时自动退避重试，避免猫屋永久停留在兜底平面图。
          this.catHomeRetryCount++
          this.catHomeRetryTimer = setTimeout(() => {
            this.catHomeRetryTimer = undefined
            if (this.home && !this.catHomeCoreReady) this.preloadCatSprites()
          }, 2500)
        }
        if (this.home) {
          this.home.catHomeLoading = false
          this.repaint()
        }
      })
    }
    for (const isoAtlas of ISO_FURNITURE_ATLAS_ASSETS) {
      const cachedIso = this.images.get(isoAtlas.path)
      if (cachedIso) {
        setIsoFurnitureAtlas(cachedIso, isoAtlas.id)
      } else {
        void this.image(isoAtlas.path).then(img => {
          setIsoFurnitureAtlas(img, isoAtlas.id)
          this.repaint()
        }).catch(() => { /* 同光源分层家具图集缺席时自动回退标准家具图集。 */ })
      }
    }
    for (const watlas of WEARABLE_ATLAS_ASSETS) {
      const cachedW = this.images.get(watlas.path)
      if (cachedW) {
        setWearableAtlas(cachedW, watlas.id)
      } else {
        void this.image(watlas.path).then(img => {
          setWearableAtlas(img, watlas.id)
          this.repaint()
        }).catch(() => { /* 水彩穿搭图集缺席时自动使用矢量兜底绘制。 */ })
      }
    }
    for (const iatlas of ITEM_ATLAS_ASSETS) {
      const cachedI = this.images.get(iatlas.path)
      if (cachedI) {
        setItemAtlas(cachedI, iatlas.id)
      } else {
        void this.image(iatlas.path).then(img => {
          setItemAtlas(img, iatlas.id)
          this.repaint()
        }).catch(() => { /* 水彩零食/玩具图集缺席时自动使用矢量兜底绘制。 */ })
      }
    }
    this.ensureEquippedOutfitSkins()
  }
  private loadOutfitSkin(skin: CatOutfitSkinSpec) {
    const cachedSkin = this.images.get(skin.path)
    if (cachedSkin) {
      setCatOutfitSkin(skin.id, cachedSkin)
      return
    }
    if (getCatOutfitSkin(skin.id)) return
    // 加载期间立即标记为 loading，渲染层不再降级绘制旧版贴纸，避免切换一体皮肤时闪现旧图。
    markCatOutfitSkinLoading(skin.id)
    void this.image(skin.path).then(img => {
      setCatOutfitSkin(skin.id, img)
      this.repaint()
    }).catch(() => {
      markCatOutfitSkinFailed(skin.id)
      this.repaint()
    })
  }
  /** 预加载指定品种的全部 5 套整猫一体皮肤（打开穿搭页时后台预热，点击切换零等待零闪图）。 */
  private preloadOutfitSkinsForBreed(breed: Breed) {
    for (const skin of CAT_OUTFIT_SKINS) {
      if (skin.breed === breed) this.loadOutfitSkin(skin)
    }
  }
  /** 购买整猫一体皮肤后立即预热对应图集，第二次点击穿戴即可无缝呈现。 */
  private preloadOutfitSkinForItem(breed: Breed, itemName: string) {
    const skin = CAT_OUTFIT_SKINS.find(s => s.breed === breed && s.itemName === itemName)
    if (skin) this.loadOutfitSkin(skin)
  }
  /** 按需预加载已穿戴的一体皮肤，并为当前猫咪预热已拥有的一体皮肤，避免切换时旧贴图闪现。 */
  private ensureEquippedOutfitSkins() {
    const active = currentCat(this.save)
    for (const c of this.save.cats) {
      for (const skin of CAT_OUTFIT_SKINS) {
        if (skin.breed !== c.breed) continue
        const isEquipped = c.equipped[skin.slot] === skin.itemName
        const isOwnedForActive = active?.id === c.id && (this.save.inventory[skin.itemName] ?? 0) > 0
        if (!isEquipped && !isOwnedForActive) continue
        this.loadOutfitSkin(skin)
      }
    }
  }
  private async syncRemoteLevels(force = false) {
    if (!this.platform.fetchJson) return
    const now = Date.now()
    if (!force && now - this.lastRemoteLevelSyncAt < GameApp.REMOTE_LEVEL_SYNC_INTERVAL_MS) return
    this.lastRemoteLevelSyncAt = now
    try {
      const prevTotal = levels.length
      const raw = await this.platform.fetchJson(REMOTE_LEVELS_MANIFEST_PATH)
      const res = applyRemoteLevelsManifest(raw)
      if (!res.applied) return
      if (Object.keys(res.assetHashes).length > 0) {
        this.platform.mergeAssetHashes?.(res.assetHashes)
      }
      try { this.platform.write(REMOTE_LEVELS_CACHE_KEY, JSON.stringify(raw)) } catch { /* 忽略存储满错误。 */ }
      // 若老玩家此前已通完旧满关，热更追加新关后自动推进解锁线至新首关（如 201 关）。
      if (res.total > prevTotal && this.save.completedLevels.includes(prevTotal) && this.save.unlockedLevel <= prevTotal) {
        this.save.unlockedLevel = prevTotal + 1
        this.persist()
      }
      this.map.refreshLevels()
      if (!this.scene && !this.home) this.loadPage(true)
      this.fullPaint = true
      this.repaint()
    } catch (err) {
      // 离线或域名未入白名单时静默降级至本地缓存/内置关卡，同时保留控制台日志方便真机排查。
      if (typeof console !== 'undefined' && typeof console.warn === 'function') {
        console.warn('[pinhaomao] syncRemoteLevels skipped:', err)
      }
    }
  }
  private loadPage(includeLookahead = true) {
    const now = Date.now()
    this.lastScrollLoadAt = now
    for (const uiPath of [HOME_BG_IMAGE, HOME_BOTTOM_ICONS_IMAGE, POPUP_ART_IMAGE, TIMEOUT_CAT_IMAGE, ...HOME_CAT_IMAGES]) {
      if (!this.images.has(uiPath) && !this.isCoolingDown(uiPath, now)) {
        void this.image(uiPath).then(img => {
          // 首帧可能已打开弹窗，注入后立即刷新，复用主页图片缓存。
          if (uiPath === POPUP_ART_IMAGE) {
            setPopupArtAtlas(img)
            this.map.refreshPopupAssets()
          } else if (uiPath === TIMEOUT_CAT_IMAGE) {
            setTimeoutCatSprite(img)
          }
          this.repaint()
        }).catch(()=>{
          // 首页及弹窗贴图加载失败时保留矢量绘制，不阻塞游戏。
        })
      }
    }
    const visible = this.map.visibleLevels
    const keepQueue = new Set<string>()
    const visibleCards: string[] = []
    for (const level of visible) {
      const cardPath = levelCardImage(level)
      keepQueue.add(cardPath)
      const cachedHd = this.images.get(level.image)
      if (cachedHd) {
        this.touchImage(level.image, cachedHd)
        continue
      }
      const cachedCard = this.images.get(cardPath)
      if (cachedCard) {
        this.touchImage(cardPath, cachedCard)
        continue
      }
      if (this.isCoolingDown(cardPath, now)) continue
      if (isLocalPuzzleImage(cardPath)) {
        // 图片编号 1–10 位于主包本地，零延迟直出 1080×1920 超清原画（按画作路径判定而非地图关号）。
        void this.image(cardPath).then(()=>this.repaint()).catch(()=>{
          // 单次失败保留纸底，冷却后滑回或进关自动重试。
        })
      } else {
        visibleCards.push(cardPath)
      }
    }
    const lookaheadCards: string[] = []
    if (includeLookahead) {
      for (const level of this.map.lookaheadLevels(2, this.mapScrollDir)) {
        const cardPath = levelCardImage(level)
        if (isLocalPuzzleImage(cardPath)) continue
        keepQueue.add(cardPath)
        if (this.images.has(level.image) || this.images.has(cardPath)) continue
        if (this.isCoolingDown(cardPath, now)) continue
        lookaheadCards.push(cardPath)
      }
    }
    // 首页地图停稳时顺带静默预热「当前最高解锁关」1080×1920 原画，点进当前关 0 秒直开；
    // 其余卡片全部走 CDN 轻量 3× 卡图（约 48 KB）6 路并发秒拉且常驻内存，上下滑屏零闪烁。
    if (includeLookahead && this.map.section === 'map') {
      const lv = levels[this.save.unlockedLevel - 1]
      if (lv && !isLocalPuzzleImage(lv.image)) {
        keepQueue.add(lv.image)
        const cached = this.images.get(lv.image)
        if (cached) {
          this.touchImage(lv.image, cached)
        } else if (!this.isCoolingDown(lv.image, now)) {
          void this.image(lv.image).then(()=>this.repaint()).catch(()=>{ /* 进关时最高优先级直拉并自动重试。 */ })
        }
      }
    }
    this.pruneHdPrewarmQueue(keepQueue)
    if (visibleCards.length) this.enqueueHdPrewarm(visibleCards, true)
    if (lookaheadCards.length) this.enqueueHdPrewarm(lookaheadCards, false)
  }
  private pruneHdPrewarmQueue(keep: ReadonlySet<string>) {
    for (let i = this.hdPrewarmQueue.length - 1; i >= 0; i--) {
      const p = this.hdPrewarmQueue[i]
      if (!keep.has(p) || this.images.has(p) || this.loading.has(p)) {
        this.hdPrewarmQueue.splice(i, 1)
      }
    }
  }
  private enqueueHdPrewarm(paths: string[], prioritize = false) {
    const now = Date.now()
    if (prioritize) {
      for (let i = paths.length - 1; i >= 0; i--) {
        const p = paths[i]
        if (this.images.has(p) || this.loading.has(p) || this.isCoolingDown(p, now)) continue
        const idx = this.hdPrewarmQueue.indexOf(p)
        if (idx >= 0) this.hdPrewarmQueue.splice(idx, 1)
        this.hdPrewarmQueue.unshift(p)
      }
    } else {
      for (const p of paths) {
        if (this.images.has(p) || this.loading.has(p) || this.isCoolingDown(p, now) || this.hdPrewarmQueue.includes(p)) continue
        this.hdPrewarmQueue.push(p)
      }
    }
    if (this.hdPrewarmQueue.length > GameApp.MAX_HD_PREWARM_QUEUE) {
      this.hdPrewarmQueue.length = GameApp.MAX_HD_PREWARM_QUEUE
    }
    this.pumpHdPrewarm()
  }
  private pumpHdPrewarm() {
    while (this.hdPrewarmInFlight < GameApp.MAX_HD_PREWARM_CONCURRENCY && this.hdPrewarmQueue.length > 0) {
      const next = this.hdPrewarmQueue.shift()!
      if (this.images.has(next) || this.loading.has(next)) continue
      this.hdPrewarmInFlight++
      void this.image(next).then(() => {
        if (!this.scene && !this.home) {
          this.fullPaint = true
          this.repaint()
        }
      }).catch(() => {}).finally(() => {
        this.hdPrewarmInFlight--
        this.pumpHdPrewarm()
      })
    }
  }
  private get hasActivePuzzle() { return !!this.scene && this.scene.winTime===undefined }
  private pausePuzzleClock() {
    this.clockAt=undefined
    this.cancelPeekHold()
    this.scene?.cancelGesture()
  }
  private cancelPeekHold() {
    if (this.peekHold) {
      clearTimeout(this.peekHold.timer)
      this.peekHold = undefined
    }
    if (this.scene?.peekOriginal) {
      this.scene.peekOriginal = false
      this.fullPaint = true
    }
  }
  private goMap(id=this.save.unlockedLevel) {
    this.cancelPeekHold()
    this.touches.clear()
    this.pinch=undefined
    this.clockAt=undefined
    this.home=undefined
    this.scene=undefined
    this.mapDrag=undefined
    this.map.close()
    this.map.artwork=undefined
    this.map.artworkFailed=false
    this.map.section='map'
    this.syncViewport()
    this.map.locate(id,this.height)
    this.loadPage()
  }
  private loadArtwork(level: Level) {
    this.map.artworkFailed = false
    this.failedAt.delete(level.image)
    const cached = this.images.get(level.image)
    if (cached) {
      this.touchImage(level.image, cached)
      return
    }
    void this.imageWithRetry(level.image, 1).then(() => {
      if (this.map.artwork?.id === level.id) {
        this.map.artworkFailed = false
        this.fullPaint = true
        this.repaint()
      } else if (!this.scene && !this.home) {
        this.fullPaint = true
        this.repaint()
      }
    }).catch(() => {
      if (this.map.artwork?.id === level.id) {
        this.map.artworkFailed = true
        this.fullPaint = true
        this.repaint()
      }
    })
  }
  private load(scene: PuzzleScene) {
    scene.imageFailed = false
    const hdPath = scene.level.image
    this.failedAt.delete(hdPath)
    const cachedHd = this.images.get(hdPath)
    if (cachedHd) {
      this.touchImage(hdPath, cachedHd)
      scene.image = cachedHd
      this.prewarmFollowingLevels(scene.level.id)
      return
    }
    // 若首页常驻内存里已有该关 3× 精准卡图，先 0ms 直接铺满棋盘可玩（彻底消除「正在展开插画…」等待感），
    // 同时后台最高优先级静默拉取 1080×1920 Q92 原画，就绪后无缝替换提升锐度。
    const cardPath = levelCardImage(scene.level)
    const cachedCard = cardPath !== hdPath ? this.images.get(cardPath) : undefined
    if (cachedCard) {
      this.touchImage(cardPath, cachedCard)
      scene.image = cachedCard
    }
    void this.imageWithRetry(hdPath, 1).then(image => {
      // 快速切换时只把图片交给发起请求的场景，迟到的旧图不会覆盖当前关卡。
      scene.image = image
      scene.imageFailed = false
      if (this.scene === scene) this.prewarmFollowingLevels(scene.level.id)
    }).catch(() => {
      // 若已用精准卡图秒开，高清单次失败不中断游玩；仅冷启完全无图时置 imageFailed 供点击重试。
      if (!scene.image) scene.imageFailed = true
    }).finally(() => {
      if (this.scene === scene || (!this.scene && !this.home)) {
        this.fullPaint = true
        this.repaint()
      }
    })
  }
  /** 当前关高清图就绪后，趁玩家拼图期间后台静默预热下 2 关 CDN 高清原画，点「下一关」0 秒直出超清。 */
  private prewarmFollowingLevels(currentId: number) {
    const nextPaths: string[] = []
    for (const id of [currentId + 1, currentId + 2]) {
      const lv = levels[id - 1]
      if (lv && !isLocalPuzzleImage(lv.image) && !this.images.has(lv.image)) nextPaths.push(lv.image)
    }
    if (nextPaths.length) this.enqueueHdPrewarm(nextPaths)
  }
  private enter(id: number) {
    this.updateSave(syncStamina(this.save,Date.now()))
    if (this.save.stamina.hearts===0) {
      // 保留来源页和目标关，关掉补给窗仍可从超时页续时。
      this.map.pendingLevel=id
      this.map.open('stamina')
      return
    }
    this.map.close()
    this.clockAt=undefined
    this.scene = new PuzzleScene(levels[id-1], this.save)
    this.syncViewport(true)
    this.load(this.scene)
  }
  private get usesCompactTop() {
    // 拼图页与首页地图顶部右侧均留白避让抖音胶囊，起点贴近 safeTop + 6px 消除手机顶部过大空白；
    // 居中弹窗（七日签到/福利礼包/解锁全部/体力/设置等）远离顶部胶囊，保持顶部锚点稳定不跳动；
    // 图鉴页（全宽标签/原图顶栏）、猫窝（右上静音钮）与领养全屏页仍使用胶囊下方安全区。
    if (this.home || this.adoption) return false
    if (this.scene) return true
    return !this.map.artwork && this.map.section === 'map'
  }
  private mapNeedsLoad = false
  private get canDragMap() {
    return !this.scene && !this.home && !this.adoption && !this.map.panel && !this.map.artwork && !this.busy && this.map.section === 'map'
  }
  private get canSwipeAlbum() {
    return !this.scene && !this.home && !this.adoption && !this.map.panel && !this.map.artwork && !this.busy && this.map.section === 'album' && !this.map.cats
  }
  private get canDragHomeOverview() {
    return !!this.home && !this.adoption && !this.busy && this.home.viewMode==='overview' && !this.home.backpackOpen && !this.home.guideStep && this.home.maxOverviewScroll(this.height)>0
  }
  private get canDragBackpack() {
    return !!this.home && !this.adoption && !this.busy && this.home.backpackOpen && !this.home.guideStep && this.home.maxBackpackScroll(this.height)>0
  }
  private get canDragQuickTray() {
    return !!this.home && !this.adoption && !this.busy && this.home.quickTrayOpen && !this.home.guideStep && this.home.maxQuickTrayScroll(this.height)>0
  }
  private get canDragFloorRoom() {
    return !!this.home && !this.adoption && !this.busy && this.home.viewMode==='floor' && !this.home.guideStep && this.home.maxRoomScrollX(this.height)>0
  }
  private toLogical(x: number, y: number): Point {
    return { x: (x - this.left) / this.scale, y: (y - this.top) / this.scale }
  }
  private syncViewport(forceLayout = false) {
    const s = this.screen
    const top = this.usesCompactTop && typeof s.safeTop === 'number'
      ? Math.max(0, Math.min(s.top, s.safeTop + 6))
      : s.top
    // 竖屏尽量铺满安全区；桌面横屏将完整竖版画框居中，避免把插画取景压成横幅。
    const w = s.right - s.left, h = s.bottom - top
    const scale = Math.min(w / 390, h / (w >= h ? 844 : 600))
    const left = s.left + (w - 390 * scale) / 2
    const height = h / scale
    const changed = left !== this.left || top !== this.top || scale !== this.scale || height !== this.height
    this.left = left
    this.top = top
    this.scale = scale
    this.height = height
    this.map.setViewport(height)
    this.map.setRenderDpr(s.dpr * scale)
    if (this.scene && (forceLayout || changed || this.scene.height !== height)) {
      this.scene.layout(height)
    }
    if (changed || forceLayout) {
      this.fullPaint = true
      // 包括首次布局：拿到真实安全区后再请求可见关卡原画，避免预加载默认大屏的额外关卡。
      if (!this.scene) this.loadPage()
    }
  }
  private resize() {
    const s=this.screen=this.platform.screen()
    this.platform.canvas.width=Math.round(s.width*s.dpr)
    this.platform.canvas.height=Math.round(s.height*s.dpr)
    this.syncViewport(true)
    this.popup.press(undefined, Date.now())
    // 尺寸改变后旧指针坐标失效，放弃手势，保留原有棋盘位置。
    this.pointer=undefined
    this.pressed=undefined
    this.mapDrag=undefined
    this.touches.clear()
    this.pinch=undefined
    this.cancelPeekHold()
    this.repaint()
  }
  private persist() { this.platform.write(saveKey,JSON.stringify(this.save)) }
  private finishPuzzleGuide() {
    if (this.scene?.level.id!==1 || this.save.tutorials.puzzleDone) return
    this.save.tutorials.puzzleDone=true
    this.persist()
  }
  private syncAudio() {
    this.save.muted = this.save.musicMuted && this.save.sfxMuted
    this.platform.setMuted(this.save.muted)
    this.platform.setAudioMuted?.(this.save.musicMuted, this.save.sfxMuted)
  }
  private sound(name: Sound, pitchScale?: number) {
    if (this.save.sfxMuted) return
    if (pitchScale !== undefined && pitchScale !== 1) this.platform.play(name, pitchScale)
    else this.platform.play(name)
  }
  private tick(now: number) {
    const s=this.scene
    // 保存有效游戏时间的毫秒零头；广告、弹窗、后台没有帧也不会在恢复时补扣。
    this.updateSave(syncStamina(this.save,now))
    if (!s || this.map.panel || this.hidden || this.busy || this.home || this.adoption || s.modal ||
        s.peekOriginal || s.winTime!==undefined || !s.image || s.showDragGuide || s.engine.steps===0) {
      this.clockAt=undefined
      return
    }
    const elapsed=Math.max(0,now-(this.clockAt??now))
    this.clockAt=now
    s.remainingMs=Math.max(0,s.remainingMs-elapsed)
    if (s.remainingMs===0) {
      s.cancelGesture()
      s.modal='timeout'
      // 先切入超时态再结算，后续帧、迟到的松手事件都不能重复扣血。
      const heartsBefore=this.save.stamina.hearts
      const loss=consumeHeart(this.save,now)
      this.updateSave(loss.save)
      s.timeoutOpenedAt=now
      s.timeoutHeartsBefore=heartsBefore
      s.timeoutHeartsAfter=this.save.stamina.hearts
      s.timeoutHeartBroken=loss.consumed
      s.timeoutLoss=loss.consumed?'挑战失败，扣除 1 颗爱心':'挑战失败，爱心已用完'
      s.rewardNote=''
      this.clockAt=undefined
      this.pressed=undefined
      this.pointer=undefined
      this.fullPaint=true
    }
  }
  private haptic(style: VibrateStyle = 'light') { this.platform.vibrate(style) }
  private repaint(ambient = false) {
    if (this.hidden) return
    // 输入与异步结果可接管已排队的环境帧，下沉、拖拽和松手无需等待呼吸动画。
    if (!ambient) this.fullPaint=true
    if (this.requested) return
    this.syncViewport()
    this.tick(Date.now())
    this.requested=true
    this.platform.frame(()=>{
      this.requested=false
      const now=Date.now(), s=this.scene, c=this.ctx
      if (this.hidden) return
      this.syncViewport()
      this.tick(now)
      const full=this.fullPaint
      if (!full && now-this.lastPaint<80) { this.repaint(true); return }
      this.fullPaint=false
      this.lastPaint=now
      const {width,height,dpr}=this.screen
      const bounds={x:-this.left/this.scale,y:-this.top/this.scale,w:width/this.scale,h:height/this.scale}
      c.setTransform(dpr*this.scale,0,0,dpr*this.scale,dpr*this.left,dpr*this.top)
      enableCrispSampling(c)
      if (this.adoption || this.home || this.map.panel || this.popup.visible || !s) {
        const onMapView = !this.home && !s && !this.adoption && !this.map.panel && this.map.section === 'map'
        const mapAnimating = onMapView && this.map.stepScroll(now,this.height)
        const homeScrolling = !!this.home && !this.adoption && this.home.stepScroll(now,this.height)
        // 高速飞滑时仅拉当前可视卡图避免拥堵；中低速滑屏按 120ms 节流边滑边预拉前方 2 屏卡图，停稳瞬间必补载。
        if (mapAnimating) this.mapNeedsLoad = true
        const scrollSettled = !mapAnimating || !this.map.isScrolling
        const vel = Math.abs(this.map.scrollVelocity)
        if (this.mapNeedsLoad && onMapView && scrollSettled) {
          this.mapNeedsLoad = false
          this.loadPage(true)
        } else if (this.mapNeedsLoad && onMapView && vel <= 1400 && now - this.lastScrollLoadAt >= GameApp.SCROLL_LOAD_INTERVAL_MS) {
          this.mapNeedsLoad = false
          this.loadPage(vel <= 900)
        } else if (onMapView && scrollSettled && this.failedAt.size > 0) {
          // 停留在当前屏超过冷却时间后，为此前短暂抖动失败的可见卡片自动补试一次。
          let needRetry = false
          for (const lv of this.map.visibleLevels) {
            const cardPath = levelCardImage(lv)
            const at = this.failedAt.get(cardPath)
            if (at !== undefined && now - at >= GameApp.FAILED_RETRY_COOLDOWN_MS && !this.autoRetried.has(cardPath)) {
              this.autoRetried.add(cardPath)
              needRetry = true
            }
          }
          if (needRetry) this.loadPage(true)
        }
        // 进退场时必须先还原底图，否则半透明遮罩会在上一帧上不断叠深。
        if (this.home) this.home.draw(c,this.height,bounds,now,this.pressed)
        else if (s) s.draw(c,now,undefined,bounds)
        else this.map.draw(c,this.height,bounds,now,this.images)
        const modal = this.adoption, panel = this.map.panel
        if (modal) {
          this.popup.draw(c,bounds,this.height,now,'adoption',(ctx,frame) => modal.draw(ctx,this.height,now,frame))
        } else if (panel === 'settings' || panel === 'notice') {
          // 设置和提示信不参与五个活动弹窗的转场，沿用原遮罩和即时响应。
          this.popup.clear()
          c.fillStyle = 'rgba(76,56,88,.54)'
          c.fillRect(bounds.x,bounds.y,bounds.w,bounds.h)
          this.map.drawPanel(c,this.height,now,this.popup.frame(now),panel)
        } else if (panel) {
          this.popup.draw(c,bounds,this.height,now,panel,(ctx,frame) => this.map.drawPanel(ctx,this.height,now,frame,panel))
        } else if (this.popup.visible) {
          this.popup.draw(c,bounds,this.height,now)
        }
        const flying = !this.home && !s && this.map.drawReward(c,this.height,now)
        const liveMap = !this.home && !s && !modal && !panel && this.map.section === 'map'
        // 短动效逐帧绘制；稳定后回到环境帧。退场落定后立即归还拼图的动画调度。
        const active = flying || this.popup.animating(now) || (!!s && !modal && !panel)
        this.repaint(!active && !mapAnimating && !homeScrolling && !liveMap && (!this.home || !!modal))
        return
      }
      if (s.winTime!==undefined && !s.modal && now-s.winTime>=WIN_CELEBRATION_MS) {
        s.modal='reward'
        s.rewardOpenedAt=now
      }
      s.draw(c,now,this.pressed,bounds,!full)
      // 结算烟花持续更新，静止棋盘只刷顶栏猫咪和倒计时。
      if (s.animating(now)) this.repaint()
      else if (!s.modal) this.repaint(true)
    })
  }
  private actionAt(p: Point, now: number) {
    // 即使点在弹窗空白处也由顶层消费，不向下触发购买或棋盘交换。
    if (this.busy) return
    if (this.adoption) return this.adoption.actionAt(p,this.height)
    if (this.home) return this.home.actionAt(p,this.height,now)
    if (this.map.panel || !this.scene) return this.map.actionAt(p,this.height,now)
    return this.scene.actionAt(p)
  }
  private input(e: Input) {
    if (this.hidden) return
    const now=Date.now()
    // 猫窝与首页地图内高频 touchmove 无需反复重算视口与体力计时器，显著降低手机端滑屏与双指缩放延迟。
    if (!((this.home || !this.scene) && e.kind==='move')) {
      this.syncViewport()
      this.tick(now)
    }
    const p=this.toLogical(e.x,e.y)
    const s=this.scene
    const canPinchFloor = false
    if (e.kind==='down') {
      if (!this.audioUnlocked) {
        this.audioUnlocked = true
        this.syncAudio()
        this.platform.unlockAudio()
      }
      if (canPinchFloor) {
        this.touches.set(e.id,{x:e.x,y:e.y})
        // 双指同时落屏进入镜头缩放模式（自动中断单指滑屏，绝不误触）
        if (this.touches.size===2 && this.home) {
          this.cancelPeekHold()
          this.mapDrag=undefined
          this.pressed=undefined
          const [t1,t2]=[...this.touches.values()]
          this.pinch={startDist:Math.max(20,Math.hypot(t1.x-t2.x,t1.y-t2.y)),startZoom:this.home.roomZoom}
          this.repaint()
          return
        }
      }
      if(this.pointer!==undefined) return
      this.refreshDay()
      this.pointer=e.id
      this.pressed=this.actionAt(p,now)
      if (this.adoption || this.map.panel) {
        // 解锁后的主按钮和右上角都执行关窗，按压反馈只落在实际触点一侧。
        const visual = this.pressed === 'panel-close' && p.y < this.height / 2 ? 'close-icon' : this.pressed
        this.popup.press(visual,now)
      }
      // 手指按下关卡卡片瞬间（down -> up 约 100~180ms）提前抢跑拉取 1080×1920 原画，抬手进关几乎无感升级。
      if (!this.scene && !this.home && !this.adoption && !this.map.panel && this.pressed?.startsWith('level-')) {
        const lid = Number(this.pressed.slice(6))
        const lv = levels[lid - 1]
        if (lv && !isLocalPuzzleImage(lv.image) && !this.images.has(lv.image) && !this.isCoolingDown(lv.image, now)) {
          void this.image(lv.image).then(() => {
            if (this.scene?.level.id === lid) {
              this.scene.image = this.images.get(lv.image)
              this.scene.imageFailed = false
              this.fullPaint = true
              this.repaint()
            }
          }).catch(() => {})
        }
      }
      this.mapDrag=undefined
      this.albumSwipe=undefined
      if (this.canDragMap && p.y>=MAP_VIEW_TOP && p.y<=this.height-MAP_NAV_H) {
        // 树枝猫爬架区域按下记录起点，移动 >= 8px 即切换为拖动滚动态并取消轻点进关。
        this.map.stopScroll()
        this.mapDrag={axis:'y',startX:e.x,startY:e.y,lastX:e.x,lastY:e.y,lastAt:now,velRefX:e.x,velRefY:e.y,velRefAt:now,moved:0,dragging:false,velocity:0}
      } else if (this.canSwipeAlbum && p.y>=ALBUM_VIEW_TOP && p.y<=this.height-MAP_NAV_H-56) {
        this.albumSwipe={startX:e.x,startY:e.y}
      } else if (this.canDragHomeOverview && this.home && p.y>=OVERVIEW_TOP && p.x<314) {
        this.home.stopScroll()
        this.mapDrag={axis:'y',startX:e.x,startY:e.y,lastX:e.x,lastY:e.y,lastAt:now,velRefX:e.x,velRefY:e.y,velRefAt:now,moved:0,dragging:false,velocity:0}
      } else if (this.canDragBackpack && this.home && inside(p, this.home.backpackGridRect(this.height))) {
        this.home.stopBackpackScroll()
        this.mapDrag={axis:'bp',startX:e.x,startY:e.y,lastX:e.x,lastY:e.y,lastAt:now,velRefX:e.x,velRefY:e.y,velRefAt:now,moved:0,dragging:false,velocity:0}
      } else if (this.canDragQuickTray && this.home && inside(p, this.home.quickTrayStripRect(this.height, now))) {
        this.home.stopQuickTrayScroll()
        this.mapDrag={axis:'qt',startX:e.x,startY:e.y,lastX:e.x,lastY:e.y,lastAt:now,velRefX:e.x,velRefY:e.y,velRefAt:now,moved:0,dragging:false,velocity:0}
      } else if (
        this.canDragFloorRoom && this.home && p.y>=(this.home.backpackOpen && this.home.panelMode==='decor' ? 48 : 88)
        && (!this.home.backpackOpen
          // 左右微环顾平移覆盖房间舞台，同时避让右侧领养/录屏按钮、左侧入口与底部托盘。
          ? (p.x<316 || p.y>175) && this.pressed!=='open-decor' && this.pressed!=='open-interact'
            && (!this.home.quickTrayOpen
              || (!inside(p, this.home.quickTrayRect(this.height, now)) && !inside(p, this.home.quickTrayCloseRect(this.home.quickTrayRect(this.height, now)))))
          : p.y<this.home.backpackTop(this.height) && !inside(p, this.home.backpackCloseRect(this.home.backpackRect(this.height))))
        && !this.pressed?.startsWith('room-zoom-')
        && !this.pressed?.startsWith('select-')
        && !this.pressed?.startsWith('quick-')
      ) {
        this.home.stopRoomScroll()
        this.mapDrag={axis:'x',startX:e.x,startY:e.y,lastX:e.x,lastY:e.y,lastAt:now,velRefX:e.x,velRefY:e.y,velRefAt:now,moved:0,dragging:false,velocity:0}
      } else if(s && !this.map.panel && !this.busy && !this.home && !this.adoption && !s.modal && s.winTime===undefined) {
        if (this.pressed==='original' && s.image) {
          const pointerId=e.id
          const timer=setTimeout(()=>{
            if (this.hidden || this.pointer!==pointerId || this.peekHold?.pointerId!==pointerId || !this.scene || this.scene.modal || !this.scene.image) return
            this.peekHold=undefined
            this.scene.peekOriginal=true
            this.scene.peekSince=Date.now()
            this.haptic('light')
            this.repaint()
          },150)
          this.peekHold={pointerId,timer}
        } else if (!this.pressed) {
          s.press(p,now)
        }
      }
    } else {
      if (e.kind==='move' && this.touches.has(e.id)) {
        this.touches.set(e.id,{x:e.x,y:e.y})
      } else if (e.kind==='up' || e.kind==='cancel') {
        this.touches.delete(e.id)
      }
      if (this.pinch && this.home) {
        if (e.kind==='move' && this.touches.size>=2) {
          const [t1,t2]=[...this.touches.values()]
          const dist=Math.max(20,Math.hypot(t1.x-t2.x,t1.y-t2.y))
          const mid=this.toLogical((t1.x+t2.x)/2,(t1.y+t2.y)/2)
          this.home.setRoomZoom(this.pinch.startZoom*(dist/this.pinch.startDist),this.height,mid.x,mid.y)
          this.repaint()
          return
        }
        if (this.touches.size<2) {
          this.pinch=undefined
          this.pointer=undefined
          this.pressed=undefined
          this.mapDrag=undefined
          this.repaint()
          return
        }
        return
      }
      // 第二根手指或系统取消事件不会代替主指针提交交换。
      if (e.id!==this.pointer) return
      const md=this.mapDrag
      if (md && (this.canDragMap || this.canDragHomeOverview || this.canDragFloorRoom || this.canDragBackpack || this.canDragQuickTray) && e.kind!=='cancel') {
        // 用宿主触点的像素累计路径，折返也算拖动；只有滚动位移和速度需要换算成画布坐标。
        md.moved+=Math.hypot(e.x-md.lastX,e.y-md.lastY)
        const isHoriz = md.axis==='x' || md.axis==='qt'
        const delta=isHoriz?-(e.x-md.lastX)/this.scale:md.axis==='bp'?-(e.y-md.lastY)/this.scale:(e.y-md.lastY)/this.scale
        const firstDelta=isHoriz?-(e.x-md.startX)/this.scale:md.axis==='bp'?-(e.y-md.startY)/this.scale:(e.y-md.startY)/this.scale
        const scroll=(d:number)=>{
          if (md.axis==='bp' && this.canDragBackpack && this.home) this.home.scrollBackpackBy(d,this.height)
          else if (md.axis==='qt' && this.canDragQuickTray && this.home) this.home.scrollQuickTrayBy(d,this.height)
          else if (md.axis==='x' && this.canDragFloorRoom && this.home) this.home.scrollRoomBy(d,this.height)
          else if (this.canDragHomeOverview && this.home) this.home.scrollBy(d,this.height)
          else {
            if (d !== 0) this.mapScrollDir = d > 0 ? 1 : -1
            this.map.scrollBy(d,this.height)
            // 拖动过程按 120ms 节流预拉轻量卡图，松手时立即补载。
            if (e.kind==='up') { this.mapNeedsLoad = false; this.loadPage(true) }
            else this.mapNeedsLoad = true
          }
        }
        // 轻抚猫咪允许小幅划动不误触滑屏，空地拖动 >= 8px 即水平平移环顾房间（绝不响应竖向 dy）。
        const threshold=md.axis==='x' && this.pressed?.startsWith('pet-')?32:8
        if (!md.dragging && md.moved>=threshold) {
          md.dragging=true
          this.pressed=undefined
          if (firstDelta!==0) scroll(firstDelta)
        } else if (md.dragging && delta!==0) {
          scroll(delta)
        }
        // 使用独立测速窗口（>= 12ms）累计位移，修复 120Hz 高刷屏相邻触点 6~8ms 导致惯性速度丢失的问题。
        const velDt=now-md.velRefAt
        if (velDt>=12) {
          const accDelta=isHoriz?-(e.x-md.velRefX)/this.scale:md.axis==='bp'?-(e.y-md.velRefY)/this.scale:(e.y-md.velRefY)/this.scale
          if (accDelta!==0) {
            const instVel=(accDelta/velDt)*1000
            md.velocity=md.velocity*.35+instVel*.65
          } else if (velDt>=75) {
            md.velocity=0
          }
          md.velRefX=e.x
          md.velRefY=e.y
          md.velRefAt=now
        }
        md.lastX=e.x
        md.lastY=e.y
        md.lastAt=now
      }
      if (this.peekHold && e.kind==='move' && this.actionAt(p,now)!=='original') {
        this.cancelPeekHold()
      }
      if (s && !this.map.panel && !this.home && !this.adoption && e.kind!=='cancel') {
        // 用屏幕像素判断轻点，绘图缩放或 DPR 不应改变手势手感。
        const held = s.drag
        s.moveFinger(p,now,6/this.scale)
        if (!held && s.drag) { this.finishPuzzleGuide(); this.haptic('light') }
      }
      if (e.kind==='up' || e.kind==='cancel') {
        this.popup.press(undefined,now)
        const wasPeeking = !!s?.peekOriginal
        this.cancelPeekHold()
        const draggedMap=!!md?.dragging
        if (draggedMap && e.kind==='up' && md && now-md.lastAt<120) {
          if (md.axis==='bp' && this.canDragBackpack && this.home) this.home.flingBackpack(md.velocity)
          else if (md.axis==='qt' && this.canDragQuickTray && this.home) this.home.flingQuickTray(md.velocity)
          else if (md.axis==='x' && this.canDragFloorRoom && this.home) this.home.flingRoom(md.velocity)
          else if (this.canDragHomeOverview && this.home) this.home.fling(md.velocity)
          else this.map.fling(md.velocity,now)
        }
        if (draggedMap && e.kind==='up' && !this.home && !s) {
          if (!this.map.isScrolling) {
            this.mapNeedsLoad = false
            this.loadPage()
          } else {
            this.mapNeedsLoad = true
          }
        }
        this.mapDrag=undefined
        let swipedAlbum = false
        if (this.albumSwipe && e.kind==='up' && this.canSwipeAlbum) {
          const dx = (e.x - this.albumSwipe.startX) / this.scale
          const dy = (e.y - this.albumSwipe.startY) / this.scale
          if (Math.abs(dx) >= 42 && Math.abs(dx) > Math.abs(dy) * 1.2) {
            swipedAlbum = true
            this.activateMap(dx < 0 ? 'page-next' : 'page-prev', now)
          }
        }
        this.albumSwipe=undefined
        const prevSelected = s?.selected
        const result = this.home || this.adoption || this.map.panel ? undefined : s?.release(e.kind==='cancel')
        if (result) this.finish(result,now)
        else if (!wasPeeking && !draggedMap && !swipedAlbum && e.kind==='up' && this.pressed && this.pressed===this.actionAt(p,now)) {
          this.activate(this.pressed)
        } else if (!this.home && !this.adoption && e.kind==='up' && s?.selected !== prevSelected) {
          this.finishPuzzleGuide()
          this.haptic('light')
        }
        this.pointer=undefined
        this.pressed=undefined
      }
    }
    this.repaint()
  }
  private finish(result: MoveResult, now: number, hint = false) {
    const s=this.scene
    if (!s) return
    s.animate(result,now)
    if (!result.moved) return
    this.finishPuzzleGuide()
    if (hint) this.sound('hint')
    if (result.newlyMergedEdges.length) {
      // 连续合体按自然上扬音阶逐步提亮音高，增强“越拼越爽”的解压正反馈（封顶 1.38 防刺耳）。
      const comboPitch = [1, 1, 1.07, 1.14, 1.22, 1.3, 1.38][Math.min(6, Math.max(0, s.combo))]
      this.sound('merge', comboPitch)
      if (!result.solved) this.haptic('light')
    } else if (!hint) {
      this.sound('drop')
      this.haptic('light')
    }
    if (result.solved) {
      s.startWin(now)
      this.recordCelebration()
      s.magnetAwarded=false
      s.prize=reward(this.save,s.level,levels.length,{
        onMagnet:count=>{s.magnetAwarded=count>0},
        onExtraSnack:name=>{s.extraSnack=name}
      })
      this.haptic('heavy')
      this.sound('win')
    }
    // 最后一次提示的扣减和首通奖励一次写入，同步保存两者。
    if (hint || result.solved) this.persist()
    this.logState(hint ? 'hint' : result.solved ? 'solved' : 'move')
  }
  private recordCelebration() {
    // 只截取亮相和结算短片；分享、离场和定时停止共用一次宿主停止回调。
    let autoPath: string | undefined
    const started=this.platform.startRecord(path=>{autoPath=path}).catch(()=>false)
    let stopped: Promise<string | undefined> | undefined
    const finish=()=>{
      stopped??=started.then(ok=>{
        if (!ok || autoPath) return autoPath
        return this.platform.stopRecord()
      }).catch(()=>undefined)
      return stopped
    }
    this.finishRecording=finish
    setTimeout(finish,5500)
  }
  private activate(action: string) {
    const s=this.scene, now=Date.now()
    if (s?.modal==='reward' && !this.home && !this.adoption && action!=='share') void this.finishRecording?.()
    if (action==='edit-name') {
      this.sound('click'); this.haptic('light')
      void this.editName()
      return
    }
    if (['watch','watch-magnet','extend','multi','share','shop-ad','heart-ad','entry-heart-ad','unlock-all-ad','adopt-ad','record'].includes(action)) {
      this.sound('click'); this.haptic('light')
      void this.growthAction(action)
      return
    }
    if (this.adoption) {
      const modal=this.adoption
      if (action==='dismiss') { this.clockAt=undefined; this.adoption=undefined; if (!this.scene && !this.home) this.loadPage(); this.sound('click'); this.haptic('light') }
      else if (action==='confirm' || action==='confirm-coins') {
        if (!this.completeAdoption(modal, now, action === 'confirm-coins' ? 'coins' : 'auto')) {
          this.sound('click'); this.haptic('light')
        }
      } else if (action==='adopt-coins-short') {
        modal.setNote('小鱼干不足，可继续闯关或看广告提前领养~', now)
        this.sound('click'); this.haptic('light')
      } else { modal.choose(action); this.sound('click'); this.haptic('light') }
      return
    }
    if (action==='adoption') { this.pausePuzzleClock(); this.preloadCatSprites(); this.adoption=new AdoptionModal(this.save); this.sound('click'); this.haptic('light'); return }
    if (action==='sound') {
      const next = !(this.save.musicMuted && this.save.sfxMuted)
      this.save.musicMuted = next
      this.save.sfxMuted = next
      this.syncAudio()
      this.persist()
      this.haptic('light')
      if (!this.save.sfxMuted) this.sound('click')
      return
    }
    if (action==='toggle-music') {
      this.save.musicMuted = !this.save.musicMuted
      this.syncAudio()
      this.persist()
      this.sound('click'); this.haptic('light')
      return
    }
    if (action==='toggle-sfx') {
      this.save.sfxMuted = !this.save.sfxMuted
      this.syncAudio()
      this.persist()
      this.haptic('light')
      if (!this.save.sfxMuted) this.sound('click')
      return
    }
    if (this.home) { this.activateHome(this.home,action,now); return }
    if (action==='home' || action.startsWith('breed-home-')) {
      this.pausePuzzleClock()
      const breed=action.slice('breed-home-'.length), cat=this.save.cats.find(c=>c.breed===breed)
      if (cat && selectCat(this.save,cat.id)) this.persist()
      if (action!=='home' && !cat && firstLevelCleared(this.save)) {
        this.preloadCatSprites()
        this.adoption=new AdoptionModal(this.save)
        this.adoption.choose('breed-'+breed)
      } else if (this.save.cats.length) {
        // 从拼图返回猫屋时也需要传入同一平台的离屏画布工厂。
        this.home=new CatHomeScene(this.save,now,this.hasActivePuzzle,this.platform.createCanvas?.bind(this.platform))
        this.catHomeRetryCount = 0
        this.home.catHomeLoading = !this.catHomeCoreReady
        this.preloadCatSprites()
      }
      else if (firstLevelCleared(this.save)) {
        this.preloadCatSprites()
        this.adoption=new AdoptionModal(this.save)
      }
      else this.map.open('notice','完成第 1 关拼图即可免费领养小猫！')
      this.sound('click'); this.haptic('light')
      return
    }
    if (action==='panel-close') { this.map.close(); if (!this.scene && !this.home) this.loadPage(); return }
    if (action==='pending-start' && this.map.pendingLevel) { this.enter(this.map.pendingLevel); return }
    if (!s) {
      this.activateMap(action,now)
      return
    }
    // 离盘或弹窗时丢弃旧锚点，避免下一次输入意外提交交换。
    s.selected=undefined
    switch(action) {
      case 'dismiss-hint-intro':
        this.save.tutorials.hintIntroDone=true
        s.modal=undefined
        this.persist(); this.sound('click'); this.haptic('light')
        break
      case 'reward-levels':
      case 'levels':
        this.goMap(action==='levels'?s.level.id:this.save.unlockedLevel)
        this.sound('click'); this.haptic('light')
        break
      case 'settings':
        this.pausePuzzleClock()
        s.modal='settings'
        this.sound('click'); this.haptic('light')
        break
      case 'settings-home':
        this.pausePuzzleClock()
        s.modal='quitConfirm'
        this.sound('click'); this.haptic('light')
        break
      case 'quit-cancel':
        this.clockAt=undefined
        s.modal=undefined
        this.sound('click'); this.haptic('light')
        break
      case 'quit-confirm': {
        this.updateSave(syncStamina(this.save,now))
        const loss=consumeHeart(this.save,now)
        this.updateSave(loss.save)
        this.goMap(s.level.id)
        this.sound('click'); this.haptic('medium')
        break
      }
      case 'settings-stamina':
        this.map.open('stamina')
        this.sound('click'); this.haptic('light')
        break
      case 'settings-restart': {
        this.updateSave(syncStamina(this.save,now))
        const loss=consumeHeart(this.save,now)
        if (!loss.consumed) {
          this.map.pendingLevel=s.level.id
          this.map.open('stamina')
          this.sound('click'); this.haptic('light')
          break
        }
        this.updateSave(loss.save)
        this.clockAt=undefined
        this.scene=new PuzzleScene(levels[s.level.id-1],this.save)
        this.syncViewport(true)
        this.load(this.scene)
        this.sound('click'); this.haptic('medium')
        break
      }
      case 'original':
        if (s.image) { s.modal='original'; this.sound('click'); this.haptic('light') }
        break
      case 'retry': this.sound('click'); this.haptic('light'); this.load(s); break
      case 'close': this.clockAt=undefined; s.modal=undefined; this.sound('click'); this.haptic('light'); break
      case 'restart': this.enter(s.level.id); this.sound('click'); this.haptic('light'); break
      case 'hint': {
        if (!s.image || s.sliding(now)) break
        if (!this.save.hintsLeft) { s.modal='ad'; this.sound('click'); this.haptic('light'); break }
        const result=s.engine.hint()
        if (result.moved) {
          this.save.hintsLeft--
          this.finish(result,now,true)
        }
        break
      }
      case 'magnet': {
        if (!s.image || s.sliding(now)) break
        if (!this.save.magnetsLeft) { s.modal='magnetAd'; this.sound('click'); this.haptic('light'); break }
        const result=s.engine.magnet()
        if (result.moved) {
          this.save.magnetsLeft--
          this.finish(result,now,true)
        }
        break
      }
      case 'next':
        this.sound('click'); this.haptic('light')
        if (s.level.id<levels.length) this.enter(s.level.id+1)
        else this.goMap()
        break
    }
  }
  private activateMap(action: string, now: number) {
    const map=this.map
    if (action.startsWith('pet-cat-')) {
      const idx=Number(action.slice(8))
      if (Number.isInteger(idx)) {
        map.petTreeCat(idx,now)
        this.sound('purr',0.95+(idx%5)*0.03)
        this.haptic('light')
      }
      return
    }
    this.sound('click'); this.haptic('light')
    if (action==='page-prev' || action==='page-next') map.turn(action==='page-next'?1:-1)
    else if (action==='page-prev-5' || action==='page-next-5') map.turn(action==='page-next-5'?5:-5)
    else if (action==='locate-current') map.scrollToLevel(this.save.unlockedLevel,this.height,now)
    else if (action==='album-filter-all' || action==='album-filter-collected') map.setAlbumFilter(action==='album-filter-collected')
    else if (action==='map' || action==='album') { map.section=action; this.syncViewport(true) }
    else if (action==='art-tab' || action==='cat-tab') map.setAlbumTab(action==='cat-tab')
    else if (action==='home-settings') map.open('settings')
    else if (action==='stamina' || action==='checkIn' || action==='welfare' || action==='unlockAll') map.open(action)
    else if (action==='claim-checkIn') {
      const coins = this.save.coins, hearts = this.save.stamina.hearts
      if (this.updateSave(claimCheckIn(this.save,now))) {
        this.sound('buy')
        // 只按本次真实到账的货币差额播放，猫条、提示及满血签到都不虚报。
        if (this.save.coins > coins) map.flyReward('fish', this.save.coins - coins, now)
        else if (this.save.stamina.hearts > hearts) map.flyReward('heart', this.save.stamina.hearts - hearts, now)
      }
    } else if (action==='art-close') { map.artwork=undefined; map.artworkFailed=false }
    else if (action==='art-retry') { if (map.artwork) this.loadArtwork(map.artwork); return }
    else {
      const level=levels.find(l=>action==='level-'+l.id || action==='art-'+l.id)
      if (!level) return
      if (action.startsWith('art-')) {
        if (this.save.completedLevels.includes(level.id)) {
          map.artwork=level
          this.loadArtwork(level)
        }
        else map.open('notice','完成本关即可收藏这幅画作')
      } else if (isLevelAccessible(this.save,level.id,now)) { this.enter(level.id); return }
      else map.open('notice','请先完成第 '+(level.id-1)+' 关')
    }
    this.loadPage()
  }
  private async editName() {
    const modal=this.adoption, home=this.home, cat=currentCat(this.save)
    const value=modal?.name ?? cat?.name
    if (this.busy || value===undefined) return
    // 键盘覆盖期间沿用宿主操作锁，阻止重复打开或切换到另一只猫。
    this.busy=true
    try {
      const raw=await this.platform.promptText({title:modal?'给小猫取名':'给小猫改名',value,maxLength:8})
      if (raw===undefined) return
      if (modal) modal.name=sanitizeCatName(raw) ?? modal.name
      else if (home && cat && renameCat(this.save,raw)) {
        this.persist()
        home.feedback={text:'已改名为 '+cat.name,since:Date.now()}
      }
    } catch { /* 宿主关闭或中断键盘时保留原名。 */ }
    finally { this.busy=false; this.repaint() }
  }
  private completeAdoption(modal: AdoptionModal, now: number, mode: 'auto' | 'free' | 'ad' | 'coins'): boolean {
    if (!adoptCat(this.save, modal.profile.id, modal.name, now, mode)) return false
    this.persist()
    this.sound('adopt'); this.haptic('heavy')
    this.pausePuzzleClock()
    // 复用平台离屏画布，仅在进入单层后缓存当前视角的墙面和地板。
    this.home ??= new CatHomeScene(this.save, now, this.hasActivePuzzle, this.platform.createCanvas?.bind(this.platform))
    this.home.catHomeLoading = !this.catHomeCoreReady
    this.preloadCatSprites()
    this.home.syncActiveFloor()
    this.home.feedback = { motion: 'adopt', since: now, text: modal.name + ' 到家啦！快去猫屋和它玩吧~', line: modal.profile.lines[0] }
    this.adoption = undefined
    return true
  }
  private async growthAction(action: string) {
    // 一次只等待一项宿主操作，快速连点无法开启第二次广告或分享。
    if (this.busy) return
    const scene=this.scene, home=this.home, adoption=this.adoption
    if (action==='extend' && (!scene || scene.modal!=='timeout' || !scene.canExtendByAd)) return
    this.busy=true
    const note=(text: string)=>{
      if (this.adoption) this.adoption.setNote(text)
      else if (home) home.feedback={text,since:Date.now()}
      else if (this.map.panel) this.map.message=text
      else if (scene) scene.rewardNote=text
    }
    try {
      if (action==='record' && home) {
        if (home.recordSince===undefined && !home.videoPath) {
          const ok=await this.platform.startRecord(path=>{
            home.recordSince=undefined
            home.videoPath=path
            note(path?'录制完成，点右上角分享':'录制中断，请重试')
            this.repaint()
          })
          if (ok) {
            home.recordSince=Date.now()
            note('开始录屏，再点按钮即可分享')
          } else note('当前无法录制，请稍后重试')
        } else {
          // 超时停止的录像也可以分享；缺失视频时走普通分享，取消后保留已有录像。
          if (home.recordSince!==undefined) home.videoPath=await this.platform.stopRecord()
          home.recordSince=undefined
          if (await this.share(note,home.videoPath)) home.videoPath=undefined
        }
      } else if (action==='share') {
        await this.share(note,await this.finishRecording?.())
      } else {
        if (action==='watch' && scene) scene.modal='watching'
        if (action==='watch-magnet' && scene) scene.modal='magnetWatching'
        const completed=await this.platform.rewardedVideo()
        if (action==='watch' && scene) {
          if (completed) { this.save.hintsLeft+=2; this.persist(); this.sound('hint') }
          scene.modal=completed?undefined:'ad'
        } else if (action==='watch-magnet' && scene) {
          if (completed) { this.save.magnetsLeft+=1; this.persist(); this.sound('hint') }
          scene.modal=completed?undefined:'magnetAd'
        } else if (action==='extend' && completed && scene?.modal==='timeout' && scene.canExtendByAd) {
          // 单局最多看广告续时 2 次，每次 +1 分钟；取消或异常不消耗续时次数。
          scene.extendAdsUsed++
          scene.remainingMs=EXTEND_TIME_MS
          scene.rewardNote=''
          scene.modal=undefined
        } else if (!completed) note('完整看完广告即可领取')
        else if (action==='multi' && scene) {
          if (this.updateSave(claimMultiClearReward(this.save,scene.prize,5,scene.multiClaimedAt!==undefined))) {
            scene.multiClaimedAt=Date.now()
            this.sound('buy')
            note('额外获得 '+scene.prize*4+' 小鱼干')
          }
        } else if (action==='entry-heart-ad') {
          // 开局救急独立于每日福利；若观看期间自然恢复，依然兑现已看完的补血奖励。
          this.updateSave(addHeart(this.save,1,Date.now()))
          note('爱心已恢复')
        } else if (action==='shop-ad' || action==='heart-ad') {
          const now=Date.now(), before=syncStamina(this.save,now).stamina.hearts
          const next=claimShopAdReward(this.save,todayKey(now),action==='heart-ad'?'heart':'coins',now)
          const coins = this.save.coins
          if (this.updateSave(next)) {
            this.sound('buy')
            // 日切或广告期间自然恢复也可能更新存档，必须扣除自然恢复且只响应首页礼包。
            if (!home && this.map.panel === 'welfare') {
              if (action === 'shop-ad') this.map.flyReward('fish', next.coins - coins, now)
              else this.map.flyReward('heart', next.stamina.hearts - before, now)
            }
          }
          note(action==='shop-ad'?'已领取 +30 小鱼干':before===MAX_HEARTS?'爱心已满':'爱心已恢复')
        } else if (action==='unlock-all-ad') {
          const res=recordUnlockAllAd(this.save,Date.now())
          if (this.updateSave(res.save)) this.sound(res.unlockedNow ? 'win' : 'buy')
          this.haptic(res.unlockedNow ? 'medium' : 'light')
          note(res.unlockedNow
            ? '3 只小猫已全部点亮！24小时全关畅玩开启'
            : `已点亮第 ${res.adsWatched} 只小猫！还差 ${UNLOCK_ALL_REQUIRED_ADS - res.adsWatched} 次广告`)
        } else if (action==='adopt-ad') {
          const res=recordAdoptionAd(this.save)
          this.persist()
          if (res.ready && adoption && this.adoption === adoption) {
            this.completeAdoption(adoption, Date.now(), 'ad')
          } else {
            this.sound('buy'); this.haptic('light')
            const left = Math.max(0, res.target - res.watched)
            note(left > 0
              ? `进度 ${res.watched}/${res.target}，再看 ${left} 次即可抱走 ${adoption?.name ?? '小猫'}！`
              : '广告进度已集满，点击按钮免费领养！')
          }
        }
      }
    } catch {
      // 宿主调用被中断仍须解锁输入，广告弹窗恢复至可重试状态。
      if (scene?.modal==='watching') scene.modal='ad'
      if (scene?.modal==='magnetWatching') scene.modal='magnetAd'
      note('暂时无法完成，请稍后重试')
    } finally {
      this.busy=false
      this.repaint()
    }
  }
  private async share(note: (message: string)=>void, videoPath?: string) {
    const ok=await this.platform.share({title:ttConfig.shareTitle,videoPath})
    if (!ok) { note('分享未完成'); return false }
    const before=this.save.coins
    this.updateSave(claimShareReward(this.save,todayKey()))
    if (this.save.coins>before) this.sound('buy')
    note(this.save.coins>before?'首次分享 +15 小鱼干':'分享成功')
    return true
  }
  private activateHome(home: CatHomeScene, action: string, now: number) {
    if (action==='guide-skip' || action==='guide-next') {
      if (action==='guide-skip' || home.guideStep===3) {
        home.guideStep=0
        this.save.tutorials.homeGuideDone=true
        this.persist()
      } else home.guideStep++
      this.sound('click'); this.haptic('light')
      return
    }
    if (action==='back') {
      // 离开猫窝同时结束采集，防止回到拼图后继续录屏。
      if (home.recordSince!==undefined) void this.platform.stopRecord().catch(()=>undefined)
      if (home.fromPuzzle && this.hasActivePuzzle) {
        this.home=undefined
        this.clockAt=undefined
      } else {
        this.goMap()
      }
      this.sound('click'); this.haptic('light')
      return
    }
    if (action==='floor-overview') {
      home.exitToOverview(now)
      this.sound('click'); this.haptic('light')
      return
    }
    if (action.startsWith('floor-enter-') || action.startsWith('floor-decorate-')) {
      const decorate=action.startsWith('floor-decorate-')
      const idx=Number(action.slice(decorate?'floor-decorate-'.length:'floor-enter-'.length))
      if (Number.isInteger(idx)) {
        home.enterFloor(idx,now)
        if (decorate) {
          home.openPanel('decor',now)
        }
        this.persist()
        this.sound('click'); this.haptic('light')
      }
      return
    }
    if (action==='floor-prev' || action==='floor-next') {
      home.switchFloor(action==='floor-next'?1:-1,now)
      this.persist()
      this.sound('click'); this.haptic('light')
      return
    }
    if (action==='open-decor' || action==='open-interact') {
      home.openPanel(action==='open-decor'?'decor':'interact',now)
      if (action==='open-interact' && home.interactTab==='wearable') {
        const active = currentCat(this.save)
        if (active) this.preloadOutfitSkinsForBreed(active.breed)
      }
      this.sound('click'); this.haptic('light')
      return
    }
    if (action==='panel-close') {
      home.closePanel(now)
      this.sound('click'); this.haptic('light')
      return
    }
    if (action.startsWith('interact-tab-')) {
      const tab = action.slice('interact-tab-'.length) as InteractTab
      home.setInteractTab(tab,now)
      if (tab==='wearable') {
        const active = currentCat(this.save)
        if (active) this.preloadOutfitSkinsForBreed(active.breed)
      }
      this.sound('click'); this.haptic('light')
      return
    }
    if (action.startsWith('decor-filter-')) {
      home.setDecorFilter(action.slice('decor-filter-'.length) as DecorFilter)
      this.sound('click'); this.haptic('light')
      return
    }
    if (action==='status-hunger' || action==='status-mood') {
      const active = currentCat(this.save)
      if (!active) return
      const isHunger = action === 'status-hunger'
      const value = isHunger ? active.hunger : active.mood
      if (value < 100) {
        if (home.backpackOpen) home.closePanel(now)
        if (!home.catSpotlight?.active || home.catSpotlight.catId !== active.id) {
          home.focusCat(active.id, this.height, now)
        }
        home.openQuickTray(isHunger ? 'feed' : 'play', now)
      } else {
        home.feedback = { since: now, text: isHunger ? '已经吃得饱饱的啦~' : '现在超级开心呀~' }
      }
      this.sound('click'); this.haptic('light')
      return
    }
    if (action==='quick-feed' || action==='quick-play') {
      home.openQuickTray(action==='quick-feed'?'feed':'play',now)
      this.sound('click'); this.haptic('light')
      return
    }
    if (action==='quick-tray-close') {
      home.closeQuickTray()
      this.sound('click'); this.haptic('light')
      return
    }
    if (action==='spotlight-clear') {
      home.clearCatFocus()
      return
    }
    if (action==='quick-go-shop') {
      const tab: InteractTab = home.quickTrayMode === 'play' ? 'toy' : 'snack'
      home.closeQuickTray()
      home.openPanel('interact',now)
      home.setInteractTab(tab,now)
      this.sound('click'); this.haptic('light')
      return
    }
    if (action.startsWith('quick-item-')) {
      const qName = action.slice('quick-item-'.length)
      const qItem = findItem(qName)
      const cat = currentCat(this.save)
      if (!cat || !qItem || (qItem.kind!=='snack' && qItem.kind!=='toy')) return
      const result = qItem.kind==='snack' ? feedCat(this.save,qName) : playWithCat(this.save,qName)
      if (!result) return
      const soundKind = qItem.kind==='snack' ? 'eat' : 'play'
      const fxSpec = getItemInteraction(qName)
      const parts: string[] = []
      if (result.hunger > 0) parts.push('饱食 +' + result.hunger)
      if (result.mood > 0) parts.push('心情 +' + result.mood)
      const change = parts.length ? parts.join(' · ') : (soundKind === 'eat' ? '吃得饱饱的~' : '开心到打呼噜~')
      const popText = soundKind === 'eat'
        ? (result.hunger > 0 ? '饱食 +' + result.hunger : '满足~')
        : (result.mood > 0 ? '心情 +' + result.mood : '开心~')
      let visualMotion: 'eat' | 'play' | 'happy' | 'roll' = soundKind
      let line = fxSpec?.line ?? breeds.find(b=>b.id===cat.breed)!.lines[0]
      let subText: string | undefined
      let bubbleTheme: 'happy' | 'emo' | 'hungry' = 'happy'
      if (soundKind === 'eat') {
        if (cat.hunger >= 100) {
          home.closeQuickTray()
          visualMotion = 'happy'
          line = '主人，我很饱~'
          subText = cat.mood < 100 ? '吃得饱饱的，再陪我玩会吧~' : '吃得饱饱的，超幸福！'
          bubbleTheme = 'happy'
        } else if (cat.hunger > 60) {
          line = '主人，我很饱~'
          subText = cat.mood <= 60 ? '吃饱啦，陪我玩会吧~' : '再吃一点点就 100% 满饱啦~'
          bubbleTheme = 'happy'
        } else {
          bubbleTheme = 'hungry'
          subText = '还差一点点就饱啦~'
        }
      } else {
        if (cat.mood >= 100) {
          home.closeQuickTray()
          visualMotion = 'roll'
          line = '主人，我今天很开心~'
          subText = cat.hunger < 100 ? '玩得好开心，肚子有点饿啦~' : '今天超级开心，原地打个滚！'
          bubbleTheme = 'happy'
        } else if (cat.mood > 60) {
          line = '主人，我今天很开心~'
          subText = cat.hunger <= 60 ? '玩得好开心，肚子有点饿啦~' : '还想再玩一会儿到满开心~'
          bubbleTheme = 'happy'
        } else {
          bubbleTheme = 'emo'
          subText = '心情好多了，再玩一会儿嘛~'
        }
      }
      home.hold(cat.id,now,motionDuration(visualMotion))
      home.feedback = {
        since: now,
        motion: visualMotion,
        item: qName,
        line,
        subText,
        text: change,
        popText,
        bubbleTheme,
        sticky: !!home.catSpotlight?.active
      }
      if (soundKind==='eat' && fxSpec?.primaryAction==='drink' && qName!=='猫条') {
        this.sound('drink')
      } else {
        this.sound(soundKind)
      }
      this.haptic('light'); this.persist()
      return
    }
    if (action.startsWith('select-')) {
      home.startTransition(now)
      const catId = action.slice(7)
      if (selectCat(this.save,catId)) {
        this.ensureEquippedOutfitSkins()
        const active = currentCat(this.save)
        if (home.panelMode==='interact' && home.interactTab==='wearable' && active) {
          this.preloadOutfitSkinsForBreed(active.breed)
        }
        const reaction = home.focusCat(catId,this.height,now)
        if (active) {
          if (reaction?.motion==='coax') {
            this.sound(catMeowSound(active.breed))
            this.sound('purr')
          } else if (reaction) {
            this.sound(catMeowSound(active.breed))
          } else {
            this.sound('click')
          }
        } else {
          this.sound('click')
        }
        this.haptic('light'); this.persist()
      }
      return
    }
    if (action.startsWith('spot-')) {
      const spotId=action.slice(5)
      const active=currentCat(this.save)
      const spot=active && home.callCatToSpot(active.id,spotId,this.height,now)
      if (spot) {
        // 家具的动作与台词来自同一目录；窗台是房间本身自带的互动点。
        home.feedback={since:now,text:spot.line ?? '跃上阳光窗台看风景啦！'}
        const pose=spot.preferPose
        const sound = pose==='eat' || pose==='drink' ? pose : pose==='nap' || pose==='relax' ? 'purr' : 'play'
        this.sound(sound); this.haptic('light')
      }
      return
    }
    const pet=action.startsWith('pet-')
    // 动态命中携带猫的身份，选中与摸头在同一次写盘中提交。
    if (pet && !selectCat(this.save,action.slice(4))) return
    const cat=currentCat(this.save)!
    const name=action.startsWith('item-')?action.slice(5):''
    const item=findItem(name)
    if (item && !this.save.inventory[name]) {
      if (item.kind==='room') {
        // 房间装扮未拥有时：鱼干足够则购买后直接摆放到当前楼层的固定合理位置！
        const bought=buyItem(this.save,name)
        if (bought) {
          placeFloorRoom(this.save,home.activeFloor,name)
          // 仅对刚摆放的槽位显示反馈，沿用本帧时间。
          home.highlightSlot(item.slot,now)
          const floorTag=floorTheme(home.activeFloor).title
          home.feedback={since:now,text:'已购买并摆上 '+floorTag+' · '+name}
          this.sound('buy'); this.haptic('medium'); this.persist()
        } else {
          home.feedback={since:now,text:'还差 '+(item.price-this.save.coins)+' 金币，去拼图赚小鱼干吧'}
          this.sound('click'); this.haptic('light')
        }
        return
      }
      // 零食/玩具/穿搭库存为空时卡片明确标价；购买与使用分两次确认，避免误点。
      const bought=buyItem(this.save,name)
      home.feedback={since:now,text:bought?('已购买 ' + name + '，再次点击即可使用~'):('还差 '+(item.price-this.save.coins)+' 金币，去拼图赚小鱼干吧')}
      if (bought) {
        if (item.kind==='wearable') this.preloadOutfitSkinForItem(cat.breed, name)
        this.sound('buy'); this.haptic('medium'); this.persist()
      }
      else { this.sound('click'); this.haptic('light') }
      return
    }
    if (item?.kind==='room') {
      // 已拥有的房间装扮：直接一键装上 / 撤下到本层固定合理位置，不再进入自由拖拽摆放态。
      if (toggleFloorRoom(this.save,home.activeFloor,name)) {
        const activeDecor=floorRoom(this.save,home.activeFloor)
        const floorTag=floorTheme(home.activeFloor).title
        const placed=activeDecor[item.slot]===name
        if (placed) {
          // 仅对刚摆放的槽位显示反馈，沿用本帧时间。
          home.highlightSlot(item.slot,now)
          home.feedback={since:now,text:'已摆上 '+floorTag+' · '+name}
          this.sound('equip')
        } else {
          home.feedback={since:now,text:'已收起 '+floorTag+' · '+name}
          this.sound('click')
        }
        this.haptic('light'); this.persist()
      }
      return
    }
    if (item?.kind==='wearable') {
      if (toggleEquip(this.save,name,home.activeFloor)) {
        this.ensureEquippedOutfitSkins()
        home.feedback={since:now,motion:'equip',text:(cat.equipped[item.slot]===name?'已穿戴 · ':'已卸下 · ')+name}
        this.sound('equip'); this.haptic('light'); this.persist()
      }
      return
    }
    const result=pet?petCat(this.save):item?.kind==='snack'?feedCat(this.save,name):playWithCat(this.save,name)
    if (!result) return
    const motion=pet?'pet':item?.kind==='snack'?'eat':'play'
    const fxSpec = !pet && name ? getItemInteraction(name) : undefined
    const lines=breeds.find(b=>b.id===cat.breed)!.lines
    // 直接点击房间内小猫本体（面板未展开时）：保留抚摸反馈并同步聚焦居中，以便饥饿/开心 < 100 时立刻露出头顶互动入口！
    const spotlightOnPet = pet && !home.backpackOpen
    if (spotlightOnPet) {
      home.focusCat(cat.id,this.height,now,true)
    }
    home.hold(cat.id,now,motionDuration(motion))
    const parts: string[] = []
    if (result.hunger > 0) parts.push('饱食 +' + result.hunger)
    if (result.mood > 0) parts.push('心情 +' + result.mood)
    const change = parts.length ? parts.join(' · ') : (motion === 'eat' ? '吃得饱饱的~' : '开心到打呼噜~')
    const popText = motion === 'eat'
      ? (result.hunger > 0 ? '饱食 +' + result.hunger : '满足~')
      : (result.mood > 0 ? '心情 +' + result.mood : '开心~')
    const petTheme = cat.hunger <= 60 ? 'hungry' : cat.mood <= 60 ? 'emo' : 'happy'
    home.feedback={
      since:now,
      motion,
      item:name,
      line:fxSpec?.line ?? lines[Math.floor(Math.random()*lines.length)],
      text:change,
      popText,
      bubbleTheme: spotlightOnPet ? petTheme : undefined,
      sticky: spotlightOnPet
    }
    if (motion==='pet') {
      // 按品种播放专属温柔可爱喵叫，并叠加柔和抚摸打呼噜声！
      this.sound(catMeowSound(cat.breed))
      this.sound('purr')
    } else if (motion==='eat' && fxSpec?.primaryAction==='drink' && name!=='猫条') {
      this.sound('drink')
    } else {
      this.sound(motion)
    }
    this.haptic('light'); this.persist()
  }

}
