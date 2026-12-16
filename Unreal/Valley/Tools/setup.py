import unreal as u
assets=u.EditorAssetLibrary
levels=u.get_editor_subsystem(u.LevelEditorSubsystem)
path='/Game/Valley/Lahai'
if not assets.does_asset_exist(path):
    assert levels.new_level(path)
else:
    assert levels.load_level(path)
stats={}
for name in ['Basin','Divide','Buttress','Spurs','Snowfield','Debris']:
    source='Debris' if name=='Debris' else 'valley'
    mesh=assets.load_asset('/Game/Valley/Meshes/'+source+'/StaticMeshes/'+name)
    editor=u.get_editor_subsystem(u.StaticMeshEditorSubsystem)
    options=editor.get_nanite_settings(mesh)
    if options.get_editor_property('enabled'):
        options.set_editor_property('enabled',False)
        editor.set_nanite_settings(mesh,options,True)
        assets.save_loaded_asset(mesh)
    stats[name]=mesh.get_num_triangles(0)
    await asyncio.sleep(0)
for name in ['relief','strata','basin','drift']:
    tex=assets.load_asset('/Game/Valley/Textures/T_'+name)
    tex.set_editor_property('srgb',False)
    tex.set_editor_property('compression_settings',u.TextureCompressionSettings.TC_VECTOR_DISPLACEMENTMAP if name=='basin' else u.TextureCompressionSettings.TC_BC7)
    if name in ('relief','basin'):
        tex.set_editor_property('address_x',u.TextureAddress.TA_CLAMP)
        tex.set_editor_property('address_y',u.TextureAddress.TA_CLAMP)
    assets.save_loaded_asset(tex)
    await asyncio.sleep(0)
stats

