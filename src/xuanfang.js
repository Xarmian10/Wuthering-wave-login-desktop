import * as T from 'three';
import {sequence,shader} from './common.js';
import {projection,focal,cameraPitch,cityFocus as focus,cityDepth} from './projection.js';

// Reference axes for the suspended vault and the terraces beneath it.
export const cityTilt=.16;
export const lipTilt=y=>cityTilt*Math.min(1,Math.max(.36,(y-125)/283));
const recede=(x,y,r)=>[(focus[0]-x)*(1-r),(focus[1]-y)*(1-r)*(x<670 ? .84 : 1)];
const slope=cityTilt.toFixed(3);
const cityLow=`vec3(.168,.228,.264)*lightMix.x+vec3(.533,.792,.9)*lightMix.y+vec3(.88,.478,.283)*lightMix.z`;
const cityLight=`
  const float tilt=${slope};
  vec2 cityFrame(vec2 q){
    return vec2(q.x-tilt*q.y,q.y+tilt*q.x);
  }
  vec3 illumination(){
    return lightMix.x*vec3(.787,.923,1.)+lightMix.y*vec3(.76,.966,1.)
      +lightMix.z*vec3(1.,.736,.404)+lightMix.w*vec3(.48,.715,1.)
      +lightMix.w*(lightMix.x*vec3(-.18,.31,.12)+lightMix.z*vec3(-.48,-.08,.52));
  }
  vec3 glass(){
    return lightMix.x*vec3(.324,.545,.589)+lightMix.y*vec3(.314,.664,.81)
      +lightMix.z*vec3(.511,.372,.348)+lightMix.w*vec3(.18,.37,.681)
      +lightMix.w*(lightMix.x*vec3(-.18,.24,.21)+lightMix.z*vec3(-.43,-.06,.45));
  }
  float emission(float seed,float spill){
    float phase=.5+.5*sin(uTime*2.094395+seed*79.);
    return (.13+.51*seed+.049*phase+.38*spill)*(.91-.31*lightMix.y);
  }
  vec3 radiance(vec2 p){
    vec2 uv=cityFrame(p-vec2(${focus.join('.,')}.));
    float h=uv.y,x=uv.x;
    float pulse=.969+.031*sin(2.094395*uTime);
    float beam=.58*gauss(h/14.)*gauss(x/325.)+.26*gauss(h/2.1)*gauss(x/265.);
    beam+=.61*gauss(x/8.)*gauss((h+38.)/104.)+.82*gauss(x/1.82)*gauss((h+27.)/63.);
    beam+=.37*gauss(length(vec2(x*.51,h))/36.);
    float fan=gauss(x/347.)*gauss((h+54.)/126.);
    float strength=dot(lightMix,vec4(1.,.60,.67,.69));
    float lateral=gauss((x-271.)/166.)*gauss((h+7.)/42.);
    vec3 haze=glass()*(.41*fan+.31*gauss(length(vec2(x*.59,h))/120.));
    haze+=vec3(.34,.392,.5)*lightMix.x*lateral;
    return (haze+illumination()*beam+vec3(.86,.91,1.)*gauss(length(uv)/18.))*pulse*strength;
  }
`;

