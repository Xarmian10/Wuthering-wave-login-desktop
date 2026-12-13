import * as T from 'three';
import { mergeVertices,mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {shared,shader,sequence,rockNoise,smooth,clamp} from './common.js';

const rng=sequence(119), V=T.Vector3;
const spheres=new Map();
function makeStone(detail,seed){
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
    let a=detail>25?.106:.157,f=1.29,jitter=0;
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
  varying vec3 vN,vPos,vLocal;
  varying float vAO;
  void main(){
    if(vPos.y<-.01)discard;
    vec3 norm=normalize(vN);
    vec3 view=normalize(cameraPosition-vPos);
    vec3 face=normalize(cross(dFdx(vPos),dFdy(vPos)));
    if(dot(face,norm)<0.)face*=-1.;
    norm=normalize(mix(norm,face,.44));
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
    vec3 N=normalize(norm-mix(.026,.049,sky)*slope/max(.0000001,abs(det)));
    vec3 L=normalize(mix(vec3(-.57,.79,-.56),vec3(-.86,.56,-.11),sky));
    float diff=sat(dot(N,L));
    float up=sat(N.y*.62+.4);
    float spec=pow(sat(dot(normalize(L+view),N)),14.);
    float fres=pow(1.-sat(dot(view,N)),3.);
    float edge=pow(sat(dot(N,normalize(vec3(.71,.81,-.92)))),3.);
    float albedo=.53+coarse*.35+ridge*.21+cracks*.14+grains*.28+dust*.13;
    albedo*=.77+.28*smoothstep(.22,.55,cracks);
    vec3 col;
    if(sky>.5){
      col=vec3(.056,.059,.095)+vec3(.16,.18,.26)*up*.61;
      col+=vec3(.85,.84,.83)*pow(diff,1.22)*(.67+.53*up);
      col+=vec3(.21,.36,.38)*edge+vec3(.33,.47,.51)*fres*(.22+.78*diff);
      col+=vec3(.098,.106,.167)*sat(-N.y);
      col*=albedo;
      col+=vec3(.138,.165,.154)*diff*diff;
      float haze=smoothstep(52.,122.,-vPos.z)*.43+.078;
      col=mix(col,vec3(.43,.48,.62),haze);
    }else{
      col=vec3(.049,.052,.086)+vec3(.153,.152,.206)*up;
      col+=vec3(.36,.352,.398)*pow(diff,1.7);
      col+=vec3(.106,.175,.21)*edge;
      col+=vec3(.284,.322,.389)*spec+vec3(.26,.36,.41)*fres*up;
      col*=albedo*(.44+.56*vAO);
      float wet=1.-smoothstep(.0,.32,vPos.y);
      col*=1.-.25*wet;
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
    [0,-.32,0,3.54,1.09,2.24,.04],[-.18,.59,-.34,2.22,.96,1.44,.05],
    [-.92,1.57,-.48,.63,1.25,.78,-.56],[-1.18,1.14,.13,.61,1.07,.6,-.47],
    [.09,1.31,.22,1.,.53,.92,-.13],[.93,1.15,-.51,1.04,.72,.72,-.34],
    [1.71,.55,-.11,.78,.61,.73,-.52],[-2.13,.37,-.13,.96,.53,.9,.51],
    [-.37,.46,1.12,1.29,.49,.59,.24],[.92,.34,1.29,.87,.49,.54,-.27],
    [1.68,.22,.93,.87,.44,.68,-.46],[-1.67,.31,1.,.77,.51,.62,.34],
    [-2.64,.18,.61,.74,.36,.53,.34],[2.5,.18,.3,.65,.42,.71,-.18],
    [.29,1.65,-.78,.44,.46,.56,.26],[-.43,.2,1.87,.91,.34,.45,.05]
  ];
  for(let i=0;i<105;i++){
    let t=rng()*6.283,r=.68+.45*rng(),size=.035+.42*rng()**3;
    let x=3.18*r*Math.cos(t),z=2.07*r*Math.sin(t);
    island.push([x,.015+Math.max(0,1-r)*1.42,z,size*1.52,size*.86,size,.86*Math.sin(t*7)]);
  }
  const air=[
    [.06,.342,110,.057,.108,.056,-.46],[.009,.289,110,.044,.031,.046,-.25],
    [-.079,.282,101,.064,.043,.039,-.37],[-.117,.299,99,.025,.02,.026,.26],
    [.132,.272,104,.029,.044,.036,-.32],[-.013,.406,103,.025,.022,.028,.09],
    [.168,.355,94,.037,.015,.022,.59],[-.18,.343,95,.022,.013,.024,-.38],
    [-.156,.22,114,.033,.014,.026,-.25],[.112,.444,108,.016,.027,.02,-.46]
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
  function batch(sky,items){
    const geos=[];
    for(const [idx,data] of items.entries()){
      let [x,y,z,rx,ry,rz,rot]=data;
      if(sky){
        const d=z;x*=d;y=2.45+y*d;z=10-d;rx*=d;ry*=d;rz*=d;
      }
      const detail=sky?(idx<3?40:idx<10?18:rx>.65?2:0):(idx<16?32:rx>.27?7:2);
      const geo=makeStone(detail,idx+(sky?910:0));
      geo.scale(rx,ry,rz);
      geo.rotateY((rng()-.5)*.8);
      geo.rotateZ(rot);
      geo.translate(x,y,z);
      const pos=geo.attributes.position;
      const orbit=new Float32Array(pos.count*4),ao=new Float32Array(pos.count);
      const phase=rng()*6.28+.01, speed=(.09+rng()*.18)*(idx<10?.57:1);
      for(let j=0;j<pos.count;j++){
        if(sky){
          orbit[j*4]=x;orbit[j*4+1]=y;orbit[j*4+2]=speed;orbit[j*4+3]=phase;ao[j]=1;
        }else{
          const xx=pos.getX(j),yy=pos.getY(j),zz=pos.getZ(j);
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
    const mesh=new T.Mesh(mergeGeometries(geos),shader(rockVert,rockFrag,{uniforms:{...shared,sky:{value:sky?1:0}}}));
    scene.add(mesh);
  }
  batch(false,island);batch(true,air);
}

