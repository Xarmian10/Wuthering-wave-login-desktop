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

// A single outgoing pulse on the actual bank and mountain triangles. Both
// camera passes sample the same world coordinates, including mesh scale.
const terrainWave=`
  uniform vec4 waveClock, waveBand;
  uniform float shoulder;
  varying float vPath;
  float gridLines(vec2 uv,vec2 footprint){
    vec2 dist=abs(fract(uv+.5)-.5)/footprint;
    vec2 aa=1.-smoothstep(vec2(.0),vec2(.88*max(1.,uHeight/1080.)),dist);
    aa*=1.-smoothstep(vec2(.20),vec2(.61),footprint);
    return max(aa.x,aa.y);
  }
  vec3 terrainWave(vec3 base,vec3 world){
    vec3 p=world-vec3(0.,.71,-5.);
    float r=length(p*vec3(.86,.64,1.));
    // Evaluate both adjacent crests. Even if waves overlap, the dim
    // shoulders don't add up to a second highlight at the cycle seam.
    float phase=waveClock.x, period=waveClock.y;
    float age=mod(phase-waveClock.w-vPath*waveClock.z,period);
    float incoming=period-age;
    float tail=1.-smoothstep(waveBand.x,waveBand.x+waveBand.w,age);
    float lead=1.-smoothstep(waveBand.x,waveBand.x+waveBand.z,incoming);
    float core=gauss(min(age,incoming)/waveBand.y);
    float wave=mix(shoulder*max(tail,lead),1.,core);
    vec2 uv=mat2(.997,-.077,.077,.997)*vec2(p.x,-p.z)/3.2;
    vec2 footprint=max(fwidth(uv),vec2(.0001));
    if(wave<=0.)return base;
    float line=gridLines(uv,footprint);
    line=mix(gridLines(uv*2.,footprint*2.),line,smoothstep(45.,95.,r));
    line=mix(gridLines(uv*4.,footprint*4.),line,smoothstep(9.,26.,r));
    line=mix(gridLines(uv*8.,footprint*8.),line,smoothstep(5.,11.,r));
    float brightness=mix(.88,1.,smoothstep(3.,38.,r))*(1.-.30*lightMix.z);
    vec3 light=mix(rimLight,vec3(.70,1.,.98),.35);
    float intensity=wave*brightness;
    vec3 tint=mix(base,light*vec3(.58,.78,.85),intensity*.19);
    return tint+intensity*line*light*(.43-.23*sat(base.g));
  }`;

const vert=`
  varying vec3 vPos,vN,vWorld;
  varying float vShadow;
  attribute float shade,wavePath;
  varying float vPath;
  void main(){
    vPath=wavePath; vN=normal; vPos=position;vShadow=shade;
    vWorld=(modelMatrix*vec4(position,1.)).xyz;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  }`;
const frag=`
  ${terrainWave}
  varying vec3 vPos,vN,vWorld;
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
    col=terrainWave(col,vWorld);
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
// Filter actual elevation, before normals and occlusion are calculated.
// Keep the long east crest and the west rock spurs, soften the small folds.
function soften(pos,nx,nz,k){
  const stride=nx+1;
  let heights=Float32Array.from({length:pos.count},(_,i)=>pos.getY(i));
  for(const horizontal of [true,false]){
    const radius=horizontal?[6,13,11,7][k]:[2,4,4,3][k];
    const weights=Array.from({length:radius+1},(_,i)=>Math.exp(-3*(i/radius)**2));
    const dst=new Float32Array(pos.count);
    for(let i=0;i<pos.count;i++){
      const n=horizontal?i%stride:Math.floor(i/stride);
      const last=horizontal?nx:nz,step=horizontal?1:stride;
      let sum=0,total=0;
      for(let j=Math.max(-radius,-n);j<=Math.min(radius,last-n);j++){
        const w=weights[Math.abs(j)];
        sum+=heights[i+j*step]*w;total+=w;
      }
      dst[i]=sum/total;
    }
    heights=dst;
  }
  for(let i=0;i<pos.count;i++){
    const side=smooth(.08,.58,Math.abs((i%stride)/nx-.5)*3.11);
    const y=pos.getY(i),strength=(.64+.32*side)*(k===3?.85:1.);
    const gain=1-side*[.13,.19,.12,0][k];
    pos.setY(i,(y+(heights[i]-y)*strength)*gain);
  }
}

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
    return Math.max(.085,.42*v+.58*sum/16);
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
      const slopeTravel=.32+.68*(h+(1-h)*smooth(.90,.975,h));
      const approach=.58*depth+.42*h;
      const blend=smooth(16,39,r)*(.56+.44*smooth(0,.15,h));
      const route=approach+(slopeTravel-approach)*blend;
      path[i]=route*(1-.28*side*smooth(.28,.92,route));
    }
    delete geo.userData.azimuth;
  }
}
export function mountains(scene){
  const terrain=[];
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
    soften(pos,nx,nz,k);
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
    scene.add(mesh);terrain.push(mesh);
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
      attribute float ridge,wavePath;
      varying float vPath;
      void main(){
        vPath=wavePath;stone=ridge;world=(modelMatrix*vec4(position,1.)).xyz;norm=normal;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,`
      ${terrainWave}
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
        gl_FragColor=vec4(terrainWave(col,world),1.);
      }`);
    const shelf=new T.Mesh(bank,m);
    scene.add(shelf);terrain.push(shelf);
  }
  mapRoute(terrain);
}
