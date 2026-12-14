// The budget is per monitor. The host supplies physical pixel bounds,
// independent of WebView2 zoom and the DPI of the settings window.
export function renderSize(width,height,limit){
  const scale=Math.min(1,Math.sqrt((limit*limit*16/9)/(width*height)));
  return [width,height].map(n=>Math.max(1,Math.round(n*scale)));
}

export function monitorPicker(bridge,key,enabled){
  const select=document.querySelector('#display'),apply=document.querySelector('#apply');
  const output=document.querySelector('#displaySize');
  const startup=document.querySelector('#startup'),error=document.querySelector('#startupError');
  startup.onchange=()=>{
    startup.disabled=true;
    bridge.postMessage('startup:'+(startup.checked?select.value:'off'));
  };
  let active='',screens=[],limit=2160;
  let saved='';
  try{saved=localStorage.getItem(key+'.display')||'';}catch{}
  function refresh(){
    if(!enabled||!screens.length)return;
    const id=select.value;
    const group=screens.filter(s=>id==='all'||s.id===id);
    apply.textContent=id===active?'已应用 · 收起至托盘':
      id==='all'?'应用到全部屏幕':'应用到屏幕 '+id;
    const live=group.every(s=>s.pixels && s.limit===limit);
    const sizes=group.map(s=>{
      const size=live?s.pixels:renderSize(s.width,s.height,limit).join(' × ');
      return (group.length>1?s.id+' · ':'')+size;
    });
    output.textContent=(live?'正在渲染　':'预计渲染　')+sizes.join('　');
  }
  select.onchange=refresh;
  apply.hidden=!enabled;
  apply.onclick=()=>{
    if(screens.length){
      try{localStorage.setItem(key+'.display',select.value);}catch{}
      bridge.postMessage('apply:'+select.value);
    }else bridge.postMessage('apply');
  };
  return {
    resolution(value){limit=value;refresh();},
    receive(data){
      if(!enabled)return;
      if(typeof data.startup==='boolean'){
        document.querySelector('#startupRow').hidden=false;
        startup.checked=data.startup;
        startup.disabled=Boolean(data.startupUnavailable);
        error.hidden=!data.startupError;
        error.textContent=data.startupError||'';
      }
      const previous=select.value;
      active=data.active;
      screens=data.displays;
      const available=id=>id==='all'||screens.some(s=>s.id===id);
      if(active)saved=active;
      const options=screens.map(s=>new Option(
        '屏幕 '+s.id+(s.primary?'（主屏）':'')+' · '+s.width+' × '+s.height,s.id));
      options.push(new Option('全部屏幕（'+screens.length+'）','all'));
      select.replaceChildren(...options);
      select.value=[previous,active,saved].find(available)||screens.find(s=>s.primary)?.id||screens[0]?.id;
      document.querySelector('#displayRow').hidden=false;
      output.hidden=false;
      refresh();
    }
  };
}