function sky(scene){
  const mat=shader(`
    varying vec3 ray;
    void main(){
      vec4 world=modelMatrix*vec4(position,1.);
      ray=world.xyz-cameraPosition;
      vec4 clip=projectionMatrix*viewMatrix*world;
      gl_Position=clip.xyww;
    }`,`
    varying vec3 ray;
    ${projection}
    ${cityLight}
    float dust(vec2 p,float seed){
      vec2 cell=floor(p);
      vec2 offset=vec2(rand(cell+seed),rand(cell+seed+8.));
      vec2 delta=fract(p)-.14-.72*offset;
      float scale=max(.042,fwidth(p.y)*.48);
      float b=rand(cell+seed+17.);
      return gauss(length(delta)/scale)*pow(b,6.)*(.72+.28*sin(.85*uTime+seed+cell.x*2.7));
    }
    void main(){
      vec3 r=normalize(ray);
      vec2 a=vec2(atan(r.x,-r.z),asin(clamp(r.y,-1.,1.)));
      vec2 drift=vec2(uTime*.00093,0.);
      vec2 p=composition(r);
      float v=sat((p.y-24.)/518.);
      vec3 col=mix(vec3(.065,.079,.119),vec3(.138,.218,.347),v*v);
      float clouds=fBm(a*vec2(3.8,6.)+drift);
      float mist=fBm(a*vec2(8.,14.)+clouds*3.1-drift);
      col*=.79+.41*clouds;
      col+=vec3(.12,.17,.26)*gauss((p.y-348.)/106.)*sat(abs(p.x-800.)/560.)*mist;
      vec2 q=p-vec2(800.,489.);
      vec3 high=vec3(.056,.083,.089)*lightMix.x+vec3(.063,.208,.306)*lightMix.y+vec3(.123,.115,.196)*lightMix.z;
      vec3 low=${cityLow};
      float sun=gauss((p.x-1118.)/450.)*gauss((p.y-323.)/183.);
      vec3 atmosphere=mix(high,low,v*v)*(.81+.37*clouds);
      atmosphere+=.31*mist*(high+low)*smoothstep(.2,.82,v);
      atmosphere+=sun*(.12+mist*.33)*(lightMix.y*vec3(.64,.89,1.)+lightMix.z*vec3(1.,.8,.46));
      col=col*lightMix.w+atmosphere;
      // The eastern horizon lights first. At twilight only the lowest
      // cloud bank holds warm light while the zenith cools.
      float eastLight=gauss((p.x-1010.)/345.)*gauss((p.y-376.)/106.);
      col+=lightMix.x*lightMix.w*eastLight*vec3(.38,.57,.55)*(.46+.83*mist);
      col+=lightMix.z*lightMix.w*(vec3(-.18,-.055,.21)*(1.-v)
           +vec3(.77,.24,.09)*gauss((p.y-427.)/51.)*(.23+.77*mist));
      // Long filaments on the outer arcs frame a denser star cloud.
      vec2 st=p-vec2(771.,112.);
      vec2 warp=vec2(clouds,mist)-.5;
      vec2 skyPos=st+warp*121.;
      float arc=skyPos.y-20.+.61*(skyPos.x+478.);
      float west=gauss(arc/29.)*gauss((st.x+478.)/105.);
      float east=gauss((skyPos.y-45.+.63*(skyPos.x-576.))/29.)*gauss((st.x-576.)/102.);
      float arch=gauss(length(skyPos*vec2(.71,1.))/89.);
      float haze=gauss(length(st*vec2(.48,1.))/180.);
      float grain=fb(st*.25+drift);
      float flecks=n(st*.79);
      float billow=fb(skyPos*.075+drift*2.)+.55*(grain-.5);
      vec2 swirls=vec2(st.x,(st.y+.61*st.x)+15.*billow+46.*warp.x);
      float filament=fb(swirls*vec2(.043,.19)+warp*2.);
      float veil=sat(.52+1.12*(filament-.5)+.95*(billow-.5));
      float cloudLight=arch*pow(sat(billow+.36*(flecks-.5)),2.4)+
        (west+east)*veil*veil*(.41+.72*grain);
      vec3 nebula=dayColors(vec3(.59,.716,.751),vec3(.32,.63,.82),vec3(.68,.52,.49))+lightMix.w*vec3(.32,.49,.79);
      float clear=dot(lightMix,vec4(1.,.12,.26,.63));
      col+=nebula*clear*(.28*haze*(.41+mist)+.47*cloudLight+.28*arch*billow+.20*(west+east));
      float stars=dust(st/13.,27.)+.7*dust(st/5.3,719.);
      col+=vec3(.85,.94,1.)*stars*clear*(.48+1.03*haze+1.62*cloudLight)*(1.-v);
      float below=cityFrame(q).y;
      col+=radiance(p)*(1.-.52*lightMix.y-.24*lightMix.z)*(1.-.64*smoothstep(8.,44.,below));
      col-=max(vec3(0.),col-.86)*.51*lightMix.y;
      gl_FragColor=vec4(col,1.);
    }`,{side:T.BackSide,depthWrite:false});
  addCityMesh(scene,'Firmament',new T.SphereGeometry(2400,64,32),mat,10);
}

// Lift a surveyed point into city-local space. Each prism has two
// independently positioned rims, ordered counterclockwise from lower left.
const point=(x,y,d)=>[(x-800)*d/focal,(450-y)*d/focal,-d];
const tilted=(u,v,d)=>point(focus[0]+u+cityTilt*v,focus[1]+v-cityTilt*u,d);
function solids(attribute){
  const pos=[],uv=[],data=[],indices=[];
  function face(a,b,c,d,values,reverse=false){
    const i=pos.length/3;
    pos.push(...a,...b,...c,...d);
    uv.push(0,0,1,0,1,1,0,1);
    data.push(...values,...values,...values,...values);
    if(reverse)indices.push(i,i+2,i+1,i,i+3,i+2);
    else indices.push(i,i+1,i+2,i,i+2,i+3);
  }
  return {
    prism([a,b,c,d],[e,f,g,h],wall,side,base,roof){
      face(a,b,c,d,wall);
      face(b,f,g,c,side);
      face(a,e,h,d,side,true);
      face(a,b,f,e,base,true);
      face(d,c,g,h,roof);
      face(e,f,g,h,wall,true);
    },
    geometry(){
      const geo=new T.BufferGeometry();
      geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
      geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
      geo.setAttribute(attribute,new T.Float32BufferAttribute(data,4));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      return geo;
    }
  };
}

