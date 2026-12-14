import {tideMesh} from './tide.js';
import {terrainWave} from './grid.js';
import * as T from 'three';
import {shared,shader,sequence,clamp} from './common.js';
// Bake two independent slope fields from periodic wave trains. Each texel
// stores signed derivatives, so downsampling integrates subpixel ripples.
function rippleSlopes(){
  const size=256,data=new Uint8Array(size*size*4),rng=sequence(174);
  for(let layer=0;layer<2;layer++){
    const dx=new Float32Array(size*size),dz=new Float32Array(size*size);
    for(let i=0;i<36;i++){
      const radius=4+38*rng()**2,heading=(rng()-.5)*2.25;
      const x=Math.round(radius*Math.sin(heading)),z=Math.round(radius*Math.cos(heading));
      const phase=rng()*Math.PI*2,amp=.085/Math.sqrt(radius);
      const table=Float32Array.from({length:size},(_,j)=>amp*Math.cos(j*2*Math.PI/size+phase));
      for(let v=0,k=0;v<size;v++)for(let u=0;u<size;u++,k++){
        const slope=table[(x*u+z*v)&(size-1)];
        dx[k]+=x/radius*slope;
        dz[k]+=z/radius*slope;
      }
    }
    for(let k=0;k<dx.length;k++){
      data[4*k+2*layer]=255*clamp(.5+dx[k]*1.8);
      data[4*k+2*layer+1]=255*clamp(.5+dz[k]*1.8);
    }
  }
  const map=new T.DataTexture(data,size,size);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.magFilter=T.LinearFilter;
  map.minFilter=T.LinearMipmapLinearFilter;
  map.generateMipmaps=true;
  map.needsUpdate=true;
  return map;
}

