"""Evaluate the same light lobes in the UE material and the desktop LUT."""
import unreal as u
import asyncio
import os

world = u.get_editor_subsystem(u.UnrealEditorSubsystem).get_editor_world()
assert world.get_name() == 'Xuanfang'
root = '/Game/Valley/Materials/'
lib = u.MaterialEditingLibrary
assets = u.EditorAssetLibrary
install = globals().get('install', False)
name = 'M_XuanfangVault' if install else 'M_VaultLighting'
if assets.does_asset_exist(root+name):
    mat = assets.load_asset(root+name)
    lib.delete_all_material_expressions(mat)
else:
    mat = u.AssetToolsHelpers.get_asset_tools().create_asset(name, root, u.Material, u.MaterialFactoryNew())
mat.set_editor_property('shading_model', u.MaterialShadingModel.MSM_UNLIT)

# Local axes intersect at the focus. R is the white core, G is the cyan
# scattering lobe, B is low-angle light reflected up from the terrace.
light = """
float x = Axis.x, h = Axis.y;
float hot = exp2(-pow(abs(x)/2.8,2.)-pow(abs(h+59.)/36.,2.));
float split = exp2(-pow(abs(x-3.8)/1.55,2.)-pow(abs(h+66.)/16.,2.));
hot *= .79+.21*cos(.143*h+.6*x);
float shaft = exp2(-pow(abs(x)/9.,2.)-pow(abs(h+45.)/49.,2.));
float pool = exp2(-pow(abs(x)/69.,2.)-pow(abs(h+17.)/32.,2.));
float strip = exp2(-pow(abs(h+9.)/4.5,2.)-pow(abs(x)/238.,2.));
float flank = exp2(-pow(abs(h+32.)/41.,2.)-pow(abs(x)/230.,2.));
float3 L = float3(.68*hot+.49*split+.22*pool+.23*strip, .33*shaft+.18*pool+.14*strip, .17*flank+.35*strip);
"""
def make(cls, x, y):
    return lib.create_material_expression(mat, cls, x, y)

node = make(u.MaterialExpressionCustom, -370, 0)
inputs = []
if install:
    base = make(u.MaterialExpressionTextureSample, -1020, 210)
    base.set_editor_property('texture', assets.load_asset('/Game/Valley/Textures/T_XuanfangVaultBody'))
    strength = make(u.MaterialExpressionScalarParameter, -860, -300)
    strength.set_editor_property('parameter_name', 'CoreLight')
    strength.set_editor_property('default_value', .89)
    interior = make(u.MaterialExpressionTextureSample, -1040, 520)
    interior.set_editor_property('texture', assets.load_asset('/Game/Valley/Textures/T_XuanfangVaultInterior'))
    reflectance = make(u.MaterialExpressionScalarParameter, -860, -510)
    reflectance.set_editor_property('parameter_name', 'InternalReflection')
    reflectance.set_editor_property('default_value', 1.)
    sources = [('P', make(u.MaterialExpressionWorldPosition, -900, -90), ''),
               ('Body', base, 'RGB'), ('PowerScale', strength, ''),
               ('Glints', interior, 'RGB'), ('Reflectance', reflectance, '')]
    code = """
float3 d = P-float3(0.,-500.,71.);
float2 v = float2(-d.y,d.z);
float2 q = float2(d.x,-dot(v,float2(-sin(.261),cos(.261)))) *
    (450./tan(radians(39.5))) / max(1.,dot(v,float2(cos(.261),sin(.261))));
q.y -= 39.;
float2 Axis = float2(q.x-.16*q.y,q.y+.16*q.x);
""" + light + """
float3 shine = L.r*float3(.95,.98,1.) + L.g*float3(.47,.76,1.) + L.b*float3(.13,.31,.62);
float3 surface=pow(max(Body,0.),.454545)+Reflectance*pow(max(Glints,0.),.454545);
float visibility=lerp(.38,1.,smoothstep(.13,.44,surface.g));
return pow(surface+PowerScale*shine*visibility,2.2);
"""
else:
    sources = [('Coord', make(u.MaterialExpressionTextureCoordinate, -780, 0), '')]
    code = 'float2 Axis = (Coord-.5)*float2(768.,448.);\n' + light + 'return L;'
for pin, _, _ in sources:
    slot = u.CustomInput()
    slot.set_editor_property('input_name', pin)
    inputs.append(slot)
node.set_editor_property('inputs', inputs)
node.set_editor_property('code', code)
node.set_editor_property('description', 'Xuanfang | shaft, scattering and terrace bounce')
node.set_editor_property('output_type', u.CustomMaterialOutputType.CMOT_FLOAT3)
for pin, expr, output in sources:
    assert lib.connect_material_expressions(expr, output, node, pin), pin
assert lib.connect_material_property(node, '', u.MaterialProperty.MP_EMISSIVE_COLOR)
if install:
    opacity = make(u.MaterialExpressionCustom, -365, 495)
    inputs = []
    for pin in ('Coverage','Clarity'):
        slot = u.CustomInput()
        slot.set_editor_property('input_name', pin)
        inputs.append(slot)
    opacity.set_editor_property('inputs', inputs)
    opacity.set_editor_property('code', 'return Coverage*(1.-.32*Clarity);')
    opacity.set_editor_property('description', 'Transmission through the cut ends')
    opacity.set_editor_property('output_type', u.CustomMaterialOutputType.CMOT_FLOAT1)
    assert lib.connect_material_expressions(base, 'A', opacity, 'Coverage')
    assert lib.connect_material_expressions(interior, 'A', opacity, 'Clarity')
    assert lib.connect_material_property(opacity, '', u.MaterialProperty.MP_OPACITY)
errors = list(lib.recompile_material(mat))
assert not errors, errors
assets.save_loaded_asset(mat, False)
await asyncio.sleep(.5)
if not install:
    rt = u.RenderingLibrary.create_render_target2d(world, 1536, 896, u.TextureRenderTargetFormat.RTF_RGBA8)
    try:
        rt.set_editor_property('target_gamma', 1.)
        u.RenderingLibrary.draw_material_to_render_target(world, rt, mat)
        await asyncio.sleep(.2)
        path = os.path.join(u.Paths.convert_relative_path_to_full(u.Paths.project_dir()),
                            '../../src/terrain/vault-light.png')
        opts = u.ImageWriteOptions()
        opts.set_editor_property('async_', False)
        opts.set_editor_property('format', u.DesiredImageFormat.PNG)
        opts.set_editor_property('overwrite_file', True)
        u.ImageWriteBlueprintLibrary.export_to_disk(rt, os.path.abspath(path), opts)
    finally:
        u.RenderingLibrary.release_render_target2d(rt)
[mat, lib.get_num_material_expressions(mat), errors]
