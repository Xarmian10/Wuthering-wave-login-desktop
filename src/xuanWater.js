import {projection} from './projection.js';

// The water surface and the refracted lake floor use different coordinate
// systems. A stationary bed stays visible between the moving highlights.
export const xuanWater=`
  ${projection}

  vec2 crossingWaves(vec2 p){
    // Four directions with periods of 4, 3, 2.4 and 2 seconds.
    vec4 kx=vec4(1.08,-1.63,2.06,-.89);
    vec4 kz=vec4(1.76,.87,-1.34,-2.55);
    float clock=6.2831853*mod(uTime,12.)/12.;
    vec4 phase=p.x*kx+p.y*kz+vec4(.17,1.46,3.71,5.04);
    vec4 slope=cos(phase-clock*vec4(3.,4.,5.,6.))*vec4(.17,.135,.113,.085);
    slope*=inversesqrt(kx*kx+kz*kz);
    return vec2(dot(slope,kx),dot(slope,kz));
  }

  // Low shelves, fractured rock and fine sediment share the same refraction.
  float lakeBed(vec2 bed){
    float stone=fb(bed*vec2(.73,1.04))-.5;
    vec2 base=mat2(.064,-.041,.033,.129)*bed;
    vec2 relief=texture2D(strata,base+.023*stone).rg-.5;
    float chips=texture2D(strata,base*2.83+vec2(.32,.41)).g-.5;
    // Broken strata under the sand remain legible at grazing angles.
    vec2 joints=mat2(1.7,-.98,.74,1.52)*bed;
    float slab=n(joints+.19*stone);
    float seam=gauss((slab+.08*relief.x-.43)/.033);
    vec2 grooves=bed*vec2(7.4,19.1);
    grooves.y+=stone*2.23+.71*n(grooves*.47);
    float sand=n(grooves)+.21*n(grooves*vec2(2.23,1.82))-.605;
    float facet=smoothstep(-.069,.091,sand)-.47;
    return .22*stone+.19*relief.x+.15*relief.y+.082*chips+.077*facet
           +.14*(slab-.48)-.079*seam;
  }

  vec3 shallowLake(vec2 uv,vec2 world,float depth,vec3 terrain){
    vec2 screen=composition(normalize(vPos-cameraPosition));
    vec2 s=(screen-vec2(800.,596.))/vec2(800.,304.);
    float range=max(0.,s.y),near=min(1.,range);
    // Compress distant frequencies smoothly in the fixed camera. Curvature
    // across the basin keeps the crests oblique, even at the left and right banks.
    vec2 p=vec2(29.*s.x/(.68+.59*range),49.*log(.53+range)+4.8*s.x*s.x);
    vec2 broad=texture2D(slopes,p*.018).rg-.5;
    p+=.52*broad;
    vec2 wave=crossingWaves(p);
    vec2 ripples=texture2D(slopes,p*.041+.002*wave).ba-.5;
    vec2 slope=wave+.53*ripples;
    float facing=slope.y+.25*s.x*slope.x;

    // Refract the view to a shallow bed below the surface. The oblique
    // viewing angle at the far shore increases the reflected fraction.
    vec3 view=normalize(vPos-cameraPosition);
    vec3 normal=normalize(vec3(.028*slope.x,1.,.028*slope.y));
    vec3 transmitted=refract(view,normal,.75);
    float shoal=1.-smoothstep(2.,8.4,depth);
    float waterDepth=max(0.,-terrain.r);
    float margin=1.-smoothstep(-.009,.031,waterDepth+.014*(fb(world*9.)-.5));
    float path;
    vec3 hit=bedHit(vPos,transmitted,terrain.r,path);
    float mineral=lakeBed(hit.xz);
    vec3 deep=dayColors(vec3(.062,.086,.091),vec3(.095,.235,.313),vec3(.126,.09,.129))+lightMix.w*vec3(.038,.056,.097);
    vec3 tint=dayColors(vec3(.398,.617,.756),vec3(.36,.729,.907),vec3(.91,.543,.392))+lightMix.w*vec3(.143,.286,.58);
    vec3 key=dayColors(vec3(.79,.94,1.),vec3(.761,.929,1.),vec3(1.,.776,.53))+lightMix.w*vec3(.413,.622,1.);
    float pool=gauss((s.x-.041)/.57);
    float shaft=gauss(s.x/.19);
    float illumination=pool*exp(-2.42*near);
    vec3 floorLight=deep+tint*(.112+.60*pool)*(.108+.89*exp(-2.78*near));
    float clarity=exp(-1.18*path);
    vec3 bedColor=floorLight+mix(tint,key,.38)*mineral*(.26+.47*pool)*(.45+.55*shoal);
    floorLight=mix(floorLight,bedColor*valleyLight(hit),clarity);

    // Reflect the city in the shallow slope. Keep its vertical features and
    // displace each ray before filtering, so individual columns stay distinct.
    vec2 ray=uv+vec2(0.,.107*(1.-smoothstep(.06,.94,near)));
    float core=gauss(s.x/.17)*gauss((near-.18)/.18);
    ray+=vec2(.0034*slope.x+.0028*facing,.014*facing)*(.63+.45*shaft+.68*core);
    vec2 blur=vec2(.00051,.0012+.001*abs(facing));
    vec3 city=.66*texture2D(reflection,ray).rgb+.17*(texture2D(reflection,ray-blur).rgb+texture2D(reflection,ray+blur).rgb);
    float fresnel=pow(1.-sat(dot(-view,normal)),3.);
    float reflected=(.018+.77*fresnel)*(.32+.68*pool)*(1.-.94*smoothstep(.10,.70,near));
    vec3 water=mix(floorLight,city,reflected);
    water+=tint*(.29*illumination+.05*pool*(1.-near));
    water+=key*(.237*shaft+.096)*exp(-3.9*near);
    float shelf=gauss((near-.56)/.21);
    water+=tint*(.096+.049*pool)*shelf;
    water+=lightMix.x*vec3(.078,.072,.064)*gauss((s.x-.049)/.119)*gauss((near-.103)/.142);
    water+=tint*.073*gauss((s.x-.11)/.21)*gauss((near-.74)/.19);
    water-=tint*.067*gauss((s.x+.21)/.156)*gauss((near-.37)/.21);
    water+=lightMix.x*vec3(.049,.046,.018)*gauss((s.x+.39)/.22)*gauss((near-.41)/.22);
    // The lower rim and two warm lights scatter along the tilted city axis.
    float h=near+.032*facing;
    float x=s.x+.062*(h-.24)+.004*slope.x+.005*facing;
    float glassEdge=n(vec2(x*174.,h*6.4)+.085*wave);
    water+=key*core*(.22*(glassEdge-.45)+.079*wave.y);
    float line=gauss(x/.006)*gauss((h-.32)/.194);
    float strip=gauss((x-.055-.36*(h-.34))/.007)*gauss((h-.35)/.046);
    float lamp=gauss((h-.407)/.033)*gauss(x/.008);
    vec3 amber=vec3(1.,.68,.34)*(.41+.59*lightMix.x);
    water+=key*(.242*line+.16*strip)+amber*(.33*lamp+.24*strip);

    // Quiet facets bend the image. Only the crests facing the narrow
    // light source produce a silver highlight.
    vec2 crease=p*vec2(1.09,2.64)+.49*ripples+.135*wave;
    float ridge=n(crease)+.24*n(crease*vec2(2.61,1.85))-.62;
    float tilt=n(crease*vec2(.73,1.26)+.52*ridge)-.5;
    float trough=smoothstep(-.093,.07,ridge+.56*tilt)-.5;
    float litFace=smoothstep(.21,.38,facing);
    float glint=gauss((ridge-.082)/(.089+.12*fwidth(ridge)))*litFace;
    float light=.27+.73*pool;
    water+=key*light*(.029*facing+.043*ripples.y+.048*ridge+.058*trough+.121*glint);
    water=mix(water,floorLight+key*(.06+.042*mineral),.38*margin)*(1.-.09*terrain.g*margin);
    float peak=max(water.r,max(water.g,water.b)),over=max(0.,peak-.86);
    return water*(1.-over*over/((.20+over)*max(.01,peak)));
  }
`;
