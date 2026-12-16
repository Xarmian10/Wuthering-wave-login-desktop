import unreal as u
import asyncio
import os
world=u.get_editor_subsystem(u.UnrealEditorSubsystem).get_editor_world()
actors=u.get_editor_subsystem(u.EditorActorSubsystem)
stage=world.get_name()
assert stage in ('Lahai','Xuanfang','Rinascita') and stage==globals().get('valley_name',stage)
camera=next(a for a in actors.get_all_level_actors() if a.get_actor_label()=='Valley | '+stage+' 16x9')
clean=not u.EditorLoadingAndSavingUtils.get_dirty_map_packages()
lens=camera.get_component_by_class(u.CameraComponent)
mirror=globals().get('mirror',False)
width=2048 if mirror else 3840
eye=camera.get_actor_location()
if mirror:
    eye.z=-eye.z
folder=os.path.abspath(os.path.join(u.Paths.convert_relative_path_to_full(u.Paths.project_dir()),'SourceArt' if mirror else '../../outputs'))
os.makedirs(folder,exist_ok=True)
filename=('' if stage=='Lahai' else stage)+'LakeMirror.png' if mirror else ('Valley' if stage=='Lahai' else stage)+'-UE5.png'
rt=u.RenderingLibrary.create_render_target2d(world,16,16,u.TextureRenderTargetFormat.RTF_RGBA8)
rt.set_editor_property('target_gamma',2.2)
# UE clamps the dimensions during editor property changes. Allocate the final size last.
u.RenderingLibrary.resize_render_target2d(rt,width,width*9//16)
actor=actors.spawn_actor_from_class(u.SceneCapture2D,eye,camera.get_actor_rotation(),True)
try:
    c=actor.get_component_by_class(u.SceneCaptureComponent2D)
    c.set_editor_property('capture_every_frame',False)
    c.set_editor_property('capture_on_movement',False)
    c.set_editor_property('always_persist_rendering_state',True)
    c.set_editor_property('fov_angle',lens.get_editor_property('field_of_view'))
    c.set_editor_property('capture_source',u.SceneCaptureSource.SCS_FINAL_COLOR_LDR)
    c.set_editor_property('texture_target',rt)
    if mirror:
        # The reflected eye is under the lake bed. Capture the mountains
        # and debris above the waterline without intersecting the shelf.
        for item in actors.get_all_level_actors():
            if item.get_actor_label() in ('Valley | Lake','Valley | Basin'):
                c.hide_actor_components(item)
    for i in range(10):
        c.capture_scene()
        await asyncio.sleep(.15)
    options=u.ImageWriteOptions()
    options.set_editor_property('async_',False)
    options.set_editor_property('format',u.DesiredImageFormat.PNG)
    options.set_editor_property('overwrite_file',True)
    u.ImageWriteBlueprintLibrary.export_to_disk(rt,os.path.join(folder,filename),options)
finally:
    actors.destroy_actor(actor)
    u.RenderingLibrary.release_render_target2d(rt)
    # Removing a temporary camera marks the map dirty, even on a fresh launch.
    if clean and u.EditorLoadingAndSavingUtils.get_dirty_map_packages():
        u.get_editor_subsystem(u.LevelEditorSubsystem).save_current_level()
[folder,filename,width]
