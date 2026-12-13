// The widths are fractions of the route, independent of the animation speed.
// A short, bright crest moves inside a much dimmer envelope.
export const controls=[
  ['coverage','覆盖范围',10,55,1,24,'%'],
  ['crest','高亮宽度',1,10,.5,4,'%'],
  ['halo','外围亮度',10,65,1,34,'%'],
  ['rise','淡入时间',.2,3,.1,1.4,'秒'],
  ['fall','淡出时间',.2,3,.1,2.1,'秒'],
  ['speed','波动速度',.6,2,.05,1,'×'],
  ['period','循环周期',5,24,.5,10,'秒'],
];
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
