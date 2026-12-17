// Build-time only: project the original meshes, optics and UE lighting onto a fixed camera.
import {bundle} from '../build.mjs';
import {serveScene} from '../tools/serve.mjs';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import {spawn} from 'node:child_process';
const out=path.resolve('.cache/v2/terrain-layers');
fs.mkdirSync(out,{recursive:true});
const code=await bundle(String.raw`
  paused=true;
  const id=worlds.indexOf(activeWorld);
  const send=(key,body)=>fetch('/layer/'+key,{method:'POST',body});
  function read(rt){
    const a=new Uint8Array(4*rt.width*rt.height);
    renderer.readRenderTargetPixels(rt,0,0,rt.width,rt.height,a);
    return a;
  }
  async function raw(name,w,h,pixels){
    const header=new Uint32Array([w,h]);
    await send(name+'.rgba',new Blob([header,pixels]));
  }
  const jpeg=c=>new Promise(r=>c.toBlob(r,'image/jpeg',.96));
  function reflectJpeg(rt){
    const c=document.createElement('canvas');
    c.width=rt.width;c.height=rt.height;
    const bytes=new Uint8ClampedArray(read(rt).buffer);
    for(let i=3;i<bytes.length;i+=4)bytes[i]=255;
    c.getContext('2d').putImageData(new ImageData(bytes,c.width,c.height),0,0);
    return jpeg(c);
  }
  const gl=renderer.getContext();
  // Render the original 1.x scene at the same motion times as the native regression captures.
  if(params.has('reference')&&id!==2){
    prefs.resolution=1080;
    resize(1920,1080,1);
    prefs.vortex={offset:0,anchor:0,speed:15};
    for(const sec of (id===0?[0,1.86,6,12]:[0,.4,1.86,13.55,14,16])){
      from=sample({mode:'night'},0).weights;
      transition=0;
      shared.uTime.value=sec;
      draw(sec%4.76,sec/12.4%1,sec*1000);
      await send('ref-'+id+'-'+Math.round(sec*1000)+'.jpg',await jpeg(canvas));
    }
  }
  // Neither the direct view nor the mirrored background may contain an animated layer.
  if(id===0){
    for(const name of ['Vortex','Stardust','AuroraFar','AuroraNear'])sky.getObjectByName(name).visible=false;
    const line=sky.getObjectByName('Nebula').material.uniforms.skyline.value.image;
    const bytes=new Uint8Array(line.width*4);
    line.data.forEach((x,i)=>bytes[4*i]=x);
    await raw('skyline',line.width,1,bytes);
  }
  if(id===1){
    const mat=sky.getObjectByName('Firmament').material;
    mat.defines.BAKE_SKY=1;
    mat.needsUpdate=true;
  }
  prefs.resolution=2160;
  prefs.wave.power=0;
  prefs.tide.power=0;
  shared.uTime.value=0;
  resize(3840,2160,1);
  let mirror;
  const setTarget=renderer.setRenderTarget.bind(renderer);
  renderer.setRenderTarget=function(t,...rest){if(t)mirror=t;setTarget(t,...rest);};
  for(const [i,name] of (isXuan()?xuanPeriods:names).entries()){
    from=sample({mode:name},0).weights;
    transition=0;
    draw(0,0,0);
    await send(id+'-'+i+'.jpg',await jpeg(canvas));
    await send(id+'-'+i+'-mirror.jpg',await reflectJpeg(mirror));
  }
  renderer.setRenderTarget=setTarget;
  const surface=scene.children.find(o=>o.visible&&o.material?.uniforms?.reflection);
  const maps=surface.material.uniforms;
  // Use the real surface and depth test. Pack camera depth in BA independently
  // of wave progress G, keeping the depth interpolation continuous within a face.
  sky.visible=false;
  renderer.setClearColor(0,0);
  const metaScene=new T.Scene();
  for(const o of scene.children.filter(o=>o.geometry?.attributes?.wavePath)){
    const geom=new T.Mesh(o.geometry,new T.ShaderMaterial({
      vertexShader:'attribute float wavePath;varying float route;void main(){route=wavePath;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:'varying float route;void main(){float z=floor(log2(1.+1./gl_FragCoord.w)*65535./12.+.5);gl_FragColor=vec4(0.,route,floor(z/256.)/255.,mod(z,256.)/255.);}'
    }));
    geom.matrix.copy(o.matrix);geom.matrixAutoUpdate=false;
    metaScene.add(geom);
  }
  const proxy=new T.Mesh(surface.geometry,new T.ShaderMaterial({
    vertexShader:'void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:'void main(){gl_FragColor=vec4(1.,0.,0.,0.);}'
  }));
  if(id===1){
    // The green channel on sky pixels blocks meteors behind the broken planet.
    const rocks=sky.children.find(o=>o.geometry.attributes.orbit);
    const occluder=rocks.clone();
    occluder.material=new T.ShaderMaterial({vertexShader:rocks.material.vertexShader,
      uniforms:rocks.material.uniforms,fragmentShader:'void main(){gl_FragColor=vec4(0.,1.,0.,0.);}'});
    metaScene.add(occluder);
  }
  metaScene.add(proxy);
  const rt=new T.WebGLRenderTarget(1920,1080);
  renderer.setRenderTarget(rt);renderer.render(metaScene,camera);renderer.setRenderTarget(null);
  const mask=read(rt),flip=new Uint8Array(mask.length);
  for(let y=0;y<1080;y++)flip.set(mask.subarray(y*7680,(y+1)*7680),(1079-y)*7680);
  if(id===0){
    // No land wave in Rinascita. Use G for terrain occlusion in the reflected eye.
    const eye=camera.clone();
    eye.position.y*=-1;
    metaScene.remove(proxy);
    renderer.setRenderTarget(rt);renderer.render(metaScene,eye);renderer.setRenderTarget(null);
    const mirrored=read(rt);
    for(let i=0;i<flip.length;i+=4)flip[i+1]=(mirrored[i+2]||mirrored[i+3])?255:0;
  }
  await raw(id+'-mask',1920,1080,flip);
  if(id===0){
    for(const [name,map] of [['u_slopes',maps.slopes.value],['u_noise',shared.uMap.value],['u_shore',shore]])
      await raw(name,map.image.width,map.image.height,map.image.data);
    for(const [name,map,w,h] of [['u_strata',detail,2048,1024],['u_basin',basinMap,1536,477],['u_lighting',lighting,4096,1280]]){
      const tex=renderer.properties.get(map).__webglTexture;
      const fb=gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
      gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,tex,0);
      if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Cannot render '+name);
      const bytes=new Uint8Array(w*h*4);
      gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,bytes);
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.deleteFramebuffer(fb);
      await raw(name,w,h,bytes);
    }
  }
  if(worlds[id+1])location.replace('/?mode=night&world='+worlds[id+1]+(params.has('reference')?'&reference':''));
  else await fetch('/done',{method:'POST'});
  return;
`);
const setup="<script>console.error=(...x)=>fetch('/error',{method:'POST',body:x.join(' ')});window.onerror=m=>console.error(m);window.onunhandledrejection=e=>console.error(e.reason);</script>";
let browser;
function finish(status){browser?.kill();server.close();process.exit(status);}
const server=http.createServer(async(req,res)=>{
  if(req.method!=='POST')return serveScene(req,res,code,setup);
  const parts=[];for await(const b of req)parts.push(b);
  const m=/^\/layer\/([a-z0-9_-]+\.(?:jpg|rgba))$/.exec(req.url);
  if(m){
    const dest=m[1].startsWith('ref-')?path.resolve('.cache/v2/test'):out;
    fs.mkdirSync(dest,{recursive:true});
    fs.writeFileSync(path.join(dest,m[1]),Buffer.concat(parts));console.log(m[1]);res.end();return;
  }
  res.end();console.log(req.url,Buffer.concat(parts).toString().slice(0,1600));finish(req.url==='/done'?0:1);
}).listen(0,'127.0.0.1',()=>{
  browser=spawn(process.env.CHROME||'C:/Program Files/Google/Chrome/Application/chrome.exe',
    ['--headless','--no-first-run','--disable-background-networking','--enable-gpu','--use-angle=d3d11',
     '--user-data-dir='+path.resolve('.cache/v2/profile'),'http://127.0.0.1:'+server.address().port+'/?world=rinascita&mode=night'+(process.argv.includes('--reference')?'&reference':'')],
    {windowsHide:true,stdio:'ignore'});
});
setTimeout(()=>finish(2),300000);
