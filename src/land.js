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
function hill(s,d,k,axis){
  const z=d/[30,53,88,138][k]-1;
  const outer=smooth(.04,.77,Math.abs(axis));
  const top=2.3+Math.max(0,outer*.7);
  const a=10*k+2;
  const off=z+.026*noise(4*s+a,3)+.058*Math.sin(10*s+a)+.013*noise(12*s+a,2*z);
  const r=ridge(s*2.25+off*.74,off*1.86,a);
  const rough=.55*r+.45*ridge(s*5+2,off*1.95,a);
  const valley=smooth(.018,.54,Math.abs(axis-.036));
  let scale=[.044,.176,.227,.221][k];
  let shape=.34+.4*valley+outer*.275;
  if(k===1) shape*=.61+.45*smooth(.28,.65,Math.abs(axis));
  if(k===2) shape*=.88+.27*Math.exp(-(((s+.49)*8)**2))+.21*Math.exp(-(((s-.53)*10)**2));
  if(k===3) shape*=.96+.12*Math.sin(s*9);
  let profile=Math.max(0,1.0-Math.abs(off)*(off<0?2.45:3.85));
  let strength=(.81+.236*r+.123*rough+.081*noise(6*s+a,z))*profile;
  const gullies=.042*noise(s*19+2*off,z*7)+.09*noise(s*8-2*off,z*4);
  let elev=scale*shape*(strength+profile*gullies);
  if(k===0){
    elev=(.012+.042*valley+.031*outer)*profile*(.64+.23*noise(s*5,off*4)+.065*r);
    return -1.06+smooth(.79,1.,d/30)*(.89+.41*valley)+elev*d+.11*noise(s*16,z*11);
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
    float d=10.+length(vPos.xz);
    vec2 p=vec2(vPos.x+.23*vPos.y,.89*vPos.z-.54*vPos.y);
    p+=1.2*vec2(fb(p*.23),fb(p*.14+3.45));
    float small=fb(p*1.14);
    float rock=fb(p*.32);
    float tex=fb(p*4.2);
    vec3 normal=normalize(vN);
    float m=.54*small+.7*rock+.29*tex;
    vec3 dp1=dFdx(vPos),dp2=dFdy(vPos);
    vec3 t=cross(dp2,normal),b=cross(normal,dp1);
    float det=dot(dp1,t);
    normal=normalize(normal-mix(.118,.42,step(.5,layer))*sign(det)*(dFdx(m)*t+dFdy(m)*b)/max(abs(det),.00001));
    float side=-vPos.x/sqrt(16.+vPos.x*vPos.x);
    vec3 light=normalize(vec3(side*.82,.42,-.45));
    float diff=sat(dot(normal,light)*.83+.24);
    float snow=smoothstep(.36,.98,normal.y+rock*.52+small*.38+tex*.22-.55);
    float cracks=smoothstep(.30,.69,small*.51+rock*.27+tex*.22);
    vec2 fine=vec2(vPos.x+.14*vPos.z,-vPos.y+.25*vPos.z);
    fine+=.65*fb(fine*.45);
    float frost=fb(fine*vec2(1.6,3.8));
    snow=smoothstep(.09,.95,snow+.57*(frost-.5));
    float flutes=fb(vec2(vPos.x+.6*vPos.y*sign(vPos.x),vPos.z*.23)*.46);
    snow=sat(snow+(flutes-.52)*.66);
    float right=smoothstep(-.05,.52,vPos.x/d);
    float lit=diff*.72+.22*vShadow+.20*(frost-.5);
    float level=clamp(.14+.46*lit+.44*right+.06*cracks,0.,1.);
    vec3 ice=mix(shadeIce,snowLight,level*level);
    vec3 shade=mix(basalt,shadeIce,.13+.27*lit+.18*right);
    vec3 col=mix(shade,ice,snow*(.68+.32*cracks));
    col*=(.81+.19*vShadow)*(.89+.22*frost);
    float s=vPos.x/d;
    float fog=sat(.09+(layer-1.)*.095+.25*exp(-abs(s-.04)*5.));
    float mist=gauss((vPos.y/d-.035)/.062)*(.55+.35*fb(vec2(p.x*.114,p.y*.16)));
    fog=sat(fog+mist*.42);
    vec3 air=mix(shadeIce,glow,.25+.43*gauss(s/.42));
    if(layer<.5){
      col=mix(shadeIce,snowLight,sat(.25*diff+.46*right+.37*(small-.45)+.06));
      col*=.88+.20*rock+.10*tex;
      col*=.76+.24*smoothstep(0.,.77,vPos.y);
      fog=.035+.49*gauss(s/.25)+.14*smoothstep(16.,30.,d);
    }
    if(layer>2.5)fog*=1.-.44*right;
    col=mix(col,air,fog);
    col=mix(col,basalt,.26*(1.-right)*smoothstep(.07,.18,vPos.y/d));
    float low=1.-smoothstep(.04,.18,vPos.y/d);
    col=mix(col,mix(shadeIce,snowLight,.10+.77*right),low*.43);
    if(layer<.5)col*=.9+.08*right;
    float bank=gauss((vPos.y-.95-.25*sin(s*14.))/.73);
    col=mix(col,air*.87,.38*bank*(.6+.4*small));
    col+=glow*.14*gauss(s/.22)*gauss((vPos.y/d-.066)/.085);
    // Grazing cyan light catches exposed, snow-lined ridges.
    float rim=pow(1.-sat(dot(normalize(-dir),normalize(vN))),4.);
    float exposed=smoothstep(.04,.15,vPos.y/d);
    float strata=smoothstep(.52,.72,frost*.55+small*.45);
    col+=rimLight*.38*exposed*(.36*rim+.34*strata*rim+.27*strata*cracks);
    float slope=vPos.y/d;
    col=mix(col,snowLight,(.54*right+.03)*(1.-smoothstep(.06,.32,slope)));
    col+=snowLight*.065*right*snow;
    col=mix(col,mix(midSky,shadeIce,.5),.22*smoothstep(.15,.32,slope));
    if(layer>2.5){
      float gully=fb(vec2(vPos.x-.74*vPos.y,.26*vPos.z)*.15);
      float streak=smoothstep(.49,.72,gully)*smoothstep(.14,.26,slope);
      col=mix(col,snowLight,(.48*streak+.032)*right);
    }
    // A broad travelling light traces the mesh on the upper snowfields.
    vec2 gridPos=vec2(vPos.x+.25*vPos.z+.47*vPos.y,.6*vPos.z-.8*vPos.y);
    gridPos+=.43*sin(gridPos.yx*.37+uTime*.24);
    gridPos*=mix(.67,.31,right);
    vec2 fw=max(fwidth(gridPos),vec2(.0001));
    vec2 edges=(1.-smoothstep(vec2(.0),fw*.83*max(1.,uHeight/960.),abs(fract(gridPos)-.5)))*(1.-smoothstep(vec2(.18),vec2(.5),fw));
    float sweep=gauss((slope-.21-.065*sin(s*4.6+uTime*.32))/.155);
    col+=rimLight*(.03+.38*max(edges.x,edges.y))*sweep*exposed*(1.-lightMix.z*.54);
    gl_FragColor=vec4(col,1.);
  }`;
// A single long ridge bounds the eastern side of the basin. Height is
// specified as rise over radial distance, with erosion below the skyline.
const east=[[0,.141],[.176,.178],[.316,.181],[.41,.206],[.496,.205],
  [.597,.28],[.686,.318],[.766,.355],[.796,.376],[.828,.366],
  [.879,.347],[.932,.342],[.97,.318],[1.014,.341],[1.033,.336],[1.57,.35]];
function escarpment(a,d,radius){
  const k=east.findIndex(p=>p[0]>=a);
  const [u,h]=east[k-1],[v,top]=east[k];
  const slope=h+(top-h)*(a-u)/(v-u)+.002*noise(a*39,2)+.0009*noise(a*125,6);
  const delta=d/138-1+.047*noise(a*4,2)+.015*noise(a*14,3);
  const grooves=.17*noise(a*32+delta*3,delta*6)+.08*noise(a*71,delta*14);
  const wall=Math.min(1,Math.abs(delta)*(delta>0?4.7:2.86));
  const cross=Math.pow(wall,1.52)*(1+grooves);
  return .43+(radius-3)*slope*(1-cross)-2.4*wall**5;
}
export function mountains(scene){
  [30,53,88,138].forEach((distance,k)=>{
    const nx=k===0?230:584,nz=k===0?48:101;
    const geo=new T.PlaneGeometry(1,1,nx,nz);
    const pos=geo.attributes.position;
    const shadow=new Float32Array(pos.count);
    for(let i=0;i<=nz;i++){
      const d=(1.32-i/nz*(k===0?.58:.81))*distance;
      for(let j=0;j<=nx;j++){
        const a=(j/nx-.5)*3.11;
        const axis=Math.sin(a)*1.12;
        const s=a*1.105;
        const radius=(d-7.5)*(1+.26*axis*axis)+(k===0?8:5);
        let height=hill(s,d,k,axis);
        height*=1.055+.88*smooth(.38,1.24,Math.abs(a));
        if(k===3)height+=d*.033*Math.exp(-((a/.4)**2))*smooth(.55,1.,d/distance);
        if(k>0)height+=d*.022*noise(4*s+3*k,6*d/distance)*smooth(.14,.46,Math.abs(a));
        if(a<0&&k>0){
          height*=1+.105*smooth(.8,1.04,-a);
          height*=1-.09*Math.exp(-(((a+.39)*7)**2));
        }
        if(a>0&&k>0){
          const t=smooth(.03,.34,a);
          if(k===3)height+=t*(escarpment(a,d,radius)-height);
          else height*=1-t*(k===2?.35:.26);
        }
        pos.setXYZ(i*(nx+1)+j,Math.sin(a)*radius,height,-Math.cos(a)*radius);
      }
    }
    for(let i=0;i<=nz;i++) for(let j=0;j<=nx;j++){
      const idx=i*(nx+1)+j,sign=j<nx/2?1:-1;
      let block=0;
      for(let step=2;step<=55;step+=2){
        const id=idx+sign*step-(nx+1)*Math.floor(step*.36);
        if(id<0)break;
        const slope=(pos.getY(id)-pos.getY(idx))/(step*distance*3.11/nx);
        block=Math.max(block,slope);
      }
      shadow[idx]=1-smooth(.18,.95,block);
    }
    geo.setAttribute('shade',new T.BufferAttribute(shadow,1));
    geo.computeVertexNormals();
    const material=shader(vert,frag,{uniforms:{...shared,layer:{value:k}}});
    const mesh=new T.Mesh(geo,material);
    mesh.scale.setScalar([1.51,1.64,1.65,1.64][k]);
    scene.add(mesh);
  });
  // Snow-covered tongues of rock extend into the lake on either side.
  for(const side of [-1,1]){
    const left=side<0;
    // The snowfields run uninterrupted from the foreground to the far shore.
    // Knots store distance along the lake and lateral position of the shore.
    const edge=left?[[1,2.1],[2,2.87],[2.5,2.91],[3,2.77],[4,2.35],[5,2.13],
      [6,1.98],[6.8,2.23],[7.8,3.98],[10,7.23],[13,10.18],[18,10.88],[34,11.8],[60,8]]:
      [[1,2.5],[1.94,3.08],[2.38,2.99],[2.87,2.45],[3.3,2.65],[4,4.04],
      [5,6.42],[6,9.5],[9,16],[15,21],[26,22],[60,25]];
    const nx=150,nz=238;
    const bank=new T.PlaneGeometry(1,1,nx,nz);
    const pos=bank.attributes.position;
    const deposit=[];
    for(let i=0;i<=nz;i++){
      const d=Math.pow(60,1-i/nz);
      const z=-5-d;
      const k=Math.max(1,edge.findIndex(pt=>pt[0]>=d));
      const [u,r0]=edge[k-1],[v,r1]=edge[k];
      const tau=(d-u)/(v-u);
      const dr=(j)=>{const a=edge[Math.max(0,j-1)],b=edge[Math.min(edge.length-1,j+1)];return (b[1]-a[1])/(b[0]-a[0]);};
      const r=r0+(r1-r0)*smooth(0,1,tau)+(v-u)*tau*(1-tau)*((1-tau)*dr(k-1)-tau*dr(k));
      const inner=r+.075*noise(d*2,side)+.028*noise(d*5.7,side);
      for(let j=0;j<=nx;j++){
        const reach=Math.pow(left?1-j/nx:j/nx,1.52)*(8+d)-.09;
        const x=side*(inner+reach);
        const delta=d-(left?5.16:2.85)-.124*Math.abs(x)+.16*noise(.51*x,d*.58);
        const lip=smooth(-.04,.52,reach);
        const ridge=Math.exp(-((delta/(left?.69:.37))**2));
        const bowl=Math.exp(-(((delta+1.9)/.89)**2));
        const rise=smooth(.02,left?3.5:1.55,reach);
        const relief=(left?.238:.16)*ridge+.049*bowl+.044*noise(x*.51,d*.64);
        const high=rise*(relief+.012*noise(x*1.6,d*2.7));
        const bed=.009*reach+.007*noise(x*2.2,d*3.1)+.003*noise(x*7,d*9);
        const h=bed+lip*(high+.039+.012*noise(x*1.75,d*1.2))-(1-lip)*.015;
        pos.setXYZ(i*(nx+1)+j,x,h,z);
        deposit.push(.75*ridge+.22*noise(x*1.28,d*2.9)+.13*noise(x*4,d*7));
      }
    }
    bank.setAttribute('ridge',new T.Float32BufferAttribute(deposit,1));
    bank.computeVertexNormals();
    const m=shader(`
      varying vec3 world,norm;
      varying float stone;
      attribute float ridge;
      void main(){
        stone=ridge;world=position;norm=normal;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,`
      varying vec3 world,norm;
      varying float stone;
      void main(){
        if(world.y<0.)discard;
        vec2 st=world.xz;
        float fine=fb(st*vec2(4.,8.));
        float grit=fb(st*vec2(12.,18.)+fine*.36);
        vec3 N=normalize(norm);
        vec3 L=normalize(vec3(-.34*sign(st.x),.60,-.79));
        float light=sat(dot(N,L)+.12*(fine-.5));
        float grain=grit*.22+fine*.25-.23;
        float frost=smoothstep(.04,.26,world.y);
        float bare=smoothstep(.41,.82,stone+.48*(1.-N.y)+grain)*smoothstep(.028,.158,world.y);
        float illumination=smoothstep(.0,.93,light);
        vec3 col=mix(shadeIce*.82,snowLight,.35+.66*illumination+grain);
        vec3 ledge=mix(basalt*.74,shadeIce,.18+.57*light+grain);
        col=mix(col,ledge,bare*.85);
        col+=snowLight*.12*(1.-bare)*smoothstep(.2,.8,light);
        col*=.87+.13*smoothstep(.26,.65,fine);
        col=mix(col,shadeIce,.47*smoothstep(8.,18.,-world.z));
        col+=rimLight*.072*pow(1.-light,4.)*frost;
        col*=.80+.20*smoothstep(.0,.046,world.y);
        col=mix(col,basalt,.21*lightMix.w+.105*lightMix.x);
        gl_FragColor=vec4(col,1.);
      }`);
    const shelf=new T.Mesh(bank,m);
    scene.add(shelf);
  }
  const geo=new T.PlaneGeometry(Math.PI,22,164,45);
  const mat=shader(`
    varying vec3 vPos;varying vec2 vGrid;
    uniform float uTime;
    void main(){
      float dist=position.y+32.;
      float x=sin(position.x)*dist;
      float w=abs(sin(position.x));
      float y=1.07+6.64*w*w+.45*sin(.119*x+.074*dist+uTime*.22)
             +.31*sin(x*.3-dist*.29+uTime*.32)+.189*(dist-26.);
      vPos=vec3(sin(position.x)*(dist-7.5),y,-cos(position.x)*(dist-7.5));
      vGrid=vec2(x+.32*dist+.68*sin(x*.31+uTime*.22),dist+.65*sin(x*.45+.22*dist+uTime*.32))*.82;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(vPos,1.);
    }`,`
    varying vec3 vPos;varying vec2 vGrid;
    void main(){
      vec2 fw=max(fwidth(vGrid),vec2(.0001));
      vec2 lines=abs(fract(vGrid-.5)-.5)/fw;
      vec2 line=(1.-smoothstep(vec2(.0),vec2(.83*max(1.,uHeight/900.)),lines))*(1.-smoothstep(vec2(.19),vec2(.85),fw));
      float a=max(line.x,line.y);
      float x=abs(vPos.x/length(vPos.xz));
      float envelope=gauss((length(vPos.xz)-23.)/6.5)*(.96-.96*smoothstep(.55,.95,x));
      float shimmer=.58+.42*gauss(sin(.128*vPos.x+.09*vPos.z+uTime*.24)*3.1);
      gl_FragColor=vec4(rimLight,envelope*shimmer*(.4*a+.064)*(.98-.55*lightMix.z));
    }`,{transparent:true,side:T.DoubleSide,depthWrite:false,blending:T.AdditiveBlending});
  const field=new T.Mesh(geo,mat);
  field.scale.setScalar(1.54);
  scene.add(field);
}
