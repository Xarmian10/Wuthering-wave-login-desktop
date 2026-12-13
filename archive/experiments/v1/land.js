import * as T from 'three';
import {shared,shader,noise,smooth,clamp} from './common.js';

function ridge(x,z,seed){
  let h=0,a=.52,p=x,q=z,w=1;
  for(let i=0;i<8;i++){
    let v=1-Math.abs(noise(p+seed,q));
    v=v*v*w;
    h+=a*v;
    w=clamp(.24+1.6*v);
    let next=1.73*p+1.05*q;
    q=1.73*q-1.05*p;p=next;
    a*=.503;
  }
  return h;
}
function hill(s,d,k){
  const z=d/[30,53,88,138][k]-1;
  const outer=smooth(.04,.77,Math.abs(s));
  const top=2.3+Math.max(0,outer*.7);
  const a=10*k+2;
  const off=z+.088*noise(4*s+a,3)+.085*Math.sin(10*s+a)+.036*noise(12*s+a,2*z);
  const r=ridge(s*2.25+off*.74,off*1.86,a);
  const rough=.55*r+.45*ridge(s*5+2,off*1.95,a);
  const valley=smooth(.018,.54,Math.abs(s-.036));
  let scale=[.044,.176,.208,.204][k];
  let shape=.28+.64*valley+outer*.285;
  if(k===1) shape*=.61+.45*smooth(.28,.65,Math.abs(s));
  if(k===2) shape*=.88+.27*Math.exp(-(((s+.49)*8)**2))+.21*Math.exp(-(((s-.53)*10)**2));
  if(k===3) shape*=.96+.12*Math.sin(s*9);
  let profile=Math.max(0,1.0-Math.abs(off)*(off<0?2.45:3.85));
  let strength=(.72+.37*r+.135*rough+.107*noise(6*s+a,z))*profile;
  const gullies=.042*noise(s*19+2*off,z*7)+.09*noise(s*8-2*off,z*4);
  let elev=scale*shape*(strength+profile*gullies);
  if(k===0){
    elev=(.012+.029*valley+.028*outer)*profile*(.64+.23*noise(s*5,off*4)+.065*r);
    return -1.16+smooth(.79,1.,d/30)*(.72+.48*valley)+elev*d+.11*noise(s*16,z*11);
  }
  return -1.3+profile*top+elev*d;
}

const vert=`
  varying vec3 vPos,vN;
  varying float vShadow;
  attribute float shade;
  void main(){
    vN=normal; vPos=position;vShadow=shade;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  }`;
const frag=`
  varying vec3 vPos,vN;
  varying float vShadow;
  uniform float layer;
  void main(){
    if(vPos.y<0.) discard;
    vec3 dir=vPos-cameraPosition;
    float d=10.-vPos.z;
    vec2 p=vec2(vPos.x+.3*vPos.y,.64*vPos.z-1.04*vPos.y);
    p+=1.2*vec2(fb(p*.23),fb(p*.14+3.45));
    float small=fb(p*1.14);
    float rock=fb(p*.32);
    float tex=fb(p*4.2);
    vec3 normal=normalize(vN);
    float m=.54*small+.7*rock+.29*tex;
    vec3 dp1=dFdx(vPos),dp2=dFdy(vPos);
    vec3 t=cross(dp2,normal),b=cross(normal,dp1);
    float det=dot(dp1,t);
    normal=normalize(normal-mix(.084,.204,step(.5,layer))*sign(det)*(dFdx(m)*t+dFdy(m)*b)/max(abs(det),.00001));
    float side=-vPos.x/sqrt(16.+vPos.x*vPos.x);
    vec3 light=normalize(vec3(side*.82,.42,-.45));
    float diff=sat(dot(normal,light)*.83+.24);
    float snow=smoothstep(.27,.94,normal.y+rock*.52+small*.38+tex*.22-.55);
    float cracks=smoothstep(.30,.69,small*.51+rock*.27+tex*.22);
    vec2 fine=vec2(vPos.x+.14*vPos.z,-vPos.y+.25*vPos.z);
    fine+=.65*fb(fine*.45);
    float frost=fb(fine*vec2(1.6,3.8));
    snow=smoothstep(.09,.95,snow+.57*(frost-.5));
    vec3 ice=mix(vec3(.185,.222,.37),vec3(.57,.615,.83),diff*diff);
    vec3 shade=mix(vec3(.033,.048,.105),vec3(.26,.31,.48),diff*diff);
    vec3 col=mix(shade,ice,snow*(.5+.47*cracks))*(.62+.26*rock+.23*tex);
    col*=(.47+.53*vShadow)*(.74+.54*frost);
    float s=vPos.x/d;
    float fog=sat(.075+(layer-1.)*.163+.27*exp(-abs(s-.04)*5.));
    float mist=gauss((vPos.y/d-.035)/.062)*(.55+.35*fb(vec2(p.x*.114,p.y*.16)));
    fog=sat(fog+mist*.53);
    vec3 air=horizon(s)*vec3(.73,.78,.85);
    air+=vec3(.086,.045,.089)*gauss((s+.35)/.31);
    if(layer<.5){
      col=mix(vec3(.086,.125,.23),vec3(.46,.51,.73),diff*.78+.32*small);
      col*=.51+.31*rock+.23*tex;
      col*=.72+.28*smoothstep(0.,.77,vPos.y);
      fog=.035+.49*gauss(s/.25)+.14*smoothstep(16.,30.,d);
    }
    col=mix(col,air,fog);
    float bank=gauss((vPos.y-.95-.25*sin(s*14.))/.73);
    col=mix(col,air*.87,.38*bank*(.6+.4*small));
    col+=vec3(.101,.129,.15)*gauss(s/.22)*gauss((vPos.y/d-.066)/.085);
    gl_FragColor=vec4(col,1.);
  }`;
