"""Fixed-camera study of the east wall. Run with tools/blender/run.ps1."""
from math import cos, sin, radians
from pathlib import Path
import sys

import bpy
import numpy as np
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]
ARGS = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
OUT = Path(ARGS[0]).resolve() if ARGS else ROOT / ".cache/blender/east-wall"
OUT.mkdir(parents=True, exist_ok=True)
sys.path.insert(0, str(Path(__file__).parent))
from relief import PITCH, EYE, FOCAL, CREST, smooth, curve, noise, east_wall, fracture_axis, material, camera_setup


def relief(u, v):
    x = 805 + 525 * u
    top = curve(x, CREST) + 1.1 * noise(x/8, 0, 3) + .55 * noise(x/3, 0, 2)
    y = top + (470 - top) * v
    snow, cut, ribs, strata, chips, fan = east_wall(x, y, top)
    # Intersect the camera rays with a bent wall. Depth is an estimate,
    # based on the original outer terrain radius.
    rx, ry = (x-640)/FOCAL, (360-y)/FOCAL
    forward = cos(PITCH) - ry*sin(PITCH)
    up = sin(PITCH) + ry*cos(PITCH)
    ridge = noise(fracture_axis(x,y)/39, y/75, 4)
    detail = 4*cut + 2.4*ridge + .5*strata + .09*chips
    distance = 138*1.64*(1 + .26*rx**2/(rx**2+forward**2))
    distance *= 1 - .34*v**.83
    distance += detail * (1-.87*fan) * smooth(0, 14, y-top) - 1.8*ribs
    k = distance / np.hypot(rx, forward)
    return np.stack((rx*k, forward*k, up*k), axis=-1) + EYE, snow


def wall(name, nx, ny):
    u, v = np.meshgrid(np.linspace(0, 1, nx+1), np.linspace(0, 1, ny+1))
    xyz, snow = relief(u, v)
    mesh = bpy.data.meshes.new(name)
    a = np.arange(u.size).reshape(u.shape)[:-1, :-1].ravel()
    faces = np.stack((a, a+nx+1, a+nx+2, a+1), axis=1)
    mesh.from_pydata(xyz.reshape(-1, 3).tolist(), [], faces.tolist())
    mesh.polygons.foreach_set('use_smooth', np.ones(len(faces), dtype=bool))
    uv = np.stack((u, 1-v), axis=-1).reshape(-1, 2)
    mesh.uv_layers.new(name='WallUV').data.foreach_set('uv', uv[faces].astype('f').ravel())
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    return obj, snow


def bake():
    high, snow = wall('Snow source', 672, 256)
    attr = high.data.attributes.new('coverage', 'FLOAT', 'POINT')
    attr.data.foreach_set('value', snow.astype('f').ravel())
    nodes, link = material(high)
    src = nodes.new('ShaderNodeAttribute')
    src.attribute_name = attr.name
    emit = nodes.new('ShaderNodeEmission')
    link(src.outputs['Fac'], emit.inputs['Color'])
    link(emit.outputs[0], nodes['Material Output'].inputs['Surface'])
    image = bpy.data.images.new('Snow coverage', width=1024, height=512, alpha=False)
    image.colorspace_settings.name = 'Non-Color'
    tex = nodes.new('ShaderNodeTexImage')
    tex.image = image
    nodes.active = tex
    bpy.ops.object.bake(type='EMIT', margin=4)
    image.filepath_raw = str(OUT / 'snow.png')
    image.file_format = 'PNG'
    image.save()
    bpy.data.meshes.remove(high.data, do_unlink=True)
    return image


def preview_material(obj, mask):
    nodes, link = material(obj)
    tex = nodes.new('ShaderNodeTexImage')
    tex.image, tex.location = mask, (-720, 250)
    tex.extension = 'EXTEND'
    ramp = nodes.new('ShaderNodeValToRGB')
    ramp.location = (-380, 250)
    ramp.color_ramp.elements[0].color = (.073, .16, .26, 1)
    ramp.color_ramp.elements[1].color = (.57, .74, .82, 1)
    link(tex.outputs['Color'], ramp.inputs[0])
    shader = nodes['Principled BSDF']
    shader.inputs['Roughness'].default_value = .86
    link(ramp.outputs[0], shader.inputs['Base Color'])
    nodes.active = tex


bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples = 1
scene.cycles.use_denoising = False
scene.cycles.max_bounces = 1
scene.view_settings.view_transform = 'Standard'
scene.render.resolution_x, scene.render.resolution_y = 2560, 1440
scene.render.resolution_percentage = 100
camera_setup(scene, ROOT, OUT)
mask = bake()
scene.cycles.samples = 12
scene.cycles.use_denoising = True
low, _ = wall('East wall', 168, 64)
bpy.ops.export_scene.gltf(filepath=str(OUT / 'east-wall.glb'), export_format='GLB',
                          use_selection=True, export_materials='NONE', export_animations=False,
                          export_texcoords=True, export_normals=True, export_yup=True)
preview_material(low, mask)
scene.world = bpy.data.worlds.new('Overcast')
world = scene.world
if world.node_tree is None:
    world.use_nodes = True
nodes, link = world.node_tree.nodes, world.node_tree.links.new
sky = nodes.new('ShaderNodeBackground')
sky.inputs['Color'].default_value = (.085, .29, .55, 1)
sky.location = (-300, -230)
fill = nodes.new('ShaderNodeBackground')
fill.inputs['Color'].default_value = (.82, .92, 1.0, 1)
fill.location = (-300, 0)
light_path = nodes.new('ShaderNodeLightPath')
light_path.location = (-570, 190)
mix = nodes.new('ShaderNodeMixShader')
link(light_path.outputs['Is Camera Ray'], mix.inputs[0])
link(fill.outputs[0], mix.inputs[1])
link(sky.outputs[0], mix.inputs[2])
output = next(n for n in nodes if n.type == 'OUTPUT_WORLD')
output.location = (260, 0)
link(mix.outputs[0], output.inputs[0])
sun = bpy.data.lights.new('Side light', 'SUN')
sun.energy, sun.angle = 1.05, radians(18)
light = bpy.data.objects.new(sun.name, sun)
scene.collection.objects.link(light)
light.rotation_euler = Vector((.9, .25, -1)).to_track_quat('-Z', 'Y').to_euler()
r = scene.render
r.use_border = r.use_crop_to_border = True
r.border_min_x, r.border_max_x = 830/1280, 1
r.border_min_y, r.border_max_y = 1-415/720, 1-200/720
r.filepath = str(OUT / 'east-wall.png')
bpy.ops.render.render(write_still=True)
mask.filepath_raw = '//snow.png'
r.filepath = '//east-wall.png'
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(OUT / 'study.blend'), relative_remap=True)
