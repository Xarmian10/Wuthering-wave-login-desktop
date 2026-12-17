import {build} from 'esbuild';
import {writeFileSync} from 'node:fs';
const result=await build({entryPoints:['native/panel.js'],bundle:true,write:false,charset:'utf8',format:'iife'});
const document='<!doctype html><html lang="zh-CN"><meta charset="utf-8"><body><script>'+
    'window.onerror=(m,s,l)=>chrome.webview.postMessage("error "+l+" "+m);'+
    result.outputFiles[0].text+'</script></body></html>';
writeFileSync('.cache/v2/panel.html',document,'utf16le');
