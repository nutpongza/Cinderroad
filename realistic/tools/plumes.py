# Paints the picture layers 24 (feathers) and 25 (petal and leaf) and adds them to the two photo strips. Run from the project folder after masonry.py:
# python3 realistic/tools/plumes.py   needs pillow, numpy, scipy
import numpy as np
from PIL import Image
from scipy import ndimage as nd
D = 'realistic/photos/'; R = np.random.default_rng(7); N = 512
fib = lambda shape, sy, sx: (lambda a: (a - a.mean()) / a.std())(nd.gaussian_filter(R.standard_normal(shape), (sy, sx), mode='wrap'))
Y, X = np.mgrid[0:N, 0:N].astype(float) + .5
col, hgt = np.full((N, N), .5), np.full((N, N), .5)
# upper half: the coat of a bird. Across = from the back round to the belly, down = from the bill to the tail. Rows are laid from the tail forward, each over the next.
rows, y = [], 4.
while y < 262: step = 5 + y * .035; rows.append((y, step)); y += step
for i, (y0, step) in reversed(list(enumerate(rows))):
    w = step * 1.75; n = int(np.ceil(N / w)) + 1
    for j in range(-1, n + 1):
        cx, cy, L = (j + .5 * (i % 2)) * w + R.normal(0, .06) * w, y0 + R.normal(0, .08) * step, step * 2.3; hw = w * .64
        a, b, c, d = max(0, int(cy - L * .2)), min(256, int(cy + L) + 2), max(0, int(cx - hw) - 1), min(N, int(cx + hw) + 2)
        if a >= b or c >= d: continue
        u, v = (X[a:b, c:d] - cx) / hw, (Y[a:b, c:d] - cy) / L
        edge = 1 - np.sqrt(u * u + np.clip((v - .35) / .65, 0, 1) ** 2); on = (edge > 0) & (v > -.2)
        barb = np.sin((v * 34 - np.abs(u) * 11) * 1.3) * .035; tone = R.normal(1, .07)
        s = (.42 + barb + .1 * np.exp(-(u * 9) ** 2) - .15 * np.exp(-edge * 5) * (edge < .12) + .13 * np.exp(-((edge - .1) * 12) ** 2)) * tone * (.62 + .5 * np.clip(v, 0, 1))
        col[a:b, c:d] = np.where(on, s, col[a:b, c:d]); hgt[a:b, c:d] = np.where(on, .35 + .4 * np.clip(edge * 2, 0, 1) - .22 * np.clip(1 - v * 1.6, 0, 1), hgt[a:b, c:d])
# lower half: two single feathers, quill at the top: a flight feather (left) and a soft covert (right)
for x0, soft in ((0, 0), (256, 1)):
    u, v = (X[256:, x0:x0 + 256] - x0 - 128) / 122, (Y[256:, x0:x0 + 256] - 256) / 256
    q = np.abs(u); ang = v * 130 - q * (26 if not soft else 34); barb = np.sin(ang * 2.2) * .03 + np.sin(ang * .9 + fib(u.shape, 6, 14) * .5) * .03; split = np.clip(fib(u.shape, 2.2, 30) - 1.7, 0, 1) * q
    s = .44 + barb + .02 * fib(u.shape, 2, 5) - .3 * split - .12 * (u < 0) * (1 - soft) + .12 * np.exp(-((1 - q) * 9) ** 2) - .13 * v ** 3 * (1 - soft)
    if not soft: s *= 1 - .13 * (np.sin(v * 26 + q * 1.5) > .45)
    shaft = np.exp(-(u * (30 + v * 40)) ** 2); s = s * (1 - shaft) + shaft * (.62 - .25 * v); col[256:, x0:x0 + 256] = s; hgt[256:, x0:x0 + 256] = .45 + barb * 2.4 + shaft * .4 - split * .5
feather = np.dstack([np.clip(col, .05, 1)] * 3) * [1.02, 1, .97], np.dstack([hgt, hgt, np.full((N, N), .6)])
# petal (left) and leaf (right), stalk at the top; across is measured from edge to edge, so veins follow the shape
P, H, G = np.ones((N, N, 3)) * .5, np.full((N, N), .5), np.full((N, N), .42); u, v = (X[:, :256] - 128) / 126, Y[:, :256] / N; q = np.abs(u)
line = np.interp((u + 1 + .02 * fib(u.shape, 60, 20)) * 60, np.arange(130), R.normal(0, 1, 130)); fine = np.interp((u + 1) * 160 + 2 * v, np.arange(340), R.normal(0, 1, 340)); mid = np.exp(-(u * 14) ** 2)
s = .5 + .030 * line * (1 - v * .4) + .018 * fine + .025 * fib(u.shape, 14, 9) - .10 * mid * (1 - v) + .05 * v; spot = np.clip(fib(u.shape, 2.4, 1.6) - 2.0, 0, 1) * np.clip(1.1 - v * 1.8, 0, 1); brown = np.clip(q ** 12 * .7 + np.clip(v - .95, 0, 1) * 9, 0, .75) * np.clip(.6 + .4 * fib(u.shape, 9, 5), 0, 1)
c = s[..., None] * [1, 1, 1]; base = np.clip(1 - v * 2.6, 0, 1)[..., None] ** 1.5; c = c * (1 - base) + c * base * [.72, 1.02, .52]; c = c * (1 - spot[..., None] * .7) ; c = c * (1 - brown[..., None]) + brown[..., None] * np.array([.42, .29, .15]); P[:, :256] = c; H[:, :256] = .5 + .09 * line + .05 * fine - .2 * mid + .05 * fib(u.shape, 16, 12)
t = v * 13 - q * 3.4; k = t - np.floor(t); vein = np.exp(-(np.minimum(k, 1 - k) * 15) ** 2) * np.clip(q * 8, 0, 1); mid = np.exp(-(u * 26) ** 2); web = np.abs(fib(u.shape, 3, 3)); web = np.exp(-(web * 5) ** 2) * .5; quilt = np.sin(np.pi * k) * np.clip(1.1 - q, 0, 1)
s = .43 + .1 * quilt + .16 * vein + .3 * mid + .035 * web + .035 * fib(u.shape, 20, 20); c = s[..., None] * np.array([1, 1, 1]) + (vein * .05 + mid * .1)[..., None] * [1, .9, .3]; rust = np.clip(fib(u.shape, 7, 7) - 1.5, 0, 1)[..., None] * .8 + (np.clip(q - .93, 0, 1) * 7)[..., None]; rust = np.clip(rust, 0, .8); P[:, 256:] = c * (1 - rust) + rust * np.array([.5, .34, .14]); H[:, 256:] = .4 + .35 * quilt - .15 * vein + .25 * mid; G[:, 256:] = .5
plant = P, np.dstack([H, H, G])
for i, k in enumerate(('colour', 'relief')):
    old = np.asarray(Image.open(f'{D}{k}.webp').convert('RGB'))[:N * 24]; assert len(old) == N * 24; new = np.vstack([old, (np.clip(np.vstack([feather[i], plant[i]]), 0, 1) * 255).round().astype('uint8')]); Image.fromarray(new).save(f'{D}{k}.webp', quality=86, method=4); print(k, new.shape)
