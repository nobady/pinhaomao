import { audioFiles } from '../core/audio'
import { ttConfig } from './ttConfig'
import { simulateVideo, type EntryInfo, type Input, type PlatformAdapter, type VibrateStyle } from './adapter'

interface Touch { identifier?: number; clientX?: number; clientY?: number; x?: number; y?: number }
type KeyboardListener = (event: { value: string }) => void
type Listener = (fn: (event: { changedTouches?: Touch[]; touches?: Touch[] }) => void) => void
interface Launch { launch_from?: string; location?: string }
interface SceneOptions { scene: 'sidebar'; fail(): void }
interface VideoAd {
  load(): Promise<void>
  show(): Promise<void>
  onLoad?(fn: () => void): void
  onClose(fn: (result?: { isEnded?: boolean }) => void): void
  onError(fn: (err?: { errCode?: number; errMsg?: string } | unknown) => void): void
}
interface Recorder {
  start(options: { duration: number }): void
  stop(): void
  onStart(fn: () => void): void
  onStop(fn: (result: { videoPath?: string }) => void): void
  onError(fn: (err?: unknown) => void): void
}
export interface InnerAudioContext {
  src: string
  loop: boolean
  volume: number
  playbackRate?: number
  play(): void
  pause(): void
  stop?(): void
  destroy(): void
  onEnded?(fn: () => void): void
  onError?(fn: () => void): void
}
export interface MiniGame {
  showKeyboard?(options: { defaultValue: string; maxLength: number; multiple: boolean
    confirmHold: boolean; confirmType: 'done'; fail(): void }): void
  hideKeyboard?(): void
  onKeyboardConfirm?(fn: KeyboardListener): void
  offKeyboardConfirm?(fn: KeyboardListener): void
  onKeyboardComplete?(fn: KeyboardListener): void
  offKeyboardComplete?(fn: KeyboardListener): void
  createRewardedVideoAd?(options: { adUnitId: string }): VideoAd
  getLaunchOptionsSync?(): Launch
  checkScene?(options: SceneOptions & { success(result: { isExist: boolean }): void }): void
  navigateToScene?(options: SceneOptions & { success(): void }): void
  onShow?(fn: (info: Launch) => void): void
  onHide?(fn: () => void): void
  getGameRecorderManager?(): Recorder
  shareAppMessage?(options: { title: string; channel?: 'video'; extra?: { videoPath: string; videoTopics: string[] }
    success(): void; fail(): void }): void
  // 宿主图片可直接传给其二维画布的 drawImage。
  createImage(): HTMLImageElement
  // 部分基础库没有字体注册能力，成功时名称由宿主分配。
  loadFont?(path: string): string | undefined
  createCanvas(): PlatformAdapter['canvas']
  getSystemInfoSync?(): { windowWidth?: number; windowHeight?: number; pixelRatio?: number
    statusBarHeight?: number
    safeArea?: { left: number; top: number; right: number; bottom: number } }
  getMenuButtonBoundingClientRect?(): { top?: number; bottom: number }
  onWindowResize?(fn: () => void): void
  onTouchStart: Listener; onTouchMove: Listener; onTouchEnd: Listener; onTouchCancel?: Listener
  getStorageSync?(key: string): unknown
  setStorageSync?(key: string, value: string): void
  vibrateShort?(options: {type: VibrateStyle}): void
  showToast?(options: { title: string; icon?: 'none' | 'success' | 'loading' | 'fail'; duration?: number }): void
  createInnerAudioContext?(): InnerAudioContext
  loadSubpackage?(options: { name: string; success?(): void; fail?(err?: unknown): void }): void
  downloadFile?(options: {
    url: string
    success?(res: { tempFilePath?: string; statusCode?: number }): void
    fail?(err?: unknown): void
  }): void
  getFileSystemManager?(): {
    readFile?(options: {
      filePath: string
      encoding?: 'utf8'
      success?(res: { data?: string | ArrayBuffer }): void
      fail?(err?: unknown): void
    }): void
  }
  request?(options: {
    url: string
    method?: 'GET' | 'POST'
    dataType?: 'json' | 'text'
    timeout?: number
    success?(res: { statusCode?: number; data?: unknown }): void
    fail?(err?: unknown): void
  }): void
}

