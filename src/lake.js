import {tideMesh} from './tide.js';
import {xuanWater} from './xuanWater.js';
import {basinField} from './basin.js';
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

export function lake(scene,shore,strata){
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
    ${basinField}

    uniform sampler2D slopes,strata;
    ${xuanWater}

    // Rock below the inlet shares the banks' cavity and facet channels.
    // Both scales stay anchored to the bed as the viewing ray bends.
    float submergedRock(vec2 bed){
      vec2 bedding=mat2(.041,.078,-.048,.022)*bed;
      bedding+=vec2(.02,-.011)*(n(bed*3.2)-.5)+.019*(fb(bed*1.34)-.5);
      vec2 slab=texture2D(strata,bedding).rg-vec2(.51,.49);
      vec2 chips=texture2D(strata,mat2(.347,.099,-.094,.51)*bed,-.24).rg-vec2(.51,.49);
      float lip=smoothstep(.13,.39,slab.y+.65*chips.y);
      return dot(slab,vec2(.084,.068))+dot(chips,vec2(.041,.074))+.046*lip;
    }

    vec3 lahaiLake(vec2 uv,vec2 p,float depth,vec3 terrain){
      float daylight=lightMix.y+lightMix.z;
      float fetch=fb(p*.61+vec2(.014,.025)*uTime);
      vec2 q=p+vec2(.15,-.26)*(fetch-.5);
      vec2 a=texture2D(slopes,q*.129+vec2(.002,-.009)*uTime).rg-.5;
      vec2 b=texture2D(slopes,mat2(.31,-.17,.17,.31)*q+vec2(-.008,.015)*uTime).ba-.5;
      vec2 micro=texture2D(slopes,mat2(1.21,.26,-.26,1.92)*p+.043*a-vec2(.021,.028)*uTime).rg-.5;
      vec2 w=(a+.72*b+.38*micro)*(.62+.86*fetch);
      vec3 view=normalize(vPos-cameraPosition);
      vec3 normal=normalize(vec3(.144*w.x,1.,.144*w.y));
      float fres=pow(1.-sat(dot(-view,normal)),3.);

      // Submerged snow grades into mineral sediment on the same slope.
      float grain=fb(p*vec2(9.3,11.1))-.5;
      float shelf=1.-smoothstep(1.7,6.7,depth);
      vec3 ray=refract(view,normal,.75);
      float travel;
      vec3 hit=bedHit(vPos,ray,terrain.r,travel);
      float rock=submergedRock(hit.xz);
      vec3 clarity=exp(-travel*vec3(3.96,3.12,2.81));
      vec3 floorLight=dayColors(vec3(.145,.25,.34),vec3(.138,.176,.215),vec3(.117,.16,.20))
                     +lightMix.w*vec3(.131,.205,.314);
      floorLight+=mix(shadeIce,snowLight,.55)*rock*1.67;
      vec3 body=deepWater+shadeIce*(.19+.016*lightMix.y-.025*lightMix.z);
      // Silt lightens the outer shelf. Base its amount on relative depth:
      // a fixed cutoff would trace a dark contour around the deep basin.
      float channelDepth=max(.01,-basinAt(vec2(0.,hit.z)).r);
      float sediment=1.-smoothstep(.0,channelDepth,-hit.y);
      floorLight=mix(floorLight,body+shadeIce*(.026+.72*rock),.69*sediment);
      vec3 col=mix(body,floorLight*valleyLight(hit),clarity);

      // The same slope steers the sky reflection and the transmitted ray.
      float basin=gauss((p.x+.1)/(.89+.16*length(vPos-cameraPosition)));
      uv.y+=.079*(1.-smoothstep(3.,32.,depth))*sat((1.-uv.y)*6.);
      vec2 distortion=w*vec2(.022,.042)*(.28+.86*smoothstep(1.7,6.,depth));
      uv+=distortion;
      vec2 blur=vec2(.0006,.0014+.29*abs(distortion.y))*(1.+daylight*3.);
      vec3 mirror=texture2D(reflection,uv).rgb*.58;
      mirror+=.21*(texture2D(reflection,uv+blur).rgb+texture2D(reflection,uv-blur).rgb);
      float reflectance=mix(.12+.59*fres,.027+.107*fres,daylight);
      col=mix(col,mirror,reflectance);
      col*=.94+.06*basin;
      col+=pow(mirror,vec3(3.))*ringLight*basin*.14*(1.-daylight);
      float ripple=.63*w.y+.29*w.x+.54*micro.y;
      col+=shadeIce*(.055*ripple+.022*grain)*(.17+.83*shelf);
      col+=rimLight*.073*smoothstep(.26,.53,ripple)*shelf;
      // Distant ripples merge into the valley haze before the snow line.
      float mist=smoothstep(3.,15.,depth);
      vec3 haze=mix(mix(shadeIce,glow,.54),body+.15*shadeIce,daylight);
      col=mix(col,haze,mist*mix(.34,.55,daylight));
      col*=mix(.65+.35*smoothstep(1.35,6.5,depth),.98,daylight);
      // The exposed mesh owns the white edge. Keep the submerged shelf
      // wet and blue, even where the surface ray grazes the shoreline.
      float contact=smoothstep(-.006,.003,terrain.r+.005*grain+.002*w.y);
      return mix(col,shadeIce,.39*contact)*(1.-.092*terrain.g*sediment);
    }

    void main(){
      vec2 uv=vReflect.xy/vReflect.w*.5+.5;
      vec2 p=vPos.xz;
      float depth=max(.01,-5.-p.y);
      vec3 terrain=basinAt(p);
      if(xuan){
        gl_FragColor=vec4(shallowLake(uv,p,depth,terrain),1.);
        return;
      }
      gl_FragColor=vec4(lahaiLake(uv,p,depth,terrain),1.);
    }`,{uniforms:{...shared,strata:{value:strata},slopes:{value:rippleSlopes()},shore:{value:shore},reflection:{value:target.texture},mirrorMatrix:{value:proj}}});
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
