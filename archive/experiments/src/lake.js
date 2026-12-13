import * as T from 'three';
import {shared,shader} from './common.js';
export function lake(scene){
  const mirror=new T.PerspectiveCamera();
  const target=new T.WebGLRenderTarget(1,1);
  const eye=new T.Vector3(),forward=new T.Vector3(),proj=new T.Matrix4();
  const ripples=Array.from({length:5},()=>new T.Vector3(0,0,-12));
  const mat=shader(`
    varying vec3 vPos;
    varying vec4 vReflect;
    uniform mat4 mirrorMatrix;
    void main(){
      vPos=position;
      vReflect=mirrorMatrix*vec4(position,1.);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,`
    varying vec3 vPos;
    varying vec4 vReflect;
    uniform sampler2D reflection;
    uniform vec3 ripples[5];
    vec2 waves(vec2 p,float t){
      vec2 u=vec2(p.x*.44,p.y*1.35);
      vec2 m=texture2D(uMap,u*.057+vec2(.007,-.014)*t).ba-.5;
      vec2 b=texture2D(uMap,u*.139+vec2(-.008,-.03)*t+.041*m).ba-.5;
      vec2 c=texture2D(uMap,u*.36+vec2(.018,.035)*t+.043*b).ba-.5;
      return .44*m+.49*b+.32*c;
    }
    void main(){
      vec2 uv=vReflect.xy/vReflect.w*.5+.5;
      vec2 p=vPos.xz;
      float d=distance(vPos,cameraPosition);
      vec2 w=waves(p,uTime);
      float crests=0.;
      for(int i=0;i<5;i++){
        float age=uTime-ripples[i].z;
        vec2 delta=p-ripples[i].xy;
        float r=length(delta);
        float q=r-1.6*age;
        float amp=gauss(q/(.29+.17*age))*exp(-age*1.18)*smoothstep(0.,.16,age);
        w+=delta/(r+.01)*sin(20.*q)*amp*.74;
        crests+=amp*pow(.5+.5*cos(q*20.),4.);
      }
      float dist=length(p*vec2(.63,1.))+.16*fb(p*3.);
      float trail=dist-2.23-.13*sin(3.*atan(p.y,p.x));
      float wash=sin(21.*trail-uTime*2.7+.44*w.x);
      float foam=gauss(trail/.76)*pow(sat(wash),9.);
      w+=vec2(.05,.13)*wash*gauss(trail/1.12);
      uv+=w*vec2(.012,.026)*min(1.3,12./d);
      vec3 mirror=texture2D(reflection,uv).rgb*.64;
      vec2 blur=vec2(.0,(.001+.006*abs(w.y)));
      mirror+=.18*(texture2D(reflection,uv+blur).rgb+texture2D(reflection,uv-blur).rgb);
      float fres=pow(1.-sat((cameraPosition.y/d)+.12*w.y),3.);
      vec3 col=mix(vec3(.016,.052,.11),mirror*vec3(.81,.89,1.),.38+.39*fres);
      col+=vec3(.043,.066,.094)*(.48+w.y);
      col+=vec3(.29,.50,.61)*(foam*(.11+sat(w.x*1.5))+.76*crests);
      col+=vec3(.32,.54,.73)*smoothstep(.29,.50,w.y)*(1.-smoothstep(.05,.23,abs(w.x)));
      float glint=smoothstep(.72,.86,fb(p*vec2(4.,12.)+w*1.52+uTime*.22));
      col+=vec3(.26,.45,.59)*glint*sat(.28+2.7*w.y);
      col*=.70+.30*smoothstep(1.95,2.85,dist);
      gl_FragColor=vec4(col,1.);
    }`,{uniforms:{...shared,reflection:{value:target.texture},mirrorMatrix:{value:proj},ripples:{value:ripples}}});
  const water=new T.Mesh(new T.PlaneGeometry(460,460).rotateX(-Math.PI/2),mat);
  scene.add(water);
  const raycaster=new T.Raycaster(),hit=new T.Vector3(),surface=new T.Plane(new T.Vector3(0,1,0),0);
  let index=0;
  return {
    resize(w,h){target.setSize(Math.ceil(w*.425),Math.ceil(h*.425))},
    click(point,camera){
      raycaster.setFromCamera(point,camera);
      if(raycaster.ray.intersectPlane(surface,hit)&&hit.z>-18){
        ripples[index++%ripples.length].set(hit.x,hit.z,shared.uTime.value);
      }
    },
    draw(renderer,camera){
      camera.getWorldDirection(forward);
      eye.copy(camera.position);eye.y*=-1;forward.y*=-1;
      mirror.position.copy(eye);
      mirror.lookAt(forward.add(eye));
      mirror.projectionMatrix.copy(camera.projectionMatrix);
      mirror.updateMatrixWorld();
      proj.multiplyMatrices(mirror.projectionMatrix,mirror.matrixWorldInverse);
      water.visible=false;
      renderer.setRenderTarget(target);renderer.render(scene,mirror);
      water.visible=true;
      renderer.setRenderTarget(null);
    }
  };
}

