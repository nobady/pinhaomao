import { audioFiles, type AudioTrack, type Sound } from '../core/audio'
import { simulateVideo, type EntryInfo, type Input, type PlatformAdapter, type VibrateStyle } from './adapter'

// 为短促的卡纸声留出动态余量。
const BGM_VOLUME = 0.15
const SFX_VOLUME = 0.58
const PRELOAD_SFX: Sound[] = ['click', 'select', 'lift', 'drop', 'merge']
const VIBRATE_PATTERN: Record<VibrateStyle, number | number[]> = {
  light: 8,
  medium: 18,
  heavy: [22, 40, 32]
}
const clampPitch = (pitch?: number) => {
  if (typeof pitch !== 'number' || !Number.isFinite(pitch)) return 1
  return Math.max(0.5, Math.min(2, pitch))
}

function getAudioContextCtor(): (typeof AudioContext) | undefined {
  if (typeof AudioContext === 'function') return AudioContext
  const win = typeof window !== 'undefined' ? (window as unknown as { webkitAudioContext?: typeof AudioContext }) : undefined
  return typeof win?.webkitAudioContext === 'function' ? win.webkitAudioContext : undefined
}

export function createWebAdapter(): PlatformAdapter {
  const canvas = document.querySelector<HTMLCanvasElement>('#game-canvas')!
  const showListeners: Array<(info: EntryInfo) => void> = []
  const hideListeners: Array<() => void> = []
  let fromSidebar = false
  let recording = false

  // Web Audio 缓存解码引擎（带 HTMLAudioElement 安全降级）。
  let audioCtx: AudioContext | undefined
  let bgmGain: GainNode | undefined
  let sfxGain: GainNode | undefined
  let bgmSource: AudioBufferSourceNode | undefined
  let bgmStarting = false
  let bgmFallback: HTMLAudioElement | undefined
  const activeFallbackSfx = new Set<HTMLAudioElement>()
  const buffers = new Map<AudioTrack, AudioBuffer>()
  const loading = new Map<AudioTrack, Promise<AudioBuffer | undefined>>()
  let webAudioUnavailable = false
  let musicMuted = false
  let sfxMuted = false
  let unlocked = false
  let hidden = typeof document !== 'undefined' && document.hidden === true

  function ensureContext(): AudioContext | undefined {
    if (webAudioUnavailable) return undefined
    if (audioCtx) return audioCtx
    const Ctor = getAudioContextCtor()
    if (!Ctor || typeof fetch !== 'function') {
      webAudioUnavailable = true
      return undefined
    }
    try {
      audioCtx = new Ctor()
      bgmGain = audioCtx.createGain()
      sfxGain = audioCtx.createGain()
      bgmGain.gain.value = musicMuted ? 0 : BGM_VOLUME
      sfxGain.gain.value = sfxMuted ? 0 : SFX_VOLUME
      bgmGain.connect(audioCtx.destination)
      sfxGain.connect(audioCtx.destination)
      return audioCtx
    } catch {
      webAudioUnavailable = true
      return undefined
    }
  }

  function loadBuffer(track: AudioTrack): Promise<AudioBuffer | undefined> {
    const cached = buffers.get(track)
    if (cached) return Promise.resolve(cached)
    const inflight = loading.get(track)
    if (inflight) return inflight
    const ctx = ensureContext()
    if (!ctx) return Promise.resolve(undefined)
    const task = fetch(audioFiles[track])
      .then(res => {
        if (!res.ok) throw new Error('HTTP ' + res.status)
        return res.arrayBuffer()
      })
      .then(raw => ctx.decodeAudioData(raw))
      .then(decoded => {
        buffers.set(track, decoded)
        return decoded
      })
      .catch(() => undefined)
      .finally(() => { loading.delete(track) })
    loading.set(track, task)
    return task
  }

  function stopBgmSource() {
    if (bgmSource) {
      try { bgmSource.stop() } catch { /* 已停止时忽略。 */ }
      try { bgmSource.disconnect() } catch { /* 已断开时忽略。 */ }
      bgmSource = undefined
    }
    bgmStarting = false
    if (bgmFallback) {
      try { bgmFallback.pause() } catch { /* 忽略宿主暂停异常。 */ }
    }
  }

  function startFallbackBgm() {
    if (typeof Audio !== 'function') return
    try {
      if (!bgmFallback) {
        bgmFallback = new Audio(audioFiles.bgm)
        bgmFallback.loop = true
      }
      bgmFallback.volume = BGM_VOLUME
      bgmFallback.muted = musicMuted
      void bgmFallback.play().catch(() => {})
    } catch { /* 音频不可用时保持静默。 */ }
  }

  function playFallbackSfx(sound: Sound, pitchScale = 1) {
    if (sfxMuted || hidden || typeof Audio !== 'function') return
    try {
      const audio = new Audio(audioFiles[sound])
      audio.volume = SFX_VOLUME
      audio.playbackRate = clampPitch(pitchScale)
      const cleanup = () => { activeFallbackSfx.delete(audio) }
      activeFallbackSfx.add(audio)
      audio.addEventListener?.('ended', cleanup, { once: true })
      audio.addEventListener?.('error', cleanup, { once: true })
      void audio.play().catch(cleanup)
    } catch { /* 音频能力受限时保持视觉反馈。 */ }
  }

  function syncBgm() {
    if (bgmGain) bgmGain.gain.value = musicMuted ? 0 : BGM_VOLUME
    if (sfxGain) sfxGain.gain.value = sfxMuted ? 0 : SFX_VOLUME
    if (!unlocked || musicMuted || hidden) {
      stopBgmSource()
      return
    }
    const ctx = ensureContext()
    if (!ctx) {
      startFallbackBgm()
      return
    }
    if (bgmSource || bgmStarting) {
      if (ctx.state === 'suspended') void ctx.resume().catch(() => {})
      return
    }
    bgmStarting = true
    const ready = ctx.state === 'suspended' ? ctx.resume().catch(() => {}) : Promise.resolve()
    void Promise.all([ready, loadBuffer('bgm')]).then(([, buf]) => {
      bgmStarting = false
      if (!unlocked || musicMuted || hidden || bgmSource) return
      if (!buf || !bgmGain) {
        startFallbackBgm()
        return
      }
      try {
        const src = ctx.createBufferSource()
        src.buffer = buf
        src.loop = true
        src.connect(bgmGain)
        src.start(0)
        bgmSource = src
      } catch {
        startFallbackBgm()
      }
    })
  }

  function startSfxBuffer(ctx: AudioContext, buf: AudioBuffer, pitchScale = 1) {
    if (sfxMuted || hidden || !sfxGain) return
    try {
      const src = ctx.createBufferSource()
      src.buffer = buf
      src.playbackRate.value = clampPitch(pitchScale)
      src.connect(sfxGain)
      src.start(0)
    } catch { /* 忽略异常避免打断交互。 */ }
  }

  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        hidden = true
        if (audioCtx?.state === 'running') void audioCtx.suspend().catch(() => {})
        if (bgmFallback) {
          try { bgmFallback.pause() } catch { /* 忽略。 */ }
        }
        for (const fn of hideListeners) fn()
      } else {
        hidden = false
        if (unlocked && !musicMuted) {
          if (audioCtx?.state === 'suspended') void audioCtx.resume().catch(() => {})
          syncBgm()
        }
        for (const fn of showListeners) fn({ fromSidebar })
      }
    })
  }

  return {
    canvas,
    createCanvas(width, height) {
      if (typeof document === 'undefined' || typeof document.createElement !== 'function') return undefined
      const off = document.createElement('canvas')
      off.width = width
      off.height = height
      return off
    },
    promptText({title,value,maxLength}) {
      return new Promise(resolve => {
        // 原生模态框托管焦点和背景隔离，仅在输入期间挂载。
        const dialog = document.createElement('dialog')
        dialog.className = 'name-dialog'
        dialog.setAttribute('aria-label',title)
        const label = document.createElement('label')
        label.textContent = title
        const input = document.createElement('input')
        input.type = 'text'
        input.autocomplete = 'off'
        input.enterKeyHint = 'done'
        input.value = value
        label.append(input)
        const actions = document.createElement('div')
        const cancel = document.createElement('button'), confirm = document.createElement('button')
        cancel.textContent = '取消'
        confirm.textContent = '确定'
        actions.append(cancel,confirm)
        dialog.append(label,actions)
        document.body.append(dialog)
        const limit = () => {
          // 与核心按码点计数一致，保留编辑中光标，并允许输入法先完成组词。
          const chars = Array.from(input.value)
          if (chars.length > maxLength) input.value = chars.slice(0,maxLength).join('')
        }
        let composing = false
        input.addEventListener('compositionstart', () => { composing = true })
        input.addEventListener('compositionend', () => { composing = false; limit() })
        input.oninput = () => { if (!composing) limit() }
        const finish = (confirmed: boolean) => {
          limit()
          dialog.remove()
          resolve(confirmed ? input.value : undefined)
        }
        confirm.onclick = () => finish(true)
        cancel.onclick = () => finish(false)
        dialog.oncancel = e => { e.preventDefault(); finish(false) }
        input.onkeydown = e => {
          if (composing || e.isComposing || e.keyCode === 229) return
          if (e.key === 'Enter') { e.preventDefault(); finish(true) }
        }
        dialog.onclick = e => {
          const r = dialog.getBoundingClientRect()
          if (e.target === dialog && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) finish(false)
        }
        try {
          limit()
          dialog.showModal()
          input.focus()
          input.select()
        } catch { finish(false) }
      })
    },
    async loadFont(src) {
      try {
        // 内嵌浏览器可能只提供部分字体 API，注册完成前继续使用系统字体。
        if (typeof FontFace === 'undefined' || typeof document === 'undefined' || !document.fonts) return undefined
        const face = new FontFace('PinhaomaoRound', `url(${src})`)
        await face.load()
        document.fonts.add(face)
        return 'PinhaomaoRound'
      } catch {
        // 加载失败或页面不允许注册字体时，不中断游戏启动。
        return undefined
      }
    },
    loadImage(src) {
      return new Promise((resolve, reject) => {
        // Web 端与本地预览无独立 cards/ 静态目录，自动复用本地 puzzles/ 原画路径。
        const resolved = src.startsWith('cards/') ? 'puzzles/' + src.slice('cards/'.length) : src
        // 先注册回调再赋包内路径，兼容缓存命中时立即完成的宿主。
        const image = new Image()
        image.onload = () => resolve(image)
        image.onerror = () => reject(new Error('无法加载插画 ' + src))
        image.src = resolved
      })
    },
    screen() {
      const { width, height } = canvas.getBoundingClientRect()
      const style = getComputedStyle(canvas)
      const inset = (side: string) => parseFloat(style.getPropertyValue('--safe-' + side)) || 0
      return { width, height, dpr: window.devicePixelRatio || 1, left: inset('left'), top: inset('top'),
        right: width - inset('right'), bottom: height - inset('bottom') }
    },
    onResize(fn) { window.addEventListener('resize', fn) },
    onInput(fn) {
      const listen = (event: string, kind: Input['kind']) =>
        canvas.addEventListener(event, e => {
          const p = e as PointerEvent
          if (kind === 'down') {
            if (p.button !== 0) return
            canvas.setPointerCapture(p.pointerId)
          }
          // 捕获后即使离开画布也能收到松手，避免拖拽状态悬挂。
          const rect = canvas.getBoundingClientRect()
          fn({ kind, id: p.pointerId, x: p.clientX-rect.left, y: p.clientY-rect.top })
        })
      listen('pointerdown', 'down')
      listen('pointermove', 'move')
      listen('pointerup', 'up')
      listen('pointercancel', 'cancel')
    },
    onWheel(fn) {
      canvas.addEventListener?.('wheel', e => {
        const w = e as WheelEvent
        if (typeof w.preventDefault === 'function') w.preventDefault()
        fn(w.deltaY)
      }, { passive: false })
    },
    frame(fn) { window.requestAnimationFrame(fn) },
    read(k) { try { return localStorage.getItem(k) ?? undefined } catch { return undefined } },
    write(k, v) { try { localStorage.setItem(k, v) } catch { /* 隐私模式仍允许本局游玩。 */ } },
    vibrate(style: VibrateStyle = 'light') { navigator.vibrate?.(VIBRATE_PATTERN[style]) },
    unlockAudio() {
      unlocked = true
      const ctx = ensureContext()
      if (ctx?.state === 'suspended') void ctx.resume().catch(() => {})
      syncBgm()
      if (ctx) {
        for (const key of PRELOAD_SFX) void loadBuffer(key)
      }
    },
    setAudioMuted(nextMusic, nextSfx) {
      musicMuted = nextMusic
      sfxMuted = nextSfx
      if (sfxMuted) {
        for (const el of [...activeFallbackSfx]) {
          activeFallbackSfx.delete(el)
          try { el.pause() } catch { /* 忽略。 */ }
        }
      }
      syncBgm()
    },
    setMuted(next) {
      musicMuted = next
      sfxMuted = next
      if (sfxMuted) {
        for (const el of [...activeFallbackSfx]) {
          activeFallbackSfx.delete(el)
          try { el.pause() } catch { /* 忽略。 */ }
        }
      }
      syncBgm()
    },
    play(sound, pitchScale = 1) {
      if (sfxMuted || hidden) return
      const rate = clampPitch(pitchScale)
      const ctx = ensureContext()
      if (!ctx) {
        playFallbackSfx(sound, rate)
        return
      }
      const cached = buffers.get(sound)
      if (cached && ctx.state === 'running') {
        startSfxBuffer(ctx, cached, rate)
        return
      }
      // 首次点击先等待 resume 与解码完成再起播，彻底避免丢音。
      const ready = ctx.state === 'suspended' ? ctx.resume().catch(() => {}) : Promise.resolve()
      void Promise.all([ready, loadBuffer(sound)]).then(([, buf]) => {
        if (sfxMuted || hidden) return
        if (buf) startSfxBuffer(ctx, buf, rate)
        else playFallbackSfx(sound, rate)
      })
    },
    rewardedVideo: simulateVideo,
    sidebarStatus: async () => ({ supported: true, fromSidebar }),
    onShow(fn) { showListeners.push(fn) },
    onHide(fn) { hideListeners.push(fn) },
    async navigateToSidebar() {
      // 浏览器没有宿主侧边栏，用相同的前台事件驱动领奖资格。
      fromSidebar = true
      for (const fn of showListeners) fn({ fromSidebar })
      return true
    },
    async startRecord() {
      if (recording) return false
      recording = true
      return true
    },
    async stopRecord() {
      if (!recording) return undefined
      recording = false
      return 'mock-cat-video.mp4'
    },
    async fetchJson(path) {
      if (typeof fetch !== 'function') throw new Error('fetch 不可用')
      const cleanPath = path.replace(/^\/+/, '')
      const res = await fetch(`./${cleanPath}?t=${Date.now()}`, { cache: 'no-store' })
      if (!res.ok) throw new Error('HTTP ' + res.status)
      return await res.json()
    },
    share: async () => true
  }
}
