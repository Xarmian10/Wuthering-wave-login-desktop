"""Trace the calibrated eye through each hanging prism and bake its interior."""
import asyncio
import json
import os
import unreal as u

world = u.get_editor_subsystem(u.UnrealEditorSubsystem).get_editor_world()
assert world.get_name() == 'Xuanfang'
root = os.path.abspath(os.path.join(u.Paths.convert_relative_path_to_full(u.Paths.project_dir()), '../..'))
with open(os.path.join(root, '.cache/backdrops/vault-rays.json'), encoding='utf8') as data:
    layout = json.load(data)
lib = u.MaterialEditingLibrary
assets = u.EditorAssetLibrary
folder, name = '/Game/Valley/Materials', 'M_VaultInterior'
if assets.does_asset_exist(folder+'/'+name):
    mat = assets.load_asset(folder+'/'+name)
    lib.delete_all_material_expressions(mat)
else:
    mat = u.AssetToolsHelpers.get_asset_tools().create_asset(name, folder, u.Material, u.MaterialFactoryNew())
mat.set_editor_property('shading_model', u.MaterialShadingModel.MSM_UNLIT)
custom = lib.create_material_expression(mat, u.MaterialExpressionCustom, -420, 0)
params = ['corner', 'across', 'inward', 'up']
preview = min(layout['tiles'], key=lambda item: (item['rect'][1], item['rect'][0]))
nodes = [lib.create_material_expression(mat, u.MaterialExpressionTextureCoordinate, -850, -380)]
for index, pin in enumerate(params+['seed']):
    cls = u.MaterialExpressionScalarParameter if pin == 'seed' else u.MaterialExpressionVectorParameter
    node = lib.create_material_expression(mat, cls, -850, index*205-230)
    node.set_editor_property('parameter_name', pin)
    node.set_editor_property('default_value', preview[pin] if pin == 'seed' else u.LinearColor(*preview[pin], 1.))
    nodes.append(node)
inputs = []
for pin in ['Plate']+params+['seed']:
    slot = u.CustomInput()
    slot.set_editor_property('input_name', pin)
    inputs.append(slot)