// Column rims converge on the city axis. The lit gaps in the reference
// are narrow near the beam and widen into a stepped trench on the right.
export function lowerColumns(){
  const rng=sequence(38302);
  const rows=[0,3.1,6.4,10.8,16.5,24.5,36,53,79,120,210,360];
  const cells=[];
  for(let j=1;j<rows.length;j++){
    const near=rows[j],far=rows[j-1];
    const span=Math.ceil(620/((far+6)*1.18));
    for(let i=-span;i<span;i++){
      const seed=rng(),h=(near+far)/2,u=(i+.5)*(h+6)*1.18;
      const trench=(j===3&&u>75&&u<165)||(j===4&&u>115&&u<200)
        ||(j===5&&u>204&&u<246)||(j===6&&u>131&&u<196);
      const opening=(j===3&&i===6)||(j===4&&i===7)||(j===5&&i===8)||(j===6&&i===3);
      if(opening)continue;
      // In the backlit left and centre lanes the tops stay nearly level.
      // The outer rows expose a few full risers and clusters of short piers.
      const drop=trench ? .66+.34*seed :
        (u>45&&u<315&&seed<.22) ? .27+seed : seed*.066;
      const rise=(near-far)*drop+.48*Math.max(0,seed-.52);
      cells.push({i,j,near,far,rise,seed});
    }
  }
  return cells;
}

