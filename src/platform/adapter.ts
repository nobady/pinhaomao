import type { Sound } from '../core/audio'
import { createWebAdapter } from './webAdapter'
import { createTTAdapter, type MiniGame } from './ttAdapter'

export interface Screen {
  width: number; height: number; dpr: number
  left: number; top: number; right: number; bottom: number
  safeTop?: number
}
export interface Input {
  kind: 'down' | 'move' | 'up' | 'cancel'
  id: number; x: number; y: number
}
export interface EntryInfo { fromSidebar: boolean }
export interface ShareOptions { title: string; videoPath?: string }
export type VibrateStyle = 'light' | 'medium' | 'heavy'
export interface OffscreenCanvasLike {
  width: number
  height: number
  getContext(kind: '2d'): CanvasRenderingContext2D | null
}
export interface PlatformAdapter {
  // 小游戏只需实现二维画布接口，类型层也不要求宿主提供 WebGL。
  canvas: OffscreenCanvasLike
  // 可选离屏画布工厂：用于将高频滚屏静态图层烘焙为位图缓存，显著降低真机/小游戏每帧绘制开销。
  createCanvas?(width: number, height: number): OffscreenCanvasLike | undefined
  // 两端图片加载完成后均提供原始宽高，渲染按此取景。
  loadImage(src: string): Promise<HTMLImageElement>
  // 返回宿主实际注册的字体族，旧客户端缺少字体接口时沿用系统字体。
  loadFont?(src: string): Promise<string | undefined>
  // 可选远端 JSON 拉取与动态资源哈希合并：用于远端热更关卡清单（离线或宿主不支持时安全降级）。
  fetchJson?(path: string): Promise<unknown>
  mergeAssetHashes?(hashes: Readonly<Record<string, string>>): void
  // 只有确认才返回文字；宿主取消或不支持时保留原名。
  promptText(options: { title: string; value: string; maxLength: number }): Promise<string | undefined>
  screen(): Screen
  onResize(fn: () => void): void
  onInput(fn: (input: Input) => void): void
  onWheel?(fn: (deltaY: number) => void): void
  frame(fn: () => void): void
  read(key: string): string | undefined
  write(key: string, value: string): void
  vibrate(style?: VibrateStyle): void
  play(sound: Sound, pitchScale?: number): void
  setMuted(muted: boolean): void
  setAudioMuted?(musicMuted: boolean, sfxMuted: boolean): void
  unlockAudio(): void
  rewardedVideo(): Promise<boolean>
  sidebarStatus(): Promise<EntryInfo & { supported: boolean }>
  onShow(fn: (info: EntryInfo) => void): void
  onHide(fn: () => void): void
  navigateToSidebar(): Promise<boolean>
  // 宿主达到录制时长上限可能主动结束，保留视频供玩家手动分享。
  startRecord(onAutoStop?: (path?: string) => void): Promise<boolean>
  stopRecord(): Promise<string | undefined>
  share(options: ShareOptions): Promise<boolean>
}

// Web 与未配置广告位的开发包用定时回调模拟完整观看，由场景在回调成功后发放次数。
export const simulateVideo = () => new Promise<boolean>(resolve => setTimeout(() => resolve(true), 1400))
declare const tt: MiniGame | undefined
export function createPlatformAdapter(): PlatformAdapter {
  return typeof tt !== 'undefined' && typeof tt.createCanvas === 'function' ? createTTAdapter(tt) : createWebAdapter()
}
