"""Makes every sound and song in the game from physical models. No recordings or samples are used.

Run: uv run --with numpy --with scipy --with soundfile python tools/make_sounds.py
"""
import sys
from pathlib import Path
import numpy as np
import soundfile as sf
from scipy.signal import butter, fftconvolve, lfilter, sosfilt

SR = 44100
OUT = Path(__file__).resolve().parent.parent / "src" / "assets" / "sound"
rng = np.random.default_rng(20261228)
hz = lambda midi: 440 * 2 ** ((midi - 69) / 12)


def band(x, lo=None, hi=None, order=2):
    if lo and hi:
        sos = butter(order, [lo, hi], "bandpass", fs=SR, output="sos")
    else:
        sos = butter(order, lo or hi, "highpass" if lo else "lowpass", fs=SR, output="sos")
    return sosfilt(sos, x)


def noise(sec):
    return rng.standard_normal(int(sec * SR))


def env(n, attack, decay):
    t = np.arange(n) / SR
    return np.minimum(1, t / max(attack, 1e-5)) * np.exp(-t / decay)


def ease_out(x):
    """Fades the last third, so a note never stops with a click."""
    n = len(x) // 3
    x[-n:] *= np.cos(np.linspace(0, np.pi / 2, n)) ** 2
    return x


def modes(sec, freqs, amps, decays):
    """A struck object: each way it can ring, dying away at its own speed."""
    t = np.arange(int(sec * SR)) / SR
    out = np.zeros_like(t)
    for f, a, d in zip(freqs, amps, decays):
        f = f * (1 + rng.normal(0, 0.004))
        if f < SR / 2.2:
            out += a * rng.uniform(0.75, 1.2) * np.exp(-t / d) * np.sin(2 * np.pi * f * t + rng.uniform(0, 0.6))
    return ease_out(out)


def room(x, size=0.35, wet=0.12, bright=5000):
    """A small natural room, different for each ear."""
    n = int(size * SR)
    sides = []
    for _ in range(2):
        ir = band(rng.standard_normal(n), hi=bright) * np.exp(-np.arange(n) / SR / (size / 5))
        for _ in range(7):
            ir[rng.integers(200, int(0.03 * SR))] += rng.uniform(-2, 2)
        ir /= np.sqrt(np.sum(ir ** 2))
        sides.append(np.concatenate([x, np.zeros(n)])[: len(x) + n - 1] + wet * fftconvolve(x, ir))
    return np.stack(sides, 1)


def put(track, at, x, gain=1.0):
    i = int(at * SR)
    if i < 0:
        x, i = x[-i:], 0
    x = x[: len(track) - i]
    track[i : i + len(x)] += gain * x


def save(name, x, peak=0.8, kbps=0.35):
    x = np.asarray(x, float)
    fade = int(0.012 * SR)
    ramp = np.linspace(1, 0, fade)
    x[-fade:] *= ramp if x.ndim == 1 else ramp[:, None]
    x = x / np.max(np.abs(x)) * peak
    sf.write(OUT / f"{name}.mp3", x, SR, format="MP3", subtype="MPEG_LAYER_III", compression_level=kbps)


# ---------------------------------------------------------------- effects

def thump(f0, sec=0.3, drop=0.35, decay=0.05):
    """The body of a hollow ball: the pitch sinks as the rubber springs back."""
    t = np.arange(int(sec * SR)) / SR
    f = f0 * (1 + drop * np.exp(-t / 0.018))
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * env(len(t), 0.0015, decay)


