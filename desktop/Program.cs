using System;
using System.IO;
using System.Drawing;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

internal sealed class Surface : Form {
    internal readonly WebView2 View = new WebView2();
    readonly bool wallpaper;
    internal Action<string> Received;
    internal Surface(bool wall,bool offscreen) {
        wallpaper=wall;
        Text="拉海洛  ·  动态壁纸";
        BackColor=Color.FromArgb(15,30,54);
        Icon=Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        ShowInTaskbar=!wall && !offscreen;
        StartPosition=wall||offscreen?FormStartPosition.Manual:FormStartPosition.CenterScreen;
        if(wall||offscreen)Location=new Point(-16000,-16000);
        if(wall)FormBorderStyle=FormBorderStyle.None;
        var area=Screen.PrimaryScreen.WorkingArea;
        ClientSize=offscreen?new Size(1280,800):new Size(Math.Min(area.Width-64,Math.Max(1100,area.Width*2/3)),Math.Min(area.Height-100,Math.Max(680,area.Height*2/3)));
        if(!wall)MinimumSize=new Size(460,400);
        View.DefaultBackgroundColor=BackColor;
        View.Dock=DockStyle.Fill;
        View.AllowExternalDrop=false;
        Controls.Add(View);
    }
    protected override bool ShowWithoutActivation {get{return wallpaper||!ShowInTaskbar;}}
    internal async Task LoadScene(CoreWebView2Environment env,string query) {
        string file=Path.Combine(Application.StartupPath,"index.html");
        if(!File.Exists(file))throw new FileNotFoundException("未找到 index.html，请完整解压软件目录。");
        await View.EnsureCoreWebView2Async(env);
        var core=View.CoreWebView2;
        var url=new Uri(file).AbsoluteUri+"?"+query;
        core.Settings.AreDevToolsEnabled=false;
        core.Settings.AreDefaultContextMenusEnabled=false;
        core.Settings.AreBrowserAcceleratorKeysEnabled=false;
        core.Settings.IsZoomControlEnabled=false;
        core.Settings.IsStatusBarEnabled=false;
        core.Settings.AreHostObjectsAllowed=false;
        core.NewWindowRequested+=(s,e)=>e.Handled=true;
        core.NavigationStarting+=(s,e)=>e.Cancel=!String.Equals(e.Uri,url,StringComparison.OrdinalIgnoreCase);
        var loaded=new TaskCompletionSource<bool>();
        core.NavigationCompleted+=(s,e)=>{
            if(!e.IsSuccess)loaded.TrySetException(new IOException("无法打开场景 " + e.WebErrorStatus));
        };
        core.WebMessageReceived+=(s,e)=>{
            var json=e.WebMessageAsJson;
            if(json=="\"ready\""||json=="\"fallback\""){
                loaded.TrySetResult(json=="\"ready\"");
            }else if(Received!=null)Received(json);
        };
        core.Navigate(url);
        if(await Task.WhenAny(loaded.Task,Task.Delay(30000))!=loaded.Task)
            throw new TimeoutException("加载场景超时，请检查 WebView2 和显卡驱动。");
        if(!await loaded.Task)Text+="  ·  静态模式";
    }
    internal void Send(string json){View.CoreWebView2.PostWebMessageAsJson(json);}
}

