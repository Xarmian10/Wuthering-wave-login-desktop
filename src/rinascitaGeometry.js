import * as T from 'three';
import {sequence} from './common.js';
import {focal} from './projection.js';

export const skyPitch=.274;
const c=Math.cos(skyPitch),s=Math.sin(skyPitch);

// The source image is calibrated to the original eye, including its pitch.
// Store the rest pose in world space so a second eye sees actual parallax.
function vertex(position,uv,x,y,d){
  const h=(450-y)*d/focal;
  position.push((x-800)*d/focal,.71+c*h+s*d,-5+s*h-c*d);
  uv.push(x/1600,y/900);
}

function surface(cols,rows,sample,radial=false){
  const position=[],uv=[],index=[];
  for(let j=0;j<=rows;j++){
    const count=radial&&j===0?1:cols+1;
    for(let i=0;i<count;i++){
      const k=position.length/3;
      vertex(position,uv,...sample(i/cols,j/rows));
      if(i===0||j===0)continue;
      if(radial&&j===1)index.push(0,k,k-1);
      else{
        const a=k-cols-2;
        index.push(a,a+1,k,a,k,k-1);
      }
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(position,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

function nebula(u,v){
  // Sample by angle for even coverage at the edges of wide monitors.
  const x=Math.tan(2.98*(u-.5)),y=Math.tan(2.2*(.5-v));
  return [800+focal*x,450+focal*y,653/Math.hypot(x,y,1)];
}

function vortex(u,v){
  const a=2*Math.PI*u,r=280*v;
  const x=r*Math.cos(a),y=r*Math.sin(a)/1.22;
  const tilt=1-.00064*y;
  // The funnel recedes into the eye. Two raised twisting ridges continue
  // from the lip into the shallow inclined outer disk.
  const throat=63*Math.exp(-((r/35)**2));
  const crest=10*Math.sin(2*a+.057*r)*Math.min(1,r/32)*Math.exp(-r/186);
  const depth=405*tilt+throat-crest;
  return [811+(Math.cos(.46)*x+Math.sin(.46)*y)/tilt,
          316+(Math.cos(.46)*y-Math.sin(.46)*x)/tilt,depth];
}

function aurora(near){
  return surface(192,24,(u,v)=>{
    const a=3.82*u-.08;
    const h=v*(near?327:253)-(near?131:81);
    const r=(near?280:265)+h-7*Math.sin(4*a)-4*Math.cos(7*a);
    const fold=11*Math.sin(11*a+.004*h)+5*Math.cos(27*a+.011*h);
    const depth=(near?290:339)-44*Math.sin(a)+fold-.084*h;
    return [794+r*Math.cos(a)/.98,218+r*Math.sin(a)/1.18,depth];
  });
}

function stardust(){
  const rng=sequence(289),position=[],uv=[],orbit=[];
  for(let i=0;i<598;i++){
    const r=i<96?19+rng()*23:62+rng()**1.36*241;
    const a=6.283*rng(),seed=rng(),x=r*Math.cos(a),y=.78*r*Math.sin(a);
    vertex(position,uv,811+.899*x-.438*y,316-.438*x-.899*y,392+seed*52+.18*r*Math.sin(a));
    orbit.push(r,a,seed);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(position,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setAttribute('orbit',new T.Float32BufferAttribute(orbit,3));
  return geo;
}

export function rinascitaGeometry(){
  return {
    Nebula:surface(112,64,nebula),
    Vortex:surface(144,56,vortex,true),
    AuroraFar:aurora(false),
    AuroraNear:aurora(true),
    Stardust:stardust()
  };
}
