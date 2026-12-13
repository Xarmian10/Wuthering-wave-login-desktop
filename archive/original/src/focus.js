import * as T from 'three';
import {smooth} from './common.js';

// Pre-allocate the lens pass. A short change of focus softens the rapid
// parallax where the camera passes the two summit blocks.
export function makeLens(){
  const target=new T.WebGLRenderTarget(1,1);
  const lens=new T.Scene(),camera=new T.Camera();
  const uniforms={source:{value:target.texture},radius:{value:new T.Vector2()}};
  const shader=new T.ShaderMaterial({
    uniforms,depthTest:false,depthWrite:false,
    vertexShader:`
      varying vec2 st;
      void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}
    `,
    fragmentShader:`
      uniform sampler2D source;
      uniform vec2 radius;
      varying vec2 st;
      void main(){
        vec3 col=texture2D(source,st).rgb;
        float sum=1.;
        vec2 axis=vec2(1.,0.);
        for(int i=1;i<=16;i++){
          float r=float(i)/16.;
          float wt=1.0-.82*r;
          axis=mat2(-.73737,.67549,-.67549,-.73737)*axis;
          col+=wt*texture2D(source,st+radius*sqrt(r)*axis).rgb;
          sum+=wt;
        }
        gl_FragColor=vec4(col/sum,1.);
      }
    `
  });
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),shader);
  quad.frustumCulled=false;lens.add(quad);
  return {
    resize(w,h){
      target.setSize(w,h);
      uniforms.radius.value.set(0,0);
    },
    prepare(renderer){
      renderer.initRenderTarget(target);
      renderer.compile(lens,camera);
    },
    draw(renderer,world,eye,t){
      const amount=smooth(.18,.405,t)*(1-smooth(.537,.772,t));
      if(amount<.01){renderer.render(world,eye);return;}
      const r=amount*.00385;
      uniforms.radius.value.set(r*target.height/target.width,r);
      renderer.setRenderTarget(target);
      renderer.render(world,eye);
      renderer.setRenderTarget(null);
      renderer.render(lens,camera);
    }
  };
}
