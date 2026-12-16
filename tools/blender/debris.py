"""Build the fixed-pose sky meshes from src/stone.js, preserving valley.blend.

From the project root in PowerShell:
    ./tools/blender/run.ps1 -Script ./tools/blender/debris.py
Pass -ScriptArgs '--export-only' to export edits from SourceArt/Valley-Debris.blend.
Pass -ScriptArgs '--preview' to render the Blender camera after generation.
Pass -ScriptArgs @('--preview','--blend-only') to leave the UE mesh alone.
"""
from pathlib import Path
import subprocess
import sys

import bpy
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / '.cache/blender/valley'
GLB = ROOT / 'Unreal/Valley/SourceArt/Debris.glb'
EDIT = GLB.with_name('Valley-Debris.blend')
COLLECTION = 'Lahai debris'
TIME = 1.86  # same instant as tools/render.mjs


def source():
    raw = subprocess.check_output(['node', str(Path(__file__).with_suffix('.mjs'))], cwd=ROOT)
    x, y, z, pitch, count = np.frombuffer(raw, '<f4', count=5)
    count = int(count)
    floats = np.frombuffer(raw, '<f4', count=11*count, offset=20)
    points, normals, orbits, light = np.split(floats, np.array([3, 6, 10])*count)
    faces = np.frombuffer(raw, '<u4', offset=20+44*count).reshape(-1, 3)
    # Rigid transform from Three.js camera-local space into Blender Z-up space.
    c, s = np.cos(pitch), np.sin(pitch)
    basis = np.array([[1, 0, 0], [0, -s, -c], [0, c, -s]])
    return (points.reshape(-1, 3), normals.reshape(-1, 3), orbits.reshape(-1, 4),
            light, faces, basis, np.array([x, -z, y]))


def close_plate(vertices, faces, pivot):
    # The source triangles have duplicate vertices along the radial seams.
    # After welding, every single-use edge belongs to the outer silhouette.
    edges = np.concatenate([faces[:, [0, 1]], faces[:, [1, 2]], faces[:, [2, 0]]])
    _, first, counts = np.unique(np.sort(edges, axis=1), axis=0, return_index=True, return_counts=True)
    border = edges[first[counts == 1]]
    rim, ids = np.unique(border, return_inverse=True)
    apex = np.array([*pivot, vertices[:, 2].min()-.72*np.ptp(vertices[:, 2])])
    # Taper toward a point behind the original summit. All added faces stay
    # inside the reference projection. Only the hidden side is inferred.
    tip = len(vertices)+len(rim)
    inner = len(vertices)+ids.reshape(-1, 2)
    a, b = border.T
    c, d = inner.T
    back = np.concatenate([np.stack((b, a, c), 1), np.stack((b, c, d), 1),
                           np.stack((d, c, np.full_like(d, tip)), 1)])
    shoulder = vertices[rim]*.72+apex*.28
    return np.vstack((vertices, shoulder, apex)), np.vstack((faces, back))


def make_piece(data, first, end, plate):
    points, normals, orbits, light, faces, basis, eye = data
    # Keep one vertex at each shared corner, with the original split normals.
    faces = faces[first:end]
    selected, original, inverse = np.unique(points[faces].reshape(-1, 3), axis=0,
                                            return_index=True, return_inverse=True)
    triangles = inverse.reshape(-1, 3)
    indices = faces.ravel()[original]
    motion = orbits[indices]
    strength = light[indices]
    if plate:
        selected, triangles = close_plate(selected, triangles, motion[0, :2])
        motion = np.broadcast_to(motion[0], (len(selected), 4))
        strength = np.full(len(selected), strength[0])

    # Mirror the rockVert animation at the chosen frame. The material stays
    # attached to the stone through coordinates sampled before the rotation.
    x, y, z = selected.T
    uv = .093*np.stack((x-.68*z+.16*y, y+.44*x+.63*z), 1)
    ox, oy, rate, phase = motion.T
    a = phase+TIME*rate
    angle = .061*np.sin(a)
    c, s = np.cos(angle), np.sin(angle)
    rotated = np.stack((ox+(x-ox)*c-(y-oy)*s+.86*np.cos(a),
                        oy+(x-ox)*s+(y-oy)*c+1.46*np.sin(a)+.31*np.sin(1.43*a),
                        z+.26*np.sin(a*.8)), 1)
    world = rotated@basis.T+eye
    nx, ny, nz = normals[faces.ravel()].T
    corners = inverse.ravel()
    original_normals = np.stack((nx*c[corners]-ny*s[corners],
                                 nx*s[corners]+ny*c[corners], nz), 1)@basis.T
    # A zero custom normal keeps Blender's calculated normal on the new back.
    split = np.zeros((triangles.size, 3), dtype='f')
    split[:len(original_normals)] = original_normals
    meta = np.stack((strength, np.full(len(selected), float(plate))), 1)
    return world, triangles, split, meta, uv


