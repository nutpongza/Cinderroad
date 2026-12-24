# Adds the picture layers 22 (cut stone) and 23 (roof slates) to the two photo strips. Run from the project folder after animals.py:
# python3 realistic/tools/masonry.py <folder with NAME/c.jpg, n.jpg, r.jpg, a.jpg from Poly Haven at 1k>   needs pillow and numpy
import sys, numpy as np
from PIL import Image
S, D = sys.argv[1] + '/', 'realistic/photos/'; out = {'colour': [], 'relief': []}
for name, contrast, own in (('stone_brick_wall_001', .95, .35), ('grey_roof_tiles_02', 1.2, .3)):
    get = lambda k: np.asarray(Image.open(f'{S}{name}/{k}.jpg').convert('RGB').resize((512, 512), Image.LANCZOS).transpose(Image.FLIP_TOP_BOTTOM), float) / 255 # the bottom row is the lowest one on a wall
    c = get('c') ** 2.2 * (.35 + .65 * get('a')); g = c @ [.3, .55, .15]; c = c * own + g[..., None] * (1 - own); c = np.clip(c / c.mean((0, 1)), .02, None) ** contrast
    out['colour'].append(np.clip(c / c.mean((0, 1)) * .5, 0, 1)); n, r = get('n'), get('r')[..., 0]; out['relief'].append(np.dstack([n[..., 0], n[..., 1], np.clip(r - r.mean() + .5, 0, 1)]))
for k, new in out.items():
    old = np.asarray(Image.open(f'{D}{k}.webp').convert('RGB'))[:512 * 22]; a = np.vstack([old, (np.vstack(new) * 255).round().astype('uint8')]); Image.fromarray(a).save(f'{D}{k}.webp', quality=86, method=4); print(k, a.shape)
