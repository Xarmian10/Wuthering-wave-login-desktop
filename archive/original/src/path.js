// Uniform cubic B-spline, 12 spans. Matching end points give zero endpoint
// velocity and acceleration. Heights crest before the pullback accelerates.
// Each tuple is [x, height, z, vertical field of view, pitch (rad)].
const controls=[
  [0,.71,-5,79,.287],
  [0,.71,-5,79,.287],
  [0,.71,-5,79,.287],
  [0,3.54,-3.56,74,.237],
  [-.004,4.982,-1.88,68,.195],
  [.032,4.99,-.95,65,.165],
  [.04,4.973,-.381,63,.15],
  [.008,5.073,.147,61,.14],
  [-.038,4.44,.87,58,.123],
  [-.013,4.367,2.31,54,.087],
  [.012,4.028,4.92,50,.058],
  [.01,3.68,7.42,46.6,.042],
  [0,3.62,8.48,46,.04],
  [0,3.62,8.48,46,.04],
  [0,3.62,8.48,46,.04]
];
export const duration=4.2;
// Spend more of the shot on nearby features. The two peaks in the time
// density slow down the gap crossing and the following pull away from the face.
function clockAt(s){
  return s+.124*Math.tanh((s-.591)/.065)+.254*Math.tanh((s-.703)/.149);
}
const start=clockAt(0),span=clockAt(1)-start;
export function pathTime(time){
  if(time<=0||time>=1)return time;
  const target=start+span*time;
  let a=0,b=1;
  for(let n=0;n<22;n++){
    const c=(a+b)*.5;
    if(clockAt(c)<target)a=c;
    else b=c;
  }
  return .5*(a+b);
}
export function sampleCamera(phase,out){
  const u=phase*(controls.length-3),i=Math.min(Math.floor(u),controls.length-4);
  const a=u-i,b=1-a;
  const w0=b*b*b/6,w1=(4-6*a*a+3*a*a*a)/6,w3=a*a*a/6,w2=1-w0-w1-w3;
  for(let n=0;n<5;n++)out[n]=w0*controls[i][n]+w1*controls[i+1][n]+w2*controls[i+2][n]+w3*controls[i+3][n];
  return out;
}