def bounce(place):
    v = rng.uniform(0.93, 1.07)
    x = np.zeros(int(0.45 * SR))
    if place == "grass":
        put(x, 0, thump(92 * v, decay=0.06), 1.0)
        put(x, 0, band(noise(0.05), hi=700) * env(int(0.05 * SR), 0.001, 0.012), 0.9)
        # Many blades brushing past, not one hiss.
        for _ in range(26):
            n = int(rng.uniform(0.006, 0.022) * SR)
            blade = band(noise(n / SR + 0.001)[:n], rng.uniform(1800, 3500), rng.uniform(5000, 9000)) * np.hanning(n)
            put(x, abs(rng.normal(0.012, 0.05)), blade, rng.uniform(0.05, 0.22))
    elif place == "canyon":
        put(x, 0, thump(118 * v, decay=0.045), 1.0)
        put(x, 0, modes(0.15, [410 * v, 780 * v, 1330 * v], [0.35, 0.22, 0.1], [0.022, 0.014, 0.009]))
        put(x, 0, band(noise(0.03), 500, 4500) * env(int(0.03 * SR), 0.0006, 0.006), 0.7)
        for _ in range(rng.integers(5, 10)):  # loose grit
            put(x, rng.exponential(0.06) + 0.012, modes(0.02, [rng.uniform(2200, 6000)], [1], [0.0025]), rng.uniform(0.03, 0.12))
    elif place == "sand":
        put(x, 0, thump(84 * v, decay=0.05), 0.9)
        put(x, 0, band(noise(0.09), 300, 2600) * env(int(0.09 * SR), 0.002, 0.022), 0.6)
        for _ in range(34):  # dry grains landing again
            n = int(rng.uniform(0.002, 0.006) * SR)
            put(x, 0.01 + rng.exponential(0.05), band(noise(0.02)[:n + 64], 2500, 8000)[:n] * np.hanning(n), rng.uniform(0.03, 0.14))
    elif place == "clouds":
        put(x, 0, thump(104 * v, 0.4, 0.5, 0.09), 1.0)
        put(x, 0, air(0.22, 400, 900 * v, 350, 0.15), 0.35)
    elif place == "lava":
        put(x, 0, thump(76 * v, decay=0.07), 1.0)
        put(x, 0, modes(0.2, [255 * v, 520 * v, 910 * v], [0.4, 0.25, 0.12], [0.03, 0.02, 0.012]))
        for _ in range(rng.integers(5, 10)):  # hot stone cracking
            put(x, rng.exponential(0.07) + 0.01, band(noise(0.006), 1500, 7000) * env(int(0.006 * SR), 0.0003, 0.0012), rng.uniform(0.1, 0.35))
    elif place == "moon":  # heard through the ground, not the air
        put(x, 0, thump(70 * v, 0.42, 0.45, 0.1), 1.0)
        x = band(x, hi=650)
    else:
        put(x, 0, thump(128 * v, decay=0.04), 0.9)
        put(x, 0, modes(0.35, [905 * v, 1610 * v, 2540 * v, 3890 * v], [0.2, 0.14, 0.09, 0.05], [0.05, 0.035, 0.025, 0.015]))
        for _ in range(rng.integers(12, 20)):  # snow crunch
            n = int(rng.uniform(0.002, 0.008) * SR)
            put(x, abs(rng.normal(0.01, 0.035)), band(noise(0.02)[:n + 64], 2500, 9000)[:n] * np.hanning(n), rng.uniform(0.08, 0.3))
    return room(x, 0.25, 0.1)


def knock():
    """Glass or stone ball: a hard, short click over the thump."""
    v = rng.uniform(0.94, 1.06)
    x = modes(0.3, [1240 * v, 2710 * v, 4380 * v, 230 * v], [0.5, 0.35, 0.16, 0.8], [0.018, 0.01, 0.006, 0.04])
    put(x, 0, noise(0.004) * env(int(0.004 * SR), 0.0003, 0.001), 0.5)
    return room(x, 0.25, 0.12)


def air(sec, start, peak, end, loud=0.35):
    """Moving air: noise whose brightness rises and falls."""
    n = int(sec * SR)
    x, out, hop = noise(sec + 0.1), np.zeros(n + 2048), 256
    win = np.hanning(1024)
    for i in range(0, n, hop):
        p = i / n
        c = start + (peak - start) * p / loud if p < loud else peak + (end - peak) * (p - loud) / (1 - loud)
        out[i : i + 1024] += band(x[i : i + 1024], c * 0.6, c * 1.7) * win
    shape = np.interp(np.arange(n) / n, [0, loud, 1], [0, 1, 0]) ** 1.6
    return out[:n] * shape


def jump():
    v = rng.uniform(0.94, 1.08)
    x = np.zeros(int(0.4 * SR))
    put(x, 0, thump(150 * v, 0.2, -0.3, 0.04), 0.7)
    put(x, 0.004, air(0.3, 500, 1500 * v, 700, 0.25), 0.5)
    return room(x, 0.25, 0.1)


