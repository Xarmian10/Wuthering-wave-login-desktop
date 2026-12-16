import * as T from 'three';
import {shader,shared} from './common.js';
import {rinascitaGeometry,skyPitch} from './rinascitaGeometry.js';
import {focal} from './projection.js';
import {vortexCoreRate} from './cycle.js';

// Calibrated to the supplied unobstructed sky. The valley, water and
// reflections below it come from the independent scene meshes.
export const rinaPitch=.258;
export {default as skySource} from '../references/rinascita-sky.png';

// Last usable sky row in the 1600 x 900 composition. Feather the lower
// boundary into the horizon mist before the photographed peaks begin.
const horizon=[
  [0,259],[70,302],[134,333],[201,336],[283,356],[346,404],[418,433],
  [491,421],[567,469],[596,475],[644,508],[751,537],[809,532],[854,536],
  [924,505],[969,512],[1018,493],[1085,486],[1156,423],[1214,387],
  [1263,365],[1302,334],[1380,341],[1452,326],[1511,323],[1560,295],[1600,281]
];
function skyline(){
  const pixels=new Uint8Array(1600);
  let i=1;
  for(let x=0;x<pixels.length;x++){
    while(x>horizon[i][0])i++;
    const [a,y]=horizon[i-1],[b,z]=horizon[i];
    pixels[x]=Math.floor((y+(z-y)*(x-a)/(b-a))*.4);
  }
  const map=new T.DataTexture(pixels,1600,1,T.RedFormat);
  map.minFilter=map.magFilter=T.LinearFilter;
  map.needsUpdate=true;
  return map;
}

// Homogeneous texture coordinates keep the knots registered through the
// steep walls of the funnel while the mesh itself moves in the mirror.
const surfaceVertex=`
    uniform float uTime;
    varying vec3 chart;
    void main(){
      vec3 forward=vec3(0.,${Math.sin(skyPitch)},-${Math.cos(skyPitch)});
      float depth=dot(position-vec3(0.,.71,-5.),forward);
      chart=vec3(uv*vec2(1600.,900.),1.)*depth;
      vec3 pos=position;
      #ifdef CURTAIN
        float phase=uTime*.32+depth*.047+uv.x*34.;
        pos.x+=.74*sin(phase+uv.y*3.);
        pos.y+=.51*cos(phase);
      #endif
      gl_Position=projectionMatrix*modelViewMatrix*vec4(pos,1.);
    }`;

