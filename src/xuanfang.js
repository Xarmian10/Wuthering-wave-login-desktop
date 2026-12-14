import * as T from 'three';
import {sequence,shader} from './common.js';
import {projection,focal} from './projection.js';
import {cameraPitch} from './land.js';

// All edges, shafts and movement use this camera-plane basis. The
// lower and upper faces differ by a translation along the same axis.
export const cityTilt=.16;
const slope=cityTilt.toFixed(3);
const focus=[800,489];
const cityLight=`
  const float tilt=${slope};
  vec2 cityFrame(vec2 q){
    return vec2(q.x-tilt*q.y,q.y+tilt*q.x);
  }
  vec3 illumination(){
    return lightMix.x*vec3(1.,.959,.72)+lightMix.y*vec3(.76,.966,1.)
      +lightMix.z*vec3(1.,.736,.404)+lightMix.w*vec3(.48,.715,1.);
  }
  vec3 glass(){
    return lightMix.x*vec3(.224,.405,.462)+lightMix.y*vec3(.314,.664,.81)
      +lightMix.z*vec3(.511,.372,.348)+lightMix.w*vec3(.18,.37,.681);
  }
  float emission(float seed,float spill){
    float phase=.5+.5*sin(uTime*.52+seed*79.);
    return (.24+.48*seed+.18*phase+.42*spill)*(.91-.31*lightMix.y);
  }
  vec3 radiance(vec2 p){
    vec2 uv=cityFrame(p-vec2(${focus.join('.,')}.));
    float h=uv.y,x=uv.x;
    float pulse=.95+.05*sin(.61*uTime);
    float beam=.34*gauss(h/16.)*gauss(x/311.)+.18*gauss(h/2.1)*gauss(x/222.);
    beam+=.59*gauss(x/7.)*gauss((h+38.)/104.)+.82*gauss(x/1.82)*gauss((h+27.)/63.);
    beam+=.30*gauss(length(vec2(x*.51,h))/29.);
    vec3 haze=glass()*.48*gauss(length(vec2(x*.59,h))/105.);
    return (haze+illumination()*beam+vec3(.83,.82,.76)*gauss(length(uv)/9.))*pulse;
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
      float scale=max(.027,fwidth(p.y)*.45);
      float b=rand(cell+seed+17.);
      return gauss(length(delta)/scale)*pow(b,6.)*(.72+.28*sin(.85*uTime+seed+cell.x*2.7));
    }
    void main(){
      vec3 r=normalize(ray);
      vec2 a=vec2(atan(r.x,-r.z),asin(clamp(r.y,-1.,1.)));
      vec2 drift=vec2(uTime*.00093,0.);
      float stars=dust(a*63.,27.)+.65*dust(a*126.,719.);
      vec2 p=composition(r);
      float v=sat((p.y-24.)/518.);
      vec3 col=mix(vec3(.067,.082,.118),vec3(.116,.175,.296),v*v);
      float clouds=fBm(a*vec2(3.8,6.)+drift);
      float mist=fBm(a*vec2(8.,14.)+clouds*3.1-drift);
      float nebula=fBm(a*vec2(22.,30.)+2.9*mist+drift*2.);
      float milky=gauss((a.y-.77-.13*cos(a.x*6.)+.27*(clouds-.5))/.16);
      float wisps=milky*pow(sat(nebula*.67+mist*.74-.3),1.85);
      col+=vec3(.16,.24,.41)*wisps;
      col*=.83+.38*clouds;
      col+=vec3(.63,.78,1.)*stars*(.34+.95*wisps)*(1.-v);
      col+=vec3(.12,.17,.26)*gauss((p.y-348.)/106.)*sat(abs(p.x-800.)/560.)*mist;
      col+=vec3(.055,.105,.25)*gauss((p.x-800.)/407.)*gauss((p.y-355.)/160.);
      vec2 q=p-vec2(800.,489.);
      vec3 high=vec3(.059,.095,.111)*lightMix.x+vec3(.063,.208,.306)*lightMix.y+vec3(.123,.115,.196)*lightMix.z;
      vec3 low=vec3(.169,.234,.279)*lightMix.x+vec3(.533,.792,.9)*lightMix.y+vec3(.88,.478,.283)*lightMix.z;
      float sun=gauss((p.x-1118.)/450.)*gauss((p.y-323.)/183.);
      vec3 atmosphere=mix(high,low,v*v)*(.81+.37*clouds);
      atmosphere+=(.31*mist+.24*wisps)*(high+low)*smoothstep(.2,.82,v);
      atmosphere+=sun*(.12+mist*.33)*(lightMix.y*vec3(.64,.89,1.)+lightMix.z*vec3(1.,.8,.46));
      col=col*lightMix.w+atmosphere;
      vec2 uvCity=cityFrame(q);
      float below=uvCity.y;
      // Slabs converge below the city. Resolve the narrow paths using
      // their projected footprint, including in the low-resolution mirror.
      vec2 uv=vec2(uvCity.x*1.24,143.)/max(6.,below+3.);
      vec2 footprint=max(fwidth(uv),vec2(.0001));
      if(below>1.){
        vec2 lines=abs(fract(uv+.5)-.5);
        vec2 grooves=1.-smoothstep(vec2(0.),.034+.8*footprint,lines);
        grooves*=1.-smoothstep(.32,1.3,footprint);
        vec2 cell=floor(uv+.5);
        float tile=rand(cell);
        float seams=max(grooves.x,grooves.y);
        float stone=mix(tile,.46,smoothstep(.22,1.,max(footprint.x,footprint.y)));
        float shaft=gauss(uvCity.x/(25.+.91*below))*gauss(below/58.);
        float haze=gauss(uvCity.x/202.)*gauss(below/58.);
        float glint=pow(n(vec2(uvCity.x*.19,below*.054+.053*uTime)),3.);
        vec3 floorCol=glass()*(.119+.51*stone)+low*.085;
        floorCol+=illumination()*(.46*shaft+.21*haze)*(.54+.46*stone+.73*glint);
        float sweep=smoothstep(.03,.31,fract(uv.y+.5));
        floorCol*=.71+.29*sweep;
        floorCol=mix(floorCol,glass()*.10,seams*(.41+.45*haze));
        floorCol+=glass()*.27*glint*shaft*sweep;
        floorCol+=illumination()*grooves.x*pow(tile,4.)*haze;
        floorCol+=glass()*.16*gauss((below-14.)/2.);
        floorCol=mix(floorCol,glass()*.46,.38*smoothstep(88.,347.,abs(uvCity.x)));
        col=mix(col,floorCol,smoothstep(2.,16.,below));
      }
      col+=radiance(p)*(1.-.52*lightMix.y-.24*lightMix.z);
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
  [347,327,82,116,.88],[486,318,90,153,.82],[580,232,114,186,.81],
  [701,286,65,194,.80],[766,335,29,116,.86],[844,264,40,164,.82],
  [1028,320,78,129,.73],[1150,240,74,175,.83],[1140,155,33,115,.84],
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

// Lift each pillar and its pool of light as a unit in the calibrated view.
const suspension=`
  uniform float uTime;
  vec3 suspended(vec3 point,float seed){
    float drift=sin(.18*uTime+seed*81.)*(1.9+2.3*seed)*(-point.z)/${focal.toFixed(5)};
    return point+vec3(${slope},-1.,0.)*drift;
  }
