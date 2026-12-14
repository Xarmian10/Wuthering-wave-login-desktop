import * as T from 'three';
import {shared,shader,smooth,clamp} from './common.js';
import {projection} from './projection.js';
import {breakers} from './tide.js';
import {terrainWave} from './grid.js';

export {cameraPitch,verticalFov} from './projection.js';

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
  ${breakers}
  ${terrainWave}
  ${projection}
  varying float vPath;
  varying vec2 surface;
  varying vec3 world,norm;
  uniform sampler2D relief,strata;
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
    if(rina){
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
      vec3 fog=dayColors(vec3(.72,.78,.91),vec3(.86,.917,.88),vec3(.976,.756,.557));
      lit=mix(lit,fog,(.39+.32*nearSlope)*mist+.21*bankFog);
      lit=mix(lit,color*(1.-lightMix.w),.29);
      float peak=max(lit.r,max(lit.g,lit.b)),over=max(0.,peak-.76);
      return moonlit*lightMix.w+lit*(1.-over*over/((.26+over)*max(.01,peak)));
    }
    if(xuan){
      // The city is behind the ridge. Its spill travels down the valley,
      // catching the inner faces and leaving the outer slopes in shadow.
      float light=gauss((side+.16)/.49)*smoothstep(20.,155.,d);
      float facing=sat(.49+.34*N.y-.55*side*N.x+.37*facet+.16*cavity);
      float ice=sat(.12+.71*snow+.61*cavity+.59*facet);
      vec3 color=mix(vec3(.033,.049,.078),vec3(.098,.143,.206),ice);
      color*=.81+.28*facing+.26*facet+.48*mix(rockRelief,snowRelief,snow);
      color+=vec3(.07,.12,.20)*gauss(side/.63)*(.69+.31*ice);
      color+=vec3(.49,.67,1.)*light*facing*( .12+1.14*ice)*(.36+.62*exposure);
      color+=vec3(.31,.58,.96)*crest*(.04+.14*light)*exposure;
      color*=1.+.23*mix(rockRelief,snowRelief,snow);
      vec3 ambient=lightMix.x*vec3(.132,.165,.197)+lightMix.y*vec3(.12,.27,.39)+lightMix.z*vec3(.187,.144,.22);
      vec3 snowTint=lightMix.x*vec3(.338,.45,.515)+lightMix.y*vec3(.483,.715,.86)+lightMix.z*vec3(.545,.369,.439);
      vec3 spill=lightMix.x*vec3(.95,.974,.78)+lightMix.y*vec3(.69,.91,1.)+lightMix.z*vec3(1.,.693,.396);
      float openSky=sat(.29+.61*facing+.36*facet+.29*cavity+.47*snowRelief);
      float sideLight=gauss((side-.65)/.49)*(.42+.7*exposure);
      float slopeShade=.17+.68*openSky+.32*sideLight;
      vec3 lit=mix(ambient*.52,snowTint,ice)*slopeShade;
      lit+=spill*ice*(sideLight*(.153+.31*lightMix.y+.24*lightMix.z)+light*(.21+.53*facing));
      lit+=spill*(.053+.19*crest)*exposure;
      lit+=snowTint*.23*gauss(side/.63);
      lit+=snowTint*(.14+.26*gauss(side/.41))*gauss((height-.048)/.113);
      lit*=1.+.42*mix(rockRelief,snowRelief,snow);
      // Compress the highlights together to preserve the snow's hue.
      float peak=max(lit.r,max(lit.g,lit.b));
      float shoulder=max(0.,peak-.68);
      lit*=1.-shoulder*shoulder/((.33+shoulder)*max(.01,peak));
      return color*lightMix.w+lit;
    }
    float shade=.48*sun+.82*facet+.32*cavity;
    float ledge=smoothstep(.46,.79,fields.b*.66+fields.g*.34);
    // A soft toe keeps shadowed facets distinct on the west wall. Sunlit
    // snow uses a separate shoulder to leave headroom for windward lips.
    float rockLevel=.133+.37*east+.39*shade+.18*facet+.26*cavity;
    rockLevel+=rockRelief*(.75+.32*nearSlope);
    vec3 rock=mix(basalt*.62,shadeIce,sat(.116+.88*rockLevel));
    rock+=snowLight*(.14*east+.15)*ledge*exposure;
    rock+=snowLight*(.18+.15*east)*max(0.,rockRelief);
    float drift=.13+.58*east+.35*shade+.06*facet;
    drift+=.18*valley-.20*exposure*(1.-east);
    vec3 ice=mix(shadeIce,snowLight,sat(drift));
    ice*=.842+.118*east+.15*shade+.15*cavity+.052*facet;
    if(tier>2.5){
      ice+=snowLight*(.068*cavity+.17*(sun-.5));
      ice-=shadeIce*.16*(1.-smoothstep(.0,.05,height));
    }
    ice-=max(ice-.90,vec3(0.))*.61;
    ice+=snowLight*(.28+.11*lightMix.y)*snowRelief;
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
    float grain=n(swept*vec2(18.,39.)+3.*wind);
    float grit=n(swept*vec2(63.,94.)+5.*frost);
    // Resolve wind ridges even at grazing incidence. Use the fixed camera
    // projection of the surface point so the mirror sees the same crystals.
    vec2 snowUV=composition(normalize(world-vec3(0.,.71,-5.)));
    vec3 detail=surfaceDetail(snowUV,4.);
    float crust=detail.b;
    float grains=detail.g;
    float light=sat(dot(N,normalize(vec3(-.35*sign(p.x),.69,-.74))));
    float flakes=.18*(wind-.5)+.21*(frost-.5)+.14*(grain-.5)+.09*(grit-.5)+.095*crust+.055*grains;
    // Resolve snow against the current water surface over a finite
    // pixel footprint. Small crystals affect shading, not the silhouette.
    float level=rina?swell(front(p),-5.-p.y):0.;
    float lip=.011+.012*(wind-.48)+.008*(frost-.48)+.003*grain;
    float edgeHeight=world.y-level-lip;
    float footprint=fwidth(edgeHeight)*.85;
    float band=max(.0046,footprint);
    coverage=smoothstep(-band,band+.003,edgeHeight);
    float exposure=surface.x+.43*(1.-N.y)+flakes+.41*detail.r;
    float cap=smoothstep(.16,.29,world.y+.059*crust+.027*grains);
    exposure-=.49*cap+.26*max(0.,crust);
    float rock=smoothstep(.25,.68,exposure)*smoothstep(.018,.087,world.y);
    float reliefLight=mix(.286*crust,.23*detail.r+.28*detail.g,rock);
    if(rina){
      float wet=smoothstep(-.001,.032,edgeHeight);
      vec3 ice=mix(vec3(.35,.419,.443),vec3(.82,.834,.803),sat(.23+.75*light+flakes));
      vec3 color=mix(ice,vec3(.128,.193,.227),rock*.88)+reliefLight*.59;
      float far=smoothstep(9.,19.,-world.z);
      color=mix(color,vec3(.23,.312,.369),far*.94);
      vec3 snowLightTint=dayColors(vec3(.79,.866,.96),vec3(1.06,1.07,1.02),vec3(1.07,.929,.828));
      color*=snowLightTint+lightMix.w*vec3(.717,.791,.996);
      color+=dayColors(vec3(.023,.037,.081),vec3(.056,.097,.106),vec3(.084,.047,.046))*(1.-far*.55);
      vec3 edge=vec3(.201,.275,.312)*lightMix.w+dayColors(vec3(.232,.28,.37),vec3(.267,.392,.408),vec3(.373,.29,.269));
      return mix(edge,color,.14+.86*wet);
    }
    if(xuan){
      float illumination=.42+.65*light-.45*rock+flakes+.21*wind;
      vec3 color=mix(vec3(.046,.063,.098),vec3(.132,.195,.306),illumination);
      vec3 lit=lightMix.x*vec3(.48,.575,.611)+lightMix.y*vec3(.696,.865,.93)+lightMix.z*vec3(.796,.555,.437);
      vec3 tint=lit*(.41+.51*illumination)+color*lightMix.w;
      return tint*(1.+1.41*reliefLight)*(.67+.33*smoothstep(3.,16.,-world.z))*(.48+.52*smoothstep(.0,.034,edgeHeight));
    }
    vec3 ice=mix(shadeIce,snowLight,sat(.211+.78*light+flakes));
    vec3 stone=mix(basalt,shadeIce,sat(.043+.43*light+flakes));
    vec3 col=mix(ice,stone,rock*.93);
    col*=.982+.061*(grain-.5)+.041*(grit-.5)+.13*(wind-.5);
    col=mix(col,shadeIce*.93,.58*smoothstep(10.,18.,-world.z));
    col+=snowLight*reliefLight*(1.-.61*smoothstep(10.,29.,-world.z));
    float dry=smoothstep(.0,.043,edgeHeight);
    col=mix(mix(deepWater,shadeIce,.68)+shadeIce*crust*.12,col,dry);
    return mix(col,basalt,.21*lightMix.w+.105*lightMix.x);
  }
  void main(){
    float coverage=1.;
    vec3 N=normalize(norm);
    vec3 col=tier<0.?bank(N,coverage):ridge(N);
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
export function mountains(scene,model,atlas,detail){
  const terrain=[...model.children];
  const west=model.getObjectByName('West').userData.shore;
  const east=model.getObjectByName('East').userData.shore;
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
      crestV:{value:mesh.userData.crestV??0},relief:{value:atlas},strata:{value:detail}};
    mesh.material=shader(vertex,fragment,{uniforms,transparent:uniforms.tier.value<0});
    mesh.renderOrder=-(mesh.userData.tier??4)-1;
    scene.add(mesh);
  }
  mapRoute(terrain);
  return shore;
}
