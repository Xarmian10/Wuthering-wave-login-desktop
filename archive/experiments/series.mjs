import {build} from 'esbuild';
import fs from 'node:fs';
import {spawn} from 'node:child_process';
import http from 'node:http';
import path from 'node:path';
const [mode,src,wd,ht,seq='0,1']=process.argv.slice(2);
const w=Number(wd),h=Number(ht);
const steps=seq.split(',').map(Number);
const duration=4.2;
const start=fs.readFileSync(src+'/main.js','utf8');
const replace=start.lastIndexOf('draw(0);');
const end=start.lastIndexOf('requestAnimationFrame(frame);')+'requestAnimationFrame(frame);'.length;
const harness=`
  renderer.info.autoReset=false;
  const gl=renderer.getContext();
  const dbg=gl.getExtension('WEBGL_debug_renderer_info');
  const gpu=dbg?gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL):'Unknown';
  let tris=[],timer=performance.now();
  const samples=[];
  const phases=${JSON.stringify(steps)};
  const rounds=mode==='bench'?66:mode==='movie'?354:phases.length;
  for(let i=0;i<rounds;i++){
    const step=mode==='movie'?Math.max(0,Math.min(1,(i-44)/(60*${duration}))):mode==='bench'?Math.max(0,(i-5)/60):phases[i];
    phase=step;
    shared.uTime.value=mode==='movie'?i/60:step*${duration}+.7;
    renderer.info.reset();
    draw(1/60);
    tris.push(renderer.info.render.triangles);
    if(mode==='bench'){
      if(i%5===0){
        gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4));
        const elapsed=performance.now()-timer;
        if(i>5)samples.push(+(elapsed/5).toFixed(2));
        timer=performance.now();
      }
    }else{
      const data=await new Promise(r=>canvas.toBlob(r,'image/jpeg',.965));
      await fetch('/img/'+i,{method:'POST',body:data});
    }
  }
  await send(JSON.stringify({gpu,samples,tris:[Math.min(...tris),Math.max(...tris)],size:[canvas.width,canvas.height]}));`;
const main=(start.slice(0,replace)+harness+start.slice(end)).replace('const canvas=', 'const innerWidth='+w+',innerHeight='+h+',devicePixelRatio=1;const canvas=').replace('3456000','9000000').replace('2736000','9000000');
const lib=await build({stdin:{contents:main,resolveDir:path.resolve(src)},bundle:true,loader:{".jpg":"dataurl"},format:'iife',write:false});
const html='<body><div id="fallback"></div><canvas></canvas><script>const mode="'+mode+'"; const send=body=>fetch("/frame",{method:"POST",body});console.error=(...s)=>send(s.join(" "));window.onerror=m=>send(m);'+lib.outputFiles[0].text+'</script>';
let proc;
fs.mkdirSync(mode,{recursive:true});
const server=http.createServer((req,res)=>{
 if(req.url==='/'){res.writeHead(200,{'Content-type':'text/html'});res.end(html);return;}
 if(req.method!=='POST'){res.writeHead(404);res.end();return}
 let parts=[];req.on('data',data=>parts.push(data));req.on('end',async()=>{
   const all=Buffer.concat(parts);
   if(req.url.startsWith('/img/')){fs.writeFileSync(mode+'/'+parseInt(req.url.split('/')[2])+'.jpg',all);res.end('ok');return;}
   console.log(all.toString().slice(-3000));res.end('done');proc.kill();server.close();process.exit();
 });
}).listen(0,'127.0.0.1',()=>{
  proc=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless','--no-first-run','--disable-background-networking','--enable-gpu','--use-angle=d3d11','--user-data-dir='+path.resolve('seq-profile-'+mode),'http://127.0.0.1:'+server.address().port],{windowsHide:true,stdio:'ignore'});
});
setTimeout(()=>{proc.kill();process.exit(1)},200000);

