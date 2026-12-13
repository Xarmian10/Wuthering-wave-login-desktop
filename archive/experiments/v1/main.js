import * as T from 'three';
import {shared} from './common.js';
import {firmament,motes} from './sky.js';
import {mountains} from './land.js';
import {stones} from './stone.js';
import {lake} from './lake.js';

const canvas=document.querySelector('canvas');
const poster=document.querySelector('#fallback');
const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance',alpha:false});
const camera=new T.PerspectiveCamera(46,1,.12,350);
const scene=new T.Scene();
firmament(scene);
mountains(scene);
stones(scene);
motes(scene);
const water=lake(scene);
const cursor=new T.Vector2(),look=new T.Vector2();
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
let zoom=0,desired=0,paused=reduced,dirty=true;
function resize(){
  const w=innerWidth,h=innerHeight;
  const budget=matchMedia('(pointer:coarse)').matches?1555200:3456000;
  const scale=Math.min(devicePixelRatio,2,Math.sqrt(budget/(w*h)));
  const width=Math.round(w*scale),height=Math.round(h*scale);
  renderer.setSize(width,height,false);
  shared.uHeight.value=height;
  water.resize(width,height);
  camera.aspect=w/h;
  dirty=true;
}
window.addEventListener('resize',resize);
resize();
function point(e){
  return new T.Vector2(e.clientX/innerWidth*2-1,1-e.clientY/innerHeight*2);
}
window.addEventListener('pointermove',e=>{if(!reduced)cursor.copy(point(e))});
document.documentElement.addEventListener('pointerleave',()=>cursor.set(0,0));
window.addEventListener('pointerdown',e=>{if(e.isPrimary&&!paused)water.click(point(e),camera)});
window.addEventListener('wheel',e=>{desired=T.MathUtils.clamp(desired-e.deltaY*.001,-1,1);dirty=true},{passive:true});
window.addEventListener('keydown',e=>{
  if(e.code==='Space'){e.preventDefault();if(!e.repeat)paused=!paused;}
  if(e.code==='KeyF'&&!e.repeat){
    if(document.fullscreenElement)document.exitFullscreen();
    else document.documentElement.requestFullscreen?.().catch(()=>{});
  }
  if(e.code==='KeyR'){desired=0;cursor.set(0,0);dirty=true;}
});
function draw(dt){
  const t=shared.uTime.value;
  const blend=paused?1:1-Math.exp(-dt*3.1);
  look.lerp(cursor,blend);
  zoom+=(desired-zoom)*blend;
  const narrow=T.MathUtils.clamp((1.5-camera.aspect)/1.07,0,1);
  camera.fov=46+10*narrow-zoom*3.8;
  camera.position.set(.085*Math.sin(t*.13)+look.x*.46,2.45+.02*Math.sin(t*.28)+look.y*.115,10.56+.064*Math.sin(.165*t)-1.12*zoom+2.62*narrow);
  camera.lookAt(.085*look.x,3.36+.075*look.y+.14*narrow-.11*zoom,0);
  camera.updateProjectionMatrix();camera.updateMatrixWorld();
  water.draw(renderer,camera);
  renderer.render(scene,camera);
  dirty=false;
}
let last=0;
function frame(now){
  const dt=last?Math.min(.1,(now-last)/1000):0;
  last=now;
  if(!document.hidden&&(!paused||dirty)){
    if(!paused)shared.uTime.value+=dt;
    draw(dt);
  }
  requestAnimationFrame(frame);
}
canvas.addEventListener('webglcontextlost',()=>{poster.hidden=false;});
canvas.addEventListener('webglcontextrestored',()=>{dirty=true;poster.hidden=true;});
poster.hidden=true;
draw(0);
requestAnimationFrame(frame);

