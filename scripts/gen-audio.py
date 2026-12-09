#!/usr/bin/env python3
"""
《拼好猫》柔和疗愈钢琴轻音乐 & 清晰解压拼图音效合成脚本（44.1 kHz MP3）
- 声学核心：双弦微失谐（Chorus-Paired Strings）柔音毛毡钢琴 + 柔和弦乐呼吸垫 + 多抽头真实房间混响，
  彻底告别机械单音“duangduangduang”与刺耳金属高频；
- 合体音效（merge）：清晰可辨的实木轻扣 + 温润竖琴双音上扬（G5 -> C6），不闷、不刺、绝不漏听。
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


def soft_reverb(samples: list[float], sr: int, wet: float = 0.24, wrap: bool = False) -> list[float]:
    """Lightweight multi-tap warm room reverb for genuine acoustic space."""
    n = len(samples)
    taps = [
        (int(sr * 0.029), 0.42),
        (int(sr * 0.047), 0.34),
        (int(sr * 0.071), 0.26),
        (int(sr * 0.103), 0.19),
        (int(sr * 0.149), 0.13),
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
    rev = biquad_lowpass(rev, sr, 2600.0)
    dry = 1.0 - wet * 0.45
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


def wood_tap(sr: int, dur_ms: float, body_hz: float, click_hz: float, seed: int, peak: float = 0.78) -> list[float]:
    """Clean, clearly audible dry wooden jigsaw tile tap — crisp tactile click without musical pitch."""
    n = max(64, int(sr * dur_ms / 1000.0))
    rng = random.Random(seed)
    noise = [rng.uniform(-1.0, 1.0) * math.exp(-(i / sr) * 260.0) for i in range(n)]
    transient = biquad_bandpass(noise, sr, click_hz, 1.4)
    out = [0.0] * n
    for i in range(n):
        t = i / sr
        wood = (
            0.65 * math.sin(TWO_PI * body_hz * t) * math.exp(-t * 105.0)
            + 0.30 * math.sin(TWO_PI * body_hz * 1.92 * t) * math.exp(-t * 175.0)
        )
        out[i] = wood + transient[i] * 0.85
    return normalize(fade_edges(biquad_lowpass(out, sr, 3600.0), sr, 0.8, 8.0), peak=peak)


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

    buf = soft_reverb(buf, sr, wet=0.30, wrap=True)
    buf = biquad_lowpass(buf, sr, 3600.0)
    return normalize(buf, peak=0.74)


# =====================================================================
# 2. Clearly Audible, Sweet, Zero-Duang Puzzle & Cat Care SFX
# =====================================================================
def gen_merge(sr: int) -> list[float]:
    """
    Unmistakable, super-satisfying puzzle merge feedback (~300ms):
    Crisp dry wood snap + silky orchestral harp rising fifth (G5 -> C6) in soft room reverb.
    Zero harshness, zero cartoon 'duang', 100% clearly audible!
    """
    dur = 0.300
    n = int(sr * dur)
    buf = [0.0] * n
    # Tactile crisp lock-in click at t=0
    snap = wood_tap(sr, 26.0, 720.0, 2100.0, seed=41, peak=0.68)
    mix_into(buf, 0, snap, 0.72)
    # Sweet, clear silky harp rising dyad: G5 -> C6
    mix_into(buf, int(sr * 0.012), soft_harp_note(sr, note_hz("G5"), 0.18, vel=0.76))
    mix_into(buf, int(sr * 0.072), soft_harp_note(sr, note_hz("C6"), 0.225, vel=0.98))
    buf = soft_reverb(buf, sr, wet=0.20, wrap=False)
    buf = biquad_lowpass(buf, sr, 4200.0)
    return normalize(fade_edges(buf, sr, 1.0, 24.0), peak=0.90)


def gen_win(sr: int) -> list[float]:
    """Warm, uplifting harp + felt-piano Fmaj9 victory fanfare (~1.15s)."""
    dur = 1.150
    n = int(sr * dur)
    buf = [0.0] * n
    # Flowing warm ascending harp arpeggio
    arp = [
        ("F4", 0.00, 0.62), ("A4", 0.055, 0.68), ("C5", 0.110, 0.74),
        ("E5", 0.165, 0.78), ("F5", 0.220, 0.86), ("A5", 0.285, 0.92), ("C6", 0.350, 0.98),
    ]
    for pitch, off, vel in arp:
        mix_into(buf, int(sr * off), soft_harp_note(sr, note_hz(pitch), dur - off, vel=vel))
    # Warm felt-piano chord bloom on resolution
    for pitch, vel in [("F4", 0.36), ("A4", 0.34), ("C5", 0.38), ("F5", 0.42)]:
        mix_into(buf, int(sr * 0.350), felt_piano_note(sr, note_hz(pitch), 0.78, vel=vel, decay_rate=1.8))
    # Gentle airy confetti flutter
    mix_into(buf, int(sr * 0.36), paper_slide(sr, 220.0, 1900.0, seed=91, peak=0.14), 1.0)
    buf = soft_reverb(buf, sr, wet=0.28, wrap=False)
    buf = biquad_lowpass(buf, sr, 4400.0)
    return normalize(fade_edges(buf, sr, 2.0, 65.0), peak=0.90)


def gen_purr(sr: int) -> list[float]:
    """Soft, cute kitten meow + warm gentle purr (~420ms)."""
    dur = 0.420
    n = int(sr * dur)
    raw = [0.0] * n
    phase = 0.0
    for i in range(n):
        t = i / sr
        u = t / 0.26
        if u <= 1.0:
            if u < 0.36:
                f0 = 600.0 + 250.0 * math.sin((u / 0.36) * math.pi * 0.5)
            else:
                k = (u - 0.36) / 0.64
                f0 = 850.0 - 280.0 * (0.5 - 0.5 * math.cos(k * math.pi))
            phase += TWO_PI * f0 / sr
            s = sum(math.sin(phase * h) / (h ** 1.45) for h in range(1, 6))
            env = (math.sin((u / 0.14) * math.pi * 0.5) if u < 0.14 else 1.0)
            env *= (math.sin(((1.0 - u) / 0.35) * math.pi * 0.5) if u > 0.65 else 1.0)
            raw[i] += s * env * 0.85
        if t >= 0.14:
            pu = (t - 0.14) / 0.28
            trill = 0.55 + 0.45 * math.sin(TWO_PI * 24.5 * t)
            penv = math.sin(math.pi * min(1.0, pu / 0.2) * 0.5) * (max(0.0, 1.0 - max(0.0, (pu - 0.5) / 0.5)) ** 1.4)
            hum = 0.60 * math.sin(TWO_PI * 115.0 * t) + 0.35 * math.sin(TWO_PI * 172.5 * t)
            raw[i] += hum * trill * penv * 0.45
    out = biquad_lowpass(raw, sr, 2400.0)
    return normalize(fade_edges(out, sr, 6.0, 26.0), peak=0.80)


def gen_harp_sfx(sr: int, notes: list[tuple[str, float, float]], dur: float, peak: float = 0.84) -> list[float]:
    n = int(sr * dur)
    buf = [0.0] * n
    for pitch, off, vel in notes:
        mix_into(buf, int(sr * off), soft_harp_note(sr, note_hz(pitch), max(0.12, dur - off), vel=vel))
    buf = soft_reverb(buf, sr, wet=0.20, wrap=False)
    buf = biquad_lowpass(buf, sr, 4200.0)
    return normalize(fade_edges(buf, sr, 1.5, 28.0), peak=peak)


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
    yield "click", wood_tap(sr, 36.0, 480.0, 1550.0, seed=11, peak=0.72), "64k"
    yield "select", wood_tap(sr, 38.0, 620.0, 1950.0, seed=12, peak=0.74), "64k"
    # 棉垫接触只保留短促低频振动，避免噪声激励产生拖纸的摩擦感。
    touch = [math.sin(TWO_PI * 320 * i / sr) * math.exp(-125 * i / sr)
             for i in range(round(sr * 0.038))]
    yield "lift", normalize(fade_edges(biquad_lowpass(touch, sr, 1350), sr, 2, 9), peak=0.50), "64k"
    # 保留落位时的木质触感，仅收柔瞬态高频。
    drop = wood_tap(sr, 46.0, 390.0, 1280.0, seed=14, peak=0.84)
    yield "drop", biquad_lowpass(drop, sr, 2400), "64k"
    yield "merge", gen_merge(sr), "80k"
    yield "hint", gen_harp_sfx(sr, [("A4", 0.0, 0.72), ("C5", 0.065, 0.80), ("F5", 0.130, 0.90)], 0.42), "64k"
    yield "win", gen_win(sr), "80k"
    yield "purr", gen_purr(sr), "64k"
    yield "eat", gen_eat(sr), "64k"
    yield "play", gen_harp_sfx(sr, [("C5", 0.0, 0.74), ("F5", 0.06, 0.84), ("A5", 0.12, 0.88)], 0.36), "64k"
    yield "equip", gen_harp_sfx(sr, [("C5", 0.0, 0.72), ("E5", 0.055, 0.82), ("A5", 0.11, 0.88)], 0.36), "64k"
    yield "buy", gen_harp_sfx(sr, [("G5", 0.0, 0.78), ("C6", 0.07, 0.92)], 0.32), "64k"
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
