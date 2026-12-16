import unreal as u
import asyncio
import math

stage=globals().get('valley_name','Lahai')
prefix='' if stage=='Lahai' else stage

lib=u.MaterialEditingLibrary
assets=u.EditorAssetLibrary
mp=u.MaterialProperty
root='/Game/Valley'
log={}
def prop(obj,**options):
    for key,value in options.items():
        obj.set_editor_property(key,value)
    return obj

def make(name,lit=False,water=False):
    global mat
    path=root+'/Materials'
    if assets.does_asset_exist(path+'/'+name):
        mat=assets.load_asset(path+'/'+name)
        lib.delete_all_material_expressions(mat)
    else:
        mat=u.AssetToolsHelpers.get_asset_tools().create_asset(name,path,u.Material,u.MaterialFactoryNew())
    if water:
        prop(mat,blend_mode=u.BlendMode.BLEND_TRANSLUCENT)
    prop(mat,two_sided=True,shading_model=u.MaterialShadingModel.MSM_DEFAULT_LIT if lit else u.MaterialShadingModel.MSM_UNLIT)

def expr(cls,x,y,**opts):
    return prop(lib.create_material_expression(mat,cls,x,y),**opts)

def link(src,dest,key):
    assert lib.connect_material_expressions(src,'',dest,key),key

def output(node,slot):
    assert lib.connect_material_property(node,'',slot),str(slot)

def custom(label,code,ins,scalar=False,y=0):
    node=expr(u.MaterialExpressionCustom,-510,y,description=label,code=code,output_type=u.CustomMaterialOutputType.CMOT_FLOAT1 if scalar else u.CustomMaterialOutputType.CMOT_FLOAT3)
    prop(node,inputs=[prop(u.CustomInput(),input_name=k) for k in ins])
    for k,v in ins.items():
        link(v,node,k)
    return node

def texture(name,y):
    mode=u.MaterialSamplerType
    color=name=='OrbitalSky' or name.endswith('LakeMirror')
    return expr(u.MaterialExpressionTextureObject,-1024,y,texture=assets.load_asset(root+'/Textures/T_'+name),sampler_type=mode.SAMPLERTYPE_COLOR if color else mode.SAMPLERTYPE_LINEAR_COLOR)

def finish():
    log[mat.get_name()]=list(lib.recompile_material(mat))
    assets.save_loaded_asset(mat,False)

def snow_light(base,neutral):
    output(base,mp.MP_BASE_COLOR)
    fill=expr(u.MaterialExpressionMultiply,-220,200)
    link(base,fill,'A')
    link(expr(u.MaterialExpressionConstant3Vector,-508,420,constant=u.LinearColor(.34,.34,.34,1) if neutral else u.LinearColor(.28,.43,.64,1)),fill,'B')
    output(fill,mp.MP_EMISSIVE_COLOR)
    output(expr(u.MaterialExpressionConstant,-210,490,r=.87),mp.MP_ROUGHNESS)
    finish()

projection="""
float3 F = float3(0,-{c},{s});
float3 Up = float3(0,{s},{c});
float den = max(.05,dot(ray,F));
float2 suv = .5+float2(ray.x,-dot(ray,Up))*float2(.34118,.60655)/den;
""".format(c=math.cos(.258 if stage=='Rinascita' else .261),s=math.sin(.258 if stage=='Rinascita' else .261))
if stage=='Lahai':
    make('M_Firmament')
    sky=custom('Lahai daylight | original sky pass','float3 ray=-Eye;'+projection+"""
    return Texture2DSampleLevel(Backdrop,BackdropSampler,saturate(suv),0).rgb * 1.12;
    """,{'Eye':expr(u.MaterialExpressionCameraVectorWS,-1000,0),'Backdrop':texture('OrbitalSky',200)})
    output(sky,mp.MP_EMISSIVE_COLOR)
    finish()
    await asyncio.sleep(0)

    make('M_Debris')
    debris=custom('Fractured ice | sun, rim and orbit tint',"""
    float3 N=normalize(SurfaceN);
    float3 face=normalize(cross(ddx(Point),ddy(Point)));
    N=normalize(N+.36*face*sign(dot(face,N)));
    float3 p=(Point-float3(0,-500,71))*.00093;
    float3 v=float3(p.x,dot(p,float3(0,.258047,.966132)),dot(p,float3(0,.966132,-.258047)));
    float2 uv=float2(v.x-.68*v.z+.16*v.y,v.y+.44*v.x+.63*v.z);
    float3 flake=Texture2DSample(Stone,StoneSampler,uv*.17).rgb-.5;
    float3 grain=Texture2DSample(Stone,StoneSampler,uv*.61).rgb-.5;
    float3 L=normalize(float3(-.88,-.065,.493));
    float diffuse=saturate(dot(N,L)+.51*flake.x+.37*grain.y);
    float rim=pow(1.-saturate(dot(N,Eye)),3.);
    float3 base=float3(.266,.426,.59)*(1.+.45*flake.y+.24*grain.b);
    base+=float3(.63,.67,.72)*(pow(diffuse,1.8)*(.87+.5*grain.x)+.25*rim*diffuse);
    float3 ice=lerp(base,float3(.94,1.,1.),Coords.x*(.27+.66*diffuse));
    return pow(saturate(ice),2.2);
    """,{'Coords':expr(u.MaterialExpressionTextureCoordinate,-1050,0),'SurfaceN':expr(u.MaterialExpressionPixelNormalWS,-1050,180),'Point':expr(u.MaterialExpressionWorldPosition,-1050,380),'Eye':expr(u.MaterialExpressionCameraVectorWS,-1050,560),'Stone':texture('strata',740)})
    output(debris,mp.MP_EMISSIVE_COLOR)
    finish()
    await asyncio.sleep(0)

