import {waveSettings} from './wave.js';
export const names=['dawn','day','dusk','night'];
export const labels=['清晨','白天','黄昏','夜晚'];
// Twilight studies are intermediate light balances for Xuanfang.
// The four user-defined start times remain the shared clock anchors.
export const twilight={
  firstLight:{label:'破晓',name:'dawn',weights:[.46,0,0,.54]},
  afterglow:{label:'暮蓝',name:'night',weights:[0,0,.34,.66]}
};
export const worlds=['rinascita','lahai','xuanfang'];
const dayMs=86400000,beijingOffset=8*3600000;
export const beijingDay=now=>Math.floor((now+beijingOffset)/dayMs);
export const nextBeijingMidnight=now=>(beijingDay(now)+1)*dayMs-beijingOffset;
// Each view derives today's scene from the same manual selection, including
// newly attached displays and views that slept through several midnights.
export function worldAt({world,worldDay},now){
  if(worldDay==null)return world;
  const index=worlds.indexOf(world)+beijingDay(now)-worldDay;
  return worlds[((index%worlds.length)+worlds.length)%worlds.length];
}
export const posterFor=(world,name)=>world==='lahai'?name:name==='night'?world:world+'-'+name;
export const xuanPeriods=[...names,...Object.keys(twilight)];
export const posterNames=worlds.flatMap(world=>(world==='xuanfang'?xuanPeriods:names).map(name=>posterFor(world,name)));
// Factor the common night and dawn/dusk shares out of a still blend.
// At either intermediate stop only its own rendered frame is visible.
export function stillMix(world,weights){
  if(world!=='xuanfang')return weights;
  const result=weights.slice();
  for(const {weights:balance} of Object.values(twilight)){
    const i=balance[0]>0 ? 0 : 2;
    const share=Math.min(result[i]/balance[i],result[3]/balance[3]);
    result[i]=Math.max(0,result[i]-share*balance[i]);
    result[3]=Math.max(0,result[3]-share*balance[3]);
    result.push(share);
  }
  return result;
}
export const defaultTide={period:12.4,power:100,style:'combined'};
export const defaultVortexSpeed=15;
export const vortexCoreRate=.205; // radians per second at 100%
// Anchor each speed change to the same point on the paused-aware motion clock.
export function vortexTime({offset,anchor,speed},elapsedMs){
  return offset+(elapsedMs-anchor)*speed/100000;
}
export function retimeVortex(vortex,speed,elapsedMs){
  return {speed,anchor:elapsedMs,offset:vortexTime(vortex,elapsedMs)};
}
export const tidePhase=(prefs,now)=>{
  const t=(now-prefs.tideEpoch)/(1000*prefs.tide.period);
  return t-Math.floor(t);
};
export const defaults=['06:35','08:00','17:30','18:05'];
export function valid(times){
  return Array.isArray(times)&&times.length===4&&times.every((t,i)=>
    typeof t==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(t)&&(!i||t>times[i-1]));
}
// Fixed UTC+8, independent of the computer's time zone.
export function sample(prefs,now){
  const {mode,times,minutes,epoch}=prefs;
  if(Object.hasOwn(twilight,mode))return {...twilight[mode],weights:twilight[mode].weights.slice(),phase:mode};
  const fixed=names.indexOf(mode);
  if(fixed>=0)return {name:mode,weights:names.map(n=>+(n===mode))};
  const loop=mode==='loop';
  const span=loop?minutes:1440;
  // Start a new loop in dawn light. The final night blends back through the seam.
  const minute=loop?(now-epoch)/60000+span*.1:now/60000+480;
  const position=((minute%span)+span)%span;
  const starts=loop?[0,.2,.54,.66].map(v=>v*span):times.map(t=>+t.slice(0,2)*60 + +t.slice(3));
  let i=starts.findLastIndex(t=>t<=position);
  if(i<0)i=3;
  const duration=(i===3?span+starts[0]:starts[i+1])-starts[i];
  const elapsed=(position-starts[i]+span)%span;
  const blend=loop?Math.min(span*.085,duration*.65):Math.min(20,duration*.5);
  const x=Math.min(1,elapsed/blend);
  const ease=v=>v*v*(3-2*v);
  let t=ease(x),phase;
  if(prefs.world==='xuanfang'&&(i===0||i===3)&&x<1){
    const key=i===0?'firstLight':'afterglow';
    const mid=twilight[key].weights[i];
    if(x<.4)t=mid*ease(x/.4);
    else if(x<=.6)t=mid;
    else t=mid+(1-mid)*ease((x-.6)/.4);
    if(x>=.25&&x<=.75)phase=key;
  }
  const weights=[0,0,0,0];
  weights[i]=t;
  weights[(i+3)%4]=1-t;
  return {name:names[i],weights,phase};
}

