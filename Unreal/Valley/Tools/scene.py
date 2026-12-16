import unreal as u
import math
import asyncio
v=u.Vector
r=u.Rotator
actors=u.get_editor_subsystem(u.EditorActorSubsystem)
levels=u.get_editor_subsystem(u.LevelEditorSubsystem)
editor=u.get_editor_subsystem(u.UnrealEditorSubsystem)
assets=u.EditorAssetLibrary
stage=globals().get('valley_name','Lahai')
level='/Game/Valley/'+stage
if stage!='Lahai' and not editor.get_editor_world().get_path_name().startswith(level+'.'):
    assert not u.EditorLoadingAndSavingUtils.get_dirty_map_packages(), 'Save the open level first.'
    assert levels.load_level(level) if assets.does_asset_exist(level) else levels.new_level(level)
world=editor.get_editor_world()
assert world.get_path_name().startswith(level+'.')
eye=v(0,-500,71)
rot=r(pitch=math.degrees(.258 if stage=='Rinascita' else .261),yaw=-90,roll=0)
fov=math.degrees(2*math.atan(math.tan(math.radians(79/2))*16/9))
folder='/Game/Valley/'
existing={a.get_actor_label():a for a in actors.get_all_level_actors()}
def place(cls,name,loc,rotation=r()):
    label='Valley | '+name
    a=existing.get(label)
    if a is None:
        a=actors.spawn_actor_from_class(cls,loc,rotation)
        a.set_actor_label(label)
    else:
        a.set_actor_location(loc,False,True)
        a.set_actor_rotation(rotation,False)
    return a

def surface(name,mesh,material,scale,loc=v(0,0,0),shadow=True):
    a=place(u.StaticMeshActor,name,loc)
    c=a.get_component_by_class(u.StaticMeshComponent)
    c.set_static_mesh(assets.load_asset(mesh))
    c.set_material(0,assets.load_asset(folder+'Materials/M_'+material))
    c.set_editor_property('cast_shadow',shadow)
    a.set_actor_scale3d(scale)
    return c

prefix=stage if assets.does_asset_exist(folder+'Materials/M_'+stage+'Ridges') else ''
for name in ['Divide','Buttress','Spurs','Snowfield','Basin']:
    material=prefix+('SnowShelf' if name=='Basin' else 'Ridges')
    surface(name,folder+'Meshes/valley/StaticMeshes/'+name,material,v(1,1,1))
    await asyncio.sleep(0)
if stage=='Lahai':
    surface('Debris',folder+'Meshes/Debris/StaticMeshes/Debris','Debris',v(1,1,1),shadow=False)
    surface('Daylight sky','/Engine/BasicShapes/Sphere','Firmament',v(1800,1800,1800),eye,False)
else:
    parts=['Firmament','Causeway','Vault','Halos','Terraces'] if stage=='Xuanfang' else ['Nebula','Vortex','AuroraFar','AuroraNear']
    for order,key in enumerate(parts):
        mesh=folder+'Meshes/'+stage+'/StaticMeshes/'+key
        c=surface(key,mesh,stage+key,v(1,1,1),shadow=False)
        c.set_editor_property('translucency_sort_priority',order)
lake='GlacialLake' if stage=='Lahai' else stage+'Lake'
if assets.does_asset_exist(folder+'Materials/M_'+lake):
    water=surface('Lake','/Engine/BasicShapes/Plane',lake,v(460,460,1),v(0,0,0),False)
    water.set_editor_property('translucency_sort_priority',20)
sun=place(u.DirectionalLight,'Eastern sunlight',v(0,-500,2800),r(pitch=-37,yaw=-18.435,roll=0))
light=sun.get_component_by_class(u.DirectionalLightComponent)
light.set_mobility(u.ComponentMobility.MOVABLE)
light.set_intensity({'Lahai':3.6,'Rinascita':1.25,'Xuanfang':.19}[stage])
light.set_light_color(u.LinearColor(.37,.58,1.,1) if stage=='Xuanfang' else u.LinearColor(1,.965,.89,1))
light.set_editor_property('dynamic_shadow_distance_movable_light',32000)
cam=place(u.CameraActor,stage+' 16x9',eye,rot)
cam.set_editor_property('auto_activate_for_player',u.AutoReceiveInput.PLAYER0)
post=place(u.PostProcessVolume,'Daylight color',v(0,0,0))
post.set_editor_property('unbound',True)
grading=post.get_editor_property('settings')
for name,value in [('auto_exposure_bias',0.),('tone_curve_amount',.08),('expand_gamut',0.),('bloom_intensity',.14)]:
    grading.set_editor_property('override_'+name,True)
    grading.set_editor_property(name,value)
post.set_editor_property('settings',grading)
lens=cam.get_component_by_class(u.CameraComponent)
lens.set_field_of_view(fov)
lens.set_aspect_ratio(16/9)
editor.set_level_viewport_camera_info(eye,rot)
levels.save_current_level()
[world.get_path_name(),fov,[a.get_actor_label() for a in actors.get_all_level_actors()]]
