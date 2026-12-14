"""Build the six terrain meshes and bake the fixed-view material atlas in Blender."""
from math import cos, sin
from pathlib import Path
import sys
import subprocess

import bpy
import numpy as np
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).parent))
from relief import PITCH, EYE, FOCAL, CREST, smooth, curve, noise, east_wall, material, camera_setup

ROOT = Path(__file__).resolve().parents[2]
ASSETS = ROOT / 'src/terrain'
OUT = ROOT / '.cache/blender/valley'
WIDTH, HEIGHT, PAD = 8192, 2816, 18

# Peak and break lines in the 1280x720 initial view. Each row has its own
# extent in depth, angular subdivision, vertical subdivision and UV strip.
LAYERS = [
    ('Divide', 226, 144, 560, 40, 1088, [
        (-1400,-120),(-690,10),(-418,68),(-228,156),(-96,172),(0,208),(18,218),
        (41,238),(83,254),(97,264),(112,265),(120,272),(154,268),(167,270),
        (192,279),(224,284),(252,310),(280,319),(313,338),(334,343),(367,345),
        (392,333),(407,341),(431,354),(452,373),(474,375),(505,400),(519,405),
        (537,405),(594,424),(616,426),(641,422),(670,425),(706,412),
        (754,405),(788,410), *CREST[1:],(1390,212),(1505,173),(1690,155),
        (1850,90),(2080,108),(2450,-20),(2680,-66)]),
    ('Buttress', 138, 89, 400, 26, 640, [
        (-1400,68),(-520,185),(-265,193),(-81,253),(0,293),(42,311),(91,353),
        (143,372),(177,351),(202,344),(221,334),(252,358),(275,350),
        (307,364),(332,383),(351,377),(379,390),(406,401),(458,422),
        (529,442),(570,437),(611,445),(661,441),(710,413),(734,406),
        (762,403),(788,408),(812,393),(837,388),(858,385),(881,392),
        (899,407),(941,432),(996,449),(1090,443),(1200,451),(1300,409),
        (1482,296),(1650,302),(1930,222),(2680,160)]),
    ('Spurs', 83, 55, 352, 24, 512, [
        (-1400,135),(-320,269),(-100,312),(0,329),(45,347),(94,378),(121,382),
        (154,398),(177,414),(249,433),(321,427),(372,430),(426,444),(473,437),
        (520,447),(551,458),(593,455),(635,458),(707,462),(733,451),(779,433),
        (800,431),(840,441),(885,423),(906,437),(977,418),(1027,410),
        (1052,415),(1093,431),(1150,428),(1220,424),(1310,406),(1430,377),
        (1650,301),(2680,206)]),
    ('Snowfield', 52, 23, 352, 23, 576, [
        (-1400,241),(-450,359),(-96,403),(0,425),(48,423),(101,419),(144,410),
        (184,412),(232,405),(258,402),(281,406),(343,423),(411,437),(471,447),
        (552,459),(626,464),(700,468),(776,463),(846,459),(939,454),(1023,445),
        (1083,430),(1130,419),(1176,400),(1216,402),(1252,407),(1280,405),
        (1352,393),(1500,366),(1660,356),(2680,236)])
]

