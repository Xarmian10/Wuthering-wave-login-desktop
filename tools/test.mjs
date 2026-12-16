import fs from 'node:fs';
import path from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import http from 'node:http';
import {bundle} from '../build.mjs';
import {serveScene} from './serve.mjs';
import assert from 'node:assert/strict';
import {defaults,sample,valid,settings,tidePhase,vortexTime,retimeVortex,stillMix,xuanPeriods,
  beijingDay,nextBeijingMidnight,worldAt} from '../src/cycle.js';
import {waveFrame,waveSettings,phaseAt,classicWave} from '../src/wave.js';
import {renderSize} from '../src/displays.js';
import {Raycaster,Scene,Vector3} from 'three';
import {xuanfang,cityTilt,lipTilt,lowerColumns,interiorSize} from '../src/xuanfang.js';
import {rinascitaGeometry,skyPitch} from '../src/rinascitaGeometry.js';
import {focal as skyFocal} from '../src/projection.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {mountains,cameraPitch,verticalFov} from '../src/land.js';

// Physical edges stay parallel in model space. The far rim recedes in
// perspective and the front lip follows the measured camera slope.
const cityModel=new Scene();
xuanfang(cityModel);
const panels=cityModel.children.find(m=>m.geometry.attributes.info).geometry.attributes.position;
const xy=i=>[panels.getX(i)/-panels.getZ(i),panels.getY(i)/panels.getZ(i)];
for(let i=0;i<panels.count;i+=4){
  const [a,b,c,d]=[i,i+1,i+2,i+3].map(xy);
  for(const k of [0,1,2]){
    const p=j=>panels.getComponent(i+j,k);
    assert(Math.abs(p(0)+p(2)-p(1)-p(3))<.0001,'parallel prism edges in world space');
  }
  if(i%24===0){
    assert(xy(i+21)[0]-xy(i+20)[0]<b[0]-a[0],'far lip recedes');
    const y=450+(a[1]+b[1])*.5*skyFocal;
    assert(Math.abs(b[1]-a[1]+lipTilt(y)*(b[0]-a[0]))<1e-6,'projected lip');
    assert(Math.abs(c[0]-b[0]-cityTilt*(c[1]-b[1]))<1e-6,'vertical axis');
  }
}
console.log('PASS parallel edges on',panels.count/24,'pillars');
// A detached pool of light or a reversed terrace order breaks occlusion.
const cityLayer=attribute=>cityModel.children.find(m=>m.geometry.attributes[attribute]).geometry;
{
  const cells=lowerColumns(),p=cityLayer('paving').attributes.position;
  assert.equal(p.count,24*cells.length);
  const lanes=new Map();
  let short=0,level=0,open=0;
  for(const [j,{i,j:row,near}] of cells.entries()){
    const k=j*24+3;
    const u=p.getX(k)*skyFocal/-p.getZ(k),v=450+p.getY(k)*skyFocal/p.getZ(k)-489;
    const delta=v+cityTilt*u-near;
    assert(delta>=-.001,'lower pillars sit at or below their terrace');
    if(near<54&&u>45&&u<315){
      if(delta>3)short++;
      if(delta<1)level++;
    }
    if(lanes.has(row))open+=i-lanes.get(row)-1;
    lanes.set(row,i);
  }
  assert(short>=4&&level>=4,'visible right-hand risers beside level tops');
  assert.equal(open,4,'open shafts between columns');
  console.log('PASS',cells.length,'lower pillars with',open,'openings');
}
for(const kind of ['info','detail','paving']){
  const {attributes:{position:p},index}=cityLayer(kind);
  for(let i=0;i<p.count;i+=24){
    const corners=new Set(),edges=new Set(),z=new Set();
    const corner=j=>[p.getX(j),p.getY(j),p.getZ(j)].join(',');
    for(let j=0;j<36;j+=3){
      const k=i/24*36+j;
      for(let e=0;e<3;e++){
        const a=index.getX(k+e),b=index.getX(k+(e+1)%3);
        const u=corner(a),v=corner(b);
        corners.add(u);z.add(p.getZ(a));
        if(!edges.delete(v+'>'+u))edges.add(u+'>'+v);
      }
    }
    assert.equal(corners.size,8,kind+' distinct prism corners');
    assert(z.size>1,kind+' spans multiple depths');
    assert.equal(edges.size,0,kind+' closed edges with consistent winding');
  }
}
const faces=cityLayer('info').attributes.info;
{
  const {coreExposure:light,interiorUV:uv}=cityLayer('info').attributes;
  const ends=[],distant=[];
  for(let i=0;i<faces.count;i+=24){
    const x=uv.getX(i+12)*interiorSize,y=uv.getY(i+12)*interiorSize;
    const r=uv.getX(i+14)*interiorSize,b=uv.getY(i+14)*interiorSize;
    assert(x>=3&&y>=3&&r>x&&b>y&&r<=interiorSize-3&&b<=interiorSize-3,'padded optical UV');
    for(const tile of ends)
      assert(x>=tile.r+6||r+6<=tile.x||y>=tile.b+6||b+6<=tile.y,'separate prism interiors');
    ends.push({x,y,r,b});
    for(let k=0;k<24;k++){
      const e=light.getX(i+k);
      assert(e>=0&&e<=1.00001,'finite exposure');
      if(faces.getZ(i)>360&&k<4)distant.push(e);
    }
  }
  assert(Math.min(...distant)<.08&&Math.max(...distant)>.55,'illuminated and shaded distant shafts');
  console.log('PASS per-prism refraction coordinates and core occlusion');
}
const pane=cityLayer('pane').attributes.pane;
const emitters=new Set();
for(let i=0;i<faces.count;i+=24){
  if(i)assert(faces.getZ(i)<=faces.getZ(i-24),'pillars drawn back to front');
  if(faces.getW(i)>=19&&faces.getZ(i)<=406)emitters.add(faces.getY(i));
}
assert(emitters.size>0);
for(let i=0;i<pane.count;i+=6)assert(emitters.delete(pane.getX(i)),'halo paired with pillar');
assert.equal(emitters.size,0);
const towers=cityLayer('detail').attributes;
const rows=new Map();
for(let i=0;i<towers.detail.count;i+=24){
  const row=towers.detail.getY(i),z=towers.position.getZ(i);
  if(rows.has(row))assert.equal(rows.get(row),z);
  rows.set(row,z);
}
assert.equal(rows.size,3);
assert(rows.get(0)<rows.get(1)&&rows.get(1)<rows.get(2),'terraces back to front');
console.log('PASS',pane.count/6,'emissive halos and',towers.detail.count/24,'buildings on three terraces');
{
  const layers=rinascitaGeometry();
  const eye=new Vector3(0,.71,-5),axis=new Vector3(1,0,0);
  const depth={};
  for(const [name,geo] of Object.entries(layers)){
    const {position,uv}=geo.attributes,distances=[];
    for(let i=0;i<position.count;i++){
      const p=new Vector3().fromBufferAttribute(position,i).sub(eye).applyAxisAngle(axis,-skyPitch);
      assert(Math.abs(800-skyFocal*p.x/p.z-1600*uv.getX(i))<.01,name+' horizontal registration');
      assert(Math.abs(450+skyFocal*p.y/p.z-900*uv.getY(i))<.01,name+' vertical registration');
      distances.push(-p.z);
    }
    depth[name]=distances;
    if(geo.index)assert(Math.max(...distances)-Math.min(...distances)>40,name+' modelled depth');
  }
  assert(depth.AuroraNear.every((d,i)=>d<depth.AuroraFar[i]),'ordered curtains');
  assert(depth.Vortex[0]>450,'recessed vortex eye');
  console.log('PASS sky projection, vortex depth and layered aurora');
}
const wave=waveSettings(),frame=waveFrame(wave);
assert.equal(waveSettings({speed:NaN}).speed,2.45);
assert.equal(wave.period,4.76);
assert(Math.abs(frame.travel-2.12)<.01);
assert(frame.peak+frame.travel+frame.half+wave.fall<wave.period);
assert(wave.rise<wave.fall && wave.crest<wave.coverage);
assert.equal(waveSettings(classicWave).power,100);
assert.equal(waveFrame(waveSettings(classicWave)).travel,5.2);
assert.equal(settings({wave:classicWave}).wave.period,10);
assert.equal(waveSettings({power:-1}).power,0);
assert.equal(waveSettings({coverage:999}).coverage,55);
assert.equal(phaseAt({wave,waveEpoch:2000},1000),3.76);
assert.equal(waveFrame({...wave,coverage:45}).core,frame.core);
assert.equal(waveFrame({...wave,speed:2}).travel,waveFrame({...wave,speed:1}).travel/2);
assert.deepEqual(renderSize(3840,2160,2160),[3840,2160]);
assert.deepEqual(renderSize(2560,1440,2160),[2560,1440]);
assert.deepEqual(renderSize(3840,2160,1440),[2560,1440]);
assert.deepEqual(renderSize(2560,1600,1080),[1821,1138]);
assert.deepEqual(renderSize(1080,1920,2160),[1080,1920]);
const terrain=new Scene();
const model=await new GLTFLoader().parseAsync(fs.readFileSync('src/terrain/valley.glb').buffer,'');
const shore=mountains(terrain,model.scene,null);
const ridges=terrain.children.filter(m=>m.userData.tier>=0).sort((a,b)=>a.userData.tier-b.userData.tier);
assert.equal(ridges.length,4);
for(const mesh of ridges){
  assert.equal(mesh.material.transparent,false);
  assert.equal(mesh.renderOrder,-mesh.userData.tier-1);
  // Walk the actual indexed edges in each section. The silhouette vertex
  // connects the front shoulder to a higher summit and a descending back.
  const {position:p,uv}=mesh.geometry.attributes;
  const radius=i=>Math.hypot(p.getX(i),-p.getZ(i)-5);
  const ahead=new Map(),behind=new Map();
  const indices=mesh.geometry.index.array;
  for(let i=0;i<indices.length;i+=3){
    for(let k=0;k<3;k++){
      const a=indices[i+k],b=indices[i+(k+1)%3];
      if(uv.getX(a)!==uv.getX(b))continue;
      const [near,far]=radius(a)<radius(b)?[a,b]:[b,a];
      ahead.set(far,near);
      behind.set(near,far);
    }
  }
  let sections=0;
  for(let i=0;i<p.count;i++){
    if(Math.abs(uv.getY(i)-mesh.userData.crestV)>1e-6)continue;
    const front=ahead.get(i),summit=behind.get(i),lee=behind.get(summit),end=behind.get(lee);
    const y=p.getY(i);
    assert(p.getY(front)<y && p.getY(summit)>y,mesh.name+' rounded shoulder');
    assert(p.getY(lee)<p.getY(summit) && p.getY(end)<p.getY(lee),mesh.name+' lee slope');
    assert((p.getY(summit)-.71)/radius(summit)<(y-.71)/radius(i),'summit below sight line');
    sections++;
  }
  assert(sections>300,mesh.name+' continuous crest');
  console.log('PASS',mesh.name,sections,'ridge sections');
}
const triangles=terrain.children.reduce((sum,m)=>sum+m.geometry.index.count/3,0);
assert(triangles<=180000,'terrain budget');
console.log('Terrain triangles per pass',triangles);
assert.equal(shore.image.width,239);
assert(shore.image.data.some(x=>x!==0));
// Follow the horizontal edges from west to east. The nearest zero on
// each side of the submerged channel is where the tide makes landfall.
{
  const basin=terrain.getObjectByName('Basin');
  const {position:p,uv}=basin.geometry.attributes;
  const triangles=basin.geometry.index.array;
  const next=new Map(),starts=new Map();
  for(let i=0;i<triangles.length;i+=3){
    for(let k=0;k<3;k++){
      let a=triangles[i+k],b=triangles[i+(k+1)%3];
      if(p.getZ(a)!==p.getZ(b))continue;
      if(p.getX(a)>p.getX(b))[a,b]=[b,a];
      next.set(a,b);
      const row=Math.round(uv.getY(a)*(shore.image.width-1));
      if(!starts.has(row)||p.getX(a)<p.getX(starts.get(row)))starts.set(row,a);
    }
  }
  assert.equal(starts.size,shore.image.width);
  for(const [row,start] of starts){
    const crossings=[];
    for(let a=start;next.has(a);a=next.get(a)){
      const b=next.get(a),x=p.getX(a),dx=p.getX(b)-x,y=p.getY(a),dy=p.getY(b)-y;
      assert(dx>0,'ascending bed section');
      if(x<=0 && x+dx>=0)assert(y-dy*x/dx<0,'submerged centre');
      if((y<0)!==(y+dy<0))crossings.push(x-dx*y/dy);
    }
    assert.equal(crossings.length,2,'single lake at section '+row);
    const [west,east]=crossings;
    assert(Math.abs(west+basin.userData.westShore[row])<.0001,'west tide contact');
    assert(Math.abs(east-basin.userData.eastShore[row])<.0001,'east tide contact');
  }
  console.log('PASS connected lake and tide contact across',starts.size,'sections');
}
const silhouette=Array(1280).fill(Infinity);
const focal=360/Math.tan(verticalFov*Math.PI/360);
const c=Math.cos(cameraPitch),s=Math.sin(cameraPitch);
// Trace the first visible surface in the 1280 x 720 reference camera.
// A continuous bed alone cannot distinguish an ice face from a flat ramp.
{
  const basin=terrain.getObjectByName('Basin'),eye=new Vector3(0,.71,-5);
  function hit(x,y){
    const ray=new Vector3(x-640,360-y,-focal).normalize().applyAxisAngle(new Vector3(1,0,0),cameraPitch);
    return new Raycaster(eye,ray).intersectObject(basin)[0];
  }
  for(const x of [94,128]){
    const crest=hit(x,500),face=hit(x,514),toe=hit(x,533);
    assert(crest.point.y-toe.point.y>.20,'visible west terrace');
    assert(crest.uv.x<.35 && face.uv.x>.6 && toe.uv.x<.35,'snow above and below exposed ice');
  }
  assert(hit(298,540).point.y>hit(298,560).point.y+.03,'lower snow mound');
  assert(hit(470,520).point.y<0 && hit(470,531).point.y>0 && hit(470,550).point.y<0,'water around the point');
  console.log('PASS west ice face, lower mound and shoreline from the reference camera');
}
// The skyline on the left and right lies on different meshes. Check
// the last visible wave arrival in mirrored angular bins.
const ends=new Float32Array(201);
for(const mesh of terrain.children){
  const pos=mesh.geometry.attributes.position,S=mesh.scale.x;
  const path=mesh.geometry.attributes.wavePath;
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i)*S,y=pos.getY(i)*S-.71,z=-pos.getZ(i)*S-5;
    const distance=c*z+s*y;
    const column=Math.round(640+focal*x/distance);
    if(distance>0&&column>=0&&column<1280){
      silhouette[column]=Math.min(silhouette[column],360-focal*(c*y-s*z)/distance);
    }
    const t=path.getX(i);
    assert(t>=0&&t<=1);
    const angle=Math.atan2(pos.getX(i)*S,-pos.getZ(i)*S-5);
    const bin=100+Math.round(angle*100);
    if(bin>=0&&bin<=200)ends[bin]=Math.max(ends[bin],t);
  }
}
for(const [x,y] of [[160,268],[392,332],[640,424],[1040,268],[1114,268],[1200,257]]){
  const top=Math.min(...silhouette.slice(x-5,x+6));
  assert(Math.abs(top-y)<9,'skyline at '+x+' = '+top);
}
assert(ends[100]>.99);
let skew=0;
for(let i=1;i<=100;i++){
  skew=Math.max(skew,Math.abs(ends[100+i]-ends[100-i])*frame.travel);
  assert(ends[100-i]<=ends[100]+.001);
  assert(ends[100+i]<=ends[100]+.001);
}
assert(skew<.04,'crest skew '+skew);
console.log('PASS mirrored ridge, max skew',skew.toFixed(3),'seconds');
for(let t=0;t<1440;t++){
  const date=Date.UTC(2026,11,1,-8,t);
  assert.equal(sample(settings(),date).name,t<395?'night':t<480?'dawn':t<1050?'day':t<1085?'dusk':'night');
}
for(const [index,mode] of xuanPeriods.entries()){
  const world='xuanfang',prefs=settings({world,xuanMode:mode});
  assert.equal(prefs.xuanMode,mode);
  assert.deepEqual(stillMix(world,sample({mode,world},0).weights),xuanPeriods.map((_,i)=>+(i===index)));
}
for(const prefs of [settings(),settings({mode:'loop',minutes:1,epoch:0}),settings({times:['00:00','00:01','00:02','23:59']}),
  settings({world:'xuanfang'}),settings({world:'xuanfang',mode:'loop',minutes:1,epoch:0})]){
  const end=prefs.mode==='loop'?60000:86400000;
  const step=prefs.mode==='loop'?10:100;
  let previous=sample(prefs,0).weights;
  const seen=new Set();
  for(let t=step;t<=end;t+=step){
    const {name,weights,phase}=sample(prefs,t);
    seen.add(phase||name);
    assert(Math.abs(weights.reduce((a,b)=>a+b)-1)<1e-8);
    assert(weights.every((v,i)=>v>=0&&Math.abs(v-previous[i])<.01));
    previous=weights;
  }
  assert.equal(seen.size,prefs.world==='xuanfang'?6:4);
  assert.deepEqual(previous,sample(prefs,0).weights);
}
assert(!valid(['06:00','06:00','18:00','21:00']));
assert(!valid(['05:00','08:00','17:00','24:00']));
assert.equal(settings({fps:900,mode:'bad'}).mode,'auto');
assert.equal(settings({resolution:1234}).resolution,2160);
assert.equal(settings({world:'unknown'}).world,'lahai');
assert.equal(settings({world:'xuanfang'}).world,'xuanfang');
assert.equal(settings({world:'rinascita'}).world,'rinascita');
const midnight=Date.UTC(2026,11,31,16);
const daily=settings({world:'rinascita',worldDay:beijingDay(midnight-1)});
assert.equal(nextBeijingMidnight(midnight-1),midnight);
assert.equal(nextBeijingMidnight(midnight),midnight+86400000);
assert.equal(settings().worldDay,null);
assert.equal(settings({worldDay:'invalid'}).worldDay,null);
assert.equal(worldAt(daily,midnight-1),'rinascita');
assert.equal(worldAt(daily,midnight),'lahai');
assert.equal(worldAt(daily,midnight+86400000),'xuanfang');
assert.equal(worldAt(daily,midnight+2*86400000),'rinascita');
assert.equal(worldAt(settings(JSON.parse(JSON.stringify(daily))),midnight+7*86400000),'xuanfang');
assert.equal(worldAt(daily,midnight-86400001),'xuanfang');
console.log('PASS Beijing midnight, new year, skipped days and clock rollback');
assert.deepEqual(settings({tide:{period:-5,power:200}}).tide,{period:4,power:150,style:'combined'});
assert.deepEqual(settings({tide:{period:8,power:65,style:'distant'}}).tide,{period:8,power:65,style:'combined'});
for(const style of ['combined','farOnly','shore'])assert.equal(settings({tide:{style}}).tide.style,style);
const tide=settings({tideEpoch:1250,tide:{period:8}});
assert.equal(tidePhase(tide,3250),.25);
assert.equal(tidePhase(tide,11250),.25);
assert.equal(tidePhase(tide,0),.84375);
const orbit=settings().vortex;
assert.equal(orbit.speed,15);
assert.equal(settings({vortex:{speed:180}}).vortex.speed,100);
assert.equal(settings({vortex:{speed:-1}}).vortex.speed,0);
assert.deepEqual(settings({vortex:{speed:'fast',offset:NaN,anchor:null}}).vortex,orbit);
const elapsed=86400000;
const held=retimeVortex(orbit,0,elapsed);
assert.equal(vortexTime(held,elapsed+90000),vortexTime(orbit,elapsed));
const resumed=retimeVortex(held,7,elapsed+90000);
const restored=settings(JSON.parse(JSON.stringify({vortex:resumed}))).vortex;
assert.equal(vortexTime(restored,elapsed+190000),vortexTime(orbit,elapsed)+7);
const script=await bundle();
const checks=`<script>
window.onerror=m=>{document.title='error '+m};
console.error=(...s)=>{document.title='error '+s.join(' ')};
let tick,onSchedule;
let now=100;
const origin=Date.now()-now;
Date.now=()=>origin+now;
window.requestAnimationFrame=cb=>{tick=cb;onSchedule?.();return 1};
localStorage.removeItem('lahai-ro.v1');
localStorage.removeItem('lahai-ro.v1.pause');
window.onunhandledrejection=e=>{document.title='error '+e.reason};
window.addEventListener('scene-ready',async()=>{
 const q=s=>document.querySelector(s),gl=q('canvas').getContext('webgl2');
 function check(value,msg){if(!value)throw Error(msg)}
 check(q('#fallback').hidden&&tick,'WebGL unavailable');
 const frame=()=>{now+=100;tick(now)};
 function capture(){
  const pixels=new Uint8Array(4*gl.drawingBufferWidth*gl.drawingBufferHeight);
  gl.readPixels(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
  return pixels;
 }
 const changedPixels=(a,b)=>a.some((v,i)=>v!==b[i]);
 // Sample the shallow foreground below the grid. Rock detail should stay
 // visible through a moving surface and shift gradually between frames.
 function checkDayLake(start){
   frame();const ripple=capture();
   for(let i=0;i<9;i++)frame();
   const later=capture(),w=gl.drawingBufferWidth,h=gl.drawingBufferHeight;
   let detail=0,shortDelta=0,longDelta=0,count=0;
   const stride=4*Math.max(1,Math.round(w*.004));
   for(let y=Math.floor(h*.025);y<h*.115;y+=2){
     for(let x=Math.floor(w*.32);x<w*.68;x+=2){
       const i=4*(y*w+x)+1;
       detail+=Math.abs(start[i]-start[i+stride]);
       shortDelta+=Math.abs(start[i]-ripple[i]);
       longDelta+=Math.abs(start[i]-later[i]);
       count++;
     }
   }
   check(detail>count,'Lahai lake bed detail');
   check(longDelta>count*.5 && shortDelta<longDelta*.6,'Lahai slow surface motion');
 }
 q('canvas').click();check(q('dialog').open,'settings');
 const picker=q('#world'),rotate=q('#worldCycle');
 check(Array.from(picker.options,o=>o.textContent).join(',')==='黎娜西塔,拉海洛,玄方','scene names');
 check(rotate.getAttribute('aria-pressed')==='false','rotation off by default');
 check(picker.getBoundingClientRect().right<rotate.getBoundingClientRect().left,'rotation button after scene');
 const resolution=q('#resolution');
 for(const height of [1080,1440,2160]){
   resolution.value=height;
   resolution.dispatchEvent(new Event('change'));
   check(JSON.parse(localStorage.getItem('lahai-ro.v1')).resolution===height,'resolution');
 }
 const colors=[];
 for(const n of ['dawn','day','dusk','night']){
   q('[data-mode='+n+']').click();
   for(let i=0;i<32;i++)frame();
   const current=capture();
   check(colors.every(prior=>changedPixels(prior,current)),'lighting '+n);
   colors.push(current);
   check(document.body.dataset.period===n,'switch '+n);
   if(n==='day')checkDayLake(current);
 }
 frame();check(changedPixels(capture(),colors.at(-1)),'animation');
 q('#pause').click();frame();const frozen=capture();frame();check(!changedPixels(capture(),frozen),'pause');
 q('#pause').click();frame();check(changedPixels(capture(),frozen),'resume');
 q('[data-mode=loop]').click();check(!q('#duration').hidden,'duration');
 q('#minutes').value='5';q('#minutes').dispatchEvent(new Event('change'));
 check(JSON.parse(localStorage.getItem('lahai-ro.v1')).minutes===5,'loop minutes');
 const automatic=q('[data-mode=auto]');
 check(automatic.textContent==='真实日照时间' && q('#reset').textContent==='恢复默认时间','schedule labels');
 automatic.click();
 const time=q('input');
 time.value='04:15';time.dispatchEvent(new Event('change'));
 check(JSON.parse(localStorage.getItem('lahai-ro.v1')).times[0]==='04:15','save');
 time.value='10:00';time.dispatchEvent(new Event('change'));
 check(time.value==='04:15','reject overlap');
 q('#waveTab').click();
 check(!q('#wavePane').hidden && q('#lightPane').hidden,'wave panel');
 q('#pause').click();
 function slide(id,v){const el=q('#'+id);el.value=v;el.dispatchEvent(new Event('input'));frame()}
 // Hold water animation still and sweep the grid from the banks to the
 // summits. Neither the surface nor the reflected slopes carry the overlay.
 slide('wave-power',0);
 const clearLake=capture();
 slide('wave-power',160);
 for(const phase of [.72,1.13,1.86,2.51]){
   slide('phase',phase);
   const litLand=capture(),w=gl.drawingBufferWidth,h=gl.drawingBufferHeight;
   check(changedPixels(litLand,clearLake),'visible wave on terrain at '+phase);
   for(let y=Math.floor(.035*h);y<.29*h;y+=2){
     for(let x=Math.floor(.4*w);x<.6*w;x+=2){
       const i=4*(w*y+x);
       check(litLand[i]===clearLake[i] && litLand[i+1]===clearLake[i+1] &&
             litLand[i+2]===clearLake[i+2],'grid on lake at '+phase);
     }
   }
 }
 slide('wave-power',100);
 slide('phase',1.86);
 const narrow=capture();
 slide('wave-crest',9);
 check(changedPixels(capture(),narrow),'paused crest adjustment');
 const changed={coverage:38,crest:7,halo:45,power:65,rise:2.1,fall:2.8,speed:3.05,period:13.5};
 for(const [k,v] of Object.entries(changed)){
   slide('wave-'+k,v);
   check(JSON.parse(localStorage.getItem('lahai-ro.v1')).wave[k]===v,'persist '+k);
 }
 check(q('#phase').max==='13.5','period scrub range');
 q('#classicWave').click();
 check(q('#wave-speed').value==='1'&&q('#phase').max==='10','classic preset');
 q('#restoreWave').click();
 check(q('#wave-crest').value==='5'&&time.value==='04:15','wave reset only');
 check(q('#phase').max==='4.76'&&q('#wave-period').value==='4.76','reference period');
 function selectWorld(name){
   const el=q('#world');el.value=name;el.dispatchEvent(new Event('change'));frame();
   check(document.body.dataset.world===name && JSON.parse(localStorage.getItem('lahai-ro.v1')).world===name,'scene '+name);
 }
 selectWorld('xuanfang');
 check(q('#pages').hidden && q('#wavePane').hidden && !q('#lightPane').hidden && !q('#xuanStatus').hidden,'city controls');
 const lights=[];
 for(const n of ['firstLight','dawn','day','dusk','afterglow','night']){
   check(!q('[data-mode='+n+']').hidden,'city selector '+n);
   q('[data-mode='+n+']').click();frame();
   const shot=capture();
   check(document.body.dataset.period===n && lights.every(prev=>changedPixels(prev,shot)),'city light '+n);
   lights.push(shot);
 }
 const saved=JSON.parse(localStorage.getItem('lahai-ro.v1'));
 check(saved.xuanMode==='night' && saved.mode==='auto','separate city mode');
 const city=capture();frame();
 check(!changedPixels(city,capture()),'city pause');
 check(changedPixels(city,colors.at(-1)),'distinct night scenes');
 q('#pause').click();frame();
 const firstRipple=capture();
 for(let i=0;i<6;i++)frame();
 const movingCity=capture();
 // Sample the open lake at 100 and 700 ms. The 2–4 s waves should
 // move in every region while keeping short-term shimmer restrained.
 for(const [label,left,right] of [['west',.30,.42],['centre',.44,.56],['east',.58,.70]]){
   const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight;
   let moving=0,shortDelta=0,longDelta=0,count=0;
   for(let y=Math.floor(.06*h);y<.19*h;y+=2){
     for(let x=Math.floor(left*w);x<right*w;x+=2){
       const i=4*(y*w+x)+2;
       const delta=Math.abs(city[i]-movingCity[i]);
       shortDelta+=Math.abs(city[i]-firstRipple[i]);
       longDelta+=delta;
       if(delta>=2)moving++;
       count++;
     }
   }
   check(moving>count*.04,'Xuanfang lake motion '+label);
   check(shortDelta<longDelta*.7,'Xuanfang slow ripple '+label);
 }
 q('#pause').click();frame();
 const orbits=new Map(),locationOf=gl.getUniformLocation.bind(gl);
 gl.getUniformLocation=(program,name)=>{
   const loc=locationOf(program,name);
   if(name==='uOrbit')orbits.set(program,loc);
   return loc;
 };
 const rotations=()=>Array.from(orbits,([program,loc])=>gl.getUniform(program,loc));
 const skyLoaded=new Promise(resolve=>{selectWorld('rinascita');onSchedule=resolve;});
 await skyLoaded;onSchedule=null;frame();
 check(!q('#pages').hidden && !q('#lightPane').hidden && q('#xuanStatus').hidden,'Rinascita light controls');
 check(q('[data-mode=firstLight]').hidden&&q('[data-mode=afterglow]').hidden,'twilight controls only in Xuanfang');
 const rinaLights=[];
 for(const name of ['dawn','day','dusk','night']){
   q('[data-mode='+name+']').click();frame();
   const shot=capture();
   check(document.body.dataset.period===name && rinaLights.every(prev=>changedPixels(prev,shot)),'Rinascita '+name);
   rinaLights.push(shot);
 }
 // Sample the lower cloud band and the cyan ribbon in the fixed sky
 // projection. Both remain visible as the orbit and curtains advance.
 function skyPatch(shot,x,y){
   const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight;
   const rgb=[0,0,0];
   let count=0;
   for(let j=Math.floor((y-.014)*h);j<(y+.014)*h;j++)
     for(let i=Math.floor(w/2+(x-.021)*h);i<w/2+(x+.021)*h;i++){
       const k=4*(w*j+i);
       for(let c=0;c<3;c++)rgb[c]+=shot[k+c];
       count++;
     }
   return rgb.map(v=>v/count);
 }
 const [dawn,noon,dusk,night]=rinaLights.map(shot=>skyPatch(shot,.007,.582));
 check(night[2]>2*night[0] && night[1]<dawn[1] && dawn[1]<noon[1],'blue night and silver dawn');
 check(dusk[0]>noon[0]+10,'warm evening clouds');
 for(const shot of rinaLights){
   const [red,green,blue]=skyPatch(shot,-.086,.512);
   check(blue>red+35 && blue>green+12,'distinct lower aurora');
 }
 q('[data-mode=loop]').click();check(!q('#duration').hidden,'Rinascita loop');
 q('[data-mode=auto]').click();check(!q('#times').hidden,'Rinascita local time');
 q('[data-mode=night]').click();frame();
 check(JSON.parse(localStorage.getItem('lahai-ro.v1')).rinaMode==='night','Rinascita mode saved');
 q('#waveTab').click();
 check(!q('#tidePane').hidden && q('#lightPane').hidden,'tide controls');
 const style=q('#tideStyle');
 check(style.value==='combined','both tide layers by default');
 function setStyle(value){
   style.value=value;style.dispatchEvent(new Event('change'));frame();
   check(JSON.parse(localStorage.getItem('lahai-ro.v1')).tide.style===value,'persist '+value);
 }
 // At this phase both foreground crests and the basin arc are visible.
 // Compare the same instant against each isolated layer in the framebuffer.
 slide('tidePhase',15);
 const combined=capture();
 function foamPixels(single,left,right,bottom,top){
   const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight;
   let pixels=0;
   for(let y=Math.floor(h*bottom);y<h*top;y++)
     for(let x=Math.max(0,Math.floor(w/2+left*h));x<Math.min(w,w/2+right*h);x++){
       const green=4*(w*y+x)+1;
       if(combined[green]>150 && combined[green]-single[green]>40)pixels++;
     }
   return pixels;
 }
 setStyle('farOnly');
 const farOnly=capture();
 const west=foamPixels(farOnly,-.87,-.16,.01,.23),east=foamPixels(farOnly,.28,.87,.09,.25);
 setStyle('shore');
 const basin=foamPixels(capture(),-.78,.78,.30,.33);
 check(west>40 && east>40 && basin>10,'visible foam west/east/basin '+[west,east,basin]);
 setStyle('combined');
 check(Math.abs(q('#tidePhase').valueAsNumber-15)<.2,'switch layers in phase');
 slide('tidePhase',23);
 const breaker=capture();
 check(changedPixels(breaker,city),'distinct aurora sky');
 frame();check(!changedPixels(breaker,capture()),'tide pause');
 slide('tidePhase',62);
 const viewport=gl.drawingBufferWidth*4;
 const waterCut=viewport*Math.floor(gl.drawingBufferHeight*.30);
 const skyCut=viewport*Math.floor(gl.drawingBufferHeight*.54);
 const surge=capture();
 check(changedPixels(surge.subarray(0,waterCut),breaker.subarray(0,waterCut)),'moving front');
 check(!changedPixels(surge.subarray(skyCut),breaker.subarray(skyCut)),'independent sky');
 slide('tidePeriod',11.5);
 check(Math.abs(q('#tidePhase').valueAsNumber-62)<.2,'retain tide phase');
 slide('tidePower',0);
 const calm=capture();
 slide('tidePhase',14);
 check(!changedPixels(calm,capture()),'combined tide disabled');
 for(const layer of ['farOnly','shore']){
   setStyle(layer);
   const silent=capture();slide('tidePhase',layer==='shore'?14:31);
   check(!changedPixels(silent,capture()),layer+' disabled');
 }
 const tide=JSON.parse(localStorage.getItem('lahai-ro.v1')).tide;
 check(tide.period===11.5&&tide.power===0,'tide settings persist');
 const speed=q('#vortexSpeed'),angles=rotations();
 check(speed.value==='15' && angles.length>=2,'disk and dust speed');
 slide('vortexSpeed',7);
 check(JSON.parse(localStorage.getItem('lahai-ro.v1')).vortex.speed===7,'save vortex speed');
 check(rotations().every((v,i)=>v===angles[i]),'paused speed change holds position');
 q('#resetVortex').click();frame();
 check(speed.value==='15' && q('#tidePeriod').value==='11.5','reset speed independently');
 slide('vortexSpeed',0);
 q('#resetTide').click();frame();
 check(speed.value==='0' && q('#vortexHint').textContent.includes('停转'),'reset tide independently');
 check(q('#tidePeriod').value==='12.4'&&style.value==='combined'&&q('#tidePower').value==='100','restore tide');
 q('#pause').click();
 for(let i=0;i<10;i++)frame();
 check(rotations().every((v,i)=>v===angles[i]) && q('#tidePhase').valueAsNumber>7,'zero holds orbit only');
 slide('vortexSpeed',7);
 check(rotations().every((v,i)=>Math.abs(v-angles[i]-.007)<.0001),'resume at seven percent');
 const aurora=capture(),startAngles=rotations();
 q('#resetVortex').click();
 for(let i=0;i<80;i++)frame();
 check(rotations().every((v,i)=>Math.abs(v-startAngles[i]-1.2)<.0001),'continuous running speed change');
 // Sample about 14 degrees of inner rotation at the new default. A moving star or a
 // brightening horizon alone should never satisfy this test.
 const flowing=capture(),width=gl.drawingBufferWidth,height=gl.drawingBufferHeight;
 let moved=0,area=0;
 for(let y=Math.floor(.565*height);y<.73*height;y++)
   for(let x=Math.floor(.5*width-.1*height);x<.5*width+.1*height;x++){
     const i=4*(width*y+x);
     if(Math.abs(aurora[i]-flowing[i])+Math.abs(aurora[i+1]-flowing[i+1])+Math.abs(aurora[i+2]-flowing[i+2])>28)moved++;
     area++;
   }
 check(moved>.20*area,'vortex motion '+moved+'/'+area);
 selectWorld('lahai');
 check(!q('#pages').hidden && !q('#lightPane').hidden && time.value==='04:15','restore scene');
 q('#reset').click();
 check(Array.from(q('#times').querySelectorAll('input'),input=>input.value).join(',')==='06:35,08:00,17:30,18:05','default daily schedule');
 q('#waveTab').click();
 q('#restart').click();frame();
 check(q('#phase').valueAsNumber<.5,'restart');
 // Drive a real timer across Beijing midnight without changing the system clock.
 q('#pause').click();frame();
 const boundary=Date.UTC(2026,11,31,16);
 let clock=boundary-20;
 Date.now=()=>clock;
 rotate.click();
 check(rotate.getAttribute('aria-pressed')==='true'&&picker.value==='lahai'&&rotate.title.includes('玄方'),'enable today');
 clock=boundary;
 await new Promise(resolve=>setTimeout(resolve,50));
 frame();
 check(picker.value==='xuanfang'&&q('#pages').hidden&&q('#pause').textContent==='继续动画','midnight while paused');
 selectWorld('lahai');
 check(rotate.getAttribute('aria-pressed')==='true','manual choice keeps rotation');
 clock+=4*86400000;
 document.dispatchEvent(new Event('visibilitychange'));frame();
 check(picker.value==='xuanfang'&&rotate.title.includes('黎娜西塔'),'resume after four days');
 rotate.click();
 clock+=86400000;
 document.dispatchEvent(new Event('visibilitychange'));frame();
 const fixed=JSON.parse(localStorage.getItem('lahai-ro.v1'));
 check(fixed.worldDay===null&&fixed.world==='xuanfang'&&picker.value==='xuanfang','disable keeps current scene');
 q('#close').click();check(!q('dialog').open,'close');
 check(!gl.getError(),'WebGL error');
 document.title='PASS WebGL three worlds, tide and aurora, lighting, animation, pause, controls / vortex '+Math.round(100*moved/area)+'% / foam west,east,basin '+[west,east,basin];
});
</script>`;