def smash():
    """Boards cracking, then pieces knocking together as they fall."""
    x = np.zeros(int(1.0 * SR))
    put(x, 0, thump(rng.uniform(70, 90), 0.3, 0.6, 0.07), 0.8)
    for at in np.sort(rng.exponential(0.018, 7)):
        n = int(0.05 * SR)
        put(x, at, band(noise(0.05), 700, 6500) * env(n, 0.0004, rng.uniform(0.004, 0.012)), rng.uniform(0.4, 0.9))
    for _ in range(13):
        f = rng.uniform(260, 900)
        at = 0.02 + rng.exponential(0.14)
        plank = modes(0.18, f * np.array([1, 2.76, 5.4]), [1, 0.5, 0.2], [0.03, 0.016, 0.008])
        put(x, at, plank, rng.uniform(0.15, 0.5) * np.exp(-at * 2.2))
    return room(x, 0.4, 0.16)


def coin():
    """A small metal disc flicked with a fingernail, ringing twice as it turns."""
    v = rng.uniform(0.985, 1.015)
    f = 2310 * v * np.array([1, 1.006, 1.58, 2.41, 2.43, 3.36])
    ring = modes(0.6, f, [0.5, 0.45, 0.32, 0.22, 0.2, 0.1], [0.13, 0.12, 0.09, 0.055, 0.05, 0.03])
    x = np.zeros(int(0.75 * SR))
    put(x, 0, ring, 0.6)
    put(x, rng.uniform(0.052, 0.064), ring * 1.0, 1.0)
    return room(x, 0.3, 0.12, 9000)


# ---------------------------------------------------------------- instruments


def body(x, peaks):
    out = x * 0.5
    for f, q, g in peaks:
        w = 2 * np.pi * f / SR
        a = np.sin(w) / (2 * q)
        out += g * lfilter([a / (1 + a), 0, -a / (1 + a)], [1, -2 * np.cos(w) / (1 + a), (1 - a) / (1 + a)], x)
    return out


UKE = [(290, 6, 1.4), (420, 7, 0.9), (640, 8, 0.6), (1150, 6, 0.4)]
GUITAR = [(105, 7, 1.2), (205, 8, 1.1), (390, 8, 0.6), (900, 6, 0.3)]
BASS = [(62, 5, 1.2), (110, 6, 1.0), (260, 7, 0.4)]


def pluck(midi, sec, force=0.7, ring=0.9, soft=0.5, box=UKE):
    """A real string: a plucked shape runs back and forth and loses its edge each pass."""
    f = hz(midi) * 2 ** (rng.normal(0, 3) / 1200)
    period = SR / f
    n = int(period - 0.5)
    frac = period - 0.5 - n
    burst = rng.uniform(-1, 1, n)
    burst = lfilter([1 - soft * (1.15 - force * 0.5)], [1, -soft * (1.15 - force * 0.5)], burst)
    at = max(1, int(n * rng.uniform(0.14, 0.24)))  # where along the string the finger is
    burst = burst - np.roll(burst, at)
    burst -= burst.mean()
    total = int(sec * SR)
    x = np.zeros(total)
    x[:n] = burst[:total]
    loss = 10 ** (-3 / (f * ring * 2.2))
    # y[i] = x[i] + loss * (average of two neighbours one trip ago), with a fractional delay
    a = np.zeros(n + 3)
    a[0] = 1
    a[n] -= loss * 0.5 * (1 - frac)
    a[n + 1] -= loss * 0.5
    a[n + 2] -= loss * 0.5 * frac
    y = lfilter([1], a, x)
    y *= np.minimum(1, np.arange(total) / (0.0008 * SR))
    ease_out(y)
    return body(y, box) * force


def kalimba(midi, sec, force=0.7):
    f = hz(midi)
    x = modes(sec, f * np.array([1, 2.0, 5.42, 8.9]), [1, 0.1, 0.13 * force, 0.04 * force], [0.55, 0.3, 0.06, 0.02])
    put(x, 0, band(noise(0.012), 900, 5000) * env(int(0.012 * SR), 0.0005, 0.003), 0.12)
    return x * force


