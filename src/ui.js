document.title='鸣潮 · 动态壁纸';
document.head.insertAdjacentHTML('beforeend',`<style>
*{box-sizing:border-box}
body{margin:0;background:#111f39;color:#eeffff;font:14px/1.5 "Segoe UI","Microsoft YaHei",sans-serif;overflow:hidden}
canvas,#fallback,.still{position:fixed;inset:0;width:100%;height:100%;object-fit:cover}
body:not(.awake) canvas{cursor:none}
button,select,input{font:inherit;color:inherit;background:#aeeaff0a;border:1px solid #a6cde62b;border-radius:8px;cursor:pointer;padding:7px 10px;color-scheme:dark}
button:hover,select:hover,input:hover{background:#aeeaff1a}
button:focus-visible{outline:2px solid #96e5ff}
#settings{position:fixed;z-index:5;right:24px;bottom:24px;opacity:0;transition:opacity .45s;border-radius:50%;width:42px;height:42px;background:#0b1c33a3;display:grid;place-items:center}
.awake #settings,#settings:focus-visible{opacity:1}
dialog{position:fixed;inset:auto 24px 24px auto;margin:0;padding:0;max-height:calc(100dvh - 48px);width:min(360px,100% - 48px);background:#091729e8;color:inherit;border:1px solid #c5f8ff30;backdrop-filter:blur(20px);border-radius:18px;box-shadow:0 12px 50px #06112460}
dialog::backdrop{background:transparent}
section{padding:22px}
header,footer,.row{display:flex;align-items:center;justify-content:space-between}
h1{font-size:20px;letter-spacing:3px;font-weight:500;margin:0}
#world{background:transparent;border:0;padding:2px 6px 2px 0;color:#e4faff;font-size:17px;font-weight:500}
#scenePicker{display:flex;align-items:center;gap:12px}
#worldCycle{display:inline-flex;align-items:center;gap:5px;padding:5px 9px;font-size:12px;line-height:18px;white-space:nowrap}
#worldCycle[aria-pressed=false]{color:#afd0df}
#worldCycle[aria-pressed=true]{color:#09283b;background:#a9eaff;border-color:#a9eaff}
#worldCycle[aria-pressed=true]:hover{background:#d4f7ff}
small{font-size:10px;letter-spacing:3px;color:#93ccde}
#close{background:none;border:none;font-size:23px;padding:2px 6px}
nav{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin:20px 0 12px}
[data-mode=auto],[data-mode=loop],[data-mode=firstLight],[data-mode=afterglow]{grid-column:span 2}
#duration,#status{margin:12px 0}
#status{font-size:12px;color:#99c9dc;letter-spacing:1px}
#display{max-width:76%;padding:5px 7px;font-size:13px}
#displayRow{margin-top:11px;font-size:13px}
#displaySize{display:block;color:#9ebed0;font-size:11px;margin-top:5px;line-height:1.55}
#apply{margin-top:14px;width:100%;background:#a9eaff;color:#10243a;font-weight:600}
#tidePane{margin:14px 0}
#tidePane p{color:#a6c8dd;font-size:12px}
#tidePane .adjust{grid-template-columns:66px 1fr 54px}
#tidePane button{font-size:12px}
#apply:hover{background:#d4f7ff}
#reset{font-size:12px;background:none;border:0;color:#a6e2fc}
body.wallpaper #settings{display:none}
[hidden]{display:none!important}
[aria-pressed=true],[aria-pressed=true]:hover{border-color:#9bdfef8a;background:#83d9f432;color:#c1f6ff}
#times{margin:16px 0}
.row{margin-top:7px;color:#bad2e2}
input{width:128px;padding:3px 8px;color:#effaff}
footer{padding-top:16px;border-top:1px solid #bcdeff24}
footer select{padding-inline:6px;max-width:36%}
option{background:#13293c}
#error{color:#ffdcaa}
dialog{scrollbar-width:thin;scrollbar-color:#84b1c75e transparent}
@media (max-height:650px){
  dialog{inset:auto 14px 14px auto;max-height:calc(100dvh - 28px);width:min(380px,100% - 28px)}
  section{padding:16px}
  nav,#status,#times{margin:10px 0}
  #times{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px 14px}
  #times .row{margin:0;font-size:13px}
  #times>div,#error{grid-column:span 2}
  input{padding:4px;width:calc(100% - 36px)}
  footer{padding-top:10px}
  button,select{padding:5px 8px}
  #apply{margin-top:10px}
}
@media (max-height:455px){
  section{padding:12px 16px}
  header small{display:none}
  #close{line-height:1}
  #times,#status,nav{margin:6px 0}
  #apply{margin-top:8px}
  button,select{padding:4px 8px}
  footer{padding-top:7px}
}
#pages{display:flex;gap:22px;border-bottom:1px solid #bcdeff24;margin:14px 0}
#pages button{background:none;border:none;color:#94afc7;border-radius:0;padding:5px 0 9px}
#pages [aria-selected=true]{color:#a7efff;box-shadow:inset 0 -2px #87dbfa}
#pages button:hover{color:white}
#wavePane{font-size:13px;font-variant-numeric:tabular-nums}
.adjust{display:grid;grid-template-columns:58px 1fr 54px;gap:9px;align-items:center;color:#d4e5f4;min-height:36px}
#wavePane output,#tidePane output{color:#acf0ff;text-align:right;font-variant-numeric:tabular-nums}
input[type=range]{appearance:none;display:block;width:100%;height:24px;padding:0;border:0;margin:0;background:transparent;accent-color:#97ebfe}
input[type=range]::-webkit-slider-runnable-track{height:4px;border-radius:3px;background:linear-gradient(to right,#85d4ef var(--fill),#294860 var(--fill))}
input[type=range]::-webkit-slider-thumb{appearance:none;width:12px;height:12px;margin-top:-4px;border-radius:50%;background:#c9f8ff;box-shadow:0 0 7px #70dcff66}
input[type=range]:hover::-webkit-slider-thumb{background:#fff;box-shadow:0 0 0 4px #a5eaff29}
#scrub{margin:0 0 7px;background:#67c7ed0b;padding:9px 12px;border-radius:10px}
#scrub .row{margin:0}
#scrub button,#helpWave button{border:0;background:transparent;padding:3px 0;font-size:12px;color:#a6e2fc}
#wavePane .adjust:nth-child(5),#wavePane .adjust:nth-child(7){border-top:1px solid #bcdeff1c;margin-top:5px;padding-top:5px}
#helpWave{font-size:12px;margin:6px 0 12px;gap:6px;color:#95b5ce}
#hint{font-size:12px;margin:9px 0;color:#ffdcaa}
body.tuning{background:radial-gradient(ellipse at 38% 50%,#162f46,#081321 80%)}
.tuning canvas{border-radius:8px;box-shadow:0 10px 40px #031022b8}
.tuning dialog{width:350px;inset:50% 16px auto auto;transform:translateY(-50%);max-height:calc(100dvh - 32px)}
.tuning section{padding:18px}
@media (max-height:720px){
  #pages{margin:7px 0 10px}
  .tuning section{padding:10px 16px}
  .tuning header small{display:none}
  .tuning h1{font-size:17px}
  .tuning #close{line-height:1}
  .adjust{min-height:28px}
  #scrub{padding:4px 10px}
  #helpWave{margin:4px 0 7px}
}
@media (max-height:570px){
  [data-world=rinascita] section{padding-block:10px}
  #tidePane{margin:7px 0}
  #tidePane p{margin:3px 0 5px}
  #tidePane .row{margin-top:5px}
  #tidePane button{padding-block:3px}
  .tuning section{padding:7px 14px}
  .tuning #pages{margin:2px 0 6px}
  .tuning #pages button{padding:3px 0 5px}
  .adjust{min-height:25px}
  #wavePane .adjust:nth-child(5),#wavePane .adjust:nth-child(7){margin-top:3px;padding-top:3px}
  .tuning footer{padding-top:6px}
  .tuning #apply{margin-top:6px}
}
@media (max-width:740px){
  .tuning dialog{inset:auto 10px 10px 10px;transform:none;width:auto;max-height:calc(100dvh - min(36dvh,56vw) - 30px)}
}
select{background-color:#17304990;border-color:#96cced3d;font-variant-numeric:tabular-nums}
select:hover,select:focus-visible{background-color:#23435f;border-color:#9ae6ff99}
select:focus-visible{outline:2px solid #9de6ff;outline-offset:2px}
@supports (appearance:base-select){
  select,select::picker(select){appearance:base-select}
  select{display:inline-flex;align-items:center;gap:8px;justify-content:space-between}
  select::picker-icon{content:"";width:6px;height:6px;margin:-3px 4px 0 2px;flex-shrink:0;
    border:solid #a1deef;border-width:0 1.6px 1.6px 0;transform:rotate(45deg)}
  select:open::picker-icon{transform:rotate(225deg);margin-top:3px}
  select::picker(select){margin-block:5px;padding:5px;border:1px solid #8bc7e85c;border-radius:12px;
    color:#e4f6ff;background:#0b1e33fa;box-shadow:0 12px 32px #020e2280;
    min-width:max(anchor-size(width),118px);max-height:min(310px,55dvh);scrollbar-width:thin}
  option{background:transparent;display:flex;align-items:center;gap:10px;padding:8px 10px;
    border-radius:7px;cursor:pointer;font:14px/1.45 "Segoe UI","Microsoft YaHei",sans-serif}
  option::checkmark{order:1;margin-left:auto;color:#99efff}
  option:checked{background:#1b4562;color:#b1f1ff}
  option:hover,option:focus-visible{background:#285474;outline:none}
  #world{gap:13px;font-weight:600}
  #display{max-width:78%}
}
#startupRow{cursor:pointer;font-size:13px;margin-top:12px}
#startup{appearance:none;position:relative;width:33px;height:19px;border-radius:12px;margin:0;
  background:#243c51;border:1px solid #87bfdf55;padding:0}
#startup:before{content:"";position:absolute;inset:2px auto auto 2px;width:13px;height:13px;border-radius:50%;background:#c1d9e7}
#startup:checked{background:#94e6fa}
#startup:checked:before{transform:translateX(14px);background:#0d3451}
#startup:focus-visible{outline:2px solid #acf0ff;outline-offset:3px}
#startupError{color:#ffd2aa;font-size:12px;margin-top:5px}
@media(max-height:625px){
  [data-world=rinascita] section{padding-block:10px}
  [data-world=rinascita] header small,[data-world=rinascita] header br{display:none}
  #pages{margin:4px 0 7px}
  #pages button{padding:3px 0 5px}
  #startupRow,#displayRow,#apply{margin-top:7px}
  #tidePane{margin:6px 0}
  #tidePane p{margin:2px 0 4px}
  #tidePane .row{margin-top:3px}
  #tidePane button{padding-block:2px}
  #tidePane .adjust{min-height:23px}
  #tidePane+footer{padding-top:7px}
}
</style>
`);
document.body.innerHTML=`
<canvas aria-label="动态壁纸。点击画面选择场景，F 全屏，空格暂停。"></canvas>
<img id="fallback" alt="壁纸预览">
<button id="settings" title="环境设置 (S)" aria-label="环境设置">
<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M2 16h20M6 20h12M12 2v3M4 6l2 2M20 6l-2 2M6 16a6 6 0 0 1 12 0"/></svg>
</button>
<dialog aria-labelledby="name">
<section>
<header><div><small id="name">壁纸场景</small>
<div id="scenePicker">
<select id="world" aria-label="壁纸场景"><option value="rinascita">黎娜西塔</option><option value="lahai" selected>拉海洛</option><option value="xuanfang">玄方</option></select>
<button id="worldCycle" type="button" aria-pressed="false">
<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 11V9a4 4 0 0 1 4-4h13m-4-4 4 4-4 4M21 13v2a4 4 0 0 1-4 4H4m4 4-4-4 4-4"/></svg>每日轮换
</button>
</div>
</div><button id="close" aria-label="关闭">×</button></header>
<p id="xuanStatus" hidden></p>
<div id="pages" role="tablist" aria-label="环境设置">
<button id="lightTab" role="tab" aria-selected="true" aria-controls="lightPane">光照时段</button>
<button id="waveTab" role="tab" aria-selected="false" aria-controls="wavePane">网格波浪</button>
</div>
<div id="lightPane" role="tabpanel" aria-labelledby="lightTab">
<nav aria-label="时段">
<button data-mode="dawn">清晨</button><button data-mode="day">白天</button><button data-mode="dusk">黄昏</button><button data-mode="night">夜晚</button>
<button data-mode="firstLight" title="夜晚过渡到清晨的光照" hidden>破晓</button>
<button data-mode="afterglow" title="黄昏过渡到夜晚的光照" hidden>暮蓝</button>
<button data-mode="auto">真实日照时间</button>
<button data-mode="loop">循环播放</button>
</nav>
<div id="status"></div>
<label id="duration" class="row" hidden>每轮时长<select id="minutes">
<option value="1">1 分钟</option><option value="5">5 分钟</option><option value="15">15 分钟</option><option value="30">30 分钟</option><option value="60">1 小时</option><option value="120">2 小时</option>
</select></label>
<div id="times">
<div class="row">时段起点 · UTC+8<button id="reset">恢复默认时间</button></div>
<label class="row">清晨<input type="time" required></label>
<label class="row">白天<input type="time" required></label>
<label class="row">黄昏<input type="time" required></label>
<label class="row">夜晚<input type="time" required></label>
<p id="error" hidden>请按从早到晚的顺序设置，已恢复上次时间。</p>
</div>
</div>
<div id="wavePane" role="tabpanel" aria-labelledby="waveTab" hidden>
<div id="scrub">
<div class="row"><label for="phase">波浪进度</label><output id="clock" for="phase"></output><button id="restart">从头播放</button></div>
<input type="range" min="0" max="10" step=".01" id="phase" aria-label="波浪进度">
</div>
<div id="adjustments"></div>
<div class="row" id="helpWave"><span>自动保存</span><button id="classicWave">旧版慢速</button><button id="restoreWave">实机预设 · 默认</button></div>
<p id="hint" hidden>当前为静态模式。启用 WebGL 2 后可预览波浪。</p>
</div>
<div id="tidePane" role="tabpanel" aria-labelledby="waveTab" hidden>
<div class="row"><strong>天空漩涡</strong><button id="resetVortex">重置转速</button></div>
<label class="adjust">漩涡转速<input id="vortexSpeed" type="range" min="0" max="100" step="1" aria-describedby="vortexHint"><output for="vortexSpeed"></output></label>
<p id="vortexHint"></p>
<div class="row"><strong>湖面潮汐</strong><button id="resetTide">恢复默认</button></div>
<p id="tideHint">暂停后可拖动潮汐进度，观察浪脊与倒影。</p>
<label class="row">浪型<select id="tideStyle"><option value="combined">远岸潮汐 + 两侧白浪</option><option value="farOnly">仅远岸潮汐</option><option value="shore">仅近岸白浪</option></select></label>
<label class="adjust">潮汐周期<input id="tidePeriod" type="range" min="4" max="16" step=".1"><output for="tidePeriod"></output></label>
<label class="adjust">波浪强度<input id="tidePower" type="range" min="0" max="150" step="5"><output for="tidePower"></output></label>
<label class="adjust">潮汐进度<input id="tidePhase" type="range" min="0" max="99.9" step=".1"><output for="tidePhase"></output></label>
</div>
<footer><select id="fps" aria-label="帧率"><option value="24">24 FPS</option><option value="30">30 FPS</option><option value="60">60 FPS</option></select>
<select id="resolution" aria-label="渲染上限" title="渲染像素上限"><option value="1080">上限 1080p</option><option value="1440">上限 1440p</option><option value="2160">上限 4K</option></select>
<button id="pause">暂停动画</button></footer>
<label class="row" id="displayRow" hidden>显示位置<select id="display" aria-label="显示位置"></select></label>
<output id="displaySize" hidden></output>
<label class="row" id="startupRow" hidden>开机自启<input id="startup" type="checkbox" role="switch" aria-label="开机自启" title="登录 Windows 后自动应用壁纸"></label>
<div id="startupError" role="alert" hidden></div>
<button id="apply" hidden>应用到主屏幕</button>
</section>
</dialog>
`;