function causeway(scene){
  const paving=solids('paving');
  const scale=1+cityTilt**2;
  for(const {i,near,far,rise,seed} of lowerColumns()){
    const rim=h=>{
      const d=250+146*75/(h+75);
      const width=(h+6)*1.18;
      const corner=(k,y)=>tilted(k*width/scale,(h+y*focal/d)/scale,d);
      const base=18+.34*near;
      const top=rise*320/focal;
      return [corner(i+.022,base),corner(i+.978,base),corner(i+.978,top),corner(i+.022,top)];
    };
    const face=kind=>[kind,seed,rise/(near-far),near];
    paving.prism(rim(near),rim(far),face(0),face(1),face(0),face(2));
  }
  const mat=shader(`
    attribute vec4 paving;
    varying vec3 local;
    varying vec2 faceUV;
    varying vec4 cell;
    void main(){
      local=position;
      faceUV=uv;
      cell=paving;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,`
    varying vec3 local;
    varying vec2 faceUV;
    varying vec4 cell;
    ${cityLight}
    void main(){
      vec2 p=vec2(800.,450.)+vec2(local.x,-local.y)*${focal.toFixed(5)}/(-local.z);
      vec2 q=cityFrame(p-vec2(800.,489.));
      float h=max(0.,q.y),seed=cell.y;
      vec2 footprint=max(fwidth(faceUV),vec2(.0001));
      vec2 edge=min(faceUV,1.-faceUV)/footprint*900./uHeight;
      float beam=gauss(q.x/(53.+h*.81))*gauss(h/64.);
      float haze=gauss(q.x/245.)*gauss(h/58.);
      float scatter=gauss(q.x/107.)*gauss(h/30.);
      vec3 light=mix(illumination(),vec3(.89,.952,1.),.34);
      vec3 tint=glass()*.66+${cityLow}*.13;
      float bands=n(vec2(q.x*.079+seed*.32,h*.021+.023*uTime));
      float reflection=n(vec2(q.x*.36+seed*.2,h*.034));
      float reflected=.59*bands+.99*pow(reflection,5.);
      float shininess=.77+.33*seed;
      float high=step(1.5,cell.x);
        float gloss=gauss(edge.y/.63)*(.25+.75*faceUV.y);
      float join=gauss(edge.x/.48);
      float corner=gauss(length(edge)/.92);
      float facet=.46+.3*step(.5,cell.x)+.24*high;
      vec3 col=tint*(.76+.28*seed+.17*faceUV.y)*facet;
      col+=light*high*(.074*haze+.11*beam+.09*scatter+(.093+.53*beam)*reflected)*shininess;
        col+=light*high*gloss*(.045+.22*beam)*(.46+.54*seed);
      col*=1.-.51*smoothstep(.09,.89,cell.z);
      col*=1.-.45*join;
      col+=light*(.26+.58*seed)*corner*(.59+.77*beam);
      col+=light*gauss(edge.x/.55)*.17*(1.-high)*faceUV.y;
      col+=radiance(p)*(.52+.38*high)*(1.-.68*smoothstep(9.,42.,h));
        col+=light*(.26*gauss(h/8.)*gauss(q.x/340.)+.23*scatter);
      col-=max(vec3(0.),col-.86)*(.31+.27*lightMix.y);
      gl_FragColor=vec4(col,smoothstep(.0,14.,h));
    }`,{transparent:true});
  addCityMesh(scene,'Causeway',paving.geometry(),mat,11);
}

// Lower front edges, widths, lengths and front/back depth ratios.
const landmarks=[
  [341,328,95,115,.89],[486,318,90,153,.82],[580,234,113,154,.82],
  [711,287,52,147,.79],[766,335,29,116,.86],[844,266,40,164,.80],
  [1037,318,61,192,.755],[1153,238,77,179,.85],[1140,151,29,108,.84],
  [1226,203,51,127,.85],[1174,369,44,174,.963],[1347,185,51,115,.81],
  [541,426,74,92,.79],[646,421,48,124,.84],[704,405,21,80,.79],
  [894,407,45,139,.78],[955,383,43,126,.86],[1077,407,44,129,.943],
  [1042,401,19,74,.936],[1020,418,30,72,.944],[1002,410,14,82,.914],
  [1102,367,21,104,.92],[1115,349,17,87,.928],[908,343,24,94,.84],
  [673,256,24,162,.899],[750,329,29,164,.925],[469,214,74,145,.993],
  [1089,389,30,128,.959],[1124,378,39,137,.965],[1163,351,19,130,.956]
];

function addCityMesh(scene,name,geometry,material,order){
  material.forceSinglePass=true;
  const mesh=new T.Mesh(geometry,material);
  mesh.name='Xuanfang.'+name;
  mesh.position.set(0,.71,-5);
  mesh.rotation.x=cameraPitch;
  mesh.renderOrder=order;
  scene.add(mesh);
  return mesh;
}

// The UE bake and the live mesh address the same plate in the optical atlas.
// Give the wide foreground ends more texels and pad every tile for filtering.
export const interiorSize=2048;

// Trace the finite segment from the core to a corner through the other
// prisms. A change of basis makes each oblique prism a unit cube.
function coreExposure(geometry){
  const {position,normal}=geometry.attributes;
  const lamp=new T.Vector3(...point(...focus,cityDepth));
  const boxes=[];
  for(let i=0;i<position.count;i+=24){
    const vertex=k=>new T.Vector3().fromBufferAttribute(position,i+k);
    const origin=vertex(0),axis=k=>vertex(k).sub(origin);
    const basis=new T.Matrix4().makeBasis(axis(1),axis(15),axis(3)).setPosition(origin).invert();
    const a=lamp.clone().applyMatrix4(basis);
    boxes.push({m:basis.elements,start:[a.x,a.y,a.z]});
  }
  function visibility(dir,self){
    let absorption=0;
    for(let j=0;j<boxes.length;j++){
      if(j===self)continue;
      const {m,start}=boxes[j];
      let low=0,high=1;
      for(let k=0;k<3;k++){
        const d=m[k]*dir.x+m[k+4]*dir.y+m[k+8]*dir.z;
        if(Math.abs(d)<1e-8){
          if(start[k]<0||start[k]>1){high=0;break;}
        }else{
          const a=-start[k]/d,b=(1-start[k])/d;
          low=Math.max(low,Math.min(a,b));
          high=Math.min(high,Math.max(a,b));
          if(high<=low)break;
        }
      }
      if(high>low)absorption+=Math.min(.78,(high-low)*dir.length()*.046);
      if(absorption>4)break;
    }
    return Math.exp(-absorption);
  }
  const light=new Float32Array(position.count),n=new T.Vector3();
  for(let j=0;j<boxes.length;j++){
    const corners=new Map();
    for(let k=j*24;k<(j+1)*24;k++){
      const dir=new T.Vector3().fromBufferAttribute(position,k).sub(lamp);
      const key=dir.toArray().join(',');
      if(!corners.has(key))corners.set(key,visibility(dir,j));
      const facing=-n.fromBufferAttribute(normal,k).dot(dir.normalize());
      light[k]=corners.get(key)*(.14+.86*Math.max(0,facing));
    }
  }
  geometry.setAttribute('coreExposure',new T.BufferAttribute(light,1));
}

export function vaultGeometry(){
  const random=sequence(33173);
  const blocks=[];
  for(let i=0;i<196;i++){
    const t=(i+random())/196;
    const spread=102+337*t,dx=(random()*2-1)*spread;
    const x=800+dx,y=485-cityTilt*dx-(39+random()*143)*t-46*t*t-random()*17;
    const w=4+(10+32*t)*(.12+random()**2),h=(35+random()*223)*(.28+.88*t);
    blocks.push([x,y,w,h,.77+.18*random(),466-126*t,random()]);
  }
  // A second row reaches down to the tilted ground at the far end.
  for(let i=0;i<78;i++){
    const dx=(random()-.5)*422;
    blocks.push([800+dx,486-cityTilt*dx-26*random(),3+random()*15,11+random()*68,.92+.06*random(),328,random()]);
  }
  for(const [x,y,w,h,r] of landmarks){
    // Wide hanging blocks are in front of the narrow slivers flanking them.
    blocks.push([x,y,w,h,r,328-.46*w+random()*6,random()]);
  }
  blocks.sort((a,b)=>b[5]-a[5]);
  const columns=solids('info');
  // Preserve width and length in 3D. The farther section occupies fewer
  // pixels, especially on the large glass ends above the left ridge.
  for(const [x,y,w,h,ratio,d,seed] of blocks){
    const rim=(r)=>{
      const [dx,dy]=recede(x,y,r);
      const corner=(a,b)=>point(x+dx+r*(a-cityTilt*b),y+dy-r*(lipTilt(y)*a+b),d/r);
      return [corner(-w/2,0),corner(w/2,0),corner(w/2,h),corner(-w/2,h)];
    };
    const wall=[0,seed,d,w],side=[1,seed,d,w],pane=[2,seed,d,w];
    columns.prism(rim(1),rim(ratio),wall,side,pane,wall);
  }
  const geometry=columns.geometry();
  coreExposure(geometry);
  const lookup=new T.BufferAttribute(new Float32Array(geometry.attributes.position.count*2),2);
  const order=blocks.map((_,i)=>i).sort((a,b)=>blocks[b][2]-blocks[a][2]);
  for(const [rank,i] of order.entries()){
    const [start,width,height,offset]=rank<8?[0,512,256,0]:rank<64?[8,256,128,512]:[64,96,48,1408];
    const across=Math.floor(interiorSize/width);
    const x=(rank-start)%across*width,y=offset+Math.floor((rank-start)/across)*height;
    if(y+height>interiorSize)throw Error('Expand the vault atlas for the new columns');
    for(let k=i*24+12;k<i*24+16;k++){
      const u=geometry.attributes.uv.getX(k),v=geometry.attributes.uv.getY(k);
      lookup.setXY(k,(x+3+u*(width-6))/interiorSize,(y+3+v*(height-6))/interiorSize);
    }
  }
  geometry.setAttribute('interiorUV',lookup);
  return {blocks,geometry};
}

function vault(scene){
  const {blocks,geometry}=vaultGeometry();
  const mat=shader(`
    attribute vec4 info;
    attribute vec2 interiorUV;
    attribute float coreExposure;
    varying float direct;
    varying vec2 opticalUV;
    varying vec2 faceUV;
    varying vec3 localPosition;
    varying vec4 facet;
    void main(){
      vec3 a=position;
      localPosition=a;
      opticalUV=interiorUV;
      direct=coreExposure;
      faceUV=uv;
      facet=info;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(a,1.);
    }`,`
    varying vec2 faceUV;
    varying vec3 localPosition;
    varying vec4 facet;
    varying vec2 opticalUV;
    varying float direct;
    ${cityLight}

    uniform sampler2D uOptics,uBeams,uInterior;
    // R is the transmitted share, G holds the concentrated reflections,
    // B describes the strata encountered on the two segments of the ray.
    vec3 pane(vec2 q,vec2 uv,vec2 edge,vec3 tint,vec3 source,float seed,float drive,out float clarity,out vec3 reflection){
      vec2 footprint=fwidth(opticalUV)*${interiorSize}.;
      float lod=clamp(log2(max(.5,max(footprint.x,footprint.y))),0.,1.6);
      vec3 trace=textureLod(uInterior,opticalUV,lod).rgb;
      float t=uv.y;
      float path=-log(max(.026,trace.r));
      float facetLight=trace.b-.48;
      vec2 sheet=q/vec2(253.,314.)+vec2(seed,seed*4.);
      vec3 front=texture2D(uOptics,sheet).rgb;
      vec2 bend=vec2(.062*facetLight-.012*path,.036*trace.r);
      vec3 inner=texture2D(uOptics,sheet+bend).rgb;
      float split=trace.g;
      float edgeRay=gauss(edge.y/.56)*(.4+.6*t)+gauss(edge.x/.58)*.32;
      float slope=mix(.56,1.,smoothstep(0.,1.,t));
      float exitLight=(.41+.59*t)*(.66+.34*trace.r);
      float strength=.64+.46*drive;
      vec3 transmission=exp(-vec3(1.68,.94,.52)*path);
      vec3 col=tint*(.474+.23*slope+.30*facetLight+.074*(front.r-.5));
      col+=source*(.066+.102*t+.044*(inner.b-.5)+.045*facetLight);
      col+=source*transmission*(.143+.091*drive)*slope;
      // One continuous reflection in the front wall, another behind it.
      float glint=front.g*(.26+.74*t)+inner.g*inner.g*.6*exitLight;
      vec3 beam=mix(source,vec3(.89,.99,1.),.38*lightMix.w);
      reflection=beam*(split*(.23+.41*exitLight)+.27*glint)*strength;
      // The lip reflects the shaft's long edges. Resolve the glint and
      // its displaced darker twin at the current pixel footprint.
      float lane=q.x/22.+seed*6.1;
      float k=floor(lane),r=rand(vec2(k,seed));
      float pos=(fract(lane)-.23-.48*r)*22.+.55*facetLight;
      float pixel=max(.25,.55*fwidth(q.x));
      float hair=gauss(pos/(.22+pixel))+.46*gauss((pos+1.41)/(.18+pixel));
      float broken=smoothstep(.24,.74,front.b+.31*facetLight+.16*t);
      float line=hair*min(1.,.53/pixel)*broken*(.1+.90*r);
      reflection+=beam*line*(.28+.39*t);
      float sparkle=smoothstep(.6,.93,inner.b)*smoothstep(.52,.79,front.b+.15*split);
      reflection+=beam*sparkle*(.18+.26*trace.b);
      col*=1.-.18*gauss((pos-.88)/(.48+pixel))*broken;
      col+=vec3(.098,.154,.14)*smoothstep(.59,.91,t)*trace.b*lightMix.w;
      col+=source*edgeRay*(.14+.32*drive)*(.55+front.g+trace.b);
      col+=source*(.25+.44*drive)*gauss(length(edge)/1.1);
      col+=vec3(.023,.021,-.007)*lightMix.w;
      clarity=trace.r*(1.-split)*(.18+.42*(1.-trace.b));
      float amount=.75+.25*smoothstep(.1,.46,drive);
      reflection*=amount;
      return col*amount;
    }
    vec3 wall(vec2 q,vec2 uv,vec2 edge,vec3 tint,vec3 source,float seed,float drive,float side){
      vec2 sheet=q/vec2(253.,314.)+vec2(seed,seed*4.);
      vec3 film=texture2D(uOptics,sheet).rgb;
      vec2 cell=q/vec2(21.,59.)+seed*13.;
      cell.y+=rand(vec2(floor(cell.x),seed));
      float slab=rand(floor(cell));
      float reflected=gauss(uv.y*5.)*(.17+.83*film.b);
      vec3 stone=mix(vec3(.095,.12,.141),tint*.31,.25+.31*side);
      vec3 col=stone*(1.04+.21*seed+.02*side);
      col+=tint*(.059*side+.061*(film.r-.5)+.047*(slab-.48));
      float seam=gauss((fract(cell.y)-.5)/.008)*smoothstep(.64,.97,slab);
      col+=source*(.072*seam+.23*film.g*film.g+.05*reflected)*(.16+.76*side)*(.47+drive);
      float glint=gauss(edge.x/.42)*(.2+.75*film.b)*(.14+.29*drive+.41*reflected);
      col+=source*glint*(.32+.62*side)*(.48+1.23*film.b);
      col+=source*gauss(length(edge)/1.07)*.53*(.21+reflected);
      return col;
    }

    void main(){
      // Divide after interpolation to keep internal rays straight
      // between the front and recessed edge of the glass.
      vec2 p=vec2(800.,450.)+vec2(localPosition.x,-localPosition.y)*${focal.toFixed(5)}/(-localPosition.z);
      float seed=facet.y;
      float far=smoothstep(302.,467.,facet.z);
      float broad=smoothstep(13.,83.,facet.w);
      float under=step(1.5,facet.x);
      float side=step(.5,facet.x)-under;
      vec2 q=cityFrame(p-vec2(800.,489.));
      float halo=gauss(length(vec2(.74*q.x,q.y))/94.);
      float spill=gauss(length(vec2(.65*q.x,q.y))/220.);
      float drive=emission(seed,spill);
      vec2 edge=min(faceUV,1.-faceUV)/max(fwidth(faceUV),vec2(.0001));
      edge/=max(.86,uHeight/1070.);
      vec3 tint=glass();
      vec3 source=mix(illumination(),vec3(.85,.962,1.),.24+.17*under);
      float clarity=0.;
      vec3 reflection=vec3(0.);
      vec3 c=under>.5?pane(q,faceUV,edge,tint,source,seed,drive,clarity,reflection)
                       :wall(q,faceUV,edge,tint,source,seed,drive,side);
      // A soft volume between rows lifts the far silhouettes without
      // erasing the dark walls immediately in front of them.
      float day=lightMix.y+.7*lightMix.z;
      vec3 air=tint*(.64+.24*day)+source*(.09+.23*spill);
      float backlight=gauss(q.x/360.)*gauss((q.y+122.)/200.);
      float transmission=dot(lightMix,vec4(1.,.36,.48,.56));
      c+=tint*(.035+.126*day+.13*spill);
      c+=transmission*(source*.046+tint*.19)*backlight*(1.-.95*broad);
      c*=1.-.105*broad*(1.-side)*(.88+.12*under);
      c+=vec3(.085,.094,.047)*lightMix.x*(1.-under)*(.38+.62*seed);
      c=mix(c,air,far*(.15+.19*spill));
      float flank=smoothstep(92.,302.,abs(q.x));
      c*=1.-.13*flank*(1.-under)*lightMix.x;
      c+=radiance(p)*(.23+.11*under+.076*far-.12*broad+.23*flank)*(1.-.28*day);
      c+=source*(.058+.15*seed)*halo+source*.043*lightMix.x*backlight;
      c+=vec3(.48,.25,.08)*halo*step(.903,seed);
      float fade=under>.5?1.:1.-smoothstep(.46,1.,faceUV.y);
      float fog=gauss((q.y+17.)/34.)*gauss(q.x/268.);
      c+=tint*(.14+.28*far)*fog+source*.16*gauss((q.y+4.)/4.5);
      fade*=1.-.47*gauss(q.x/96.)*(1.-smoothstep(127.,273.,p.y));
      float lightSide=smoothstep(87.,210.,q.x)*(1.-smoothstep(280.,412.,q.x));
      float lowGlass=lightSide*smoothstep(-138.,-58.,q.y);
      c+=tint*lowGlass*(.14+.32*seed)*(1.-under);
      float layers=(1.-broad)*smoothstep(290.,341.,facet.z);
      float lit=smoothstep(.025,.52,direct);
      float shade=mix(.57,.99,lit);
      c*=mix(1.,shade,layers*(1.-.48*under));
      c+=source*layers*(.042+.056*seed)*lit*backlight;
      c+=tint*far*.073*(1.-under);
      float alpha=(.71+.26*broad+.12*under+.068*seed)*fade*smoothstep(24.,154.,p.y);
      reflection*=(1.-.105*broad*.88)*(1.-far*(.15+.19*spill))*mix(1.,shade,layers*.52);
      alpha*=1.-.12*lowGlass;
      #ifdef UE_INTERIOR
        gl_FragColor=vec4(reflection,clarity);
        return;
      #endif
      #ifndef UE_BODY
        c+=reflection;
        alpha*=1.-.32*clarity;
        vec3 L=texture2D(uBeams,.5+q/vec2(768.,448.)).rgb;
        vec3 bounce=dayColors(vec3(.22,.41,.46),vec3(.2,.32,.45),vec3(.59,.29,.14))+vec3(.13,.31,.62)*lightMix.w;
        vec3 key=L.r*mix(illumination(),vec3(1.),.9)+L.g*illumination()+L.b*bounce;
        float visibility=mix(.38,1.,smoothstep(.13,.44,c.g));
        c+=key*visibility*(.89+.02*sin(2.094395*uTime))*(1.-.44*day-.43*lightMix.x);
      #endif
      alpha*=1.-smoothstep(382.,588.,abs(q.x));
      gl_FragColor=vec4(c,sat(alpha));
    }`,{transparent:true,depthWrite:false});
  addCityMesh(scene,'Vault',geometry,mat,12);
  halos(scene,blocks);
}

// A soft pool of light just outside each substantial lower pane. Keep
// the veil at the emitter's depth so mountains and water occlude it.
function halos(scene,blocks){
  const pos=[],uv=[],seedData=[];
  for(const [x,y,w,,ratio,d,seed] of blocks){
    if(w<19||d>406)continue;
    const [dx,dy]=recede(x,y,ratio);
    const rx=.5*(w+Math.abs(dx-cityTilt*dy));
    const ry=Math.max(2.,.5*(dy+cityTilt*dx));
    for(const [u,v] of [[-1,-1],[1,-1],[1,1],[-1,-1],[1,1],[-1,1]]){
      const a=1.6*rx*u,b=2.8*ry*v;
      const px=x+.5*dx+a+cityTilt*b,py=y+.5*dy+b-cityTilt*a;
      pos.push((px-800)*d/focal,(450-py)*d/focal,-d);
      uv.push(1.6*u,2.8*v);
      seedData.push(seed,w);
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setAttribute('pane',new T.Float32BufferAttribute(seedData,2));
  const mat=shader(`
    attribute vec2 pane;
    varying vec2 coord,p,data;
    void main(){
      vec3 a=position;
      float d=-a.z;
      coord=uv;
      data=pane;
      p=vec2(800.,450.)+vec2(a.x,-a.y)*${focal.toFixed(5)}/d;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(a,1.);
    }`,`
    varying vec2 coord,p,data;
    ${cityLight}
    void main(){
      vec2 q=cityFrame(p-vec2(800.,489.));
      float spill=gauss(length(vec2(.65*q.x,q.y))/220.);
      float intensity=emission(data.x,spill);
      float volume=gauss(length(coord*vec2(1.45,.75)));
      float gleam=gauss((coord.y-.72)/.37)*gauss(coord.x*1.65);
      float light=(.057*volume+.104*gleam)*intensity*(.28+.72*smoothstep(18.,76.,data.y));
      light*=1.-smoothstep(382.,588.,abs(q.x));
      gl_FragColor=vec4(mix(glass(),illumination(),.64),light);
    }`,{side:T.DoubleSide,transparent:true,depthWrite:false,blending:T.AdditiveBlending});
  addCityMesh(scene,'Halos',geo,mat,13);
}

// Short, upright buildings occupy three terraces on the tilted floor.
// Give the distant rows smaller footprints and more scattered light.
function terraces(scene){
  const rng=sequence(70219);
  const buildings=solids('detail');
  for(let row=0;row<3;row++){
    const span=246+row*18;
    const depth=396-row*67;
    for(let x=-span;x<span;){
      const width=(2.3+rng()*6.1)*(1+row*.77);
      const base=-16+row*8+rng()*3;
      const height=(4+rng()**2*(35-11*row))*(.51+.61*Math.exp(-x*x/23800));
      const seed=rng();
      const side=width*(.18+.31*rng())*Math.sign(-x);
      const back=-1.2-row*1.33;
      if(Math.abs(x)>8&&rng()>.13){
        const rim=(u,v,d)=>[tilted(u,v,d),tilted(u+width,v,d),
          tilted(u+width,v-height,d),tilted(u,v-height,d)];
        const rearDepth=depth+width*(.74+.55*seed)*depth/focal;
        const wall=[seed,row,0,height],flank=[seed,row,1,height],roof=[seed,row,2,height];
        buildings.prism(rim(x,base,depth),rim(x+side,base+back,rearDepth),wall,flank,wall,roof);
      }
      x+=width+1+rng()*4;
    }
  }
  const mat=shader(`
    attribute vec4 detail;
    varying vec4 block;
    varying vec2 coords,local;
    void main(){
      block=detail;
      local=vec2(position.x,-position.y)*${focal.toFixed(5)}/(-position.z)-vec2(0.,39.);
      coords=uv;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,`
    varying vec4 block;
    varying vec2 coords,local;
    ${cityLight}
    void main(){
      float seed=block.x,row=block.y;
      vec2 axis=cityFrame(local);
      float focus=gauss(axis.x/112.);
      float distanceFade=1.-row*.5;
      float side=step(.5,block.z),roof=step(1.5,block.z);
      vec2 grid=coords*vec2(3.,max(2.,floor(block.w*.29)));
      vec2 delta=abs(fract(grid)-.5);
      float windows=(1.-smoothstep(.04,.40,max(delta.x,delta.y)))*step(.82,rand(floor(grid)+seed));
      windows*=1.-smoothstep(.42,1.3,max(fwidth(grid.x),fwidth(grid.y)));
      vec2 bevel=min(coords,1.-coords)/max(fwidth(coords),vec2(.0001));
      float line=gauss(min(bevel.x,bevel.y)/.85);
      float phase=.84+.16*sin(seed*104.+uTime*2.094395);
      vec3 source=mix(illumination(),vec3(1.,.62,.31),step(.84,seed)*.72);
      vec3 c=glass()*(.24+.54*seed-.17*side+.69*roof+.15*distanceFade);
      c+=source*(.064+.28*seed+.38*distanceFade)*focus;
      c+=source*(.16*line+.34*windows+.16*roof)*phase*(.24+.85*focus);
      c+=radiance(local+vec2(800.,489.))*(.39+.2*distanceFade);
      float mist=gauss((axis.y-3.)/12.);
      float stripe=gauss((axis.y+1.)/1.73);
      c+=illumination()*(.19*mist+.24*stripe)*(.32+.68*focus);
      c+=glass()*.20*distanceFade;
      // Backlit roofline with intermittent silhouettes close to the viewer.
      float shadow=smoothstep(1.,2.,row)*smoothstep(.23,.36,seed);
      c=mix(c,glass()*(.13+.21*seed+.28*roof)+source*line*.12,shadow*(.77-.6*focus));
      c+=source*(.24*stripe+.118*mist)*phase;
      c+=glass()*.12*mist;
      c+=illumination()*(.13*mist+.11*focus)*(.48+.52*lightMix.x);
      float alpha=(.63+.155*row)*(1.-smoothstep(146.,278.,abs(axis.x)));
      gl_FragColor=vec4(c,alpha);
    }`,{transparent:true,depthWrite:false});
  addCityMesh(scene,'Terraces',buildings.geometry(),mat,14);
}


// Fast white streaks and slower amber embers, emitted around the vanishing
// point. Orient every quad in 3D so the reflection follows the same flight.
function sparks(scene){
  const pos=[],uv=[],motion=[],rng=sequence(884);
  for(let i=0;i<96;i++){
    const angle=(.08+rng()*.84)*Math.PI,white=i<12;
    const dx=Math.cos(angle),dy=Math.sin(angle)*.77;
    const radius=white?132+rng()*208:16+130*rng()**2;
    const width=white?1.04+rng()*.59:1.28+rng()*1.36;
    const length=white?52+rng()*78:1.6+rng()**3*16;
    const seed=rng();
    for(const [x,y] of [[-1,0],[1,0],[1,1],[-1,0],[1,1],[-1,1]]){
      const distance=radius+length*y;
      pos.push(dx*distance-dy*x*width,dy*distance+dx*x*width,0);
      uv.push(x,y);
      motion.push(seed,Number(white));
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('motion',new T.Float32BufferAttribute(motion,2));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  const mat=shader(`
    uniform float uTime;
    attribute vec2 motion;
    varying vec2 coord;
    varying float energy,white;
    void main(){
      white=motion.y;
      float age=fract(motion.x+uTime*mix(.115,.21,white));
      energy=pow(sin(3.14159*age),mix(3.,15.,white));
      vec2 q=position.xy*(1.19-age*.48);
      q.y+=${450-focus[1]}.+${slope}*q.x;
      coord=uv;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(q*${cityDepth}./${focal.toFixed(5)},-${cityDepth}.,1.);
    }`,`
    varying vec2 coord;
    varying float energy,white;
    void main(){
      vec3 color=mix(vec3(1.,.38,.05),vec3(1.,.86,.85),white);
      gl_FragColor=vec4(color,1.35*energy*gauss(coord.x*1.48)*pow(1.-coord.y,2.));
    }`,{side:T.DoubleSide,transparent:true,depthWrite:false,blending:T.AdditiveBlending});
  addCityMesh(scene,'Sparks',geo,mat,15).frustumCulled=false;
}

export function xuanfang(scene){
  sky(scene);
  causeway(scene);
  vault(scene);
  terraces(scene);
  sparks(scene);
}
