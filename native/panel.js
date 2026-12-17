// The 1.x HTML/CSS runs only inside the preferences window. Diligent owns the preview.
import '../src/ui.js';
import {controls,classicWave,waveSettings} from '../src/wave.js';
import {renderSize} from '../src/displays.js';

const $=s=>document.querySelector(s),bridge=window.chrome.webview;
const send=(...args)=>bridge.postMessage(args.join(' '));
const dialog=$('dialog'),world=$('#world'),times=$('#times'),error=$('#error');
const names=['dawn','day','dusk','night','firstLight','afterglow'];
const buttons=names.map(n=>$('[data-mode="'+n+'"]'));
const labels=buttons.map(b=>b.textContent);
const auto=$('[data-mode=auto]'),loop=$('[data-mode=loop]');
const modes=[loop,auto,...buttons];
let state,editing=false,period=-1,fields=[];
$('canvas').remove();
$('#fallback').remove();
times.querySelectorAll('label').forEach(e=>e.remove());
document.head.insertAdjacentHTML('beforeend','<style>'+
 'body,body.tuning{background:transparent}dialog{background:#0b1c30;box-shadow:none}'+
 'dialog:not([open]){display:none}dialog[open]~*{visibility:hidden}'+
 'body:has(dialog[open]) #settings{display:none}#settings{opacity:1;background:#10263d}'+
 'body[data-world=xuanfang] nav{grid-template-columns:repeat(6,1fr)}'+
 'body[data-world=xuanfang] nav button{grid-column:span 2}'+
 'body[data-world=xuanfang] nav button:is([data-mode=auto],[data-mode=loop]){grid-column:span 3}'+
 '#times{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px 12px}'+
 '#times>div,#error{grid-column:span 2}#times label{margin:0;font-size:13px}'+
 '#times input{min-width:0;width:calc(100% - 34px);padding:4px;font-size:13px}'+
 '#xuanStatus{margin:12px 0 0}#lightPane nav{margin-top:12px}'+
 '@media(max-height:760px){section{padding:13px 16px}#times,nav,#status{margin:9px 0}'+
 'footer{padding-top:9px}#startupRow,#displayRow,#apply{margin-top:8px}button{padding-block:5px}}'+
 '@media(max-width:390px){#times{grid-template-columns:1fr}#times input{width:128px}}'+
 '</style>');