# Use the same relief and normals in the beauty pass and the neutral light passes.
def terrain_material(basin,neutral):
    name='SnowShelf' if basin else 'Ridges'
    make(('M_Bake' if neutral else 'M_'+prefix)+name,True)
    point=expr(u.MaterialExpressionWorldPosition,-1350,180)
    inputs={'Coords':expr(u.MaterialExpressionTextureCoordinate,-1340,0),'Point':point,
            'Basin' if basin else 'Relief':texture('basin' if basin else 'relief',380),'Stone':texture('strata',680)}
    source=shelf_source if basin else ridge_source
    if basin:
        inputs['Drift']=texture('drift',980)
    properties=custom('Height in cm, sky visibility and curvature',source+'return float3(heightCm,visibility,curvature);',inputs,y=-460)
    normal_inputs={'Field':properties,'Point':point}
    grain=''
    if basin:
        normal_inputs['Crystal']=custom('Snow grain slopes',source+"""
float2 grain=(snow.rg+.69*powder.rg)*smoothstep(.002,.026,p.z);
return float3(grain.x,grain.y,0.)*.39*(1.-.53*shelf);
""",inputs,y=-1050)
        grain='slope+=Crystal;'
    normal=custom('Surface gradient | world scale',"""
float3 N=Parameters.TangentToWorld[2];
float3 dx=ddx(Point),dy=ddy(Point);
float3 u=cross(dy,N),v=cross(N,dx);
float det=dot(dx,u);
float3 slope=(ddx(Field.x)*u+ddy(Field.x)*v)*sign(det)/max(.00001,abs(det));
slope*=rsqrt(1.+dot(slope,slope)*3.);
"""+grain+"""
return normalize(mul(Parameters.TangentToWorld,N-slope));
""",normal_inputs,y=-800)
    output(normal,mp.MP_NORMAL)
    output(custom('Sky access','return Field.y;',{'Field':properties},True,-300),mp.MP_AMBIENT_OCCLUSION)
    if neutral:
        base=custom('Neutral snow | occlusion and lip highlights',"""
return float3(.54,.54,.54)*Field.y*(1.+.34*Field.z);
""",{'Field':properties})
    else:
        if stage=='Xuanfang':
            source+="""
float3 fromEye=Point*.01-float3(0,-5,.71);
float2 aCity=fromEye.xz/max(1.,-fromEye.y);
float2 offsetCity=(aCity-float2(0,.192))*float2(3.4,7.);
float cityFill=exp(-dot(offsetCity,offsetCity));
albedo*=float3(.060,.072,.111)+cityFill*float3(.27,.32,.46);
"""
        elif stage=='Rinascita':
            source+='albedo*=float3(.81,.78,.62);'
        base=custom(name,source+'return albedo*(1.+.28*curvature);',inputs)
    snow_light(base,neutral)

