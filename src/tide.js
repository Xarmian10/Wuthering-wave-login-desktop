import * as T from 'three';
import {shader} from './common.js';
import {basinField} from './basin.js';

// The water mesh, foam and wet snow use the same height and the two
// log-spaced profiles exported by Blender. A crest slows as it runs up
// the sloping bank. The retreat exposes a diminishing patch of whitewater.
export const breakers=`
  uniform vec3 tide; // cycle phase, shore strength, basin strength
  const float basinStart=12.1;
  uniform sampler2D shore;
  float shoreline(float d,float east){
    float rows=float(textureSize(shore,0).x);
    float i=clamp(1.-log(d)/log(60.),0.,1.)*(rows-1.);
    vec4 banks=textureLod(shore,vec2((i+.5)/rows,.5),0.);
    return dot(mix(banks.rg,banks.ba,east),vec2(256.,1.))*(32./257.);
  }
  // A low arc crosses the back of the basin. The east tip lights up
  // first, then the west lip peels outwards and breaks up against the snow.
  vec4 distantFront(vec2 p,float d){
    float side=smoothstep(-3.,4.,p.x);
    vec2 q=vec2(p.x/mix(10.82,14.4,side),(d-14.)/7.6);
    float phase=fract(tide.x+.148+.081*side);
    float age=fract(phase+.335);
    float primary=smoothstep(.094,.234,phase)*(1.-smoothstep(.332,.493,phase));
    float echo=.46*smoothstep(.16,.27,age)*(1.-smoothstep(.29,.384,age));
    float passage=primary+echo;
    float t=echo>primary?age:phase;
    float radius=.994+.47*(t-.292);
    float fold=.013*sin(p.x*1.41+4.*t)+.006*sin(d*3.1-p.x*2.7-8.*t);
    float dist=length(q)-radius+fold;
    float strength=passage*smoothstep(basinStart,15.9,d)*smoothstep(1.7,5.8,abs(p.x));
    return vec4(dist*10.,strength*tide.z,.46-.19*side,t);
  }
  // Signed distance to the crest, amplitude, width, local time.
  vec4 front(vec2 p){
    float d=max(.3,-p.y-5.),east=step(0.,p.x);
    // Both profiles fade to flat water at the mouth of the inlet. Evaluate
    // only the local profile, including when sampling wet snow or reflections.
    bool basin=d>=basinStart;
    if((basin?tide.z:tide.y)==0.)return vec4(1.,0.,1.,0.);
    if(basin)return distantFront(p,d);
    float limit=shoreline(d,east);
    float outer=smoothstep(5.35,8.5,d);
    float along=d+east*23.;
    float age=fract(tide.x+.215*east+.19*outer+.022*sin(1.6*along));
    float reach=mix(1.,1.63,east)+outer*(.79+east*.23)+max(0.,d-10.)*.14;
    float bend=1.04+1.14*exp(-1.11*max(0.,d-1.66));
    float origin=reach*(bend+.42*outer+.23*east);
    float base=origin+reach*3.25*(age-.225);
    float surge=smoothstep(.22,.74,age);
    float landfall=min(limit+.13,origin+1.85*reach);
    float center=mix(base,landfall,surge)-.61*reach*smoothstep(.68,.99,age);
    float scallop=.059*sin(4.3*along-6.28*age)+.027*sin(9.7*along+9.4*age)
                +.011*sin(21.3*along-12.5*age);
    float life=smoothstep(.006,.176,age)*(1.-smoothstep(.59,.986,age));
    life*=1.-.91*exp(-pow(abs((d-5.73)/.77),2.));
    life*=1.-smoothstep(8.5,basinStart,d);
    life*=1.-east*(.26+.37*exp(-.51*(d-5.3)*(d-5.3)));
    float width=(.119+.096*exp(-.9*max(0.,d-1.62)))*reach;
    width*=1.+.22*sin(5.67*along+8.*age)+.35*surge;
    return vec4(abs(p.x)-center+scallop*reach,life*tide.y,width,age);
  }
  float swell(vec4 wave,float d){
    if(wave.y==0.)return 0.;
    float s=wave.x/wave.z;
    if(d>=basinStart)return .012*wave.y*exp(-s*s);
    float dx=s/(s>0.?.72:1.55);
    float roller=.021*exp(-dx*dx)-.005*exp(-.54*(s+2.25)*(s+2.25));
    float wake=.0026*sin(3.9*s-13.*wave.w)*exp(-.24*(s+3.1)*(s+3.1));
    // At grazing angles a tall overturning face occludes the foam.
    return wave.y*(roller+wake)*(.31+.69/(1.+.51*max(0.,d-2.2)));
  }
`;

