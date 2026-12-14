import {build} from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import {posterNames} from './src/cycle.js';

// Asset names are also the manifest resource keys in the Windows executable.
export const resources=new Map(posterNames.map(n=>[n+'.jpg','previews/'+n+'.jpg']));
export async function bundle(harness=''){
  const contents=fs.readFileSync('src/main.js','utf8').replace('/* CAPTURE */',()=>harness);
  const lib=await build({stdin:{contents,resolveDir:path.resolve('src')},format:'iife',bundle:true,
    minify:true,write:false,legalComments:'inline',plugins:[{
      name:'local-assets',
      setup(b){
        b.onLoad({filter:/\.(glb|jpg|png)$/},({path:file})=>{
          const name=path.basename(file);
          resources.set(name,path.relative('.',file));
          return {contents:'export default '+JSON.stringify(name),loader:'js'};
        });
      }
    }]});
  return lib.outputFiles[0].text;
}
if(import.meta.main){
  fs.mkdirSync('.cache',{recursive:true});
  fs.writeFileSync('.cache/app.js',await bundle());
  resources.set('app.js','.cache/app.js');
  fs.writeFileSync('.cache/resources.rsp',Array.from(resources,([name,file])=>'/resource:"'+file+'",'+name).join('\n'));
}
