// The ray origin is the calibrated camera, in vault-local metres.
import fs from 'node:fs';
import {Vector3} from 'three';
import {interiorSize,vaultGeometry} from '../../src/xuanfang.js';

const {blocks,geometry}=vaultGeometry();
const {position,interiorUV}=geometry.attributes;
const tiles=blocks.map((block,index)=>{
  const i=index*24;
  const point=k=>new Vector3().fromBufferAttribute(position,i+k);
  const origin=point(0);
  const pixel=k=>[interiorUV.getX(i+k)*interiorSize,interiorUV.getY(i+k)*interiorSize];
  const [x,y]=pixel(12),[right,bottom]=pixel(14);
  return {rect:[x,y,right-x,bottom-y],seed:block[6],corner:origin.toArray(),
    across:point(1).sub(origin).toArray(),inward:point(15).sub(origin).toArray(),
    up:point(3).sub(origin).toArray()};
});
fs.mkdirSync('.cache/backdrops',{recursive:true});
fs.writeFileSync('.cache/backdrops/vault-rays.json',JSON.stringify({size:interiorSize,tiles}));
console.log(tiles.length,'glass ends ready for UE');
