import './ui.js';
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import valley from './terrain/valley.glb';
import relief from './terrain/relief.jpg';
import strata from './terrain/strata.jpg';
import {shared,setLight} from './common.js';
import {firmament,motes} from './sky.js';
import {mountains,cameraPitch,verticalFov} from './land.js';
import {stones} from './stone.js';
import {monitorPicker,renderSize} from './displays.js';
import {lake} from './lake.js';
import {canopy} from './canopy.js';
import {rinascita,rinaPitch,skySource} from './rinascita.js';
import {xuanfang} from './xuanfang.js';
import {classicWave,controls,waveSettings,waveFrame,phaseAt} from './wave.js';
import {names,worlds,posterFor,defaultTide,tidePhase,labels,defaults,sample,settings,valid,
  defaultVortexSpeed,vortexCoreRate,vortexTime,retimeVortex} from './cycle.js';

const $=s=>document.querySelector(s);
const key='lahai-ro.v1';
let prefs=settings();
try { prefs=settings(JSON.parse(localStorage.getItem(key))); }catch{}
try{localStorage.setItem(key,JSON.stringify(prefs))}catch{}
const params=new URLSearchParams(location.search);
const bridge=window.chrome?.webview;
const desktop=params.has('desktop');
const monitors=monitorPicker(bridge,key,!!bridge&&!desktop&&!params.has('preview'));
let viewport=desktop&&params.has('width')?[Number(params.get('width')),Number(params.get('height'))]:null;
if(desktop)document.body.classList.add('wallpaper');
if(worlds.includes(params.get('world')))prefs.world=params.get('world');
const isXuan=()=>prefs.world==='xuanfang';
const isRina=()=>prefs.world==='rinascita';
const isLahai=()=>prefs.world==='lahai';
const modeKey=()=>isXuan()?'xuanMode':isRina()?'rinaMode':'mode';
const lightMode=()=>prefs[modeKey()];
if([...names,'auto','loop'].includes(params.get('mode'))) prefs[modeKey()]=params.get('mode');
let frozen=Number(localStorageSafe())||0;
function localStorageSafe(){try{return localStorage.getItem(key+'.pause')}catch{return null}}
if(!bridge&&matchMedia('(prefers-reduced-motion: reduce)').matches)frozen=Date.now();
let paused=!!frozen;
const poster=$('#fallback'),canvas=$('canvas'),panel=$('dialog');
const times=Array.from(panel.querySelectorAll('input[type=time]'));
const modes=Array.from(panel.querySelectorAll('[data-mode]'));
let dirty=true,ready=false,transition=1;
let covered=false,requestFrame=()=>{},visibilityChanged=()=>{};
const sleeping=()=>covered||document.hidden;
document.addEventListener('visibilitychange',()=>visibilityChanged());
const target=()=>sample({...prefs,mode:lightMode()},frozen||Date.now());
const weights=target().weights;
let from=weights.slice(),current;
function blendLight(){
  const t=transition*transition*(3-2*transition);
  const goal=target().weights;
  weights.forEach((_,i)=>weights[i]=from[i]*(1-t)+t*goal[i]);
}
// Keep only the lit periods in the DOM. A blend uses two images in normal playback.
let stillTimer,usingStills=false;
const stills=new Map();
function clearStills(){
  clearTimeout(stillTimer);
  usingStills=false;
  for(const img of stills.values())img.remove();
  stills.clear();
  poster.hidden=true;
  poster.removeAttribute('src');
}
function fallback(){
  usingStills=true;
  clearTimeout(stillTimer);
  if(sleeping())return;
  let last=performance.now();
  function frame(){
    if(sleeping()||ready)return;
    const now=performance.now();
    if(!paused)transition=Math.min(1,transition+(now-last)/3000);
    last=now;
    blendLight();
    let sum=0;
    const active=new Set();
    for(const [i,weight] of weights.entries()){
      if(weight<=0)continue;
      const name=posterFor(prefs.world,names[i]);
      active.add(name);
      let img=stills.get(name);
      if(!img){
        img=new Image();
        img.className='still';
        img.src=name+'.jpg';
        stills.set(name,img);
        $('#settings').before(img);
      }
      sum+=weight;
      img.style.zIndex=i+1;
      img.style.opacity=weight/sum;
    }
    for(const [name,img] of stills){
      if(!active.has(name)){img.remove();stills.delete(name);}
    }
    poster.hidden=true;
    poster.removeAttribute('src');
    if(!paused&&(transition<1||['auto','loop'].includes(lightMode())))
      stillTimer=setTimeout(frame,transition<1||lightMode()==='loop'?50:150);
  }
  frame();
}
visibilityChanged=()=>{if(usingStills)fallback();};
function status(){
  const {name}=target();
  const active=posterFor(prefs.world,name);
  if(active!==current){
    current=active;
    document.body.dataset.world=prefs.world;
    document.body.dataset.period=name;
    if(!ready&&!usingStills)poster.src=current+'.jpg';
  }
  $('#xuanStatus').textContent=ready?'倒悬方阵 · 光照时段':'静态预览 · 光照时段';
  const label=labels[names.indexOf(name)];
  const detail=lightMode()==='auto'?'按时间渐变':lightMode()==='loop'?'四时段循环':'固定时段';
  $('#status').textContent=label+'　·　'+detail+(ready?'':'　·　静态预览');
}
const seek=$('#phase');
const tideSeek=$('#tidePhase');
const tidePeriod=$('#tidePeriod'),tidePower=$('#tidePower');
const tideNow=()=>frozen||Date.now();
const motionMs=()=>tideNow()-prefs.motionEpoch;
const vortexSpeed=$('#vortexSpeed');
function setVortexSpeed(speed){
  prefs.vortex=retimeVortex(prefs.vortex,speed,motionMs());
  save(false);
}
vortexSpeed.oninput=()=>setVortexSpeed(vortexSpeed.valueAsNumber);
$('#resetVortex').onclick=()=>setVortexSpeed(defaultVortexSpeed);
function showVortex({speed}){
  fill(vortexSpeed,speed);
  vortexSpeed.setAttribute('aria-valuetext',speed+'%');
  vortexSpeed.nextElementSibling.value=speed+'%';
  if(vortexSpeed.disabled)return;
  const hint=$('#vortexHint');
  if(speed===0){
    hint.textContent='漩涡已停转，极光和潮汐独立播放。';
    return;
  }
  const seconds=Math.round(2*Math.PI*100/(vortexCoreRate*speed));
  const minutes=Math.floor(seconds/60);
  const duration=(minutes?minutes+' 分 ':'')+(seconds%60?seconds%60+' 秒':'');
  hint.textContent='内圈约 '+duration.trim()+' 一圈，调到 0% 可停转。';
}
function showTide(t){
  if(!panel.open||!isRina())return;
  if(!tideSeek.matches(':active'))fill(tideSeek,t*100);
  tideSeek.nextElementSibling.value=(t*100).toFixed(1)+'%';
}
function setTide(next,phase=tidePhase(prefs,tideNow())){
  const quiet=paused&&prefs.tide===next&&next.power===0;
  prefs.tide=next;
  prefs.tideEpoch=tideNow()-Math.round(phase*1000*next.period);
  if(quiet){showTide(phase);persist(false);}
  else save(false);
}
$('#tideStyle').onchange=e=>setTide({...prefs.tide,style:e.target.value});
tidePeriod.oninput=()=>setTide({...prefs.tide,period:tidePeriod.valueAsNumber});
tidePower.oninput=()=>setTide({...prefs.tide,power:tidePower.valueAsNumber});
tideSeek.oninput=()=>setTide(prefs.tide,tideSeek.valueAsNumber/100);
$('#resetTide').onclick=()=>setTide({...defaultTide},0);
let layout=()=>{},resolution=prefs.resolution;
function fill(input,value){
  input.value=value;
  const fraction=(input.valueAsNumber-Number(input.min))/(input.max-input.min);
  input.style.setProperty('--fill',fraction*100+'%');
}
function showPhase(phase){
  if(!panel.open||$('#wavePane').hidden)return;
  if(!seek.matches(':active'))fill(seek,phase);
  $('#clock').value=phase.toFixed(2)+' / '+prefs.wave.period.toFixed(2)+' 秒';
}
function setPhase(value){
  prefs.waveEpoch=(frozen||Date.now())-Math.round(value*1000);
  save(false);
}
function tune(next){
  // Hold the crest over the same terrain point when changing speed or width.
  const now=frozen||Date.now(),before=waveFrame(prefs.wave),after=waveFrame(next);
  const oldPhase=phaseAt(prefs,now);
  const route=(oldPhase-before.peak)/before.travel;
  const newPhase=after.peak+route*after.travel;
  prefs.wave=next;
  prefs.waveEpoch=now-Math.round(newPhase*1000);
  save(false);
}
const sliders=controls.map(([key,label,min,max,step,,unit])=>{
  const row=document.createElement('label');
  row.className='adjust';
  row.textContent=label;
  const input=document.createElement('input'),out=document.createElement('output');
  Object.assign(input,{type:'range',id:'wave-'+key,min,max,step});
  out.setAttribute('for',input.id);
  row.append(input,out);
  $('#adjustments').append(row);
  input.oninput=()=>tune({...prefs.wave,[key]:input.valueAsNumber});
  return ()=>{
    const value=prefs.wave[key];
    fill(input,value);
    out.value=(unit==='秒'?value.toFixed(key==='period'?2:1):unit==='×'?value.toFixed(2):value)+unit;
    input.setAttribute('aria-valuetext',out.value);
  };
});
seek.oninput=()=>setPhase(seek.valueAsNumber);
$('#classicWave').onclick=()=>tune(waveSettings(classicWave));
$('#restoreWave').onclick=()=>tune(waveSettings());
$('#restart').onclick=()=>{
  if(paused)$('#pause').click();
  setPhase(0);
};
function fitPreview(){
  const tuning=panel.open&&!$('#wavePane').hidden;
  document.body.classList.toggle('tuning',tuning);
  if(!tuning){
    canvas.removeAttribute('style');
    layout();
    return;
  }
  const compact=innerWidth<=740;
  const w=Math.max(1,(compact?innerWidth:panel.getBoundingClientRect().left)-24);
  const h=compact?Math.min(innerHeight*.36,innerWidth*.56):innerHeight-24;
  const ratio=screen.width/screen.height;
  const width=Math.min(w,h*ratio),height=width/ratio;
  Object.assign(canvas.style,{width:width+'px',height:height+'px',
    left:(12+(w-width)/2)+'px',top:(12+(h-height)/2)+'px'});
  layout(width,height);
}
function page(wave){
  $('#pages').hidden=isXuan();
  $('#waveTab').textContent=isRina()?'漩涡与潮汐':'网格波浪';
  $('#waveTab').setAttribute('aria-controls',isRina()?'tidePane':'wavePane');
  $('#tidePane').hidden=!isRina()||!wave;
  showTide(tidePhase(prefs,tideNow()));
  $('#xuanStatus').hidden=!isXuan();
  $('#wavePane').hidden=!isLahai()||!wave;
  $('#lightPane').hidden=!isXuan()&&wave;
  $('#waveTab').setAttribute('aria-selected',wave);
  $('#lightTab').setAttribute('aria-selected',!wave);
  $('#hint').hidden=ready;
  panel.scrollTop=0;
  fitPreview();
  showPhase(phaseAt(prefs,frozen||Date.now()));
}
$('#lightTab').onclick=()=>page(false);
$('#waveTab').onclick=()=>page(true);
panel.addEventListener('close',fitPreview);
function effectsOpen(){return !$('#wavePane').hidden||!$('#tidePane').hidden;}
function openPanel(){panel.showModal();page(effectsOpen());}
function update(blend=false){
  if(blend){from=weights.slice();transition=paused?1:0;}
  dirty=true;
  if($('#world').value!==prefs.world){
    $('#world').value=prefs.world;
    page(false);
  }
  status();
  showVortex(prefs.vortex);
  $('#tideStyle').value=prefs.tide.style;
  fill(tidePeriod,prefs.tide.period);
  fill(tidePower,prefs.tide.power);
  tidePeriod.nextElementSibling.value=prefs.tide.period.toFixed(1)+' 秒';
  tidePower.nextElementSibling.value=prefs.tide.power+'%';
  showTide(tidePhase(prefs,tideNow()));
  for(const sync of sliders)sync();
  seek.max=prefs.wave.period;
  showPhase(phaseAt(prefs,frozen||Date.now()));
  for(const b of modes)b.setAttribute('aria-pressed',String(b.dataset.mode===lightMode()));
  $('#times').hidden=lightMode()!=='auto';
  $('#duration').hidden=lightMode()!=='loop';
  times.forEach((el,k)=>el.value=prefs.times[k]);
  $('#minutes').value=prefs.minutes;
  $('#fps').value=prefs.fps;
  $('#resolution').value=prefs.resolution;
  monitors.resolution(prefs.resolution);
  if(resolution!==prefs.resolution){
    resolution=prefs.resolution;
    fitPreview();
  }
  $('#pause').textContent=paused?'继续动画':'暂停动画';
  if(usingStills)fallback();else requestFrame();
}
function save(blend=true){
  update(blend);
  persist(blend);
}
function persist(blend){
  try{
    localStorage.setItem(key,JSON.stringify(prefs));
    localStorage.setItem(key+'.pause',String(frozen));
  }catch{}
  bridge?.postMessage({prefs,frozen,blend});
}
function choose(mode){
  if(mode==='loop'&&lightMode()!==mode)prefs.epoch=frozen||Date.now();
  prefs[modeKey()]=mode;save();
}
if(bridge){
  bridge.addEventListener('message',({data})=>{
    if(typeof data.covered==='boolean'){
      covered=data.covered;
      visibilityChanged();
    }else if(data.displays)monitors.receive(data);
    else if(data.viewport){viewport=data.viewport;layout();}
    else if(data==='active')$('#apply').textContent='已应用 · 收起至托盘';
    else if(data==='inactive')$('#apply').textContent='应用到主屏幕';
    else if(data==='settings'&&!panel.open)openPanel();
    else if(data.prefs){
      prefs=settings(data.prefs);frozen=data.frozen;paused=!!frozen;update(data.blend);
    }
  });
}
$('#world').onchange=e=>{
  prefs.world=e.target.value;
  page(false);
  save(false);
};
$('#minutes').onchange=e=>{
  prefs.minutes=Number(e.target.value);prefs.epoch=frozen||Date.now();save();
};
$('#reset').onclick=()=>{prefs.times=defaults.slice();$('#error').hidden=true;save()};
times.forEach((input,i)=>{
  input.value=prefs.times[i];
  input.onchange=()=>{
    const values=times.map(t=>t.value);
    if(valid(values)){
      prefs.times=values;$('#error').hidden=true;save();
    }else{
      $('#error').hidden=false;
      times.forEach((el,k)=>el.value=prefs.times[k]);
    }
  };
});
for(const b of modes)b.onclick=()=>choose(b.dataset.mode);
$('#resolution').onchange=e=>{prefs.resolution=Number(e.target.value);save(false)};
$('#fps').onchange=e=>{prefs.fps=Number(e.target.value);save(false)};
$('#pause').onclick=()=>{
  const now=Date.now();
  if(paused){prefs.epoch+=now-frozen;prefs.waveEpoch+=now-frozen;prefs.motionEpoch+=now-frozen;prefs.tideEpoch+=now-frozen;}
  frozen=paused?0:now;paused=!paused;save(!paused);
};
const toggle=()=>desktop?null:panel.open?panel.close():openPanel();
$('#settings').onclick=toggle;
$('#close').onclick=toggle;
panel.onclick=e=>{if(e.target===panel)toggle()};
canvas.onclick=toggle;
document.addEventListener('click',e=>{if(e.target.matches('.still,#fallback'))toggle()});
let timer;
function wake(){
  document.body.classList.add('awake');
  clearTimeout(timer);
  timer=setTimeout(()=>document.body.classList.remove('awake'),2400);
}
window.addEventListener('pointermove',wake);
window.addEventListener('keydown',e=>{
  if(e.repeat||e.altKey||e.ctrlKey||e.metaKey||e.target.matches('input,select'))return;
  if(e.code==='KeyS')toggle();
  if(/^Digit[0-5]$/.test(e.code))choose(['auto',...names,'loop'][+e.code.at(-1)]);
  if(e.code==='Space'&&!panel.open&&!e.target.matches('button')){
    e.preventDefault();$('#pause').click();
  }
  if(e.code==='KeyF')document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen?.();
});
update();
if(!desktop)setInterval(()=>{if(!sleeping()&&!paused)status();},1000);
async function start(){
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false});
  const images=new T.ImageLoader();
  async function texture(url,tex=new T.Texture()){
    tex.image=await images.loadAsync(url);
    tex.flipY=false;
    // WebGL owns the mip chain once uploaded. Decode again on context restore.
    tex.onUpdate=map=>{map.image=null;};
    tex.needsUpdate=true;
    return tex;
  }
  const [gltf,atlas,detail]=await Promise.all([
    new GLTFLoader().loadAsync(valley),texture(relief),texture(strata)
  ]);
  for(const image of [atlas,detail]){
    image.colorSpace=T.NoColorSpace;
    image.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
  }
  detail.wrapS=detail.wrapT=T.RepeatWrapping;
  const camera=new T.PerspectiveCamera(verticalFov,1,.045,680);
  camera.layers.enable(2);
  camera.position.set(0,.71,-5);
  camera.rotation.set(cameraPitch,0,0,'YXZ');
  camera.updateMatrixWorld();
  const scene=new T.Scene();
  const shore=mountains(scene,gltf.scene,atlas,detail);
  let sky,skyMap,pendingSky;
  async function prepareSky(){
    if(!isRina()||skyMap)return;
    if(!pendingSky)pendingSky=texture(skySource).finally(()=>{pendingSky=null;});
    const map=await pendingSky;
    if(isRina())skyMap=map;
    else map.dispose();
  }
  function showWorld(){
    if(sky?.name===prefs.world)return;
    if(sky){
      scene.remove(sky);
      sky.traverse(obj=>{
        if(!obj.material)return;
        obj.geometry.dispose();
        obj.material.uniforms.skyline?.value.dispose();
        obj.material.dispose();
      });
    }
    if(!isRina()){skyMap?.dispose();skyMap=null;}
    sky=new T.Group();
    sky.name=prefs.world;
    if(isRina())rinascita(sky,skyMap);
    else if(isXuan())xuanfang(sky);
    else {firmament(sky);stones(sky);canopy(sky);motes(sky);}
    scene.add(sky);
    shared.xuan.value=isXuan();
    shared.rina.value=isRina();
    camera.rotation.x=isRina()?rinaPitch:cameraPitch;
  }
  const water=lake(scene,shore,detail);
  function resize(w=innerWidth,h=innerHeight,dpr=devicePixelRatio){
    const [physicalWidth,physicalHeight]=viewport||[w*dpr,h*dpr];
    const [width,height]=renderSize(physicalWidth,physicalHeight,prefs.resolution);
    if(canvas.width!==width||canvas.height!==height)renderer.setSize(width,height,false);
    if(desktop)bridge?.postMessage({pixels:width+' × '+height,limit:prefs.resolution});
    shared.uHeight.value=height;
    water.resize(width,height);
    camera.aspect=physicalWidth/physicalHeight;
    camera.fov=verticalFov+10*T.MathUtils.clamp((1.5-camera.aspect)/1.07,0,1);
    camera.updateProjectionMatrix();dirty=true;requestFrame();
  }
  layout=resize;
  resize();
  window.addEventListener('resize',fitPreview);
  function draw(phase=phaseAt(prefs,tideNow()),tide=tidePhase(prefs,tideNow()),elapsedMs=motionMs()){
    // All wallpaper surfaces share a clock, including newly connected displays.
    if(desktop)shared.uTime.value=elapsedMs/1000;
    shared.uOrbit.value=vortexTime(prefs.vortex,elapsedMs);
    showWorld();
    const w=prefs.wave;
    const {travel,half,peak,core}=waveFrame(w);
    shared.waveClock.value.set(phase,w.period,travel,peak);
    shared.waveBand.value.set(half,core,w.rise,w.fall);
    shared.shoulder.value=w.halo/100;
    shared.wavePower.value=isLahai()?w.power/100:0;
    const {style,power}=prefs.tide;
    shared.tide.value.set(power?tide:0,style==='farOnly'?0:power/100,style==='shore'?0:power/100);
    showTide(tide);
    showPhase(phase);
    blendLight();
    setLight(weights);
    water.draw(renderer,camera);
    renderer.render(scene,camera);
    dirty=false;
  }
  let last=0,next=0,scheduled=0,since=0;
  requestFrame=()=>{
    if(ready&&!scheduled&&!sleeping()&&(!paused||dirty))scheduled=requestAnimationFrame(loop);
  };
  function loop(now){
    scheduled=0;
    if(!ready||sleeping())return;
    if(isRina()&&!skyMap){
      if(!pendingSky)prepareSky().then(()=>{dirty=true;requestFrame();}).catch(failed);
      return;
    }
    if(dirty||(!paused&&now>=next-1)){
      const dt=last?Math.min(.1,(now-last)/1000):0;
      last=now;
      const step=1000/prefs.fps;
      next=next>now-step&&next<=now+1?next+step:now+step;
      if(!paused){
        shared.uTime.value+=dt;
        transition=Math.min(1,transition+dt/3);
      }
      draw();
    }
    requestFrame();
  }
  visibilityChanged=()=>{
    if(sleeping()){
      if(!since)since=performance.now();
      if(scheduled)cancelAnimationFrame(scheduled);
      scheduled=0;
      clearTimeout(stillTimer);
      return;
    }
    if(since&&!paused)transition=Math.min(1,transition+(performance.now()-since)/3000);
    last=next=since=0;
    dirty=true;
    if(usingStills)fallback();else requestFrame();
  };
  function failed(e){
    console.error(e);ready=false;fallback();
  }
  let generation=0;
  canvas.addEventListener('webglcontextlost',e=>{
    e.preventDefault();generation++;ready=false;fallback();
  });
  canvas.addEventListener('webglcontextrestored',async()=>{
    const id=generation;
    try{
      await Promise.all([texture(relief,atlas),texture(strata,detail),
        skyMap?texture(skySource,skyMap):prepareSky()]);
      if(generation!==id)return;
      ready=dirty=true;
      clearStills();requestFrame();
    }catch(e){failed(e);}
  });
  await prepareSky();
  draw();clearStills();ready=true;
  /* CAPTURE */
  requestFrame();
}
start().catch(e=>{console.error(e);fallback()}).then(()=>{
  status();
  if(!ready){
    $('#vortexHint').textContent='静态预览 · 启用 WebGL 2 后可调节转速。';
    $('#tideHint').textContent='静态预览 · 启用 WebGL 2 后可调节潮汐。';
    for(const item of $('#tidePane').querySelectorAll('input,button,select'))item.disabled=true;
  }
  if(params.has('settings'))openPanel();
  else if(panel.open)page(effectsOpen());
  bridge?.postMessage(ready?'ready':'fallback');
  window.dispatchEvent(new Event('scene-ready'));
});