// 为短促的卡纸声留出动态余量。
const BGM_VOLUME = 0.18
const SFX_VOLUME = 0.68
const IMAGE_LOAD_TIMEOUT_MS = 12_000
const RECORD_START_TIMEOUT_MS = 2_500
const RECORD_STOP_TIMEOUT_MS = 3_000
const SHARE_FG_TIMEOUT_MS = 5_000
const SHARE_RESUME_GRACE_MS = 2_000
const sidebarEntry = (info?: Launch) => info?.launch_from === 'homepage' && info.location === 'sidebar_card'
const isRemoteUrl = (url: string) => /^https?:\/\//i.test(url)

function hasValidImageSize(image: HTMLImageElement): boolean {
  const img = image as Partial<HTMLImageElement>
  const hasDimProp = typeof img.naturalWidth === 'number' || typeof img.width === 'number'
    || typeof img.naturalHeight === 'number' || typeof img.height === 'number'
  if (!hasDimProp) return true
  const w = img.naturalWidth || img.width || 0
  const h = img.naturalHeight || img.height || 0
  return w > 0 && h > 0
}

// 回调式能力在老宿主上可能缺失或同步抛错，失败均不提供奖励资格。
function hostResult(invoke: (ok: () => void, fail: () => void) => void): Promise<boolean> {
  return new Promise(resolve => {
    try { invoke(() => resolve(true), () => resolve(false)) }
    catch { resolve(false) }
  })
}

function buildCdnUrl(base: string, src: string, hashes: Readonly<Record<string, string>>): string {
  if (!base) return ''
  const v = Object.prototype.hasOwnProperty.call(hashes, src) ? hashes[src]?.trim() : undefined
  return v ? `${base}/${src}?v=${encodeURIComponent(v)}` : `${base}/${src}`
}

