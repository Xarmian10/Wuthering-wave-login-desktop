import * as T from 'three';
import { mergeVertices,mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {shared,shader,sequence,rockNoise,smooth,clamp} from './common.js';

import diffuseUrl from './rock_boulder_dryDiffuse.jpg';
import normalUrl from './rock_boulder_drynor_gl.jpg';

const loader=new T.TextureLoader();
export const rockReady=Promise.all([diffuseUrl,normalUrl].map(async (url,i)=>{
  const texture=await loader.loadAsync(url);
  texture.wrapS=texture.wrapT=T.RepeatWrapping;
  texture.anisotropy=4;
  shared[i?'normalRock':'diffuseRock']={value:texture};
}));

const rng=sequence(119), V=T.Vector3;
const spheres=new Map();
function makeStone(detail,seed,sky){
  if(!spheres.has(detail)){
    const g=new T.IcosahedronGeometry(1,detail);
    g.deleteAttribute('normal');g.deleteAttribute('uv');
    spheres.set(detail,mergeVertices(g,.0001));
  }
  const geo=spheres.get(detail).clone(),p=geo.attributes.position;
  const r=sequence(seed*319+543);
  const planes=[];
  for(let i=0;i<15;i++){
    const n=new V(r()-.5,r()-.5,r()-.5).normalize();
    planes.push(n.multiplyScalar(1/(.61+r()*.39)));
  }
  const v=new V();
  for(let i=0;i<p.count;i++){
    v.fromBufferAttribute(p,i);
    let extent=Math.max(Math.abs(v.x)*1.13,Math.abs(v.y)*1.19,Math.abs(v.z)*1.12,.88);
    for(let n of planes) extent=Math.max(extent,n.dot(v));
    v.multiplyScalar(1/extent);
    const x=v.x,y=v.y+.31*v.x-.08*v.z,z=v.z;
    let a=sky?.132:(detail>25?.038:.098),f=1.29,jitter=0;
    for(let k=0;k<(detail>6?5:2);k++){
      const n=rockNoise(x*f+seed,y*f*1.07,z*f);
      jitter+=a*(.48-Math.abs(n))+.32*a*n;
      f*=2.09;a*=.53;
    }
    v.multiplyScalar(1+jitter);v.x+=.105*y;
    p.setXYZ(i,v.x,v.y,v.z);
  }
  geo.computeVertexNormals();
  return geo;
}
const rockVert=`
  uniform float uTime;
  attribute float occlusion;
  attribute vec4 orbit;
  varying vec3 vN,vPos,vLocal;
  varying float vAO;
  void main(){
    vAO=occlusion;vN=normal;
    vec3 p=position;
    vLocal=p;
    if(orbit.w>0.){
      float a=orbit.w+uTime*orbit.z;
      float c=cos(.115*sin(a)),s=sin(.115*sin(a));
      mat2 m=mat2(c,s,-s,c);
      p.xy=m*(p.xy-orbit.xy)+orbit.xy;
      vN.xy=m*vN.xy;
      p+=vec3(.39*cos(a),.39*sin(a)+.11*sin(1.43*a),.16*sin(a*.8));
    }
    vPos=p;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
  }`;
const rockFrag=`
  uniform float sky;
  uniform sampler2D diffuseRock,normalRock;
  // World-space projections avoid seams when rock faces change direction.
  vec3 weight(vec3 v){
    vec3 w=pow(abs(v),vec3(4.));
    return w/max(dot(w,vec3(1.)),.0001);
  }
  float stoneValue(vec3 p,vec3 w){
    return dot(w,vec3(texture2D(diffuseRock,p.zy).g,texture2D(diffuseRock,p.xz).g,texture2D(diffuseRock,p.xy).g));
  }
  vec3 stoneNormal(vec3 p,vec3 w,vec3 nrm){
    vec2 x=texture2D(normalRock,p.zy).rg*2.-1.;
    vec2 y=texture2D(normalRock,p.xz).rg*2.-1.;
    vec2 z=texture2D(normalRock,p.xy).rg*2.-1.;
    vec3 o=vec3(0.,x.y,x.x)*w.x+vec3(y.x,0.,y.y)*w.y+vec3(z,0.)*w.z;
    return normalize(nrm+1.39*(o-nrm*dot(o,nrm)));
  }
  varying vec3 vN,vPos,vLocal;
  varying float vAO;
  void main(){
    if(vPos.y<-.01)discard;
    vec3 norm=normalize(vN);
    vec3 view=normalize(cameraPosition-vPos);
    vec3 face=normalize(cross(dFdx(vPos),dFdy(vPos)));
    if(dot(face,norm)<0.)face*=-1.;
    norm=normalize(mix(norm,face,.28));
    vec3 p=vLocal*mix(2.2,.39,sky);
    vec2 uv=vec2(p.x-.68*p.z+.16*p.y,p.y+.44*p.x+.63*p.z);
    float grains=fb(uv*8.6);
    float ridge=texture2D(uMap,uv*.34).a;
    float coarse=fb(uv*.78);
    float cracks=fb(uv*vec2(1.55,5.1)+.15*ridge);
    float dust=fb(uv*25.);
    float bump=grains*.29+ridge*.29+coarse*.25+cracks*.25+dust*.125;
    vec3 px=dFdx(p),py=dFdy(p);
    vec3 a=cross(py,norm),b=cross(norm,px);
    float det=dot(px,a);
    vec3 slope=sign(det)*(dFdx(bump)*a+dFdy(bump)*b);
    vec3 N=normalize(norm-mix(.007,.049,sky)*slope/max(.0000001,abs(det)));
    float geology=1.;
    if(sky<.5){
      vec3 w=weight(norm);
      vec3 site=vLocal*.56;
      N=stoneNormal(site,w,N);
      float patina=stoneValue(site,w)*.72+stoneValue(site*4.43,w)*.28;
      geology=clamp(.98+1.7*(patina-.685),.29,1.52);
    }
    vec3 L=normalize(mix(vec3(-.58,.85,-.28),vec3(-.86,.56,-.11),sky));
    float diff=sat(dot(N,L));
    float up=sat(N.y*.62+.4);
    float spec=pow(sat(dot(normalize(L+view),N)),14.);
    float fres=pow(1.-sat(dot(view,N)),3.);
    float edge=pow(sat(dot(N,normalize(vec3(.71,.81,-.92)))),3.);
    float albedo=.53+coarse*.35+ridge*.21+cracks*.14+grains*.28+dust*.13;
    albedo*=.77+.28*smoothstep(.22,.55,cracks);
    vec3 col;
    if(sky>.5){
      col=vec3(.046,.069,.095)+vec3(.16,.18,.26)*up*.61;
      col+=vec3(.85,.84,.83)*pow(diff,1.22)*(.67+.53*up);
      col+=vec3(.21,.36,.38)*edge+vec3(.33,.47,.51)*fres*(.22+.78*diff);
      col+=vec3(.098,.106,.167)*sat(-N.y);
      col*=albedo;
      col+=vec3(.138,.165,.154)*diff*diff;
      float haze=smoothstep(52.,122.,-vPos.z)*.42+.15;
      col=mix(col,vec3(.29,.465,.635),haze);
    }else{
      col=vec3(.075,.087,.107)+vec3(.13,.146,.17)*up;
      col+=vec3(.35,.359,.367)*pow(diff,1.7);
      col+=vec3(.106,.175,.21)*edge;
      col+=vec3(.16,.19,.21)*spec+vec3(.14,.18,.195)*fres*up;
      col*=albedo*geology*(.57+.43*vAO);
      float wet=1.-smoothstep(.0,.32,vPos.y);
      col*=1.-.25*wet;
      col*=.69+.31*smoothstep(1.75,3.54,vPos.y);
      col+=vec3(.135,.171,.19)*pow(sat(dot(normalize(vec3(-.69,.55,-.2)),N)),3.)*smoothstep(3.,4.7,vPos.y);
      col+=vec3(.17,.30,.39)*wet*(fres+.5*spec);
      float prismatic=gauss((coarse-.53)/.12)*fres*vAO;
      col+=vec3(.023,.126,.159)*prismatic*gauss((ridge-.53)/.076);
      col+=vec3(.11,.055,.025)*prismatic*gauss((ridge-.38)/.09);
    }
    gl_FragColor=vec4(col,1.);
  }`;

export function stones(scene){
  // Radii, centre and roll are independent for each outcrop.
  const island=[
    [0,-.19,0,4.69,1.47,2.67,.04],[-.18,.59,-.34,2.22,.96,1.44,.05],
    [-1.10,1.715,-.48,.60,1.27,.70,-.58],[-1.06,1.41,.13,.55,1.08,.56,-.63],
    [.27,1.65,.33,.8,.43,.69,-.025],[.96,1.52,-.51,.9,.68,.72,-.34],
    [1.71,.55,-.11,.78,.61,.73,-.52],[-2.13,.37,-.13,.96,.53,.9,.51],
    [-.14,1.045,1.18,1.04,.412,.56,.27],[1.24,.67,1.27,.72,.43,.54,-.27],
    [1.68,.22,.93,.87,.44,.68,-.46],[-1.76,.62,1.18,.73,.285,.62,.14],
    [-2.64,.18,.61,.74,.36,.53,.34],[2.5,.18,.3,.65,.42,.71,-.18],
    [.078,1.959,-.64,.315,.394,.43,.22],[-.72,.2,1.88,.8,.25,.49,.16]
  ];
  const heights=[0,.68,.89,.896,.79,.83,1.55,1.72,.95,1.15,1.53,1.38,1.63,1.75,.71,1.97];
  for(let i=0;i<island.length;i++)island[i][1]+=heights[i]/1.52;
  const groundHeight=(x,z)=>{
    const h=3.47-.155*x*x-.312*z*z-.078*Math.abs(x)
      +.412*Math.exp(-3*(z+.61)**2-1.32*x*x)-.182*Math.exp(-2*(z-.7)**2)+.18*Math.exp(-7*(z-1.96)**2);
    return h+.081*rockNoise(x*1.6,z*1.6,.57)+.039*rockNoise(x*4.3,z*4.3,.7)
           +.022*rockNoise(x*11,z*11,.97)+.012*rockNoise(x*24,z*24,.87);
  };
  for(let i=0;i<105;i++){
    let t=rng()*6.283,r=.68+.45*rng(),size=.025+.29*rng()**3;
    let x=3.18*r*Math.cos(t),z=2.07*r*Math.sin(t);
    island.push([x,groundHeight(x,z)/1.52-.32*size,z,size*1.3,size*.7,size,.4*Math.sin(t*7)]);
  }
  const air=[
    [.062,.312,110,.046,.102,.056,-.58],[.004,.26,110,.044,.031,.046,-.25],
    [-.074,.266,101,.064,.043,.039,-.37],[-.117,.299,99,.025,.02,.026,.26],
    [.135,.247,104,.029,.044,.036,-.32],[-.013,.406,103,.025,.022,.028,.09],
    [.168,.355,94,.037,.015,.022,.59],[-.18,.343,95,.022,.013,.024,-.38],
    [-.156,.22,114,.033,.014,.026,-.25],[.112,.395,108,.016,.027,.02,-.46]
  ];
  for(let i=0;i<1770;i++){
    let s=(rng()-.5)*1.4;
    let d=88+rng()*68;
    let h=.322-.432*s-.076*s*s+((rng()+rng()+rng())-1.5)*(.10+.13*rng())*(1.-s*.49);
    let size=.00048+.009*rng()**6;
    if(i<65)size+=.005*rng();
    if(h<.098) continue;
    air.push([s,h,d,size*(.68+rng()),size*(.6+.7*rng()),size,rng()*Math.PI]);
  }
  island.push([-.36,2.24,-.56,.54,.446,.66,-.41],
              [1.32,1.51,1.11,.58,.21,.49,.16],
              [-1.6,1.42,1.51,.827,.19,.44,.03],
              [-.31,1.01,2.23,1.36,.40,.64,.08]);
  const chips=sequence(187);
  for(let i=0;i<555;i++){
    const x=(chips()-.5)*7.42,z=.02+2.52*chips();
    const h=groundHeight(x,z);
    if(h<.2)continue;
    const size=.006+.05*chips()**4;
    island.push([x,h/1.52-.22*size,z,size*1.32,size*.65,size,.55*chips()-.29]);
  }
  function batch(sky,items){
    const geos=[];
    for(const [idx,data] of items.entries()){
      let [x,y,z,rx,ry,rz,rot]=data;
      if(sky){
        const d=z;x*=d;y=2.45+y*d;z=10-d;rx*=d;ry*=d;rz*=d;
      }
      const detail=sky?(idx<3?40:idx<10?18:rx>.65?2:0):(idx<16?39:rx>.27?15:rx>.1?3:0);
      const geo=makeStone(detail,idx+(sky?910:0),sky);
      geo.scale(rx,ry,rz);
      geo.rotateY((rng()-.5)*.8);
      if(!sky&&idx===4){
        const p=geo.attributes.position;
        for(let i=0;i<p.count;i++){
          const h=p.getY(i);
          p.setY(i,Math.min(h,.204+.16*h-.225*p.getZ(i)+.016*rockNoise(p.getX(i)*3,p.getZ(i)*3,1)));
        }
        geo.computeVertexNormals();
      }
      geo.rotateZ(rot);
      geo.translate(x,y,z);
      if(!sky)geo.scale(1.05,1.52,1.05);
      const pos=geo.attributes.position;
      const orbit=new Float32Array(pos.count*4),ao=new Float32Array(pos.count);
      const phase=rng()*6.28+.01, speed=(.09+rng()*.18)*(idx<10?.57:1);
      for(let j=0;j<pos.count;j++){
        if(sky){
          orbit[j*4]=x;orbit[j*4+1]=y;orbit[j*4+2]=speed;orbit[j*4+3]=phase;ao[j]=1;
        }else{
          const xx=pos.getX(j)/1.05,yy=pos.getY(j)/1.52,zz=pos.getZ(j)/1.05;
          let oc=1;
          for(let k=0;k<16;k++){
            if(idx===k)continue;
            const [a,b,c,u,v,w]=island[k];
            const dist=((xx-a)/(u+.12))**2+((yy-b)/(v+.12))**2+((zz-c)/(w+.12))**2;
            oc=Math.min(oc,smooth(.62,1.66,dist));
          }
          ao[j]=oc*(.41+.59*smooth(.0,.57,yy));
        }
      }
      geo.setAttribute('orbit',new T.BufferAttribute(orbit,4));
      geo.setAttribute('occlusion',new T.BufferAttribute(ao,1));
      geos.push(geo);
    }
    if(!sky){
      const base=new T.PlaneGeometry(10.4,7.2,308,216).rotateX(-Math.PI/2);
      const pos=base.attributes.position;
      const ao=new Float32Array(pos.count);
      for(let j=0;j<pos.count;j++){
        const x=pos.getX(j),z=pos.getZ(j);
        const h=groundHeight(x,z);
        pos.setXYZ(j,x*1.05,h,z*1.05);
        let shade=1;
        for(let i=2;i<16;i++){
          const [a,b,c,rx,ry,rz]=island[i];
          const dist=((x-a)/(rx+.09))**2+((h/1.52-b)/(ry+.12))**2+((z-c)/(rz+.08))**2;
          shade=Math.min(shade,smooth(.49,1.66,dist));
        }
        ao[j]=.94*shade*smooth(-.1,2.1,h);
      }
      base.deleteAttribute('uv');base.computeVertexNormals();
      base.setAttribute('orbit',new T.BufferAttribute(new Float32Array(pos.count*4),4));
      base.setAttribute('occlusion',new T.BufferAttribute(ao,1));
      geos.push(base);
    }
    const mesh=new T.Mesh(mergeGeometries(geos),shader(rockVert,rockFrag,{uniforms:{...shared,sky:{value:sky?1:0}}}));
    scene.add(mesh);
  }
  batch(false,island);batch(true,air);
}

