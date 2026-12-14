import {build} from 'esbuild';
import fs from 'node:fs';
import {posterNames} from './src/cycle.js';
const read=p=>fs.readFileSync(p,'utf8');
const lib=await build({entryPoints:['src/main.js'],format:'iife',bundle:true,minify:true,write:false,legalComments:'inline',
  loader:{'.glb':'binary','.jpg':'dataurl','.png':'dataurl'}});
const licenses=['three/LICENSE','simplex-noise/LICENSE'].map(p=>read('node_modules/'+p)).join('\n');
const code='/*\n'+licenses+'\n*/\n'+lib.outputFiles[0].text.replaceAll('</script','<\\/script');
const posters=Object.fromEntries(posterNames.map(n=>[n,'data:image/jpeg;base64,'+fs.readFileSync('previews/'+n+'.jpg').toString('base64')]));
const html=read('src/template.html').replace('/* APP */',()=>code).replace('/* POSTERS */',()=>JSON.stringify(posters));
fs.writeFileSync('index.html',html);