def shaker(force):
    n = int(0.09 * SR)
    x = band(noise(0.09), 4500, 11000)
    return x * np.interp(np.arange(n) / n, [0, 0.3, 0.45, 1], [0, 0.35, 1, 0]) ** 2 * force * 0.35


def clap(force):
    x = np.zeros(int(0.22 * SR))
    for _ in range(4):  # several people, never together
        put(x, abs(rng.normal(0.006, 0.007)), band(noise(0.1), 800 * rng.uniform(0.8, 1.2), 3200) * env(int(0.1 * SR), 0.0006, 0.014), rng.uniform(0.5, 1))
    return x * force * 0.5


def foot(force):
    return thump(62, 0.25, 0.5, 0.06) * force


# ---------------------------------------------------------------- songs

SHAPES = {  # ukulele fingerings, low string to high
    "G": [67, 62, 67, 71], "Em": [67, 64, 67, 71], "C": [67, 60, 64, 72], "D": [69, 62, 66, 69], "Am": [69, 60, 64, 69], "Bm": [66, 62, 66, 71],
    "Dm": [69, 62, 65, 69], "Bb": [70, 62, 65, 70], "F": [69, 60, 65, 69], "A": [69, 61, 64, 69], "E": [68, 64, 68, 71], "B": [66, 63, 66, 71], "C#m": [68, 61, 64, 68],
}
ROOT = {"G": 43, "Em": 40, "C": 36, "D": 38, "Am": 45, "Bm": 35, "Dm": 38, "Bb": 34, "F": 41, "A": 45, "E": 40, "B": 35, "C#m": 37}


def song(name, bpm, chords, tune, lead, strum, swing, drums, low=0):
    beat = 60 / bpm
    length = len(chords) * 4 * beat
    size = int((length + 3) * SR)
    uke, bass, top, perc = (np.zeros(size) for _ in range(4))
    late = lambda spread=0.007: rng.normal(0, spread)
    when = lambda bar, b: (bar * 4 + b + (swing if abs(b % 1 - 0.5) < 0.01 else 0)) * beat
    for bar, chord in enumerate(chords):
        lift = 0.85 + 0.15 * np.sin(np.pi * (bar % 8) / 7)  # phrases breathe
        for b, way, force in strum:
            if rng.random() < 0.06:
                continue
            strings = SHAPES[chord] if way > 0 else SHAPES[chord][::-1][:3]
            at, gap = when(bar, b) + late(), rng.uniform(0.007, 0.014)
            for i, note in enumerate(strings):
                put(uke, at + i * gap, pluck(note + low, 1.1, force * lift * rng.uniform(0.7, 1), 0.55, 0.45, UKE if not low else GUITAR))
        put(bass, when(bar, 0) + late(0.005), pluck(ROOT[chord], 1.3, 0.9, 1.1, 0.82, BASS))
        put(bass, when(bar, 2) + late(0.005), pluck(ROOT[chord] + (7 if bar % 2 else 0), 1.1, 0.7, 0.9, 0.82, BASS))
        if bar % 4 == 3:
            put(bass, when(bar, 3.5) + late(0.005), pluck(ROOT[chord] + 2, 0.5, 0.5, 0.6, 0.82, BASS))
        if drums and bar >= 2:
            for e in range(8):
                put(perc, when(bar, e / 2) + late(0.004), shaker((0.8 if e % 2 else 0.45) * rng.uniform(0.7, 1.1)))
            put(perc, when(bar, 0) + late(0.004), foot(0.7))
            put(perc, when(bar, 2) + late(0.004), foot(0.45))
            if drums > 1 and bar % 16 >= 8:
                for b in (1, 3):
                    put(perc, when(bar, b) + late(0.005), clap(rng.uniform(0.6, 0.9)))
    for bar, b, note, hold in tune:
        at, force = when(bar, b) + late(0.009), rng.uniform(0.6, 0.95)
        if lead == "kalimba":
            put(top, at, kalimba(note, 1.8, force))
        else:
            put(top, at, pluck(note, min(2, hold * beat + 0.6), force, 1.2, 0.35, GUITAR if lead == "guitar" else UKE))
            if hold >= 2 and rng.random() < 0.5:  # a small grace note, as a player would add
                put(top, at - 0.055, pluck(note - 2, 0.1, force * 0.5, 0.4, 0.35, UKE))
    level = lambda x: x / (np.sqrt(np.mean(x ** 2)) + 1e-9)
    mix = mix_to(0.75 * room(level(band(uke, lo=150)), 0.7, 0.2), room(level(bass), 0.4, 0.06), 0.8)
    lead_part = room(level(top), 0.7, 0.3)
    mix = mix_to(mix, lead_part, 0.62)
    if drums:
        mix = mix_to(mix, room(level(perc), 0.5, 0.18), 0.32)
    mix = np.tanh(mix / np.max(np.abs(mix)) * 1.5)
    # The ring of the last chord stays in the file. The game starts the next pass over it.
    save(f"music-{name}", mix[: int((length + 2.4) * SR)], 0.8, 0.5)
    return round(length, 4)


