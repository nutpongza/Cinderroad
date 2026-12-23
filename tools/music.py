"""Composes and plays the game's music. Only needed to change it.
The tunes below are original. They are played with the orchestra samples of VSCO 2 Community Edition (CC0, https://github.com/sgossner/VSCO-2-CE).
Usage: python3 tools/music.py path/to/VSCO-2-CE [track ...]      (needs numpy and ffmpeg; writes assets/music/*.mp3)
A track is a perfect circle: notes and echo that run past the end come back in at the start."""
import json, os, re, subprocess, sys, wave
from multiprocessing import Pool
import numpy as np

SR, LIB, OUT = 44100, sys.argv[1], 'assets/music'
PAD = 0.25  # seconds of the loop repeated before its start and after its end, so the MP3's own silence never reaches the join
STEP = {'C': 0, 'C#': 1, 'Db': 1, 'D': 2, 'D#': 3, 'Eb': 3, 'E': 4, 'F': 5, 'F#': 6, 'Gb': 6, 'G': 7, 'G#': 8, 'Ab': 8, 'A': 9, 'A#': 10, 'Bb': 10, 'B': 11}
midi = lambda s: STEP[s[:-1]] + 12 * int(s[-1]) + 12  # C4 = 60

# ---------- the orchestra: folder, which files, loudness, seat (left -1 .. right 1), seconds to fade out, seconds to fade in
ORCH = {
    'horn': ('Brass/F Horn/sus', '_v2_', 1.0, -0.35, 0.22, 0.02), 'hornS': ('Brass/F Horn/stac', '_v3_', 0.9, -0.35, 0.15, 0),
    'tpt': ('Brass/Trumpet/sus', '_v3_', 0.62, 0.3, 0.16, 0.01),
    'tbn': ('Brass/Tenor Trombone/sus', '_v3_', 0.95, 0.35, 0.2, 0.01), 'tbnS': ('Brass/Tenor Trombone/stac', '_v4_', 0.9, 0.35, 0.15, 0),
    'tuba': ('Brass/Tuba/sus', '_v3_', 0.8, 0.25, 0.2, 0.01), 'tubaS': ('Brass/Tuba/stac', '_v2_', 0.85, 0.25, 0.15, 0),
    'vln': ('Strings/Violin Section/susVib', '_v2', 0.85, -0.4, 0.3, 0.05), 'vlnS': ('Strings/Violin Section/Spic', '_v2_', 0.6, -0.4, 0.2, 0), 'vlnT': ('Strings/Violin Section/Trem', '_v2', 0.7, -0.4, 0.3, 0.05),
    'vla': ('Strings/Viola Section/susvib', '_v1', 0.6, 0.12, 0.5, 0.12), 'vlaS': ('Strings/Viola Section/spic', '_v2_', 0.6, 0.12, 0.2, 0), 'vlaZ': ('Strings/Viola Section/pizz', '_v2', 0.65, 0.12, 0.3, 0), 'vlaT': ('Strings/Viola Section/trem', '_v2', 0.6, 0.12, 0.3, 0.05),
    'vc': ('Strings/Cello Section/susvib', '_v3_', 0.75, 0.35, 0.35, 0.05), 'vcP': ('Strings/Cello Section/susvib', '_v1_', 0.6, 0.35, 0.5, 0.12), 'vcS': ('Strings/Cello Section/spic', '_v2_', 0.8, 0.35, 0.2, 0), 'vcZ': ('Strings/Cello Section/pizzT', '_v2', 0.8, 0.35, 0.4, 0),
    'cb': ('Strings/Solo Contrabass/SusVib', '_v1_', 0.6, 0.5, 0.35, 0.05), 'cbS': ('Strings/Solo Contrabass/Spic', '_v', 0.8, 0.5, 0.2, 0), 'cbZ': ('Strings/Solo Contrabass/Pizz', '_v', 0.75, 0.5, 0.4, 0),
    'fl': ('Woodwinds/Flute/susvib', '', 0.62, -0.12, 0.18, 0.02), 'ob': ('Woodwinds/Oboe/Vib', '', 0.5, 0.08, 0.18, 0.02),
    'cl': ('Woodwinds/Clarinet/susLong', '_v2_', 0.6, -0.08, 0.2, 0.02), 'picc': ('Woodwinds/Piccolo/Sus', '', 0.28, -0.12, 0.12, 0.02),
    'harp': ('Strings/Harp', '', 0.6, -0.55, 1.5, 0), 'glock': ('Percussion/Glock', '', 0.2, -0.25, 1.5, 0),
}
HIT = {  # drums: files, loudness, seat
    'bd': ('BDrumNewhit_v6', 1.1, 0.1), 'bdp': ('BDrumNewhit_v4', 0.8, 0.1), 'sn': ('Snare2-HitSN_v7', 0.5, -0.1), 'snp': ('Snare2-HitSN_v5', 0.28, -0.1), 'roll': ('Snare2-rollSN_v3', 0.35, -0.1),
    'crash': ('cymbal-crash1_mf', 0.55, 0.2), 'swell': ('susCymb1-cresc-Median', 0.4, 0.2), 'tri': ('Triangle6-Hit_v1', 0.13, 0.3), 'tamb': ('Tamb1-Hit_v2', 0.16, 0.25), 'gong': ('gongHit_mf', 0.6, 0.3), 'anvil': ('Anvil_Hit1_v3', 0.22, 0.4),
}
TIMP = [('1', 41.5), ('2', 46.8), ('3', 49.5), ('4', 52.45), ('5', 54.6)]  # the pitch each drum was tuned to

