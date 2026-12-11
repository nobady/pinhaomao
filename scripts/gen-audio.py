#!/usr/bin/env python3
"""
《拼好猫》柔和疗愈钢琴轻音乐 & 丝滑翻书“唰~”解压 ASMR 拼图音效合成脚本（44.1 kHz MP3）
- 拼图手感：基于逐采样动态扫频状态变量滤波器（SVF）合成真实画册翻书“唰——”空气流动感：
  轻巧揭页（lift/select）、丝滑单页翻落（drop）、多页“唰啦——”连翻合体+轻亮水晶泛音（merge），
  保留清透丝滑纸面空气感，彻底杜绝闷糊、卡顿敲击或刺耳白噪刮擦。
"""
from __future__ import annotations

import math
import random
import shutil
import struct
import subprocess
import tempfile
import wave
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "public" / "audio"
SFX_SRC = ROOT / "scripts" / "sfx-src"
TWO_PI = 2.0 * math.pi


def clamp(v: float, lo: float = -1.0, hi: float = 1.0) -> float:
    return lo if v < lo else (hi if v > hi else v)


def note_hz(name: str) -> float:
    semis = {"C": 0, "D": 2, "E": 4, "F": 5, "G": 7, "A": 9, "B": 11}
    base = semis[name[0]]
    idx = 1
    if len(name) > 2 and name[1] in "#b":
        base += 1 if name[1] == "#" else -1
        idx = 2
    octave = int(name[idx:])
    midi = (octave + 1) * 12 + base
    return 440.0 * (2.0 ** ((midi - 69) / 12.0))


def biquad_lowpass(samples: list[float], sr: int, cutoff: float, q: float = 0.707) -> list[float]:
    w0 = TWO_PI * min(cutoff, sr * 0.44) / sr
    cos_w0 = math.cos(w0)
    alpha = math.sin(w0) / (2.0 * q)
    b0 = (1.0 - cos_w0) * 0.5
    b1 = 1.0 - cos_w0
    b2 = b0
    a0 = 1.0 + alpha
    a1 = -2.0 * cos_w0
    a2 = 1.0 - alpha
    inv = 1.0 / a0
    b0 *= inv; b1 *= inv; b2 *= inv; a1 *= inv; a2 *= inv
    out = [0.0] * len(samples)
    x1 = x2 = y1 = y2 = 0.0
    for i, x0 in enumerate(samples):
        y0 = b0 * x0 + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2
        out[i] = y0
        x2, x1 = x1, x0
        y2, y1 = y1, y0
    return out


def biquad_bandpass(samples: list[float], sr: int, center: float, q: float = 1.2) -> list[float]:
    w0 = TWO_PI * min(center, sr * 0.44) / sr
    alpha = math.sin(w0) / (2.0 * max(q, 0.3))
    a0 = 1.0 + alpha
    b0 = alpha / a0
    b2 = -alpha / a0
    a1 = (-2.0 * math.cos(w0)) / a0
    a2 = (1.0 - alpha) / a0
    out = [0.0] * len(samples)
    x1 = x2 = y1 = y2 = 0.0
    for i, x0 in enumerate(samples):
        y0 = b0 * x0 + b2 * x2 - a1 * y1 - a2 * y2
        out[i] = y0
        x2, x1 = x1, x0
        y2, y1 = y1, y0
    return out


def biquad_highpass(samples: list[float], sr: int, cutoff: float, q: float = 0.707) -> list[float]:
    w0 = TWO_PI * min(cutoff, sr * 0.44) / sr
    cos_w0 = math.cos(w0)
    alpha = math.sin(w0) / (2.0 * q)
    b0 = (1.0 + cos_w0) * 0.5
    b1 = -(1.0 + cos_w0)
    b2 = b0
    a0 = 1.0 + alpha
    a1 = -2.0 * cos_w0
    a2 = 1.0 - alpha
    inv = 1.0 / a0
    b0 *= inv; b1 *= inv; b2 *= inv; a1 *= inv; a2 *= inv
    out = [0.0] * len(samples)
    x1 = x2 = y1 = y2 = 0.0
    for i, x0 in enumerate(samples):
        y0 = b0 * x0 + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2
        out[i] = y0
        x2, x1 = x1, x0
        y2, y1 = y1, y0
    return out


def soft_reverb(samples: list[float], sr: int, wet: float = 0.24, wrap: bool = False, lp_hz: float = 4200.0) -> list[float]:
    """Lightweight multi-tap airy room reverb without dull low-mid mud."""
    n = len(samples)
    taps = [
        (int(sr * 0.023), 0.40),
        (int(sr * 0.041), 0.31),
        (int(sr * 0.067), 0.22),
        (int(sr * 0.097), 0.15),
        (int(sr * 0.137), 0.10),
    ]
    rev = [0.0] * n
    for delay, gain in taps:
        if delay >= n:
            continue
        if wrap:
            for i in range(n):
                rev[(i + delay) % n] += samples[i] * gain
        else:
            for i in range(n - delay):
                rev[i + delay] += samples[i] * gain
    rev = biquad_lowpass(rev, sr, lp_hz)
    dry = 1.0 - wet * 0.32
    return [samples[i] * dry + rev[i] * wet for i in range(n)]


