"""Create the sky materials after importing Xuanfang.glb and Rinascita.glb."""
import os
import asyncio
import unreal as u

root='/Game/Valley/'
art=os.path.join(u.Paths.convert_relative_path_to_full(u.Paths.project_dir()),'SourceArt')
assets=u.EditorAssetLibrary
tools=u.AssetToolsHelpers.get_asset_tools()
editor=u.get_editor_subsystem(u.StaticMeshEditorSubsystem)
lib=u.MaterialEditingLibrary
mp=u.MaterialProperty
results={}

def texture(name):
    path=root+'Textures/T_'+name
    if not assets.does_asset_exist(path):
        task=u.AssetImportTask()
        task.filename=os.path.join(art,name+'.png')
        task.destination_path=root+'Textures'
        task.destination_name='T_'+name
        task.automated=True
        task.factory=u.TextureFactory()
        task.save=True
        tools.import_asset_tasks([task])
    tex=assets.load_asset(path)
    assert tex,path
    tex.set_editor_property('srgb',True)
    tex.set_editor_property('compression_settings',u.TextureCompressionSettings.TC_BC7)
    for axis in ('address_x','address_y'):
        tex.set_editor_property(axis,u.TextureAddress.TA_CLAMP)
    assets.save_loaded_asset(tex)
    return tex

def material(name,blend):
    path=root+'Materials/M_'+name
    if assets.does_asset_exist(path):
        mat=assets.load_asset(path)
        lib.delete_all_material_expressions(mat)
    else:
        mat=tools.create_asset('M_'+name,root+'Materials',u.Material,u.MaterialFactoryNew())
    mat.set_editor_property('blend_mode',blend)
    mat.set_editor_property('shading_model',u.MaterialShadingModel.MSM_UNLIT)
    return mat

def finish(mat):
    results[mat.get_name()]=list(lib.recompile_material(mat))
    assets.save_loaded_asset(mat,False)

bm=u.BlendMode
for stage,parts in [('Xuanfang',['Firmament','Causeway','Vault','Halos','Terraces']),
                    ('Rinascita',['Nebula','Vortex','AuroraFar','AuroraNear'])]:
    for key in parts:
        mesh=assets.load_asset(root+'Meshes/'+stage+'/StaticMeshes/'+key)
        options=editor.get_nanite_settings(mesh)
        if options.get_editor_property('enabled'):
            options.set_editor_property('enabled',False)
            editor.set_nanite_settings(mesh,options,True)
            assets.save_loaded_asset(mesh)
        if key=='Vault' and assets.does_asset_exist(root+'Materials/M_XuanfangVault'):
            # The live vault graph is maintained by vault_light.py.
            continue
        blend=(bm.BLEND_OPAQUE if key in ('Firmament','Nebula') else bm.BLEND_ADDITIVE
               if key in ('AuroraFar','AuroraNear','Halos') else bm.BLEND_TRANSLUCENT)
        tex=texture(stage+key)
        mat=material(stage+key,blend)
        mat.set_editor_property('two_sided',key in ('Firmament','Halos'))
        sample=lib.create_material_expression(mat,u.MaterialExpressionTextureSample,-550,40)
        sample.set_editor_property('texture',tex)
        assert lib.connect_material_property(sample,'RGB',mp.MP_EMISSIVE_COLOR)
        if blend!=bm.BLEND_OPAQUE:
            assert lib.connect_material_property(sample,'A',mp.MP_OPACITY)
        finish(mat)
        await asyncio.sleep(.12)
results
