import type { Breed } from './types'

// 音频资源相对路径表；核心层零 DOM/宿主依赖，供 Web 与抖音小游戏双端统一加载。
export const audioFiles = {
  bgm: 'audio/bgm.mp3',
  click: 'audio/click.mp3',
  select: 'audio/select.mp3',
  lift: 'audio/lift.mp3',
  drop: 'audio/drop.mp3',
  merge: 'audio/merge.mp3',
  hint: 'audio/hint.mp3',
  win: 'audio/win.mp3',
  purr: 'audio/purr.mp3',
  meowOrange: 'audio/meow-orange.mp3',
  meowRagdoll: 'audio/meow-ragdoll.mp3',
  meowCalico: 'audio/meow-calico.mp3',
  meowTuxedo: 'audio/meow-tuxedo.mp3',
  meowSiamese: 'audio/meow-siamese.mp3',
  meowSilver: 'audio/meow-silver.mp3',
  drink: 'audio/drink.mp3',
  eat: 'audio/eat.mp3',
  play: 'audio/play.mp3',
  equip: 'audio/equip.mp3',
  buy: 'audio/buy.mp3',
  adopt: 'audio/adopt.mp3'
} as const

export type AudioTrack = keyof typeof audioFiles
export type Sound = Exclude<AudioTrack, 'bgm'>

const BREED_MEOW: Record<Breed, Sound> = {
  orange: 'meowOrange',
  ragdoll: 'meowRagdoll',
  calico: 'meowCalico',
  tuxedo: 'meowTuxedo',
  siamese: 'meowSiamese',
  silver: 'meowSilver'
}

export const catMeowSound = (breed: Breed): Sound => BREED_MEOW[breed]