# Exposed rock shelves. Local coordinates follow the geological dip.
# Each tuple gives center, horizontal radius, thickness, slope, exposure.
SHELVES = [
    [(42,245,95,12,.54,.76),(188,288,86,17,.32,.74),(292,339,64,9,.48,.83),
     (398,355,50,24,.47,1),(457,386,55,13,.44,1),(526,413,39,8,.28,.8),
     (63,313,126,14,.62,.94),(212,322,67,10,.53,.73)],
    [(58,335,116,17,.57,.97),(225,359,64,20,.49,1),(284,376,43,20,.62,.94),
     (367,407,63,16,.52,.97),(432,427,49,10,.39,.84),(766,422,51,13,-.23,.84),
     (834,397,65,21,-.37,.96),(861,404,45,11,-.62,.92)],
    [(30,337,79,16,.47,1),(137,398,41,11,.62,.97),(496,446,55,7,.2,.9),
     (636,462,25,5,0,.7),(767,448,53,10,-.27,.99),(889,430,23,6,-.54,.9),
     (1009,420,65,8,-.17,.98),(1037,421,21,5,-.35,.86),(1116,411,23,5,-.24,.75)],
    [(96,430,65,7,.035,.94),(11,472,45,9,.16,.9),(139,462,18,4,-.14,.63),
     (233,461,35,5,.06,.82),(392,475,29,3,.06,.79),(752,474,26,3,-.08,.72),
     (1015,461,52,5,-.1,.94),(1107,439,64,8,-.16,.93),(1183,422,90,18,-.18,.97),
     (1210,422,53,15,.31,1),(1118,490,20,5,-.2,.92),(1234,475,85,7,-.09,.92)]
]


