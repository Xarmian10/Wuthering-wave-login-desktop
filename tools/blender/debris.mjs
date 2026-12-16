// Stream the same vertex and triangle buffers used by the wallpaper to Blender.
// Keep the seed, plate outlines and subdivision rules in src/stone.js.
import {Group} from 'three';
import {stones} from '../../src/stone.js';

const sky=new Group();
stones(sky);
const mesh=sky.children[0];
const {attributes,index}=mesh.geometry;
const header=new Float32Array([...mesh.position.toArray(),mesh.rotation.x,attributes.position.count]);
for(const a of [header,attributes.position.array,attributes.normal.array,
                attributes.orbit.array,attributes.light.array,Uint32Array.from(index.array)]){
  process.stdout.write(Buffer.from(a.buffer,a.byteOffset,a.byteLength));
}