export function createTTAdapter(
  api: MiniGame,
  adUnitId = ttConfig.adUnitId,
  cdnBaseUrl = ttConfig.cdnBaseUrl,
  cdnAssetHashes: Readonly<Record<string, string>> = ttConfig.cdnAssetHashes
): PlatformAdapter {
  let ad: VideoAd | undefined
  let finishAd: ((ended: boolean) => void) | undefined
  let adAllowRetry = false
  let lastAdError: unknown
  let recorder: Recorder | undefined
  let started: ((ok: boolean) => void) | undefined
  let stopped: ((path?: string) => void) | undefined
  let autoStop: ((path?: string) => void) | undefined
  let recordTimer: ReturnType<typeof setTimeout> | undefined
  let recording = false
  let lastPath: string | undefined

  // 抖音原生 InnerAudioContext 音频管理：BGM 与 SFX 独立开关，SFX 播放完毕/异常即时 destroy。
  let musicMuted = false
  let sfxMuted = false
  let unlocked = false
  let hidden = false
  let bgm: InnerAudioContext | undefined
  let bgmPlaying = false
  const activeSfx = new Set<InnerAudioContext>()

  const showListeners: Array<(info: EntryInfo) => void> = []
  const hideListeners: Array<() => void> = []
  let showBound = false
  let hideBound = false

  function ensureBgm(): InnerAudioContext | undefined {
    if (bgm) return bgm
    if (!api.createInnerAudioContext) return undefined
    try {
      const ctx = api.createInnerAudioContext()
      ctx.src = audioFiles.bgm
      ctx.loop = true
      ctx.volume = BGM_VOLUME
      ctx.onError?.(() => { bgmPlaying = false })
      bgm = ctx
      return ctx
    } catch {
      return undefined
    }
  }

  function pauseBgm() {
    if (bgm && bgmPlaying) {
      try { bgm.pause() } catch { /* 忽略宿主暂停异常。 */ }
      bgmPlaying = false
    }
  }

  function syncBgm() {
    if (!unlocked || musicMuted || hidden) {
      pauseBgm()
      return
    }
    const ctx = ensureBgm()
    if (!ctx || bgmPlaying) return
    ctx.loop = true
    ctx.volume = BGM_VOLUME
    try {
      ctx.play()
      bgmPlaying = true
    } catch {
      bgmPlaying = false
    }
  }

  function bindShow() {
    if (showBound || !api.onShow) return
    showBound = true
    api.onShow(info => {
      hidden = false
      syncBgm()
      const entry = { fromSidebar: sidebarEntry(info) }
      for (const fn of showListeners) fn(entry)
    })
  }

  function bindHide() {
    if (hideBound || !api.onHide) return
    hideBound = true
    api.onHide(() => {
      hidden = true
      pauseBgm()
      for (const fn of hideListeners) fn()
    })
  }

  bindShow()
  bindHide()

  function formatAdErrorHint(err: unknown): string {
    const obj = (err && typeof err === 'object' ? err : {}) as { errCode?: number; code?: number; errMsg?: string; message?: string }
    const code = typeof obj.errCode === 'number' ? obj.errCode : typeof obj.code === 'number' ? obj.code : undefined
    const reasonMap: Record<number, string> = {
      1000: '后端接口调用失败',
      1001: '广告参数错误',
      1002: '广告位ID无效或类型不匹配',
      1003: '广告内部错误',
      1004: '当前暂无合适广告，请稍后再试',
      1005: '广告位正在审核中',
      1006: '广告位审核未通过',
      1007: '广告位类型不支持激励视频',
      1008: '广告位已关闭'
    }
    if (code !== undefined) {
      return `广告暂不可用(${code})：${reasonMap[code] || obj.errMsg || '请稍后再试'}`
    }
    const msg = typeof obj.errMsg === 'string' && obj.errMsg.trim() ? obj.errMsg.trim() : ''
    return msg ? `广告暂不可用：${msg.slice(0, 28)}` : '广告暂不可用，请稍后再试'
  }

  function notifyAdError(err: unknown) {
    if (typeof console !== 'undefined' && typeof console.warn === 'function') {
      console.warn('[pinhaomao] rewardedVideo error:', err)
    }
    try {
      api.showToast?.({ title: formatAdErrorHint(err), icon: 'none', duration: 2800 })
    } catch { /* 忽略宿主 toast 异常。 */ }
  }

  function ensureRewardedAd(): VideoAd | undefined {
    if (!adUnitId || !api.createRewardedVideoAd) return undefined
    if (ad) return ad
    try {
      const instance = api.createRewardedVideoAd({ adUnitId })
      // 单例事件只绑定一次；广告中断、旧版空回执均不能当作完整观看。
      instance.onLoad?.(() => { lastAdError = undefined })
      instance.onClose(result => finishAd?.(result?.isEnded === true))
      instance.onError(err => {
        lastAdError = err
        // 首次 show() 未就绪触发 onError 时不要提前中断，交给 .catch() 执行 load() -> show() 重试。
        if (finishAd && !adAllowRetry) {
          notifyAdError(err)
          finishAd(false)
        } else if (typeof console !== 'undefined' && typeof console.warn === 'function') {
          console.warn('[pinhaomao] rewardedVideo onError:', err)
        }
      })
      ad = instance
      return instance
    } catch (err) {
      notifyAdError(err)
      return undefined
    }
  }

  // 按抖音官方建议：宿主就绪时提前创建单例激励视频实例，触发底层静默预加载，缩短首次点击等待并保留用户点击手势。
  if (adUnitId && api.createRewardedVideoAd) {
    ensureRewardedAd()
  }

  function clearRecordTimer() {
    if (recordTimer !== undefined) {
      clearTimeout(recordTimer)
      recordTimer = undefined
    }
  }

  function endRecord(path?: string) {
    // 主动停止交给等待者；超时停止保留路径，并通知场景更新计时按钮。
    clearRecordTimer()
    recording = false
    lastPath = path
    const onStartDone = started
    const onStopDone = stopped
    const onAutoStop = autoStop
    started = stopped = autoStop = undefined
    onStartDone?.(false)
    if (onStopDone) onStopDone(path)
    else onAutoStop?.(path)
  }
  const loadedSubpackages = new Map<string, Promise<void>>()
  const runtimeAssetHashes: Record<string, string> = { ...cdnAssetHashes }

  function resolveImageTarget(src: string): { pack?: string; resolved: string } {
    const base = cdnBaseUrl.trim().replace(/\/+$/, '')
    if (src.startsWith('cats/outfits/')) {
      return { resolved: buildCdnUrl(base, src, runtimeAssetHashes) }
    }
    // 四层全景在 Web 和抖音共用资源键，仅抖音构建时随猫屋分包加载。
    if (src === 'cats/cat-house-4f-bg.jpg') {
      return { pack: 'cathome', resolved: 'subpackages/cathome/cat-house-4f-bg.jpg' }
    }
    if (src.startsWith('cats/sub/')) {
      // 与构建时的分包规则对应，共用宿主的加载合并与失败重试。
      const pack = src.endsWith('-outfit-strawberry.png') ? 'catoutfits' : 'cathome'
      return { pack, resolved: 'subpackages/' + pack + '/' + src.slice('cats/sub/'.length) }
    }
    const cardMatch = /^cards\/level-(\d+)\.jpg$/.exec(src)
    if (cardMatch) {
      const pic = Number(cardMatch[1])
      if (!Number.isInteger(pic) || pic <= 10) return { resolved: 'puzzles/level-' + cardMatch[1] + '.jpg' }
      return { resolved: buildCdnUrl(base, src, runtimeAssetHashes) }
    }
    const m = /^puzzles\/level-(\d+)\.jpg$/.exec(src)
    if (!m) return { resolved: src }
    const id = Number(m[1])
    // 第 1–10 关保留在主包秒开可玩；从第 11 关起直连远端 HTTP/2 CDN 加载 1080×1920 超清原画。
    if (!Number.isInteger(id) || id <= 10) return { resolved: src }
    return { resolved: buildCdnUrl(base, src, runtimeAssetHashes) }
  }

  function ensureSubpackage(pack: string): Promise<void> {
    if (!api.loadSubpackage) return Promise.resolve()
    let pending = loadedSubpackages.get(pack)
    if (!pending) {
      pending = new Promise<void>((resolve, reject) => {
        let settled = false
        const timer = setTimeout(() => {
          if (settled) return
          settled = true
          reject(new Error('分包加载超时 ' + pack))
        }, 25_000)
        const finish = (fn: () => void) => {
          if (settled) return
          settled = true
          clearTimeout(timer)
          fn()
        }
        try {
          api.loadSubpackage!({
            name: pack,
            success: () => finish(() => resolve()),
            fail: err => finish(() => reject(err ?? new Error('分包加载失败 ' + pack)))
          })
        } catch (err) {
          finish(() => reject(err))
        }
      }).catch(err => {
        try { console.warn('[pinhaomao] loadSubpackage fail:', pack, err) } catch {}
        loadedSubpackages.delete(pack)
        throw err
      })
      loadedSubpackages.set(pack, pending)
    }
    return pending
  }

  const canvas = api.createCanvas()
  return {
    canvas,
    createCanvas(width, height) {
      try {
        const off = api.createCanvas()
        off.width = width
        off.height = height
        return off
      } catch {
        return undefined
      }
    },
    promptText({value,maxLength}) {
      if (!api.showKeyboard || !api.onKeyboardConfirm || !api.onKeyboardComplete ||
          !api.offKeyboardConfirm || !api.offKeyboardComplete) return Promise.resolve(undefined)
      return new Promise(resolve => {
        let closed = false
        const confirm: KeyboardListener = event => finish(event.value)
        const cancel = () => finish()
        function finish(text?: string) {
          if (closed) return
          closed = true
          // 确认可紧接着触发 complete，先解绑本次监听再收键盘，取消不会写回草稿。
          try { api.offKeyboardConfirm?.(confirm) } catch { /* 宿主已释放监听。 */ }
          try { api.offKeyboardComplete?.(cancel) } catch { /* 同步异常不影响另一项清理。 */ }
          try { api.hideKeyboard?.() } catch { /* 部分系统会自行收起键盘。 */ }
          resolve(text)
        }
        try {
          api.onKeyboardConfirm!(confirm)
          api.onKeyboardComplete!(cancel)
          api.showKeyboard!({defaultValue:value,maxLength,multiple:false,confirmHold:false,confirmType:'done',fail:cancel})
        } catch { cancel() }
      })
    },
    mergeAssetHashes(hashes) {
      Object.assign(runtimeAssetHashes, hashes)
    },
    async fetchJson(path) {
      const base = cdnBaseUrl.trim().replace(/\/+$/, '')
      if (!base) throw new Error('远端 CDN 未配置')
      const cleanPath = path.replace(/^\/+/, '')
      const url = `${base}/${cleanPath}?t=${Date.now()}`
      const parsePayload = (data: unknown): unknown => {
        if (typeof data === 'string') return JSON.parse(data)
        return data
      }
      const viaRequest = (): Promise<unknown> => {
        if (!api.request) return Promise.reject(new Error('宿主不支持 tt.request'))
        return new Promise((resolve, reject) => {
          try {
            api.request!({
              url,
              method: 'GET',
              dataType: 'json',
              timeout: 8000,
              success: res => {
                if (typeof res.statusCode === 'number' && (res.statusCode < 200 || res.statusCode >= 300)) {
                  reject(new Error('HTTP ' + res.statusCode))
                  return
                }
                try { resolve(parsePayload(res.data)) } catch (err) { reject(err) }
              },
              fail: err => reject(err ?? new Error('远端 JSON 请求失败'))
            })
          } catch (err) {
            reject(err)
          }
        })
      }
      const viaDownload = (): Promise<unknown> => {
        if (!api.downloadFile || !api.getFileSystemManager) return Promise.reject(new Error('宿主不支持 downloadFile 兜底'))
        const fs = api.getFileSystemManager()
        if (!fs?.readFile) return Promise.reject(new Error('宿主不支持 readFile'))
        return new Promise((resolve, reject) => {
          try {
            api.downloadFile!({
              url,
              success: res => {
                const filePath = typeof res?.tempFilePath === 'string' ? res.tempFilePath.trim() : ''
                if (res?.statusCode !== 200 || !filePath) {
                  reject(new Error(`清单下载异常(${res?.statusCode ?? 'unknown'})`))
                  return
                }
                fs.readFile!({
                  filePath,
                  encoding: 'utf8',
                  success: r => {
                    try { resolve(parsePayload(r?.data)) } catch (err) { reject(err) }
                  },
                  fail: err => reject(err ?? new Error('清单读取失败'))
                })
              },
              fail: err => reject(err ?? new Error('清单下载失败'))
            })
          } catch (err) {
            reject(err)
          }
        })
      }
      try {
        return await viaRequest()
      } catch (reqErr) {
        try {
          return await viaDownload()
        } catch {
          throw reqErr
        }
      }
    },
    loadFont(src) {
      try {
        // 字体随主包发布，直接传包内路径。不能用文件名推断宿主生成的字体族。
        const family = api.loadFont?.(src)
        return Promise.resolve(family || undefined)
      } catch {
        // 旧基础库或字体解码失败时仍允许首屏正常绘制。
        return Promise.resolve(undefined)
      }
    },
    async loadImage(src) {
      const { pack, resolved } = resolveImageTarget(src)
      if (!resolved) throw new Error('远端 CDN 未配置 ' + src)
      if (pack) await ensureSubpackage(pack)
      const remote = isRemoteUrl(resolved)

      const loadImageElement = (targetSrc: string, setCrossOrigin: boolean): Promise<HTMLImageElement> =>
        new Promise((resolve, reject) => {
          // 先注册回调再赋路径，兼容缓存命中时同步完成或异步 onload 两种宿主；并加超时与 0 尺寸防护避免永久挂起或坏图入缓存。
          const image = api.createImage()
          let settled = false
          let timer: ReturnType<typeof setTimeout> | undefined
          const cleanup = () => {
            if (timer !== undefined) {
              clearTimeout(timer)
              timer = undefined
            }
            try { image.onload = null } catch { /* 部分宿主只读回调属性忽略。 */ }
            try { image.onerror = null } catch { /* 部分宿主只读回调属性忽略。 */ }
          }
          const fail = (reason = '无法加载插画') => {
            if (settled) return
            settled = true
            cleanup()
            reject(new Error(`${reason} ${src}`))
          }
          const done = () => {
            if (settled) return
            if (!hasValidImageSize(image)) {
              fail('插画尺寸无效')
              return
            }
            settled = true
            cleanup()
            resolve(image)
          }
          if (typeof setTimeout === 'function') {
            timer = setTimeout(() => fail('插画加载超时'), IMAGE_LOAD_TIMEOUT_MS)
          }
          image.onload = done
          image.onerror = () => fail('无法加载插画')
          if (setCrossOrigin) {
            // 仅对远程 HTTP/HTTPS 图片设置 anonymous，绝不对包内相对路径或临时文件路径设置。
            try { image.crossOrigin = 'anonymous' } catch { /* 宿主不支持 crossOrigin 时忽略。 */ }
          }
          try {
            image.src = targetSrc
          } catch {
            fail('无法加载插画')
            return
          }
          const loaded = image as HTMLImageElement & { complete?: boolean }
          if (loaded.complete && (loaded.naturalWidth || loaded.width || 0) > 0 && (loaded.naturalHeight || loaded.height || 0) > 0) {
            done()
          }
        })

      const downloadToTempFile = (url: string): Promise<string> => {
        if (!api.downloadFile) return Promise.reject(new Error('宿主不支持 downloadFile'))
        return new Promise((resolve, reject) => {
          let settled = false
          let timer: ReturnType<typeof setTimeout> | undefined
          const finish = (ok: boolean, value: string | Error) => {
            if (settled) return
            settled = true
            if (timer !== undefined) {
              clearTimeout(timer)
              timer = undefined
            }
            if (ok) resolve(value as string)
            else reject(value as Error)
          }
          if (typeof setTimeout === 'function') {
            timer = setTimeout(() => finish(false, new Error('插画下载超时 ' + src)), IMAGE_LOAD_TIMEOUT_MS)
          }
          try {
            api.downloadFile!({
              url,
              success: res => {
                const tempPath = typeof res?.tempFilePath === 'string' ? res.tempFilePath.trim() : ''
                if (res?.statusCode === 200 && tempPath) finish(true, tempPath)
                else finish(false, new Error(`插画下载异常(${res?.statusCode ?? 'unknown'}) ${src}`))
              },
              fail: err => finish(false, err instanceof Error ? err : new Error('插画下载失败 ' + src))
            })
          } catch (err) {
            finish(false, err instanceof Error ? err : new Error('插画下载异常 ' + src))
          }
        })
      }

      try {
        return await loadImageElement(resolved, remote)
      } catch (err) {
        if (!remote || !api.downloadFile) throw err
        // 真机（含鸿蒙 ArkWeb / 部分 iOS/Android 宿主）直连 HTTPS createImage 失败或超时时，自动降级 downloadFile 落盘临时文件加载。
        const tempFilePath = await downloadToTempFile(resolved)
        return await loadImageElement(tempFilePath, false)
      }
    },
    screen() {
      const info = api.getSystemInfoSync?.()
      const width = info?.windowWidth || 390
      const height = info?.windowHeight || 844
      // safeArea 提供屏幕内坐标，right/bottom 是边界位置而非边距。
      const safe = info?.safeArea ?? { left: 0, top: 0, right: width, bottom: height }
      const capsule = (() => {
        try { return api.getMenuButtonBoundingClientRect?.() } catch { return undefined }
      })()
      // 抖音真机/模拟器首帧胶囊坐标可能晚于 game.js 启动才就绪，缺省时按状态栏高度预留胶囊区避免遮挡顶栏。
      const capsuleBottom = capsule && capsule.bottom > safe.top && capsule.bottom < safe.bottom
        ? capsule.bottom + 8
        : info?.statusBarHeight ? info.statusBarHeight + 50 : safe.top
      const top = Math.min(safe.bottom - 300, Math.max(safe.top, capsuleBottom))
      // safeArea 自带的宽高只描述可用区域，不能覆盖物理画布尺寸；同时暴露 safeTop 供顶部右侧留白页紧凑适配。
      return { width, height, dpr: info?.pixelRatio || 1, left: safe.left, right: safe.right, bottom: safe.bottom, top, safeTop: safe.top }
    },
    onResize(fn) {
      api.onWindowResize?.(fn)
      // 宿主首帧后补量一次，确保胶囊坐标异步就绪时顶栏自动避让。
      if (typeof setTimeout === 'function') setTimeout(fn, 250)
    },
    onInput(fn) {
      const bind = (listener: Listener | undefined, kind: Input['kind']) => listener?.call(api, e => {
        // 松手时 touches 已移除该触点，应从 changedTouches 取最终位置。
        for (const p of e.changedTouches ?? e.touches ?? []) {
          fn({ kind, id: p.identifier ?? 0, x: p.clientX ?? p.x ?? 0, y: p.clientY ?? p.y ?? 0 })
        }
      })
      bind(api.onTouchStart, 'down')
      bind(api.onTouchMove, 'move')
      bind(api.onTouchEnd, 'up')
      bind(api.onTouchCancel, 'cancel')
    },
    frame(fn) {
      if (typeof requestAnimationFrame === 'function') requestAnimationFrame(fn)
      else setTimeout(fn, 16)
    },
    read(k) {
      try { const value = api.getStorageSync?.(k); return typeof value === 'string' ? value : undefined }
      catch { return undefined }
    },
    write(k, v) { try { api.setStorageSync?.(k, v) } catch { /* 存储配额用尽时保留内存进度。 */ } },
    vibrate(style: VibrateStyle = 'light') { try { api.vibrateShort?.({ type: style }) } catch { /* 桌面模拟器可能没有振动器。 */ } },
    unlockAudio() {
      unlocked = true
      syncBgm()
    },
    setAudioMuted(nextMusic, nextSfx) {
      musicMuted = nextMusic
      sfxMuted = nextSfx
      if (musicMuted) pauseBgm()
      else syncBgm()
      if (sfxMuted) {
        for (const sfx of [...activeSfx]) {
          activeSfx.delete(sfx)
          try { sfx.stop ? sfx.stop() : sfx.pause() } catch { /* 忽略。 */ }
          try { sfx.destroy() } catch { /* 忽略。 */ }
        }
      }
    },
    setMuted(next) {
      musicMuted = next
      sfxMuted = next
      if (musicMuted) {
        pauseBgm()
        for (const sfx of [...activeSfx]) {
          activeSfx.delete(sfx)
          try { sfx.stop ? sfx.stop() : sfx.pause() } catch { /* 忽略。 */ }
          try { sfx.destroy() } catch { /* 忽略。 */ }
        }
      } else {
        syncBgm()
      }
    },
    play(sound, pitchScale) {
      if (sfxMuted || hidden || !api.createInnerAudioContext) return
      try {
        const ctx = api.createInnerAudioContext()
        let disposed = false
        const cleanup = () => {
          if (disposed) return
          disposed = true
          activeSfx.delete(ctx)
          try { ctx.destroy() } catch { /* 忽略重复销毁异常。 */ }
        }
        activeSfx.add(ctx)
        ctx.src = audioFiles[sound]
        ctx.loop = false
        ctx.volume = SFX_VOLUME
        if (typeof pitchScale === 'number' && Number.isFinite(pitchScale) && pitchScale !== 1 && 'playbackRate' in ctx) {
          ctx.playbackRate = Math.max(0.5, Math.min(2, pitchScale))
        }
        ctx.onEnded?.(cleanup)
        ctx.onError?.(cleanup)
        ctx.play()
      } catch { /* 宿主缺少或音频实例上限受限时安全降级。 */ }
    },
    async rewardedVideo() {
      if (!adUnitId) return simulateVideo()
      if (!api.createRewardedVideoAd || finishAd) return false
      const instance = ensureRewardedAd()
      if (!instance) return false
      try {
        return await new Promise<boolean>(resolve => {
          const finish = (ok: boolean) => {
            adAllowRetry = false
            if (finishAd === finish) finishAd = undefined
            syncBgm()
            resolve(ok)
          }
          finishAd = finish
          adAllowRetry = true
          lastAdError = undefined
          pauseBgm()
          // 严格遵循抖音官方 tt.createRewardedVideoAd 文档：点击回调内同步调用 show()，未就绪时自动 load() 后再 show()。
          let showTask: Promise<void>
          try {
            showTask = Promise.resolve(instance.show())
          } catch (syncErr) {
            showTask = Promise.reject(syncErr)
          }
          void showTask
            .then(() => {
              adAllowRetry = false
            })
            .catch(() => {
              adAllowRetry = false
              if (finishAd !== finish) return
              return Promise.resolve()
                .then(() => instance.load())
                .then(() => {
                  if (finishAd === finish) return instance.show()
                })
            })
            .catch(err => {
              if (finishAd === finish) {
                notifyAdError(err || lastAdError)
                finish(false)
              }
            })
        })
      } catch (err) {
        adAllowRetry = false
        notifyAdError(err)
        return false
      }
    },
    async sidebarStatus() {
      let fromSidebar = false
      try { fromSidebar = sidebarEntry(api.getLaunchOptionsSync?.()) }
      catch { /* 无启动参数时仍可单独检查导航能力。 */ }
      const supported = await hostResult((ok, fail) => api.checkScene
        ? api.checkScene({ scene: 'sidebar', success: res => res?.isExist === true ? ok() : fail(), fail })
        : fail())
      return { supported, fromSidebar }
    },
    onShow(fn) {
      bindShow()
      showListeners.push(fn)
    },
    onHide(fn) {
      bindHide()
      hideListeners.push(fn)
    },
    navigateToSidebar: () => hostResult((success, fail) => api.navigateToScene
      ? api.navigateToScene({ scene: 'sidebar', success, fail }) : fail()),
    async startRecord(onAutoStop) {
      if (started || stopped || recording || !api.getGameRecorderManager) return false
      try {
        if (!recorder) {
          const manager = api.getGameRecorderManager()
          if (!manager || typeof manager.start !== 'function') return false
          manager.onStart(() => {
            clearRecordTimer()
            if (!started) {
              // 启动超时放弃后才到达的延迟 onStart，立即停止避免后台幽灵录屏锁死下次启动。
              try { manager.stop() } catch { /* 忽略宿主停止异常 */ }
              return
            }
            recording = true
            const done = started
            started = undefined
            done(true)
          })
          manager.onStop(res => endRecord(res?.videoPath))
          manager.onError(err => {
            if (typeof console !== 'undefined' && typeof console.warn === 'function') {
              console.warn('[pinhaomao] recorder onError:', err)
            }
            endRecord()
          })
          recorder = manager
        }
        lastPath = undefined
        autoStop = onAutoStop
        return await new Promise<boolean>(resolve => {
          started = resolve
          clearRecordTimer()
          recordTimer = setTimeout(() => {
            if (typeof console !== 'undefined' && typeof console.warn === 'function') {
              console.warn('[pinhaomao] startRecord timeout')
            }
            endRecord()
            try { recorder?.stop() } catch { /* 忽略宿主停止异常 */ }
          }, RECORD_START_TIMEOUT_MS)
          recorder!.start({ duration: 300 })
        })
      } catch { endRecord(); return false }
    },
    async stopRecord() {
      if (!recording || stopped) return lastPath
      try {
        return await new Promise<string | undefined>(resolve => {
          stopped = resolve
          clearRecordTimer()
          recordTimer = setTimeout(() => {
            if (typeof console !== 'undefined' && typeof console.warn === 'function') {
              console.warn('[pinhaomao] stopRecord timeout')
            }
            endRecord()
          }, RECORD_STOP_TIMEOUT_MS)
          recorder!.stop()
        })
      } catch { endRecord(); return undefined }
    },
    share: ({ title, videoPath }) => new Promise<boolean>(resolve => {
      if (!api.shareAppMessage) { resolve(false); return }
      bindShow()
      bindHide()
      let settled = false
      let timer: ReturnType<typeof setTimeout> | undefined
      const clearShareTimer = () => {
        if (timer !== undefined) { clearTimeout(timer); timer = undefined }
      }
      const onShareHide = () => { clearShareTimer() }
      const onShareShow = () => {
        if (settled) return
        clearShareTimer()
        // 从分享面板回到前台后若宿主漏发 success/fail 回调，宽限期后自动解锁避免界面卡死。
        timer = setTimeout(() => finish(false), SHARE_RESUME_GRACE_MS)
      }
      const finish = (ok: boolean) => {
        if (settled) return
        settled = true
        clearShareTimer()
        const hi = hideListeners.indexOf(onShareHide)
        if (hi >= 0) hideListeners.splice(hi, 1)
        const si = showListeners.indexOf(onShareShow)
        if (si >= 0) showListeners.splice(si, 1)
        resolve(ok)
      }
      hideListeners.push(onShareHide)
      showListeners.push(onShareShow)
      timer = setTimeout(() => finish(false), SHARE_FG_TIMEOUT_MS)
      try {
        // 普通战绩没有视频字段，录屏分享才附加本地路径及话题。
        api.shareAppMessage({
          title,
          success: () => finish(true),
          fail: () => finish(false),
          ...(videoPath ? {
            channel: 'video' as const,
            extra: { videoPath, videoTopics: ttConfig.videoTopics }
          } : {})
        })
      } catch {
        finish(false)
      }
    })
  }
}
