import {build} from 'esbuild';
import fs from 'node:fs';
import {spawn} from 'node:child_process';
import http from 'node:http';
import sharp from 'sharp';
import path from 'node:path';
const [w,h,t,file]=process.argv.slice(2);
const main=fs.readFileSync('src/main.js','utf8').replace('const canvas=', 'const innerWidth='+w+',innerHeight='+h+',devicePixelRatio=1;const canvas=').replace('3456000','9000000').replace('draw(0);\nrequestAnimationFrame(frame);','shared.uTime.value='+t+';phase='+(process.argv[6]||0)+';draw(0);canvas.toBlob(send);');
const lib=await build({stdin:{contents:main,resolveDir:path.resolve('src')},bundle:true,loader:{".jpg":"dataurl"},format:'iife',write:false});
const html='<body><div id="fallback"></div><canvas></canvas><script>const send=body=>fetch("/frame",{method:"POST",body});console.error=(...s)=>send(s.join(" "));window.onerror=m=>send(m);'+lib.outputFiles[0].text+'</script>';
let proc;
const server=http.createServer((req,res)=>{
 if(req.url==='/'){res.writeHead(200,{'Content-type':'text/html'});res.end(html);return;}
 if(req.url!='/frame'){res.writeHead(404);res.end();return}
 let parts=[];req.on('data',data=>parts.push(data));req.on('end',async()=>{
   const all=Buffer.concat(parts);
   if(all[0]===137){
    await sharp(all).png().toFile(file+'.png');
    console.log(w,h,all.length);
   }else console.error(all.toString().slice(-3200));
   res.end('done');proc.kill();server.close();process.exit();
 });
}).listen(0,'127.0.0.1',()=>{
  proc=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless','--no-first-run','--disable-background-networking','--enable-unsafe-swiftshader','--user-data-dir='+path.resolve('render-profile'),'http://127.0.0.1:'+server.address().port],{windowsHide:true,stdio:'ignore'});
});
setTimeout(()=>{proc.kill();process.exit(1)},45000);