def surface(layer, u, v, baking=False):
    profile = LAYERS[layer][-1]
    # Allocate 75% of each strip to 16:9. The returns cover 32:9 plus overscan.
    x = curve(u, [(0,-1400),(.055,-515),(.10,-137),(.125,0),(.875,1280),
                  (.90,1417),(.945,1795),(1,2680)])
    jag = noise(x/9, layer, 22) + .43*noise(x/3, layer, 25)
    top = curve(x, profile) + [1.32,1.05,.64,.27][layer]*jag
    # Evaluate all layers in the shared initial-camera frame.
    y = top + ([489,491,498,514][layer]-top)*v
    depth = y-top
    # Integrate the change of dip through the valley. The derivative
    # stays bounded at the turn, where the west and east beds meet.
    dx = x-660
    s = y + .09*dx + .61*np.hypot(dx,65)
    if layer == 3:
        s = y + .035*x + 3*np.sin(x*.024)
    k = 10*layer
    slab = noise(x/41, s/12, 41+k)
    vein = noise(x/15, s/3.3, 42+k)
    chip = noise(x/3, y/1.6, 43+k)
    grit = noise(x/.86, y/.75, 44+k)
    ledge = .52*slab + .45*vein + .25*chip
    joint = noise((x+.85*y)/8, (s+2*slab)/14, 45+k)
    fracture = noise((x+1.4*y+2*joint)/3.2, s/12, 46+k)
    wind = noise(x/52, (y+.045*x)/4, 87+k)
    outcrop = np.zeros_like(x)
    cap = np.zeros_like(x)
    shoulder = np.zeros_like(x)
    for cx, cy, length, width, tilt, exposure in SHELVES[layer]:
        t = (x-cx)/length
        h = (y-cy-tilt*(x-cx))/width
        h += .26*slab+.18*vein
        # A projecting lip has a windward cap and a broken downslope edge.
        shape = np.abs(t)**1.45 + np.maximum(-h,.66*h)
        edge = shape + .26*joint+.22*chip+.16*fracture+.10*grit
        outcrop = np.maximum(outcrop, exposure*(1-smooth(.37,1.3,edge)))
        cap = np.maximum(cap, np.exp(-((shape-.89)/.28)**2)*smooth(.1,.8,-h))
        shoulder = np.maximum(shoulder, exposure*np.maximum(0,1-.75*shape))
    snow = 1 - outcrop*(.89+.14*joint)
    if layer < 2:
        # Wind scour on the divide and streaks accumulating on its lee side.
        base = smooth(9, 85, depth)
        snow *= .40 + .52*base + .22*smooth(-.32,.56,ledge)
        snow += .57*smooth(399,461,y)
        snow += .20*smooth(.3,.72,ledge+.23*joint)
    elif layer == 2:
        snow *= .78 + .22*smooth(1,18,depth)
    snow += (.18*ledge+.06*grit+.11*fracture)*(1-.83*snow)
    snow += .16*cap
    detail = (2.4*slab + .43*vein - 7.6*shoulder) * (1-.72*snow)
    if layer == 3:
        detail += 2.3*wind + 2.7*slab
    if layer == 0:
        region = x > 805
        amount, cut, ribs, strata, chips, fan = east_wall(x[region],y[region],top[region])
        snow[region] = amount + (1-amount)*(.15+.11*vein[region]+.12*fracture[region])
        detail[region] = (5*cut+1.6*strata+.26*chips)*(1-.87*fan)-2*ribs
        ledge[region] = .45*strata+.23*chips+.32*slab[region]
    snow = np.clip(snow, 0, 1)
    if baking:
        # Analytic UV bake, independent of the display palette. Multi-scale
        # slope and convexity preserve small facets beyond the mesh resolution.
        # Rock fissures cut across the bedding. Wind-packed snow has a
        # shallower, lateral relief with a hard lip on the windward side.
        flow = y + .62*slab + .29*joint
        grain = noise((x+.53*y+.44*chip)/.71,flow/1.18,90+k)
        seam = noise((x+.79*y+.75*ledge+.27*chip)/1.64,(flow-.19*x)/4.3,91+k)
        split = np.exp(-abs(seam)*5.8) * smooth(-.48,.55,grain+joint)
        flake = noise(x/.48,y/.52,92+k)
        sweep = y+.052*x+.79*wind+.34*chip
        ripples = noise(x/6.4,sweep/.87,93+k)
        drift = .65*ripples + .35*noise(x/2.5,sweep/.50,94+k)
        bed = .54*ledge + .08*grit + .17*fracture + .24*joint
        exposed = smooth(.05,.81,1-snow)
        # Snow collects in cracks and breaks along the rock shelves.
        snow = np.clip(snow + snow*(1-snow)*(.39*grain+.26*flake-.64*split),0,1)
        # Exposed shelves carry compact windward caps. Scour the lee faces
        # along bedding planes and leave thin tongues of snow in the joints.
        dip = .035 if layer == 3 else .09+.61*dx/np.hypot(dx,65)
        course = s + .86*slab + .40*fracture + .17*grit
        rill = noise((x-.32*dip*y)/8.6,course/1.26,95+k)
        scallop = noise(x/2.2,(course+.3*rill)/.60,96+k)
        scour = smooth(.18,.84,-rill+.53*scallop+.14*grain)
        shelf = smooth(.06,.68,outcrop)
        snow = np.clip(snow + shelf*(.15*rill+.105*scallop-.21*scour)
                       + snow*(1-snow)*(.42*seam-.25*split),0,1)
        stone = bed + .11*grain - .43*split + .062*flake + .27*rill + .12*scallop
        powder = .24*bed + .30*wind + .16*drift + .034*flake + .095*rill
        relief = powder*(1-exposed) + stone*exposed
        # Slopes from the same depth field that shapes the mesh. Measure
        # derivatives per camera pixel to compensate for the packed UV strips.
        du = np.maximum(.01,np.gradient(x,axis=1))
        dv = np.maximum(.01,np.gradient(y,axis=0))
        dy, dx = np.gradient(-detail)
        dy /= dv
        dx = (dx - dy*np.gradient(y,axis=1))/du
        fy, fx = np.gradient(relief)
        fy /= dv
        fx = (fx - fy*np.gradient(y,axis=1))/du
        broad = np.tanh(.94*dy - .64*dx)
        micro = np.tanh(1.37*(fy - fx*.72))
        facet = .5 + .26*broad + .265*micro + .14*relief
        cavity = .5 + .25*ledge + .10*grit + .16*joint + .12*wind + .40*cap
        if layer == 3:
            cavity = .46 + .25*slab + .09*vein + .22*wind + .34*cap
        cavity += shelf*(.14*rill-.27*scour) + exposed*(.117*grain-.32*split) + (1-exposed)*(.14*drift+.065*flake)
        return np.clip(np.stack((snow,facet,cavity),axis=-1),0,1)
    return ridge_geometry(layer,x,y,v,depth,detail)


