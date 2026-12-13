import {makeLens} from './focus.js';
import {sampleCamera,duration,pathTime} from './path.js';
import * as T from 'three';
import {shared} from './common.js';
import {firmament,motes} from './sky.js';
import {mountains} from './land.js';
import {stones,rockReady} from './stone.js';
import {lake} from './lake.js';

async function run(){
await rockReady;
const canvas=document.querySelector('canvas');
const poster=document.querySelector('#fallback');
const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance',alpha:false});
const camera=new T.PerspectiveCamera(46,1,.045,580);
camera.layers.enable(1);
const pose=new Float64Array(5);
const scene=new T.Scene();
firmament(scene);
mountains(scene);
stones(scene);
motes(scene);
const water=lake(scene),lens=makeLens();
const cursor=new T.Vector2(),look=new T.Vector2();
let phase=0,travelling=false;
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
let zoom=0,desired=0,paused=reduced,dirty=true;
function resize(){
  const w=innerWidth,h=innerHeight;
  const budget=matchMedia('(pointer:coarse)').matches?1280000:2736000;
  const scale=Math.min(devicePixelRatio,2,Math.sqrt(budget/(w*h)));
  const width=Math.round(w*scale),height=Math.round(h*scale);
  renderer.setSize(width,height,false);
  shared.uHeight.value=height;
  water.resize(width,height);
  lens.resize(width,height);
  camera.aspect=w/h;
  dirty=true;
}
window.addEventListener('resize',resize);
resize();
lens.prepare(renderer);
renderer.compile(scene,camera);
function point(e){
  return new T.Vector2(e.clientX/innerWidth*2-1,1-e.clientY/innerHeight*2);
}
window.addEventListener('pointermove',e=>{if(!reduced)cursor.copy(point(e))});
document.documentElement.addEventListener('pointerleave',()=>cursor.set(0,0));
function begin(){
  if(phase===0&&!travelling){
    paused=false;travelling=true;desired=0;cursor.set(0,0);
    if(reduced){phase=1;travelling=false;dirty=true;paused=true;}
  }
}
window.addEventListener('pointerdown',e=>{
  if(!e.isPrimary||e.button!==0)return;
  if(!phase&&!travelling)begin();
  else if(!travelling&&!paused)water.click(point(e),camera);
});
window.addEventListener('wheel',e=>{if(phase!==1)return;desired=T.MathUtils.clamp(desired-e.deltaY*.001,-1,1);dirty=true},{passive:true});
window.addEventListener('keydown',e=>{
  if(e.code==='Enter'&&!e.repeat)begin();
  if(e.code==='Space'){e.preventDefault();if(!e.repeat)paused=!paused;}
  if(e.code==='KeyF'&&!e.repeat){
    if(document.fullscreenElement)document.exitFullscreen();
    else document.documentElement.requestFullscreen?.().catch(()=>{});
  }
  if(e.code==='KeyR'){phase=0;travelling=false;paused=reduced;desired=0;cursor.set(0,0);dirty=true;}
});
function draw(dt){
  const t=shared.uTime.value;
  const blend=paused?1:1-Math.exp(-dt*3.1);
  look.lerp(cursor,blend);
  zoom+=(desired-zoom)*blend;
  const narrow=T.MathUtils.clamp((1.5-camera.aspect)/1.07,0,1);
  const u=pathTime(phase);
  const [x,y,z,angle,pitch]=sampleCamera(u,pose);
  const steady=1-Math.sin(u*Math.PI)**2;
  const pan=(.024*Math.sin(t*.13)+look.x*.135)*steady;
  const tilt=(.008*Math.sin(t*.28)+look.y*.05)*steady;
  camera.fov=angle+10*narrow-zoom*3.25*u;
  camera.position.set(x+pan,y+tilt,z+2.6*narrow*u**5-zoom*.95*u**3);
  camera.rotation.set(pitch+steady*.003*look.y,pan*.087,0,'YXZ');
  camera.updateProjectionMatrix();camera.updateMatrixWorld();
  water.draw(renderer,camera);
  lens.draw(renderer,scene,camera,u);
  dirty=false;
}
let last=0;
function frame(now){
  const dt=last?Math.min(.05,(now-last)/1000):0;
  last=now;
  if(!document.hidden&&(!paused||dirty)){
    if(!paused){
      shared.uTime.value+=dt;
      if(travelling){
        phase=Math.min(1,phase+dt/duration);
        if(phase===1)travelling=false;
      }
    }
    draw(dt);
  }
  requestAnimationFrame(frame);
}
document.addEventListener('visibilitychange',()=>{last=0;});
canvas.addEventListener('webglcontextlost',()=>{poster.hidden=false;});
canvas.addEventListener('webglcontextrestored',()=>{dirty=true;poster.hidden=true;});
if(poster.classList.contains('close'))begin();
// Warm up the intermediate render target and all visible materials before
// the first click, avoiding a deferred driver compile midway into the shot.
if(phase===0){
  phase=.52;
  draw(0);
  phase=0;
}
poster.hidden=true;
draw(0);
requestAnimationFrame(frame);
}
run().catch(error=>{console.error(error);document.querySelector('#fallback').hidden=false;});

