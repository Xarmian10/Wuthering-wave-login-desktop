import {channels,palettes} from './cycle.js';
import * as T from 'three';
import { createNoise2D, createNoise3D } from 'simplex-noise';

export function sequence(seed) {
  return () => {
    seed = (Math.imul(seed,1664525)+1013904223)>>>0;
    return seed / 4294967296;
  };
}
export const random=sequence(362), noise=createNoise2D(sequence(34)), rockNoise=createNoise3D(sequence(251));
export const clamp=x=>Math.min(1,Math.max(0,x));
export function smooth(a,b,v){
  let x=clamp((v-a)/(b-a));
  return x*x*(3-2*x);
}

// R,G are independent noise samples. B,A store a seamless multiscale stone texture and its ridges.
function textures() {
  const size=512, count=size*size, data=new Uint8Array(count*4), rng=sequence(121);
  for(let i=0;i<count;i++){
    data[i*4]=rng()*256; data[i*4+1]=rng()*256;
  }
  for(let y=0;y<size;y++) for(let x=0;x<size;x++){
    let s=0,h=0,amp=.48;
    for(let n=4;n<=256;n*=2){
      const step=size/n, a=x/step,b=y/step, ix=Math.floor(a),iy=Math.floor(b);
      const u=smooth(0,1,a-ix),v=smooth(0,1,b-iy);
      const get=(i,j)=>data[4*(((iy+j)%n)*step*size+(ix+i)%n*step)+1]/255-.5;
      const val=(get(0,0)*(1-u)+get(1,0)*u)*(1-v)+(get(0,1)*(1-u)+get(1,1)*u)*v;
      s+=val*amp;h+=(.22-Math.abs(val))*amp*1.8; amp*=.72;
    }
    const idx=4*(y*size+x);
    data[idx+2]=clamp(.5+s)*255;data[idx+3]=clamp(.47+h)*255;
  }
  const tex=new T.DataTexture(data,size,size);
  tex.wrapS=tex.wrapT=T.RepeatWrapping;
  tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter;tex.generateMipmaps=true;
  tex.needsUpdate=true;
  return tex;
}
export const shared={uTime:{value:0},uMap:{value:textures()},uHeight:{value:800}};
shared.uValleyLight={value:null};
shared.xuan={value:false};
shared.rina={value:false};
shared.tide={value:new T.Vector3()};
shared.uOrbit={value:0};
shared.wavePower={value:1};
shared.shoulder={value:.34};
shared.waveClock={value:new T.Vector4()};
shared.waveBand={value:new T.Vector4()};
export function setLight(weights){
  for(const [i,name] of channels.entries()){
    const color=shared[name].value;
    color.set(0,0,0);
    for(let j=0;j<4;j++){
      const c=palettes[j][i],w=weights[j];
      color.x+=c[0]*w;color.y+=c[1]*w;color.z+=c[2]*w;
    }
  }
  shared.lightMix.value.fromArray(weights);
}
for(const name of channels)shared[name]={value:new T.Vector3()};
shared.lightMix={value:new T.Vector4()};
export const common=`
  uniform vec3 ${channels.join(',')};
  uniform bool xuan,rina;
  uniform vec4 lightMix;
  uniform sampler2D uValleyLight;
  // The UE bake looks along -Z from the fixed eye. World projection keeps
  // lighting attached to the surface in the mirror and in refracted rays.
  float valleyLight(vec3 point){
    vec3 ray=point-vec3(0.,.71,-5.);
    vec2 uv=.5+vec2(ray.x,-ray.y)/(max(.01,-ray.z)*vec2(3.84,1.2));
    vec2 edge=smoothstep(vec2(0.),vec2(.04),min(uv,1.-uv));
    vec4 irradiance=texture2D(uValleyLight,uv);
    float balance=dot(irradiance,lightMix)-160./255.;
    return 1.+edge.x*edge.y*clamp(balance*.78,-.21,.16);
  }
  vec3 dayColors(vec3 dawn,vec3 noon,vec3 dusk){
    return dawn*lightMix.x+noon*lightMix.y+dusk*lightMix.z;
  }
  uniform float uTime,uHeight;
  uniform sampler2D uMap;
  float sat(float x){return clamp(x,0.,1.);}
  float sq(float x){return x*x;}
  float gauss(float x){return exp(-x*x);}
  float rand(vec2 p){
    vec3 v=fract(p.xyx*vec3(.1031,.1030,.0973));
    v+=dot(v,v.yzx+33.33);
    return fract((v.x+v.y)*v.z);
  }
  float n(vec2 p){
    vec2 i=floor(p),f=fract(p);
    return texture2D(uMap,(i+f*f*(3.-2.*f)+.5)/512.).r;
  }
  float fb(vec2 p){
    return dot(texture2D(uMap,p*.126).ba,vec2(.78,.22));
  }
  float fBm(vec2 p){
    float f=0.,a=.5;
    for(int i=0;i<5;i++){
      f+=n(p)*a;
      p=mat2(1.65,1.21,-1.21,1.65)*p+13.8;a*=.51;
    }
    return f;
  }
  vec3 horizon(float x){
    return mix(midSky,glow,.48+.52*gauss(x/.51));
  }
`;
export function shader(vertexShader,frag,options={}){
  return new T.ShaderMaterial({uniforms:{...shared},vertexShader,fragmentShader:common+frag,...options});
}
