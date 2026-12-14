"""Common camera calibration and geological features for the terrain tools."""
from math import tan, radians, pi

import bpy
import numpy as np

PITCH, FOV = .261, radians(79)  # src/land.js, 16:9
EYE = (0, 5, .71)  # Three.js (x,y,z) -> Blender (x,-z,y)
FOCAL = 360 / tan(FOV / 2)

# Landmarks in a 1280 x 720 frame, x right and y down. Camera/frame-1
# for placement, lahai-ro/dusk for unobscured rock and snow transitions.
CREST = [(805, 411), (856, 393), (877, 385), (905, 364), (933, 337),
         (950, 324), (963, 321), (983, 307), (1006, 296), (1026, 282),
         (1043, 267), (1049, 266), (1075, 269), (1093, 266), (1110, 267),
         (1144, 265), (1180, 257), (1199, 256), (1229, 243), (1260, 229),
         (1280, 226), (1330, 224)]
# Each ravine has an individual course (y,x) and width in pixels.
CHUTES = [
    (3.3, [(310, 979), (341, 957), (376, 918), (402, 879)]),
    (5.0, [(283, 1026), (311, 1007), (331, 987), (363, 935), (391, 904)]),
    (2.1, [(267, 1051), (301, 1027), (338, 991), (376, 948)]),
    (2.7, [(267, 1084), (292, 1076), (328, 1057), (348, 1040), (374, 1001), (400, 954)]),
    (1.7, [(268, 1112), (303, 1083), (329, 1060), (349, 1039)]),
    (4.0, [(264, 1146), (287, 1132), (309, 1128), (337, 1092), (373, 1028)]),
    (3.4, [(256, 1203), (281, 1184), (306, 1158), (344, 1104)]),
    (2.5, [(239, 1241), (266, 1231), (291, 1216), (325, 1172)]),
    (3.2, [(228, 1260), (264, 1253), (294, 1238), (323, 1210)]),
]


def curve(x, points):
    return np.interp(x, *zip(*points))


def smooth(lo, hi, x):
    s = np.clip((x - lo) / (hi - lo), 0, 1)
    return s * s * (3 - 2 * s)


def noise(x, y, seed):
    # Stationary, shared across the two mesh resolutions.
    field = np.random.default_rng(seed).uniform(-1, 1, (256, 256))
    i, j = np.floor(x).astype(int), np.floor(y).astype(int)
    a, b = smooth(0, 1, x - i), smooth(0, 1, y - j)

    def row(k):
        return field[k % 256, i % 256] * (1-a) + field[k % 256, (i+1) % 256] * a
    return row(j) * (1-b) + row(j+1) * b


def fracture_axis(x, y):
    return x + .62 * y + .002 * (y-274)**2


def east_wall(x, y, top):
    # A long slanting fracture pattern gives the exposed faces a grain.
    s = fracture_axis(x, y)
    strata = noise(s/8, y/21, 21) + .55*noise(s/3, y/9, 22)
    chips = noise(s/1.6, y/2, 23)
    cut, seam = np.zeros_like(x), np.zeros_like(x)
    for width, path in CHUTES:
        dy = y - path[0][0]
        end = path[-1][0]
        active = (1 - smooth(end-12, end+10, y)) * smooth(-5, 7, dy)
        offset = x - curve(y, path)
        dx = offset + .95*strata + .65*chips
        cut = np.maximum(cut, active * np.exp(-abs(offset)/(width*4.5)))
        w = width * (.63 + 2.4*np.exp(-abs(dy)/8) + .65*smooth(32, 90, dy))
        seam = np.maximum(seam, np.exp(-(dx/w)**2) * (1-smooth(end-5, end+10, y)))
    # Sloping snow fan climbs onto the rock from the foot of the wall.
    foot = curve(x, [(805,438), (922,404), (975,372), (1039,352), (1115,315),
                     (1165,304), (1220,310), (1260,294), (1330,304)])
    fan = smooth(-9, 12, y-foot + 7*strata + 3*chips + 9*noise(s/24, y/27, 24))
    # Short ribs protruding through the snow below the main breaks.
    ribs = np.zeros_like(x)
    for cx, cy, length, width, tilt in [(963, 380, 37, 10, .72), (1060, 360, 43, 7, .52),
                                        (1098, 378, 27, 6, .36), (1189, 317, 33, 6, .48),
                                        (1233, 322, 20, 8, .68), (897, 402, 25, 6, .75)]:
        e = ((x-cx)/length)**2 + ((y-cy+tilt*(x-cx))/width)**2
        ribs = np.maximum(ribs, 1-smooth(.2, 1.65, e + .48*strata + .3*chips))
    fan *= 1-.86*ribs
    lip = (1-smooth(0, 4+13*seam, y-top)) * smooth(1020, 1100, x)
    snow = np.clip(np.maximum.reduce([fan, seam, lip]) + (.18*strata + .15*chips)*(1-.6*fan), 0, 1)
    return snow, cut, ribs, strata, chips, fan


def material(obj):
    mat = bpy.data.materials.new(obj.name)
    if mat.node_tree is None:
        mat.use_nodes = True
    obj.data.materials.append(mat)
    return mat.node_tree.nodes, mat.node_tree.links.new


def camera_setup(scene, root, out):
    cam = bpy.data.cameras.new('Three.js 16x9')
    cam.sensor_fit = 'VERTICAL'
    cam.lens = cam.sensor_height / (2*tan(FOV/2))
    cam.clip_start, cam.clip_end = .045, 580
    ob = bpy.data.objects.new(cam.name, cam)
    scene.collection.objects.link(ob)
    ob.location, ob.rotation_euler = EYE, (pi/2 + PITCH, 0, 0)
    scene.camera = ob
    cam.show_background_images = True
    for path in ['references/camera/frame-1.png', 'references/lahai-ro/dusk.png',
                 'references/lahai-ro/day.png', 'previews/day.jpg',
                 'references/xuanfang-water.png']:
        if not (root / path).is_file():
            continue
        bg = cam.background_images.new()
        bg.image = bpy.data.images.load(str(root / path))
        bg.image.filepath_raw = bpy.path.relpath(str(root / path), start=str(out))
        bg.frame_method, bg.alpha = 'STRETCH', 1
        bg.show_background_image = len(cam.background_images) == 1
    for area in bpy.context.screen.areas:
        if area.type == 'VIEW_3D':
            view = area.spaces.active
            view.region_3d.view_perspective = 'CAMERA'
            view.overlay.show_overlays = False
            view.shading.color_type = 'TEXTURE'