const gasFragment=`
    varying vec3 chart;
    uniform sampler2D skyMap,skyline;
    uniform float uOrbit;
    mat2 turn(float a){
      float c=cos(a),s=sin(a);
      return mat2(c,s,-s,c);
    }
    // Convert the captured gas into the orbital coordinates of the mesh.
    vec2 disk(vec2 p){
      vec2 xy=turn(.46)*(p-vec2(811.,316.));
      return xy*vec2(1.,1.22)/max(.6,1.+.00064*xy.y);
    }
    vec2 projectDisk(vec2 v){
      vec2 xy=v*vec2(1.,1./1.22);
      return vec2(811.,316.)+turn(-.46)*xy/max(.6,1.-.00064*xy.y);
    }
    vec3 gasSample(vec2 uv,vec2 dx,vec2 dy){
      vec3 gas=textureGrad(skyMap,uv,dx,dy).rgb;
      // Evaluate both scales at the moving material coordinate so fine
      // filaments track the cloud rather than sliding past it.
      vec3 broad=textureLod(skyMap,uv,4.).rgb;
      return gas+.78*clamp(gas-broad,vec3(-.049),vec3(.049));
    }
    vec3 advect(vec2 point,vec2 v,float speed,float phase,vec2 dx,vec2 dy){
      float a=(phase-.5)*speed;
      vec2 source=point+projectDisk(turn(-a)*v)-projectDisk(v);
      return gasSample(source/vec2(1600.,900.),dx,dy);
    }
    vec3 skyFlow(vec2 point,vec2 p,vec2 size){
      vec2 dx=dFdx(p)/size,dy=dFdy(p)/size;
      vec2 v=disk(p);
      float r=length(v);
      if(r>211.)return gasSample(point/size,dx,dy);
      vec3 core=vec3(0.);
      if(r<88.){
        core=advect(point,v,${vortexCoreRate},uOrbit+.5,dx,dy);
        if(r<=42.)return core;
      }
      // Stagger the material samples so each one returns to its starting
      // streamline while the other is fully visible. Limits radial shear.
      float speed=(.078+.23*exp(-r*.021))*(1.-smoothstep(101.,211.,r));
      float phase=fract(uOrbit/4.2+.0013*r+.5);
      float mixB=.5+.5*cos(6.283185*phase);
      vec3 a=advect(point,v,speed*4.2,phase,dx,dy);
      vec3 b=advect(point,v,speed*4.2,fract(phase+.5),dx,dy);
      // Keep bright knots on a continuous orbit inside the eye.
      return mix(core,mix(a,b,mixB),smoothstep(42.,88.,r));
    }
    // Bright streamers move continuously through the clouds. Local shear
    // makes the inner blue knots overtake the warmer, slower outer arms.
    vec3 streamers(vec2 p){
      vec2 v=disk(p);
      float r=length(v);
      float t=uOrbit;
      vec2 axis=v/max(1.,r);
      vec2 fast=turn(-.38*t-.043*r)*axis;
      vec2 slow=turn(-.151*t-.019*r)*axis;
      float sweep=r+12.*slow.y+4.*sin(4.2*slow.x+.021*r)+6.*fb(3.2*slow+vec2(.036*r,.14*t));
      float core=gauss((r-35.)/18.);
      float arm=gauss((sweep-108.)/48.);
      float shell=gauss((sweep-178.)/43.);
      float silk=n(fast*4.5+vec2(.26*r,.26*t));
      float knots=fb(slow*3.1+vec2(.144*sweep,.13*t));
      float streak=fb(slow*3.2+vec2(.32*sweep,.13*t+knots));
      float eddy=fb(13.*slow+vec2(.17*r,knots*1.6)+4.*streak);
      float glow=.5+.5*(slow.x*slow.x-slow.y*slow.y);
      float hot=smoothstep(.42,.76,.33*knots+.32*streak+.35*eddy)*(.41+.59*sq(slow.x));
      float trail=gauss((r-32.+6.*fast.y+3.*sin(4.*fast.x)) / 2.8);
      vec3 c=vec3(.39,.89,1.)*core*(.56*trail+.58*silk)*(.62+.52*fast.x);
      c+=mix(vec3(.09,.43,.98),vec3(1.,.86,.52),glow)*arm*hot*(.48+.42*glow);
      c+=vec3(.074,.36,.95)*shell*hot*pow(max(0.,slow.y),2.);
      return c;
    }
    `;

