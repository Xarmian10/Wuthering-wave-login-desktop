"""Bake a linear, periodic glass response in Unreal for both renderers."""
import unreal as u
import asyncio
import os

world = u.get_editor_subsystem(u.UnrealEditorSubsystem).get_editor_world()
folder = '/Game/Valley/Materials'
name = 'M_VaultOptics'
lib = u.MaterialEditingLibrary
assets = u.EditorAssetLibrary
if assets.does_asset_exist(folder+'/'+name):
    mat = assets.load_asset(folder+'/'+name)
    lib.delete_all_material_expressions(mat)
else:
    mat = u.AssetToolsHelpers.get_asset_tools().create_asset(name, folder, u.Material, u.MaterialFactoryNew())
mat.set_editor_property('shading_model', u.MaterialShadingModel.MSM_UNLIT)
uv = lib.create_material_expression(mat, u.MaterialExpressionTextureCoordinate, -820, 0)
node = lib.create_material_expression(mat, u.MaterialExpressionCustom, -530, 0)
coord = u.CustomInput()
coord.set_editor_property('input_name', 'Sheet')
node.set_editor_property('inputs', [coord])
node.set_editor_property('output_type', u.CustomMaterialOutputType.CMOT_FLOAT3)
node.set_editor_property('description', 'Lamellae / internal reflections / fracture facets')
node.set_editor_property('code', """
struct Film {
    float random(float2 p) {
        float3 a = frac(p.xyx * float3(.11369,.13787,.10921));
        a += dot(a,a.yzx + 19.19);
        return frac((a.x+a.y)*a.z);
    }
    float field(float2 uv, float2 cells) {
        float2 p = frac(uv)*cells, f = frac(p), a = floor(p);
        float2 b = fmod(a+1.,cells);
        f = f*f*(3.-2.*f);
        return lerp(lerp(random(a),random(float2(b.x,a.y)),f.x),
                    lerp(random(float2(a.x,b.y)),random(b),f.x),f.y);
    }
};
Film film;
float2 p = Sheet;
float glow = film.field(p,float2(12,7));
float grain = film.field(p,float2(122,105));
float plate = .5;
float light = 0.;
for (int i=0; i<3; i++) {
    float scale = 16.*exp2(float(i));
    float lane = p.x*scale;
    float id = floor(lane);
    float phase = film.random(float2(id,scale+3.));
    float weight = film.random(float2(id,scale+7.));
    float height = film.field(p+phase,float2(8.,5.+i*5.));
    float x = (frac(lane)-.2-.6*phase)*1024./scale + (grain-.5)*.52;
    float seam = exp2(-abs(x)*1.56)+.33*exp2(-abs(x+2.8)*1.3);
    float band = smoothstep(-1.,.4,x)*exp2(-abs(x)*.14);
    plate += (weight-.5)*band*(.57+height);
    light += (seam+.17*band)*smoothstep(.32,.9,weight)*(.13+1.65*height*height);
}
float2 cut = float2(p.x-p.y,p.y);
float body = film.field(cut,float2(13.,11.));
float fracture = film.field(cut,float2(46.,64.));
float sliver = film.field(float2(p.x,p.y+p.x),float2(63.,163.));
float shard = smoothstep(.53,.92,fracture)*smoothstep(.58,.96,sliver);
return saturate(float3(plate+.14*(glow-.5), light,
    .22*grain + .26*fracture + .33*body + .16*glow + shard));
""")
assert lib.connect_material_expressions(uv, '', node, 'Sheet')
assert lib.connect_material_property(node, '', u.MaterialProperty.MP_EMISSIVE_COLOR)
errors = list(lib.recompile_material(mat))
assert not errors, errors
assets.save_loaded_asset(mat, False)
await asyncio.sleep(.6)
rt = u.RenderingLibrary.create_render_target2d(world, 1024, 1024, u.TextureRenderTargetFormat.RTF_RGBA8)
path = os.path.abspath(os.path.join(u.Paths.convert_relative_path_to_full(u.Paths.project_dir()),
                                   '../../src/terrain/vault-optics.png'))
try:
    rt.set_editor_property('target_gamma', 1.)
    u.RenderingLibrary.draw_material_to_render_target(world, rt, mat)
    await asyncio.sleep(.18)
    options = u.ImageWriteOptions()
    options.set_editor_property('async_', False)
    options.set_editor_property('format', u.DesiredImageFormat.PNG)
    options.set_editor_property('overwrite_file', True)
    u.ImageWriteBlueprintLibrary.export_to_disk(rt, path, options)
finally:
    u.RenderingLibrary.release_render_target2d(rt)
[mat, path]
