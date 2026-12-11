import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { audioFiles, catMeowSound, type AudioTrack } from '../src/core/audio'
import { breeds } from '../src/data/cats'

const EXPECTED_TRACKS: AudioTrack[] = [
  'bgm', 'click', 'select', 'lift', 'drop', 'merge', 'hint',
  'win', 'purr', 'meowOrange', 'meowRagdoll', 'meowCalico', 'meowTuxedo', 'meowSiamese', 'meowSilver',
  'drink', 'eat', 'play', 'equip', 'buy', 'adopt'
]
const AUDIO_DIR = join(process.cwd(), 'public', 'audio')
const MAX_TOTAL_BYTES = 350_000

describe('音频资产清单与格式校验', () => {
  it('audioFiles 完整导出全部 21 组音频且与 public/audio/ 文件完全一致，6 品种各有专属喵叫', () => {
    const keys = Object.keys(audioFiles).sort()
    expect(keys).toEqual([...EXPECTED_TRACKS].sort())
    expect(keys).toHaveLength(21)
    expect(new Set(breeds.map(b => catMeowSound(b.id))).size).toBe(breeds.length)

    const diskFiles = readdirSync(AUDIO_DIR).filter(f => !f.startsWith('.')).sort()
    const mappedFiles = Object.values(audioFiles).map(p => {
      expect(p.startsWith('audio/')).toBe(true)
      return p.slice('audio/'.length)
    }).sort()
    expect(diskFiles).toEqual(mappedFiles)
  })

  it('21 首均为 44.1 kHz 单声道 MP3，总大小严格低于 350 KB', () => {
    let totalBytes = 0
    for (const relPath of Object.values(audioFiles)) {
      expect(relPath.endsWith('.mp3')).toBe(true)
      const buf=readFileSync(join(process.cwd(),'public',relPath))
      totalBytes+=buf.length
      // ID3 标签使用每字节七位的长度；越过元数据后检查首个 MPEG 音频帧。
      const start=buf.toString('ascii',0,3)==='ID3'
        ? 10+buf.subarray(6,10).reduce((n,b)=>n*128+b,0) : 0
      expect(buf[start]).toBe(0xff)
      expect(buf[start+1]&0xfe).toBe(0xfa) // MPEG-1 Layer III
      expect(buf[start+2]&0x0c).toBe(0) // 44.1 kHz
      expect(buf[start+3]>>6).toBe(3) // 单声道
      // ffmpeg 单声道帧内的 Info 头记录帧数，允许编码器首尾填充两帧。
      const info=start+21
      expect(buf.toString('ascii',info,info+4)).toBe('Info')
      const duration=buf.readUInt32BE(info+8)*1152/44100
      const target: Record<string, [number, number]>={
        bgm:[16,24], click:[.16,.35], select:[.02,.12], lift:[.03,.14], drop:[.03,.24], merge:[.20,.45]
      }
      const name=relPath.slice(6,-4)
      if (name==='lift') {
        // 扣除编码延迟与填充，验证真正播放的棉垫轻触长度，避免退回 58ms 摩擦声。
        const packed=buf.readUIntBE(info+141,3)
        const samples=buf.readUInt32BE(info+8)*1152-(packed>>12)-(packed&0xfff)
        expect(samples/44100).toBeCloseTo(.038,4)
      }
      if (name in target) {
        const [minSec, maxSec]=target[name]
        expect(duration).toBeGreaterThanOrEqual(minSec)
        expect(duration).toBeLessThanOrEqual(maxSec)
      }
    }
    expect(totalBytes).toBeLessThan(MAX_TOTAL_BYTES)
  })
})
