// node prototypes/xuanfang/summarize.mjs .cache/xuanbench/series1
import fs from 'node:fs';
import path from 'node:path';
const dir=process.argv[2];
function rows(name){
  const [header,...lines]=fs.readFileSync(path.join(dir,name),'utf8').trim().split(/\r?\n/);
  const fields=header.split(',');
  return lines.map(line=>Object.fromEntries(line.split(',').map((value,i)=>
    [fields[i],['time','start','end'].includes(fields[i])?BigInt(value):Number(value)])));
}
const mean=a=>a.reduce((x,y)=>x+y,0)/a.length;
const quant=(a,p)=>{
  const v=a.slice().sort((a,b)=>a-b),i=(v.length-1)*p,j=Math.floor(i);
  return v[j]+(v[Math.ceil(i)]-v[j])*(i-j);
};
const results=[];
for(const file of fs.readdirSync(dir).filter(n=>n.endsWith('.run.csv')).sort()){
  const name=file.replace('.run.csv',''),[r]=rows(file);
  const samples=rows(name+'.samples.csv').filter(s=>s.time>=r.start&&s.time<r.end);
  if(samples.length<2||samples.some(s=>s.engines!==1||s.pid!==r.pid||!s.private_ws))
    throw Error('Need one 3D engine and working-set data per sample for '+name);
  const first=samples[0],last=samples.at(-1),delta=Number(last.time-first.time);
  const frames=rows(name+'.frames.csv');
  const periods=frames.slice(1).map((s,i)=>s.end_ms-frames[i].end_ms);
  const mib=key=>mean(samples.map(s=>s[key]))/1048576;
  const pct=key=>100*(last[key]-first[key])/delta;
  const inst=samples.slice(1).map((s,i)=>100*(s.render_100ns-samples[i].render_100ns)/Number(s.time-samples[i].time));
  results.push({name,frames:frames.length,fps:r.fps,missed:r.skipped,
    p95ms:quant(periods,.95),p99ms:quant(periods,.99),maxMs:Math.max(...periods),
    submitMs:mean(frames.map(f=>f.submit_ms)),cpuPct:r.cpu_pct,gpu3DPct:pct('render_100ns'),
    gpu3Dp95:quant(inst,.95),copyPct:pct('copy_100ns'),privateMiB:mib('private_ws'),
    wsMiB:mib('working_set'),commitMiB:mib('commit'),sharedGpuMiB:mib('gpu_shared'),
    dedicatedMiB:mib('gpu_dedicated'),gpuSeconds:delta/1e7,samples:samples.length});
}
const groups=[...new Set(results.map(r=>r.name.slice(3)))];
const overall=groups.map(group=>{
  const list=results.filter(r=>r.name.slice(3)===group);
  return Object.fromEntries(Object.keys(list[0]).map(k=>[k,k==='name'?group:
      ['frames','missed','samples','gpuSeconds'].includes(k)?list.reduce((x,y)=>x+y[k],0):
      k==='maxMs'?Math.max(...list.map(r=>r[k])):mean(list.map(r=>r[k]))]));
});
const table=[...results,...overall].map(r=>Object.fromEntries(Object.entries(r).map(([k,v])=>[k,typeof v==='number'?+v.toFixed(5):v])));
if(table.length){
  console.table(table,['name','fps','missed','p95ms','cpuPct','gpu3DPct','privateMiB','sharedGpuMiB']);
  fs.writeFileSync(path.join(dir,'summary.csv'),[Object.keys(table[0]).join(','),...table.map(r=>Object.values(r).join(','))].join('\n')+'\n');
}
