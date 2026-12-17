import * as T from 'three';
import {shared,shader,smooth,clamp} from './common.js';
import {projection,cameraPitch,verticalFov,cityFocus,cityDepth,focal} from './projection.js';
import {breakers} from './tide.js';
import {terrainWave} from './grid.js';
import {basinField} from './basin.js';

export {cameraPitch,verticalFov};

// Express the city's emitter relative to the fixed eye. The reflection pass
// observes the same lighting even though its camera is below the lake.
const emitter=new T.Vector3((cityFocus[0]-800)/focal,(450-cityFocus[1])/focal,-1)
  .multiplyScalar(cityDepth).applyAxisAngle(new T.Vector3(1,0,0),cameraPitch);

const vertex=`
  attribute float wavePath;
  varying float vPath;
  varying vec2 surface;
  varying vec3 world,norm;
  void main(){
    vPath=wavePath;
    surface=uv;
    world=position;
    norm=normal;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  }`;
const fragment=`
  ${basinField}
  ${breakers}
  ${terrainWave}
  ${projection}
  varying float vPath;
  varying vec2 surface;
  varying vec3 world,norm;
  uniform sampler2D relief,strata,driftMap;
  const vec3 cityEmitter=vec3(${emitter.toArray().map(v=>v.toFixed(5)).join(',')})+vec3(0.,.71,-5.);
  // Material coordinates are fixed to the calibrated valley, including in
  // the reflection. The rock follows the dip. Wind ridges run across it.
  vec3 surfaceDetail(vec2 p,float layer){
    vec2 a=p-vec2(800.,516.);
    float fold=sqrt(a.x*a.x+8100.);
    float dip=(.52-.26*smoothstep(2.,3.,layer))*fold+.053*a.x;
    // Change the orientation between outcrops and keep the fracture scale
    // independent of the broad warping of the UV strips.
    float foldNoise=fb(a*vec2(.014,.036)+layer*2.35)-.49;
    vec2 rock=vec2(a.x-.16*a.y,a.y+dip)*vec2(1.98,2.16);
    rock+=vec2(17.,8.)*foldNoise;
    vec2 snow=vec2(a.x,a.y+.081*a.x+.033*fold+3.1*foldNoise)*vec2(1.52,2.81);
    vec2 texel=1./vec2(textureSize(strata,0));
    vec2 shift=vec2(.21,.37)*layer;
    vec2 rockFields=texture2D(strata,rock*texel+shift).rg;
    float wind=texture2D(strata,snow*texel+shift).b;
    vec2 fine=mat2(3.21,-.57,.57,3.21)*a+vec2(.0,.47*dip);
    vec3 chips=texture2D(strata,fine*texel-shift).rgb;
    vec3 fineRelief=chips-vec3(.51,.49,.5);
    float close=smoothstep(.35,2.5,layer);
    vec3 result=vec3(rockFields,wind)-vec3(.51,.49,.5);
    result+=mix(.42,.78,close)*fineRelief;
    result.b+=.17*close*fineRelief.g;
    return result;
  }
  uniform float tier,crestV;

  // One snow and rock palette across the basin. Direct daylight is warmer
  // than sky fill, and follows the same light direction on both meshes.
  vec3 xuanRock(){
    return dayColors(vec3(.055,.083,.097),vec3(.091,.192,.28),vec3(.138,.108,.164))+lightMix.w*vec3(.037,.052,.092);
  }
  vec3 xuanSnow(){
    return dayColors(vec3(.58,.703,.825),vec3(.645,.839,.97),vec3(.92,.655,.568))+lightMix.w*vec3(.22,.33,.53);
  }
  vec3 xuanSource(){
    return dayColors(vec3(.782,.944,1.),vec3(.74,.935,1.),vec3(1.,.697,.452))+lightMix.w*vec3(.34,.55,.96);
  }
  vec3 xuanSun(vec3 normal,float snow){
    float direct=max(0.,dot(normal,normalize(vec3(-.758,.602,.253))));
    float shadow=smoothstep(.82,1.07,valleyLight(world));
    return vec3(1.,.943,.825)*lightMix.y*direct*shadow*(.034+.104*snow);
  }
  // Both the Basin and the ridges use the same response to rock, ice and light.
  // Their mesh attributes encode different things, so convert them before shading.
  vec3 lahaiRock(float level,float glint){
    return mix(basalt*.62,shadeIce,sat(.116+.88*level))+snowLight*glint;
  }
  vec3 lahaiSnow(float exposure,float diffuse,float reliefLight,vec3 bounce){
    vec3 ice=mix(shadeIce,snowLight,sat(exposure))*diffuse+bounce;
    ice-=max(ice-.90,vec3(0.))*.61;
    return ice+snowLight*(.28+.11*lightMix.y)*reliefLight;
  }
  vec3 rinaGround(float snow,float facet,float cavity,float rockRelief,float snowRelief,
                  float sun,float nearSlope,float crest,float shoreLight){
    vec3 ray=world-vec3(0.,.71,-5.);
    float d=length(ray.xz),side=ray.x/d,height=ray.y/d;
    float east=smoothstep(-.16,.60,side),valley=gauss(side/.34);
    float exposure=smoothstep(.015,.26,height);
    float beam=gauss((side-.59)/.35)*gauss((height-.173)/.092);
    float mist=gauss(side/.42)*gauss((height-.03)/.146);
    float wet=sat(.49+.38*facet+.28*cavity+.23*rockRelief);
    float shine=snow*(.72+.24*wet+.16*snowRelief);
    vec3 rock=mix(vec3(.029,.05,.071),vec3(.129,.198,.248),wet);
    vec3 ice=mix(vec3(.086,.148,.176),vec3(.223,.30,.335),.54+.34*wet+.54*snowRelief);
    vec3 color=mix(rock,ice,shine);
    color*=1.-.25*exposure;
    float bankFog=gauss((height-.156)/.065)*gauss((side-.72)/.25);
    color+=vec3(.25,.275,.293)*bankFog*(.38+.63*wet);
    color+=vec3(.39,.379,.337)*beam*(.25+.75*shine)*(.44+.78*wet);
    color+=vec3(.073,.135,.196)*gauss(side/.56)*(.6+.4*wet);
    color=mix(color,vec3(.634,.731,.81),mist*(.46+.33*nearSlope));
    color+=vec3(.021,.040,.051)*nearSlope*shine;
    color+=vec3(.041,.062,.07)*exposure*(1.-smoothstep(-.4,.15,side));
    // Cool reflected light from the night disk reaches the valley first.
    vec3 moonlit=color*vec3(.72,.745,.91)+vec3(.026,.049,.145)*(.36+.64*valley)*(.54+.46*wet);
    moonlit-=vec3(.061,.05,.034)*mist;
    moonlit+=vec3(.097,.149,.255)*shoreLight*shine;
    if(lightMix.w==1.)return moonlit;
    vec3 rockSky=dayColors(vec3(.092,.115,.176),vec3(.068,.137,.166),vec3(.137,.124,.167));
    vec3 iceSky=dayColors(vec3(.325,.406,.536),vec3(.398,.555,.621),vec3(.501,.416,.412));
    vec3 key=dayColors(vec3(.54,.631,.87),vec3(.983,.952,.78),vec3(1.,.616,.342));
    float slope=sat(.24+.54*sun+.29*wet+.51*facet+.29*cavity);
    float rim=gauss((side-.61)/.36)*(.26+.74*exposure);
    float litFace=(.09+.18*east+.23*rim)*(.26+.74*slope)+.38*beam;
    float shadow=.48+.6*wet+.24*slope+.5*mix(rockRelief,snowRelief,snow);
    vec3 lit=mix(rockSky,iceSky,sat(shine))*shadow;
    lit+=key*litFace*(.13+.73*shine)*(.61+.42*wet);
    lit+=key*(.06+.13*crest)*exposure*slope;
    lit+=iceSky*valley*.16;
    lit+=key*shoreLight*(.06+.49*shine);
    vec3 fog=dayColors(vec3(.72,.78,.91),vec3(.86,.917,.88),vec3(.976,.756,.557));
    lit=mix(lit,fog,(.39+.32*nearSlope)*mist+.21*bankFog);
    lit=mix(lit,color*(1.-lightMix.w),.29);
    float peak=max(lit.r,max(lit.g,lit.b)),over=max(0.,peak-.76);
    return moonlit*lightMix.w+lit*(1.-over*over/((.26+over)*max(.01,peak)));
  }
  // RGB stores snow coverage, facet lighting and small-scale cavity relief.
  // Keep the four display-space palettes independent of the baked data.
  vec3 ridge(vec3 N){
    vec3 ray=world-vec3(0.,.71,-5.);
    vec2 p=composition(normalize(ray));
    vec3 detail=surfaceDetail(p,tier);
    // Keep fine snow boundaries while filtering oblique strips and distant
    // reflections. Use the actual UV footprint, including on 16:10 displays.
    vec3 fields=textureGrad(relief,surface,.78*dFdx(surface),.78*dFdy(surface)).rgb;
    float nearSlope=smoothstep(.35,3.,tier);
    float cover=fields.r+fields.r*(1.-fields.r)*(.92*detail.r+.57*detail.g);
    float snow=smoothstep(.19,.79,cover);
    float facet=fields.g-.5;
    float cavity=fields.b-.5;
    float d=length(ray.xz);
    float side=ray.x/d;
    float east=smoothstep(-.16,.60,side);
    float valley=gauss(side/.34);
    float height=ray.y/d;
    float exposure=smoothstep(.015,.26,height);
    float crest=1.-smoothstep(.0,.0036,surface.y-crestV);
    float capWidth=max(.00001,fwidth(surface.y)*uHeight/1150.);
    float cap=1.-smoothstep(.0,capWidth*(1.9+detail.b),surface.y-crestV);
    float sun=sat(dot(N,normalize(vec3(-.72,.63,.24))));
    float strataLight=.57*detail.r+.83*detail.g;
    float lip=gauss((cover-.66)/.115);
    float seam=gauss((cover-.35)/.135);
    float rockRelief=strataLight*.68-.12*seam;
    float snowRelief=detail.b*(.48+.38*nearSlope)+.055*lip;
    if(rina)
      return rinaGround(snow,facet,cavity,rockRelief,snowRelief,sun,nearSlope,crest,0.);
    if(xuan){
      // Steep gullies carry snow into the lateral drifts at the lake.
      vec2 offset=p-vec2(777.,601.);
      float span=sqrt(sq(offset.x)+9100.);
      float steep=smoothstep(6.,188.,-offset.y);
      float floorLayer=smoothstep(1.3,3.,tier);
      float dip=mix(.53+.082*offset.x/span,.000155*span,floorLayer);
      // Wind-packed snow follows the shoulder before fanning across the
      // valley. Surface V measures downslope travel from each local crest.
      float travel=surface.y-crestV;
      float shoulder=1.-smoothstep(.0,.067,travel);
      vec2 flow=vec2(offset.x,offset.y+span*dip);
      float curl=fb(flow*vec2(.009,.031)+tier);
      flow.y+=mix(16.,8.,floorLayer)*(curl-.5)+.84*detail.b;
      vec2 bedrock=vec2(offset.x,travel*510.+.054*span+12.*(curl-.5));
      // Erosion varies slowly along the snow ribbons and sharply across them.
      vec2 bed=flow*vec2(.004,.054)+tier*31.;
      float drift=mix(n(bed),n(bedrock*vec2(.009,.067)+tier*31.),shoulder*.7);
      float snowLine=fb(flow*vec2(.023,.39));
      float sweep=.42*(drift-.5)+.24*(snowLine-.5);
      float ribbon=mix(n(flow*vec2(.003,.082)+2.13*tier),
                       n(bedrock*vec2(.006,.107)+2.13*tier),shoulder*.61);
      float wind=smoothstep(.44,.77,ribbon+.12*(snowLine-.5));
      float driftEdge=gauss((ribbon+.094*(snowLine-.5)-.64)/.079);
      float facing=sat(.48+.27*N.y-.48*side*N.x+.33*facet+.13*cavity);
      float ridgeLight=.29*facet+.24*cavity+.13*snowRelief;
      float incline=sat(dot(N,normalize(vec3(-side,.52,.12))));
      float ice=smoothstep(.29,.82,.53*cover+ridgeLight+sweep-.145*steep
                         +shoulder*(.22*incline+.07*wind-.21));
      float cut=smoothstep(.09,.35,sweep+.53*ridgeLight);
      float streak=gauss((drift+.18*(snowLine-.5)-.68)/.061)*smoothstep(.29,.69,snowLine);
      float jointWidth=sqrt(sq(.076)+.25*sq(fwidth(cover)));
      float fracture=gauss((cover-.48)/jointWidth)*(.076/jointWidth)*sat(.47+1.45*facet+.94*detail.g);
      float flake=smoothstep(.48,.84,fb(flow*vec2(.019,.47)+curl*.56));
      float channel=gauss((span-104.)/464.);
      float spill=gauss((offset.y+span*.12)/84.)*(.19+.81*channel);
      float flare=gauss(offset.x/326.)*gauss((offset.y+12.)/44.);
      float glint=gauss((offset.y+span*.19+23.)/63.)*(.42+.64*channel);
      float pulse=.98+.053*sin(2.094395*uTime-span*.013+curl);
      vec3 source=xuanSource();
      float back=dot(lightMix,vec4(1.,.57,.58,.36));
      float daylight=lightMix.y+.8*lightMix.z;
      float facets=.73+.32*facing+.71*ridgeLight+.47*rockRelief;
      float diffuse=(.08+.28*daylight+.08*channel+.17*spill)*(.52+.56*incline);
      vec3 col=xuanRock()*facets+xuanSnow()*diffuse*ice+xuanSun(N,ice);
      col+=source*(.12*channel+.08*east+.08*daylight)*facing;
      // A broad source lights slopes facing the city. The snow catches
      // the most light where it collects on exposed facets.
      vec3 toCity=cityEmitter-world;
      float incidence=smoothstep(-.16,.59,dot(N,normalize(toCity)));
      float attenuation=1./(1.+dot(toCity,toCity)/26896.);
      float direct=incidence*attenuation;
      float bounce=glint*(.28+.72*channel);
      float sunlit=direct*(.4+.6*channel);
      float snowFace=sat(.59*ice+.22*cover+.36*ridgeLight+.14*wind);
      col+=source*(sunlit*(.08+.62*snowFace)+bounce*(.32*ice+.17*cut+.09*streak))*pulse;
      col+=source*(.11*streak+.133*cut)*(.14+.46*channel+.4*direct);
      col+=source*(.23*fracture+.11*flake)*(.08+.39*channel+.39*bounce+.28*direct);
      float lightBand=gauss((offset.y+.125*span+18.)/74.);
      float ripples=wind*(.18+.16*floorLayer)+driftEdge*.19;
      float driftHeight=offset.y+.000147*span*span+6.*(curl-.5);
      float bankLight=gauss((driftHeight+13.)/5.)+.59*gauss((driftHeight+38.)/4.);
      col+=source*floorLayer*bankLight*(.053+.22*wind+.13*channel)*pulse;
      col+=source*ripples*(.15+.85*lightBand)*(.42+.58*channel);
      col-=source*.16*floorLayer*lightBand*(1.-wind)*(.37+.63*channel);
      col+=source*.18*gauss((offset.x-467.)/112.)*gauss((offset.y+172.)/51.);
      col+=source*back*(.35*spill+.37*flare)*pulse;
      // Air between ridges separates overlapping planes across their whole
      // surface, including on the shadowed sides of the basin.
      float air=smoothstep(68.,232.,d)*(.44+.56*channel);
      col=mix(col,source*.51,air*.19);
      float peak=max(col.r,max(col.g,col.b)),over=max(0.,peak-.85);
      return col*(1.-over*over/((.31+over)*max(.01,peak)));
    }
    float shade=.48*sun+.82*facet+.32*cavity;
    float ledge=smoothstep(.46,.79,fields.b*.66+fields.g*.34);
    // A soft toe keeps shadowed facets distinct on the west wall. Sunlit
    // snow uses a separate shoulder to leave headroom for windward lips.
    float rockLevel=.133+.37*east+.39*shade+.18*facet+.26*cavity;
    rockLevel+=rockRelief*(.75+.32*nearSlope);
    float glint=(.14*east+.15)*ledge*exposure+(.18+.15*east)*max(0.,rockRelief);
    vec3 rock=lahaiRock(rockLevel,glint);
    float drift=.13+.58*east+.35*shade+.06*facet;
    drift+=.18*valley-.20*exposure*(1.-east);
    float diffuse=.842+.118*east+.15*shade+.15*cavity+.052*facet;
    vec3 bounce=vec3(0.);
    if(tier>2.5){
      bounce=snowLight*(.068*cavity+.17*(sun-.5));
      bounce-=shadeIce*.16*(1.-smoothstep(.0,.05,height));
    }
    vec3 ice=lahaiSnow(drift,diffuse,snowRelief,bounce);
    vec3 col=mix(rock,ice,snow);
    // Each face meets a distinct bank of mist. Keep foreground shelves crisp.
    float foot=1.-smoothstep(.0,.13,height);
    float haze=(.035+.055*(3.-tier)+.28*valley+.20*foot)*(1.-.55*east);
    vec3 air=mix(shadeIce,glow,.19+.60*valley);
    col=mix(col,air,haze);
    col+=rimLight*(.30*crest*(tier<.5?1.:.39)*(.45+.55*exposure)+.18*exposure*ledge*ledge)*(.54+.46*fields.g);
    col+=snowLight*(.068+.07*lightMix.y)*cap*nearSlope*(.69+.38*detail.g);
    col+=glow*.23*valley*gauss((height-.055)/.058);
    return col;
  }
  vec3 bank(vec3 N,inout float coverage){
    vec2 p=world.xz;
    vec2 swept=vec2(p.x,p.y-.17*p.x);
    float wind=fb(swept*vec2(.73,2.1));
    float frost=fb(swept*vec2(2.4,4.2)+wind*.21);
    // Wind relief uses the rest camera as a baking frame. This preserves
    // texel density at the grazing angle on the low eastern shelf. Both
    // the direct view and the mirror address the same point on the bank.
    vec2 snowUV=composition(normalize(world-vec3(0.,.71,-5.)));
    vec2 a=snowUV-vec2(800.,700.);
    float west=1.-smoothstep(-1.5,0.,p.x);
    float shelf=west*(1.-smoothstep(14.6,17.,-p.y));
    float curl=n(a*vec2(.018,.037))-.5;
    // Wind combs the low terrace towards the point. The steep cut
    // above it carries the finer, less directional fracture texture.
    vec2 fold=vec2(a.x,a.y-.042*a.x+.00007*a.x*a.x+5.*curl);
    fold=mix(fold,vec2(.43*a.x,a.y+.19*a.x+2.6*curl+6.*(wind-.5)),west);
    vec2 texel=1./vec2(textureSize(driftMap,0));
    vec3 crustField=texture2D(driftMap,fold*vec2(1.64,2.15)*texel).rgb-.5;
    vec2 fine=mat2(2.18,-.88,.88,2.18)*a+vec2(3.,4.)*curl;
    vec3 powder=texture2D(driftMap,fine*texel).rgb-.5;
    vec2 fracture=mix(fold,vec2(1.56*a.x+.52*a.y+6.*curl,.83*a.y+4.*curl),west);
    vec2 detail=texture2D(strata,(fracture*vec2(1.31,2.1)+vec2(430.,270.))*texel).rg-.5;
    float crust=crustField.b+.48*powder.b;
    vec2 slope=crustField.rg+.69*powder.rg;
    vec3 snowNormal=normalize(N-vec3(.52*slope.x,0.,.55*slope.y)*(1.-.53*shelf));
    vec3 terrain=basinAt(p);
    float east=smoothstep(-1.,2.,p.x);
    // UE supplies cast shadows. Match its four light directions for the
    // smaller crystals resolved only by the live shader, relative to level snow.
    vec3 key=mat4x3(vec3(-.823,.242,.514),vec3(-.758,.602,.253),
                    vec3(.887,.208,-.413),vec3(.376,.515,-.770))*lightMix;
    // Diffuse light arriving from the opposite sky is screened by the
    // drift crest. The basin's blue channel measures that local horizon.
    float elevation=dot(lightMix,vec4(.24,.44,.22,.36));
    float access=1.-smoothstep(elevation-.12,elevation+.095,terrain.b/1.6);
    float fill=smoothstep(.025,.67,dot(N,normalize(vec3(.78,elevation,-.626))));
    float face=sat(fill+.5*(dot(N,key)-key.y)+1.16*dot(snowNormal-N,key));
    float sky=(1.-.40*terrain.g)*(.79+.21*access);
    float packing=.16*(wind-.5)+.19*(frost-.5)+.19*crust+.10*powder.b;
    // Resolve snow against the current water surface over a finite
    // pixel footprint. Small crystals affect shading, not the silhouette.
    float level=rina?swell(front(p),-5.-p.y):0.;
    float comb=n(vec2(.056*fold.x,.56*fold.y))-.5;
    float lip=.003+.006*(wind-.48)+.005*(frost-.48)+.007*crust;
    lip+=shelf*(.019*crust+.017*curl+.013*(frost-.48)+.018*comb);
    float edgeHeight=world.y-level-lip;
    float footprint=fwidth(edgeHeight)*.85;
    float band=mix(max(.0006,footprint),clamp(footprint,.0006,.012),shelf);
    coverage=smoothstep(-band,band,edgeHeight);
    float wetLine=edgeHeight+.009*crust+.008*(frost-.5);
    float ledges=n(vec2(a.x*.095,(a.y+.076*a.x+2.*curl)*.39))-.5;
    float dry=smoothstep(.0,.013+.006*shelf,wetLine+shelf*(.021*ledges-.002));
    float exposure=surface.x+.43*(1.-N.y)+packing+.41*detail.r;
    float cap=smoothstep(.16,.29,world.y+.059*crust+.027*powder.b);
    exposure-=.49*cap+.26*max(0.,crust);
    // Wind-scoured patches follow the drift, with the same rock boundary
    // under each lighting rig. The lower eastern lip stays mostly covered.
    float scour=fb(vec2(swept.x*.83,swept.y*4.1+wind*.29))-.5;
    float rock=smoothstep(.4,.89,exposure-.36*east+.47*scour)*smoothstep(.029,.099,world.y);
    float fault=n(vec2(a.x+.19*a.y+4.2*curl+detail.x*3.,a.y)*vec2(.097,.032));
    float chips=n(fracture*vec2(.179,.43))-.5;
    float cutIce=surface.x+.17*detail.r+.23*crust+.30*chips+.19*scour;
    cutIce-=.43*smoothstep(.73,.96,fault)*smoothstep(.14,.27,world.y);
    rock=mix(rock,smoothstep(.33,.99,cutIce)*smoothstep(.023,.09,world.y),shelf);
    // Windward cuts and packed grains need contrast even on a sunlit
    // surface where the broad diffuse ramp is already close to white.
    float reliefLight=mix(.155*crust+.095*scour,.16*detail.r+.21*detail.g,rock);
    float cut=dot(slope,normalize(vec2(.42,-.91)));
    vec2 grains=texture2D(uMap,(1.47*fold+4.*curl)/512.).rg-.5;
    float crystals=dot(powder.rg,vec2(.74,.46))+.24*grains.x+.15*grains.y;
    float grainLight=.21*cut+.16*crystals-.13*max(.0,-crust);
    reliefLight+=grainLight*dry*(1.-rock)*(1.-smoothstep(7.,15.,-p.y));
    float powderLight=.17*crustField.b+.13*cut+.084*crystals+.071*comb;
    reliefLight=mix(reliefLight,mix(powderLight,.12*chips+.084*detail.g,rock),shelf);
    if(rina){
      float facet=.42*(face-.5)+.32*packing+.26*cut;
      float cavity=.30*(sky-.85)+.18*comb;
      float ice=sat(1.-rock+.18*packing);
      float sun=sat(dot(snowNormal,normalize(vec3(-.72,.63,.24))));
      // Open, level snow catches the key. At the waterline the wet grains
      // lose diffuse light while retaining the same mineral colour.
      float direct=sat(dot(snowNormal,key))*sky*access;
      float shoreLight=(.21+.79*direct)*(1.-smoothstep(9.,19.,-p.y));
      vec3 col=rinaGround(ice,facet,cavity,.57*detail.r+.83*detail.g,
                         reliefLight*1.65,sun,1.,0.,shoreLight);
      return col*mix(.72,1.,dry)*mix(.79,1.,sky);
    }
    if(xuan){
      float exposureToCity=gauss((snowUV.x-758.)/483.)*gauss((snowUV.y-634.)/87.);
      float ripples=n(vec2(snowUV.x*.0045,(snowUV.y-.065*snowUV.x+14.*wind)*.057));
      float drift=smoothstep(.25,.73,ripples+.35*(wind-.5)+.34*crust);
      vec3 toCity=normalize(cityEmitter-world);
      float incidence=smoothstep(-.16,.59,dot(snowNormal,toCity));
      float daylight=lightMix.y+.8*lightMix.z;
      float ice=sat(.88-.74*rock+.21*packing+.19*crust);
      float facets=.68+.26*face+.26*detail.r+.15*chips;
      float diffuse=.10+.22*daylight+.22*drift+.32*packing+.56*reliefLight;
      vec3 col=xuanRock()*facets+xuanSnow()*diffuse*ice;
      float bounce=exposureToCity*(.94-.31*lightMix.y);
      float pulse=.98+.053*sin(2.094395*uTime+wind);
      col+=xuanSource()*(bounce+.18*incidence)*(.29+.71*ice)*pulse;
      col=(col*sky+xuanSun(snowNormal,ice)*access)*(.66+.34*dry);
      float peak=max(col.r,max(col.g,col.b)),over=max(0.,peak-.85);
      return col*(1.-over*over/((.31+over)*max(.01,peak)));
    }
    // The west cut and the low east terrace share the slope palette. Light
    // reaches the exposed snow from the sky and is screened under the lip.
    float direct=sat(dot(snowNormal,key))*access;
    float openSky=mix(sky,.64+.36*sky,shelf);
    float shade=.48*direct+.46*(face-.5)+.32*packing;
    float rockLevel=.21+.37*east+.39*shade+.32*detail.x+.23*detail.y;
    vec3 stone=lahaiRock(rockLevel,.09*max(0.,reliefLight));
    float snowExposure=.22+.34*face+.32*direct+.15*east+.32*packing;
    float diffuse=.86+.14*openSky+.11*shade;
    vec3 ice=lahaiSnow(snowExposure,diffuse,reliefLight*1.62,vec3(0.));
    vec3 col=mix(ice,stone,rock)*openSky;
    float distanceToEye=length(p-vec2(0.,-5.));
    float haze=smoothstep(6.,21.,distanceToEye);
    vec3 air=mix(shadeIce,glow,.19+.60*gauss(p.x/distanceToEye/.34));
    col=mix(col,air,haze*(.35-.21*east));
    vec3 wet=mix(stone,ice,.37+.16*comb)*openSky;
    return mix(wet,col,dry);
  }
  void main(){
    float coverage=1.;
    vec3 N=normalize(norm);
    vec3 col=tier<0.?bank(N,coverage):ridge(N);
    // The city and orbital glow are emissive. Preserve them when adding
    // neutral directional light to the snow and rock under those effects.
    float strength=tier<0.?1.:mix(.49,.85,smoothstep(1.,3.,tier));
    if(xuan)strength*=.58;
    if(rina)strength*=.78;
    col*=mix(1.,valleyLight(world),strength);
    gl_FragColor=vec4(terrainWave(col,world,vPath),coverage);
  }`;