def build_mesh(name, piece, collection, mat):
    world, triangles, split, meta, uv = piece
    origin = (world.min(0)+world.max(0))/2
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata((world-origin).tolist(), [], triangles.tolist())
    mesh.polygons.foreach_set('use_smooth', np.ones(len(triangles), dtype=bool))
    for label, values in [('Light and scale', meta), ('Rock pattern', uv)]:
        # glTF uses a top-left UV origin, Blender uses bottom-left.
        values[:, 1] = 1-values[:, 1]
        mesh.uv_layers.new(name=label).data.foreach_set('uv', values[triangles].astype('f').ravel())
    mesh.update()
    mesh.normals_split_custom_set(split.tolist())
    mesh.materials.append(mat)
    obj = bpy.data.objects.new(name, mesh)
    collection.objects.link(obj)
    obj.location = origin
    return obj


def preview_material():
    mat = bpy.data.materials.new('Lahai | orbital ice')
    if mat.node_tree is None:
        mat.use_nodes = True
    nodes, link = mat.node_tree.nodes, mat.node_tree.links.new
    shader = nodes['Principled BSDF']
    shader.inputs['Roughness'].default_value = .77
    shader.inputs['Base Color'].default_value = (.22, .39, .52, 1)
    def node(kind, x, y):
        n = nodes.new('ShaderNode'+kind)
        n.location = (x, y)
        return n
    coords = node('UVMap', -1040, 220)
    coords.uv_map = 'Rock pattern'
    noise = node('TexNoise', -803, 220)
    noise.inputs['Scale'].default_value = 5.1
    noise.inputs['Detail'].default_value = 4
    link(coords.outputs['UV'], noise.inputs['Vector'])
    bump = node('Bump', -465, 220)
    bump.inputs['Strength'].default_value = .32
    bump.inputs['Distance'].default_value = .41
    link(noise.outputs['Fac'], bump.inputs['Height'])
    link(bump.outputs['Normal'], shader.inputs['Normal'])
    info = node('UVMap', -1040, -200)
    info.uv_map = 'Light and scale'
    split = node('SeparateXYZ', -805, -200)
    link(info.outputs['UV'], split.inputs['Vector'])
    mix = node('MixRGB', -464, -200)
    mix.inputs[1].default_value = (.046, .133, .255, 1)
    mix.inputs[2].default_value = (.29, .50, .64, 1)
    link(split.outputs['X'], mix.inputs[0])
    link(mix.outputs[0], shader.inputs['Emission Color'])
    shader.inputs['Emission Strength'].default_value = 1
    return mat


