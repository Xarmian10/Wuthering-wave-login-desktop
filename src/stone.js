import * as T from 'three';
import {shader,sequence,rockNoise} from './common.js';
import {cameraPitch} from './land.js';
import {focal,stream} from './projection.js';

// Each fractured plate has its own summit, thickness and broken perimeter.
// Outline vertices are in clockwise order in the reference camera.
const plates=[
  [748,439,31,[709,432,733,423,745,425,762,418,772,427,781,443,773,474,746,467,736,456,715,450]],
  [796,457,22,[768,467,784,443,802,437,816,441,821,463,813,475,782,470]],
  [839,422,35,[792,439,809,422,814,406,829,398,836,378,856,383,872,411,866,428,872,445,848,449,837,467,818,462,808,448]],
  [850,369,15,[845,351,862,355,873,370,868,389,852,388,846,378,842,363]],
  [801,388,14,[787,396,790,381,796,374,813,379,821,399,802,402]],
  [870,470,16,[853,482,857,466,867,460,875,452,882,459,880,478,874,486]],
  [899,425,10,[879,435,885,424,902,418,908,411,914,421,911,433,902,430,886,438]],
  [818,313,8,[815,302,826,306,831,315,823,317,818,325,814,319]],
  [712,479,6,[693,475,707,474,719,478,730,476,723,484,708,483]],
  [837,471,10,[824,467,835,460,847,465,844,479,838,482]],
  [901,398,5,[897,401,902,391,907,394,905,402,900,405]],
  [735,501,5,[730,498,735,498,745,504,737,506,731,504]],
  [686,406,6,[677,398,689,401,690,409,684,413]],
  [790,364,6,[783,360,795,354,794,370,787,369]],
  [788,518,6,[779,520,786,514,794,516,797,522]],
  [862,329,3,[860,329,865,325,865,332,863,333]],
  [838,327,3,[836,323,840,325,841,329,836,333]]
];