ridge_source="""
float3 atlas=Texture2DSample(Relief,ReliefSampler,Coords).rgb;
float3 p=Point*.01;
float2 stoneUV=float2(p.x-.27*p.y,p.z+.23*p.y)*float2(.023,.039);
float3 rock=Texture2DSample(Stone,StoneSampler,stoneUV).rgb-.5;
float3 fine=Texture2DSample(Stone,StoneSampler,stoneUV*4.21).rgb-.5;
float cover=smoothstep(.19,.79,atlas.r+.18*rock.x+.13*fine.x);
float shade=dot(atlas.gb-.5,float2(.84,.63));
float3 basalt=float3(.079,.138,.20)*max(.33,1.+shade+rock.x+.7*rock.y+.4*fine.y);
float3 snow=float3(.65,.77,.83)*max(.25,.86+shade+.22*rock.b+.18*fine.b);
float mist=smoothstep(36.,250.,length(p.xy));
float2 view=p.xy-float2(0,-5);
float valley=exp(-9.*pow(abs(view.x)/max(1.,length(view)),2.));
float foot=1.-smoothstep(.01,.22,p.z/max(1.,length(view)));
float side=smoothstep(-.33,.54,normalize(view).x);
float3 lit=lerp(basalt,snow,cover)*lerp(.85,1.16,side);
lit+=float3(.026,.057,.073)*foot+.12*max(0.,rock.y+.45*fine.x);
float3 albedo=lerp(lit,float3(.44,.76,.94),(.13*mist+.51*valley*foot)*(1.-.48*side));
float2 texel=float2(3./8192.,3./2816.);
float neighbours=Texture2DSample(Relief,ReliefSampler,Coords+float2(texel.x,0)).b+
                 Texture2DSample(Relief,ReliefSampler,Coords-float2(texel.x,0)).b+
                 Texture2DSample(Relief,ReliefSampler,Coords+float2(0,texel.y)).b+
                 Texture2DSample(Relief,ReliefSampler,Coords-float2(0,texel.y)).b;
float curvature=clamp(atlas.b-.25*neighbours,-.45,.45);
float visibility=1.-.31*saturate(.42-atlas.b-curvature);
float heightCm=(atlas.b+.38*atlas.g+.47*rock.x+.32*fine.g)*lerp(6.3,2.5,cover);
"""
shelf_source="""
float3 p=Point*.01;
float2 uv=float2(.5+.59375*p.x/(6.+abs(p.x)),log(max(1.,-5.-p.y))/log(60.));
float3 field=Texture2DSampleLevel(Basin,BasinSampler,(uv*float2(1535,476)+.5)/float2(1536,477),0).rgb;
float2 sweep=float2(p.x,p.y-.17*p.x);
float3 crust=Texture2DSample(Stone,StoneSampler,sweep*float2(.112,.26)).rgb-.5;
float3 chips=Texture2DSample(Stone,StoneSampler,sweep*float2(.44,.79)).rgb-.5;
float3 wind=Texture2DSample(Stone,StoneSampler,sweep*float2(.022,.042)).rgb-.5;
float3 ray=p-float3(0,-5,.71);
float dist=max(.2,dot(ray,float3(0,-.966132,.258047)));
float2 a=float2(ray.x,-dot(ray,float3(0,.258047,.966132)))*546.0/dist-float2(0,250);
float2 fold=float2(a.x,a.y-.042*a.x+.00007*a.x*a.x);
float west=1.-smoothstep(-1.5,0.,p.x);
float shelf=west*(1.-smoothstep(14.6,17.,-p.y));
fold=lerp(fold,float2(.43*a.x,a.y+.19*a.x+6.*wind.b),west);
float2 snowUV=fold*float2(1.64,2.15)/float2(2048,1024);
float2 powderUV=mul(float2x2(2.18,.88,-.88,2.18),a)/float2(2048,1024);
float3 snow=Texture2DSample(Drift,DriftSampler,snowUV).rgb-.5;
float3 powder=Texture2DSample(Drift,DriftSampler,powderUV).rgb-.5;
float ice=snow.b+.52*powder.b+.54*wind.b+.21*wind.x;
float rock=smoothstep(.39,.85,Coords.x+.35*crust.x-.33*step(0.,p.x))*smoothstep(.025,.105,p.z);
float2 fracture=float2(1.56*a.x+.52*a.y,.83*a.y)*float2(1.31,2.1);
float2 facet=Texture2DSample(Stone,StoneSampler,(fracture+float2(430,270))/float2(2048,1024)).rg-.5;
float cutIce=Coords.x+.19*facet.x+.12*ice+.56*powder.b+.19*crust.x;
rock=lerp(rock,smoothstep(.31,.99,cutIce)*smoothstep(.023,.09,p.z),shelf);
float windCut=dot(snow.rg+.69*powder.rg,float2(.42,-.91));
float3 frost=lerp(float3(.72,.81,.84),float3(.67,.84,.93),shelf);
float3 stone=lerp(float3(.081,.15,.26),float3(.081,.196,.302),shelf);
float3 dry=lerp(frost*(.94+(.40*ice+.31*windCut)*(1.-.28*shelf)),stone*(.97+.63*lerp(crust.y,facet.y,shelf)),rock);
dry*=1.-(.54*field.g+.22*smoothstep(.41,.86,field.b))*(1.-.52*shelf);
dry*=lerp(.98,.76,smoothstep(9.,18.,-p.y));
float3 bed=float3(.034,.068,.107)*max(.18,.81+wind.y+crust.x+.74*crust.y+.53*chips.y);
float3 wet=lerp(bed,float3(.27,.42,.56)*(.88+.24*ice),smoothstep(-.019,.012,p.z+.009*ice));
float3 albedo=lerp(wet,dry,smoothstep(.003,.039,p.z+.014*ice));
float elevation=field.r*2.-1.;
float visibility=1.-.56*field.g-.13*smoothstep(.33,.86,field.b);
float curvature=clamp(.58*snow.b+.32*powder.b+.26*wind.b-.23*field.g,-.45,.45);
float heightCm=lerp(.52*wind.x+.16*crust.x+.055*chips.y,
                     .21*wind.b+.059*crust.b+.015*chips.b,smoothstep(-.02,.04,elevation));
"""

