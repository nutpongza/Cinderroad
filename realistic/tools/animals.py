# Adds the picture layers 19-21 (coats of horse + roe deer, dog + goat, pig) to the two photo strips. Run from the project folder after layers.py:
# python3 realistic/tools/animals.py <Microsoft-Rocketbox/Assets/Animals>   needs pillow, numpy, scipy
import sys, numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage as nd
S, D = sys.argv[1] + '/', 'realistic/photos/'
def coat(folder, stem, box, size, even, gain=1): # both sides of an animal are alike, so half the picture is enough
    im, bp, sp = [Image.open(f'{S}{folder}/Textures/{stem}_{k}.tga').convert('RGB').crop(box) for k in ('color', 'bump', 'specular')]
    c = (np.asarray(im, float) / 255) ** 2.2; lum = c @ [.3, .55, .15]; bare = nd.binary_opening(lum < .0012, iterations=6)
    ix = nd.distance_transform_edt(bare, return_distances=False, return_indices=True); c = c[ix[0], ix[1]] # no black at the seams
    q = lambda a: np.dstack([np.asarray(Image.fromarray(a[..., i].astype('float32')).resize(size, Image.BOX)) for i in range(a.shape[2])])
    c = q(c); on = c[~np.asarray(Image.fromarray(bare).resize(size))]; f = c / on.mean(0) * (on @ [.3, .55, .15]).mean() / np.percentile(on @ [.3, .55, .15], 72); g = (f @ [.3, .55, .15])[..., None]; f = np.clip(f * (1 - even) + g * even, .01, None) ** gain
    h = np.asarray(bp.convert('L'), float)[..., None] / 255; h = q(h[ix[0], ix[1]])[..., 0]; h = np.clip(.5 + (h - nd.gaussian_filter(h, 7)) * 2.2 + (g[..., 0] - nd.gaussian_filter(g[..., 0], 5)) * .25, 0, 1)
    s = q(np.asarray(sp.convert('L'), float)[..., None] / 255)[..., 0]; return np.clip(f * .5, 0, 1), np.dstack([h, h, np.clip(.62 - (s - s.mean()) * .8, 0, 1)])
top, left = (0, 0, 2048, 1024), (0, 0, 1024, 2048); wide = (512, 256)
A = [coat('Horse_Brown_01', 'horse_brown', top, wide, .55, .7), coat('Deer_Roe_Tabby_01', 'roe_deer_tabby', top, wide, .3, .85), coat('Dog_GermanShepard_01', 'shepherd_dog', top, wide, .5, .6), coat('Goat_Brown_01', 'goat_brown', top, wide, .3, .75), coat('Pig_Pink_01', 'Pig_pink', left, (512, 512), .4, .85)]
for k, name in enumerate(('colour', 'relief')):
    new = np.vstack([a[k] for a in A]); old = np.asarray(Image.open(f'{D}{name}.webp').convert('RGB'))[:512 * 19]
    Image.fromarray(np.vstack([old, (new * 255).round().astype('uint8')])).save(f'{D}{name}.webp', lossless=True, method=1); print(name, old.shape, new.shape)