def mix_to(a, b, gain):
    n = max(len(a), len(b))
    out = np.zeros((n, 2))
    out[: len(a)] += a
    out[: len(b)] += gain * b
    return out


def phrase(bars, start=0, up=0):
    """bars: one string per bar, such as '0:71:1 1:74:.5'. Beat, note, length."""
    out = []
    for i, bar in enumerate(bars):
        for part in bar.split():
            b, note, hold = part.split(":")
            out.append((start + i, float(b), int(note) + up, float(hold)))
    return out


def grass_song():
    a = ["0:71:1 1:74:1 2:79:1.5 3.5:78:.5", "0:76:1 1:74:1 2:71:2", "0:72:1 1:76:1 2:79:1 3:76:1", "0:74:3"]
    a2 = ["0:71:1 1:74:1 2:79:1.5 3.5:81:.5", "0:83:1.5 1.5:81:.5 2:79:2", "0:76:1 1:79:.5 1.5:76:.5 2:74:1 3:69:1", "0:67:3"]
    b = ["0:76:1.5 1.5:78:.5 2:79:2", "0:78:1 1:74:1 2:71:2", "0:72:.5 0.5:74:.5 1:76:1 2:72:2", "0:74:1 1:76:1 2:78:1"]
    return song("grass", 106, "G Em C D G Em C D C Bm Am D G Em C G".split(),
                            phrase(a, 0) + phrase(a2, 4) + phrase(b, 8) + phrase(a2, 12), "uke",
                            [(0, 1, .8), (1, 1, .6), (1.5, -1, .45), (2.5, -1, .5), (3, 1, .65), (3.5, -1, .45)], 0.07, 2)


def canyon_song():
    c = ["0:74:2 2:77:1 3:76:1", "0:74:1.5 1.5:72:.5 2:69:2", "0:70:1 1:74:1 2:77:2", "0:76:3"]
    c2 = ["0:81:2 2:79:1 3:77:1", "0:76:1 1:77:.5 1.5:76:.5 2:72:2", "0:74:1 1:72:1 2:70:2", "0:69:1 1:73:1 2:74:2"]
    return song("canyon", 88, "Dm C Bb A Dm C Bb A Dm F C Am".split(),
                             phrase(c, 0) + phrase(c2, 4) + phrase(["0:74:1 1:77:1 2:81:2", "0:79:1.5 1.5:77:.5 2:72:2", "0:76:2 2:79:2", "0:76:1 1:74:1 2:72:1.5"], 8), "guitar",
                             [(0, 1, .7), (1.5, -1, .4), (2, 1, .5), (3, 1, .55), (3.5, -1, .4)], 0.03, 1, -12)


def ice_song():
    d = ["0:76:1 1:80:1 2:83:1 3:88:1", "0:87:1.5 1.5:83:.5 2:80:2", "0:81:1 1:85:1 2:88:2", "0:87:1 1:83:1 2:78:2"]
    d2 = ["0:88:1 1:83:1 2:80:1 3:83:1", "0:85:2 2:80:2", "0:81:.5 0.5:83:.5 1:85:1 2:81:2", "0:80:1 1:78:1 2:76:2"]
    return song("ice", 92, "E C#m A B E C#m A B A E B E".split(),
                          phrase(d, 0) + phrase(d2, 4) + phrase(["0:85:1 1:81:1 2:88:2", "0:83:1 1:80:1 2:76:2", "0:78:1 1:83:1 2:87:2", "0:88:3"], 8), "kalimba",
                          [(0, 1, .5), (1, -1, .35), (2, 1, .45), (3, -1, .35)], 0.0, 0)