def fade_edges(samples: list[float], sr: int, fi_ms: float = 3.0, fo_ms: float = 18.0) -> list[float]:
    n = len(samples)
    fi = min(n // 2, int(sr * fi_ms / 1000.0))
    fo = min(n // 2, int(sr * fo_ms / 1000.0))
    out = list(samples)
    for i in range(fi):
        out[i] *= 0.5 - 0.5 * math.cos(math.pi * i / max(1, fi))
    for i in range(fo):
        out[n - 1 - i] *= 0.5 - 0.5 * math.cos(math.pi * i / max(1, fo))
    return out


def normalize(samples: list[float], peak: float = 0.85) -> list[float]:
    mx = max((abs(s) for s in samples), default=1e-6)
    if mx < 1e-6:
        return samples
    sc = peak / mx
    return [clamp(s * sc) for s in samples]


def mix_into(dst: list[float], start: int, src: list[float], gain: float = 1.0, wrap: bool = False) -> None:
    n = len(dst)
    if wrap:
        for i, s in enumerate(src):
            dst[(start + i) % n] += s * gain
    else:
        end = min(n, start + len(src))
        for i in range(max(0, start), end):
            dst[i] += src[i - start] * gain


def felt_piano_note(sr: int, freq: float, dur: float, vel: float = 1.0, decay_rate: float = 1.65) -> list[float]:
    """
    Warm studio felt-piano voice with realistic unison string detuning (+0.32Hz / -0.28Hz).
    Unison string chorus eliminates synthetic 'duang' tone and creates silky acoustic warmth.
    """
    n = int(sr * dur)
    nyq = sr * 0.44
    # Pure acoustic piano harmonic series with gentle felt-hammer rolloff
    harmonics = [
        (1.0, 1.00, decay_rate * 0.85),
        (2.0, 0.34, decay_rate * 1.45),
        (3.0, 0.13, decay_rate * 2.25),
        (4.0, 0.045, decay_rate * 3.10),
        (5.0, 0.015, decay_rate * 4.20),
    ]
    out = [0.0] * n
    attack = 0.014  # Soft felt hammer (zero harsh click or percussive duang)
    detune_a = freq + 0.32
    detune_b = max(20.0, freq - 0.28)
    for i in range(n):
        t = i / sr
        atk = 1.0 if t >= attack else 0.5 - 0.5 * math.cos(math.pi * t / attack)
        # Smooth release fade in final 18%
        rel = 1.0 if t < dur * 0.82 else max(0.0, (dur - t) / (dur * 0.18))
        # Dual unison strings on fundamental for lush real-piano body
        val = 0.52 * (math.sin(TWO_PI * detune_a * t) + math.sin(TWO_PI * detune_b * t)) * math.exp(-decay_rate * 0.82 * t)
        for ratio, amp, dec in harmonics[1:]:
            pf = freq * ratio
            if pf < nyq:
                val += amp * math.sin(TWO_PI * pf * t + ratio * 0.4) * math.exp(-dec * t)
        out[i] = val * atk * rel * vel
    return out


def soft_harp_note(sr: int, freq: float, dur: float, vel: float = 1.0) -> list[float]:
    """Silky orchestral harp pluck — clear, sweet, airy, zero metallic shriek, zero rubbery duang."""
    n = int(sr * dur)
    nyq = sr * 0.45
    out = [0.0] * n
    attack = 0.005
    for i in range(n):
        t = i / sr
        atk = 1.0 if t >= attack else 0.5 - 0.5 * math.cos(math.pi * t / attack)
        rel = 1.0 if t < dur * 0.78 else max(0.0, (dur - t) / (dur * 0.22))
        val = (
            0.55 * (math.sin(TWO_PI * (freq + 0.25) * t) + math.sin(TWO_PI * (freq - 0.25) * t)) * math.exp(-4.2 * t)
            + (0.32 * math.sin(TWO_PI * freq * 2.0 * t + 0.3) * math.exp(-7.5 * t) if freq * 2.0 < nyq else 0.0)
            + (0.11 * math.sin(TWO_PI * freq * 3.0 * t + 0.7) * math.exp(-12.5 * t) if freq * 3.0 < nyq else 0.0)
            + (0.04 * math.sin(TWO_PI * freq * 4.0 * t + 1.1) * math.exp(-18.0 * t) if freq * 4.0 < nyq else 0.0)
        )
        out[i] = val * atk * rel * vel
    return out


def warm_strings_chord(sr: int, freqs: list[float], dur: float, vel: float = 0.20) -> list[float]:
    """Velvety slow-blooming strings cushion with subtle ensemble chorus."""
    n = int(sr * dur)
    out = [0.0] * n
    inv_len = 1.0 / max(1, len(freqs))
    for i in range(n):
        t = i / sr
        u = t / dur
        # Very gentle arch envelope (zero percussive attack)
        env = (math.sin(math.pi * u) ** 1.45)
        s = 0.0
        for idx, f in enumerate(freqs):
            df = 0.45 + idx * 0.12
            s += 0.5 * (math.sin(TWO_PI * (f + df) * t) + math.sin(TWO_PI * (f - df) * t))
            s += 0.14 * math.sin(TWO_PI * f * 2.0 * t + idx)
        out[i] = s * inv_len * env * vel
    return out


def kalimba_crystal(sr: int, freq: float, dur: float, vel: float = 1.0) -> list[float]:
    """Bright, sparkling crystal-kalimba / celesta pluck — crisp, airy, stress-relieving, zero harshness or duang."""
    n = max(64, int(sr * dur))
    nyq = sr * 0.46
    out = [0.0] * n
    attack = 0.0024  # Crisp 2.4ms mallet transient for instant clarity
    for i in range(n):
        t = i / sr
        atk = 1.0 if t >= attack else 0.5 - 0.5 * math.cos(math.pi * t / attack)
        rel = 1.0 if t < dur * 0.76 else max(0.0, (dur - t) / (dur * 0.24))
        val = (
            0.54 * (math.sin(TWO_PI * (freq + 0.35) * t) + math.sin(TWO_PI * (freq - 0.30) * t)) * math.exp(-5.4 * t)
            + (0.36 * math.sin(TWO_PI * freq * 2.0 * t + 0.25) * math.exp(-9.2 * t) if freq * 2.0 < nyq else 0.0)
            + (0.16 * math.sin(TWO_PI * freq * 3.0 * t + 0.65) * math.exp(-15.5 * t) if freq * 3.0 < nyq else 0.0)
            + (0.06 * math.sin(TWO_PI * freq * 4.0 * t + 1.05) * math.exp(-24.0 * t) if freq * 4.0 < nyq else 0.0)
        )
        out[i] = val * atk * rel * vel
    return out


def bubble_pop(sr: int, dur_ms: float, f_start: float, f_end: float, click_hz: float, seed: int, peak: float = 0.78) -> list[float]:
    """Glossy, crisp, buoyant water-bubble / PBT keycap pop — light, tactile, zero dullness or paper scrape."""
    n = max(64, round(sr * dur_ms / 1000.0))
    rng = random.Random(seed)
    # Ultra-short 3.5ms bright tactile tick (zero lingering hiss/scrape)
    tick_raw = [rng.uniform(-1.0, 1.0) * math.exp(-(i / sr) * 520.0) for i in range(n)]
    tick = biquad_bandpass(tick_raw, sr, click_hz, 1.8)
    out = [0.0] * n
    phase = 0.0
    dur = n / sr
    for i in range(n):
        t = i / sr
        u = min(1.0, t / max(1e-6, dur))
        # Fast smooth upward pop curve
        freq = f_start + (f_end - f_start) * (1.0 - math.exp(-u * 5.2))
        phase += TWO_PI * freq / sr
        env = (0.5 - 0.5 * math.cos(math.pi * min(1.0, t / 0.0018))) * math.exp(-t * 92.0)
        body = (0.76 * math.sin(phase) + 0.24 * math.sin(phase * 2.0 + 0.35)) * env
        out[i] = body + tick[i] * 0.42
    out = biquad_highpass(out, sr, 240.0)
    out = biquad_lowpass(out, sr, 7000.0)
    return normalize(fade_edges(out, sr, 0.8, 7.0), peak=peak)


def ceramic_snap(sr: int, dur_ms: float, body_hz: float, click_hz: float, seed: int, peak: float = 0.86) -> list[float]:
    """Addictive glossy mahjong / magnetic ceramic tile snap — crisp ASMR 'clack-pop', zero dull mud."""
    n = max(64, round(sr * dur_ms / 1000.0))
    rng = random.Random(seed)
    # Tight 4ms high-definition edge snap
    noise = [rng.uniform(-1.0, 1.0) * math.exp(-(i / sr) * 440.0) for i in range(n)]
    transient = biquad_bandpass(noise, sr, click_hz, 1.5)
    out = [0.0] * n
    phase = 0.0
    for i in range(n):
        t = i / sr
        # Slight crisp pitch settle (ceramic tile seating into slot)
        f = body_hz * (1.0 + 0.22 * math.exp(-t * 165.0))
        phase += TWO_PI * f / sr
        atk = 1.0 if t >= 0.0008 else t / 0.0008
        tile = (
            0.70 * math.sin(phase) * math.exp(-t * 62.0)
            + 0.42 * math.sin(phase * 2.24 + 0.3) * math.exp(-t * 108.0)
            + 0.18 * math.sin(phase * 3.55 + 0.8) * math.exp(-t * 175.0)
        ) * atk
        out[i] = tile + transient[i] * 0.72
    out = biquad_highpass(out, sr, 240.0)
    out = biquad_lowpass(out, sr, 7600.0)
    return normalize(fade_edges(out, sr, 0.6, 8.0), peak=peak)


def wood_tap(sr: int, dur_ms: float, body_hz: float, click_hz: float, seed: int, peak: float = 0.78) -> list[float]:
    """Clean, clearly audible dry wooden jigsaw tile tap — crisp tactile click without musical pitch."""
    n = max(64, int(sr * dur_ms / 1000.0))
    rng = random.Random(seed)
    noise = [rng.uniform(-1.0, 1.0) * math.exp(-(i / sr) * 320.0) for i in range(n)]
    transient = biquad_bandpass(noise, sr, click_hz, 1.5)
    out = [0.0] * n
    for i in range(n):
        t = i / sr
        wood = (
            0.64 * math.sin(TWO_PI * body_hz * t) * math.exp(-t * 105.0)
            + 0.34 * math.sin(TWO_PI * body_hz * 2.15 * t) * math.exp(-t * 175.0)
        )
        out[i] = wood + transient[i] * 0.90
    return normalize(fade_edges(biquad_lowpass(biquad_highpass(out, sr, 200.0), sr, 6200.0), sr, 0.7, 8.0), peak=peak)


def paper_slide(sr: int, dur_ms: float, center_hz: float, seed: int, peak: float = 0.64) -> list[float]:
    """Soft airy cardstock lift brush."""
    n = max(64, int(sr * dur_ms / 1000.0))
    rng = random.Random(seed)
    raw = [rng.uniform(-1.0, 1.0) for _ in range(n)]
    p0 = p1 = p2 = 0.0
    for i, w in enumerate(raw):
        p0 = 0.997 * p0 + 0.099 * w
        p1 = 0.963 * p1 + 0.296 * w
        p2 = 0.570 * p2 + 1.052 * w
        raw[i] = p0 + p1 + p2 + 0.185 * w
    band = biquad_bandpass(raw, sr, center_hz, 0.95)
    for i in range(n):
        u = i / n
        band[i] *= math.sin(math.pi * u) ** 1.35
    return normalize(fade_edges(band, sr, 2.0, 10.0), peak=peak)


# =====================================================================
# 1. Soothing Miyazaki-Style Soft Felt-Piano & Warm Strings BGM (~21.8s)
#    8 bars @ 88 BPM in F Major — lyrical, velvety, dreamy, zero "duang"!
# =====================================================================
def gen_bgm(sr: int) -> list[float]:
    bpm = 88.0
    beat = 60.0 / bpm
    total_beats = 32  # 8 bars of 4/4 -> 21.818 s
    n = int(round(total_beats * beat * sr))
    buf = [0.0] * n

    # Warm F-major dreamy ballad progression:
    # Fmaj7 - Dm7 - Bbmaj7 - C9 | Am7 - Dm7 - Gm7 - C7
    chords = [
        (0,  ["F3", "C4", "E4", "A4"], ["F3", "A3", "C4"]),
        (4,  ["D3", "A3", "C4", "F4"], ["D3", "F3", "A3"]),
        (8,  ["Bb2", "F3", "A3", "D4"], ["F3", "A3", "D4"]),
        (12, ["C3", "G3", "Bb3", "E4"], ["E3", "G3", "C4"]),
        (16, ["A2", "E3", "G3", "C4"], ["E3", "G3", "C4"]),
        (20, ["D3", "A3", "C4", "F4"], ["D3", "F3", "A3"]),
        (24, ["G2", "D3", "F3", "Bb3"], ["D3", "F3", "Bb3"]),
        (28, ["C3", "G3", "Bb3", "E4"], ["E3", "G3", "Bb3"]),
    ]

    for start_beat, p_notes, s_notes in chords:
        # Whisper-soft breathing strings cushion
        pad = warm_strings_chord(sr, [note_hz(x) for x in s_notes], beat * 4.4, vel=0.16)
        mix_into(buf, int(round(start_beat * beat * sr)), pad, 1.0, wrap=True)

        # Flowing legato left-hand felt piano broken chords (gentle, unhurried)
        lh = [(0.0, 0, 0.30, 2.4), (1.0, 1, 0.22, 2.0), (2.0, 2, 0.24, 2.0), (3.0, 3, 0.20, 1.8)]
        for off, idx, vel, dbeats in lh:
            tone = felt_piano_note(sr, note_hz(p_notes[idx]), dbeats * beat, vel=vel, decay_rate=1.35)
            mix_into(buf, int(round((start_beat + off) * beat * sr)), tone, 1.0, wrap=True)

    # Gentle, singing, lyrical felt-piano right-hand melody (F Major)
    melody = [
        # Bar 1 (Fmaj7)
        (0.5, "A4", 1.4, 0.38), (1.5, "C5", 1.2, 0.42), (2.5, "D5", 1.5, 0.44), (3.5, "C5", 1.0, 0.36),
        # Bar 2 (Dm7)
        (4.0, "A4", 1.8, 0.40), (5.5, "G4", 1.2, 0.35), (6.5, "F4", 2.0, 0.38),
        # Bar 3 (Bbmaj7)
        (8.5, "D4", 1.2, 0.34), (9.5, "F4", 1.3, 0.38), (10.5, "A4", 1.5, 0.42), (11.5, "G4", 1.1, 0.36),
        # Bar 4 (C9) - warm breath
        (12.0, "G4", 2.4, 0.38), (14.5, "A4", 1.1, 0.34), (15.5, "Bb4", 1.0, 0.36),
        # Bar 5 (Am7) - gentle lift
        (16.0, "C5", 1.6, 0.42), (17.5, "E5", 1.3, 0.44), (18.5, "D5", 1.3, 0.40), (19.5, "C5", 1.0, 0.36),
        # Bar 6 (Dm7)
        (20.0, "A4", 1.6, 0.40), (21.5, "C5", 1.2, 0.38), (22.5, "A4", 1.3, 0.36), (23.5, "G4", 1.0, 0.34),
        # Bar 7 (Gm7)
        (24.0, "F4", 1.2, 0.38), (25.0, "G4", 1.2, 0.40), (26.0, "A4", 1.3, 0.42), (27.0, "Bb4", 1.3, 0.40),
        # Bar 8 (C7 -> smooth resolution into Bar 1 A4)
        (28.0, "G4", 2.0, 0.38), (30.0, "A4", 1.3, 0.36), (31.0, "G4", 1.3, 0.32),
    ]
    for sb, pitch, dbeats, vel in melody:
        tone = felt_piano_note(sr, note_hz(pitch), dbeats * beat, vel=vel, decay_rate=1.45)
        mix_into(buf, int(round(sb * beat * sr)), tone, 1.0, wrap=True)

    buf = soft_reverb(buf, sr, wet=0.24, wrap=True, lp_hz=4200.0)
    buf = biquad_lowpass(buf, sr, 5000.0)
    return normalize(buf, peak=0.74)


# =====================================================================
# 2. Crisp, Sparkling, Stress-Relieving ASMR Puzzle & Cat Care SFX
# =====================================================================
def foley(sr: int, name: str, max_ms: float = 0.0, exact_ms: float = 0.0, peak: float = 0.86, saturate: bool = True) -> list[float]:
    """解码 CC0 实录音效，去掉前后静音并做短淡入淡出与归一化。"""
    ffmpeg = shutil.which("ffmpeg")
    if not ffmpeg:
        raise SystemExit("解码实录音效需要 ffmpeg")
    src = SFX_SRC / (name if "." in name else f"{name}.ogg")
    raw = subprocess.check_output([ffmpeg, "-v", "error", "-i", str(src),
                                   "-f", "s16le", "-ac", "1", "-ar", str(sr), "-"])
    s = [v / 32768.0 for v in struct.unpack(f"<{len(raw)//2}h", raw)]
    pk = max((abs(v) for v in s), default=1e-6)
    active = [i for i, v in enumerate(s) if abs(v) >= pk * 0.035]
    start = max(0, active[0] - int(sr * 0.002))
    end = min(len(s), active[-1] + int(sr * 0.005))
    out = s[start:end]
    if exact_ms > 0.0:
        n = round(sr * exact_ms / 1000.0)
        out = (out + [0.0] * n)[:n]
    elif max_ms > 0.0:
        out = out[:round(sr * max_ms / 1000.0)]
    out = biquad_highpass(out, sr, 180.0)
    # 实录瞬态峰值很尖，先做柔和饱和压峰，让整体响度与其它音效接近（不改变音色）。
    if saturate:
        out = normalize(out, peak=1.0)
        out = [math.tanh(v * 2.4) / math.tanh(2.4) for v in out]
    return normalize(fade_edges(out, sr, 1.5, 8.0), peak=peak)


def pink_noise(n: int, seed: int) -> list[float]:
    """Smooth Paul-Kellet pink noise — warm, silky air texture with zero harsh metallic grit."""
    rng = random.Random(seed)
    b0 = b1 = b2 = b3 = b4 = b5 = b6 = 0.0
    out = [0.0] * n
    for i in range(n):
        w = rng.uniform(-1.0, 1.0)
        b0 = 0.99886 * b0 + w * 0.0555179
        b1 = 0.99332 * b1 + w * 0.0750759
        b2 = 0.96900 * b2 + w * 0.1538520
        b3 = 0.86650 * b3 + w * 0.3104856
        b4 = 0.55000 * b4 + w * 0.5329522
        b5 = -0.7616 * b5 - w * 0.0168980
        out[i] = b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362
        b6 = w * 0.115926
    return out


def svf_swept_bandpass(samples: list[float], sr: int, freqs: list[float], q: float = 1.45) -> list[float]:
    """
    Time-varying Chamberlin State-Variable Bandpass Filter (2x oversampled per sample for rock-solid stability).
    Smoothly sweeps formant resonance per sample to create authentic airy 'shua~' book page-turn motion!
    """
    out = [0.0] * len(samples)
    low = band = 0.0
    damp = 1.0 / max(0.5, q)
    max_f = sr * 0.28
    for i, x in enumerate(samples):
        fc = min(max_f, max(120.0, freqs[i]))
        f = 2.0 * math.sin(math.pi * fc / (sr * 2.0))
        # Two sub-steps per sample keep high-frequency sweeps silky and unconditionally stable
        for _ in range(2):
            low += f * band
            high = x - low - damp * band
            band += f * high
        out[i] = band
    return out


def page_swoosh(
    sr: int,
    dur_ms: float,
    f_start: float,
    f_peak: float,
    f_end: float,
    seed: int,
    peak_pos: float = 0.38,
    q: float = 1.35,
    vel: float = 1.0,
    settle_hz: float = 0.0,
) -> list[float]:
    """
    Authentic silky picture-book page turn ('唰——' / 'shua~'):
    Combines a sweeping main page-air formant (f_start -> f_peak -> f_end) with a gentle
    high-silk air sheen formant and optional soft paper lay-flat cushion at the tail.
    """
    n = max(64, round(sr * dur_ms / 1000.0))
    noise = pink_noise(n, seed)

    main_freqs = [0.0] * n
    air_freqs = [0.0] * n
    env = [0.0] * n
    for i in range(n):
        u = i / max(1, n - 1)
        # Smooth skewed bell arch peaking at peak_pos (natural page-arc acceleration & glide)
        if u <= peak_pos:
            k = u / max(1e-6, peak_pos)
            s = math.sin(k * math.pi * 0.5)
            main_freqs[i] = f_start + (f_peak - f_start) * (s ** 1.15)
            env[i] = s ** 1.15
        else:
            k = (u - peak_pos) / max(1e-6, 1.0 - peak_pos)
            c = math.cos(k * math.pi * 0.5)
            main_freqs[i] = f_end + (f_peak - f_end) * (c ** 1.25)
            env[i] = c ** 1.45
        air_freqs[i] = min(6200.0, main_freqs[i] * 1.85 + 750.0)

    body = svf_swept_bandpass(noise, sr, main_freqs, q=q)
    sheen = svf_swept_bandpass(noise, sr, air_freqs, q=1.15)

    out = [0.0] * n
    for i in range(n):
        out[i] = (body[i] * 0.88 + sheen[i] * 0.36) * env[i] * vel

    # Optional soft paper settle whisper near u ≈ 0.72 (gentle page landing flat on book)
    if settle_hz > 0.0:
        settle_start = int(n * 0.62)
        for i in range(settle_start, n):
            t = (i - settle_start) / sr
            atk = 1.0 if t >= 0.002 else t / 0.002
            out[i] += 0.14 * math.sin(TWO_PI * settle_hz * t) * math.exp(-t * 140.0) * atk * vel

    return out


def gen_page_lift(sr: int) -> list[float]:
    """Silky light upward page-corner lift ('唰↑', exact 38ms decoded length for audio test)."""
    raw = page_swoosh(sr, 38.0, f_start=1150.0, f_peak=3350.0, f_end=2600.0, seed=201, peak_pos=0.58, q=1.35)
    out = biquad_lowpass(biquad_highpass(raw, sr, 420.0), sr, 6600.0)
    return normalize(fade_edges(out, sr, 2.0, 8.0), peak=0.76)


def gen_page_select(sr: int) -> list[float]:
    """Crisp light fingertip page-corner brush ('唰~', ~48ms)."""
    raw = page_swoosh(sr, 48.0, f_start=1250.0, f_peak=3200.0, f_end=2100.0, seed=202, peak_pos=0.42, q=1.45, settle_hz=920.0)
    out = biquad_lowpass(biquad_highpass(raw, sr, 420.0), sr, 6800.0)
    return normalize(fade_edges(out, sr, 1.8, 9.0), peak=0.80)


def gen_page_click(sr: int) -> list[float]:
    """Gentle short page-edge brush tap for UI buttons (~42ms)."""
    raw = page_swoosh(sr, 42.0, f_start=1100.0, f_peak=2750.0, f_end=1900.0, seed=203, peak_pos=0.45, q=1.50, settle_hz=840.0)
    out = biquad_lowpass(biquad_highpass(raw, sr, 400.0), sr, 6400.0)
    return normalize(fade_edges(out, sr, 1.5, 8.0), peak=0.76)


def gen_cute_meow_click(sr: int) -> list[float]:
    """
    Snappy, happy, stress-relieving real cat '喵↑!' UI button click (~222ms), built from CC0 source
    scripts/sfx-src/kitten-meow-cc0.mp3 (Freesound #385892 steffcaffrey cat-meow1, CC0).
    Uses pitch-preserving atempo=2.0 time compression so the cheerful natural kitty timbre stays
    intact while feeling crisp and lightweight on every button tap.
    """
    src = SFX_SRC / "kitten-meow-cc0.mp3"
    if not src.exists():
        raise FileNotFoundError(f"Missing CC0 meow source: {src}")
    start_s = 0.035
    dur_s = 0.445
    tempo = 2.0
    out_dur = dur_s / tempo
    af = (
        f"atrim=start={start_s}:duration={dur_s},asetpts=PTS-STARTPTS,"
        f"atempo={tempo},"
        f"highpass=f=180,lowpass=f=8000,"
        f"afade=t=in:d=0.008,afade=t=out:st={out_dur - 0.032:.3f}:d=0.032"
    )
    ffmpeg = shutil.which("ffmpeg")
    if not ffmpeg:
        raise SystemExit("解码 CC0 猫咪音效需要 ffmpeg")
    with tempfile.NamedTemporaryFile(suffix=".wav") as tf:
        subprocess.run(
            [ffmpeg, "-y", "-loglevel", "error", "-i", str(src), "-af", af, "-ac", "1", "-ar", str(sr), tf.name],
            check=True,
        )
        with wave.open(tf.name, "rb") as wf:
            n = wf.getnframes()
            samples = [x / 32768.0 for x in struct.unpack(f"<{n}h", wf.readframes(n))]
    return normalize(samples, peak=0.74)


def gen_page_drop(sr: int) -> list[float]:
    """Signature crisp glossy book page turn ('唰——', ~88ms): silky sweeping air whoosh + soft flat lay."""
    raw = page_swoosh(sr, 88.0, f_start=880.0, f_peak=3150.0, f_end=1480.0, seed=204, peak_pos=0.36, q=1.30, settle_hz=620.0)
    out = biquad_lowpass(biquad_highpass(raw, sr, 340.0), sr, 6800.0)
    return normalize(fade_edges(out, sr, 2.2, 14.0), peak=0.86)


def gen_card_swap(sr: int) -> list[float]:
    """
    100% original procedural puzzle-tile swap sound (~158ms):
    Physical-modeling synthesis of two matte-coated art-paper cards sliding cleanly past
    each other and settling flat into place:
      1) Micro-slip modulated dual-formant friction glide (2.9->3.9->5.3 kHz + 5.2->6.4 kHz air)
      2) Delicate cardstock-edge settle micro-transient at ~96ms
      3) Brief warm flat-lay paper cushion (460-900 Hz) during settle, zero pitched 'duang'
      4) Silky velvet rolloff above 8 kHz so it never sounds hissy or synthetic
    """
    dur = 0.158
    n = int(sr * dur)
    rng = random.Random(3071)

    raw_a = [rng.uniform(-1.0, 1.0) for _ in range(n)]
    raw_b = [rng.uniform(-1.0, 1.0) for _ in range(n)]
    raw_c = [rng.uniform(-1.0, 1.0) for _ in range(n)]
    raw_mod = [rng.uniform(-1.0, 1.0) for _ in range(n)]

    # Organic micro-slip friction modulation (mimics coated cardstock fiber micro-texture)
    mod_fast = normalize(biquad_lowpass(biquad_highpass(raw_mod, sr, 28.0), sr, 145.0), peak=1.0)
    mod_slow = normalize(biquad_lowpass(raw_mod, sr, 24.0), peak=1.0)

    # Keep the initial slide crisp and mud-free (<1.4 kHz cleanly attenuated)
    fric_a = biquad_highpass(raw_a, sr, 1500.0)
    fric_b = biquad_highpass(raw_b, sr, 2400.0)

    f_main = [0.0] * n
    f_air = [0.0] * n
    f_mid = [0.0] * n
    env = [0.0] * n

    for i in range(n):
        t = i / sr
        # Macro velocity profile of a quick card-swap slide
        if t < 0.040:
            u = t / 0.040
            e = 0.04 + 0.50 * (u ** 1.65)
        elif t < 0.094:
            u = (t - 0.040) / 0.054
            e = 0.54 + 0.24 * math.sin(u * math.pi * 0.5)
        elif t < 0.130:
            u = (t - 0.094) / 0.036
            e = 0.78 - 0.30 * (u ** 1.25)
        else:
            u = (t - 0.130) / max(1e-6, dur - 0.130)
            e = 0.48 * (math.cos(u * math.pi * 0.5) ** 1.65)

        # Apply natural irregular fiber micro-slip modulation
        tex = 1.0 + 0.26 * mod_fast[i] + 0.10 * mod_slow[i]
        env[i] = max(0.0, e * tex)

        # Time-varying formants: smooth glide -> brighter trailing-edge release
        if t < 0.088:
            u = t / 0.088
            f_main[i] = 3050.0 + 950.0 * (u ** 0.9)
            f_air[i] = 5800.0 + 1150.0 * math.sin(u * math.pi * 0.5)
            f_mid[i] = 2350.0 + 550.0 * u
        elif t < 0.126:
            u = (t - 0.088) / 0.038
            f_main[i] = 4000.0 + 1350.0 * math.sin(u * math.pi * 0.5)
            f_air[i] = 6950.0 - 650.0 * u
            f_mid[i] = 2900.0 - 450.0 * u
        else:
            u = (t - 0.126) / max(1e-6, dur - 0.126)
            f_main[i] = 5350.0 - 950.0 * u
            f_air[i] = 6300.0 - 600.0 * u
            f_mid[i] = 2450.0 - 350.0 * u

    band_main = svf_swept_bandpass(fric_a, sr, f_main, q=1.55)
    band_air = svf_swept_bandpass(fric_b, sr, f_air, q=1.25)
    band_mid = svf_swept_bandpass(fric_a, sr, f_mid, q=1.75)

    out = [0.0] * n
    for i in range(n):
        out[i] = (band_main[i] * 0.80 + band_air[i] * 0.68 + band_mid[i] * 0.24) * env[i]

    # Delicate cardstock edge-settle micro-transient around t = 95ms
    snap_src = biquad_bandpass(raw_c, sr, 4800.0, q=1.35)
    snap_air = biquad_bandpass(raw_b, sr, 6300.0, q=1.45)
    snap_start = int(sr * 0.095)
    snap_len = min(n - snap_start, int(sr * 0.016))
    for k in range(snap_len):
        t = k / sr
        atk = 1.0 if t >= 0.0007 else t / 0.0007
        dec = math.exp(-t * 280.0)
        idx = snap_start + k
        out[idx] += (snap_src[idx] * 0.72 + snap_air[idx] * 0.48) * atk * dec * 2.25

    # Brief warm flat-lay paper body during settle (94..136ms, noise-based, zero tonal 'duang')
    body_lo = biquad_bandpass(raw_c, sr, 490.0, q=1.25)
    body_hi = biquad_bandpass(raw_a, sr, 880.0, q=1.35)
    body_start = int(sr * 0.094)
    body_len = min(n - body_start, int(sr * 0.042))
    for k in range(body_len):
        t = k / sr
        atk = 1.0 if t >= 0.004 else 0.5 - 0.5 * math.cos(math.pi * t / 0.004)
        dec = math.exp(-t * 72.0)
        idx = body_start + k
        out[idx] += (body_lo[idx] * 0.54 + body_hi[idx] * 0.72) * atk * dec * 2.60

    out = biquad_highpass(out, sr, 240.0)
    out = biquad_lowpass(out, sr, 8500.0, q=0.72)
    return normalize(fade_edges(out, sr, 2.5, 14.0), peak=0.88)


def gen_merge(sr: int) -> list[float]:
    """
    Ultra-satisfying, crisp, stress-relieving puzzle merge feedback (~285ms):
    1) Glossy magnetic ceramic lock-in 'clack-pop' at t=0ms
    2) Sparkling crystal-kalimba rising fifth (A5 -> E6) + delicate airy dewdrop shimmer (A6)
    Zero dullness, zero harsh shriek, zero cartoon 'duang'!
    """
    dur = 0.285
    n = int(sr * dur)
    buf = [0.0] * n
    # Instant crisp tactile lock-in click at t=0
    snap = ceramic_snap(sr, 28.0, 960.0, 4400.0, seed=41, peak=0.84)
    mix_into(buf, 0, snap, 0.82)
    # Bright, airy crystal-kalimba rising fifth + sparkling dewdrop overtone
    mix_into(buf, int(sr * 0.008), kalimba_crystal(sr, note_hz("A5"), 0.165, vel=0.78))
    mix_into(buf, int(sr * 0.052), kalimba_crystal(sr, note_hz("E6"), 0.225, vel=0.98))
    mix_into(buf, int(sr * 0.060), kalimba_crystal(sr, note_hz("A6"), 0.190, vel=0.28))
    buf = soft_reverb(buf, sr, wet=0.11, wrap=False, lp_hz=5800.0)
    buf = biquad_highpass(buf, sr, 200.0)
    buf = biquad_lowpass(buf, sr, 8200.0)
    return normalize(fade_edges(buf, sr, 0.8, 22.0), peak=0.92)


def gen_hint(sr: int) -> list[float]:
    """Quick 2-page storybook flip ('唰—唰') + bright ascending crystal chime (~400ms)."""
    dur = 0.400
    n = int(sr * dur)
    sw_buf = [0.0] * n
    mix_into(sw_buf, 0, page_swoosh(sr, 95.0, 920.0, 3100.0, 1650.0, seed=221, peak_pos=0.38, q=1.35, vel=0.85))
    mix_into(sw_buf, int(sr * 0.068), page_swoosh(sr, 105.0, 1180.0, 3650.0, 1950.0, seed=222, peak_pos=0.40, q=1.35, vel=1.0))
    buf = normalize(biquad_lowpass(biquad_highpass(sw_buf, sr, 360.0), sr, 7000.0), peak=0.68)
    for pitch, off, vel in [("C5", 0.05, 0.56), ("E5", 0.102, 0.66), ("G5", 0.154, 0.76), ("C6", 0.206, 0.86)]:
        mix_into(buf, int(sr * off), kalimba_crystal(sr, note_hz(pitch), dur - off, vel=vel))
    buf = soft_reverb(buf, sr, wet=0.13, wrap=False, lp_hz=5600.0)
    buf = biquad_lowpass(buf, sr, 7400.0)
    return normalize(fade_edges(buf, sr, 2.0, 24.0), peak=0.88)


def gen_win(sr: int) -> list[float]:
    """Lush storybook page-flutter cascade ('唰啦啦——') blooming into bright Fmaj9 victory chord (~1.12s)."""
    dur = 1.120
    n = int(sr * dur)
    sw_buf = [0.0] * n
    for k in range(5):
        off = k * 0.048
        sw = page_swoosh(sr, 115.0, 820.0 + k * 140.0, 2800.0 + k * 320.0, 1550.0 + k * 160.0,
                         seed=231 + k, peak_pos=0.40, q=1.35, vel=0.65 + k * 0.09)
        mix_into(sw_buf, int(sr * off), sw, 1.0)
    buf = normalize(biquad_lowpass(biquad_highpass(sw_buf, sr, 340.0), sr, 7200.0), peak=0.58)
    arp = [
        ("F4", 0.04, 0.50), ("A4", 0.09, 0.58), ("C5", 0.14, 0.66),
        ("F5", 0.19, 0.78), ("A5", 0.24, 0.88), ("C6", 0.29, 0.96), ("F6", 0.34, 0.88),
    ]
    for pitch, off, vel in arp:
        mix_into(buf, int(sr * off), kalimba_crystal(sr, note_hz(pitch), dur - off, vel=vel))
    for pitch, vel in [("F4", 0.30), ("A4", 0.30), ("C5", 0.34), ("F5", 0.38)]:
        mix_into(buf, int(sr * 0.320), felt_piano_note(sr, note_hz(pitch), 0.78, vel=vel, decay_rate=1.85))
    buf = soft_reverb(buf, sr, wet=0.18, wrap=False, lp_hz=5600.0)
    buf = biquad_lowpass(buf, sr, 7600.0)
    return normalize(fade_edges(buf, sr, 2.0, 60.0), peak=0.92)


def gen_purr(sr: int) -> list[float]:
    """
    Warm, tender, velvety cat purring ('呼噜呼噜~') for petting/stroking (~0.84s).
    Starts with a soft 130ms lead-in so when layered right alongside a breed meow,
    the gentle meow blooms first and melts seamlessly into two cozy purr breaths.
    """
    dur = 0.840
    n = int(sr * dur)
    raw = [0.0] * n
    breath_noise = biquad_bandpass(pink_noise(n, seed=601), sr, 460.0, q=0.95)
    throat_noise = biquad_bandpass(pink_noise(n, seed=602), sr, 210.0, q=1.10)
    lead = 0.130
    for i in range(n):
        t = i / sr
        if t < lead:
            continue
        u = (t - lead) / (dur - lead)
        # Two gentle breathing swells (inhale + exhale)
        cycle = u * 2.0
        local = cycle - math.floor(cycle)
        breath_env = math.sin(local * math.pi) ** 1.15
        overall = (
            math.sin(min(1.0, u / 0.14) * math.pi * 0.5)
            * (math.sin(min(1.0, (1.0 - u) / 0.24) * math.pi * 0.5) ** 1.2)
        )
        # Realistic cat purr pulse (~26.5 Hz inhale, ~24 Hz exhale)
        pulse_hz = 26.5 if cycle < 1.0 else 24.0
        pulse = 0.52 + 0.48 * math.sin(TWO_PI * pulse_hz * (t - lead))
        pulse = pulse ** 1.45
        # Soft warm chest fundamental + 2nd/3rd harmonics + velvety breath texture
        chest = (
            0.55 * math.sin(TWO_PI * 78.0 * t)
            + 0.34 * math.sin(TWO_PI * 156.0 * t + 0.4)
            + 0.16 * math.sin(TWO_PI * 234.0 * t + 0.9)
        )
        raw[i] = (chest * 0.52 + throat_noise[i] * 1.45 + breath_noise[i] * 0.72) * pulse * (0.35 + 0.65 * breath_env) * overall
    out = biquad_highpass(raw, sr, 55.0)
    out = biquad_lowpass(out, sr, 980.0, q=0.72)
    out = soft_reverb(out, sr, wet=0.08, wrap=False, lp_hz=1200.0)
    return normalize(fade_edges(out, sr, 10.0, 48.0), peak=0.68)


def _meow_syllable(
    sr: int,
    dur: float,
    f_start: float,
    f_peak: float,
    f_end: float,
    peak_pos: float,
    seed: int,
    breathiness: float = 0.14,
    vibrato_hz: float = 5.4,
    vibrato_depth: float = 0.012,
    f1_scale: float = 1.0,
    f2_scale: float = 1.0,
) -> list[float]:
    """
    Formant-filtered gentle kitten meow syllable ('m-i-a-o~'):
    Soft glottal harmonics + velvety pink-noise breath swept through vocal-tract
    formants F1 (mouth opening) and F2 (tongue height), zero harsh electronic buzz.
    """
    n = max(64, int(sr * dur))
    glottal = [0.0] * n
    f1 = [0.0] * n
    f2 = [0.0] * n
    env = [0.0] * n
    phase = 0.0
    air = biquad_bandpass(pink_noise(n, seed), sr, 1950.0 * f2_scale, q=0.85)
    for i in range(n):
        t = i / sr
        u = i / max(1, n - 1)
        if u <= peak_pos:
            k = u / max(1e-6, peak_pos)
            f0 = f_start + (f_peak - f_start) * math.sin(k * math.pi * 0.5)
        else:
            k = (u - peak_pos) / max(1e-6, 1.0 - peak_pos)
            f0 = f_peak + (f_end - f_peak) * (0.5 - 0.5 * math.cos(k * math.pi))
        vib = 1.0 + vibrato_depth * math.sin(TWO_PI * vibrato_hz * t) * math.sin(u * math.pi)
        phase += TWO_PI * (f0 * vib) / sr
        # Warm rounded vocal folds (gentle harmonic rolloff)
        v = (
            1.00 * math.sin(phase)
            + 0.56 * math.sin(phase * 2.0 + 0.15)
            + 0.28 * math.sin(phase * 3.0 + 0.30)
            + 0.14 * math.sin(phase * 4.0 + 0.45)
            + 0.06 * math.sin(phase * 5.0)
        )
        glottal[i] = v + air[i] * breathiness
        # Vowel glide: 'm' (closed) -> 'i/e' (bright) -> 'a' (open warm) -> 'o/u' (round tender tail)
        open_arch = math.sin(min(1.0, u / 0.85) * math.pi) ** 0.9
        f1[i] = (460.0 + 520.0 * open_arch) * f1_scale
        f2[i] = (1850.0 + 520.0 * math.sin(min(1.0, u / 0.55) * math.pi) - 760.0 * (u ** 1.3)) * f2_scale
        atk = math.sin(min(1.0, u / 0.15) * math.pi * 0.5)
        rel = math.sin(min(1.0, (1.0 - u) / 0.28) * math.pi * 0.5) ** 1.25
        env[i] = atk * rel

    band1 = svf_swept_bandpass(glottal, sr, f1, q=2.1)
    band2 = svf_swept_bandpass(glottal, sr, f2, q=2.6)
    out = [0.0] * n
    for i in range(n):
        out[i] = (glottal[i] * 0.26 + band1[i] * 0.72 + band2[i] * 0.34) * env[i]
    return out


def gen_breed_meow(sr: int, breed: str) -> list[float]:
    """Six distinct, adorable, gentle breed-specific kitten meows."""
    if breed == "orange":
        # 大橘：暖呼呼懒洋洋圆润撒娇喵（偏暖厚甜软）
        buf = _meow_syllable(sr, 0.42, 495.0, 645.0, 455.0, 0.40, seed=701, breathiness=0.14, f1_scale=0.92, f2_scale=0.90)
    elif breed == "ragdoll":
        # 布偶：细声细气、带软软气音的云朵夹子小奶喵
        buf = _meow_syllable(sr, 0.38, 720.0, 935.0, 790.0, 0.42, seed=702, breathiness=0.26, vibrato_depth=0.016, f1_scale=1.08, f2_scale=1.10)
    elif breed == "calico":
        # 三花：活泼清甜双音节轻喵（“咪-喵~”）
        dur = 0.45
        buf = [0.0] * int(sr * dur)
        s1 = _meow_syllable(sr, 0.125, 650.0, 860.0, 770.0, 0.55, seed=703, breathiness=0.14, f1_scale=1.02, f2_scale=1.05)
        s2 = _meow_syllable(sr, 0.29, 685.0, 915.0, 715.0, 0.38, seed=704, breathiness=0.16, f1_scale=1.04, f2_scale=1.02)
        mix_into(buf, 0, s1, 0.88)
        mix_into(buf, int(sr * 0.145), s2, 1.0)
    elif breed == "tuxedo":
        # 奶牛：俏皮灵动上扬小问号喵（“喵呜?~”）
        buf = _meow_syllable(sr, 0.35, 575.0, 715.0, 845.0, 0.48, seed=705, breathiness=0.13, f1_scale=1.00, f2_scale=1.04)
    elif breed == "siamese":
        # 暹罗：黏人爱聊天的柔声轻颤长喵
        buf = _meow_syllable(sr, 0.47, 545.0, 775.0, 525.0, 0.34, seed=706, breathiness=0.15, vibrato_hz=6.4, vibrato_depth=0.022, f1_scale=0.96, f2_scale=1.02)
    else:
        # 银渐层：软糯脆甜小团子奶喵
        buf = _meow_syllable(sr, 0.33, 765.0, 990.0, 815.0, 0.38, seed=707, breathiness=0.20, f1_scale=1.10, f2_scale=1.12)

    buf = biquad_highpass(buf, sr, 240.0)
    buf = biquad_lowpass(buf, sr, 3400.0, q=0.72)
    buf = soft_reverb(buf, sr, wet=0.12, wrap=False, lp_hz=3200.0)
    return normalize(fade_edges(buf, sr, 8.0, 32.0), peak=0.78)


def gen_drink(sr: int) -> list[float]:
    """Cute gentle water-lapping + sparkling water-droplet sound (~0.46s)."""
    dur = 0.460
    n = int(sr * dur)
    buf = [0.0] * n
    # Three delicate rhythmic kitten water laps (soft upward pitch bubbles)
    for k, (off, f0, f1) in enumerate([(0.015, 520.0, 1080.0), (0.155, 580.0, 1220.0), (0.295, 550.0, 1150.0)]):
        ln = int(sr * 0.095)
        lap = [0.0] * ln
        phase = 0.0
        splash = biquad_bandpass(pink_noise(ln, seed=720 + k), sr, 2400.0, q=1.5)
        for i in range(ln):
            u = i / max(1, ln - 1)
            freq = f0 + (f1 - f0) * (u ** 1.45)
            phase += TWO_PI * freq / sr
            env = math.sin(min(1.0, u / 0.16) * math.pi * 0.5) * math.exp(-u * 4.4)
            lap[i] = (math.sin(phase) * 0.68 + splash[i] * 0.55) * env
        mix_into(buf, int(sr * off), lap, 0.90)
    # Tiny sparkling fountain droplet plink at tail
    mix_into(buf, int(sr * 0.24), kalimba_crystal(sr, note_hz("E6"), 0.16, vel=0.32))
    buf = soft_reverb(buf, sr, wet=0.14, wrap=False, lp_hz=4800.0)
    buf = biquad_highpass(buf, sr, 220.0)
    buf = biquad_lowpass(buf, sr, 5200.0)
    return normalize(fade_edges(buf, sr, 4.0, 28.0), peak=0.76)


def gen_kalimba_sfx(sr: int, notes: list[tuple[str, float, float]], dur: float, peak: float = 0.86) -> list[float]:
    n = int(sr * dur)
    buf = [0.0] * n
    for pitch, off, vel in notes:
        mix_into(buf, int(sr * off), kalimba_crystal(sr, note_hz(pitch), max(0.12, dur - off), vel=vel))
    buf = soft_reverb(buf, sr, wet=0.14, wrap=False, lp_hz=5600.0)
    buf = biquad_lowpass(buf, sr, 7800.0)
    return normalize(fade_edges(buf, sr, 1.0, 24.0), peak=peak)


def gen_harp_sfx(sr: int, notes: list[tuple[str, float, float]], dur: float, peak: float = 0.84) -> list[float]:
    n = int(sr * dur)
    buf = [0.0] * n
    for pitch, off, vel in notes:
        mix_into(buf, int(sr * off), soft_harp_note(sr, note_hz(pitch), max(0.12, dur - off), vel=vel))
    buf = soft_reverb(buf, sr, wet=0.16, wrap=False, lp_hz=5200.0)
    buf = biquad_lowpass(buf, sr, 6800.0)
    return normalize(fade_edges(buf, sr, 1.5, 26.0), peak=peak)


def gen_eat(sr: int) -> list[float]:
    dur = 0.260
    n = int(sr * dur)
    buf = [0.0] * n
    mix_into(buf, 0, wood_tap(sr, 38.0, 520.0, 1850.0, seed=71, peak=0.75), 0.82)
    mix_into(buf, int(sr * 0.09), wood_tap(sr, 40.0, 480.0, 1650.0, seed=72, peak=0.78), 0.88)
    mix_into(buf, int(sr * 0.14), soft_harp_note(sr, note_hz("A5"), 0.12, vel=0.45))
    return normalize(fade_edges(biquad_lowpass(buf, sr, 3400.0), sr, 1.5, 20.0), peak=0.82)


def sounds(sr: int):
    yield "bgm", gen_bgm(sr), "80k"
    # UI 按钮：软萌小奶猫“喵~”声（声道双共振峰合成 m->i->a->o，约 210ms）
    yield "click", gen_cute_meow_click(sr), "64k"
    # 参考《烧脑拼图达人》切换拼图手感：改用真实录制的卡片桌面滑动音（CC0），短促干净的“唰”。
    # 选中拼图：卡片轻轻搂起
    yield "select", foley(sr, "cardPlace1", max_ms=70.0, peak=0.84), "64k"
    # 拿起拼图：精确 38ms 卡片起滑
    yield "lift", foley(sr, "cardSlide1", exact_ms=38.0, peak=0.80), "64k"
    # 交换落位：100% 原创物理建模卡片滑移贴合音（丝滑纸面微摩擦 + 轻脆纸边落位，零第三方素材）
    yield "drop", gen_card_swap(sr), "64k"
    # 拼图合体：清脆磁吸咔哒 + 水晶卡林巴上扬五度 + 空气露珠泛音
    yield "merge", gen_merge(sr), "80k"
    # 提示/磁铁：两连快翻定位“唰-唰”+ 轻亮晶铃
    yield "hint", gen_hint(sr), "64k"
    # 通关庆祝：画册快翻瀑布“唰啦啦——”+ 明亮疗愈胜利和弦
    yield "win", gen_win(sr), "80k"
    yield "purr", gen_purr(sr), "48k"
    yield "meow-orange", gen_breed_meow(sr, "orange"), "48k"
    yield "meow-ragdoll", gen_breed_meow(sr, "ragdoll"), "48k"
    yield "meow-calico", gen_breed_meow(sr, "calico"), "48k"
    yield "meow-tuxedo", gen_breed_meow(sr, "tuxedo"), "48k"
    yield "meow-siamese", gen_breed_meow(sr, "siamese"), "48k"
    yield "meow-silver", gen_breed_meow(sr, "silver"), "48k"
    yield "drink", gen_drink(sr), "48k"
    yield "eat", gen_eat(sr), "64k"
    yield "play", gen_kalimba_sfx(sr, [("C5", 0.0, 0.74), ("F5", 0.055, 0.84), ("A5", 0.11, 0.90)], 0.34), "64k"
    yield "equip", gen_kalimba_sfx(sr, [("C5", 0.0, 0.72), ("E5", 0.05, 0.82), ("A5", 0.10, 0.90)], 0.34), "64k"
    yield "buy", gen_kalimba_sfx(sr, [("G5", 0.0, 0.80), ("C6", 0.062, 0.94)], 0.30), "64k"
    yield "adopt", gen_harp_sfx(sr, [("F4", 0.0, 0.68), ("A4", 0.07, 0.76), ("C5", 0.14, 0.84), ("F5", 0.21, 0.92), ("A5", 0.29, 0.96)], 0.78), "80k"


def main() -> None:
    sr = 44100
    ffmpeg = shutil.which("ffmpeg")
    if not ffmpeg:
        raise SystemExit("生成包内 MP3 需要 ffmpeg")
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=OUT_DIR) as directory:
        tmp = Path(directory)
        total = 0
        for name, samples, bitrate in sounds(sr):
            wav = tmp / f"{name}.wav"
            with wave.open(str(wav), "wb") as wf:
                wf.setparams((1, 2, sr, 0, "NONE", "not compressed"))
                wf.writeframes(struct.pack(f"<{len(samples)}h", *(round(clamp(s) * 32767) for s in samples)))
            dest = tmp / f"{name}.mp3"
            subprocess.run(
                [ffmpeg, "-y", "-loglevel", "error", "-i", str(wav), "-ac", "1", "-ar", "44100",
                 "-codec:a", "libmp3lame", "-b:a", bitrate, str(dest)],
                check=True,
            )
            size = dest.stat().st_size
            total += size
            rms = math.sqrt(sum(s * s for s in samples) / max(1, len(samples)))
            rms_db = 20.0 * math.log10(max(1e-6, rms))
            print(f"  {name}.mp3  {len(samples)/sr:6.3f}s  {size:7d} B ({size/1024:5.1f} KB)  RMS {rms_db:5.1f} dB")
        if total >= 350_000:
            raise SystemExit(f"音频总包体超限: {total} B")
        for track in tmp.glob("*.mp3"):
            track.replace(OUT_DIR / track.name)
        print(f"Total: {total} B ({total/1024:.1f} KB)")


if __name__ == "__main__":
    main()
