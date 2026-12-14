import {build} from 'esbuild';
import fs from 'node:fs';
const read=p=>fs.readFileSync(p,'utf8');
const lib=await build({entryPoints:['src/main.js'],format:'iife',bundle:true,loader:{".jpg":"dataurl"},minify:true,write:false,legalComments:'inline'});
const licenses=['three/LICENSE','simplex-noise/LICENSE'].map(p=>read('node_modules/'+p)).join('\n');
const code='/*\n'+licenses+'\n*/\n'+lib.outputFiles[0].text.replaceAll('</script','<\\/script');
const jpg=fs.existsSync('poster.jpg')?'data:image/jpeg;base64,'+fs.readFileSync('poster.jpg').toString('base64'):'';
const html=read('src/template.html').replace('/* APP */',()=>code).replace('POSTER',jpg).replace('CLOSE_VIEW','data:image/jpeg;base64,'+fs.readFileSync('close.jpg').toString('base64'));
fs.writeFileSync(process.argv[2]||'../../sample/Lahai-Roi.html',html);



