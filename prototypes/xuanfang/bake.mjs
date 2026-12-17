// Build the fixed-view night layers from the same camera and assets as the desktop.
import {bundle} from '../../build.mjs';
import {serveScene} from '../../tools/serve.mjs';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import {spawn} from 'node:child_process';
const out=path.resolve('.cache/xuanbench/bin/assets');
fs.mkdirSync(out,{recursive:true});
const bake=String.raw`
  paused=true;
  prefs.resolution=1080;
  resize(1920,1080,1);
  shared.uTime.value=0;
  let mirror;
  const setTarget=renderer.setRenderTarget.bind(renderer);
  renderer.setRenderTarget=function(t,...rest){if(t)mirror=t;setTarget(t,...rest);};
  draw(0,0,0);
  renderer.setRenderTarget=setTarget;
  const surface=scene.children.find(o=>o.material?.uniforms?.reflection);
  const maps=surface.material.uniforms;
  async function send(name,w,h,pixels){
    await fetch('/raw/'+name+'/'+w+'/'+h,{method:'POST',body:pixels});
  }
  function read(rt){
    const a=new Uint8Array(4*rt.width*rt.height);
    renderer.readRenderTargetPixels(rt,0,0,rt.width,rt.height,a);
    return a;
  }
  await send('u_reflect',mirror.width,mirror.height,read(mirror));
  const rt=new T.WebGLRenderTarget(1920,1080,{samples:4});
  // A white and black water pass isolate the visible, antialiased water coverage.
  const flat=new T.ShaderMaterial({
    uniforms:{level:{value:0}},
    vertexShader:'void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:'uniform float level;void main(){gl_FragColor=vec4(vec3(level),1.);}'
  });
  surface.material=flat;
  function layer(level){
    flat.uniforms.level.value=level;
    renderer.setRenderTarget(rt);renderer.render(scene,camera);renderer.setRenderTarget(null);
    return read(rt);
  }
  const dark=layer(0),bright=layer(1),rgba=new Uint8ClampedArray(dark.length);
  let waterPixels=0;
  for(let y=0;y<1080;y++)for(let x=0;x<1920;x++){
    const src=4*((1079-y)*1920+x),dst=4*(y*1920+x);
    const a=Math.max(0,bright[src]-dark[src]);
    waterPixels+=a/255;
    for(let j=0;j<3;j++)rgba[dst+j]=dark[src+j]*255/Math.max(1,255-a);
    rgba[dst+3]=a;
  }
  await send('u_base',1920,1080,rgba);
  // Read already-uploaded textures, preserving independent light channels and GL row order.
  const gl=renderer.getContext();
  for(const [name,map] of [['u_slopes',maps.slopes.value],['u_noise',shared.uMap.value],
      ['u_strata',detail],['u_basin',basinMap],['u_lighting',lighting]]){
    const texture=renderer.properties.get(map).__webglTexture;
    gl.bindTexture(gl.TEXTURE_2D,texture);
    const fb=gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,texture,0);
    if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Texture capture '+name);
    const [w,h]=({u_slopes:[256,256],u_noise:[512,512],u_strata:[2048,1024],u_basin:[1536,477],u_lighting:[4096,1280]})[name];
    const pixels=new Uint8Array(w*h*4);
    gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.deleteFramebuffer(fb);
    await send(name,w,h,pixels);
  }
  await fetch('/done',{method:'POST',body:'Visible water area: '+(100*waterPixels/1920/1080).toFixed(1)+'%'});
  return;
`;
const code=await bundle(bake);
const setup="<script>console.error=(...x)=>fetch('/error',{method:'POST',body:x.join(' ')});window.onerror=m=>console.error(m);window.onunhandledrejection=e=>console.error(e.reason);</script>";
const chrome=process.env.CHROME||'C:/Program Files/Google/Chrome/Application/chrome.exe';
let browser;
function finish(status){browser?.kill();server.close();process.exit(status);}
const server=http.createServer(async(req,res)=>{
  if(req.method!=='POST')return serveScene(req,res,code,setup);
  const parts=[];for await(const b of req)parts.push(b);
  const m=/^\/raw\/(u_[a-z]+)\/(\d+)\/(\d+)$/.exec(req.url);
  if(m){
    const header=Buffer.alloc(8);
    header.writeUInt32LE(+m[2]);header.writeUInt32LE(+m[3],4);
    fs.writeFileSync(path.join(out,m[1]+'.rgba'),Buffer.concat([header,...parts]));
    console.log(m[1],m[2],m[3]);res.end();return;
  }
  res.end();console.log(req.url,Buffer.concat(parts).toString().slice(0,1600));
  finish(req.url==='/done'?0:1);
}).listen(0,'127.0.0.1',()=>{
  browser=spawn(chrome,['--headless','--no-first-run','--disable-background-networking',
    '--enable-gpu','--use-angle=d3d11','--user-data-dir='+path.resolve('.cache/xuanbench/bake-profile'),
    'http://127.0.0.1:'+server.address().port+'/?world=xuanfang&mode=night'],{windowsHide:true,stdio:'ignore'});
});
setTimeout(()=>finish(2),120000);