custom.set_editor_property('inputs', inputs)
custom.set_editor_property('output_type', u.CustomMaterialOutputType.CMOT_FLOAT3)
custom.set_editor_property('description', 'Prism | path length, internal glints, facet transmission')
custom.set_editor_property('code', """
struct Prism {
    float noise(float2 p) {
        float3 a=frac(p.xyx*float3(.1099,.1737,.1371));
        a+=dot(a,a.yzx+19.7);
        return frac((a.x+a.y)*a.z);
    }
    float field(float2 p) {
        float2 b=floor(p),f=frac(p);
        f=f*f*(3.-2.*f);
        return lerp(lerp(noise(b),noise(b+float2(1,0)),f.x),
                    lerp(noise(b+float2(0,1)),noise(b+1.),f.x),f.y);
    }
    // Distances along a unit ray to the next face of an oblique box.
    float3 distances(float3 at, float3 ray, float3 du, float3 dv, float3 dh) {
        float3 rate=float3(dot(du,ray),dot(dv,ray),dot(dh,ray));
        return lerp(at,1.-at,step(0.,rate))/max(abs(rate),.000001);
    }
    float minimum(float3 a) {return min(a.x,min(a.y,a.z));}
};
Prism glass;
float2 uv=clamp(Plate,.0001,.9999);
float3 U=across.xyz,V=inward.xyz,H=up.xyz;
float3 entry=corner.xyz+U*uv.x+V*uv.y;
float det=dot(U,cross(V,H));
float3 du=cross(V,H)/det,dv=cross(H,U)/det,dh=cross(U,V)/det;
float3 normal=normalize(dh);
float3 incident=normalize(entry);
float3 ray=refract(incident,-normal,1./1.49);
float3 at=float3(uv,0.);
float3 dist=glass.distances(at,ray,du,dv,dh);
float t=glass.minimum(dist);
float3 face=normalize(t==dist.x?du:(t==dist.y?dv:dh));
float3 internal=reflect(ray,face);
float3 hit=at+t*float3(dot(du,ray),dot(dv,ray),dot(dh,ray));
float second=glass.minimum(glass.distances(saturate(hit),internal,du,dv,dh));
float width=length(U);
float path=t/width;
float echo=exp(-.75*path)*saturate(1.-abs(dot(ray,face))*.65);
float3 tip=entry+ray*t;
float3 bounce=tip+internal*second;
float2 offsets=float2(seed*39.,seed*123.);
float energy=0.,shade=0.;
// Oblique inclusions inside the volume. Sample the incident and reflected
// legs separately so reflected veins kink where they meet a side wall.
[unroll] for(int i=0;i<4;i++){
    float3 P=i==3?lerp(tip,bounce,.44):lerp(entry,tip,.09+i*.34);
    float2 a=float2(P.x+.16*P.y,-P.z+.21*P.y)/width;
    float2 b=a*(3.4+i*1.65)+offsets+i*8.3;
    float drift=glass.field(b);
    float2 grain=float2(b.x-b.y*.52,b.y)*float2(3.,5.);
    float dust=glass.field(grain);
    float lane=b.x*1.6+.077*drift;
    float id=floor(lane);
    float w=glass.noise(float2(id+5.,i+seed));
    float s=frac(lane)-.18-.62*w;
    float edge=exp2(-abs(s)*116.)+.27*exp2(-abs(s+.058)*94.);
    float lamella=step(0.,s)*exp2(-abs(s)*6.);
    float patchy=smoothstep(.34,.79,drift+.41*(dust-.5));
    float broken=abs(frac((b.y-b.x*(.29+.36*w))*1.68+drift*.43)-.5);
    float fragments=glass.field(grain*float2(2.4,3.9)+id);
    float splinter=exp2(-broken*21.)*smoothstep(.46,.81,dust)*patchy*
                    smoothstep(.32,.75,fragments);
    float gain=i==3?echo:.91-.19*i;
    energy+=gain*(edge*(.07+.86*patchy)*w+1.26*splinter);
    shade+=gain*((drift-.5)*.28+(dust-.5)*.11+lamella*(w-.53)*.61);
}
float2 axis=float2(tip.x+tip.y*.16,-tip.z)/width;
float birth=glass.field(axis*6.1+offsets);
float joint=min(abs(dist.x-t)+abs(dist.y-t),min(abs(dist.x-t)+abs(dist.z-t),
                abs(dist.y-t)+abs(dist.z-t)))/width;
float seam=exp2(-joint*97.)*(.32+.78*birth);
float band=exp2(-joint*8.);
float transmitted=exp(-.96*path)*(.66+.54*birth);
float body=.45+shade+.17*band+.14*(hit.z-.5)+.21*(birth-.5);
return saturate(float3(transmitted,energy+.41*seam,body));
""")
for node, pin in zip(nodes, ['Plate']+params+['seed']):
    assert lib.connect_material_expressions(node, '', custom, pin), pin
assert lib.connect_material_property(custom, '', u.MaterialProperty.MP_EMISSIVE_COLOR)
errors = list(lib.recompile_material(mat))
assert not errors, errors
assets.save_loaded_asset(mat, False)
await asyncio.sleep(.35)
size = layout['size']
rt = u.RenderingLibrary.create_render_target2d(world, size, size, u.TextureRenderTargetFormat.RTF_RGBA8)
v = u.Vector2D
try:
    rt.set_editor_property('target_gamma', 1.)
    for start in range(0, len(layout['tiles']), 32):
        batch = []
        for item in layout['tiles'][start:start+32]:
            brush = u.MaterialLibrary.create_dynamic_material_instance(world, mat)
            for pin in params:
                brush.set_vector_parameter_value(pin, u.LinearColor(*item[pin], 1.))
            brush.set_scalar_parameter_value('seed', item['seed'])
            batch.append((brush, item['rect']))
        canvas, _, context = u.RenderingLibrary.begin_draw_canvas_to_render_target(world, rt)
        try:
            for brush, (x,y,w,h) in batch:
                canvas.draw_material(brush, v(x-3,y-3), v(w+6,h+6), v(-3/w,-3/h), v(1+6/w,1+6/h))
        finally:
            u.RenderingLibrary.end_draw_canvas_to_render_target(world, context)
        await asyncio.sleep(0)
    opts = u.ImageWriteOptions()
    opts.set_editor_property('async_', False)
    opts.set_editor_property('format', u.DesiredImageFormat.PNG)
    opts.set_editor_property('overwrite_file', True)
    path = os.path.join(root, 'src/terrain/vault-interior.png')
    u.ImageWriteBlueprintLibrary.export_to_disk(rt, path, opts)
finally:
    u.RenderingLibrary.release_render_target2d(rt)
[mat, len(layout['tiles']), path, errors]
