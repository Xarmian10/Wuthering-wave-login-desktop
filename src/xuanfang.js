import * as T from 'three';
import {sequence,shader} from './common.js';
import {projection,focal,cameraPitch,cityFocus as focus,cityDepth} from './projection.js';

// All edges and shafts use this camera-plane basis. The
// lower and upper faces differ by a translation along the same axis.
export const cityTilt=.16;
const slope=cityTilt.toFixed(3);
const cityLight=`
  const float tilt=${slope};
  vec2 cityFrame(vec2 q){
    return vec2(q.x-tilt*q.y,q.y+tilt*q.x);
  }
  vec3 illumination(){
    return lightMix.x*vec3(.787,.923,1.)+lightMix.y*vec3(.76,.966,1.)
      +lightMix.z*vec3(1.,.736,.404)+lightMix.w*vec3(.48,.715,1.);
  }
  vec3 glass(){
    return lightMix.x*vec3(.324,.545,.589)+lightMix.y*vec3(.314,.664,.81)
      +lightMix.z*vec3(.511,.372,.348)+lightMix.w*vec3(.18,.37,.681);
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
      vec3 v=vec3(position.x/projectionMatrix[0][0],position.y/projectionMatrix[1][1],-1.);
      ray=v*mat3(viewMatrix);
      gl_Position=vec4(position.xy,1.,1.);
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
      vec3 low=vec3(.168,.228,.264)*lightMix.x+vec3(.533,.792,.9)*lightMix.y+vec3(.88,.478,.283)*lightMix.z;
      float sun=gauss((p.x-1118.)/450.)*gauss((p.y-323.)/183.);
      vec3 atmosphere=mix(high,low,v*v)*(.81+.37*clouds);
      atmosphere+=.31*mist*(high+low)*smoothstep(.2,.82,v);
      atmosphere+=sun*(.12+mist*.33)*(lightMix.y*vec3(.64,.89,1.)+lightMix.z*vec3(1.,.8,.46));
      col=col*lightMix.w+atmosphere;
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
      vec2 uvCity=cityFrame(q);
      float below=uvCity.y;
      // Slabs converge below the city. Resolve the narrow paths using
      // their projected footprint, including in the low-resolution mirror.
      vec2 uv=vec2(uvCity.x*1.06,69.)/max(6.,below+3.);
      uv.y+=.035*uv.x;
      vec2 footprint=max(fwidth(uv),vec2(.0001));
      if(below>1.){
        vec2 lines=abs(fract(uv+.5)-.5);
        vec2 grooves=1.-smoothstep(vec2(0.),.021+.77*footprint,lines);
        grooves*=1.-smoothstep(.32,1.3,footprint);
        vec2 cell=floor(uv);
        float tile=rand(cell);
        float seams=max(grooves.x,grooves.y);
        float stone=mix(tile,.46,smoothstep(.22,1.,max(footprint.x,footprint.y)));
        float shaft=gauss(uvCity.x/(25.+.91*below))*gauss(below/58.);
        float haze=gauss(uvCity.x/202.)*gauss(below/58.);
        float glint=pow(n(vec2(uvCity.x*.19,below*.054+.053*uTime)),3.);
        vec3 floorCol=glass()*(.399+.368*stone)+low*.14;
        floorCol+=illumination()*(.12*shaft+.13*haze)*(.54+.46*stone+.73*glint);
        float sweep=smoothstep(.03,.31,fract(uv.y));
        floorCol*=.79+.21*sweep;
        floorCol=mix(floorCol,glass()*.14,seams*(.32+.38*haze));
        float edge=gauss((fract(uv.y)-.94)/(.011+.53*footprint.y));
        floorCol+=illumination()*edge*(.17+.34*tile)*haze;
        floorCol+=glass()*.27*glint*shaft*sweep;
        floorCol+=illumination()*grooves.x*pow(tile,4.)*haze;
        floorCol+=glass()*.16*gauss((below-14.)/2.);
        floorCol=mix(floorCol,glass()*.56,.31*smoothstep(88.,347.,abs(uvCity.x)));
        col=mix(col,floorCol,smoothstep(2.,16.,below));
      }
      col+=radiance(p)*(1.-.52*lightMix.y-.24*lightMix.z)*(1.-.64*smoothstep(8.,44.,below));
      col-=max(vec3(0.),col-.86)*.51*lightMix.y;
      gl_FragColor=vec4(col,1.);
    }`,{depthWrite:false});
  const bg=new T.Mesh(new T.PlaneGeometry(2,2),mat);
  bg.frustumCulled=false;
  bg.renderOrder=10;
  scene.add(bg);
}

