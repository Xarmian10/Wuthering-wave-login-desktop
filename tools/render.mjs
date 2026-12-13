import {build} from 'esbuild';
import fs from 'node:fs';
import {spawn} from 'node:child_process';
import http from 'node:http';
import path from 'node:path';
const read=f=>fs.readFileSync(f,'utf8');
const width=Number(process.argv[2]||2560);
const ultra=process.argv.includes('--ultra');
const samples=process.argv.includes('--samples');
const wave=samples||process.argv.includes('--wave');
const movie=wave||process.argv.includes('--movie');
const folder=ultra?'.cache/ultra':samples?'.cache/wave-samples':wave?'.cache/wave':'.cache/frames';
if(movie||ultra)fs.mkdirSync(folder,{recursive:true});
const harness=`
  (async()=>{
    prefs.wave=waveSettings();
    paused=true;resize(${width},${Math.round(width*9/(ultra?32:16))},1);
    shared.uTime.value=1.86;
    const movie=${movie},wave=${wave},samples=${samples};
    for(let i=0;i<(samples?10:wave?300:movie?480:4);i++){
      const n=movie?String(i):names[i];
      // Sample one full minute at 3.75x while the water moves at real time.
      from=wave?[0,0,1,0]:movie?sample({mode:'loop',minutes:1,epoch:0},i*60000/480).weights:
        names.map((_,k)=>Number(k===i));
      transition=0;
      if(movie)shared.uTime.value=samples?(i+.5)*prefs.wave.period/10:i/30;
      draw(shared.uTime.value%prefs.wave.period);
      const jpg=await new Promise(r=>canvas.toBlob(r,'image/jpeg',.955));
      await fetch('/'+n,{method:'POST',body:jpg});
    }
    await fetch('/done',{method:'POST'});
  })().catch(console.error);
  return;
`;
const lib=await build({stdin:{contents:read('src/main.js').replace('/* CAPTURE */',harness),resolveDir:path.resolve('src')},bundle:true,format:'iife',write:false});
const html=read('src/template.html').replace('/* POSTERS */','{}').replace('/* APP */',()=>
  `console.error=(...s)=>fetch('/error',{method:'POST',body:s.join(' ')}); window.onerror=m=>console.error(m);`+lib.outputFiles[0].text);
const chrome=process.env.CHROME||'C:/Program Files/Google/Chrome/Application/chrome.exe';
let proc;
const server=http.createServer((req,res)=>{
 if(req.url==='/'){res.writeHead(200,{'Content-type':'text/html'});res.end(html);return;}
 if(req.method!=='POST'){res.writeHead(404);res.end();return}
 let parts=[];req.on('data',data=>parts.push(data));req.on('end',()=>{
   const all=Buffer.concat(parts);
   if(movie&&/^\/\d+$/.test(req.url)){
     fs.writeFileSync(folder+req.url+'.jpg',all);res.end('ok');return;
   }
   if(/^\/(night|day|dawn|dusk)$/.test(req.url)){
     fs.writeFileSync((ultra?folder:'previews')+req.url+'.jpg',all);res.end('ok');return;
   }
   console.log(req.url,all.toString().slice(-2000));res.end();proc.kill();server.close();process.exit(req.url==='/done'?0:1);
 });
}).listen(0,'127.0.0.1',()=>{
  proc=spawn(chrome,['--headless','--no-first-run','--disable-background-networking','--enable-gpu','--use-angle=d3d11','--user-data-dir='+path.resolve('.cache/render'),'http://127.0.0.1:'+server.address().port],{windowsHide:true,stdio:'ignore'});
});
setTimeout(()=>{proc.kill();process.exit(1)},180000);
