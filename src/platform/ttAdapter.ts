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
  onClose(fn: (result?: { isEnded?: boolean }) => void): void
  onError(fn: () => void): void
}
interface Recorder {
  start(options: { duration: number }): void
  stop(): void
  onStart(fn: () => void): void
  onStop(fn: (result: { videoPath?: string }) => void): void
  onError(fn: () => void): void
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
  createInnerAudioContext?(): InnerAudioContext
  loadSubpackage?(options: { name: string; success?(): void; fail?(err?: unknown): void }): void
}

// 为短促的卡纸声留出动态余量。
const BGM_VOLUME = 0.18
const SFX_VOLUME = 0.68
const sidebarEntry = (info?: Launch) => info?.launch_from === 'homepage' && info.location === 'sidebar_card'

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
  let recorder: Recorder | undefined
  let started: ((ok: boolean) => void) | undefined
  let stopped: ((path?: string) => void) | undefined
  let autoStop: ((path?: string) => void) | undefined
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

  function endRecord(path?: string) {
    // 主动停止交给等待者；超时停止保留路径，并通知场景更新计时按钮。
    recording = false
    lastPath = path
    started?.(false)
    if (stopped) stopped(path)
    else autoStop?.(path)
    started = stopped = autoStop = undefined
  }
  const loadedSubpackages = new Map<string, Promise<void>>()

  function resolveImageTarget(src: string): { pack?: string; resolved: string } {
    const base = cdnBaseUrl.trim().replace(/\/+$/, '')
    if (src.startsWith('cats/outfits/')) {
      return { resolved: buildCdnUrl(base, src, cdnAssetHashes) }
    }
    if (src.startsWith('cats/sub/')) {
      return { pack: 'cathome', resolved: 'subpackages/cathome/' + src.slice('cats/sub/'.length) }
    }
    const m = /^puzzles\/level-(\d+)\.jpg$/.exec(src)
    if (!m) return { resolved: src }
    const id = Number(m[1])
    // 第 1–10 关保留在主包秒开可玩；第 11–184 关全部直连远端 HTTP/2 CDN 加载 1080×1920 超清原画。
    if (!Number.isInteger(id) || id <= 10) return { resolved: src }
    return { resolved: buildCdnUrl(base, src, cdnAssetHashes) }
  }

  function ensureSubpackage(pack: string): Promise<void> {
    if (!api.loadSubpackage) return Promise.resolve()
    let pending = loadedSubpackages.get(pack)
    if (!pending) {
      pending = new Promise<void>((resolve, reject) => {
        try {
          api.loadSubpackage!({
            name: pack,
            success: () => resolve(),
            fail: err => reject(err ?? new Error('分包加载失败 ' + pack))
          })
        } catch (err) {
          reject(err)
        }
      }).catch(err => {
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
    async loadImage(src) {
      const { pack, resolved } = resolveImageTarget(src)
      if (!resolved) throw new Error('远端 CDN 未配置 ' + src)
      if (pack) await ensureSubpackage(pack)
      return new Promise((resolve, reject) => {
        // 先注册回调再赋包内路径，兼容缓存命中时同步完成或异步 onload 两种宿主。
        const image = api.createImage()
        let settled = false
        const done = () => {
          if (settled) return
          settled = true
          resolve(image)
        }
        const fail = () => {
          if (settled) return
          settled = true
          reject(new Error('无法加载插画 ' + src))
        }
        image.onload = done
        image.onerror = fail
        image.src = resolved
        const loaded = image as HTMLImageElement & { complete?: boolean }
        if (loaded.complete && (loaded.width || loaded.naturalWidth || 0) > 0 && (loaded.height || loaded.naturalHeight || 0) > 0) {
          done()
        }
      })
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
      try {
        if (!ad) {
          const instance = api.createRewardedVideoAd({ adUnitId })
          // 单例事件只绑定一次；广告中断、旧版空回执均不能当作完整观看。
          instance.onClose(result => finishAd?.(result?.isEnded === true))
          instance.onError(() => finishAd?.(false))
          ad = instance
        }
        const instance = ad
        return await new Promise<boolean>(resolve => {
          const finish = (ok: boolean) => {
            if (finishAd === finish) finishAd = undefined
            resolve(ok)
          }
          finishAd = finish
          void Promise.resolve().then(() => instance.load()).then(() => {
            if (finishAd === finish) return instance.show()
          }).catch(() => finish(false))
        })
      } catch { return false }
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
          manager.onStart(() => { recording = true; started?.(true); started = undefined })
          manager.onStop(res => endRecord(res?.videoPath))
          manager.onError(() => endRecord())
          recorder = manager
        }
        lastPath = undefined
        autoStop = onAutoStop
        return await new Promise<boolean>(resolve => {
          started = resolve
          recorder!.start({ duration: 300 })
        })
      } catch { endRecord(); return false }
    },
    async stopRecord() {
      if (!recording || stopped) return lastPath
      try {
        return await new Promise<string | undefined>(resolve => {
          stopped = resolve
          recorder!.stop()
        })
      } catch { endRecord(); return undefined }
    },
    share: ({ title, videoPath }) => hostResult((success, fail) => {
      if (!api.shareAppMessage) return fail()
      // 普通战绩没有视频字段，录屏分享才附加本地路径及话题。
      api.shareAppMessage({ title, success, fail, ...(videoPath ? {
        channel: 'video' as const, extra: { videoPath, videoTopics: ttConfig.videoTopics }
      } : {}) })
    })
  }
}
