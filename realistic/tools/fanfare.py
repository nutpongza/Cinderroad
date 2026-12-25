"""Plays the war drums and horn calls heard when a wave starts or is beaten, with two clan powers, when a boss calls helpers and when all is lost. Only needed to change them.
Uses the players of tools/music.py and the same orchestra samples (VSCO 2 Community Edition, CC0).
Usage, from the project folder: python3 realistic/tools/fanfare.py path/to/VSCO-2-CE      (needs numpy and ffmpeg; writes realistic/sounds/*.mp3)
Everything is in D with few thirds, so it fits all three pieces of music."""
import os, subprocess, sys
import numpy as np
sys.path.insert(0, 'tools'); sys.dont_write_bytecode = True
import music as M
SR, OUT = M.SR, 'realistic/sounds'
M.ORCH['horn'] = ('Brass/F Horn/sus', '_v3_', *M.ORCH['horn'][2:])  # blown hard, for the brassy edge of a war horn

class Call(M.Track):
    def __init__(self, seconds, seed): super().__init__(60, 1, seconds + 3, seed); self.brass, self.skins = self.mix, np.zeros_like(self.mix)  # one beat is one second; the spare seconds keep echoes from coming round to the start
    def strike(self, name, at, rate, life, seat, vol):
        x, _ = M.load(f'{M.LIB}/Percussion/{name}.wav'); loud = np.abs(x[:SR]).max(1); t = max(0, int(np.argmax(loud > loud.max() * 0.12)) - SR // 400) + np.arange(int(1.6 * SR)) * rate; t = t[t < len(x) - 1]; y = np.stack([np.interp(t, np.arange(len(x)), x[:, c]) for c in (0, 1)], 1)
        self.mix = self.skins; self.put(y * np.exp(-np.arange(len(y)) / SR / life)[:, None], at, seat, vol); self.mix = self.brass
    def war(self, at, vol=1.0, men=3):  # big skins struck almost together: a thump, a ringing body on D, and the slap of the sticks that small speakers can still play
        hard = vol > 0.65
        for i in range(men):
            late = abs(self.rng.normal(0, 0.006)) if i else 0; seat = (0, -0.45, 0.45)[i % 3]; k = self.rng.uniform(0.97, 1.03) * (1 + 0.07 * i); v = vol / men ** 0.6
            self.strike(f'BDrumNewhit_v{7 if hard else 5}_rr{i % 2 + 1}_Sum', at + late, 0.845 * k, 0.5, seat, 1.0 * v); self.strike(f'timpsnaretenor_{"fff" if hard else "f"}', at + late, 0.68 * k, 0.22, seat, 1.5 * v); self.strike('timpsnaretenor_fff', at + late, 1.02 * k, 0.07, seat, (2.4 if hard else 1.0) * v)
        self.strike('Timpani/Timpani1_Hit_v3_rr1_Sum', at, 2 ** ((38 - 41.5) / 12), 0.28 + 0.2 * vol, 0, 0.6 * vol)
    def horns(self, at, dur, notes, vol=1.0):  # a low, slightly rough blare that opens up as the breath comes
        for who, pitch, v in notes: self.note(who, at, dur, M.midi(pitch), v * vol)
    def save(self, name, seconds, hall=1.5, wet=0.3, blare=0.13):
        size = int(seconds * SR); t = np.arange(int(hall * SR)) / SR; n = size + len(t); f, g = (np.fft.rfftfreq(k, 1 / SR)[:, None] for k in (n, len(t))); w = np.fft.rfft(np.random.default_rng(3).normal(size=(len(t), 2)), axis=0)
        tail = sum(np.fft.irfft(w * ((g >= lo) & (g < hi)), len(t), axis=0) * np.exp(-6.9 * t / (hall * life))[:, None] for lo, hi, life in ((90, 500, 1), (500, 2000, 0.8), (2000, 6000, 0.5))) * np.clip((t - 0.02) / 0.03, 0, 1)[:, None]; tail /= np.sqrt((tail ** 2).sum(0))
        room = (1 + wet * np.fft.rfft(tail, n, axis=0)) / (1 + (38 / np.maximum(f, 1)) ** 4); horns, drums = (np.fft.irfft(np.fft.rfft(b[:size], n, axis=0) * room, n, axis=0)[:size].mean(1) for b in (self.brass, self.skins))
        drums = np.tanh(drums / np.abs(drums).max() * 2.2); near = np.abs(horns); horns *= blare / np.sqrt((horns[near > near.max() * 0.05] ** 2).mean())  # driven skins gain overtones; the horns sit under the strokes, not over them
        k = SR // 40; push = np.convolve(np.abs(drums), np.ones(k) / k, 'same'); y = 0.62 * drums + horns * (1 - 0.45 * np.clip(push * 1.6, 0, 1)); y = np.tanh(y * 1.1) * 0.95; y *= np.clip((seconds - np.arange(size) / SR) / 0.7, 0, 1) ** 1.5; to = f'{OUT}/{name}.mp3'
        if os.environ.get('CHECK'): np.savez(f"{os.environ['CHECK']}/{name}.npz", horns=horns, drums=drums * 0.62)
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-ar', '32000', '-b:a', '72k', '-map_metadata', '-1', to], input=y.astype(np.float32).tobytes(), check=True); print(name, f'{seconds}s', os.path.getsize(to) // 1024, 'KB')

def clear1():  # a wave is beaten: two strokes, then the horns rise D, A, D over a rolling beat
    T = Call(3.3, 5)
    for at, v in ((0, 1), (0.25, 0.55), (0.5, 0.95), (0.75, 0.5), (0.875, 0.6), (1.0, 1.15), (1.5, 0.5), (1.75, 0.65), (2.0, 0.9)): T.war(at, v)
    T.horns(0.0, 0.42, [('horn', 'D3', 1), ('tbn', 'D3', 0.7), ('tuba', 'D2', 0.33)]); T.horns(0.5, 0.42, [('horn', 'A3', 1), ('tbn', 'A2', 0.7), ('tuba', 'D2', 0.33)])
    T.horns(1.0, 1.35, [('horn', 'D4', 1.15), ('horn', 'A3', 0.8), ('tbn', 'D3', 0.85), ('tbn', 'A3', 0.55), ('tuba', 'D2', 0.41)]); T.hit('crash', 1.0, 0.3); T.save('clear1', 3.3)
def clear2():  # the other one: the drums lead, and one long war horn answers
    T = Call(3.3, 9)
    for at, v in ((0, 1.1), (0.375, 0.7), (0.5, 0.95), (0.75, 0.55), (0.875, 0.7), (1.0, 1.15), (1.375, 0.7), (1.5, 0.95), (1.75, 0.6), (1.875, 0.75), (2.0, 1.2)): T.war(at, v)
    T.horns(0.5, 0.42, [('tbn', 'D3', 0.8), ('horn', 'D3', 0.8), ('tuba', 'D2', 0.33)]); T.horns(1.0, 1.4, [('horn', 'A3', 1.15), ('horn', 'D3', 0.9), ('tbn', 'A3', 0.7), ('tbn', 'D3', 0.8), ('tuba', 'D2', 0.41)]); T.save('clear2', 3.3)
def triumph():  # a mini boss or the whole map is beaten: a gathering roll, then all the brass
    T = Call(5.6, 12)
    for i in range(8): T.war(i / 8, 0.4 + i * 0.07, 2)
    for at, v in ((1.0, 1.15), (1.5, 0.8), (1.75, 0.7), (2.0, 1.0), (2.25, 0.6), (2.375, 0.7), (2.5, 1.25), (3.0, 0.7), (3.25, 0.6), (3.5, 0.95), (3.75, 0.7), (3.875, 0.8), (4.0, 1.3)): T.war(at, v)
    for at, dur, high, mid in ((1.0, 0.44, 'D4', 'A3'), (1.5, 0.21, 'D4', 'A3'), (1.75, 0.21, 'D4', 'A3'), (2.0, 0.44, 'A4', 'D4')): T.horns(at, dur, [('tpt', high, 0.8), ('horn', mid, 0.95), ('tbn', 'D3', 0.8), ('tuba', 'D2', 0.33)])
    T.horns(2.5, 2.1, [('tpt', 'D5', 0.75), ('tpt', 'A4', 0.6), ('horn', 'F#4', 0.6), ('horn', 'D4', 0.95), ('tbn', 'A3', 0.75), ('tbn', 'D3', 0.85), ('tuba', 'D2', 0.44)])
    T.hit('crash', 2.5, 0.8); T.hit('gong', 2.5, 0.5); T.save('triumph', 5.6, 1.9, 0.36)
def march1():  # a wave sets out: a call to arms that stops on A, so it asks for an answer; the calls above come home to D
    T = Call(2.7, 21)
    for at, v in ((0, 1.1), (0.4, 1.0), (0.8, 0.6), (1.0, 0.7), (1.2, 0.9), (1.4, 0.6), (1.5, 0.7), (1.6, 1.15)): T.war(at, v)
    T.horns(0, 0.36, [('horn', 'D3', 1), ('tbn', 'D3', 0.75), ('tuba', 'D2', 0.4)]); T.horns(0.4, 1.35, [('horn', 'A3', 1.15), ('tbn', 'A3', 0.75), ('tbn', 'A2', 0.6), ('tuba', 'D2', 0.4)]); T.save('march1', 2.7)
def march2():  # the other one: two short blasts high up, then the long one falls to A
    T = Call(2.7, 23)
    for at, v in ((0, 1.0), (0.2, 0.8), (0.4, 1.15), (0.8, 0.7), (0.9, 0.6), (1.0, 0.8), (1.2, 1.0), (1.6, 0.9), (1.7, 0.7), (1.8, 1.1)): T.war(at, v)
    for at in (0, 0.2): T.horns(at, 0.15, [('horn', 'D4', 1), ('tbn', 'D3', 0.75), ('tuba', 'D2', 0.4)])
    T.horns(0.4, 1.4, [('horn', 'A3', 1.15), ('horn', 'E3', 0.6), ('tbn', 'A2', 0.8), ('tuba', 'A1', 0.4)]); T.save('march2', 2.7)
def omen():  # a boss sets out: slow, heavy strokes and a dark half step at the bottom of the brass
    T = Call(4.6, 27)
    for at, v in ((0, 1.3), (0.9, 1.1), (1.8, 1.3), (2.1, 0.8), (2.4, 1.0), (2.55, 0.8), (2.7, 1.4)): T.war(at, v)
    T.horns(0, 0.85, [('tbn', 'D2', 1), ('tuba', 'D2', 0.6), ('horn', 'D3', 0.6)]); T.horns(0.9, 0.85, [('tbn', 'Eb2', 1), ('tuba', 'Eb2', 0.6), ('horn', 'Eb3', 0.7)])
    T.horns(1.8, 2.1, [('tbn', 'D2', 1.1), ('tbn', 'A2', 0.7), ('tuba', 'D2', 0.7), ('horn', 'D3', 0.8), ('horn', 'Ab3', 0.55)]); T.hit('gong', 0, 0.9); T.save('omen', 4.6, 2.0, 0.4, 0.15)
def rally():  # the Human power: knights are told to charge
    T = Call(2.1, 31)
    for at, v in ((0, 0.8), (0.15, 0.7), (0.3, 1.15), (0.6, 0.7), (0.75, 0.6), (0.9, 1.0)): T.war(at, v)
    for at in (0, 0.15): T.horns(at, 0.11, [('tpt', 'A4', 0.9), ('horn', 'A3', 0.9), ('tbn', 'D3', 0.6)])
    T.horns(0.3, 1.0, [('tpt', 'D5', 0.9), ('tpt', 'A4', 0.6), ('horn', 'D4', 1), ('horn', 'F#4', 0.5), ('tbn', 'D3', 0.7), ('tuba', 'D2', 0.35)]); T.save('rally', 2.1)
def deeps():  # the Dwarf power: one long blast out of the mountain
    T = Call(2.4, 33); T.war(0, 1.2); T.war(0.6, 0.8)
    T.horns(0, 1.45, [('tbn', 'D2', 1.1), ('tbn', 'A2', 0.8), ('tuba', 'D2', 0.8), ('horn', 'D3', 0.9)]); T.save('deeps', 2.4, 2.0, 0.42, 0.16)
def muster():  # a boss calls helpers: hoarse, a half step off
    T = Call(2.2, 35)
    for at, v in ((0, 0.9), (0.2, 0.8), (0.4, 1.2), (0.8, 0.7), (0.95, 0.7), (1.1, 1.0)): T.war(at, v)
    for at in (0, 0.2): T.horns(at, 0.15, [('tbn', 'Eb3', 1), ('horn', 'Eb3', 0.9), ('tuba', 'Eb2', 0.5)])
    T.horns(0.4, 1.0, [('tbn', 'D3', 1.1), ('horn', 'D3', 0.9), ('horn', 'Ab3', 0.6), ('tbn', 'D2', 0.8), ('tuba', 'D2', 0.5)]); T.save('muster', 2.2, 1.5, 0.3, 0.15)
def fall():  # all is lost: the horns sink from A to D in minor and the drums die away
    T = Call(5.4, 37)
    for at, v in ((0, 1.2), (1.1, 0.95), (2.2, 1.0), (3.0, 0.5), (3.3, 0.6)): T.war(at, v)
    T.horns(0, 1.05, [('horn', 'A3', 1), ('tbn', 'F2', 0.7), ('tuba', 'D2', 0.5)]); T.horns(1.1, 0.5, [('horn', 'G3', 0.95), ('tbn', 'D2', 0.7), ('tuba', 'D2', 0.4)]); T.horns(1.65, 0.5, [('horn', 'F3', 0.95), ('tbn', 'D2', 0.6), ('tuba', 'D2', 0.4)])
    T.horns(2.2, 2.0, [('horn', 'D3', 1), ('horn', 'F3', 0.5), ('tbn', 'A2', 0.6), ('tbn', 'D2', 0.8), ('tuba', 'D2', 0.6)]); T.save('fall', 5.4, 2.2, 0.42)
os.makedirs(OUT, exist_ok=True)
for make in (march1, march2, omen, clear1, clear2, triumph, rally, deeps, muster, fall): make()