def sand_song():
    a = ["0:72:.5 1:76:.5 1.5:79:1 3:77:1", "0:76:1 1.5:74:.5 2:72:2", "0:74:.5 1:77:.5 1.5:81:1 3:79:1", "0:79:3"]
    b = ["0:81:1 1:79:.5 1.5:77:.5 2:76:2", "0:77:1 1:76:.5 1.5:74:.5 2:72:2", "0:74:1 1:76:1 2:77:1 3:74:1", "0:71:1 1:74:1 2:72:1.5"]
    return song("sand", 112, "C Am F G C Am F G F C Dm G F C G C".split(),
                phrase(a, 0) + phrase(a, 4) + phrase(b, 8) + phrase(b, 12), "uke",
                [(0, 1, .75), (1.5, -1, .5), (2, 1, .4), (2.5, -1, .5), (3.5, -1, .55)], 0.05, 2)


def clouds_song():
    a = ["0:79:1.5 1.5:83:.5 2:86:2", "0:84:1 1:83:1 2:79:2", "0:81:1.5 1.5:78:.5 2:74:2", "0:76:1 1:78:1 2:79:2"]
    b = ["0:83:2 2:81:1 3:79:1", "0:78:1 1:81:1 2:86:2", "0:84:1 1:79:1 2:76:2", "0:78:1.5 1.5:81:.5 2:79:2"]
    return song("clouds", 84, "G C D Em G C D G Em D C G".split(),
                phrase(a, 0) + phrase(b, 4) + phrase(a, 8), "kalimba",
                [(0, 1, .45), (1, 1, .3), (2, -1, .4), (3, 1, .3)], 0.0, 0)


def lava_song():
    a = ["0:69:.5 0.5:69:.5 1.5:72:.5 2:71:1 3:69:1", "0:67:1 1:69:1 2:64:2", "0:65:.5 0.5:69:.5 1.5:72:.5 2:74:2", "0:71:1 1:68:1 2:64:1.5"]
    b = ["0:76:1 1:74:.5 1.5:72:.5 2:71:1 3:72:1", "0:74:1.5 1.5:72:.5 2:69:2", "0:72:1 1:71:1 2:69:1 3:65:1", "0:68:1 1:71:1 2:76:2"]
    return song("lava", 118, "Am G F E Am G F E Am Dm F E Am Dm F E".split(),
                phrase(a, 0) + phrase(a, 4) + phrase(b, 8) + phrase(b, 12), "guitar",
                [(0, 1, .8), (0.5, 1, .45), (1.5, -1, .55), (2, 1, .7), (3, 1, .6), (3.5, -1, .5)], 0.0, 2, -12)


def moon_song():
    a = ["0:83:2 2:78:2", "0:80:3", "0:76:1.5 1.5:80:.5 2:83:2", "0:81:1 1:80:1 2:78:2"]
    b = ["0:88:2 2:87:1 3:83:1", "0:85:2 2:80:2", "0:81:1.5 1.5:83:.5 2:76:2", "0:78:3"]
    return song("moon", 72, "E C#m A B E C#m A B".split(),
                phrase(a, 0) + phrase(b, 4), "kalimba", [(0, 1, .4), (2, -1, .3)], 0.0, 0)


def jingles():
    x = np.zeros(int(2.6 * SR))
    for i, note in enumerate([67, 71, 74, 79]):
        put(x, i * 0.115 + rng.normal(0, 0.005), pluck(note, 1.6, 0.8, 1, 0.35))
    for i, note in enumerate([67, 74, 79, 83]):
        put(x, 0.56 + i * 0.016, pluck(note, 1.9, 0.95, 1.2, 0.35))
        put(x, 0.56 + i * 0.016, kalimba(note + 12, 1.8, 0.35))
    save("win", room(x, 0.7, 0.25))
    x = np.zeros(int(2.0 * SR))
    for i, note in enumerate([67, 64, 60]):
        put(x, i * 0.24 + rng.normal(0, 0.008), pluck(note, 1.3, 0.6 - i * 0.08, 0.8, 0.6))
    save("lose", room(x, 0.6, 0.2))