const curtainFragment=`
    varying vec3 chart;
    uniform sampler2D skyMap;
    // A folded curtain is brightest at the lower edge. Different speeds
    // of the broad folds and fine rays send light along the arc.
    vec3 curtain(float arc,float height,float weight,float seed){
      float t=uTime;
      float flow=arc*.014-seed-.39*t;
      float fold=n(vec2(flow,seed+.155*t))-.5;
      float thread=arc+6.*fold+.043*height+1.6*sin(height*.031+seed+t*.4);
      float broad=n(vec2(.037*thread+.27*t,seed+.09*t));
      float silk=n(vec2(.38*thread-.38*t,seed+.25*t));
      float offset=height+22.*fold+7.*(broad-.5);
      float tail=gauss(offset/(offset>0.?14.+broad*65.:9.));
      float edge=gauss(offset/5.);
      float front=.51+.49*sin(arc*.03-t*1.04+seed+fold*1.73);
      float intensity=weight*(.26+.89*broad)*(.48+.90*silk)*(.49+1.18*front);
      vec3 hue=mix(vec3(.068,.27,.87),vec3(.11,.96,.96),broad);
      return hue*intensity*(.34*tail+.21*edge+.074*gauss(offset/51.));
    }
    // A long tapered fold can hang below a moving ribbon. Its tip trails
    // the root and its fine threads brighten in sequence, like a curtain.
    float pendant(vec2 p,float width,float depth,float seed){
      float y=p.y/depth;
      float t=uTime*.38+seed;
      float x=p.x/width+.19*sin(t-2.3*y)+.12*sin(2.2*t-y);
      float taper=1.-smoothstep(.02,1.,y);
      float thread=n(vec2(7.*x+t,y*.86));
      return gauss(x/(.10+.84*taper))*smoothstep(-.36,.05,y)*taper*
        (.56+.42*thread+.2*sin(t*1.6-x));
    }
    vec3 aurora(vec2 p,vec3 sky){
      vec2 v=(p-vec2(794.,218.))*vec2(.98,1.18);
      float a=atan(v.y,v.x);
      float bend=length(v)-280.+7.*sin(4.*a)+4.*cos(7.*a);
      float lower=smoothstep(-.30,.3,sin(a)-.26*cos(a));
      float cyan=smoothstep(.04,.37,sky.b-sky.r);
      float span=gauss((p.x-786.)/385.);
      #ifdef FAR_FOLD
      return curtain(p.x+.26*p.y,bend+15.,lower*cyan*.58,16.)*span*.38;
      #else
      vec3 light=curtain(p.x-.22*p.y,bend,lower*(.34+.87*cyan),6.);
      // Hanging rays on the left and the fine inner blue veil.
      float rays=.64*pendant(p-vec2(625.,379.),11.,72.,4.)
                +.54*pendant(p-vec2(659.,401.),8.,43.,2.)
                +1.68*pendant(p-vec2(896.,358.),8.,70.,7.)
                +.54*pendant(p-vec2(937.,435.),10.,44.,11.);
      // The two broken tips of the near arc sweep across one another.
      float x=p.x-740.,t=uTime*.33;
      float lip=p.y-(448.+.207*x-.00194*x*x)+2.2*sin(.042*x+t);
      float flicker=n(vec2(.023*x-t,.078*lip));
      float tip=gauss((x+9.)/59.)*gauss(lip/(2.+7.*flicker));
      tip+=.85*gauss((x-13.)/42.)*gauss((lip+15.+.25*x)/4.);
      return light*span*.38+rays*vec3(.065,.222,.34)
            +tip*vec3(.176,.219,.245)*(.6+.4*flicker);
      #endif
    }
    void main(){
      vec2 p=chart.xy/chart.z;
      vec3 gas=texture2D(skyMap,p/vec2(1600.,900.)).rgb;
      vec3 tint=dayColors(vec3(.52,.56,.79),vec3(.53,.74,.9),vec3(.55,.68,.95))
                 +lightMix.w*vec3(.22,.56,.89);
      // Preserve headroom over the white clouds when adding emitted light.
      vec3 transmission=1.-gas*mix(vec3(.54,.58,.68),vec3(.22,.35,.53),lightMix.w);
      vec3 glow=aurora(p,gas)*tint*transmission;
      gl_FragColor=vec4(glow,1.-smoothstep(526.,590.,p.y));
    }
    `;

