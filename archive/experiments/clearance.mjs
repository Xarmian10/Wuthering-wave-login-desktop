import {build} from 'esbuild';
import fs from 'node:fs';
await build({stdin:{resolveDir:process.cwd(),contents:`
  import {sampleCamera} from './src/path.js';
  import {outcrop} from './src/outcrop.js';
  import {Vector3,Triangle,Box3} from 'three';
  const geom=outcrop(),p=geom.attributes.position,ii=geom.index.array,tri=new Triangle(),q=new Vector3(),nearest=new Vector3(),pose=[];
  let min=1000,worst,distances=[];
  const collection=[];
  for(let i=0;i<ii.length;i+=3){
    tri.a.fromBufferAttribute(p,ii[i]);tri.b.fromBufferAttribute(p,ii[i+1]);tri.c.fromBufferAttribute(p,ii[i+2]);
    const box=new Box3().setFromPoints([tri.a,tri.b,tri.c]);
    if(box.min.x<1.1&&box.max.x>-1.1)collection.push([box,tri.clone()]);
  }
  for(const asp of [0,1]){
    for(let i=0;i<=420;i++){
      const t=i/420;
      const [x,y,z,angle]=sampleCamera(t,pose);
      q.set(x,y,z+2.6*asp*t**5);
      let d=10;
      for(const [b,r] of collection){
        if(b.max.z<q.z-d||b.min.z>q.z+d||b.max.y<q.y-d||b.min.y>q.y+d||b.min.x>x+d||b.max.x<x-d)continue;
        d=Math.min(d,r.closestPointToPoint(q,nearest).distanceTo(q));
      }
      const st=Math.cos(Math.PI*t)**2;
      const conservative=d-.166*st-Math.hypot(.045,.045*Math.tan((angle+10*asp)*Math.PI/360)*Math.hypot(1,asp?.6:2.4));
      if(conservative<min){min=conservative;worst={t,d,asp,q:q.clone()};}
      if(i%42===0)distances.push(+d.toFixed(2));
    }
  }
  console.log({min,worst,distances});`},bundle:true,format:'esm',outfile:'inspect.mjs',platform:'node'});
await import('./inspect.mjs');
