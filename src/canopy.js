import * as T from 'three';
import {noise,shader} from './common.js';

// A second mountain range hangs above the camera. The two sloping sides
// project onto each other, with the brightest contour at the lower fold.
export function canopy(scene){
  const nx=172,nz=60;
  const geo=new T.PlaneGeometry(1,1,nx,nz);
  const pos=geo.attributes.position;
  const shades=[];
  for(let j=0;j<=nz;j++){
    const z=(j/nz-.5)*2;
    const depth=58+z*28;
    for(let i=0;i<=nx;i++){
      const x=(i/nx-.5)*7.4;
      const ridge=.983+.16*Math.abs(x)+.13*Math.abs(Math.sin(3.21*x))+.073*Math.sin(6*x);
      const off=z+.055*Math.sin(x*5)+.043*noise(x*5,1.3);
      const h=ridge+Math.abs(off)*.9+.077*noise(x*2.7+1.4,z*2)+
        .036*noise(x*7,z*11)+.018*noise(x*23,z*26);
      const k=j*(nx+1)+i;
      pos.setXYZ(k,x*58,.71+58*h,-depth-5);
      shades.push(Math.exp(-4.3*Math.abs(off)));
    }
  }
  geo.setAttribute('ridge',new T.Float32BufferAttribute(shades,1));
  const mat=shader(`
    attribute float ridge;
    varying float crest;
    varying vec3 bary;
    uniform float uTime;
    void main(){
      crest=ridge;
      bary=vec3(gl_VertexID%3==0,gl_VertexID%3==1,gl_VertexID%3==2);
      vec3 p=position;
      p.y+=.46*sin(.127*p.x+uTime*.23+.082*p.z);
      gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
    }`,`
    varying float crest;
    varying vec3 bary;
    void main(){
      vec3 line=1.-smoothstep(vec3(.0),max(fwidth(bary),vec3(.001))*.86*max(1.,uHeight/930.),bary);
      float wire=max(max(line.x,line.y),line.z);
      float light=.67+.33*sin(gl_FragCoord.x/uHeight*13.+uTime*.37);
      gl_FragColor=vec4(mix(vec3(.09,.51,.74),ringLight,.27),(.008+.128*crest)*(.09+wire)*light);
    }`,{transparent:true,side:T.DoubleSide,depthWrite:false,blending:T.AdditiveBlending});
  mat.forceSinglePass=true;
  const ceiling=new T.Mesh(geo.toNonIndexed(),mat);
  ceiling.layers.set(2);
  scene.add(ceiling);
  geo.dispose();
}
