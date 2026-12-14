using System;
using System.IO;
using System.Reflection;
using System.Text;
using System.Threading.Tasks;
using Microsoft.Web.WebView2.Core;

// A stable origin keeps settings across releases and installation directories.
// All requests are resolved against the assembly, including offline fallback images.
internal static class SceneHost {
    internal const string Origin="https://wuwalogin.invalid/";
    static readonly byte[] Shell=Encoding.UTF8.GetBytes(
        "<!doctype html><html lang='zh-CN'><head><meta charset='utf-8'>"+
        "<meta name='viewport' content='width=device-width,initial-scale=1,viewport-fit=cover'>"+
        "</head><body><script src='/app.js'></script></body></html>");
    static readonly Assembly Package=typeof(SceneHost).Assembly;

    internal static void Register(CoreWebView2 core,CoreWebView2Environment env){
        core.AddWebResourceRequestedFilter("*",CoreWebView2WebResourceContext.All);
        core.WebResourceRequested+=(s,e)=>{
            var url=new Uri(e.Request.Uri);
            var key=url.AbsolutePath.TrimStart('/');
            Stream data=null;
            string type="application/octet-stream";
            if(url.GetLeftPart(UriPartial.Authority)+"/"==Origin){
                if(key==""){
                    data=new MemoryStream(Shell,false);
                    type="text/html; charset=utf-8";
                }else{
                    data=Package.GetManifestResourceStream(key);
                    switch(Path.GetExtension(key)){
                        case ".js": type="text/javascript; charset=utf-8";break;
                        case ".jpg": type="image/jpeg";break;
                        case ".png": type="image/png";break;
                        case ".glb": type="model/gltf-binary";break;
                    }
                }
            }
            e.Response=env.CreateWebResourceResponse(data,data==null?404:200,data==null?"Not found":"OK",
                "Content-Type: "+type+"\r\nCache-Control: no-store\r\n"+
                "Content-Security-Policy: default-src 'self'; style-src 'unsafe-inline'; img-src 'self' blob: data:; object-src 'none'");
        };
    }

    // Read only this app's settings from the original file origin. The bundled
    // plain text license gives WebView2 that origin without shipping a legacy page.
    internal static async Task ImportPreferences(CoreWebView2 core){
        string file=Path.Combine(System.Windows.Forms.Application.StartupPath,"LICENSES.txt");
        if(!File.Exists(file))return;
        var loaded=new TaskCompletionSource<bool>(TaskCreationOptions.RunContinuationsAsynchronously);
        EventHandler<CoreWebView2NavigationCompletedEventArgs> finished=(s,e)=>loaded.TrySetResult(e.IsSuccess);
        core.NavigationCompleted+=finished;
        try{
            core.Navigate(new Uri(file).AbsoluteUri);
            if(await Task.WhenAny(loaded.Task,Task.Delay(2500))!=loaded.Task||!loaded.Task.Result)return;
            string values=await core.ExecuteScriptAsync(
                "['lahai-ro.v1','lahai-ro.v1.pause','lahai-ro.v1.display'].map(k=>[k,localStorage.getItem(k)])");
            if(values=="null")return;
            await core.AddScriptToExecuteOnDocumentCreatedAsync(
                "if(location.origin+'/'==='"+Origin+"' && localStorage.getItem('lahai-ro.v1')===null){"+
                "for(const [k,v] of "+values+")if(v!==null)localStorage.setItem(k,v);}");
        }finally{core.NavigationCompleted-=finished;}
    }
}
