#!/usr/bin/env python3
"""Synthesize the cozy tactile SFX for Tidy Tapes Sprint 1.

Pure stdlib (wave + math + random): no internet, no numpy. Warm, soft,
organic sounds: filtered noise, sine knocks and marimba-like decays.
Writes 16-bit mono 22050 Hz wavs into fp/sfx/.
"""
import math
import os
import random
import struct
import wave

RATE = 22050
OUT = os.path.join(os.path.dirname(__file__), "..", "sfx")
random.seed(20261204)


def write_wav(name, samples):
    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, name)
    peak = max(1e-6, max(abs(s) for s in samples))
    scale = 0.89 / peak
    with wave.open(path, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(RATE)
        w.writeframes(b"".join(
            struct.pack("<h", int(max(-1.0, min(1.0, s * scale)) * 32767))
            for s in samples))
    print("wrote", path, "%.2fs" % (len(samples) / RATE))


def lowpass(samples, alpha):
    """One-pole lowpass. alpha near 0 = darker, near 1 = brighter."""
    out = []
    y = 0.0
    for s in samples:
        y += alpha * (s - y)
        out.append(y)
    return out


def noise(n):
    return [random.uniform(-1.0, 1.0) for _ in range(n)]


def env_exp(n, tau_s):
    return [math.exp(-i / (RATE * tau_s)) for i in range(n)]


def tape_pick():
    """Light plastic lift: short airy noise + a gentle upward chirp."""
    n = int(RATE * 0.14)
    out = [0.0] * n
    hiss = lowpass(noise(n), 0.25)
    e = env_exp(n, 0.030)
    for i in range(n):
        out[i] += hiss[i] * e[i] * 0.5
    for i in range(n):
        t = i / RATE
        f = 420.0 + 700.0 * (t / 0.14)
        out[i] += math.sin(2 * math.pi * f * t) * math.exp(-t / 0.045) * 0.28
    return out


def tape_clack():
    """Warm muted plastic-on-plastic tap: two soft knocks 28 ms apart."""
    n = int(RATE * 0.16)
    out = [0.0] * n

    def knock(at, body_f, gain):
        start = int(RATE * at)
        m = n - start
        nz = lowpass(noise(m), 0.16)
        for i in range(m):
            t = i / RATE
            decay = math.exp(-t / 0.016)
            out[start + i] += (nz[i] * 0.55 + math.sin(2 * math.pi * body_f * t) * 0.75) * decay * gain

    knock(0.0, 190.0, 1.0)
    knock(0.028, 240.0, 0.45)
    return out


def shelf_snap():
    """Soft wood slide (dark noise sweep) with a crisp lock click at the end."""
    n = int(RATE * 0.22)
    out = [0.0] * n
    nz = noise(n)
    y = 0.0
    for i in range(n):
        t = i / RATE
        alpha = max(0.05, 0.45 * (1.0 - t / 0.16))  # sweep bright -> dark
        y += alpha * (nz[i] - y)
        out[i] += y * math.exp(-t / 0.075) * 0.8
        out[i] += math.sin(2 * math.pi * 130.0 * t) * math.exp(-t / 0.05) * 0.25
    click_at = int(RATE * 0.155)
    for i in range(int(RATE * 0.012)):
        t = i / RATE
        if click_at + i < n:
            out[click_at + i] += math.sin(2 * math.pi * 2400.0 * t) * math.exp(-t / 0.0035) * 0.7
    return out


def marimba(f, t, tau=0.38):
    return (math.sin(2 * math.pi * f * t)
            + 0.35 * math.sin(2 * math.pi * f * 2.0 * t)
            + 0.12 * math.sin(2 * math.pi * f * 3.9 * t)) * math.exp(-t / tau)


def row_chime():
    """Warm marimba/kalimba pentatonic chord, notes gently staggered."""
    n = int(RATE * 1.6)
    out = [0.0] * n
    notes = [(523.25, 0.00), (659.25, 0.05), (783.99, 0.10), (1046.5, 0.16)]
    for f, at in notes:
        start = int(RATE * at)
        for i in range(n - start):
            out[start + i] += marimba(f, i / RATE) * 0.30
    return out


def pencil_wind():
    """Ratchet clicks while the pencil reels the ribbon in: a train of small
    wooden ticks, spacing jittering like a hand turning a pencil."""
    n = int(RATE * 0.5)
    out = [0.0] * n
    t = 0.0
    while t < 0.46:
        start = int(RATE * t)
        m = min(int(RATE * 0.02), n - start)
        nz = lowpass(noise(m), 0.35)
        for i in range(m):
            tt = i / RATE
            out[start + i] += (nz[i] * 0.4 + math.sin(2 * math.pi * 900.0 * tt) * 0.5) * math.exp(-tt / 0.006) * 0.8
        t += 0.055 + random.uniform(-0.012, 0.012)
    return out


def sticker_peel():
    """Slow sticky peel: bright noise band sweeping down, slightly wet."""
    n = int(RATE * 0.35)
    out = [0.0] * n
    nz = noise(n)
    y = 0.0
    for i in range(n):
        t = i / RATE
        alpha = 0.08 + 0.5 * (t / 0.35)  # sweep dark -> bright as it lifts
        y += alpha * (nz[i] - y)
        out[i] += y * (0.5 + 0.5 * math.sin(2 * math.pi * 9.0 * t)) * math.exp(-t / 0.30) * 1.1
    return out


def sticker_press():
    """Fresh sticker pressed down: one soft pad thump + a tiny airy wipe."""
    n = int(RATE * 0.12)
    out = [0.0] * n
    nz = lowpass(noise(n), 0.12)
    for i in range(n):
        t = i / RATE
        out[i] += (nz[i] * 0.5 + math.sin(2 * math.pi * 150.0 * t) * 0.6) * math.exp(-t / 0.02)
        out[i] += math.sin(2 * math.pi * 1800.0 * t) * math.exp(-t / 0.004) * 0.10
    return out


def marker_stroke():
    """One felt-tip stroke: soft broadband swish with a paper-grain tremolo."""
    n = int(RATE * 0.28)
    out = [0.0] * n
    nz = lowpass(noise(n), 0.30)
    for i in range(n):
        t = i / RATE
        env = math.sin(math.pi * min(t / 0.28, 1.0))  # up then down
        out[i] += nz[i] * env * (0.7 + 0.3 * math.sin(2 * math.pi * 30.0 * t)) * 0.8
    return out


def repair_complete():
    """Golden fixed-it chime: bright rising triad with a sparkle tail."""
    n = int(RATE * 1.4)
    out = [0.0] * n
    notes = [(659.25, 0.00), (830.61, 0.07), (987.77, 0.14), (1318.5, 0.21)]
    for f, at in notes:
        start = int(RATE * at)
        for i in range(n - start):
            out[start + i] += marimba(f, i / RATE, 0.30) * 0.28
    sparkle_start = int(RATE * 0.30)
    for i in range(n - sparkle_start):
        t = i / RATE
        out[sparkle_start + i] += math.sin(2 * math.pi * 2637.0 * t) * math.exp(-t / 0.25) * 0.10
    return out


if __name__ == "__main__":
    write_wav("tape_pick.wav", tape_pick())
    write_wav("tape_clack.wav", tape_clack())
    write_wav("shelf_snap.wav", shelf_snap())
    write_wav("row_chime.wav", row_chime())
    write_wav("pencil_wind.wav", pencil_wind())
    write_wav("sticker_peel.wav", sticker_peel())
    write_wav("sticker_press.wav", sticker_press())
    write_wav("marker_stroke.wav", marker_stroke())
    write_wav("repair_complete.wav", repair_complete())
