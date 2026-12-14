import fs from 'node:fs';
import {resources} from '../build.mjs';

// Only used by local Chrome tests and offline rendering tools.
export function serveScene(req,res,script,setup=''){
  const url=new URL(req.url,'http://127.0.0.1');
  const name=url.pathname.slice(1);
  if(name===''){
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});
    res.end('<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"></head><body>'+setup+'<script src="/app.js"></script></body></html>');
  }else if(name==='app.js'){
    res.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8'});
    res.end(script);
  }else if(resources.has(name)){
    res.writeHead(200,{'Content-Type':name.endsWith('.jpg')?'image/jpeg':name.endsWith('.png')?'image/png':'model/gltf-binary'});
    fs.createReadStream(resources.get(name)).pipe(res);
  }else{
    res.writeHead(404);res.end();
  }
}
