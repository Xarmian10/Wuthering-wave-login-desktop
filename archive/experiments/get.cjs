const fs=require('fs'),sharp=require('sharp');
const dl=url=>new Promise((res,rej)=>require('child_process').execFile('curl.exe',['-fLsS','--max-time','22',url],{encoding:null,maxBuffer:9000000},(e,m)=>e?rej(e):res(m)));
Promise.all(['rock_boulder_dry','dark_rock','rock_face'].map(async name=>{
const meta=JSON.parse(await dl('https://api.polyhaven.com/files/'+name));
await Promise.all(['Diffuse','nor_gl'].map(async k=>{
const b=await dl(meta[k]['1k'].jpg.url);fs.writeFileSync(name+k+'.jpg',b);console.log(name,k,b.length);if(k=='Diffuse')await sharp(b).resize(300).jpeg().toFile(name+'.jpg');
}))
})).catch(e=>console.log(e.message));
