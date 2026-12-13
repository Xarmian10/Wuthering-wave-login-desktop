import * as T from 'three';
import {shared,setLight} from './common.js';
import {firmament,motes} from './sky.js';
import {mountains} from './land.js';
import {stones} from './stone.js';
import {lake} from './lake.js';
import {canopy} from './canopy.js';
import {names,labels,defaults,sample,settings,valid} from './cycle.js';

const $=s=>document.querySelector(s);
const key='lahai-ro.v1';
let prefs=settings();
try { prefs=settings(JSON.parse(localStorage.getItem(key))); }catch{}
const params=new URLSearchParams(location.search);
const bridge=window.chrome?.webview;
const desktop=params.has('desktop');
if(desktop)document.body.classList.add('wallpaper');
if([...names,'auto','loop'].includes(params.get('mode'))) prefs.mode=params.get('mode');
let frozen=Number(localStorageSafe())||0;
function localStorageSafe(){try{return localStorage.getItem(key+'.pause')}catch{return null}}
if(!bridge&&matchMedia('(prefers-reduced-motion: reduce)').matches)frozen=Date.now();
let paused=!!frozen;
const poster=$('#fallback'),canvas=$('canvas'),panel=$('dialog');
const times=Array.from(panel.querySelectorAll('input[type=time]'));
const modes=Array.from(panel.querySelectorAll('[data-mode]'));
let dirty=true,ready=false,transition=1;
const target=()=>sample(prefs,frozen||Date.now());
const weights=target().weights;
let from=weights.slice(),current;
function blendLight(){
  const t=transition*transition*(3-2*transition);
  const goal=target().weights;
  weights.forEach((_,i)=>weights[i]=from[i]*(1-t)+t*goal[i]);
}
// On machines without WebGL, composite the stills with the same lighting
// weights. Normalize alpha from back to front so the sky never dims to black.
let stills;
function fallback(){
  if(!stills){
    stills=names.map((name,i)=>{
      const img=i?new Image():poster;
      img.className='still';
      img.src=window.posters[name];
      if(i)$('#settings').before(img);
      return img;
    });
  }
  for(const image of stills)image.hidden=false;
  let last=performance.now();
  function frame(){
    if(ready){for(const image of stills)image.hidden=true;return;}
    const now=performance.now();
    if(!paused)transition=Math.min(1,transition+(now-last)/3000);
    last=now;
    blendLight();
    let sum=0;
    for(let i=0;i<4;i++){
      sum+=weights[i];
      stills[i].style.opacity=sum?weights[i]/sum:0;
    }
    setTimeout(frame,transition<1||prefs.mode==='loop'?50:150);
  }
  frame();
}
function status(){
  const {name}=target();
  if(name!==current){
    current=name;
    document.body.dataset.period=current;
    if(!ready&&!stills)poster.src=window.posters[current];
  }
  const label=labels[names.indexOf(current)];
  const detail=prefs.mode==='auto'?'按时间渐变':prefs.mode==='loop'?'四时段循环':'固定时段';
  $('#status').textContent=label+'　·　'+detail+(ready?'':'　·　静态预览');
}
function update(blend=false){
  if(blend){from=weights.slice();transition=paused?1:0;}
  dirty=true;
  status();
  for(const b of modes)b.setAttribute('aria-pressed',String(b.dataset.mode===prefs.mode));
  $('#times').hidden=prefs.mode!=='auto';
  $('#duration').hidden=prefs.mode!=='loop';
  times.forEach((el,k)=>el.value=prefs.times[k]);
  $('#minutes').value=prefs.minutes;
  $('#fps').value=prefs.fps;
  $('#pause').textContent=paused?'继续动画':'暂停动画';
}
function save(blend=true){
  update(blend);
  try{
    localStorage.setItem(key,JSON.stringify(prefs));
    localStorage.setItem(key+'.pause',String(frozen));
  }catch{}
  bridge?.postMessage({prefs,frozen,blend});
}
function choose(mode){
  if(mode==='loop'&&prefs.mode!==mode)prefs.epoch=frozen||Date.now();
  prefs.mode=mode;save();
}
if(bridge){
  $('#apply').hidden=desktop||params.has('preview');
  $('#apply').onclick=()=>bridge.postMessage('apply');
  bridge.addEventListener('message',({data})=>{
    if(data==='active')$('#apply').textContent='已应用 · 收起至托盘';
    else if(data==='inactive')$('#apply').textContent='应用到主屏幕';
    else if(data==='settings'&&!panel.open)panel.showModal();
    else if(data.prefs){
      prefs=settings(data.prefs);frozen=data.frozen;paused=!!frozen;update(data.blend);
    }
  });
}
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
$('#fps').onchange=e=>{prefs.fps=Number(e.target.value);save(false)};
$('#pause').onclick=()=>{
  const now=Date.now();
  if(paused)prefs.epoch+=now-frozen;
  frozen=paused?0:now;paused=!paused;save(!paused);
};
const toggle=()=>desktop?null:panel.open?panel.close():panel.showModal();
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
setInterval(status,1000);
function start(){
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false});
  const camera=new T.PerspectiveCamera(79,1,.045,580);
  camera.layers.enable(2);
  camera.position.set(0,.71,-5);
  camera.rotation.set(.287,0,0,'YXZ');
  camera.updateMatrixWorld();
  const scene=new T.Scene();
  firmament(scene);mountains(scene);stones(scene);canopy(scene);motes(scene);
  const water=lake(scene);
  function resize(w=innerWidth,h=innerHeight,dpr=devicePixelRatio){
    const scale=Math.min(dpr,2,Math.sqrt(8294400/(w*h)));
    const width=Math.max(1,Math.round(w*scale)),height=Math.max(1,Math.round(h*scale));
    renderer.setSize(width,height,false);
    shared.uHeight.value=height;
    water.resize(width,height);
    camera.aspect=w/h;
    camera.fov=79+10*T.MathUtils.clamp((1.5-camera.aspect)/1.07,0,1);
    camera.updateProjectionMatrix();dirty=true;
  }
  resize();
  window.addEventListener('resize',()=>resize());
  function draw(){
    blendLight();
    setLight(weights);
    water.draw(renderer,camera);
    renderer.render(scene,camera);
    dirty=false;
  }
  let last=0,next=0;
  function loop(now){
    requestAnimationFrame(loop);
    if(!ready||document.hidden||(!dirty&&(paused||now<next-1)))return;
    const dt=last?Math.min(.1,(now-last)/1000):0;
    last=now;
    const step=1000/prefs.fps;
    next=next>now-step?next+step:now+step;
    if(!paused)shared.uTime.value+=dt;
    if(!paused)transition=Math.min(1,transition+dt/3);
    draw();
  }
  document.addEventListener('visibilitychange',()=>{last=next=0;if(!document.hidden){update();dirty=true;}});
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();ready=false;fallback()});
  canvas.addEventListener('webglcontextrestored',()=>{draw();poster.hidden=true;ready=true});
  draw();poster.hidden=true;ready=true;
  /* CAPTURE */
  requestAnimationFrame(loop);
}
try{start()}catch(e){console.error(e);fallback()}

status();
if(params.has('settings'))panel.showModal();
bridge?.postMessage(ready?'ready':'fallback');
