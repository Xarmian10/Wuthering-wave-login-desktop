"""Build two editable scenes from the wallpaper mesh and material passes."""
import json
import shutil
import sys
from pathlib import Path

import bpy
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
CACHE = ROOT / '.cache/backdrops'
ART = ROOT / 'Unreal/Valley/SourceArt'


def emission(path, blend, solid):
    mat = bpy.data.materials.new(path.stem)
    if mat.node_tree is None:
        mat.use_nodes = True
    nodes, link = mat.node_tree.nodes, mat.node_tree.links.new
    nodes.remove(nodes['Principled BSDF'])
    image = nodes.new('ShaderNodeTexImage')
    image.image = bpy.data.images.load(str(path))
    image.image.pack()
    image.extension = 'EXTEND'
    image.location = (-780, 160)
    light = nodes.new('ShaderNodeEmission')
    light.location = (-380, 180)
    link(image.outputs['Color'], light.inputs['Color'])
    result = light.outputs[0]
    if blend != 'opaque':
        clear = nodes.new('ShaderNodeBsdfTransparent')
        clear.location = (-380, -10)
        mix = nodes.new('ShaderNodeAddShader' if blend == 'add' else 'ShaderNodeMixShader')
        mix.location = (0, 150)
        if blend == 'add':
            link(image.outputs['Alpha'], light.inputs['Strength'])
            link(clear.outputs[0], mix.inputs[0])
            link(result, mix.inputs[1])
        else:
            alpha = image.outputs['Alpha']
            if solid:
                geo = nodes.new('ShaderNodeNewGeometry')
                geo.location = (-780, -220)
                mask = nodes.new('ShaderNodeMath')
                mask.operation, mask.location = 'SUBTRACT', (-350, -220)
                link(alpha, mask.inputs[0])
                link(geo.outputs['Backfacing'], mask.inputs[1])
                alpha = mask.outputs[0]
            link(alpha, mix.inputs[0])
            link(clear.outputs[0], mix.inputs[1])
            link(result, mix.inputs[2])
        result = mix.outputs[0]
    link(result, nodes['Material Output'].inputs['Surface'])
    return mat


def build_part(part, collection, mat):
    name = part['key']
    vertices = np.asarray(part['xyz']).reshape(-1, 3)[:, [0, 2, 1]]
    vertices[:, 1] *= -1
    triangles = np.asarray(part['indices']).reshape(-1, 3)
    coords = np.asarray(part['uv']).reshape(-1, 2)
    # Join the UV seams geometrically within each individual solid.
    # Retain UVs on face corners, including the unseen rear surfaces.
    count = len(triangles)//12 if part['solid'] else 1
    prefix = 'Lower pillar' if name == 'Causeway' else name
    items = []
    for number, faces in enumerate(np.split(triangles, count)):
        label = f'{prefix} {number+1:03}' if count > 1 else name
        mesh = bpy.data.meshes.new(label)
        if part['solid']:
            points, ids = np.unique(vertices[faces.ravel()], axis=0, return_inverse=True)
            indices = ids.reshape(-1, 3)
        else:
            points, indices = vertices, faces
        center = points.mean(axis=0)
        mesh.from_pydata((points-center).tolist(), [], indices.tolist())
        mesh.uv_layers.new(name='Emission').data.foreach_set('uv', coords[faces].astype('f').ravel())
        mesh.update()
        obj = bpy.data.objects.new(label, mesh)
        obj.location = center
        obj.data.materials.append(mat)
        obj.visible_shadow = False
        collection.objects.link(obj)
        items.append(obj)
    return items


def build(world):
    folder = CACHE/world.lower()
    data = json.loads((folder/'geometry.json').read_text())
    bpy.ops.wm.open_mainfile(filepath=str(ROOT/'.cache/blender/valley/valley.blend'))
    scene = bpy.context.scene
    scene.camera.data.clip_end = 3200
    scene.camera.data.background_images.clear()
    scene.camera.rotation_euler.x = np.pi/2 + data['pitch']
    scene.view_settings.view_transform = 'Standard'
    scene.cycles.transparent_max_bounces = 64
    bpy.data.images['relief.jpg'].pack()
    night = world == 'Xuanfang'
    if night:
        for layer in ('VaultBody','VaultInterior'):
            shutil.copyfile(folder/(layer+'.png'), ART/('Xuanfang'+layer+'.png'))
    scene.world.node_tree.nodes['Background'].inputs[0].default_value = (
        (.045, .082, .19, 1) if night else (.20, .31, .39, 1))
    bpy.data.lights['Sun'].energy = .12 if night else 1.05
    water = bpy.data.objects['Lake level - preview only'].active_material
    water.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = .14
    scene.render.filepath = '//'+world+'-preview.png'
    groups = {}
    for part in data['parts']:
        name = part['key']
        collection = bpy.data.collections.new(world+' | '+name)
        scene.collection.children.link(collection)
        path = ART/(world+name+'.png')
        shutil.copyfile(folder/(name+'.png'), path)
        mat = emission(path, part['blend'], part['solid'])
        groups[name] = build_part(part, collection, mat)
        print(world, name, len(groups[name]), 'objects')
    bpy.ops.object.select_all(action='DESELECT')
    bpy.context.view_layer.objects.active = groups['Vault' if night else 'Vortex'][0]
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(ART/(world+'.blend')), relative_remap=True)
    # Only the engine export batches the individual buildings.
    batches = []
    for name, objects in groups.items():
        bpy.ops.object.select_all(action='DESELECT')
        for obj in objects:
            obj.select_set(True)
        obj = objects[0]
        bpy.context.view_layer.objects.active = obj
        if len(objects) > 1:
            bpy.ops.object.join()
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        obj.name = obj.data.name = name
        batches.append(obj)
    for obj in batches:
        obj.select_set(True)
    bpy.ops.export_scene.gltf(filepath=str(ART/(world+'.glb')), export_format='GLB',
                              export_materials='NONE', export_animations=False, use_selection=True,
                              export_texcoords=True, export_normals=True, export_yup=True)


for world in ['Xuanfang', 'Rinascita']:
    if '--one' not in sys.argv or world in sys.argv:
        build(world)