function shard([cx,cy,height,edge],id){
  const vertices=[],indices=[];
  const steps=Math.ceil(1.1*height),count=edge.length/2;
  for(let i=0;i<count;i++){
    const j=(i+1)%count;
    let row=vertices.length/3;
    for(let k=0;k<=steps;k++){
      const radius=k/steps;
      for(let m=0;m<=k;m++){
        const a=(k-m)/steps,b=m/steps;
        let x=(edge[2*i]-cx)*a+(edge[2*j]-cx)*b;
        let y=(edge[2*i+1]-cy)*a+(edge[2*j+1]-cy)*b;
        let z=height*(1-radius**1.57);
        let rough=0;
        for(let f=1;f<=16;f*=2){
          const n=rockNoise(71*id+(x+.71*y)*f*1.72/height,y*f*1.6/height,z*f/height);
          rough+=(.46-Math.abs(n)+.27*n)/f**1.28;
        }
        vertices.push(x*(1+.067*rough),-y*(1+.067*rough),z+height*.092*rough);
        if(k===steps)continue;
        const t=row+m,u=t+k+1;
        indices.push(t,u+1,u);
        if(m<k)indices.push(t,t+1,u+1);
      }
      row+=k+1;
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}
const rockVert=`
  uniform float uTime;
  attribute float light;
  attribute vec4 orbit;
  varying vec3 vN,vPos,vLocal;
  varying float lit;
  void main(){
    lit=light;vN=normal;
    vec3 p=position;
    vLocal=p;
    if(orbit.w>0.){
      float a=orbit.w+uTime*orbit.z;
      float c=cos(.061*sin(a)),s=sin(.061*sin(a));
      mat2 m=mat2(c,s,-s,c);
      p.xy=m*(p.xy-orbit.xy)+orbit.xy;
      vN.xy=m*vN.xy;
      p+=vec3(.86*cos(a),1.46*sin(a)+.31*sin(1.43*a),.26*sin(a*.8));
    }
    vPos=p;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
  }`;
const rockFrag=`

  varying vec3 vN,vPos,vLocal;
  varying float lit;
  void main(){

    vec3 norm=normalize(vN);
    vec3 view=normalize(-vPos);
    vec3 face=normalize(cross(dFdx(vPos),dFdy(vPos)));
    if(dot(face,norm)<0.)face*=-1.;
    norm=normalize(mix(norm,face,.28));
    vec3 p=vLocal*.093;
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
    vec3 N=normalize(norm-.029*slope/max(.0000001,abs(det)));
    vec3 L=normalize(vec3(-.88,.46,-.19));
    float diff=sat(dot(N,L));
    float up=sat(N.y*.62+.4);
    float fres=pow(1.-sat(dot(view,N)),3.);
    float edge=pow(sat(dot(N,normalize(vec3(.71,.81,-.92)))),3.);
    float albedo=.53+coarse*.35+ridge*.21+cracks*.14+grains*.28+dust*.13;
    albedo*=.77+.28*smoothstep(.22,.55,cracks);
    vec3 col=rockAir*.76+glow*.13+vec3(.047,.031,.064);
    col*=.83+.24*albedo+.08*up+.15*edge;
    col+=snowLight*(.67*pow(diff,1.8)*albedo+.21*fres*diff);
    col=mix(col,snowLight,lit*(.27+.66*diff));
    gl_FragColor=vec4(col,1.);
  }`;


export function stones(scene){
  const rng=sequence(119);
  const pos=[],norm=[],orbit=[],light=[],index=[];
  const small=new T.IcosahedronGeometry(1,0);
  function add(geo,x,y,d,sx,sy,rot,bright,rate){
    const first=pos.length/3;
    const c=Math.cos(rot),s=Math.sin(rot),phase=rng()*6.28+.01;
    const speed=(.086+rng()*.16)*rate,scale=d/focal;
    const ox=(x-800)*scale,oy=(450-y)*scale;
    const a=geo.attributes.position,n=geo.attributes.normal;
    for(let k=0;k<a.count;k++){
      const xx=a.getX(k)*sx,yy=a.getY(k)*sy;
      const z=a.getZ(k)*Math.min(sx,sy);
      pos.push(ox+(c*xx-s*yy)*scale,oy+(s*xx+c*yy)*scale,-d+z*scale);
      norm.push(c*n.getX(k)-s*n.getY(k),s*n.getX(k)+c*n.getY(k),n.getZ(k));
      orbit.push(ox,oy,speed,phase);
      light.push(bright);
    }
    if(geo.index)for(const k of geo.index.array)index.push(first+k);
    else for(let k=0;k<a.count;k++)index.push(first+k);
  }
  plates.forEach((plate,i)=>add(shard(plate,i),plate[0],plate[1],407+rng()*12,1,1,0,i===7?.21:0,i<3?.28:.65));
  // Clustered ribbons and isolated satellite clouds share the same curved
  // centerline as the luminous trail behind them.
  function swarm(count,cx,width,offset,spread,radius,lit){
    for(let i=0;i<count;i++){
      const x=cx+width*(rng()+rng()-1);
      const h=offset+spread*(rng()+rng()+rng()-1.5);
      const y=stream(x,h);
      const r=.44+1.12*radius*rng()**4;
      const shine=lit*(.35+.65*rng());
      add(small,x,y,355+125*rng(),r*(1+rng()),r*(.68+.54*rng()),-.49+.91*(rng()-.5),shine,1);
    }
  }
  swarm(975,767,251,-4,14,1.65,0);
  swarm(593,825,193,51,13,1.75,.12);
  swarm(380,623,255,52,10,1.36,.62);
  swarm(700,487,226,-2,14,1.49,.89);
  swarm(172,510,108,-72,16,2.1,.78);
  swarm(112,718,66,-61,11,2.04,.93);
  swarm(125,813,100,14,94,2.63,.18);
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geometry.setAttribute('normal',new T.Float32BufferAttribute(norm,3));
  geometry.setAttribute('orbit',new T.Float32BufferAttribute(orbit,4));
  geometry.setAttribute('light',new T.Float32BufferAttribute(light,1));
  geometry.setIndex(index);
  const mesh=new T.Mesh(geometry,shader(rockVert,rockFrag));
  mesh.position.set(0,.71,-5);
  mesh.rotation.x=cameraPitch;
  scene.add(mesh);
}
