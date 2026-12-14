import {build} from 'esbuild';
import fs from 'node:fs';
import {spawn} from 'node:child_process';
import http from 'node:http';
import path from 'node:path';
const read=f=>fs.readFileSync(f,'utf8');
const width=Number(process.argv[2]||2560);
const ultra=process.argv.includes('--ultra');
const study=process.argv.includes('--study');
const bench=process.argv.includes('--bench');
const world=process.argv.includes('--rinascita')?'rinascita':process.argv.includes('--xuanfang')?'xuanfang':'lahai';
const single=world==='rinascita'&&!process.argv.includes('--lighting');
const samples=process.argv.includes('--samples');
const tideSamples=samples&&world==='rinascita';
const wave=(samples&&!tideSamples)||process.argv.includes('--wave');
const movie=samples||wave||process.argv.includes('--movie');
const frameDirs={lahai:'.cache/frames',xuanfang:'.cache/xuan-frames',rinascita:'.cache/rinascita-frames'};
const shore=world==='rinascita'&&process.argv.includes('--shore');
const folder=shore?(movie?'.cache/shore-frames':'.cache/shore'):ultra?'.cache/ultra':tideSamples?'.cache/tide-samples':samples?'.cache/wave-samples':
  wave?'.cache/wave':movie?frameDirs[world]:study?'.cache/study':'previews';
fs.mkdirSync(folder,{recursive:true});
const harness=`
  (async()=>{
    prefs.wave=waveSettings();
    prefs.world='${world}';

    prefs.tide={...defaultTide};
    prefs.vortex=settings().vortex;
    if(${shore})prefs.tide.style='shore';
    prefs.resolution=2160;
    if(${study})prefs.wave.power=0;
    paused=true;resize(${width},${Math.round(width*9/(ultra?32:16))},1);
    shared.uTime.value=1.86;
    if(${bench}){
      // Force both passes to complete before timing the next submitted frame.
      const gl=renderer.getContext(),pixel=new Uint8Array(4),samples=[];
      const info=gl.getExtension('WEBGL_debug_renderer_info');
      for(let i=0;i<70;i++){
        shared.uTime.value=i/30;
        const start=performance.now();
        draw(shared.uTime.value,shared.uTime.value/prefs.tide.period,shared.uTime.value*1000);
        gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
        if(i>=10)samples.push(performance.now()-start);
      }
      samples.sort((a,b)=>a-b);
      await fetch('/done',{method:'POST',body:JSON.stringify({
        renderer:info&&gl.getParameter(info.UNMASKED_RENDERER_WEBGL),
        width:gl.drawingBufferWidth,height:gl.drawingBufferHeight,
        medianMs:samples[30],p95Ms:samples[56]
      })});
      return;
    }
    const movie=${movie},wave=${wave},samples=${samples},single=${single};
    for(let i=0;i<(samples?10:wave?300:movie?480:${single}?1:4);i++){
      const n=movie?String(i):posterFor(prefs.world,single?'night':names[i]);
      // Sample one full minute at 3.75x while the water moves at real time.
      from=single?[0,0,0,1]:wave?[0,0,1,0]:movie?sample({mode:'loop',minutes:1,epoch:0},i*60000/480).weights:
        names.map((_,k)=>Number(k===i));
      transition=0;
      if(movie)shared.uTime.value=samples?(i+.5)*(${tideSamples}?prefs.tide.period:prefs.wave.period)/10:i/30;
      draw(shared.uTime.value%prefs.wave.period,(shared.uTime.value/prefs.tide.period)%1,shared.uTime.value*1000);
      const jpg=await new Promise(r=>canvas.toBlob(r,'image/jpeg',.955));
      await fetch('/'+n,{method:'POST',body:jpg});
    }
    await fetch('/done',{method:'POST'});
  })().catch(console.error);
  return;
`;
const lib=await build({stdin:{contents:read('src/main.js').replace('/* CAPTURE */',harness),resolveDir:path.resolve('src')},
  loader:{'.glb':'binary','.jpg':'dataurl','.png':'dataurl'},bundle:true,format:'iife',write:false});
const html=read('src/template.html').replace('/* POSTERS */','{}').replace('/* APP */',()=>
  `console.error=(...s)=>fetch('/error',{method:'POST',body:s.join(' ')}); window.onerror=m=>console.error(m);`+lib.outputFiles[0].text);
const chrome=process.env.CHROME||'C:/Program Files/Google/Chrome/Application/chrome.exe';
let proc;
const server=http.createServer((req,res)=>{
 if(req.url.split('?')[0]==='/'){res.writeHead(200,{'Content-type':'text/html'});res.end(html);return;}
 if(req.method!=='POST'){res.writeHead(404);res.end();return}
 let parts=[];req.on('data',data=>parts.push(data));req.on('end',()=>{
   const all=Buffer.concat(parts);
   if(movie&&/^\/\d+$/.test(req.url)){
     fs.writeFileSync(folder+req.url+'.jpg',all);res.end('ok');return;
   }
   if(/^\/(night|day|dawn|dusk|(?:xuanfang|rinascita)(?:-dawn|-day|-dusk)?)$/.test(req.url)){
     fs.writeFileSync(folder+req.url+'.jpg',all);res.end('ok');return;
   }
   console.log(req.url,all.toString().slice(-2000));res.end();proc.kill();server.close();process.exit(req.url==='/done'?0:1);
 });
}).listen(0,'127.0.0.1',()=>{
  proc=spawn(chrome,['--headless','--no-first-run','--disable-background-networking','--enable-gpu','--use-angle=d3d11','--user-data-dir='+path.resolve('.cache/render-'+world),'http://127.0.0.1:'+server.address().port+'/?world='+world],{windowsHide:true,stdio:'ignore'});
});
setTimeout(()=>{proc.kill();process.exit(1)},movie?420000:180000);
