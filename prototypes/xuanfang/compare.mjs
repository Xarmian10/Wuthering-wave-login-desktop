// Static offline viewer for the benchmark captures and round summaries.
import fs from 'node:fs';
const target='outputs/Xuanfang-AB';
const load=file=>{
  const [fields,...records]=fs.readFileSync(file,'utf8').trim().split(/\r?\n/);
  return records.map(row=>Object.fromEntries(row.split(',').map((value,i)=>[fields.split(',')[i],value])));
};
const a=load(target+'/series1/summary.csv'), b=load(target+'/series2/summary.csv');
const [bg,di]=a.slice(-2), [small,other]=b.slice(-2);
const delta=(r,s,k)=>(Number(r[k])-Number(s[k])).toFixed(2);
function render(rows) {
  return rows.map(r=>'<tr><th>'+r.name.replace('diligent','Diligent')+'</th>'+
    ['fps','p95ms','cpuPct','gpu3DPct','privateMiB','sharedGpuMiB'].map((key,i)=>
    '<td>'+Number(r[key]).toFixed([2,2,3,2,1,1][i])+'</td>').join('')+'</tr>').join('');
}
function table(rows) {
  return '<div class="wrap"><table><tr><th>后端</th><th>提交 FPS</th><th>帧间隔 P95<br>ms</th><th>CPU<br>%</th><th>GPU 3D<br>%</th><th>私有工作集<br>MiB</th><th>共享显存<br>MiB</th></tr>'+render(rows)+'</table></div>';
}
fs.writeFileSync(target+'/compare.html',`<!doctype html>
<html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>玄方 · 原生渲染实测</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#0b121f;color:#eaf1fc;font:16px/1.7 "Segoe UI","Microsoft Yahei",sans-serif}
main{max-width:1180px;padding:3vw 4vw 80px;margin:auto}h1{font-size:clamp(26px,4vw,48px);font-weight:600;margin:6px 0}
p{color:#acc0d6;margin:0 0 18px}strong{color:#9ce3f6}h2{margin:32px 0 8px;font-size:22px}
figure{position:relative;aspect-ratio:16/9;margin:0;background:#080e19;--pos:50%;overflow:hidden}
img{width:100%;height:100%;position:absolute;inset:0}#left{clip-path:inset(0 calc(100% - var(--pos)) 0 0)}
i{position:absolute;left:var(--pos);height:100%;border-left:1px solid white;pointer-events:none}
input{appearance:none;position:absolute;inset:0;width:100%;height:100%;margin:0;background:transparent;cursor:ew-resize}
input::-webkit-slider-thumb{appearance:none;background:white;width:8px;height:34px;border-radius:6px;box-shadow:0 0 8px #0005}
nav{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin:10px 0;color:#cee1fa}
button{background:transparent;padding:6px 14px;border:1px solid #526479;color:#d6e8fa;font:inherit;cursor:pointer}
button[aria-pressed=true]{background:#b6e3ff;color:#0e2138}
.wrap{overflow:auto}table{border-collapse:collapse;width:100%;text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap;margin-bottom:14px}
th,td{padding:10px 12px;border-bottom:1px solid #26394d}th{font-weight:500;color:#bcd6f0}th:first-child{text-align:left}
tr:first-child th{font-size:13px;color:#8ca8c1}summary{cursor:pointer;padding:6px 0 14px;color:#a4d2ff}
</style>
<main>
<strong>WUWA LOGIN　 /　 D3D11　 /　 WINDOWS x64</strong>
<h1>玄方夜景 · 两种渲染后端实测</h1>
<p>1920 × 1080　·　${Math.round(bg.fps)} FPS　·　同一份 HLSL 与七张纹理</p>
<figure id="scene"><img id="right" src="diligent-1.86.png" alt="Diligent 渲染"><img id="left" src="bgfx-1.86.png" alt="bgfx 渲染"><i></i><input id="split" type="range" aria-label="左右画面分界线" min="0" max="100" value="50"></figure>
<nav><span>左侧 bgfx</span><div><button aria-pressed="true" data-time="1.86">1.86 秒</button> <button aria-pressed="false" data-time="6.25">6.25 秒</button></div><span>右侧 Diligent</span></nav>
<p>拖动分界线查看两边的岸线、倒影与光柱。截图来自各后端的颜色缓冲区，采集在计时之外完成。</p>
<h2>标准配置</h2>
<p>各 4 轮，每轮采样 ${Math.round(bg.frames/bg.fps/4)} 秒。下表显示轮均值。</p>
${table(a.slice(-2))}
<details><summary>查看 8 轮数据</summary>${table(a.slice(0,-2))}</details>
<h2>缩小 bgfx 缓冲区</h2>
<p>bgfx 改为单编码器，临时顶点和索引缓冲区的初始容量各为 64 KiB。两边各 2 轮。</p>
${table(b.slice(-2))}
<details><summary>查看 4 轮数据</summary>${table(b.slice(0,-2))}</details>
<h2>常驻资源差值</h2>
<p>以 Diligent 为基准，标准 bgfx 的私有工作集差值为 ${delta(bg,di,'privateMiB')} MiB，共享显存差值为 ${delta(bg,di,'sharedGpuMiB')} MiB。缩小缓冲区后，在补充组中两项差值分别为 ${delta(small,other,'privateMiB')} MiB 和 ${delta(small,other,'sharedGpuMiB')} MiB。</p>
<p>帧间隔按应用提交时刻计算。CPU 按整机归一化，GPU 按进程 3D 引擎忙碌时间计算。核显共享显存与私有工作集分开解读。此次测试覆盖单屏原生预览，建筑和倒影预烘焙，水面实时计算。</p>
</main><script>
const el=x=>document.getElementById(x);
el('split').oninput=e=>el('scene').style.setProperty('--pos',e.target.value+'%');
document.querySelectorAll('button').forEach(btn=>btn.onclick=()=>{
  document.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',b===btn));
  el('left').src='bgfx-'+btn.dataset.time+'.png';el('right').src='diligent-'+btn.dataset.time+'.png';
});
</script></html>`);