export function lake(scene,shore){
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
    uniform sampler2D reflection,shore;
    ${terrainWave}

    uniform sampler2D slopes;
    void main(){
      vec2 uv=vReflect.xy/vReflect.w*.5+.5;
      vec2 p=vPos.xz;
      float d=distance(vPos,cameraPosition);
      float depth=max(.01,-5.-p.y);
      float rows=float(textureSize(shore,0).x);
      float coord=(sat(1.-log(depth)/log(60.))*(rows-1.)+.5)/rows;
      vec4 banks=texture2D(shore,vec2(coord,.5));
      float dist=dot(p.x<0.?banks.rg:banks.ba,vec2(256.,1.))*(32./257.)-abs(p.x);
      float daylight=lightMix.y+lightMix.z;
      float nearField=1.-smoothstep(2.4,8.,depth);
      float fetch=fb(p*.61+vec2(.014,.025)*uTime);
      vec2 q=p+vec2(.15,-.26)*(fetch-.5);
      vec2 a=texture2D(slopes,q*.129+vec2(.002,-.009)*uTime).rg-.5;
      vec2 b=texture2D(slopes,mat2(.31,-.17,.17,.31)*q+vec2(-.008,.015)*uTime).ba-.5;
      vec2 micro=texture2D(slopes,mat2(1.48,.74,-.74,1.48)*p+.052*a-vec2(.021,.028)*uTime).rg-.5;
      vec2 w=(a+.72*b+.54*micro)*(.62+.86*fetch);
      float shoreGrain=fb(p*vec2(9.3,11.1)+a*.43);
      float margin=1.-smoothstep(-.05,.26,dist+.42*(shoreGrain-.48)+.18*b.x);
      float farWater=smoothstep(3.,32.,depth);
      uv.y+=.079*(1.-farWater)*sat((1.-uv.y)*6.);
      vec2 distortion=w*vec2(.022,.042)*(.28+.86*smoothstep(1.7,6.,depth));
      uv+=distortion*(xuan?.47:1.);
      vec2 blur=vec2(.0006,.0014+.29*abs(distortion.y))*(1.+daylight*3.);
      vec3 mirror=texture2D(reflection,uv).rgb*.58;
      mirror+=.21*(texture2D(reflection,uv+blur).rgb+texture2D(reflection,uv-blur).rgb);
      float fres=pow(1.-sat(cameraPosition.y/d+.18*w.y),3.);
      float basin=gauss((p.x+.1)/(.89+.16*d));
      float ripple=(.58*w.y+.34*w.x+.58*micro.y);
      float sparkle=smoothstep(.22,.58,ripple)*(.4+.6*nearField);
      float fractured=texture2D(uMap,mat2(.95,-.57,.52,1.18)*p+.074*a).a;
      float ice=(fractured-.5)*.11+.17*(shoreGrain-.5)+.095*(fetch-.5);
      vec3 col;
      if(xuan){
        vec3 still=vec3(.066,.09,.129)+vec3(.031,.055,.094)*basin;
        still=still*lightMix.w+(lightMix.x*vec3(.088,.125,.158)+lightMix.y*vec3(.112,.266,.365)+lightMix.z*vec3(.18,.131,.171))*(.71+.28*basin);
        float reflectance=(.133+.71*fres)*(.52+.48*basin);
        col=mix(still,mirror*vec3(1.05,1.,.99),reflectance);
        col+=vec3(.14,.16,.17)*pow(mirror,vec3(3.))*basin;
        col+=vec3(.17,.27,.39)*(ripple*.125+ice+sparkle*.11);
        col=mix(col,(still+shadeIce*.16)*(1.+2.*ice),.58*margin);
        col*=.73+.27*smoothstep(1.5,4.,depth);
      }else{
        float reflectance=mix(.26+.60*fres,.038+.057*fres,daylight);
        col=mix(deepWater,mirror,reflectance);
        col+=shadeIce*(.079+daylight*(.026+.094*gauss((depth-9.)/6.)));
        col+=shadeIce*(.069*ripple+ice)*(.46+.54*nearField);
        col*=.92+.08*basin;
        col=mix(col,vec3(.116,.177,.23)+.4*ice,.31*nearField*lightMix.y);
        col+=pow(mirror,vec3(3.))*ringLight*basin*.14*(1.-daylight);
        col+=rimLight*.052*sparkle;
        col=mix(col,shadeIce,.21*smoothstep(12.,35.,depth));
        col*=mix(.53+.47*smoothstep(1.35,6.5,depth),.98,daylight);
        col=mix(col,shadeIce*(.77+ice+.22*w.x),margin*.82);
      }
      // Same near-field path and spacing as the two shores.
      float path=.45*sat(log((length(p-vec2(0.,-5.))+12.)/15.)/log(232./15.));
      vec3 pulse=terrainWave(col,vPos,path);
      col=mix(col,pulse,.68*smoothstep(3.,9.,depth));
      gl_FragColor=vec4(col,1.);
    }`,{uniforms:{...shared,slopes:{value:rippleSlopes()},shore:{value:shore},reflection:{value:target.texture},mirrorMatrix:{value:proj}}});
  const water=new T.Mesh(new T.PlaneGeometry(460,460).rotateX(-Math.PI/2),mat);
  scene.add(water);
  let tidal;
  return {
    resize(w,h){
      const scale=Math.min(.425,Math.sqrt(1280*720/(w*h)));
      target.setSize(Math.ceil(w*scale),Math.ceil(h*scale));
      // The reflected camera looks down. Water samples above its horizon
      // (UV y > .63), including room for ripples and the blur kernel.
      const bottom=Math.floor(target.height*.54);
      target.scissor.set(0,bottom,target.width,target.height-bottom);
      target.scissorTest=true;
    },
    draw(renderer,camera){
      const rina=shared.rina.value;
      if(rina&&!tidal){
        tidal=tideMesh(mat.uniforms);
        scene.add(tidal);
      }else if(!rina&&tidal){
        scene.remove(tidal);
        tidal.geometry.dispose();
        tidal.material.dispose();
        tidal=null;
      }
      camera.getWorldDirection(forward);
      eye.copy(camera.position);eye.y*=-1;
      if(!rina)forward.y*=-1;
      mirror.position.copy(eye);
      mirror.lookAt(forward.add(eye));
      mirror.projectionMatrix.copy(camera.projectionMatrix);
      mirror.updateMatrixWorld();
      proj.multiplyMatrices(mirror.projectionMatrix,mirror.matrixWorldInverse);
      // Rinascita reflects the entire vortex. The other scenes need only
      // the lower sky and use the smaller scissored part of the target.
      target.scissorTest=!rina;
      water.visible=false;
      if(tidal)tidal.visible=false;
      renderer.setRenderTarget(target);renderer.render(scene,mirror);
      water.visible=!rina;
      if(tidal)tidal.visible=rina;
      renderer.setRenderTarget(null);
    }
  };
}
