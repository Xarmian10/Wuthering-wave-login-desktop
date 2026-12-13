const fs=require('fs'),path=require('path'),cp=require('child_process');
const html=fs.readFileSync('../outputs/Starfall.html','utf8');
if(/(?:src|href)=["']https?:/i.test(html)||html.includes('CLOSE_VIEW')||html.includes('/* APP */'))throw Error('Incomplete bundle');
const tests=`<script>
const log=[],keys=code=>dispatchEvent(new KeyboardEvent('keydown',{code}));
let f,elapsed=100;
window.requestAnimationFrame=cb=>{f=cb;return 1};
window.onerror=m=>{document.title='error '+m};
console.error=(...s)=>{document.title='error '+s.join(' ')};
function doTest(){
  if(!f)return setTimeout(doTest,50);
  const c=document.querySelector('canvas'),gl=c.getContext('webgl2');
  const tick=()=>{elapsed+=50;f(elapsed)};
  const hash=()=>{let p=new Uint8Array(4*gl.drawingBufferWidth*gl.drawingBufferHeight);gl.readPixels(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight,gl.RGBA,gl.UNSIGNED_BYTE,p);let h=1;for(let i=0;i<p.length;i+=40)h=(Math.imul(h,31)+p[i])|0;return h};
  const click=()=>dispatchEvent(new PointerEvent('pointerdown',{button:0,isPrimary:true,clientX:24,clientY:innerHeight*.86}));
  if(!document.getElementById('fallback').hidden)throw Error('No WebGL');
  tick();log.push(hash());click();
  for(let i=0;i<88;i++){tick();if(i===43||i===87)log.push(hash())}
  keys('Space');tick();tick();keys('Space');click();tick();log.push(hash());
  dispatchEvent(new WheelEvent('wheel',{deltaY:-520}));tick();log.push(hash());keys('KeyR');tick();log.push(hash());
  if(new Set(log).size!==6 || gl.getError())throw Error('Bad frames '+log);
  document.title='PASS '+log;
}
setTimeout(doTest,50);
</script>`;
fs.writeFileSync('offline-test.html',html.replace('<body>','<body>'+tests));
let out=cp.spawnSync('C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless','--disable-background-networking','--enable-unsafe-swiftshader','--user-data-dir='+path.resolve('qa-profile'),'--window-size=660,490','--dump-dom','--virtual-time-budget=6500',require('url').pathToFileURL(path.resolve('offline-test.html')).href],{encoding:'utf8',windowsHide:true,maxBuffer:16000000,timeout:60000});
console.log(out.status,out.stdout?.match(/<title>(.*?)<\/title>/s)?.[1]?.slice(0,480),out.stderr?.slice(-470));