async function run(setup,profile,budget,sample){
 const chrome=process.env.CHROME||'C:/Program Files/Google/Chrome/Application/chrome.exe';
 const server=http.createServer((req,res)=>{
   if(!sample)return serveScene(req,res,script,setup);
   res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});
   res.end(sample.replace('<script>',()=>setup+'<script>'));
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 try{
   const {stdout}=await promisify(execFile)(chrome,['--headless','--disable-background-networking','--enable-gpu',
    '--use-angle=d3d11','--user-data-dir='+path.resolve('.cache/'+profile),'--window-size=980,620',
    '--dump-dom','--virtual-time-budget='+budget,'http://127.0.0.1:'+server.address().port+'/'],
    {encoding:'utf8',windowsHide:true,maxBuffer:6000000,timeout:120000});
   const title=stdout.match(/<title>(.*?)<\/title>/s)?.[1];
   console.log(title?.slice(0,500));
   assert(title?.startsWith('PASS '));
 }finally{server.close();}
}
await run(checks,'test-profile',7000);
// Force the poster path without changing browser or driver settings.
const fallback=`<script>
localStorage.removeItem('lahai-ro.v1');
localStorage.removeItem('lahai-ro.v1.pause');
HTMLCanvasElement.prototype.getContext=()=>null;
window.addEventListener('scene-ready',()=>{
  document.querySelector('[data-mode=night]').click();
  setTimeout(()=>{
    const lit=name=>{
      const imgs=document.querySelectorAll('.still');
      return imgs.length===1&&imgs[0].src.endsWith('/'+name+'.jpg')&&imgs[0].style.opacity==='1';
    };
    if(lit('night')){
      const world=document.querySelector('#world');
      world.value='xuanfang';world.dispatchEvent(new Event('change'));
      setTimeout(()=>{
        if(lit('xuanfang')){
          world.value='rinascita';world.dispatchEvent(new Event('change'));
          if(!document.querySelector('#vortexSpeed').disabled)throw Error('static speed control');
          setTimeout(()=>{
            if(lit('rinascita')){
              document.querySelector('[data-mode=day]').click();
              setTimeout(()=>{if(lit('rinascita-day'))document.title='PASS fallback'},3400);
            }
          },350);
        }
      },350);
    }
  },3400);
});
</script>`;
await run(fallback,'stills-profile',8200);

