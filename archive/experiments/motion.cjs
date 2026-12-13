const sharp=require('sharp');
(async()=>{
let prev,ds=[];
for(let i=44;i<=296;i++){
const b=await sharp('movie/'+i+'.jpg').resize(224).greyscale().raw().toBuffer();
if(prev){
 let sum=0;
 for(let j=0;j<b.length;j++)sum+=Math.abs(b[j]-prev[j]);ds.push(sum/b.length)
}
prev=b;
}
for(let i=0;i<252;i+=12)console.log(i+44,(i/252).toFixed(2), (ds.slice(i,i+12).reduce((a,b)=>a+b)/12).toFixed(2), Math.max(...ds.slice(i,i+12)).toFixed(2))
})()