export function mountains(scene){
  [30,53,88,138].forEach((distance,k)=>{
    const nx=k===0?300:596,nz=k===0?90:152;
    const geo=new T.PlaneGeometry(1,1,nx,nz);
    const pos=geo.attributes.position;
    const shadow=new Float32Array(pos.count);
    for(let i=0;i<=nz;i++){
      const d=(1.34-i/nz*.93)*distance;
      for(let j=0;j<=nx;j++){
        const s=(j/nx-.5)*2.65;
        const height=hill(s,d,k);
        pos.setXYZ(i*(nx+1)+j,s*d,height,10-d);
      }
    }
    for(let i=0;i<=nz;i++) for(let j=0;j<=nx;j++){
      const idx=i*(nx+1)+j,sign=j<nx/2?1:-1;
      let block=0;
      for(let step=2;step<=55;step+=2){
        const id=idx+sign*step-(nx+1)*Math.floor(step*.36);
        if(id<0)break;
        const slope=(pos.getY(id)-pos.getY(idx))/(step*distance*2.65/nx);
        block=Math.max(block,slope);
      }
      shadow[idx]=1-smooth(.18,.95,block);
    }
    geo.setAttribute('shade',new T.BufferAttribute(shadow,1));
    geo.computeVertexNormals();
    const material=shader(vert,frag,{uniforms:{...shared,layer:{value:k}}});
    const mesh=new T.Mesh(geo,material);
    scene.add(mesh);
  });
  const geo=new T.PlaneGeometry(2.6,22,166,60);
  const mat=shader(`
    varying vec3 vPos;varying vec2 vGrid;
    uniform float uTime;
    void main(){
      float dist=position.y+32.;
      float x=position.x*dist;
      float w=abs(position.x);
      float y=1.13+4.25*w*w+.45*sin(.119*x+.074*dist+uTime*.22)
             +.31*sin(x*.3-dist*.29+uTime*.32)+.189*(dist-26.);
      vPos=vec3(x,y,10.-dist);
      vGrid=vec2(x+.32*dist+.68*sin(x*.31+uTime*.22),dist+.65*sin(x*.45+.22*dist+uTime*.32))*.82;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(vPos,1.);
    }`,`
    varying vec3 vPos;varying vec2 vGrid;
    void main(){
      vec2 fw=max(fwidth(vGrid),vec2(.0001));
      vec2 lines=abs(fract(vGrid-.5)-.5)/fw;
      vec2 line=(1.-smoothstep(vec2(.0),vec2(.83),lines))*(1.-smoothstep(vec2(.19),vec2(.85),fw));
      float a=max(line.x,line.y);
      float x=abs(vPos.x/(10.-vPos.z));
      float envelope=gauss((vPos.z+21.)/6.5)*smoothstep(.15,.43,x);
      float shimmer=.58+.42*gauss(sin(.128*vPos.x+.09*vPos.z+uTime*.24)*3.1);
      gl_FragColor=vec4(.45,.73,1.,envelope*shimmer*(.31*a+.02));
    }`,{transparent:true,side:T.DoubleSide,depthWrite:false,blending:T.AdditiveBlending});
  scene.add(new T.Mesh(geo,mat));
}

