# Run in the Valley editor through Tools/mcp.mjs. The fixed eye, zero pitch
# and 1.92 horizontal half-span match valleyLight in src/common.js.
import unreal as u
import os
import math
import asyncio

world=u.get_editor_subsystem(u.UnrealEditorSubsystem).get_editor_world()
actors=u.get_editor_subsystem(u.EditorActorSubsystem)
assert world.get_path_name().startswith('/Game/Valley/Lahai.')
levels=u.get_editor_subsystem(u.LevelEditorSubsystem)
assert len(u.EditorLoadingAndSavingUtils.get_dirty_map_packages())==0, 'Save the level before baking.'
objects={a.get_actor_label().removeprefix('Valley | '):a for a in actors.get_all_level_actors()}
eye=objects['Lahai 16x9'].get_actor_location()
sun=objects['Eastern sunlight']
light=sun.get_component_by_class(u.DirectionalLightComponent)
rotation=sun.get_actor_rotation()
intensity=light.get_editor_property('intensity')
folder=os.path.abspath(os.path.join(u.Paths.convert_relative_path_to_full(u.Paths.project_dir()),'../../.cache/ue/light'))
os.makedirs(folder,exist_ok=True)
passes=[('dawn',14,-32,3.2),('day',37,-18.435,3.6),('dusk',12,155,3.45),('night',31,116,2.6)]
original=[]
rt=u.RenderingLibrary.create_render_target2d(world,16,16,u.TextureRenderTargetFormat.RTF_RGBA8)
rt.set_editor_property('target_gamma',2.2)
u.RenderingLibrary.resize_render_target2d(rt,4096,1280)
actor=actors.spawn_actor_from_class(u.SceneCapture2D,eye,u.Rotator(yaw=-90),True)
try:
    c=actor.get_component_by_class(u.SceneCaptureComponent2D)
    c.set_editor_property('capture_every_frame',False)
    c.set_editor_property('capture_on_movement',False)
    c.set_editor_property('always_persist_rendering_state',True)
    c.set_editor_property('fov_angle',math.degrees(2*math.atan(1.92)))
    c.set_editor_property('capture_source',u.SceneCaptureSource.SCS_FINAL_COLOR_LDR)
    c.set_editor_property('texture_target',rt)
    for name in ['Lake','Daylight sky','Debris']:
        c.hide_actor_components(objects[name])
    for name in ['Basin','Snowfield','Divide','Buttress','Spurs']:
        mesh=objects[name].get_component_by_class(u.StaticMeshComponent)
        original.append((mesh,mesh.get_material(0)))
        kind='SnowShelf' if name=='Basin' else 'Ridges'
        neutral=u.EditorAssetLibrary.load_asset('/Game/Valley/Materials/M_Bake'+kind)
        assert neutral, kind
        mesh.set_material(0,neutral)
    options=u.ImageWriteOptions()
    options.set_editor_property('async_',False)
    options.set_editor_property('format',u.DesiredImageFormat.PNG)
    options.set_editor_property('overwrite_file',True)
    for name,elevation,azimuth,power in passes:
        sun.set_actor_rotation(u.Rotator(pitch=-elevation,yaw=azimuth),False)
        light.set_intensity(power)
        c.set_editor_property('camera_cut_this_frame',True)
        for i in range(9):
            c.capture_scene()
            await asyncio.sleep(.09)
        u.ImageWriteBlueprintLibrary.export_to_disk(rt,os.path.join(folder,name+'.png'),options)
finally:
    sun.set_actor_rotation(rotation,False)
    light.set_intensity(intensity)
    for mesh,material in original:
        mesh.set_material(0,material)
    actors.destroy_actor(actor)
    u.RenderingLibrary.release_render_target2d(rt)
    levels.save_current_level()
[folder,passes]
