import * as T from 'three';
import {shared,setLight} from './common.js';
import {firmament,motes} from './sky.js';
import {mountains} from './land.js';
import {stones} from './stone.js';
import {lake} from './lake.js';
import {canopy} from './canopy.js';
import {names,period,settings,valid} from './cycle.js';

const $=s=>document.querySelector(s);
const key='lahai-ro.v1';
let prefs=settings();
try { prefs=settings(JSON.parse(localStorage.getItem(key))); }catch{}
const params=new URLSearchParams(location.search);
if([...names,'auto'].includes(params.get('mode'))) prefs.mode=params.get('mode');
const resolve=()=>prefs.mode==='auto'?period(prefs.times,new Date()):prefs.mode;
let current=resolve(),paused=matchMedia('(prefers-reduced-motion: reduce)').matches;
const poster=$('#fallback'),canvas=$('canvas'),panel=$('dialog');
const times=Array.from(panel.querySelectorAll('input[type=time]'));
const modes=Array.from(panel.querySelectorAll('[data-mode]'));
let dirty=true,ready=false,transition=1;
const weights=names.map(n=>+(current===n));
let from=weights.slice();
function update(){
  const target=resolve();
  if(target!==current){
    current=target;
    from=weights.slice();
    transition=paused?1:0;
    dirty=true;
  }
  poster.src=window.posters[current];
  for(const b of modes)b.setAttribute('aria-pressed',String(b.dataset.mode===prefs.mode));
  $('#times').hidden=prefs.mode!=='auto';
  $('#fps').value=prefs.fps;
  $('#pause').textContent=paused?'继续动画':'暂停动画';
  document.body.dataset.period=current;
}
function save(){
  update();
  try{localStorage.setItem(key,JSON.stringify(prefs));}catch{}
}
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
for(const b of modes)b.onclick=()=>{prefs.mode=b.dataset.mode;save()};
$('#fps').onchange=e=>{prefs.fps=Number(e.target.value);save()};
$('#pause').onclick=()=>{paused=!paused;dirty=true;update()};
const toggle=()=>panel.open?panel.close():panel.showModal();
$('#settings').onclick=toggle;
$('#close').onclick=toggle;
panel.onclick=e=>{if(e.target===panel)toggle()};
canvas.onclick=toggle;
poster.onclick=toggle;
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
  if(/^Digit[0-4]$/.test(e.code)){prefs.mode=['auto',...names][+e.code.at(-1)];save();}
  if(e.code==='Space'&&!panel.open&&!e.target.matches('button')){
    e.preventDefault();$('#pause').click();
  }
  if(e.code==='KeyF')document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen?.();
});
update();
setInterval(()=>{if(resolve()!==current)update()},1000);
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
    const t=transition*transition*(3-2*transition);
    weights.forEach((_,i)=>weights[i]=from[i]*(1-t)+t*Number(current===names[i]));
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
    transition=paused?1:Math.min(1,transition+dt/1.6);
    draw();
  }
  document.addEventListener('visibilitychange',()=>{last=next=0;if(!document.hidden){update();dirty=true;}});
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();poster.hidden=false;ready=false});
  canvas.addEventListener('webglcontextrestored',()=>{draw();poster.hidden=true;ready=true});
  draw();poster.hidden=true;ready=true;
  /* CAPTURE */
  requestAnimationFrame(loop);
}
try{start()}catch(e){console.error(e);poster.hidden=false}