const skyFragment=gasFragment+`
    // The full sky capture has a daylight tint. Its green channel follows
    // cloud density, while the cyan excess separates the aurora from dust.
    // The three palettes sample dark gas, lit clouds and the lower ribbons
    // in the same part of the four supplied views, before adding emission.
    vec3 skylight(vec2 p,vec3 sky,vec3 light){
      float g=sky.g;
      float cyan=sky.g-sky.r;
      float blue=sky.b-sky.g;
      float arc=smoothstep(.15,.33,cyan);
      float gold=smoothstep(.015,.146,.083-blue)*smoothstep(.31,.77,g);
      float sun=gauss((p.x-1070.)/384.)*gauss((p.y-448.)/179.);
      float frost=smoothstep(.72,.975,g);
      vec3 shadow=dayColors(vec3(.052,.069,.097),vec3(.019,.059,.071),vec3(.064,.071,.105))
                  +lightMix.w*vec3(.047,.058,.103);
      vec3 gas=dayColors(vec3(.456,.53,.655),vec3(.645,.74,.762),vec3(.762,.694,.687))
                  +lightMix.w*vec3(.196,.401,.646);
      vec3 ribbon=dayColors(vec3(.50,.615,.81),vec3(.37,.712,.89),vec3(.506,.717,.895))
                  +lightMix.w*vec3(.113,.425,.732);
      vec3 dust=dayColors(vec3(.026,.028,.026),vec3(.149,.118,.011),vec3(.175,.064,-.026))
                  +lightMix.w*vec3(.028,.014,.032);
      // Suppress scattered light in the gaps between the arms. The dark
      // sky and the crest whites keep separate ends of the transfer curve.
      float body=smoothstep(.14,.74,g);
      float mist=smoothstep(320.,461.,p.y)*smoothstep(870.,1000.,p.x);
      vec3 col=shadow*(1.-.82*body)+g*mix(gas,ribbon,arc)*(.72+.28*body);
      col+=dust*gold*(1.-.32*mist);
      col+=sun*dayColors(vec3(.026,.031,.036),vec3(.062,.059,.038),vec3(.055,.039,.032))*(1.-arc)*(1.-mist);
      col+=vec3(-.23,-.08,.38)*blue;
      float lower=smoothstep(376.,491.,p.y);
      col+=lower*(dayColors(vec3(.073,.071,.047),vec3(.009,.009,.018),vec3(.025,.043,.066))
           +lightMix.w*vec3(.037,.061,.058))*gauss((p.x-799.)/249.);
      // Preserve the small variations in the cloud knots and star trails.
      col+=vec3(.17,.13,.09)*frost*frost*(1.-arc);
      #ifdef VORTEX
      vec2 v=disk(p);
      float r=length(v);
      float eye=gauss(r/47.);
      float ring=smoothstep(.56,.98,g)*eye;
      col*=1.-.16*gauss(r/22.);
      col+=vec3(.53,.67,.91)*ring*ring;
      col+=vec3(.016,.052,.086)*eye;
      vec3 tint=dayColors(vec3(.52,.56,.79),vec3(.53,.74,.9),vec3(.55,.68,.95))
                 +lightMix.w*vec3(.22,.56,.89);
      col+=light*tint*(1.-col*.78);
      #endif
      float peak=max(col.r,max(col.g,col.b)),over=max(0.,peak-.83);
      return col*(1.-over*over/((.18+over)*max(.01,peak)));
    }
    void main(){
      vec2 p=chart.xy/chart.z;
      float radius=length(disk(p));
      float border=min(min(p.x,1600.-p.x),p.y);
      float last=texture2D(skyline,vec2(p.x/1600.,.5)).r*637.5;
      // The material occupies only sky rays. Extend the atmosphere outside
      // the original field of view for portrait and ultrawide monitors.
      float low=max(0.,p.y-last+34.);
      vec2 samplePoint=vec2(p.x,p.y-low+33.*(1.-exp(-low/33.)));
      vec2 size=vec2(1600.,900.);
      #ifdef VORTEX
      vec3 sky=skyFlow(samplePoint,p,size);
      #else
      // Fill the space behind the moving funnel with diffuse nebula.
      // Only the disk carries the photographed eye and spiral arms.
      vec3 sky=gasSample(samplePoint/size,dFdx(p)/size,dFdy(p)/size);
      vec3 haze=mix(vec3(.086,.155,.211),vec3(.29,.455,.58),smoothstep(150.,460.,p.y));
      sky=mix(haze,sky,smoothstep(144.,211.,radius));
      #endif
      float cloud=fb(p*.016+vec2(.008*uTime,0.));
      vec3 air=mix(vec3(.066,.115,.143),vec3(.18,.28,.342),smoothstep(8.,505.,p.y));
      air*=.87+.28*cloud;
      float mist=gauss((p.x-800.)/324.)*gauss((p.y-561.)/106.);
      air=mix(air,vec3(.69,.764,.811),mist*(.73+.24*cloud));
      float coverage=smoothstep(-21.,24.,border)*(1.-smoothstep(last+10.,last+68.,p.y));
      vec3 base=mix(air,sky,coverage);
      vec3 light=vec3(0.);
      #ifdef VORTEX
      light=streamers(p)*.54;
      #endif
      float flow=fb((p+vec2(-3.1,1.7)*uOrbit)*.032);
      float veil=gauss((p.y-296.)/193.)*gauss((p.x-800.)/443.);
      float pulse=cos(radius*.029+uOrbit*1.32);
      base*=1.+veil*((flow-.49)*.08+.017*pulse);
      base=skylight(p,base,light);
      #ifdef VORTEX
      // Optical glint on the near upper edge of the eye. It occurs in
      // the camera, so the mirrored view sees only the luminous disk.
      if(cameraPosition.y>0.){
        vec2 delta=p-vec2(803.,297.);
        float pulse=.88+.09*sin(uTime*1.81)+.045*sin(uTime*3.67);
        float width=max(1.,fwidth(p.y));
        float ray=gauss(delta.x/82.)*gauss(delta.y/(1.1+.4*width));
        float bloom=gauss(delta.x/80.)*gauss(delta.y/5.6);
        float spot=gauss(delta.x/31.)*gauss(delta.y/12.5);
        float halo=gauss(delta.x/95.)*gauss(delta.y/24.);
        base+=vec3(.87,.982,1.)*pulse*(.055*ray+.04*bloom+.11*spot+.023*halo);
      }
      gl_FragColor=vec4(base,1.-smoothstep(213.,277.,radius));
      #else
      gl_FragColor=vec4(base,1.);
      #endif
    }`;

