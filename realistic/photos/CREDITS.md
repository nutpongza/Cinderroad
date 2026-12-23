# Surface photographs

All photographs come from [Poly Haven](https://polyhaven.com/textures) and are released under CC0 (public domain).
They were reduced to 512 px and turned into colour factors, relief and roughness by `realistic/tools/photos.py`.

hessian_230, rusty_metal_04, rock_boulder_dry, rough_wood, leather_white, sparse_grass, fine_grained_wood, brown_leather,
white_rough_plaster, mud_cracked_dry_03, leafy_grass, forest_ground_04, rocky_trail

## Leaves, rocks and stumps

Also Poly Haven, CC0: island_tree_01, jacaranda_tree and fern_02 (leaf pictures, packed by `realistic/tools/layers.py`); rock_moss_set_01, rock_moss_set_02, boulder_01 and tree_stump_01 (scans, thinned by `realistic/tools/bodies.mjs`).

## Human anatomy

The heads, hands, bodies, skin picture and shirt come from [MakeHuman](https://www.makehumancommunity.org) (CC0 since September 2020), through the npm package `ara3d-data` 1.4.0. `realistic/tools/bodies.mjs` reshapes them into each people and stores them in `bodies.bin`.