// Lower front edges, widths, lengths, projected depth ratios. Each solid
// extends away from the viewer along a common family of parallel lines.
const landmarks=[
  [341,328,95,115,.89],[486,318,90,153,.82],[580,235,114,130,.83],
  [711,287,56,147,.80],[766,335,29,116,.86],[844,264,40,164,.82],
  [1037,320,62,192,.71],[1153,240,77,179,.83],[1132,151,34,108,.84],
  [1226,203,51,127,.85],[1181,370,42,174,.85],[1347,185,51,115,.81],
  [541,426,74,92,.79],[646,421,48,124,.84],[704,405,21,80,.79],
  [894,407,45,139,.78],[946,395,61,126,.81],[1120,387,58,136,.86]
];

function addCityMesh(scene,geometry,material,order){
  material.forceSinglePass=true;
  const mesh=new T.Mesh(geometry,material);
  mesh.position.set(0,.71,-5);
  mesh.rotation.x=cameraPitch;
  mesh.renderOrder=order;
  scene.add(mesh);
  return mesh;
}

// The vault stays anchored. Only the light inside each pane moves.
function vault(scene){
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
  const pos=[],uv=[],info=[],indices=[];
  function face(corners,kind,seed,depth,width){
    const first=pos.length/3;
    corners.forEach(([x,y,d],i)=>{
      pos.push((x-800)*d/focal,(450-y)*d/focal,-d);
      uv.push(i===1||i===2?1:0,i>1?1:0);
      info.push(kind,seed,depth,width);
    });
    indices.push(first,first+1,first+2,first,first+2,first+3);
  }
  // Painter order within the translucent group. Only the three visible
  // facets are needed from the fixed camera and its near-coincident mirror.
  for(const [x,y,w,h,ratio,d,seed] of blocks){
    const corner=(side,above)=>{
      const dx=side*w/2;
      return [x+dx-cityTilt*above,y-cityTilt*dx-above,d];
    };
    // Oblique projection. Translate all four corners by the same
    // receding vector, rather than tapering the back rim independently.
    const dx=(focus[0]-x)*(1-ratio),dy=(focus[1]-y)*(1-ratio);
    const away=([a,b,z])=>[a+dx,b+dy,z/ratio];
    const l=corner(-1,0),r=corner(1,0),lt=corner(-1,h),rt=corner(1,h);
    const [s,t]=x<800?[r,rt]:[l,lt];
    face([s,away(s),away(t),t],1,seed,d,w);
    face([l,r,rt,lt],0,seed,d,w);
    face([l,r,away(r),away(l)],2,seed,d,w);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setAttribute('info',new T.Float32BufferAttribute(info,4));
  geo.setIndex(indices);
  const mat=shader(`
    attribute vec4 info;
    varying vec2 faceUV;
    varying vec3 localPosition;
    varying vec4 facet;
    void main(){
      vec3 a=position;
      localPosition=a;
      faceUV=uv;
      facet=info;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(a,1.);
    }`,`
    varying vec2 faceUV;
    varying vec3 localPosition;
    varying vec4 facet;
    ${cityLight}

    // The recess behind the lower pane contains luminous inclusions.
    // The pane is edged by a thin bright bevel and a darker inset lip.
    vec3 pane(vec2 axis,vec2 uv,vec2 edge,vec3 glassColor,vec3 emitter,float seed,float drive){
      vec2 local=uv*vec2(1.48,.93)+seed*31.;
      float clouds=fb(local*1.52+vec2(.014,-.011)*uTime);
      float fragments=fb(local*6.2+clouds*.42);
      // Internal reflections continue along the city axis across the
      // oblique lower face instead of following its receding edges.
      float veils=n(vec2(axis.x*.28+seed*56.,axis.y*.019+.036*uTime));
      float veins=texture2D(uMap,local*1.54+clouds*.07).a;
      vec2 hot=vec2(.22+.57*fract(7.7*seed),.74+.12*sin(40.*seed));
      float pocket=gauss(length((uv-hot)*vec2(2.85,1.9)));
      float volume=sat(.46*uv.y+.48*pocket+.53*(clouds-.45)+.29*(fragments-.5));
      float flare=smoothstep(.55,.93,volume+.34*(veins-.52));
      float striation=pow(veils,7.)*(.25+.75*uv.y);
      float fleck=smoothstep(.78,.97,veins+.19*(fragments-.5));
      float border=min(edge.x,edge.y);
      float lip=gauss((border-1.6)/1.04);
      float rim=gauss(border/.83);
      float lines=n(vec2(axis.x*.79+seed*71.,axis.y*.028+seed*17.));
      float shafts=(.23+.77*uv.y)*pow(lines,7.);
      float threads=pow(n(vec2(axis.x*1.25+seed*87.,seed)),12.);
      float pulse=gauss((uv.y-.52-.32*sin(uTime*2.094395+seed*80.))/.13);
      float spark=pow(n(vec2(axis.x*.49,axis.y*.36+seed*37.)),12.);
      float corner=gauss(length(edge)/1.9);
      vec3 c=glassColor*(.39+.38*uv.y+.18*volume+.16*striation+.047*(veins-.5));
      c+=emitter*threads*(.17+.25*pulse+.23*uv.y);
      c+=emitter*drive*(.054+.16*volume+.082*flare+.099*striation+.055*fleck+.31*shafts+.46*spark);
      c*=1.-.16*lip;
      c+=emitter*corner*(.25+.41*drive);
      c+=emitter*(.05+.36*drive)*rim*(.28+.72*volume);
      return c;
    }

    // Reflect the lower pane up the sides. Wide dark slabs interrupt the
    // translucent wall, with a bright line only on the light-facing edge.
    vec3 wall(vec2 uv,vec2 edge,vec3 glassColor,vec3 emitter,float seed,float drive,float side){
      float ribs=n(vec2(uv.x*13.+seed*44.,seed*13.+.5*uv.y));
      float cut=n(vec2(uv.x*42.+seed*27.,2.2*uv.y+.013*uTime));
      float glint=pow(cut,10.)*smoothstep(.26,.66,ribs);
      float spill=exp(-uv.y*9.)*(.24+.74*ribs);
      float facing=mix(.423,.91,side);
      vec3 c=glassColor*facing*(.23+.19*seed+.05*ribs);
      c+=glassColor*(ribs-.47)*(.05+.06*side);
      c*=.81+.19*smoothstep(.0,.11,uv.y);
      c+=emitter*drive*(.14*spill+.21*glint*(.16+.84*spill));
      float edgeLight=gauss(edge.x/.62)*(.35+.65*abs(2.*uv.x-1.));
      c+=emitter*(.10+.58*drive*spill+.21*side)*edgeLight*(.36+.64*cut);
      c+=emitter*drive*.16*gauss(edge.y/.95)*spill;
      return c;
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
      vec3 c=under>.5?pane(q,faceUV,edge,tint,source,seed,drive)
                       :wall(faceUV,edge,tint,source,seed,drive,side);
      // A soft volume between rows lifts the far silhouettes without
      // erasing the dark walls immediately in front of them.
      float day=lightMix.y+.7*lightMix.z;
      vec3 air=tint*(.64+.24*day)+source*(.09+.23*spill);
      float backlight=gauss(q.x/360.)*gauss((q.y+122.)/200.);
      float transmission=dot(lightMix,vec4(1.,.36,.48,.56));
      c+=tint*(.059+.126*day+.14*spill);
      c+=transmission*(source*.093+tint*.26)*backlight*(1.-.90*broad);
      c*=1.-.105*broad*(1.-side)*(.88+.12*under);
      c+=vec3(.052,.055,.032)*lightMix.x*(1.-under)*(.32+.68*seed);
      c=mix(c,air,far*(.19+.28*spill));
      float flank=smoothstep(92.,302.,abs(q.x));
      c*=1.-.13*flank*(1.-under)*lightMix.x;
      c+=radiance(p)*(.42+.15*under+.13*far-.18*broad+.44*flank)*(1.-.28*day);
      c+=source*(.058+.15*seed)*halo+source*.043*lightMix.x*backlight;
      c+=vec3(.48,.25,.08)*halo*step(.903,seed);
      float fade=under>.5?1.:1.-smoothstep(.46,1.,faceUV.y);
      float fog=gauss((q.y+17.)/34.)*gauss(q.x/268.);
      c+=tint*(.18+.38*far)*fog+source*.16*gauss((q.y+4.)/4.5);
      fade*=1.-.47*gauss(q.x/96.)*(1.-smoothstep(127.,273.,p.y));
      float alpha=(.51+.48*broad+.091*under+.048*seed)*fade*smoothstep(24.,154.,p.y);
      alpha*=1.-smoothstep(382.,588.,abs(q.x));
      gl_FragColor=vec4(c,sat(alpha));
    }`,{side:T.DoubleSide,transparent:true,depthWrite:false});
  addCityMesh(scene,geo,mat,12);
  halos(scene,blocks);
}

// A soft pool of light just outside each substantial lower pane. Keep
// the veil at the emitter's depth so mountains and water occlude it.
function halos(scene,blocks){
  const pos=[],uv=[],seedData=[];
  for(const [x,y,w,,ratio,d,seed] of blocks){
    if(w<19||d>406)continue;
    const dx=(focus[0]-x)*(1-ratio),dy=(focus[1]-y)*(1-ratio);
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
      float light=(.141*volume+.094*gleam)*intensity*(.28+.72*smoothstep(18.,76.,data.y));
      light*=1.-smoothstep(382.,588.,abs(q.x));
      gl_FragColor=vec4(mix(glass(),illumination(),.64),light);
    }`,{side:T.DoubleSide,transparent:true,depthWrite:false,blending:T.AdditiveBlending});
  addCityMesh(scene,geo,mat,13);
}

// Short, upright buildings occupy three terraces on the tilted floor.
// Give the distant rows smaller footprints and more scattered light.
function terraces(scene){
  const rng=sequence(70219);
  const pos=[],uv=[],detail=[],indices=[];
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
      const emit=(points,kind)=>{
        const start=pos.length/3;
        for(const [i,[a,b]] of points.entries()){
          const u=x+a,v=base+b;
          pos.push((u+cityTilt*v)*depth/focal,(-39.-v+cityTilt*u)*depth/focal,-depth);
          uv.push(i===1||i===2?1:0,i>1?1:0);
          detail.push(seed,row,kind,height);
        }
        indices.push(start,start+1,start+2,start,start+2,start+3);
      };
      if(Math.abs(x)>8&&rng()>.13){
        const edge=x<0?width:0;
        emit([[edge,0],[edge+side,back],[edge+side,back-height],[edge,-height]],1);
        emit([[0,-height],[width,-height],[width+side,back-height],[side,back-height]],2);
        emit([[0,0],[width,0],[width,-height],[0,-height]],0);
      }
      x+=width+1+rng()*4;
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setAttribute('detail',new T.Float32BufferAttribute(detail,4));
  geo.setIndex(indices);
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
    }`,{side:T.DoubleSide,transparent:true,depthWrite:false});
  addCityMesh(scene,geo,mat,14);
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
  addCityMesh(scene,geo,mat,15).frustumCulled=false;
}

export function xuanfang(scene){
  sky(scene);
  vault(scene);
  terraces(scene);
  sparks(scene);
}