export function tideMesh(uniforms){
  // Allocate geometry at the near shore where the roller is most visible.
  const grid=new T.PlaneGeometry(2,2,384,224);
  const pos=grid.attributes.position;
  for(let i=0;i<pos.count;i++){
    const d=.58*Math.pow(125/.58,(pos.getY(i)+1)*.5);
    const x=pos.getX(i);
    pos.setXYZ(i,x*d*(1.9+2.4*x*x),0,-5-d);
  }
  const mat=shader(`
    varying vec3 vPos;
    varying vec4 vReflect;
    uniform mat4 mirrorMatrix;
    ${breakers}
    void main(){
      vec3 p=position;
      p.y=swell(front(p.xz),-5.-p.z);
      vPos=p;
      vReflect=mirrorMatrix*vec4(p,1.);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
    }`,`
    varying vec3 vPos;
    varying vec4 vReflect;
    uniform sampler2D reflection,slopes,strata;
    ${basinField}
    ${breakers}
    void main(){
      vec2 p=vPos.xz;
      float d=-5.-p.y;
      float near=1.-smoothstep(2.,11.,d);
      vec4 wave=front(p);
      float u=wave.x/wave.z,age=wave.w;
      float east=step(0.,p.x);
      float margin=shoreline(d,east)-abs(p.x);
      vec3 terrain=basinAt(p);
      float waterDepth=max(0.,vPos.y-terrain.r);
      float shallows=1.-smoothstep(.0,.07,waterDepth);
      vec2 current=vec2(.02,-.038)*uTime;
      vec2 a=texture2D(slopes,p*.129+current*.2).rg-.5;
      vec2 b=texture2D(slopes,mat2(.31,-.17,.17,.31)*p-current*.37).ba-.5;
      vec2 small=texture2D(slopes,p*vec2(.86,1.27)+.052*a+current).rg-.5;
      vec2 ripple=texture2D(slopes,p*vec2(1.48,2.6)+.047*b-current*1.52).ba-.5;
      vec2 w=a+.76*b+.47*small+.42*ripple;

      // Recover the continuous surface normal in world space. Displacing
      // the reflected rays on both sides makes the trough roll into view.
      vec3 point=vec3(p.x,swell(wave,d),p.y);
      vec3 normal=normalize(cross(dFdx(point),dFdy(point)));
      vec2 slope=normal.xz*sign(normal.y);
      float channel=gauss((p.x+.12)/(.92+.36*d));
      vec2 uv=vReflect.xy/vReflect.w*.5+.5;
      uv.y+=1.55*sq(max(0.,uv.y-.319));
      uv+=vec2(.007,.015)*w*(.44+.75*(1.-near)+.31*shallows-.24*channel*near);
      uv+=vec2(.082,.058)*slope*(.07+.93*near*near);
      vec2 blur=vec2(.00039,.00075+.0016*abs(w.y));
      vec3 reflected=.66*texture2D(reflection,uv).rgb+.17*(
        texture2D(reflection,uv+blur).rgb+texture2D(reflection,uv-blur).rgb);
      float glitter=smoothstep(.18,.47,w.y+.48*small.y);
      vec3 bed=mix(vec3(.113,.169,.177),vec3(.27,.37,.391),channel*(.26+.73*(1.-near)));

      // The crest bends both rays. The shelf stays on the same mineral
      // layers as the other worlds while foam travels over the surface.
      vec2 tilt=slope+.074*w;
      vec3 ray=refract(normalize(vPos-cameraPosition),normalize(vec3(tilt.x,1.,tilt.y)),.75);
      float travel;
      vec3 hit=bedHit(vPos,ray,terrain.r,travel);
      vec2 mineral=texture2D(strata,mat2(.041,.078,-.048,.022)*hit.xz).rg-vec2(.51,.49);
      float relief=dot(mineral,vec2(.147,.091));
      float clarity=near*exp(-2.87*travel);
      float light=valleyLight(hit);
      bed=mix(bed,(bed+relief)*light,clarity);
      float fres=.21+.38*(1.-near)+.27*channel;
      float focus=channel*gauss((d-1.94)/.51);
      reflected*=vec3(1.)-vec3(.323,.276,.112)*focus;
      float eye=gauss(p.x/.48)*gauss((d-2.04)/.34);
      vec3 col=mix(bed,reflected*vec3(.79,.91,.995),fres+.23*eye);
      col-=vec3(.054,.065,.044)*eye;
      col+=vec3(.047,.071,.085)*(.28+w.y+small.y*.49+glitter*.47+.88*ripple.y)*(.74+.44*(1.-channel));
      col+=vec3(.14,.125,.095)*gauss((p.x-.61)/.86)*gauss((d-4.1)/3.6);
      col*=1.-.14*near*near;
      // The blue canopy is reflected most strongly along the open channel.
      col+=vec3(-.035,.001,.12)*channel*near*max(0.,reflected.b-reflected.r);
      vec3 shelf=(vec3(.255,.334,.36)+relief)*light+.14*(small.y+b.x+ripple.y);
      col=mix(col,shelf*(1.-.16*terrain.g),.65*shallows);
      float face=dot(slope,vec2(sign(p.x),-.36))*(.27+.73*near);
      col*=1.-.32*smoothstep(.018,.28,face);
      col+=vec3(.081,.128,.139)*wave.y*gauss((u+.58)/1.62);
      col+=vec3(.11,.166,.178)*smoothstep(.046,.18,-face+.063*w.y)*near;
      vec3 foamTint=dayColors(vec3(.84,.9,1.04),vec3(1.09,1.052,.97),vec3(1.13,.934,.812))+lightMix.w;
      if(lightMix.w<1.){
        vec3 ambient=dayColors(vec3(.052,.052,.098),vec3(.042,.134,.139),vec3(.122,.048,.025));
        vec3 sun=dayColors(vec3(.17,.18,.27),vec3(.49,.444,.252),vec3(.64,.289,.096));
        float path=gauss((p.x/d-.35-.17*w.x)/(.088+.16*near));
        col+=ambient*(.84-.38*channel+.15*shallows);
        col+=sun*path*(.06+.31*glitter+.21*max(0.,w.y))*(1.-.52*near);
      }

      if(wave.y==0.){
        gl_FragColor=vec4(col,1.);
        return;
      }
      if(d>=basinStart){
        // Integrate the narrow, broken line over its projected pixel size.
        float span=450.*abs(p.x)/d;
        u+=.75*sin(span*.043+7.*wave.w)+.28*sin(span*.118-9.*wave.w);
        u+=.16*sin(span*.237+wave.w*6.);
        float rip=fb(vec2(span*.03-wave.w*.74,.08*u));
        float bits=n(vec2(span*.117+wave.w*2.,.09*u+3.*wave.w));
        float patches=.46*sin(span*.039+2.7+wave.w*4.)+.32*sin(span*.068-wave.w*8.);
        float cut=smoothstep(.29,.63,rip+.29*(bits-.5)+patches);
        float aa=clamp(fwidth(u),.045,4.);
        float tip=gauss((span-327.)/27.)*(1.-east);
        float lip=gauss((u+.72*(rip-.49))/(.59+.33*aa+.97*tip));
        float fade=1.16/(1.+.086*aa);
        float lace=gauss((u+1.)/1.53)*smoothstep(.38,.76,bits)*.28;
        float pieces=smoothstep(.15,.83,cut+.47*(bits-.5)+.6*tip);
        float white=wave.y*fade*(lip*(.025+.94*pieces)+lace)*(.85+.31*tip);
        gl_FragColor=vec4(mix(col,vec3(.81,.914,.94)*foamTint,sat(white)),1.);
        return;
      }
      // Texture travels more slowly than the crest. Broad folds become
      // separated rafts, with torn filaments left behind in the backwash.
      float along=d+east*9.;
      vec2 local=vec2(u*.64+age*2.7,along*5.42-age*1.6+.18*u);
      float curl=fb(local*.64+.36*current);
      float chop=fb(local*vec2(2.4,1.68)+2.4*curl+.36*w);
      float grit=fb(local*vec2(9.,6.)+1.36*chop-1.6*current);
      float pores=texture2D(uMap,(local*vec2(4.,2.1)+.46*b+.37*chop)).a;
      float strain=.55*sin(along*6.9-age*11.)+.45*sin(along*15.1+age*17.);
      float lobe=n(vec2(along*5.1-1.7*age,age*5.+.14*u));
      float tear=.73*(lobe-.5)+.28*strain+.82*(curl-.47)+.56*(chop-.47);
      float opening=.24*gauss((age-.13)/.077)+.26*smoothstep(.43,.84,age);
      float gaps=n(vec2(12.8*along-2.6*age,.29*u+6.6*age));
      float amount=smoothstep(-.23,.12,tear+.079-opening+.56*(gaps-.5));
      float crest=u+.56*(curl-.5)+.23*(chop-.49)+.11*(grit-.5)-.28*strain;
      vec2 frothUV=vec2(2.4*p.x-sign(p.x)*age*3.1,p.y*5.2-age*.82);
      vec2 streaks=texture2D(uMap,frothUV+.27*small+.42*curl).ba-.48;
      crest+=.44*streaks.x+.079*ripple.y;
      float aa=clamp(fwidth(crest),.045,.64);
      float leading=1.-smoothstep(-aa,.14+aa,crest);
      float depth=crest+.62+1.10*tear+.72*(grit-.49)+.44*(gaps-.5)+.6*streaks.x;
      float veil=smoothstep(-.61-aa,.23+aa,depth);
      float rim=gauss((crest+.08)/(.145+aa));
      float islands=smoothstep(.43,.69,.59*pores+.41*grit-.09*chop+.25*tear+.47*streaks.y);
      float foam=leading*veil*(.70+.68*(chop-.5)+.73*(pores-.5))+.23*rim;
      foam*=amount*(1.+.38*streaks.x+.28*streaks.y);
      // Keep a connected lip as the long western swell steepens. The
      // retreating wash breaks up into isolated foam again after landfall.
      float run=gauss((age-.31)/.24)*(1.-smoothstep(3.1,5.6,d));
      float lip=gauss((crest+.17)/(.28+aa))*(.74+.52*grit);
      foam+=mix(.53,.21,east)*run*lip*(1.-.7*amount);
      foam+=islands*(.47*gauss((crest+1.27)/.97)+.23*gauss((crest+2.7)/1.74));
      float wash=gauss((margin-.12+.27*(curl-.5))/.25);
      foam+=wash*wave.y*smoothstep(.37,.69,age)*(.21+.73*grit+.29*(gaps-.5))*gauss((u+1.)/2.5);
      vec3 milk=mix(vec3(.54,.724,.789),vec3(.88,.943,.921),sat(.59+.34*rim+chop-.39));
      col=mix(col,milk*foamTint,sat(foam*wave.y*1.10));
      gl_FragColor=vec4(col,1.);
    }`,{uniforms});
  return new T.Mesh(grid,mat);
}