seen = {}
def load(path):
    if path in seen: return seen[path]
    w = wave.open(path); ch, sw, raw = w.getnchannels(), w.getsampwidth(), w.readframes(w.getnframes()); assert w.getframerate() == SR
    if sw == 3: a = np.frombuffer(raw, np.uint8).reshape(-1, 3).astype(np.int32); x = ((a[:, 0] << 8) | (a[:, 1] << 16) | (a[:, 2] << 24)) / 2 ** 31
    else: x = np.frombuffer(raw, {2: np.int16, 4: np.int32}[sw]) / 2 ** (8 * sw - 1)
    x = x.reshape(-1, ch); x = np.repeat(x, 2, 1) if ch == 1 else x[:, :2]; x = x - x.mean(0)
    n = SR // 50; e = np.sqrt(np.convolve((x ** 2).mean(1), np.ones(n) / n, 'same')); top = e[:SR * 2].max(); seen[path] = (x / (top + 1e-9) * 0.1, e / (top + 1e-9)); return seen[path]  # every sample equally loud: the score decides who is heard
def files(folder, which):
    out = {}
    for f in sorted(os.listdir(f'{LIB}/{folder}')):
        m = re.search(r'_([A-G]#?)(\d)[_.]', f)
        if m and re.search(which, f): out.setdefault(STEP[m[1]] + 12 * int(m[2]) + (12 if 'Harp' in folder else 24), []).append(f'{LIB}/{folder}/{f}')  # this library calls middle C "C3", except for the harp
    return out
def players(who):  # the library's held horn notes stop at middle C; a soft trumpet takes over above
    have = files(*ORCH[who][:2])
    return {**have, **{p: f for p, f in files('Brass/Trumpet/sus', '_v1_').items() if p > 63}} if who == 'horn' else have