def ridge_geometry(layer,x,y,v,depth,detail):
    _, far, near, _, ny, _, profile = LAYERS[layer]
    # Round the surveyed break points over a wider span on soft snow.
    # Carry the displacement down the shoulder with the baked material.
    span = [3.,7.,10.,15.][layer]
    column = x[0]
    rounding = .25*(curve(column-span,profile)+curve(column+span,profile)-2*curve(column,profile))
    folds = noise(column/31,layer,81)+.38*noise(column/13,layer,82)
    y = y + (rounding+[.35,1.5,1.8,2.6][layer]*folds)*(1-smooth(0,.35,v))
    rx, ry = (x-640)/FOCAL, (360-y)/FOCAL
    forward = cos(PITCH) - ry*sin(PITCH)
    up = sin(PITCH) + ry*cos(PITCH)
    width = np.hypot(rx, forward)
    roll = 1 + .21*(rx/width)**2
    distance = far - (far-near)*v**[1.12,1.05,.91,.73][layer]
    distance += (far-near)*.065*noise(x/95, layer, 78)*(1-v)
    distance += detail*far/226 * smooth(0,12,depth)
    # Approach the apparent crest along its viewing ray. Inverting a
    # parabolic shoulder gives a horizontal run proportional to sqrt(v).
    radius = far * [.026,.024,.021,.017][layer] * (1+.31*noise(column/64,layer,79))
    shoulder_t = np.minimum(v*ny/3,1)
    distance += radius*(1-np.sqrt(shoulder_t))**2
    ray = distance*roll/width
    front = np.stack((rx*ray,forward*ray,up*ray),axis=-1) + EYE

    # The silhouette is a tangent point. The physical summit sits farther
    # away, below that tangent, then rolls over into the lee slope.
    run = radius*roll[0]
    slope = up[0]/width[0]
    rise = .32*(slope-np.minimum(.4*slope,.035))
    fall = .68+.18*noise(column/43,layer,80)
    back = []
    for step, height in [(2.5,-fall),(1.05,rise-.085),(.32,rise)]:
        shift = step*run/width[0]
        back.append(front[0] + np.stack((rx[0]*shift,forward[0]*shift,height*run),axis=-1))
    # Reverse the material strip over the common vertices at the tangent.
    back_v = np.broadcast_to(np.array([4.,1.5,.4])[:,None]/ny,(3,v.shape[1]))
    return np.concatenate((back,front)), np.concatenate((back_v,v))


def make_mesh(name, xyz, uv):
    ny, nx = xyz.shape[:2]
    a = np.arange(nx*ny).reshape(ny,nx)[:-1,:-1].ravel()
    faces = np.stack((a,a+nx,a+nx+1,a+1),axis=1)
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(xyz.reshape(-1,3).tolist(), [], faces.tolist())
    mesh.polygons.foreach_set('use_smooth', np.ones(len(faces), dtype=bool))
    mesh.uv_layers.new(name='SurfaceUV').data.foreach_set('uv',uv.reshape(-1,2)[faces].astype('f').ravel())
    mesh.update()
    obj = bpy.data.objects.new(name,mesh)
    scene.collection.objects.link(obj)
    obj.select_set(True)
    return obj