// Fast inner light flecks and sparse outer sparks share the vortex tilt.
// Their positions form nested, inclined orbits at different depths.
function stardustMaterial(){
  return shader(`
    attribute vec3 orbit;
    uniform float uTime,uHeight,uOrbit;
    varying float alpha;
    void main(){
      float r=orbit.x,seed=orbit.z;
      float a=orbit.y-uOrbit*(.041+.445*exp(-r*.015))*(.7+.61*seed);
      vec2 v=vec2(cos(a),.78*sin(a))*r;
      v=mat2(.899,.438,-.438,.899)*v;
      float d=392.+seed*52.+.18*r*sin(a);
      vec2 xy=(vec2(11.,134.)+v)*d/${focal.toFixed(5)};
      vec2 cs=vec2(${Math.cos(skyPitch)},${Math.sin(skyPitch)});
      vec3 star=vec3(xy.x,.71+dot(cs,vec2(xy.y,d)),-5.+dot(cs,vec2(-d,xy.y)));
      gl_Position=projectionMatrix*modelViewMatrix*vec4(star,1.);
      gl_PointSize=max(1.,(.91+1.94*seed)*uHeight/900.);
      alpha=.83*pow(seed,1.65)*(.47+.42*sin(seed*123.+uTime*(.42+.45*seed)));
    }`,`
    varying float alpha;
    void main(){
      gl_FragColor=vec4(vec3(.65,.94,1.),alpha*gauss(3.9*length(gl_PointCoord-.5))*
        dot(lightMix,vec4(.32,.19,.31,.44)));
    }`,{depthWrite:false,transparent:true,blending:T.AdditiveBlending});
}

export function rinascita(scene,skyMap){
  const geometry=rinascitaGeometry();
  const uniforms={...shared,skyMap:{value:skyMap}};
  const gas={...uniforms,skyline:{value:skyline()}};
  function layer(name,material,order){
    const Shape=name==='Stardust'?T.Points:T.Mesh;
    const object=new Shape(geometry[name],material);
    object.name=name;
    object.renderOrder=order;
    scene.add(object);
    return object;
  }
  layer('Nebula',shader(surfaceVertex,skyFragment,{depthWrite:false,uniforms:gas}),10);
  layer('Vortex',shader(surfaceVertex,skyFragment,{
    defines:{VORTEX:1},depthWrite:false,transparent:true,uniforms:gas
  }),-10);
  layer('Stardust',stardustMaterial(),-9).frustumCulled=false;
  const curtain=defines=>shader(surfaceVertex,curtainFragment,{
    defines:{CURTAIN:1,...defines},depthWrite:false,transparent:true,blending:T.AdditiveBlending,uniforms
  });
  layer('AuroraFar',curtain({FAR_FOLD:1}),-8);
  layer('AuroraNear',curtain({}),-7);
}
