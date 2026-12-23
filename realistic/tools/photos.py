"""Packs surface photographs from Poly Haven (CC0) into two strips for the game: colour, and relief + roughness.
Usage: python3 realistic/tools/photos.py <folder with NAME.c.jpg, NAME.n.jpg, NAME.r.jpg at 1k>   needs pillow and numpy
Each layer of the strip is one kind of surface, in the order of KIND in src/surface.js; the last three are the ground."""
import sys, numpy as np
from PIL import Image
# name, how much contrast to keep, how much of its own colour to keep
LAYERS = [('hessian_230', .75, .3), ('rusty_metal_04', .6, .35), ('rock_boulder_dry', .95, .4), ('rough_wood', 1, .4), ('leather_white', 1.6, .2), ('sparse_grass', .8, .3), ('fine_grained_wood', 1.1, .2), ('brown_leather', 1.2, .2),
          ('white_rough_plaster', .4, .3), ('mud_cracked_dry_03', 1, .2), ('leather_white', .1, 0), ('fine_grained_wood', 1.2, .2), ('brown_leather', 1.4, .3), ('leafy_grass', 1, .45), ('forest_ground_04', 1.05, .6), ('rocky_trail', 1.05, .6)]
N, src = 512, sys.argv[1]
load = lambda n, k: np.asarray(Image.open(f'{src}/{n}.{k}.jpg').convert('RGB').resize((N, N), Image.LANCZOS), float) / 255
colour, relief = [], []
for name, contrast, own in LAYERS:
    c = load(name, 'c') ** 2.2; grey = c @ [.3, .55, .15]; c = c * own + grey[..., None] * (1 - own); c = np.clip(c / c.mean((0, 1)), .02, None) ** contrast  # colour as a factor around 1
    colour.append(np.clip(c / c.mean((0, 1)) * .5, 0, 1)); n = load(name, 'n'); r = load(name, 'r')[..., 0]; relief.append(np.dstack([n[..., 0], n[..., 1], np.clip(r - r.mean() + .5, 0, 1)]))
for name, rows, q in [('colour', colour, 80), ('relief', relief, 82)]: Image.fromarray((np.vstack(rows) * 255).round().astype('uint8')).save(f'realistic/photos/{name}.webp', quality=q, method=6)
