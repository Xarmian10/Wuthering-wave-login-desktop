// Called inside the same Chrome renderer as the wallpaper. Each object is
// baked in isolation, so foreground silhouettes never enter the sky maps.
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';

export async function bakeBackdrop(T,renderer,camera,sky){
  const send=(name,body)=>fetch('/backdrop/'+name,{method:'POST',body});
  const parts=[];
  sky.updateMatrixWorld(true);
  camera.updateMatrixWorld(true);
  const vp=new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
  for(const mesh of sky.children){
    if(!mesh.isMesh||mesh.geometry.attributes.motion)continue;
    const key=mesh.name.split('.').at(-1);
    if(!/^[A-Za-z]+$/.test(key))throw Error('Name each sky mesh before export: '+key);
    const geo=mesh.geometry,attr=geo.attributes,mat=mesh.material;
    const solid=!!(attr.info||attr.detail||attr.paving),halo=!!attr.pane,sphere=geo.type==='SphereGeometry';
    const n=attr.position.count,xyz=[],uv=[],indices=geo.index?Array.from(geo.index.array):Array.from({length:n},(_,i)=>i);
    for(let i=0;i<n;i++){
      const p=new T.Vector3().fromBufferAttribute(attr.position,i).applyMatrix4(mesh.matrixWorld);
      xyz.push(p.x,p.y,p.z);
      p.applyMatrix4(vp);uv.push(.5+.5*p.x,.5+.5*p.y);
    }
    let w=3840,h=2160;
    const render=new T.Scene(),copy=new T.Mesh(geo,mat);
    copy.frustumCulled=false;
    copy.matrixAutoUpdate=false;
    copy.matrix.copy(mesh.matrixWorld);
    render.add(copy);
    const blend=mat.blending===T.AdditiveBlending?'add':mat.transparent?'alpha':'opaque';
    if(sphere){
      w=4096;h=2048;
      for(let i=0;i<uv.length;i++)uv[i]=attr.uv.array[i];
      geo.setAttribute('bakeUV',attr.uv);
    }else if(solid||halo){
      // Size islands by projected edge length. Each of the six sides has
      // its own lighting, including the surfaces hidden in the front view.
      const count=solid?4:6,tiles=[];
      const dist=(i,j)=>Math.hypot(3840*(uv[2*i]-uv[2*j]),2160*(uv[2*i+1]-uv[2*j+1]));
      for(let i=0;i<n;i+=count){
        const limit=attr.paving ? (attr.paving.getX(i)>1.5 ? 230 : 74) : 384;
        const size=v=>Math.max(14,Math.min(limit,Math.ceil(v)));
        tiles.push({i,x:size(dist(i,i+1)),y:size(dist(i+1,i+2))});
      }
      tiles.sort((a,b)=>b.y-a.y);
      w=attr.info||attr.paving?4096:2048;
      const area=tiles.reduce((a,t)=>a+(t.x+6)*(t.y+6),0);
      const scale=Math.min(1,Math.sqrt(w*3700/area));
      let x=0,y=0,row=0;
      for(const tile of tiles){
        tile.x=Math.ceil(tile.x*scale);tile.y=Math.ceil(tile.y*scale);
        if(x+tile.x+6>w){x=0;y+=row;row=0}
        tile.left=x+3;tile.bottom=y+3;
        row=Math.max(row,tile.y+6);x+=tile.x+6;
      }
      h=T.MathUtils.ceilPowerOfTwo(y+row);
      if(h>renderer.capabilities.maxTextureSize)throw Error('Atlas height '+h);
      const bakeUV=[];
      for(const tile of tiles){
        for(let j=0;j<count;j++){
          const i=tile.i+j;
          const u=solid?attr.uv.getX(i):+(attr.uv.getX(i)>0);
          const v=solid?attr.uv.getY(i):+(attr.uv.getY(i)>0);
          const a=tile.left+u*tile.x,b=tile.bottom+v*tile.y;
          bakeUV[i*2]=a/w;bakeUV[i*2+1]=b/h;
          uv[i*2]=(a+.5-u)/w;uv[i*2+1]=(b+.5-v)/h;
        }
      }
      geo.setAttribute('bakeUV',new T.Float32BufferAttribute(bakeUV,2));
    }
    if(geo.attributes.bakeUV){
      mat.vertexShader='attribute vec2 bakeUV;\n'+mat.vertexShader.replace(/}\s*$/,
        'gl_Position=vec4(bakeUV*2.-1.,0.,1.); }');
      mat.side=T.DoubleSide;
    }
    const target=new T.WebGLRenderTarget(w,h,{depthBuffer:false});
    mat.blending=T.NoBlending;mat.transparent=false;mat.needsUpdate=true;
    renderer.setRenderTarget(target);
    renderer.setClearColor(0,0);
    renderer.render(render,camera);
    const pixels=new Uint8Array(w*h*4);
    renderer.readRenderTargetPixels(target,0,0,w,h,pixels);
    await send(key+'/'+w+'/'+h,pixels);
    // Blender uses the fully shaded atlas. Unreal applies its own live key
    // light to the body pass so the beam contributes exactly once.
    if(key==='Vault'){
      const base=mat.defines;
      for(const [name,flag] of [['VaultBody','UE_BODY'],['VaultInterior','UE_INTERIOR']]){
        mat.defines={...base,[flag]:1};
        mat.needsUpdate=true;
        renderer.render(render,camera);
        renderer.readRenderTargetPixels(target,0,0,w,h,pixels);
        await send(name+'/'+w+'/'+h,pixels);
      }
    }
    renderer.setRenderTarget(null);target.dispose();
    parts.push({key,xyz,uv,indices,solid,blend,order:mesh.renderOrder});
  }
  await send('geometry',JSON.stringify({pitch:camera.rotation.x,parts}));
}

export function saveBackdrop(world,url,data){
  const root='.cache/backdrops/'+world;
  fs.mkdirSync(root,{recursive:true});
  if(url==='/backdrop/geometry'){
    fs.writeFileSync(root+'/geometry.json',data);return;
  }
  const [,name,w,h]=url.match(/^\/backdrop\/([A-Za-z]+)\/(\d+)\/(\d+)$/);
  console.log(world,name,w,h);
  execFileSync('ffmpeg',['-v','error','-y','-f','rawvideo','-pix_fmt','rgba','-s',w+'x'+h,
    '-i','pipe:0','-vf','vflip','-frames:v','1',root+'/'+name+'.png'],{input:data,windowsHide:true});
}
