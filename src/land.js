import * as T from 'three';
import {shared,shader,noise,smooth,clamp} from './common.js';
import {terrainWave} from './grid.js';

// Four overlapping snowfields. Survey points are in a 1280 × 720 view;
// unproject once into slopes, then build real geometry at independent depths.
export const cameraPitch=.261, verticalFov=79;
const profiles=[
  [[-660,330],[-240,385],[-60,410],[50,424],[165,415],[252,401],[286,405],[413,437],[541,457],[681,467],[765,470],[936,457],[1050,440],[1178,401],[1244,405],[1320,422],[1470,405],[1700,360],[1940,320]],
  [[-660,336],[-250,360],[-20,345],[59,368],[114,392],[194,410],[266,419],[362,444],[471,435],[509,442],[570,455],[641,454],[697,461],[788,433],[824,429],[887,445],[992,415],[1020,408],[1104,435],[1210,417],[1320,386],[1590,348],[1950,301]],
  [[-660,182],[-234,222],[-66,257],[15,312],[124,368],[174,346],[222,334],[257,364],[287,351],[334,385],[357,377],[410,403],[482,427],[545,439],[597,442],[677,435],[725,411],[768,403],[796,414],[826,400],[867,387],[940,411],[1044,409],[1160,391],[1290,367],[1520,265],[1950,202]],
  [[-660,-106],[-483,-16],[-330,73],[-196,156],[-94,177],[0,208],[44,239],[117,269],[159,268],[185,277],[227,283],[250,305],[317,340],[363,345],[392,332],[433,354],[452,374],[473,375],[503,403],[542,408],[595,425],[642,424],[700,414],[766,415],[820,389],[866,386],[956,316],[1010,291],[1040,268],[1114,268],[1150,261],[1200,257],[1257,229],[1280,226],[1330,225],[1400,206],[1580,155],[1760,109],[1950,55]]
].map(points=>points.map(([x,y])=>{
  const u=(x-640)*Math.tan(verticalFov*Math.PI/360)/360;
  const v=(360-y)*Math.tan(verticalFov*Math.PI/360)/360;
  const z=Math.cos(cameraPitch)-v*Math.sin(cameraPitch);
  return [Math.atan2(u,z),(Math.sin(cameraPitch)+v*Math.cos(cameraPitch))/Math.hypot(u,z)];
}));
function ridgeShape(a,k){
  const pts=profiles[k];
  let j=1;
  while(j<pts.length-1 && a>pts[j][0])j++;
  const [u,h]=pts[j-1],[v,t]=pts[j];
  const slope=h+(t-h)*clamp((a-u)/(v-u));
  const roughness=[.0015,.004,.006,.006][k]*(a>.4?.55:1);
  return slope+roughness*(noise(47*a,k)+.55*noise(117*a,3+k));
}
function elevation(a,k,z,r,scale,top){
  // Bend the ridge back and forth along the valley, preserving its silhouette.
  const shift=.055*noise(4*a,k)+.013*noise(14*a,k+4);
  const delta=z-1+shift;
  const right=smooth(.28,.65,a);
  const cut=a-delta*(.33+.13*noise(a*5,2));
  const fluting=.076*noise(cut*31,k+delta*3)+.028*noise(cut*69,k+delta*9);
  const wall=clamp(Math.abs(delta)*(delta>0?3.9:[2.6,2.7,2.58,2.7][k]));
  const cross=Math.pow(wall,k===0?1.88:1.28+.32*right);
  const erosion=1+(fluting+.052*noise(a*11,z*7))*(k===0?.34:1);
  return .71/scale + r*top*(1-cross*erosion)-[1.46,2.5,3.8,5][k]*wall**4;
}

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
  varying float vPath;
  varying vec3 vPos,vN,vWorld;
  varying float vShadow;
  uniform float layer;
  void main(){
    if(vPos.y<0.) discard;
    vec3 dir=vWorld-cameraPosition;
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
    normal=normalize(normal-mix(.082,.27,step(.5,layer))*sign(det)*(dFdx(m)*t+dFdy(m)*b)/max(abs(det),.00001));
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
    col=mix(col,snowLight,(.37*right+.02)*(1.-smoothstep(.06,.32,slope)));
    col+=snowLight*.065*right*snow;
    col=mix(col,mix(midSky,shadeIce,.5),.22*smoothstep(.15,.32,slope));
    // Narrow snow chutes split the east wall. A common angular coordinate
    // ties their direction to the channels cut into the underlying mesh.
    float radius=length(vWorld.xz-vec2(0.,-5.));
    float angle=atan(vWorld.x,-5.-vWorld.z);
    float face=1.-sat(normalize(vN).y);
    float crest=rim*pow(1.-sat(dot(normalize(-dir),normalize(vN))),3.);
    if(layer>2.5){
      float cut=angle-.58*slope+.015*(rock-.5)+.002*(tex-.5);
      float fork=fb(vec2(cut*143.,slope*15.))+.18*fb(vec2(cut*360.,slope*47.));
      float channel=abs(sin(cut*49.+1.16*sin(cut*22.)+1.12*fork+.89*rock));
      float ribs=(1.-smoothstep(.0,.48,channel))*smoothstep(.21,.62,fork);
      float east=smoothstep(.35,.76,angle);
      float wall=smoothstep(.12,.29,slope+.12*(rock-.5)+.08*(fork-.5));
      vec3 cliff=mix(basalt,shadeIce,.14+.33*lit+.32*frost+.25*fork);
      col=mix(col,cliff,.78*east*wall);
      col=mix(col,snowLight,east*wall*sat(.43*ribs+.61*smoothstep(.55,.93,fork)+.55*crest));
    }
    if(layer<2.5){
      float seams=fb(vec2(angle*13.+vPos.y*.18,radius*.52));
      float ledges=fb(vec2(angle*24.,slope*128.)+rock*.43);
      float exposedRock=smoothstep(.55,.74,seams*.59+rock*.17+ledges*.24+face*.29);
      float rockBand=smoothstep(.003,.042,slope)*(.84+.16*right);
      col=mix(col,mix(basalt,shadeIce,.23+.24*frost),exposedRock*rockBand*.85);
    }
    // Wind-scoured shelves follow the local relief, with fine ice on top.
    float ledge=fb(vec2(angle*50.,(slope+.024*sin(angle*14.))*186.)+small*.8);
    float abrasion=smoothstep(.55,.79,.53*ledge+.29*rock+.18*tex+.14*face);
    col=mix(col,basalt,.5*abrasion*(1.-.52*right));
    float glacial=fb(vec2(angle*107.,slope*425.)+vec2(frost,small)*.9);
    col*=.92+.16*glacial;
    col=mix(col,basalt,.23*(1.-right)*smoothstep(.01,.17,slope));
    col+=rimLight*max(0.,glacial-.58)*exposed*.32;
    col+=rimLight*max(0.,ledge-.58)*smoothstep(.08,.27,slope)*.41;
    col+=rimLight*(.32+.16*lightMix.y)*crest*(.57+.43*frost);
    col=terrainWave(col,vWorld,vPath);
    gl_FragColor=vec4(col,1.);
  }`;
function soften(pos,nx,nz,k){
  const stride=nx+1;
  let heights=Float32Array.from({length:pos.count},(_,i)=>pos.getY(i));
  for(const horizontal of [true,false]){
    const radius=horizontal?[4,5,4,3][k]:[2,3,2,2][k];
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
    pos.setY(i,y+(heights[i]-y)*strength);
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
    return Math.max(.01,.42*v+.58*sum/16);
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
      const slopeTravel=.26+.74*(h+(1-h)*smooth(.90,.975,h));
      const approach=.45*depth+.55*h;
      const blend=smooth(16,39,r)*(.56+.44*smooth(0,.15,h));
      const route=approach+(slopeTravel-approach)*blend;
      path[i]=route*(1-.38*side*smooth(.28,.92,route));
    }
    delete geo.userData.azimuth;
  }
}
export function mountains(scene){
  const terrain=[];
  [30,53,88,138].forEach((distance,k)=>{
    const nx=k===0?320:640,nz=k===0?58:101;
    const geo=new T.PlaneGeometry(1,1,nx,nz);
    const pos=geo.attributes.position;
    const shadow=new Float32Array(pos.count);
    const scale=[1.51,1.64,1.65,1.64][k];
    for(let j=0;j<=nx;j++){
      const a=(j/nx-.5)*3.11;
      const top=ridgeShape(a,k);
      for(let i=0;i<=nz;i++){
        const z=1.36-i/nz*.85;
        const radius=z*distance*(1+.26*Math.sin(a)**2);
        const height=elevation(a,k,z,radius,scale,top);
        pos.setXYZ(i*(nx+1)+j,Math.sin(a)*radius,height,-Math.cos(a)*radius-5/scale);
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
    mesh.scale.setScalar(scale);
    scene.add(mesh);terrain.push(mesh);
  });
  // Snow-covered tongues of rock extend into the lake on either side.
  // Store both shoreline splines at the exact log-spaced vertex rows.
  // Two bytes per bank allow linear filtering even on basic WebGL devices.
  const nx=150,nz=238;
  const shore=new Uint8Array((nz+1)*4);
  for(const side of [-1,1]){
    const left=side<0;
    // The snowfields run uninterrupted from the foreground to the far shore.
    // Knots store distance along the lake and lateral position of the shore.
    const edge=left?[[1,2.1],[2,2.87],[2.5,3.04],[3,2.84],[4,2.27],[5,2.02],
      [6,1.98],[6.8,2.23],[7.8,3.98],[10,7.23],[13,10.18],[18,10.88],[34,11.8],[60,8]]:
      [[1,2.5],[1.94,3.08],[2.38,3.18],[2.87,3.01],[3.3,3.46],[4,4.89],
      [5,6.42],[6,9.5],[9,16],[15,21],[26,22],[60,25]];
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
      const inner=r+.041*noise(d*2,side)+.017*noise(d*5.7,side);
      const width=Math.round((inner+.12)*65535/32);
      const offset=4*i+(left?0:2);
      shore[offset]=width>>8;shore[offset+1]=width&255;
      for(let j=0;j<=nx;j++){
        const reach=Math.pow(left?1-j/nx:j/nx,1.52)*(8+d)-.09;
        const x=side*(inner+reach);
        const delta=d-(left?5.16:2.85)-.095*Math.abs(x)+.16*noise(.51*x,d*.58);
        const lip=smooth(-.04,.52,reach);
        const ridge=Math.exp(-((delta/(left?.69:.37))**2));
        const bowl=Math.exp(-(((delta+1.9)/.89)**2));
        const rise=smooth(.02,left?3.5:1.55,reach);
        const relief=(left?.205:.099)*ridge+.041*bowl+.028*noise(x*.51,d*.64);
        const high=rise*(relief+.012*noise(x*1.6,d*2.7));
        const bed=.008*reach+.003*noise(x*2.2,d*3.1)+.001*noise(x*7,d*9);
        const h=bed+lip*(high+.039+.012*noise(x*1.75,d*1.2))-(1-lip)*.015;
        pos.setXYZ(i*(nx+1)+j,x,h,z);
        deposit.push(.75*ridge+.16*noise(x*1.28,d*2.9)+.13*noise(x*4,d*7));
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
  varying float vPath;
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
        float drift=fb(st*vec2(1.7,13.)+fine*.31);
        float grain=grit*.13+fine*.19+drift*.14-.23;
        float frost=smoothstep(.04,.26,world.y);
        float bare=smoothstep(.41,.82,stone+.48*(1.-N.y)+grain)*smoothstep(.028,.158,world.y);
        float illumination=smoothstep(.0,.93,light);
        vec3 col=mix(shadeIce*.82,snowLight,.32+.57*illumination+grain);
        vec3 ledge=mix(basalt*.74,shadeIce,.18+.57*light+grain);
        col=mix(col,ledge,bare*.85);
        col+=snowLight*.12*(1.-bare)*smoothstep(.2,.8,light);
        col*=.87+.13*smoothstep(.26,.65,fine);
        col=mix(col,shadeIce,.47*smoothstep(8.,18.,-world.z));
        col+=rimLight*.072*pow(1.-light,4.)*frost;
        col*=.85+.15*smoothstep(.0,.046,world.y);
        float wet=1.-smoothstep(.0,.058,world.y);
        col=mix(col,mix(deepWater,shadeIce,.77),wet*.9);
        col=mix(col,shadeIce,.26*(1.-smoothstep(.0,.13,world.y)));
        float striation=fb(st*vec2(4.,62.)+.55*drift);
        col*=.93+.14*striation;
        col=mix(col,basalt,.21*lightMix.w+.105*lightMix.x);
        gl_FragColor=vec4(terrainWave(col,world,vPath),1.);
      }`);
    const shelf=new T.Mesh(bank,m);
    scene.add(shelf);terrain.push(shelf);
  }
  mapRoute(terrain);
  const texture=new T.DataTexture(shore,nz+1,1);
  texture.minFilter=texture.magFilter=T.LinearFilter;
  texture.needsUpdate=true;
  return texture;
}