// Drive the original sample, observing the camera projection before and after the rock pass.
const cameraDemo=fs.readFileSync('sample/Lahai-Roi.html','utf8');
const check=`<script>
const locations=new Set(),proto=WebGL2RenderingContext.prototype;
const get=proto.getUniformLocation,write=proto.uniformMatrix4fv;
let focal,done=false;
proto.getUniformLocation=function(p,n){
 const loc=get.call(this,p,n);
 if(n==='projectionMatrix')locations.add(loc);
 return loc;
};
proto.uniformMatrix4fv=function(loc,transpose,v){
 if(locations.has(loc)&&v[11]===-1)focal=v[5];
 return write.apply(this,arguments);
};
window.requestAnimationFrame=cb=>{
 if(done)return 1;
 done=true;
 setTimeout(()=>{
   try{
     cb(100);
     const wide=focal;
     window.dispatchEvent(new PointerEvent('pointerdown',{button:0,isPrimary:true}));
     for(let i=1;i<=88;i++)cb(100+50*i);
     const close=focal;
     window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyR'}));cb(4600);
     if(document.querySelector('#fallback').hidden&&Math.abs(wide-close)>.05&&Math.abs(focal-wide)<.01)
       document.title='PASS camera '+[wide,close,focal].join('/');
     else document.title='FAIL camera '+[wide,close,focal].join('/');
   }catch(e){document.title='error '+e;}
 },0);
 return 1;
};
</script>`;
await run(check,'sample-profile',5500,cameraDemo);