const hhmm=n=>[Math.floor(n/60),n%60].map(x=>String(x).padStart(2,'0')).join(':');
function bounds(){
  const el=dialog.open?dialog:$('#settings');
  const box=el.getBoundingClientRect(),px=devicePixelRatio;
  send('bounds',...[box.left,box.top,box.right,box.bottom,dialog.open?18:21].map(n=>Math.round(n*px)),
       +(dialog.open&&editing&&state.scene===1));
}
new ResizeObserver(bounds).observe(dialog);
addEventListener('resize',bounds);
function open(){
  if(!dialog.open)dialog.showModal();
  dialog.scrollTop=0;
  bounds();
}
$('#settings').onclick=open;
$('#close').onclick=()=>dialog.close();
dialog.addEventListener('close',bounds);
document.addEventListener('keydown',e=>{
  if(e.target.matches('input,select')||e.altKey||e.ctrlKey||e.metaKey)return;
  if(e.code==='KeyS')dialog.open?dialog.close():open();
  if(e.code==='KeyF')send('fullscreen');
  if(e.code==='Space'&&!e.target.matches('button')){e.preventDefault();$('#pause').click();}
});
function setPage(effects){
  const scene=state.scene;
  editing=effects&&scene!==2;
  send('editing',+editing);
  $('#pages').hidden=scene===2;
  $('#xuanStatus').hidden=scene!==2;
  $('#xuanStatus').textContent='倒悬方阵 · 光照时段';
  $('#waveTab').textContent=scene===0?'漩涡与潮汐':'网格波浪';
  $('#waveTab').setAttribute('aria-controls',scene===0?'tidePane':'wavePane');
  $('#waveTab').setAttribute('aria-selected',editing);
  $('#lightTab').setAttribute('aria-selected',!editing);
  $('#wavePane').hidden=scene!==1||!editing;
  $('#tidePane').hidden=scene!==0||!editing;
  $('#lightPane').hidden=editing;
  document.body.classList.toggle('tuning',editing&&scene===1);
  dialog.scrollTop=0;
  bounds();
}
$('#lightTab').onclick=()=>setPage(false);
$('#waveTab').onclick=()=>setPage(true);
function status(){
  const mode=state.modes[state.scene];
  const label=labels[mode>=0?mode:period]||'';
  $('#status').textContent=label+'　·　'+(mode===-1?'按时间渐变':mode===-2?(state.scene===2?'六时段循环':'四时段循环'):'固定时段');
}
function showMode(){
  const mode=state.modes[state.scene];
  modes.forEach((b,i)=>b.setAttribute('aria-pressed',i===mode+2));
  times.hidden=mode!==-1;
  $('#duration').hidden=mode!==-2;
  status();
}
modes.forEach((button,i)=>button.onclick=()=>{
  state.modes[state.scene]=i-2;
  send('mode',i-2);
  showMode();
});
function schedule(){
  fields.forEach(f=>f.parentElement.remove());
  const scene=state.scene,group=scene===2?1:0,order=state.orders[group];
  const list=state.times[group];
  buttons.forEach((b,i)=>b.hidden=!order.includes(i));
  for(const id of order)$('nav').insertBefore(buttons[id],auto);
  error.hidden=true;
  fields=order.map((id,i)=>{
    const row=document.createElement('label'),input=document.createElement('input');
    row.className='row';row.textContent=labels[id];input.type='time';input.required=true;
    input.value=hhmm(list[i]);input.dataset.period=names[id];
    row.append(input);times.insertBefore(row,error);
    return input;
  });
  function commit(){
    const values=fields.map(f=>f.valueAsNumber/60000);
    const valid=values.every((n,i)=>Number.isInteger(n)&&n>=0&&n<1440&&(!i||n>values[i-1]));
    if(valid){
      state.times[group]=values;
      send('times',...values);
    }else fields.forEach((f,i)=>f.value=hhmm(state.times[group][i]));
    error.hidden=valid;
  }
  // Wait until focus leaves the field, so editing the hour and minute is a single operation.
  fields.forEach(f=>{
    f.onblur=commit;
    f.onchange=()=>{if(document.activeElement!==f)commit();};
    f.onkeydown=e=>{if(e.key==='Enter')f.blur();};
  });
  $('#reset').onclick=()=>{fields.forEach((f,i)=>f.value=hhmm(state.defaults[group][i]));commit();};
}
function scenePage(){
  world.selectedIndex=state.scene;
  document.body.dataset.world=world.value;
  schedule();showMode();setPage(false);
}
world.onchange=()=>{state.scene=world.selectedIndex;send('scene',state.scene);scenePage();};
function toggleCycle(){
  $('#worldCycle').setAttribute('aria-pressed',!!state.daily);
  $('#worldCycle').title='每天北京时间 00:00 切换到下一个场景';
}
$('#worldCycle').onclick=()=>{state.daily=+!state.daily;send('daily',state.daily);toggleCycle();};
function pause(){ $('#pause').textContent=state.paused?'继续动画':'暂停动画'; }
$('#pause').onclick=()=>{state.paused=+!state.paused;send('pause',state.paused);pause();};
const display=$('#display');
function displayInfo(){
  const id=Number(display.value),all=id===-1;
  const group=state.screens.filter(([, ,number])=>all||number===id);
  const label=all?'全部屏幕':'屏幕 '+id;
  const live=group.length>0&&id===state.active;
  if(!group.length){
    $('#apply').textContent='请选择在线屏幕';
    $('#displaySize').textContent='已选屏幕离线';
    return;
  }
  $('#apply').textContent=live?'已应用 · 收起至托盘':'应用到'+label;
  $('#displaySize').textContent=(live?'正在渲染　':'预计渲染　')+group.map(([w,h,number])=>
    (all?number+' · ':'')+renderSize(w,h,state.limit).join(' × ')).join('　');
}
function displays(info){
  Object.assign(state,info);
  display.replaceChildren(...info.screens.map(([w,h,number],i)=>new Option('屏幕 '+number+(i?'':'（主屏）')+' · '+w+' × '+h,number)));
  display.add(new Option('全部屏幕（'+info.screens.length+'）',-1));
  if(info.display===-2)display.add(new Option('已选屏幕离线',-2));
  display.value=info.display;
  $('#apply').disabled=info.display===-2;
  displayInfo();
}
for(const id of ['displayRow','displaySize','apply','startupRow'])$('#'+id).hidden=false;
display.onchange=()=>{send('display',display.value);$('#apply').disabled=display.value==='-2';displayInfo();};
$('#apply').onclick=()=>{
  if(!times.hidden&&!error.hidden){error.scrollIntoView({block:'nearest'});fields[0].focus();return;}
  send('apply');
};
$('#startup').onchange=e=>send('startup',+e.target.checked);
for(const [id,key] of [['fps','fps'],['resolution','limit'],['minutes','minutes']]){
  $('#'+id).onchange=e=>{state[key]=+e.target.value;send(key,state[key]);displayInfo();};
}
function fill(el,value){
  if(!el.matches(':active'))el.value=value;
  el.style.setProperty('--fill',100*(el.valueAsNumber-el.min)/(el.max-el.min)+'%');
}
const wave=controls.map(([key,label,min,max,step,,unit],i)=>{
  const row=document.createElement('label'),el=document.createElement('input'),out=document.createElement('output');
  row.textContent=label;row.className='adjust';
  Object.assign(el,{type:'range',id:'wave-'+key,min,max,step});
  row.append(el,out);$('#adjustments').append(row);
  function refresh(){
    fill(el,state.wave[i]);
    out.value=(unit==='秒'?state.wave[i].toFixed(key==='period'?2:1):unit==='×'?state.wave[i].toFixed(2):state.wave[i])+unit;
  }
  el.oninput=()=>{state.wave[i]=el.valueAsNumber;send('wave',...state.wave);refresh();};
  return refresh;
});
function preset(values){
  const prefs=waveSettings(values);
  state.wave=controls.map(([key])=>prefs[key]);wave.forEach(f=>f());send('wave',...state.wave);
}
$('#helpWave span').textContent='应用时保存';
$('#classicWave').onclick=()=>preset(classicWave);
$('#restoreWave').onclick=()=>preset();
$('#restart').onclick=()=>{if(state.paused)$('#pause').click();send('wavePhase',0);};
$('#phase').oninput=e=>send('wavePhase',e.target.valueAsNumber/state.wave[7]);
$('#tidePhase').oninput=e=>send('tidePhase',e.target.valueAsNumber/100);
const styles=['combined','shore','farOnly'];
function tide(){
  $('#tideStyle').value=styles[state.style];
  for(const [id,key,unit] of [['vortexSpeed','vortex','%'],['tidePeriod','period',' 秒'],['tidePower','power','%']]){
    const el=$('#'+id);fill(el,state[key]);el.nextElementSibling.value=state[key]+unit;
    el.oninput=()=>{state[key]=el.valueAsNumber;send(key,state[key]);tide();};
  }
  $('#vortexHint').textContent=state.vortex?'内圈约 '+Math.round(200*Math.PI/(.205*state.vortex))+' 秒一圈，调到 0% 可停转。':'漩涡已停转，潮汐独立播放。';
}
$('#tideStyle').onchange=e=>{state.style=styles.indexOf(e.target.value);send('style',state.style);};
$('#resetVortex').onclick=()=>{state.vortex=15;send('vortex',15);tide();};
$('#resetTide').onclick=()=>{
  Object.assign(state,{period:12.4,power:100,style:0});
  for(const key of ['period','power','style'])send(key,state[key]);
  send('tidePhase',0);tide();
};
bridge.addEventListener('message',({data})=>{
  if(data.type==='init'){
    state=data;period=data.current;
    $('#startup').checked=!!state.startup;
    $('#fps').value=state.fps;$('#resolution').value=state.limit;$('#minutes').value=state.minutes;
    toggleCycle();pause();tide();wave.forEach(f=>f());displays(data);scenePage();open();send('loaded');
  }else if(data.type==='displays')displays(data);
  else if(data.type==='toggle')dialog.open?dialog.close():open();
  else if(data.type==='show')open();
  else if(data.type==='pause')$('#pause').click();
  else if(data.type==='tick'){
    if(data.period!==period){period=data.period;status();}
    if(editing&&state.scene===1){
      const seconds=data.wave*state.wave[7];$('#phase').max=state.wave[7];fill($('#phase'),seconds);
      $('#clock').value=seconds.toFixed(2)+' / '+state.wave[7].toFixed(2)+' 秒';
    }else if(editing&&state.scene===0){
      fill($('#tidePhase'),data.tide*100);$('#tidePhase').nextElementSibling.value=(data.tide*100).toFixed(1)+'%';
    }
  }
});
send('ready');