def build_ridges(bake):
    # The 16:9 frame has 6144 horizontal samples. Reserve more rows per
    # projected pixel in the foreground where fine wind ridges are visible.
    # Shared boundary samples give identical
    # slopes on both sides of each 64-scanline batch.
    if bake:
        pixels = np.empty((HEIGHT,WIDTH,3),dtype=np.uint8)
    offset = 0
    for layer,(name,_,_,nx,ny,height,_) in enumerate(LAYERS):
        if bake:
            print('Baking', name, flush=True)
            for start in range(0,height,64):
                u,v = np.meshgrid(np.linspace(0,1,WIDTH),
                                  np.clip((np.arange(start-1,start+65)-PAD)/(height-1-2*PAD),0,1))
                pixels[offset+start:offset+start+64] = np.rint(surface(layer,u,v,True)[1:-1]*255)
        # One extra sample on the visible shoulder.
        rows = np.r_[0.,.24,1:ny+1]/ny
        columns = np.linspace(0,1,nx+1)
        xyz,v = surface(layer,*np.meshgrid(columns,rows))
        u = np.broadcast_to(columns,v.shape)
        uv = np.stack(((.5+u*(WIDTH-1))/WIDTH,1-(offset+PAD+.5+v*(height-1-2*PAD))/HEIGHT),axis=-1)
        obj = make_mesh(name,xyz,uv)
        stride = nx+1
        for group, first, stop in [('Lee slope',0,3),('Summit',2,3),('Silhouette',3,4)]:
            vertices = list(range(first*stride,stop*stride))
            obj.vertex_groups.new(name=group).add(vertices,1.,'REPLACE')
        obj['tier'] = layer
        obj['crestV'] = (offset+PAD+.5)/HEIGHT
        offset += height
    # These are independent data channels. Keep a full sample per channel
    # instead of Blender's default 2x2 JPEG chroma subsampling.
    path = ASSETS/'relief.jpg'
    if bake:
        subprocess.run(['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','rgb24',
                        '-s',f'{WIDTH}x{HEIGHT}','-i','pipe:0','-frames:v','1',
                        '-pix_fmt','yuvj444p','-q:v','2',str(path)],input=pixels.tobytes(),check=True)
    img = bpy.data.images.load(str(path))
    img.colorspace_settings.name = 'Non-Color'
    return img

BANKS = [
    ('West',-1,[(1,2.1),(2,2.85),(2.5,3.04),(3,2.84),(4,2.27),(5,2.02),(6,1.98),
                (6.8,2.23),(7.8,3.98),(10,7.23),(13,10.18),(18,10.88),(34,11.8),(60,8)]),
    ('East',1,[(1,2.5),(1.94,3.08),(2.38,3.04),(2.87,2.90),(3.3,3.26),(4,4.76),
               (5,6.42),(6,9.5),(9,16),(15,21),(26,22),(60,25)])
]


def make_bank(name,side,knots):
    # The same log-spaced curve drives lake.js and the inundated edge.
    d = 60**np.linspace(1,0,239)
    z,r = np.array(knots).T
    tangent = np.gradient(r)/np.gradient(z)
    i = np.clip(np.searchsorted(z,d)-1,0,len(z)-2)
    span = z[i+1]-z[i]
    t = (d-z[i])/span
    edge = r[i] + (r[i+1]-r[i])*smooth(0,1,t)
    edge += span*t*(1-t)*((1-t)*tangent[i]-t*tangent[i+1])
    edge += .05*noise(d*2,side,12)+.023*noise(d*5.7,side,13)
    u,d = np.meshgrid(np.linspace(0,1,72),d)
    west = side < 0
    reach = (1-u if west else u)**1.62 * (8+d) - .095
    x = side*(edge[:,None]+reach)
    bend = noise(.61*x,.8*d,64)
    delta = d-(5.31 if west else 2.67)-.105*np.abs(x)+.16*bend
    drift = np.exp(-(delta/(.76 if west else .38))**2)
    bowl = np.exp(-((delta+1.93)/.88)**2)
    rock = noise(x*1.6,d*2.7,19)
    lip = smooth(-.04,.45,reach)
    rise = smooth(.02,3.45 if west else 1.55,reach)
    high = (.272 if west else .124)*drift+.04*bowl+.026*bend+.012*rock
    h = .007*reach+.0045*noise(x*2.2,d*3.1,14)+.003*noise(x*7,d*9,15)
    h += lip*(rise*high+.036+.009*noise(x*1.75,d*1.2,17))-(1-lip)*.015
    h += rise*smooth(8,14,d)*(.09*bend+.14*noise(x*.22,d*.39,28))
    # U stores wind scour; V stores longitudinal distance.
    uv = np.stack((.84*drift+.17*rock+.13*noise(x*4,d*7,16),np.log(d)/np.log(60)),axis=-1)
    obj = make_mesh(name,np.stack((x,5+d,h),axis=-1),uv)
    obj['shore'] = np.round(edge+.115,5).tolist()


