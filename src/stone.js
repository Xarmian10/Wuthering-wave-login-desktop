import * as T from 'three';
import { mergeVertices,mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {shader,sequence,rockNoise} from './common.js';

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
    let a=.132,f=1.29,jitter=0;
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
  const float sky=1.;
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
    vec3 L=normalize(mix(vec3(-.58,.85,-.28),vec3(-.86,.56,.14),sky));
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
      float haze=.63+.16*smoothstep(82.,148.,-vPos.z);
      col=mix(col*.86+rockAir*.20,mix(rockAir,glow,.37),haze);
      col+=snowLight*.275*pow(diff,2.);
    }
    gl_FragColor=vec4(col,1.);
  }`;

export function stones(scene){
  // Preserve the deterministic asteroid belt independently of the foreground.
  for(let i=0;i<315;i++)rng();
  const air=[
    [.064,.315,110,.053,.102,.056,-.48],[.008,.268,110,.056,.047,.046,.55],
    [-.072,.259,101,.061,.04,.043,-.35],[-.116,.281,99,.031,.025,.026,.42],
    [.137,.227,104,.034,.049,.036,-.25],[-.013,.406,103,.025,.022,.028,.09],
    [.168,.355,94,.037,.015,.022,.59],[-.18,.343,95,.022,.013,.024,-.38],
    [-.156,.22,114,.033,.014,.026,-.25],[.083,.398,108,.021,.036,.02,.21],
    [.033,.328,103,.025,.04,.03,-.52],[.041,.507,108,.017,.024,.016,.31]
  ];
  for(let i=0;i<3950;i++){
    const s=(rng()+rng()-1)*1.03;
    let d=88+rng()*68;
    let h=.309-.477*s-.076*s*s+((rng()+rng()+rng())-1.5)*(.09+.075*rng())*(1.-s*.49);
    let size=.00058+.006*rng()**5;
    if(i<65)size+=.005*rng();
    if(h<.105) continue;
    air.push([s,h,d,size*(.68+rng()),size*(.6+.7*rng()),size,rng()*Math.PI]);
  }
  for(let i=0;i<2390;i++)rng();
  function asteroidBelt(items){
    const geos=[];
    for(const [idx,data] of items.entries()){
      let [x,y,z,rx,ry,rz,rot]=data;
      const d=z;x*=d;y=-.2+y*d;z=10-d;rx*=d;ry*=d;rz*=d;
      const detail=idx<3?29:idx<10?12:rx>.65?1:0;
      const geo=makeStone(detail,idx+910);
      geo.scale(rx,ry,rz);
      geo.rotateY((rng()-.5)*.8);
      geo.rotateZ(rot);
      geo.translate(x,y,z);

      const pos=geo.attributes.position;
      const orbit=new Float32Array(pos.count*4),ao=new Float32Array(pos.count);
      const phase=rng()*6.28+.01, speed=(.09+rng()*.18)*(idx<10?.57:1);
      for(let j=0;j<pos.count;j++){
        orbit[j*4]=x;orbit[j*4+1]=y;orbit[j*4+2]=speed;orbit[j*4+3]=phase;ao[j]=1;
      }
      geo.setAttribute('orbit',new T.BufferAttribute(orbit,4));
      geo.setAttribute('occlusion',new T.BufferAttribute(ao,1));
      geos.push(geo);
    }
    const mesh=new T.Mesh(mergeGeometries(geos),shader(rockVert,rockFrag));
    // Keep debris behind all four ridges, including in the reflected view.
    mesh.scale.setScalar(3.35);
    mesh.position.set(0,-.71*2.35,5*2.35);
    scene.add(mesh);
  }
  asteroidBelt(air);
}
