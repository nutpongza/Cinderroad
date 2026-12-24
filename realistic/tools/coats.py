# Paints the picture layers 26 (lynx, hyena: on the body of the dog) and 27 (rat, badger: on the body of the rat) and adds them to the two photo strips.
# Every point of the picture knows where it lies on the body, so spots and stripes are laid out in space and hairs follow the body. Run from the project folder after plumes.py:
# python3 realistic/tools/coats.py   needs pillow, numpy, scipy
import json, struct, numpy as np
from PIL import Image
from scipy import ndimage as nd
D = 'realistic/photos/'; R = np.random.default_rng(11); W, H = 512, 256
raw = open(D + 'bodies.bin', 'rb').read(); n0 = struct.unpack('<I', raw[:4])[0]; LIST = {q['name']: q for q in json.loads(raw[4:n0].decode())}
st = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def body(name): # where each dot of the picture lies on the body, its normal, its share of leg
    q = LIST[name]; L = q['lod'][0]; get = lambda k, t, c: np.frombuffer(raw, t, c, n0 + L['at'][k]); n = L['n']; lo, hi = np.array(q['lo']), np.array(q['hi'])
    P = get(0, '<u2', n * 3).reshape(-1, 3) / 65535 * (hi - lo) + lo; N = get(1, 'i1', n * 3).reshape(-1, 3) / 127; U = get(3, '<u2', n * 2).reshape(-1, 2) / 65535; U = np.stack([U[:, 0], 1 - U[:, 1]], 1) * [W, H * 2]; I = get(4, '<u2', L['i']).reshape(-1, 3); S = get(5, 'u1', n * 4).reshape(-1, 4).sum(1) / 255
    A = np.hstack([P, N, S[:, None]]); M = np.zeros((H, W, 7)); on = np.zeros((H, W), bool)
    I = I[np.argsort(-S[I].mean(1), kind='stable')] # legs first, so that the trunk covers them where both use the same place
    for t in I:
        a, b, c = U[t]; x0, y0 = np.floor(np.minimum(np.minimum(a, b), c)).astype(int); x1, y1 = np.ceil(np.maximum(np.maximum(a, b), c)).astype(int); x0, y0, x1, y1 = max(x0, 0), max(y0, 0), min(x1, W), min(y1, H); d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
        if x1 <= x0 or y1 <= y0 or abs(d) < 1e-9: continue
        X, Y = np.meshgrid(np.arange(x0, x1) + .5, np.arange(y0, y1) + .5); u = ((X - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (Y - a[1])) / d; v = ((b[0] - a[0]) * (Y - a[1]) - (X - a[0]) * (b[1] - a[1])) / d; e = (u >= -.03) & (v >= -.03) & (u + v <= 1.03)
        M[y0:y1, x0:x1][e] = (A[t[0]] * (1 - u - v)[..., None] + A[t[1]] * u[..., None] + A[t[2]] * v[..., None])[e]; on[y0:y1, x0:x1] |= e
    ix = nd.distance_transform_edt(~on, return_distances=False, return_indices=True); M = M[ix[0], ix[1]]; M[..., 0] = np.abs(M[..., 0]); return q['joints'], M, on
def hairs(M, along, steps=9): # noise smeared along the lie of the coat
    P = M[..., :3]; du, dv = np.gradient(P, axis=1), np.gradient(P, axis=0); a, b, c = (du * du).sum(2) + 1e-9, (du * dv).sum(2), (dv * dv).sum(2) + 1e-9; p, q = (du * along).sum(2), (dv * along).sum(2); d = a * c - b * b + 1e-14; U, V = (c * p - b * q) / d, (a * q - b * p) / d; l = np.hypot(U, V) + 1e-9; U, V = nd.gaussian_filter(U / l, 1.5), nd.gaussian_filter(V / l, 1.5); l = np.hypot(U, V) + 1e-6; U /= l; V /= l
    out = np.zeros((H, W)); base = R.standard_normal((H, W)) + .7 * nd.gaussian_filter(R.standard_normal((H, W)), 1.1) * 3
    for s in (1, -1):
        y, x = np.mgrid[0:H, 0:W].astype(float)
        for i in range(steps): w = 1 - i / steps; out += w * nd.map_coordinates(base, [y, x], order=1, mode='wrap'); yi, xi = np.clip(y.round().astype(int), 0, H - 1), np.clip(x.round().astype(int), 0, W - 1); y, x = y + s * V[yi, xi], x + s * U[yi, xi]
    return (out - out.mean()) / out.std()
def cloud(P, f, seed): # soft noise in space
    g = np.random.default_rng(seed).standard_normal((40, 40, 40)); g = nd.gaussian_filter(g, .8, mode='wrap'); g /= g.std(); q = P * f + 50; return nd.map_coordinates(g, [q[..., i] % 40 for i in range(3)], order=1, mode='wrap')
def spots(M, strand, gap, size, long, where, seed, rag=.25): # dark marks, evenly strewn, longer along the body
    P = M[..., :3]; r = np.random.default_rng(seed); q = P[where][r.permutation(where.sum())]; keep = []
    for p in q:
        if all((p - k) @ (p - k) > gap * gap for k in keep): keep.append(p)
        if len(keep) > 420: break
    m = np.zeros((H, W))
    for p in keep: d = P - p; s = size * r.uniform(.7, 1.3); a = r.normal(0, .25); z, y = d[..., 2] * np.cos(a) - d[..., 1] * np.sin(a), d[..., 2] * np.sin(a) + d[..., 1] * np.cos(a); m = np.maximum(m, 1 - np.sqrt((z / long) ** 2 + y ** 2 + d[..., 0] ** 2) / s)
    return st(-.02, .2, m + rag * .3 * strand + rag * .5 * cloud(P, 1 / size * .9, seed + 1) * (m > -.6))
mix = lambda c, k, w: c * (1 - np.clip(w, 0, 1)[..., None]) + np.array(k) * np.clip(w, 0, 1)[..., None]
def finish(c, s, on, bare=0): h = np.clip(.5 + s * .13 * (1 - bare), 0, 1); return np.clip(c * (1 + s * .15 * (1 - bare))[..., None] * .5 / .5, .004, 1), np.dstack([h, h, np.clip(.66 - .3 * bare + np.zeros((H, W)), 0, 1)])
def head(J, P): d = P - np.array(J['head']); return -.54 * d[..., 1] + .84 * d[..., 2], .84 * d[..., 1] + .54 * d[..., 2] # forward to the nose, up to the ears
def cat():
    J, M, on = body('beast-dog'); P, N, leg = M[..., :3], M[..., 3:6], M[..., 6]; x, y, z = P[..., 0], P[..., 1], P[..., 2]; s = hairs(M, np.array([0, -.35, -1.])); a, u = head(J, P); face = (a > -.04) & (y > .75); n = cloud(P, 9, 3)
    c = mix(np.ones((H, W, 3)) * [.42, .3, .19], [.33, .25, .18], st(.2, .9, N[..., 1] + n * .15)); under = st(.05, .75, -N[..., 1] + n * .1) * (1 - st(.4, .8, leg)); c = mix(c, [.55, .47, .36], under); c = mix(c, [.5, .4, .28], st(.35, .1, y) * leg * .6); c = mix(c, [.47, .38, .27], st(.3, .8, -N[..., 1]) * leg)
    m = spots(M, s, .066, .019, 1.5, ~face & (y > .3), 4); m2 = spots(M, s, .05, .0115, 1.3, ~face & (y < .55), 6); w = (1 - under * .55) * (1 - face); c = mix(c, [.07, .05, .04], np.maximum(m, m2 * leg) * w * .92); ridge = st(.55, .9, N[..., 1]) * st(.022, .008, np.abs(x - .035 - n * .006)) * st(.45, .3, z) * st(-.4, -.3, z); c = mix(c, [.09, .065, .05], ridge * .8)
    pale = face & (a > .02); c = mix(c, [.6, .54, .45], pale * st(-.05, -.09, u - .15 * a) * .95); c = mix(c, [.64, .58, .49], pale * st(.18, .24, a) * st(.012, .03, x) * .9); e = np.stack([x - .071, (a - .141), (u - .04)], -1); r = np.sqrt((e ** 2).sum(-1)); c = mix(c, [.62, .55, .46], face * st(.055, .03, r) * .8); c = mix(c, [.03, .02, .02], face * st(.03, .021, r)); line = st(.0085, .004, np.abs(u - .02 + (.14 - a) * .35)) * st(.14, .12, a) * st(-.05, -.02, a) * (x > .05); line = np.maximum(line, st(.0085, .004, np.abs(u + .02 + (.14 - a) * .45)) * st(.14, .12, a) * st(-.05, -.02, a) * (x > .05)); c = mix(c, [.06, .045, .035], face * line * .9)
    brow = face * st(.05, .075, u) * (x < .05) * st(.17, .14, a); c = mix(c, [.08, .06, .045], brow * st(.55, .8, np.cos(x * 420)) * .85); c = mix(c, [.35, .16, .13], face * st(.3, .325, a) * st(-.13, -.1, u) * .95); c = mix(c, [.03, .02, .02], face * st(.005, .002, np.abs(u + .105)) * (a > .17)); c = mix(c, [.03, .025, .022], face * st(.12, .2, u) * .92 * (N[..., 2] < .5)); c = mix(c, [.55, .46, .36], (u > .1) * face * (N[..., 2] > .45) * .8); c = mix(c, [.04, .03, .03], st(-.62, -.66, z) * 1.); whisk = pale & (a > .2) & (u < -.04); c = mix(c, [.08, .06, .05], whisk * (np.cos(a * 260) > .75) * (np.cos(u * 260) > .6) * .8); return finish(c, s, on)
def hyena():
    J, M, on = body('beast-dog'); P, N, leg = M[..., :3], M[..., 3:6], M[..., 6]; x, y, z = P[..., 0], P[..., 1], P[..., 2]; s = hairs(M, np.array([0, -.35, -1.])); a, u = head(J, P); face = (a > -.04) & (y > .75); n = cloud(P, 8, 9)
    c = mix(np.ones((H, W, 3)) * [.44, .32, .19], [.34, .24, .15], st(.2, .9, N[..., 1] + n * .2)); c = mix(c, [.52, .41, .28], st(.1, .8, -N[..., 1]) * (1 - leg) * .8); c = c * (1 + n * .07)[..., None]; w = (1 - face) * st(.6, .42, z) * st(.25, .4, y); m = spots(M, s, .095, .04, 1.25, ~face & (y > .3) & (z < .5), 14, .4); m2 = spots(M, s, .058, .021, 1.2, ~face & (y < .7), 16, .4); c = mix(c, [.075, .05, .035], np.maximum(m * (1 - leg * .6), m2 * leg) * w * .9); c = mix(c, [.11, .07, .05], leg * st(.34, .12, y + n * .02) * .9)
    c = mix(c, [.26, .18, .12], face * .55); c = mix(c, [.035, .027, .023], face * st(.16, .27, a + n * .02) * .95); e = np.sqrt((x - .071) ** 2 + (a - .141) ** 2 + (u - .04) ** 2); c = mix(c, [.03, .02, .018], face * st(.03, .02, e)); c = mix(c, [.09, .06, .05], face * st(.12, .19, u) * .8); c = mix(c, [.05, .035, .03], st(-.6, -.75, z)); return finish(c, s, on)
def badger():
    J, M, on = body('beast-rat'); P, N, leg = M[..., :3], M[..., 3:6], M[..., 6]; x, y, z = P[..., 0], P[..., 1], P[..., 2]; s = hairs(M, np.array([0, -.3, -1.])); t = hairs(M, np.array([0, -.3, -1.]), 5); n = cloud(P, 14, 5); v = np.linspace(0, 1, H)[:, None]
    c = np.ones((H, W, 3)) * [.3, .28, .26]; c = mix(c, [.68, .65, .6], st(.3, 1.4, t + n * .3) * .75); c = mix(c, [.07, .06, .055], st(.2, 1.3, s) * .7); dark = np.maximum(st(.15, .06, y + n * .008) * (z < .33), st(.2, .6, leg)); c = mix(c, [.035, .03, .028], dark)
    f = st(.21, .25, z + (y - .2) * .2); c = mix(c, [.8, .78, .73], f * st(.03, .06, y)); mid = .026 + np.clip(.42 - z, 0, 1) * .12; stripe = st(mid - .008, mid + .006, x + n * .003) * st(.62, .55, v) * st(.5, .485, z); c = mix(c, [.028, .025, .024], f * stripe * .97); c = mix(c, [.05, .04, .04], st(.485, .497, z)); ear = (y > .3) & (z > .2) & (z < .36) & (x > .06); c = mix(c, [.8, .77, .72], ear * st(.36, .39, y)); return finish(c, s, on)
def rat():
    J, M, on = body('beast-rat'); P, N, leg = M[..., :3], M[..., 3:6], M[..., 6]; x, y, z = P[..., 0], P[..., 1], P[..., 2]; s = hairs(M, np.array([0, -.3, -1.])); t = hairs(M, np.array([0, -.3, -1.]), 5); n = cloud(P, 12, 5); v = np.linspace(0, 1, H)[:, None]
    c = np.ones((H, W, 3)) * [.25, .17, .105]; c = mix(c, [.42, .31, .2], st(.4, 1.4, t + n * .3) * .7); c = mix(c, [.06, .045, .035], st(.3, 1.4, s - v * 1.2 + .3) * .75); c = mix(c, [.46, .39, .31], st(.55, .8, v + n * .03) * .85); tail = st(-.47, -.53, z); ring_ = .5 + .5 * np.sin(z * 330); skin = np.array([.42, .24, .2]); c = mix(c, skin, tail); c = c * (1 - tail * .3 * ring_)[..., None]
    c = mix(c, [.45, .26, .22], st(.51, .525, z)); c = mix(c, [.4, .24, .2], st(.035, .02, y) * (1 - tail)); ear = (y > .33) & (z > .2) & (z < .38) & (x > .05); c = mix(c, [.38, .22, .18], nd.gaussian_filter(ear.astype(float), 2) * .8); pic, rel = finish(c, s * (1 - .8 * tail), on); rel[..., 2] = .66 - .2 * tail; return pic, rel
A = [cat(), hyena(), rat(), badger()]
for k, name in enumerate(('colour', 'relief')):
    old = np.asarray(Image.open(f'{D}{name}.webp').convert('RGB'))[:W * 26]; assert len(old) == W * 26; new = (np.vstack([a[k] for a in A]) * 255).round().astype('uint8'); Image.fromarray(np.vstack([old, new])).save(f'{D}{name}.webp', quality=88, method=4); print(name, new.shape)