def preview(obj,atlas):
    nodes,link = material(obj)
    shader = nodes['Principled BSDF']
    shader.inputs['Roughness'].default_value = .86
    shader.inputs['Base Color'].default_value = (.61,.76,.9,1)
    if 'tier' in obj:
        tex = nodes.new('ShaderNodeTexImage')
        tex.image,tex.location = atlas,(-930,250)
        split = nodes.new('ShaderNodeSeparateColor')
        split.location = (-610,250)
        link(tex.outputs[0],split.inputs[0])
        ramp = nodes.new('ShaderNodeValToRGB')
        ramp.location = (-380,250)
        ramp.color_ramp.elements[0].color = (.042,.095,.16,1)
        ramp.color_ramp.elements[1].color = (.61,.76,.9,1)
        link(split.outputs[0],ramp.inputs[0])
        link(ramp.outputs[0],shader.inputs['Base Color'])
        bump = nodes.new('ShaderNodeBump')
        bump.location = (-365,-130)
        bump.inputs['Strength'].default_value = .24
        bump.inputs['Distance'].default_value = .14
        link(split.outputs[2],bump.inputs['Height'])
        link(bump.outputs[0],shader.inputs['Normal'])
        nodes.active = tex


bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples = 8
scene.cycles.max_bounces = 2
scene.cycles.use_denoising = True
ASSETS.mkdir(parents=True,exist_ok=True)
OUT.mkdir(parents=True,exist_ok=True)
scene.render.resolution_x,scene.render.resolution_y = 3840,2160
scene.render.resolution_percentage = 100
camera_setup(scene,ROOT,OUT)
for area in bpy.context.screen.areas:
    if area.type == 'VIEW_3D':
        area.spaces.active.shading.type = 'MATERIAL'
atlas = build_ridges('--mesh-only' not in sys.argv)
for bank in BANKS:
    make_bank(*bank)
bpy.ops.export_scene.gltf(filepath=str(ASSETS/'valley.glb'),export_format='GLB',use_selection=True,
                          export_materials='NONE',export_animations=False,export_extras=True,
                          export_texcoords=True,export_normals=True,export_yup=True)
for obj in bpy.context.selected_objects:
    preview(obj,atlas)
scene.world = bpy.data.worlds.new('Overcast')
scene.world.node_tree.nodes['Background'].inputs[0].default_value = (.31,.50,.77,1)
light = bpy.data.lights.new('Sun','SUN')
light.energy = 1.5
sun = bpy.data.objects.new(light.name,light)
sun.rotation_euler = Vector((.9,.25,-1)).to_track_quat('-Z','Y').to_euler()
scene.collection.objects.link(sun)
# A separate water-level guide for the artist. Three.js renders the lake.
bpy.ops.mesh.primitive_plane_add(size=460)
water = bpy.context.object
water.name = 'Lake level - preview only'
nodes,_ = material(water)
nodes['Principled BSDF'].inputs['Base Color'].default_value = (.032,.096,.16,1)
nodes['Principled BSDF'].inputs['Roughness'].default_value = .19
water.select_set(False)
water.hide_select = True
bpy.context.view_layer.objects.active = bpy.data.objects['Divide']
scene.render.filepath = '//valley-preview.png'
atlas.filepath_raw = bpy.path.relpath(str(ASSETS/'relief.jpg'),start=str(OUT))
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'valley.blend'),relative_remap=True)