TUNE = {}
def cents(path, want):  # how far a sample is out of tune, from its strongest low overtone
    if path not in TUNE:
        x = load(path)[0].mean(1)[SR // 8:SR // 8 + SR // 2]; F = np.abs(np.fft.rfft(x * np.hanning(len(x)), 1 << 19)); best = (0, 0)
        for k in (1, 2, 3):
            f = 440 * 2 ** ((want - 69) / 12) * k; a, b = (int(f * 2 ** (s / 12) * (1 << 19) / SR) for s in (-0.45, 0.45)); i = a + int(F[a:b].argmax()); best = max(best, (float(F[i]), 12 * np.log2(i * SR / (1 << 19) / f)))
        TUNE[path] = best[1] if abs(best[1]) < 0.35 else 0
    return TUNE[path]

class Track:
    def __init__(self, bpm, beats, bars, seed=1):
        self.spb, self.beats, self.n = 60 / bpm, beats, round(60 / bpm * beats * bars * SR); self.mix = np.zeros((self.n, 2)); self.rng = np.random.default_rng(seed); self.turn = {}; self.score = []; self.sets = {}
    def put(self, x, at, seat, vol):
        x = x * vol * np.array([min(1, 1 - seat), min(1, 1 + seat)]); i = int(at * SR) % self.n
        while len(x): k = min(len(x), self.n - i); self.mix[i:i + k] += x[:k]; x = x[k:]; i = 0
    def note(self, who, beat, dur, pitch, vol=1.0):
        folder, which, loud, seat, out, fade = ORCH[who]; have = self.sets.get(who) or self.sets.setdefault(who, players(who)); near = min(have, key=lambda p: (abs(p - pitch), p)); assert abs(near - pitch) < 8, (who, pitch, near)
        k = self.turn[who] = self.turn.get(who, -1) + 1; path = have[near][k % len(have[near])]; x, e = load(path); long = fade > 0
        i0 = max(0, int(np.argmax(e > (0.7 if long else 0.15))) - (SR // 50 if long else SR // 90)); r = 2 ** ((pitch - near - cents(path, near)) / 12)  # skip slow bow starts so the note is on the beat
        want = dur * self.spb; n = int((want + out) * SR) if long or who == 'harp' else int(min(2.5, max(want, 0.25) + out) * SR); t = i0 + np.arange(n) * r; t = t[t < len(x) - 1]; y = np.stack([np.interp(t, np.arange(len(x)), x[:, c]) for c in (0, 1)], 1)
        env = np.minimum(1, (np.arange(len(y)) + 1) / (SR * max(fade, 0.003))) * np.clip((len(y) - np.arange(len(y))) / (SR * out), 0, 1) ** 1.5; late = self.rng.normal(0, 0.006); self.put(y * env[:, None], beat * self.spb + late, seat, loud * vol * self.rng.uniform(0.92, 1.06)); self.score.append((who, beat, dur, pitch))
    def line(self, who, bar, text, vol=1.0, up=0, gap=0.04, swell=True):  # "D4:1 A4:2 r:1" from a bar on; several players may share a line
        b = bar * self.beats
        for w in text.replace('|', ' ').split():
            p, d = w.split(':'); d = float(d)
            if p != 'r':
                for q in who.split('+'): self.note(q, b, d - gap, midi(p) + 12 * up, vol * (1 + 0.08 * (b % self.beats == 0)))
            b += d
        return b / self.beats - bar
    def hit(self, what, beat, vol=1.0, end=False):
        f, loud, seat = HIT[what]; fs = [p for p in sorted(os.listdir(f'{LIB}/Percussion')) if p.startswith(f)]; k = self.turn[what] = self.turn.get(what, -1) + 1; x, e = load(f'{LIB}/Percussion/{fs[k % len(fs)]}'); at = beat * self.spb
        if end: x = x[:int(np.argmax(e)) + SR // 2]; at -= int(np.argmax(e)) / SR  # a swell is loudest on the beat
        n = min(len(x), SR * 5); self.put(x[:n] * np.clip((n - np.arange(n)) / SR * 4, 0, 1)[:, None], at + self.rng.normal(0, 0.004), seat, loud * vol * self.rng.uniform(0.9, 1.05))
    def timp(self, beat, pitch, vol=1.0):
        d, p = min(TIMP, key=lambda t: abs(t[1] - pitch)); fs = [f for f in sorted(os.listdir(f'{LIB}/Percussion/Timpani')) if f.startswith(f'Timpani{d}_Hit_v' + ('3' if vol < 0.6 or d == '1' else '4'))]; k = self.turn['t'] = self.turn.get('t', -1) + 1; x, _ = load(f'{LIB}/Percussion/Timpani/{fs[k % len(fs)]}')
        r = 2 ** ((pitch - p) / 12); t = np.arange(int(1.6 * SR)) * r; t = t[t < len(x) - 1]; y = np.stack([np.interp(t, np.arange(len(x)), x[:, c]) for c in (0, 1)], 1); self.put(y * np.clip((len(y) - np.arange(len(y))) / SR, 0, 1)[:, None], beat * self.spb, 0.2, 0.9 * vol)
    def finish(self, hall=2.0, wet=0.32):
        n = self.n; t = np.arange(int(hall * SR)) / SR; rng = np.random.default_rng(7); ir = np.zeros((n, 2)); m = min(n, len(t))
        for c in (0, 1):
            w = np.fft.rfft(rng.normal(size=len(t))); f = np.fft.rfftfreq(len(t), 1 / SR); tail = 0
            for lo, hi, life in ((120, 500, 1.0), (500, 2000, 0.85), (2000, 5000, 0.6), (5000, 11000, 0.35)): tail = tail + np.fft.irfft(w * ((f >= lo) & (f < hi)), len(t)) * np.exp(-6.9 * t / (hall * life))
            tail *= np.clip((t - 0.018) / 0.03, 0, 1); ir[:m, c] = (tail / np.sqrt((tail ** 2).sum()))[:m]
        F = np.fft.rfft(self.mix, axis=0); fr = np.fft.rfftfreq(n, 1 / SR)[:, None]; dry = 1 / (1 + (28 / np.maximum(fr, 1)) ** 4); x = np.fft.irfft(F * dry * (1 + wet * np.fft.rfft(ir, axis=0)), n, axis=0)
        x *= 0.125 / np.sqrt((x ** 2).mean())  # even loudness, then a gentle limiter that also works around the join
        g = np.minimum(1, 0.8 / np.maximum(np.abs(x).max(1), 1e-9)); w = SR // 200; q = np.concatenate([g[-4 * w:], g, g[:4 * w]]); from_ = np.lib.stride_tricks.sliding_window_view(q, 2 * w + 1).min(1); s = np.convolve(from_, np.hanning(2 * w + 1) / np.hanning(2 * w + 1).sum(), 'same'); g = s[3 * w:3 * w + n]
        return np.clip(x * g[:, None], -0.98, 0.98)

CHORD = {'': (0, 4, 7), 'm': (0, 3, 7), '7': (0, 4, 10), 'sus': (0, 5, 7)}
def chord(name):  # 'F#m/A' -> (bass note, the notes above it) as steps of the scale
    top, _, low = name.partition('/'); m = re.match(r'([A-G][#b]?)(.*)', top); r = STEP[m[1]]; return STEP[low or m[1]], [(r + k) % 12 for k in CHORD[m[2]]]
def near(step, around): return min((p for p in range(step, 110, 12)), key=lambda p: abs(p - around))
def voices(name, around, n=3):  # chord notes in close position around a pitch
    ps = sorted({p for s in chord(name)[1] for p in range(s, 110, 12)}, key=lambda p: abs(p - around))[:n]; return sorted(ps)

# ---------- 1. The Cinder Road: a bright marching adventure in D, for the waves ----------
def road():
    T = Track(118, 4, 44); C = lambda bar, names: [(bar + i, c) for i, c in enumerate(names.split())]
    intro, a, a2, b, c, out = 0, 4, 12, 20, 28, 40
    tune = 'D4:1 A4:2 F#4:.5 G4:.5 | B4:1.5 A4:.5 G4:1 D4:1 | F#4:1 B4:2 A4:.5 B4:.5 | C#5:1.5 B4:.5 A4:2 | D5:1.5 C#5:.5 B4:1 A4:1 | B4:1 G4:1 D4:1 G4:.5 A4:.5 | B4:1 A4:1 G4:1 F#4:.5 G4:.5 | E4:2 F#4:.5 G4:.5 A4:1'
    high = 'D5:1 A5:2 F#5:.5 G5:.5 | G5:1.5 E5:.5 C5:1 E5:1 | D5:1 B5:2 A5:.5 G5:.5 | A5:3 F#5:.5 G5:.5 | B5:1.5 A5:.5 F#5:1 D5:1 | G5:1.5 F#5:.5 D5:1 B4:1 | E5:1 F#5:1 G5:1 B5:1 | A5:3 r:1'
    play1 = 'F#5:.5 E5:.5 D5:.5 F#5:.5 B5:1 A5:1 | G5:.5 F#5:.5 E5:.5 D5:.5 B4:1 D5:1 | F#5:.5 G5:.5 A5:1 D6:1 A5:1 | E5:.5 F#5:.5 G5:.5 E5:.5 C#5:1 A4:1'
    play2 = 'B4:.5 D5:.5 G5:1 F#5:.5 G5:.5 B5:1 | A5:1.5 F#5:.5 D5:1 F#5:1 | G5:.5 F#5:.5 E5:1 G5:1 B5:1 | A5:2 C#6:1 E6:1'
    full = 'D5:1.5 A4:.5 D5:1 F#5:1 | E5:1.5 C5:.5 G5:2 | D5:1.5 B4:.5 D5:1 G5:1 | F#5:3 E5:.5 F#5:.5 | F5:1.5 D5:.5 F5:1 Bb5:1 | G5:1.5 E5:.5 G5:1 C6:1 | A5:3 F#5:1 | E5:2 C#5:1 A4:1'
    end = 'D5:1.5 A4:.5 D5:1 F#5:1 | G5:1.5 F#5:.5 D5:1 B4:1 | C5:1 E5:1 G5:1 E5:1 | D5:4'
    H = C(intro, 'D G/D D Asus') + C(a, 'D G Bm A D G Em A') + C(a2, 'D C G D Bm G Em A') + C(b, 'Bm G D A G D/F# Em A') + C(c, 'D C G D Bb C D A') + C(c + 8, 'D G C D') + C(out, 'D G/D D Asus')
    T.line('horn', a, tune, 0.95); T.line('cl', a, tune, 0.35); T.line('vc', a + 4, 'F#3:2 D3:2 | G3:2 B3:2 | E3:2 G3:2 | A3:3 A3:1', 0.5)
    T.line('vln', a2, high, 1.0); T.line('tpt', a2, high, 0.5, -1); T.line('vlnS', a2, high, 0.35)
    T.line('horn', a2, 'F#4:2 A4:2 | G4:2 E4:2 | D4:2 G4:2 | F#4:2 A4:2 | D4:4 | B3:2 D4:2 | G4:2 E4:2 | E4:2 C#4:2', 0.6)
    T.line('fl', b, play1, 1.0); T.line('glock', b, play1, 0.7, 1); T.line('ob', b + 4, play2, 1.0); T.line('fl', b + 4, play2, 0.45)
    T.line('cl', b, 'D4:4 | D4:2 G4:2 | F#4:4 | E4:2 G4:2 | G4:4 | F#4:4 | E4:2 G4:2 | E4:4', 0.6)
    T.line('tpt', c, full, 0.95); T.line('horn', c, full, 0.8, -1); T.line('vln', c, full, 0.85); T.line('tpt', c + 8, end, 0.9); T.line('horn', c + 8, end, 0.8, -1); T.line('vln', c + 8, end, 0.85); T.line('picc', c + 4, 'F6:1.5 D6:.5 F6:1 Bb6:1 | G6:1.5 E6:.5 G6:1 C7:1 | A6:4', 0.6)
    T.line('fl', out, 'A5:3 F#5:1 | G5:2 D5:2 | F#5:3 E5:1 | D5:4', 0.6); T.line('horn', intro, 'r:4 | r:4 | D4:1.5 A3:.5 D4:2 | E4:1 D4:1 E4:2', 0.55)
    for bar, name in H:
        q = bar * 4; low, notes = chord(name); bass = near(low, 38); soft = bar < a or bar >= out; light = b <= bar < b + 8; big = c <= bar < out; v = voices(name, 62)
        if soft or light:  # harp and plucked strings
            up = [near(low, 45)] + voices(name, 57) + voices(name, 69) + [voices(name, 76)[-1]]
            for i in range(8): T.note('harp', q + i / 2, 1, up[i], 0.75 if soft else 0.55)
        if light:
            for i in (0, 2): T.note('cbZ', q + i, 1, bass, 0.9); T.note('vcZ', q + i, 1, bass + 12, 0.8)
            for i in (1, 3):
                for p in v: T.note('vlaZ', q + i, 0.5, p, 0.5)
            T.hit('tri', q, 0.8); T.hit('tri', q + 2, 0.5)
            for i in (0, 1.5, 2, 3): T.hit('tamb', q + i, 0.5 if i else 0.7)
            for i, p in enumerate(voices(name, 50)): T.note('vcP', q, 4, p, 0.35)
        else:
            root = near(low, 50); fifth = notes[2]; run = [root, near(fifth, root + 5), root + 12, near(fifth, root + 5), near(notes[1], root + 12), near(fifth, root + 5), root + 12, near(fifth, root + 5)]
            for i in range(8): T.note('vlaS' if soft else 'vcS', q + i / 2, 0.4, run[i] + (12 if soft and root < 48 else 0), (0.62 if i % 2 else 0.8) * (0.7 if soft else 1))
            if not soft:
                for i in range(8): T.note('vlaS', q + i / 2, 0.4, v[(i * 2 + i // 3) % 3], 0.45)
                for i in ((0, 1.5, 2, 3) if big else (0, 2)): T.note('cbS', q + i, 0.8, bass, 0.9)
            for p in voices(name, 60 if soft else 57): T.note('vla', q, 4, p, 0.32 if soft else 0.42)
            T.note('cb', q, 4, bass, 0.4 if soft else 0.55)
        if bar >= a2 and not soft and not light:
            for i, vol in ((0, 1), (1, 0.55), (1.5, 0.45), (2, 0.9), (2.5, 0.35), (3, 0.6), (3.25, 0.3), (3.5, 0.45), (3.75, 0.35)): T.hit('snp', q + i, vol)
        if big:
            for p in voices(name, 55): T.note('tbn', q, 3.8, p, 0.36)
            T.note('tuba', q, 3.6, near(low, 36 if low > 2 else 38), 0.5); T.hit('bd', q, 0.7); T.hit('bdp', q + 2, 0.7); T.timp(q, near(low, 46), 0.8); T.timp(q + 2, near(low, 46), 0.5)
        elif a <= bar < b: T.hit('bdp', q, 0.8); T.timp(q, near(low, 46), 0.55)
    for bar in (a, a2, c, c + 4, c + 8): T.hit('swell', bar * 4, 0.8, True); T.hit('crash', bar * 4, 0.9 if bar >= c else 0.6)
    for i in range(4): T.timp(c * 4 - 2 + i / 2, 45, 0.5 + i * 0.12)
    return T

# ---------- 2. Green Hours: a light dance in three for the title and the quieter rounds ----------
def meadow():
    T = Track(114, 3, 40); first, mid, again, last = 4, 12, 20, 28
    tune = 'D5:1 G5:1.5 A5:.5 | B5:2 G5:1 | E5:1 G5:1 C6:1 | A5:2 F#5:.5 A5:.5 | B5:1 D6:1 B5:1 | F#5:1.5 G5:.5 F#5:1 | E5:.5 F#5:.5 G5:1 E5:1 | D5:2 r:1'
    turn = 'B4:1 E5:1.5 F#5:.5 | D5:2 B4:1 | C5:1 E5:1 G5:1 | D5:2 B4:1 | A4:.5 B4:.5 C5:1 E5:1 | G5:1.5 F#5:.5 E5:1 | F#5:1 A5:1 F#5:1 | D5:.5 E5:.5 F#5:1 A5:1'
    close = 'G5:2 E5:1 | D5:1 G5:1 B5:1 | C6:1.5 B5:.5 A5:1 | F#5:2 A5:1 | G5:1 E5:1 C5:1 | D5:2 B4:1 | A4:1 D5:1 F#5:1 | G5:2 r:1'
    names = 'G C/G G D | G Em C D G Bm C D | Em Bm C G Am C D D | G Em C D G Bm C D | C G/B Am D C G/D D G | G C/G G D'.replace('|', ' ').split()
    T.line('fl', first, tune, 1.2); T.line('ob', mid, turn, 1.25); T.line('vln', again, tune, 0.85); T.line('fl', again, tune, 0.55); T.line('glock', again, tune, 0.45, 1); T.line('vln', last, close, 0.8); T.line('horn', last, close, 0.6, -1); T.line('fl', last, close, 0.45)
    T.line('cl', first, 'B4:3 | G4:3 | E4:2 G4:1 | F#4:3 | G4:3 | D4:2 F#4:1 | G4:3 | F#4:3', 0.5); T.line('cl', mid, 'G4:3 | F#4:3 | E4:3 | G4:3 | E4:3 | E4:2 G4:1 | A4:3 | F#4:3', 0.45)
    T.line('horn', again, 'G3:2 B3:1 | E4:3 | C4:2 E4:1 | D4:3 | D4:2 B3:1 | D4:3 | C4:2 G3:1 | A3:3', 0.5); T.line('cl', last + 8, 'D5:3 | E5:3 | D5:2 B4:1 | A4:3', 0.6); T.line('vc', mid, 'E3:3 | D3:3 | C3:3 | B2:3 | A2:3 | C3:3 | D3:3 | D3:2 F#3:1', 0.5)
    for bar, name in enumerate(names):
        q = bar * 3; low, _ = chord(name); bass = near(low, 41); up = [near(low, 48)] + voices(name, 60) + [voices(name, 70)[-1], voices(name, 66)[-1]]; full = again <= bar < last + 8
        for i in range(6): T.note('harp', q + i / 2, 1, (up + voices(name, 74))[i], 0.6 if i else 0.8)
        T.note('cbZ', q, 1, bass, 0.85); T.note('vcZ', q, 1, bass + 12, 0.7)
        for i in (1, 2):
            for p in voices(name, 64): T.note('vlaZ' if not full else 'vlaS', q + i, 0.4, p, 0.42 if not full else 0.3)
        if bar >= first:
            for p in voices(name, 57): T.note('vla', q, 3, p, 0.4 if full else 0.26)
        if full: T.note('cb', q, 3, bass, 0.5); T.hit('tri', q, 0.7); T.hit('tamb', q + 1, 0.5); T.hit('tamb', q + 2, 0.5); T.hit('bdp', q, 0.4); T.note('vcP', q, 3, near(low, 50), 0.5)
        elif bar >= first: T.hit('tri', q, 0.45)
    T.hit('swell', again * 3, 0.45, True); T.hit('swell', last * 3, 0.5, True); T.timp(again * 3, 43, 0.4); T.timp(last * 3, 48, 0.45)
    return T

# ---------- 3. The Long Shadow: a boss is on the road. D minor, fast, with a limping 3+3+2 beat ----------
def boss():
    T = Track(152, 4, 40); a, b, c, d, z = 4, 12, 20, 28, 36
    names = 'Dm Dm Dm Dm | Dm Dm Bb A Dm Dm Eb A | Gm Dm Bb F Gm Eb A A | Dm A/C# F/C G/B Bb Dm/A Eb A | Dm Bb Gm A Dm Bb Eb A | Dm Eb Dm A'.replace('|', ' ').split()
    dark = 'D3:1.5 F3:1.5 A3:1 | G#3:3 A3:1 | Bb3:1.5 A3:1.5 F3:1 | E3:2 C#3:2 | D3:1.5 F3:1.5 D4:1 | C#4:2 A3:2 | Bb3:1.5 G3:1.5 Eb3:1 | A3:4'
    fight = 'D5:1.5 Bb4:1.5 G4:1 | A4:3 D5:1 | F5:1.5 D5:1.5 Bb4:1 | C5:3 A4:1 | Bb4:1.5 D5:1.5 G5:1 | Bb5:1.5 G5:1.5 Eb5:1 | E5:1.5 C#5:1.5 A4:1 | A5:3 r:1'
    storm = 'D5:1 A5:2 G5:.5 F5:.5 | F5:1.5 D5:1.5 Bb4:1 | D5:1 Bb5:2 A5:.5 G5:.5 | A5:2 E5:1 C#5:1 | D5:1 A5:2 G5:.5 F5:.5 | F5:1 Bb5:2 A5:1 | G5:1.5 Bb5:1.5 G5:1 | A5:2 C#6:2'
    T.line('tbn+horn', a, dark, 0.95); T.line('tuba', a, dark, 0.55, -1); T.line('vln', b, fight, 0.95); T.line('tpt', b, fight, 0.7); T.line('horn', b, 'G4:3 D4:1 | F4:3 A4:1 | D4:3 F4:1 | F4:3 C4:1 | D4:3 G4:1 | G4:3 Bb4:1 | E4:3 C#4:1 | A4:3 r:1', 0.6)
    T.line('tpt', d, storm, 0.9); T.line('vln', d, storm, 0.95); T.line('horn', d, storm, 0.8, -1); T.line('tbn', d, 'D3:3 A3:1 | Bb3:3 F3:1 | G3:3 D3:1 | A3:3 C#4:1 | D4:3 A3:1 | Bb3:3 F3:1 | Eb3:3 G3:1 | A3:4', 0.7)
    T.line('vlnT', c, 'A5:4 | A5:4 | A5:4 | B5:4 | Bb5:4 | A5:4 | Bb5:4 | C#6:4', 0.7); T.line('vlaT', c, 'D5:4 | C#5:4 | C5:4 | D5:4 | D5:4 | D5:4 | Eb5:4 | E5:4', 0.7); T.line('ob', c, 'r:2 D5:.5 E5:.5 F5:1 | E5:3 r:1 | r:2 C5:.5 D5:.5 F5:1 | D5:3 r:1 | r:2 D5:.5 Eb5:.5 F5:1 | A5:2 F5:2', 1.4)
    T.line('vlnT', 0, 'r:4 | r:4 | D5:4 | Eb5:2 D5:2', 0.55); T.line('vlnT', z, 'A5:4 | Bb5:4 | A5:4 | G5:2 E5:2', 0.65)
    for bar, name in enumerate(names):
        q = bar * 4; low, notes = chord(name); bass = near(low, 38); quiet = bar < 2 or c <= bar < c + 4; tutti = d <= bar < z; r = near(low, 50)
        run = [r, r, near(notes[1], r + 3), r, r, near(notes[2], r + 7), r, near(notes[1], r + 3)]  # the restless figure underneath
        for i in range(8):
            hard = i in (0, 3, 6); T.note('vcS', q + i / 2, 0.4, run[i], (1.05 if hard else 0.62) * (0.75 if quiet else 1)); T.note('vlaS', q + i / 2, 0.4, run[i] + 12, (0.8 if hard else 0.42) * (0.7 if quiet else 1))
            if hard: T.note('cbS', q + i / 2, 0.8, bass, 1.0)
            if tutti or b <= bar < c: T.note('vlnS', q + i / 2, 0.4, voices(name, 69)[(0, 1, 2, 1, 2, 1, 2, 1)[i]], 0.42 if hard else 0.28)
        for i, vol in ((0, 1), (1.5, 0.7), (3, 0.85)): T.timp(q + i, near(low, 46), vol * (0.55 if quiet else 0.85)); T.hit('bd' if not quiet else 'bdp', q + i, vol * 0.8)
        if not quiet and bar >= 2:
            for i in range(16): T.hit('sn' if i in (0, 6, 12) and bar >= b else 'snp', q + i / 4, (0.95 if i in (0, 6, 12) else 0.55 if i % 2 == 0 else 0.3) * (1 if bar >= b else 0.7))
        if a <= bar < c or bar >= c + 4:  # brass stabs on the limp
            for i in (0, 1.5, 3):
                if bar >= b or i == 0:
                    for p in voices(name, 53): T.note('tbnS', q + i, 0.4, p, 0.5 if tutti else 0.38)
                    T.note('tubaS', q + i, 0.4, near(low, 38), 0.6)
                    if tutti:
                        for p in voices(name, 62): T.note('hornS', q + i, 0.4, p, 0.32)
        if not quiet: T.note('cb', q, 4, bass, 0.5)
        for p in voices(name, 57): T.note('vla', q, 4, p, 0.3)
        if tutti: T.hit('anvil', q + 2, 0.7)
    for bar in (a, b, c + 4, d, d + 4, z): T.hit('swell', bar * 4, 0.9, True); T.hit('crash', bar * 4, 0.95)
    T.hit('gong', 0, 0.8); T.hit('gong', c * 4, 0.8); T.hit('roll', d * 4 - 4, 0.9)
    for i in range(8): T.timp(z * 4 + 12 + i / 2, 45, 0.45 + i * 0.07)
    return T

TRACKS = {'road': road, 'meadow': meadow, 'boss': boss}
def make(name):
    T = TRACKS[name](); x = T.finish(1.6 if name == 'boss' else 2.1, 0.26 if name == 'boss' else 0.34); pad = int(PAD * SR); y = np.concatenate([x[-pad:], x, x[:pad]]).astype(np.float32); to = f'{OUT}/{name}.mp3'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-ar', '32000', '-b:a', '80k', '-joint_stereo', '1', '-map_metadata', '-1', to], input=y.tobytes(), check=True)
    if os.environ.get('CHECK'): np.save(f"{os.environ['CHECK']}/{name}.npy", x.astype(np.float32)); json.dump([T.spb, T.beats, [(w, float(b), float(d), int(p)) for w, b, d, p in T.score]], open(f"{os.environ['CHECK']}/{name}.json", 'w'))
    print(name, f'{T.n / SR:.1f}s', len(T.score), 'notes', os.path.getsize(to) // 1024, 'KB'); return name, round(T.n / SR, 6)
if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True); names = sys.argv[2:] or list(TRACKS); info = f'{OUT}/music.json'
    with Pool(3) as pool: done = dict(pool.map(make, names, 1))
    json.dump({**(json.load(open(info)) if os.path.exists(info) else {}), **done}, open(info, 'w'))  # the length of each loop in seconds