// Profile the visible skyline from the fixed camera. The two sides have
// different depths, so time the final climb by elevation relative to each
// ray's own horizon. Mirrored angles reach the ridge together, center last.
function mapRoute(terrain){
  const horizon=new Float32Array(512);
  for(const mesh of terrain){
    const pos=mesh.geometry.attributes.position,S=mesh.scale.x;
    const path=new Float32Array(pos.count),angle=new Float32Array(pos.count);
    for(let i=0;i<pos.count;i++){
      const x=pos.getX(i)*S,d=-pos.getZ(i)*S-5;
      const r=Math.max(.01,Math.sqrt(x*x+d*d));
      const a=Math.atan2(x,d),bin=Math.round(clamp(.5+a/3.2)*511);
      const slope=(pos.getY(i)*S-.71)/r;
      horizon[bin]=Math.max(horizon[bin],slope);
      angle[i]=a;path[i]=slope;
    }
    mesh.geometry.setAttribute('wavePath',new T.BufferAttribute(path,1));
    mesh.geometry.userData.azimuth=angle;
  }
  const ridge=horizon.map((v,i)=>{
    let sum=0;
    for(let j=-3;j<=3;j++)sum+=(4-Math.abs(j))*horizon[Math.min(511,Math.max(i+j,0))];
    return Math.max(.01,.42*v+.58*sum/16);
  });
  for(const mesh of terrain){
    const geo=mesh.geometry,pos=geo.attributes.position,S=mesh.scale.x;
    const path=geo.attributes.wavePath.array,angle=geo.userData.azimuth;
    for(let i=0;i<pos.count;i++){
      const a=angle[i],u=clamp(.5+a/3.2)*511,j=Math.floor(u);
      const top=ridge[j]+(u-j)*(ridge[Math.min(j+1,511)]-ridge[j]);
      const h=clamp(path[i]/top),side=clamp(Math.abs(a)/1.07);
      const r=Math.hypot(pos.getX(i)*S,-pos.getZ(i)*S-5);
      const depth=clamp(Math.log((r+12)/15)/Math.log(232/15));
      // At occlusion boundaries the next visible triangle can be a
      // hundred units farther away. Match its phase by apparent height
      // above the valley floor, keeping perspective travel at the shores.
      // Ease the last few percent onto the crest so tiny variations in
      // the smoothed horizon cannot leave one wing lit a frame longer.
      const slopeTravel=.26+.74*(h+(1-h)*smooth(.90,.975,h));
      const approach=.45*depth+.55*h;
      const blend=smooth(16,39,r)*(.56+.44*smooth(0,.15,h));
      const route=approach+(slopeTravel-approach)*blend;
      path[i]=route*(1-.38*side*smooth(.28,.92,route));
    }
    delete geo.userData.azimuth;
  }
}

// The Blender exporter emits untransformed meshes in glTF Y-up space.
// Shore widths are ordered from the far bank towards the camera.
export function mountains(scene,model,atlas,detail,snow){
  const terrain=[...model.children];
  const {westShore:west,eastShore:east}=model.getObjectByName('Basin').userData;
  const data=new Uint8Array(west.length*4);
  for(const [side,widths] of [west,east].entries()){
    widths.forEach((value,i)=>{
      const width=Math.round(value*65535/32),offset=4*i+2*side;
      data[offset]=width>>8;
      data[offset+1]=width&255;
    });
  }
  const shore=new T.DataTexture(data,west.length,1);
  shore.minFilter=shore.magFilter=T.LinearFilter;
  shore.needsUpdate=true;
  for(const mesh of terrain){
    const uniforms={...shared,shore:{value:shore},tier:{value:mesh.userData.tier??-1},
      crestV:{value:mesh.userData.crestV??0},relief:{value:atlas},strata:{value:detail},driftMap:{value:snow}};
    mesh.material=shader(vertex,fragment,{uniforms,transparent:uniforms.tier.value<0});
    mesh.renderOrder=-(mesh.userData.tier??4)-1;
    scene.add(mesh);
  }
  mapRoute(terrain);
  return shore;
}