// Palettes are in display space, matching the original custom shaders.
// Zenith, sky, haze, clouds, stone, ice shadow, snow, rim, water, ring scatter, debris.
const ramps=[
 '111e32 304f7c abbfdf a9bfef 1e3554 657fa7 d3eafa 6ae9ff 182d4c 91f2ef 566d9c',
 '0e213b 215b86 65c5ea d3f3ff 113451 7399bb efffff 7efaff 12344b 8de9df 39638c',
 '101f20 364f41 c0cca1 f9d49e 172b2c 889284 fff5d3 fff5bb 162d31 8dede6 626e60',
 '0c1023 30365e c4b2e5 afa4dd 1b2140 56608b b1c2e6 76e6ff 191e3c 9aefef 746c9e',
];
export const channels=['topSky','midSky','glow','cloud','basalt','shadeIce','snowLight','rimLight','deepWater','ringLight','rockAir'];
export const palettes=ramps.map(row=>row.split(' ').map(hex=>hex.match(/../g).map(s=>parseInt(s,16)/255)));
export function settings(input){
  const vortex=input?.vortex;
  return {mode:[...names,'auto','loop'].includes(input?.mode)?input.mode:'auto',
    xuanMode:[...names,...Object.keys(twilight),'auto','loop'].includes(input?.xuanMode)?input.xuanMode:'night',
    rinaMode:[...names,'auto','loop'].includes(input?.rinaMode)?input.rinaMode:'night',
    world:worlds.includes(input?.world)?input.world:'lahai',
    worldDay:Number.isInteger(input?.worldDay)&&Math.abs(input.worldDay)<=100000000?input.worldDay:null,
    resolution:[1080,1440,2160].includes(input?.resolution)?input.resolution:2160,
    vortex:{
      speed:Number.isFinite(vortex?.speed)?Math.min(100,Math.max(0,Math.round(vortex.speed))):defaultVortexSpeed,
      anchor:Number.isSafeInteger(vortex?.anchor)?vortex.anchor:0,
      offset:Number.isFinite(vortex?.offset)?vortex.offset:0
    },
    tide:{
      // Older versions saved "distant" even when the user never picked a preset.
      style:['farOnly','shore'].includes(input?.tide?.style)?input.tide.style:defaultTide.style,
      period:Number.isFinite(input?.tide?.period)?Math.min(16,Math.max(4,input.tide.period)):defaultTide.period,
      power:Number.isFinite(input?.tide?.power)?Math.min(150,Math.max(0,input.tide.power)):defaultTide.power
    },
    tideEpoch:Number.isSafeInteger(input?.tideEpoch)?input.tideEpoch:Date.now(),
    wave:waveSettings(input?.wave),
    motionEpoch:Number.isSafeInteger(input?.motionEpoch)?input.motionEpoch:Date.now(),
    waveEpoch:Number.isSafeInteger(input?.waveEpoch)?input.waveEpoch:Date.now(),
    minutes:[1,5,15,30,60,120].includes(input?.minutes)?input.minutes:15,
    epoch:Number.isSafeInteger(input?.epoch)?input.epoch:Date.now(),
    times:valid(input?.times)?input.times:defaults.slice(),fps:[24,30,60].includes(input?.fps)?input.fps:30};
}
