// From the repository root, after baking in the Valley editor. A single
// RGBA lookup supplies the four independent exposures to the wallpaper.
import {execFileSync} from 'node:child_process';
import {names} from '../../../src/cycle.js';

const width=4096,height=1280;
const rgba=Buffer.alloc(width*height*4);
const ffmpeg=(args,input)=>execFileSync('ffmpeg',['-v','error',...args],
  {input,maxBuffer:32*1024*1024});
for(const [channel,name] of names.entries()){
  // Green preserves the neutral pass independently of the sun's warm tint.
  const frame=ffmpeg(['-i','.cache/ue/light/'+name+'.png','-vf','extractplanes=g',
    '-f','rawvideo','-pix_fmt','gray','pipe:1']);
  // Use the flat bed as a diffuse reference. The palettes already supply
  // the time of day, so retain local shading without applying exposure twice.
  let mean=0,count=0;
  for(let y=800;y<1056;y+=2)for(let x=1920;x<2176;x+=2){
    mean+=frame[y*width+x];count++;
  }
  const reference=mean/count;
  console.log(name,'flat surface',reference.toFixed(1));
  // Use a neutral value above the skyline to keep sky out of the mip chain.
  // Keep all channels away from zero, especially the night alpha channel.
  for(let i=0;i<width*height;i++){
    const sample=frame[i];
    const delta=sample<76?0:Math.max(-76,Math.min(76,sample-reference));
    rgba[4*i+channel]=160+Math.round(delta*.5)*2;
  }
}
ffmpeg(['-y','-f','rawvideo','-pix_fmt','rgba','-s',width+'x'+height,'-i','pipe:0',
  '-frames:v','1','-pred','mixed','-compression_level','8','src/terrain/valley-light.png'],rgba);