`;

function vault(scene){
  const random=sequence(33173);
  const blocks=[];
  for(let i=0;i<196;i++){
    const t=(i+random())/196;
    const spread=102+374*t,dx=(random()*2-1)*spread;
    const x=800+dx,y=485-cityTilt*dx-(9+random()*158)*t-42*t*t-random()*17;
    const w=4+(10+42*t)*(.12+random()**2),h=(35+random()*223)*(.28+.88*t);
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
    ${suspension}
    void main(){
      vec3 a=suspended(position,info.y);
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
      float shafts=(.28+.72*uv.y)*pow(lines,7.);
      float spark=pow(n(vec2(axis.x*.49,axis.y*.36+seed*37.)),12.);
      float corner=gauss(length(edge)/1.9);
      vec3 c=glassColor*(.42+.24*volume+.16*striation+.069*(veins-.5));
      c+=emitter*drive*(.071+.23*volume+.139*flare+.099*striation+.105*fleck+.24*shafts+.33*spark);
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
      float facing=mix(.49,1.12,side);
      vec3 c=glassColor*facing*(.23+.19*seed+.05*ribs);
      c+=glassColor*(ribs-.47)*(.05+.06*side);
      c*=.81+.19*smoothstep(.0,.11,uv.y);
      c+=emitter*drive*(.14*spill+.21*glint*(.16+.84*spill));
      float edgeLight=gauss(edge.x/.83)*(.35+.65*abs(2.*uv.x-1.));
      c+=emitter*(.055+.42*drive*spill+.14*side)*edgeLight*(.36+.64*cut);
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
      c+=tint*(.072+.126*day+.24*spill);
      c=mix(c,air,far*(.19+.28*spill));
      c+=radiance(p)*(.26+.32*under+.22*far)*(1.-.28*day);
      c+=source*(.12+.32*seed)*halo;
      c+=vec3(.58,.27,.11)*halo*step(.903,seed);
      float fade=under>.5?1.:1.-smoothstep(.54,1.,faceUV.y);
      float fog=gauss((q.y+17.)/34.)*gauss(q.x/268.);
      c+=tint*(.27+.54*far)*fog+source*.16*gauss((q.y+4.)/4.5);
      fade*=1.-.47*gauss(q.x/96.)*(1.-smoothstep(127.,273.,p.y));
      float alpha=(.62+.34*broad+.091*under+.048*seed)*fade*smoothstep(24.,154.,p.y);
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
    ${suspension}
    attribute vec2 pane;
    varying vec2 coord,p,data;
    void main(){
      vec3 a=suspended(position,pane.x);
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
      float light=(.176*volume+.118*gleam)*intensity*(.28+.72*smoothstep(18.,76.,data.y));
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
      float phase=.84+.16*sin(seed*104.+uTime*.68);
      vec3 source=mix(illumination(),vec3(1.,.62,.31),step(.84,seed)*.72);
      vec3 c=glass()*(.24+.54*seed-.17*side+.69*roof+.15*distanceFade);
      c+=source*(.088+.38*seed+.49*distanceFade)*focus;
      c+=source*(.16*line+.34*windows+.16*roof)*phase*(.24+.85*focus);
      c+=radiance(local+vec2(800.,489.))*(.24+.19*distanceFade);
      float mist=gauss((axis.y-3.)/12.);
      float stripe=gauss((axis.y+1.)/1.73);
      c+=illumination()*(.19*mist+.24*stripe)*(.32+.68*focus);
      c+=glass()*.20*distanceFade;
      // Backlit roofline with intermittent silhouettes close to the viewer.
      float shadow=smoothstep(1.,2.,row)*smoothstep(.23,.36,seed);
      c=mix(c,glass()*(.13+.21*seed+.28*roof)+source*line*.12,shadow*(.93-.54*focus));
      c+=source*(.24*stripe+.118*mist)*phase;
      c+=glass()*.12*mist;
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
    const angle=rng()*Math.PI,white=i<12;
    const dx=Math.cos(angle),dy=Math.sin(angle)*.77;
    const radius=white?132+rng()*208:16+130*rng()**2;
    const width=white?1.18+rng():1.28+rng()*1.36;
    const length=white?24+rng()*43:1.6+rng()**3*16;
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
      q.y+=-39.+${slope}*q.x;
      coord=uv;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(q*278./${focal.toFixed(5)},-278.,1.);
    }`,`
    varying vec2 coord;
    varying float energy,white;
    void main(){
      vec3 color=mix(vec3(1.,.38,.05),vec3(1.,.86,.85),white);
      gl_FragColor=vec4(color,1.35*energy*gauss(coord.x*1.48)*(1.-coord.y));
    }`,{side:T.DoubleSide,transparent:true,depthWrite:false,blending:T.AdditiveBlending});
  addCityMesh(scene,geo,mat,15).frustumCulled=false;
}

export function xuanfang(scene){
  sky(scene);
  vault(scene);
  terraces(scene);
  sparks(scene);
}