internal sealed class Wallpaper : ApplicationContext {
    readonly NotifyIcon tray=new NotifyIcon();
    readonly System.Windows.Forms.Timer monitor=new System.Windows.Forms.Timer();
    readonly bool testing,preview;
    Surface editor,wall;
    CoreWebView2Environment env;
    ShellLayer layer;
    Rectangle lastBounds;
    Form mock;
    Panel icons;
    bool exiting,applying;
    string latest;
    internal Wallpaper(string[] args) {
        testing=Array.IndexOf(args,"--self-test")>=0;
        preview=Array.IndexOf(args,"--preview")>=0;
        monitor.Interval=3000;
        monitor.Tick+=(s,e)=>CheckDisplay();
        var boot=new System.Windows.Forms.Timer{Interval=10};
        boot.Tick+=async(s,e)=>{
            boot.Dispose();
            try{
                var profile=testing?Path.Combine(Directory.GetCurrentDirectory(),"test-webview"):
                    Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"WuwaLogin","WebView2");
                env=await CoreWebView2Environment.CreateAsync(null,profile,null);
                await Settings();
                if(testing)await Verify();
            }catch(Exception ex){Error(ex);Quit();}
        };
        boot.Start();
    }
    async Task Settings(){
        if(editor!=null){
            editor.WindowState=FormWindowState.Normal;editor.Activate();
            if(editor.View.CoreWebView2!=null)editor.Send("\"settings\"");
            return;
        }
        var window=editor=new Surface(false,testing);
        window.FormClosed+=(s,e)=>{
            editor=null;
            if(wall==null&&!applying)Quit();
        };
        window.Received=json=>{
            if(json=="\"apply\""){
                if(!preview&&!testing)Apply();
            }else if(json.StartsWith("{")){
                latest=json;
                if(wall!=null&&!applying)wall.Send(json);
            }
        };
        window.Show();
        await window.LoadScene(env,"settings=1"+(preview?"&preview=1":""));
        if(wall!=null)window.Send("\"active\"");
    }
    async void OpenSettings(){
        try{await Settings();}catch(Exception ex){Error(ex);}
    }
    async void Apply(){
        if(applying)return;
        if(wall!=null){editor.Close();return;}
        try{
            applying=true;
            layer=ShellLayer.Locate(true);
            if(layer==null)throw new Exception("未找到桌面背景层。请确认 Windows 资源管理器正在运行。");
            await StartWall();
            if(exiting)return;
            if(tray.ContextMenuStrip==null){
                tray.Icon=Icon.ExtractAssociatedIcon(Application.ExecutablePath);
                tray.Text="拉海洛 · 双击打开壁纸设置";
                var menu=tray.ContextMenuStrip=new ContextMenuStrip();
                menu.Items.Add("预览与设置",null,(s,e)=>OpenSettings());
                menu.Items.Add("停止壁纸",null,(s,e)=>StopWall());
                menu.Items.Add(new ToolStripSeparator());
                menu.Items.Add("退出",null,(s,e)=>Quit());
                tray.DoubleClick+=(s,e)=>OpenSettings();
            }
            tray.Visible=true;
            monitor.Start();
            if(editor!=null)editor.Close();
            tray.ShowBalloonTip(3000,"动态壁纸已应用","双击托盘图标调整时段，右键可以退出。",ToolTipIcon.Info);
        }catch(Exception ex){
            StopWall();Error(ex);
        }finally{applying=false;}
    }
    async Task StartWall(){
        var surface=wall=new Surface(true,testing);
        layer.Attach(surface.Handle);
        surface.Show();
        layer.Place(surface.Handle);
        lastBounds=Screen.PrimaryScreen.Bounds;
        await surface.LoadScene(env,"desktop=1");
        if(latest!=null)surface.Send(latest);
    }
    void CheckDisplay(){
        if(applying||wall==null||exiting)return;
        try{
            if(wall.IsDisposed||!wall.IsHandleCreated||!layer.IsAttached(wall.Handle)){
                StopWall();
            }else if(lastBounds!=Screen.PrimaryScreen.Bounds){
                layer.Place(wall.Handle);
                lastBounds=Screen.PrimaryScreen.Bounds;
            }
        }catch{StopWall();}
    }
    void StopWall(){
        monitor.Stop();
        tray.Visible=false;
        if(wall!=null){wall.Dispose();wall=null;}
        if(!exiting){
            if(editor!=null)editor.Send("\"inactive\"");
            else OpenSettings();
        }
    }
    void Quit(){
        if(exiting)return;
        exiting=true;
        StopWall();
        if(editor!=null)editor.Dispose();
        if(mock!=null)mock.Dispose();
        tray.Dispose();
        monitor.Dispose();
        ExitThread();
    }
    void Error(Exception ex){
        Environment.ExitCode=1;
        if(testing)File.WriteAllText("self-test.log",ex.ToString());
        else MessageBox.Show(ex.Message+(env==null?"\n请确认已安装 Microsoft Edge WebView2 运行时。":""),"拉海洛",MessageBoxButtons.OK,MessageBoxIcon.Warning);
    }
    async Task Verify(){
        // Off-screen fake shell with an icon sibling. No shell messages or desktop changes.
        mock=new Form{StartPosition=FormStartPosition.Manual,Location=new Point(-16000,-16000),
                      ShowInTaskbar=false,ClientSize=new Size(800,450)};
        mock.Controls.Add(icons=new Panel{Size=new Size(1,1)});
        mock.Show();
        layer=new ShellLayer(mock.Handle,icons.Handle,true);
        await StartWall();
        var ui=editor.View.CoreWebView2;
        var bg=wall.View.CoreWebView2;
        await ui.ExecuteScriptAsync("document.querySelector('[data-mode=auto]').click();document.querySelector('#reset').click()");
        if(await ui.ExecuteScriptAsync("document.querySelector('dialog').open")!="true")
            throw new Exception("Missing preferences");
        using(var file=File.Create("settings.png"))
            await ui.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,file);
        foreach(string name in new[]{"night","dusk","day","dawn","auto","loop"}){
            await ui.ExecuteScriptAsync("document.querySelector('[data-mode="+name+"]').click()");
            await Task.Delay(250);
            var result=await bg.ExecuteScriptAsync("document.querySelector('[aria-pressed=true]').dataset.mode");
            if(result!="\""+name+"\"")throw new Exception("Settings relay failed "+name+" "+result);
        }
        await ui.ExecuteScriptAsync("document.querySelector('#waveTab').click();document.querySelector('#restoreWave').click();");
        await ui.ExecuteScriptAsync("const seek=document.querySelector('#phase');seek.value=4.5;seek.dispatchEvent(new Event('input'))");
        await Task.Delay(350);
        using(var file=File.Create("wave-settings.png"))
            await ui.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,file);
        await ui.ExecuteScriptAsync("const slider=document.querySelector('#wave-coverage');slider.value=37;slider.dispatchEvent(new Event('input'))");
        await Task.Delay(300);
        const string changed="document.querySelector('#wave-coverage').valueAsNumber===37";
        if(await bg.ExecuteScriptAsync(changed)!="true")throw new Exception("Wave update not delivered");
        editor.Close();
        await Settings();
        if(await editor.View.CoreWebView2.ExecuteScriptAsync(changed)!="true")throw new Exception("Wave setting lost");
        if(await editor.View.CoreWebView2.ExecuteScriptAsync("document.querySelector('[aria-pressed=true]').dataset.mode")!="\"loop\"")
            throw new Exception("Preferences did not persist");
        if(!layer.IsAttached(wall.Handle)||await bg.ExecuteScriptAsync("document.querySelector('#fallback').hidden && !document.hidden && document.body.classList.contains('wallpaper')")!="true")
            throw new Exception("WebGL wallpaper did not start");
        await bg.ExecuteScriptAsync("window.testFrames=0;requestAnimationFrame(function check(){if(++window.testFrames<3)requestAnimationFrame(check)})");
        await Task.Delay(1200);
        if(await bg.ExecuteScriptAsync("window.testFrames")!="3")throw new Exception("Animation stalled in child window");
        using(var file=File.Create("wall.png"))
            await bg.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,file);
        File.WriteAllText("self-test.log","PASS WebView2 "+env.BrowserVersionString+" / mock host / wave sliders / 6 modes / live shell (read only) "+(ShellLayer.Locate(false)==null?"not raised":"found"));
        Quit();
    }
    [STAThread] static void Main(string[] args){
        ShellLayer.SetProcessDpiAwarenessContext(new IntPtr(-4));
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        bool single;
        using(var mutex=new Mutex(true,Array.IndexOf(args,"--self-test")>=0?"Local\\WuwaLogin.Test":"Local\\WuwaLogin.Desktop",out single)){
            if(single)Application.Run(new Wallpaper(args));
            else MessageBox.Show("软件已在运行，请双击系统托盘中的星环图标。","拉海洛");
        }
    }
}
