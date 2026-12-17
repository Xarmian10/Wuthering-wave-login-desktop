// Preserve the exact 1.x mesh positions, texture chart and deterministic particle orbits.
import {rinascitaGeometry} from '../src/rinascitaGeometry.js';
import {writeFileSync} from 'node:fs';
import path from 'node:path';

const meshes=rinascitaGeometry();
const vertices=[],indices=[];
for(const [kind,name] of ['Vortex','Stardust','AuroraFar','AuroraNear'].entries()){
  const geo=meshes[name],{position,uv,orbit}=geo.attributes;
  const first=vertices.length/6;
  if(orbit){
    // Expand GL point sprites into D3D triangles. The vertex shader animates the orbit.
    for(let k=0;k<orbit.count;k++){
      const base=vertices.length/6;
      for(const [x,y] of [[0,0],[1,0],[0,1],[1,1]])
        vertices.push(orbit.getX(k),orbit.getY(k),orbit.getZ(k),x,y,kind);
      indices.push(base,base+1,base+2,base+1,base+3,base+2);
    }
  }else{
    for(let k=0;k<position.count;k++)
      vertices.push(position.getX(k),position.getY(k),position.getZ(k),uv.getX(k),uv.getY(k),kind);
    for(const i of geo.index.array)indices.push(first+i);
  }
}
const out=process.argv[2];
writeFileSync(path.join(out,'sky.vb'),new Float32Array(vertices));
writeFileSync(path.join(out,'sky.ib'),new Uint32Array(indices));
