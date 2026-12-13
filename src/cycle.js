export const names=['dawn','day','dusk','night'];
export const labels=['清晨','白天','黄昏','夜晚'];
export const defaults=['05:00','08:00','17:00','19:00'];
export function valid(times){
  return Array.isArray(times)&&times.length===4&&times.every((t,i)=>
    typeof t==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(t)&&(!i||t>times[i-1]));
}
export function period(times,date){
  const minute=date.getHours()*60+date.getMinutes();
  const index=times.findLastIndex(t=>+t.slice(0,2)*60 + +t.slice(3)<=minute);
  return names[index<0?3:index];
}

// Palettes are in display space, matching the original custom shaders.
// Zenith, sky, haze, clouds, stone, ice shadow, snow, rim, water, ring scatter, debris.
const ramps=[
 '101a2d 325385 b8ccf6 a9bfef 1e3554 657fa7 d3eafa 6ae9ff 182d4c 91f2ef 566d9c',
 '0e213b 215b86 65c5ea d3f3ff 113451 7399bb efffff 7efaff 12344b 8de9df 39638c',
 '101f20 364f41 c0cca1 f9d49e 172b2c 889284 fff5d3 fff5bb 162d31 8dede6 626e60',
 '0c1026 343b6b c9b8ee afa4dd 212649 636e9d c5d8f6 76e6ff 191e3c 9aefef 746c9e',
];
export const channels=['topSky','midSky','glow','cloud','basalt','shadeIce','snowLight','rimLight','deepWater','ringLight','rockAir'];
export const palettes=ramps.map(row=>row.split(' ').map(hex=>hex.match(/../g).map(s=>parseInt(s,16)/255)));
export function settings(input){
  return {mode:[...names,'auto'].includes(input?.mode)?input.mode:'auto',
    times:valid(input?.times)?input.times:defaults.slice(),fps:[24,30,60].includes(input?.fps)?input.fps:30};
}
