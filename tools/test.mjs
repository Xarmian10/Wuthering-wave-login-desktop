import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {spawnSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {defaults,names,period,valid,settings} from '../src/cycle.js';
for(let t=0;t<1440;t++){
  const date=new Date(2026,1,1,Math.floor(t/60),t%60);
  assert.equal(period(defaults,date),t<300?'night':t<480?'dawn':t<1020?'day':t<1140?'dusk':'night');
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
   for(let i=0;i<18;i++)frame();
   colors.push(hash());
   check(document.body.dataset.period===n,'switch '+n);
 }
 check(new Set(colors).size===4,'lighting');
 frame();check(hash()!==colors.at(-1),'animation');
 q('#pause').click();frame();const frozen=hash();frame();check(hash()===frozen,'pause');
 q('#pause').click();frame();check(hash()!==frozen,'resume');
 q('[data-mode=auto]').click();
 const time=q('input');
 time.value='04:15';time.dispatchEvent(new Event('change'));
 check(JSON.parse(localStorage.getItem('lahai-ro.v1')).times[0]==='04:15','save');
 time.value='10:00';time.dispatchEvent(new Event('change'));
 check(time.value==='04:15','reject overlap');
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
