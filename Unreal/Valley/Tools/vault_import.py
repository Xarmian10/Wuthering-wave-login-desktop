"""Refresh the editable vault and its atlas layers in the open Xuanfang level."""
import asyncio
import os
import unreal as u

world = u.get_editor_subsystem(u.UnrealEditorSubsystem).get_editor_world()
assert world.get_name() == 'Xuanfang'
assets = u.EditorAssetLibrary
art = u.Paths.convert_relative_path_to_full(u.Paths.project_dir())
results = {}
mirror = globals().get('mirror', False)
clean = not u.EditorLoadingAndSavingUtils.get_dirty_map_packages()
if not mirror:
    manager = u.InterchangeManager.get_interchange_manager_scripted()
    params = u.ImportAssetParameters()
    params.is_automated = True
    params.replace_existing = True
    editor = u.get_editor_subsystem(u.StaticMeshEditorSubsystem)
    for key in ['Vault', 'Halos']:
        obj = assets.load_asset('/Game/Valley/Meshes/Xuanfang/StaticMeshes/'+key)
        assert manager.reimport_asset(obj, params), key
        options = editor.get_nanite_settings(obj)
        if options.get_editor_property('enabled'):
            options.set_editor_property('enabled', False)
            editor.set_nanite_settings(obj, options, True)
        assets.save_loaded_asset(obj, False)
        results[key] = obj.get_num_triangles(0)
        await asyncio.sleep(.15)

for key in (['LakeMirror'] if mirror else ['VaultBody', 'VaultInterior', 'Vault', 'Halos']):
    name = 'Xuanfang'+key
    task = u.AssetImportTask()
    task.filename = os.path.join(art, 'SourceArt', name+'.png')
    task.destination_path = '/Game/Valley/Textures'
    task.destination_name = 'T_'+name
    task.automated = True
    task.save = True
    task.factory = u.TextureFactory()
    task.replace_existing = True
    u.AssetToolsHelpers.get_asset_tools().import_asset_tasks([task])
    tex, = task.get_objects()
    tex.set_editor_property('srgb', True)
    tex.set_editor_property('compression_settings', u.TextureCompressionSettings.TC_BC7)
    for axis in ('address_x', 'address_y'):
        tex.set_editor_property(axis, u.TextureAddress.TA_CLAMP)
    assets.save_loaded_asset(tex, False)
    results[name] = tex
    await asyncio.sleep(.2)
if clean and u.EditorLoadingAndSavingUtils.get_dirty_map_packages():
    assert u.get_editor_subsystem(u.LevelEditorSubsystem).save_current_level()
results
