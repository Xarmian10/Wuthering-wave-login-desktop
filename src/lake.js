import * as T from 'three';
import {shared,shader} from './common.js';
export function lake(scene){
  const mirror=new T.PerspectiveCamera();
  const target=new T.WebGLRenderTarget(1,1);
  const eye=new T.Vector3(),forward=new T.Vector3(),proj=new T.Matrix4();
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
      vec2 fineWave=texture2D(uMap,p*vec2(.45,2.4)+w*.07+vec2(.017,-.062)*uTime).ba-.5;
      w+=fineWave*.21;
      uv+=w*vec2(.011,.041)*min(1.3,12./d);
      vec3 mirror=texture2D(reflection,uv).rgb*.64;
      vec2 blur=vec2(.0,(.001+.006*abs(w.y)));
      mirror+=.18*(texture2D(reflection,uv+blur).rgb+texture2D(reflection,uv-blur).rgb);
      float fres=pow(1.-sat((cameraPosition.y/d)+.12*w.y),3.);
      vec3 col=mix(deepWater,mirror*vec3(.96,.98,1.),.33+.51*fres);
      col+=shadeIce*.127*(.48+w.y);
      float basin=gauss((p.x+.1)/(.9+.16*d));
      col*=.81+.16*basin;
      col+=ringLight*(.025+fineWave.y*.11)*basin;
      col+=pow(mirror,vec3(3.))*ringLight*basin*.17;
      col+=rimLight*.59*smoothstep(.29,.50,w.y)*(1.-smoothstep(.05,.23,abs(w.x)));
      float glint=smoothstep(.72,.86,fb(p*vec2(4.,12.)+w*1.52+uTime*.22));
      col+=rimLight*.56*glint*sat(.28+2.7*w.y);
      col=mix(col,deepWater,.72*(1.-smoothstep(1.32,3.48,-5.-p.y)));
      gl_FragColor=vec4(col,1.);
    }`,{uniforms:{...shared,reflection:{value:target.texture},mirrorMatrix:{value:proj}}});
  const water=new T.Mesh(new T.PlaneGeometry(460,460).rotateX(-Math.PI/2),mat);
  scene.add(water);
  return {
    resize(w,h){target.setSize(Math.ceil(w*.425),Math.ceil(h*.425))},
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
