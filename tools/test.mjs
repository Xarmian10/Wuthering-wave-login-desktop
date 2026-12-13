import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {spawnSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {defaults,names,sample,valid,settings} from '../src/cycle.js';
import {waveFrame,waveSettings,phaseAt,classicWave} from '../src/wave.js';
import {Scene} from 'three';
import {mountains,cameraPitch,verticalFov} from '../src/land.js';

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
const terrain=new Scene();
const shore=mountains(terrain);
assert.equal(shore.image.width,239);
assert(shore.image.data.some(x=>x!==0));
const silhouette=Array(1280).fill(Infinity);
const focal=360/Math.tan(verticalFov*Math.PI/360);
const c=Math.cos(cameraPitch),s=Math.sin(cameraPitch);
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
for(const prefs of [settings(),settings({mode:'loop',minutes:1,epoch:0}),settings({times:['00:00','00:01','00:02','23:59']})]){
  const end=prefs.mode==='loop'?60000:86400000;
  const step=prefs.mode==='loop'?10:100;
  let previous=sample(prefs,0).weights;
  const seen=new Set();
  for(let t=step;t<=end;t+=step){
    const {name,weights}=sample(prefs,t);
    seen.add(name);
    assert(Math.abs(weights.reduce((a,b)=>a+b)-1)<1e-8);
    assert(weights.every((v,i)=>v>=0&&Math.abs(v-previous[i])<.01));
    previous=weights;
  }
  assert.equal(seen.size,4);
  assert.deepEqual(previous,sample(prefs,0).weights);
}
assert(!valid(['06:00','06:00','18:00','21:00']));
assert(!valid(['05:00','08:00','17:00','24:00']));
assert.equal(settings({fps:900,mode:'bad'}).mode,'auto');
const html=fs.readFileSync('index.html','utf8');
assert(!/(?:src|href)=["']https?:/i.test(html));
for(const n of names)assert.equal(fs.readFileSync('previews/'+n+'.jpg').toString('base64').length>50000,true);
const checks=`<script>
window.onerror=m=>{document.title='error '+m};
console.error=(...s)=>{document.title='error '+s.join(' ')};
let tick;
window.requestAnimationFrame=cb=>{tick=cb;return 1};
localStorage.removeItem('lahai-ro.v1');
setTimeout(()=>{
 const q=s=>document.querySelector(s),gl=q('canvas').getContext('webgl2');
 function check(value,msg){if(!value)throw Error(msg)}
 check(q('#fallback').hidden&&tick,'WebGL unavailable');
 let now=100;
 const frame=()=>{now+=100;tick(now)};
 const pixels=new Uint8Array(4*gl.drawingBufferWidth*gl.drawingBufferHeight);
 function hash(){
  gl.readPixels(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
  let h=0;
  for(let i=0;i<pixels.length;i+=40)h=(Math.imul(h,31)+pixels[i])|0;
  return h;
 }
 q('canvas').click();check(q('dialog').open,'settings');
 const colors=[];
 for(const n of ['dawn','day','dusk','night']){
   q('[data-mode='+n+']').click();
   for(let i=0;i<32;i++)frame();
   colors.push(hash());
   check(document.body.dataset.period===n,'switch '+n);
 }
 check(new Set(colors).size===4,'lighting');
 frame();check(hash()!==colors.at(-1),'animation');
 q('#pause').click();frame();const frozen=hash();frame();check(hash()===frozen,'pause');
 q('#pause').click();frame();check(hash()!==frozen,'resume');
 q('[data-mode=loop]').click();check(!q('#duration').hidden,'duration');
 q('#minutes').value='5';q('#minutes').dispatchEvent(new Event('change'));
 check(JSON.parse(localStorage.getItem('lahai-ro.v1')).minutes===5,'loop minutes');
 q('[data-mode=auto]').click();
 const time=q('input');
 time.value='04:15';time.dispatchEvent(new Event('change'));
 check(JSON.parse(localStorage.getItem('lahai-ro.v1')).times[0]==='04:15','save');
 time.value='10:00';time.dispatchEvent(new Event('change'));
 check(time.value==='04:15','reject overlap');
 q('#waveTab').click();
 check(!q('#wavePane').hidden && q('#lightPane').hidden,'wave panel');
 q('#pause').click();
 function slide(id,v){const el=q('#'+id);el.value=v;el.dispatchEvent(new Event('input'));frame()}
 slide('phase',1.86);
 const narrow=hash();
 slide('wave-crest',9);
 check(hash()!==narrow,'paused crest adjustment');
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
 q('#restart').click();frame();
 check(q('#phase').valueAsNumber<.5,'restart');
 q('#close').click();check(!q('dialog').open,'close');
 check(!gl.getError(),'WebGL error');
 document.title='PASS '+colors.join(',');
},50);
</script>`;
fs.mkdirSync('.cache',{recursive:true});
fs.writeFileSync('.cache/test.html',html.replace('<body>','<body>'+checks));
const chrome=process.env.CHROME||'C:/Program Files/Google/Chrome/Application/chrome.exe';
const out=spawnSync(chrome,['--headless','--disable-background-networking','--enable-gpu','--use-angle=d3d11','--user-data-dir='+path.resolve('.cache/test-profile'),'--window-size=980,620','--dump-dom','--virtual-time-budget=4500',pathToFileURL(path.resolve('.cache/test.html')).href],{encoding:'utf8',windowsHide:true,maxBuffer:64000000,timeout:60000});
const result=out.stdout?.match(/<title>(.*?)<\/title>/s)?.[1];
console.log(result?.slice(0,500),out.error||'');
assert(result?.startsWith('PASS '));

// Force the poster path without changing browser or driver settings.
const fallback=`<script>
HTMLCanvasElement.prototype.getContext=()=>null;
setTimeout(()=>{
  document.querySelector('[data-mode=night]').click();
  setTimeout(()=>{
    const imgs=document.querySelectorAll('.still');
    if(imgs.length===4 && imgs[3].style.opacity==='1' && !imgs[3].hidden)document.title='PASS fallback';
  },3400);
},100);
</script>`;
fs.writeFileSync('.cache/stills.html',html.replace('<body>','<body>'+fallback));
const stills=spawnSync(chrome,['--headless','--disable-background-networking','--user-data-dir='+path.resolve('.cache/stills-profile'),'--dump-dom','--virtual-time-budget=4200',pathToFileURL(path.resolve('.cache/stills.html')).href],{encoding:'utf8',windowsHide:true,maxBuffer:64000000,timeout:60000});
assert(stills.stdout?.includes('<title>PASS fallback</title>'));
console.log('PASS fallback');
