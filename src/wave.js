// The widths are fractions of the route, independent of the animation speed.
// A short, bright crest moves inside a much dimmer envelope.
export const controls=[
  ['coverage','覆盖范围',10,55,1,26,'%'],
  ['crest','高亮宽度',1,10,.5,5,'%'],
  ['halo','外围亮度',10,65,1,38,'%'],
  ['power','发光强度',0,160,1,100,'%'],
  ['rise','淡入时间',.1,3,.1,.4,'秒'],
  ['fall','淡出时间',.1,3,.1,1.3,'秒'],
  ['speed','波动速度',.6,3.5,.05,2.45,'×'],
  ['period','循环周期',2,24,.01,4.76,'秒'],
];
export const classicWave={coverage:24,crest:4,halo:34,rise:1.4,fall:2.1,speed:1,period:10};
export function waveSettings(input){
  return Object.fromEntries(controls.map(([key,,min,max,,initial])=>{
    const value=input?.[key];
    return [key,Number.isFinite(value)?Math.min(max,Math.max(min,value)):initial];
  }));
}
export function waveFrame(w){
  const travel=5.2/w.speed;
  const half=travel*w.coverage/200;
  return {travel,half,peak:half+w.rise,core:travel*w.crest/200};
}
export function phaseAt(prefs,time){
  const period=prefs.wave.period;
  return ((time-prefs.waveEpoch)/1000%period+period)%period;
}