for basin in [False,True]:
    for neutral in ([False,True] if stage=='Lahai' else [False]):
        terrain_material(basin,neutral)
        await asyncio.sleep(0)

make('M_'+(prefix or 'Glacial')+'Lake',water=True)
loc=expr(u.MaterialExpressionWorldPosition,-1100,-100)
eye=expr(u.MaterialExpressionCameraVectorWS,-1100,50)
field=texture('basin',300)
ins={'Point':loc,'Eye':eye,'Basin':field}
depth="""
float2 p=Point.xy*.01;
float2 coord=float2(.5+.59375*p.x/(6.+abs(p.x)),log(max(1.,-5.-p.y))/log(60.));
float z=Texture2DSampleLevel(Basin,BasinSampler,(coord*float2(1535,476)+.5)/float2(1536,477),0).r*2.-1.;
float depth=max(0.,-.75*z*abs(z));
float grazing=pow(saturate(1.-Eye.z),3.);
"""
optics={
    'Lahai': 'return lerp(tint,sky,.033+.084*grazing)+float3(.031,.054,.071)*ripple.y;',
    'Xuanfang': 'return lerp(tint*float3(.17,.24,.43),sky,.35+.36*grazing)+float3(.006,.012,.024)*ripple.y;',
    'Rinascita': 'return lerp(tint*float3(1.45,1.48,1.24),sky,.39+.30*grazing)+float3(.043,.083,.094)*ripple.y;'
}
water=custom('Transmitted blue and moving sky highlights',depth+"""
float2 a=Texture2DSample(Stone,StoneSampler,p*float2(.075,.24)+TimeSec*float2(.001,.009)).gb-.5;
float2 b=Texture2DSample(Stone,StoneSampler,p*float2(.145,.56)-TimeSec*float2(.003,.011)).bg-.5;
float2 crossed=mul(float2x2(.31,.57,-.47,.33),p)+TimeSec*float2(.012,-.017);
float2 capillary=Texture2DSample(Stone,StoneSampler,crossed+.018*a).rg-.5;
float2 ripple=.75*a+.55*b+.54*capillary;
float3 ray=reflect(-Eye,normalize(float3(ripple*.092,1)));
"""+projection+"""
// A second capture above the horizon of the mirrored eye supplies
// mountain and debris reflections. Broaden at grazing angles.
suv.y=min(.654,suv.y);
float2 blur=float2(.0015,.004+.009*grazing);
float3 sky=.5*Texture2DSampleLevel(Backdrop,BackdropSampler,saturate(suv),1).rgb;
sky+=.25*Texture2DSampleLevel(Backdrop,BackdropSampler,saturate(suv+blur),1).rgb;
sky+=.25*Texture2DSampleLevel(Backdrop,BackdropSampler,saturate(suv-blur),1).rgb;
float3 tint=lerp(float3(.014,.041,.070),float3(.022,.073,.125),smoothstep(.04,.56,depth));
"""+optics[stage],{**ins,'TimeSec':expr(u.MaterialExpressionTime,-1100,640),'Stone':texture('strata',820),'Backdrop':texture(prefix+'LakeMirror',1120)})
mask=custom('Optical depth',depth+"""float path=depth/max(.33,Eye.z);
float extinction=1.-exp(-2.8*path);
return lerp(.08+.89*extinction+.025*grazing,1.,smoothstep(7.,16.,-p.y));""",ins,True,440)
output(water,mp.MP_EMISSIVE_COLOR)
output(mask,mp.MP_OPACITY)
finish()
log