def bounces(*places):
    for place in places:
        for i in range(5):
            save(f"bounce-{place}-{i + 1}", bounce(place))


def effects():
    bounces("grass", "canyon", "ice")
    for i in range(4):
        save(f"knock-{i + 1}", knock())
        save(f"jump-{i + 1}", jump(), 0.7)
        save(f"smash-{i + 1}", smash(), 0.9)
        save(f"coin-{i + 1}", coin(), 0.6)
    x = np.zeros(int(1.3 * SR))
    for i, note in enumerate([72, 76, 79, 84]):
        put(x, i * 0.062 + rng.normal(0, 0.004), kalimba(note, 1.0, 0.6 + i * 0.1))
    save("pickup", room(x, 0.5, 0.25))
    x = np.zeros(int(0.9 * SR))
    put(x, 0, air(0.55, 300, 1900, 500, 0.45), 1.0)
    put(x, 0, kalimba(67, 0.8, 0.5), 0.35)
    save("power", room(x, 0.4, 0.2))
    x = np.zeros(int(0.9 * SR))
    put(x, 0, air(0.7, 400, 3200, 600, 0.2))
    save("speed", room(x, 0.4, 0.15))
    save("rewind", room(air(0.6, 2600, 900, 300, 0.75), 0.4, 0.2), 0.7)
    # A bent steel ruler let go at the edge of a table.
    t = np.arange(int(0.8 * SR)) / SR
    f = 95 + 120 * (1 - np.exp(-t / 0.16))
    turn = 2 * np.pi * np.cumsum(f) / SR
    twang = sum(np.sin(turn * k + k) / k ** 1.4 * np.exp(-t * (3 + 2.2 * k)) for k in range(1, 9))
    x = ease_out(twang * np.minimum(1, t / 0.002))
    put(x, 0, thump(100, 0.3, 0.4, 0.06), 1.2)
    save("spring", room(x, 0.35, 0.12))
    x = modes(0.12, [720, 1890, 3300], [1, 0.4, 0.15], [0.016, 0.009, 0.005])
    put(x, 0, noise(0.004) * env(int(0.004 * SR), 0.0003, 0.001), 0.25)
    save("click", room(x, 0.15, 0.08), 0.55)
    x = np.zeros(int(1.0 * SR))
    for at in (0, 0.07, 0.13, 0.21):
        put(x, at + rng.normal(0, 0.006), modes(0.5, rng.uniform(2100, 2700) * np.array([1, 1.58, 2.41, 3.3]), [0.5, 0.3, 0.2, 0.1], [0.09, 0.06, 0.04, 0.02]), rng.uniform(0.5, 1))
    save("buy", room(x, 0.3, 0.15, 9000), 0.6)
    for i in range(3):  # small birds, far off
        x = np.zeros(int(1.6 * SR))
        at, base = 0.0, rng.uniform(3000, 3900)
        for _ in range(rng.integers(3, 6)):
            d = rng.uniform(0.05, 0.13)
            t = np.arange(int(d * SR)) / SR
            p = t / d
            f = base * (1 + rng.uniform(-0.12, 0.2) * np.sin(np.pi * p) + rng.uniform(-0.15, 0.1) * p + 0.015 * np.sin(2 * np.pi * 38 * t))
            put(x, at, np.sin(2 * np.pi * np.cumsum(f) / SR) * np.sin(np.pi * p) ** 1.5 * (0.85 + 0.15 * band(noise(d + 0.01), hi=200)[: len(t)]), rng.uniform(0.4, 1))
            at += d + rng.uniform(0.03, 0.14)
        save(f"bird-{i + 1}", room(x, 0.9, 0.6), 0.4)


PARTS = {"effects": effects, "jingles": jingles, "grass": grass_song, "canyon": canyon_song, "ice": ice_song,
         "sand": sand_song, "clouds": clouds_song, "lava": lava_song, "moon": moon_song,
         "more-bounces": lambda: bounces("sand", "clouds", "lava", "moon")}

if __name__ == "__main__":
    # Name some parts to make only those. Each part has its own seed, so the order does not matter.
    OUT.mkdir(parents=True, exist_ok=True)
    for name in sys.argv[1:] or PARTS:
        rng = np.random.default_rng(20261228 + list(PARTS).index(name))
        print(name, PARTS[name]() or "")