def preview_sky(scene):
    # Camera projection matches the sky pass used by the fixed 16:9 UE shot.
    # The original overcast environment still lights all geometry.
    camera = scene.camera.data
    # The reference overlays remain in the original modeling file.
    camera.background_images.clear()
    path = GLB.with_name('OrbitalSky.jpg')
    if not path.is_file():
        print('Render the sky pass to OrbitalSky.jpg for a textured background.')
        return
    sky = bpy.data.images.load(str(path))
    sky.pack()
    bg = camera.background_images.new()
    bg.image, bg.frame_method, bg.alpha = sky, 'STRETCH', 1
    camera.show_background_images = True
    scene.view_settings.view_transform = 'Standard'
    # A camera-only plane behind the farthest fragment keeps the regular
    # world shader for indirect lighting and avoids camera-dependent world UVs.
    distance = .92*camera.clip_end
    bpy.ops.mesh.primitive_plane_add(size=2)
    card = bpy.context.object
    card.name = 'Orbital sky | camera only'
    card.parent = scene.camera
    card.location = (0, 0, -distance)
    half_height = distance*camera.sensor_height/(2*camera.lens)
    # Leave a margin for antialiasing samples at the frame edge. Extend the
    # UVs in step so the sky and the geometric fragments keep their alignment.
    margin = 1.008
    card.scale = (half_height*16/9*margin, half_height*margin, 1)
    for corner in card.data.uv_layers.active.data:
        corner.uv = [(.5+(v-.5)*margin) for v in corner.uv]
    card.hide_select = True
    card.visible_diffuse = card.visible_glossy = card.visible_transmission = False
    card.visible_volume_scatter = card.visible_shadow = False
    mat = bpy.data.materials.new('Orbital sky')
    if mat.node_tree is None:
        mat.use_nodes = True
    card.data.materials.append(mat)
    nodes, link = mat.node_tree.nodes, mat.node_tree.links.new
    nodes.remove(nodes['Principled BSDF'])
    tex = nodes.new('ShaderNodeTexImage')
    tex.image, tex.location, tex.extension = sky, (-545, 0), 'EXTEND'
    emission = nodes.new('ShaderNodeEmission')
    emission.location = (-158, 0)
    link(tex.outputs['Color'], emission.inputs['Color'])
    link(emission.outputs[0], nodes['Material Output'].inputs['Surface'])
    card.select_set(False)


def generate():
    bpy.ops.wm.open_mainfile(filepath=str(OUT/'valley.blend'))
    scene = bpy.context.scene
    EDIT.parent.mkdir(parents=True, exist_ok=True)
    bpy.data.images['relief.jpg'].pack()
    preview_sky(scene)
    collection = bpy.data.collections.new(COLLECTION)
    scene.collection.children.link(collection)
    data = source()
    orbits, faces = data[2], data[4]
    # The wallpaper batches all fragments. Changes in the per-piece orbit
    # identify mesh boundaries. Small particles are 20-face icosahedra.
    orbit = orbits[faces[:, 0]]
    starts = np.r_[0, np.flatnonzero(np.any(orbit[1:] != orbit[:-1], 1))+1, len(faces)]
    cloud = np.flatnonzero(np.diff(starts) == 20)[0]
    mat = preview_material()
    for i in range(cloud):
        build_mesh(f'Plate {i+1:02}', make_piece(data, starts[i], starts[i+1], True), collection, mat)
    swarm = make_piece(data, starts[cloud], len(faces), False)
    build_mesh('Fragments', swarm, collection, mat)
    print(f'{cloud} plates, {len(starts)-cloud-1} fragments at {TIME}s')
    bpy.context.preferences.filepaths.save_version = 0
    scene.render.filepath = '//valley-debris-preview.png'
    bpy.ops.wm.save_as_mainfile(filepath=str(EDIT), relative_remap=True)


def export():
    # Join in memory after saving the editable scene. Export coordinates are
    # absolute, so this mesh and valley.glb share one actor transform in UE.
    bpy.ops.object.select_all(action='DESELECT')
    objects = list(bpy.data.collections[COLLECTION].objects)
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.object.join()
    obj = bpy.context.object
    obj.name = obj.data.name = 'Debris'
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    GLB.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=str(GLB), export_format='GLB', use_selection=True,
                              export_materials='NONE', export_animations=False,
                              export_texcoords=True, export_normals=True, export_yup=True)


if '--export-only' in sys.argv:
    bpy.ops.wm.open_mainfile(filepath=str(EDIT))
else:
    generate()
if '--preview' in sys.argv:
    scene = bpy.context.scene
    scene.render.resolution_percentage = 50
    scene.cycles.samples = 3
    bpy.ops.render.render(write_still=True)
if '--blend-only' not in sys.argv:
    export()
