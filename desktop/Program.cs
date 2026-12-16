using System;
using System.IO;
using System.Collections.Generic;
using System.Linq;
using System.Web.Script.Serialization;
using System.Drawing;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
using Microsoft.Win32;
[assembly: System.Reflection.AssemblyVersion("1.4.9.0")]
[assembly: System.Reflection.AssemblyFileVersion("1.4.9.0")]

internal sealed class Surface : Form {
    internal readonly WebView2 View = new WebView2();
    readonly bool wallpaper;
    internal Action<string> Received;
    internal string Pixels;
    internal int Limit;
    internal Surface(bool wall,bool offscreen) {
        wallpaper=wall;
        Text="鸣潮  ·  动态壁纸";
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
    bool covered;
    internal void SetCovered(bool value){
        if(value==covered)return;
        Send(value?"{\"covered\":true}":"{\"covered\":false}");
        covered=value;
    }
    internal async Task LoadScene(CoreWebView2Environment env,string query,bool import){
        await View.EnsureCoreWebView2Async(env);
        var core=View.CoreWebView2;
        var url=SceneHost.Origin+"?"+query;
        core.Settings.AreDevToolsEnabled=false;
        core.Settings.AreDefaultContextMenusEnabled=false;
        core.Settings.AreBrowserAcceleratorKeysEnabled=false;
        core.Settings.IsZoomControlEnabled=false;
        core.Settings.IsStatusBarEnabled=false;
        core.Settings.AreHostObjectsAllowed=false;
        core.NewWindowRequested+=(s,e)=>e.Handled=true;
        if(import){
            View.Visible=false;
            try{await SceneHost.ImportPreferences(core);}
            finally{View.Visible=true;}
        }
        SceneHost.Register(core,env);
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
    readonly System.Windows.Forms.Timer visibilityTimer=new System.Windows.Forms.Timer{Interval=250};
    DesktopVisibility visibility;
    bool initialView=true;
    async Task OpenScene(Surface surface,string query){
        await surface.LoadScene(env,query,initialView);
        initialView=false;
    }
    void RefreshVisibility(){
        if(exiting||visibility==null)return;
        bool sleep=visibility.Asleep;
        if(editorReady&&editor!=null)editor.SetCovered(sleep);
        if(walls.Count==0)return;
        var windows=sleep?null:DesktopVisibility.Windows();
        foreach(var wall in walls.Values){
            if(wall.IsDisposed||!wall.IsHandleCreated)continue;
            wall.SetCovered(sleep||DesktopVisibility.Covered(Screen.FromHandle(wall.Handle).WorkingArea,windows));
        }
    }
    Surface editor;
    CoreWebView2Environment env;
    ShellLayer layer;
    Form mock;
    Panel icons;
    bool exiting,applying;
    string latest;
    const string RunKey=@"Software\Microsoft\Windows\CurrentVersion\Run";
    const string RunName="WuwaLoginDesktop";
    readonly string loginCommand="\""+Application.ExecutablePath+"\" --autostart ";
    string testCommand,startupError;
    bool startupUnavailable;
    string StartupTarget(){
        string value=testCommand;
        if(!testing){
            using(var key=Registry.CurrentUser.OpenSubKey(RunKey))
                value=key==null?null:key.GetValue(RunName) as string;
        }
        return value!=null && value.StartsWith(loginCommand,StringComparison.OrdinalIgnoreCase)
            ?value.Substring(loginCommand.Length):"";
    }
    void SetStartup(string target){
        if(preview)return;
        try{
            if(target!="off" && target!="all" && !Displays().Any(s=>s.Id==target))
                throw new InvalidOperationException("请先选择已连接的屏幕。");
            string value=target=="off"?null:loginCommand+target;
            if(value!=null && value.Length>260)throw new InvalidOperationException("路径过长，请将壁纸文件夹移到更短的路径。");
            if(testing)testCommand=value;
            else using(var key=Registry.CurrentUser.CreateSubKey(RunKey)){
                if(value!=null)key.SetValue(RunName,value,RegistryValueKind.String);
                else if(StartupTarget()!="")key.DeleteValue(RunName,false);
            }
            startupError=null;
        }catch(Exception ex){startupError="自启设置失败，请重试。"+ex.Message;}
        Publish();
    }
    async Task<bool> LaunchDesktop(string target){
        // Explorer and external displays can arrive after the login process.
        for(int i=0;i<12 && !exiting;i++){
            var screens=Displays();
            if(screens.Any(s=>target=="all"||s.Id==target)){
                if(!testing)layer=ShellLayer.Locate(i==0||i==5||i==11);
                if(layer!=null){
                    await Arrange(target,screens);
                    if(!testing){EnableTray();monitor.Start();}
                    return true;
                }
            }
            if(testing)break;
            await Task.Delay(1500);
        }
        startupError="登录时未找到目标屏幕或桌面，请重新选择并应用。";
        return false;
    }
    internal Wallpaper(string[] args) {
        testing=Array.IndexOf(args,"--self-test")>=0;
        preview=Array.IndexOf(args,"--preview")>=0;
        if(!testing){
            visibility=new DesktopVisibility(RefreshVisibility);
            visibilityTimer.Tick+=(s,e)=>RefreshVisibility();
        }
        monitor.Interval=3000;
        monitor.Tick+=(s,e)=>CheckDisplay();
        var boot=new System.Windows.Forms.Timer{Interval=10};
        boot.Tick+=async(s,e)=>{
            boot.Dispose();
            try{
                var profile=testing?Path.Combine(Directory.GetCurrentDirectory(),"test-webview"):
                    Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"WuwaLogin","WebView2");
                env=await CoreWebView2Environment.CreateAsync(null,profile,null);
                if(testing){
                    CreateTestDesktop();
                    SetStartup("2");
                    if(!await LaunchDesktop(StartupTarget())||editor!=null||active!="2")throw new Exception("Login restore failed");
                }else if(!preview && args.Length==2 && args[0]=="--autostart"){
                    try{if(await LaunchDesktop(args[1]))return;}
                    catch(Exception ex){startupError="自动应用失败。"+ex.Message;}
                }
                await Settings();
                if(testing)await Verify();
            }catch(Exception ex){Error(ex);Quit();}
        };
        boot.Start();
    }
    sealed class Output {
        internal readonly string Id;
        internal readonly Rectangle Bounds;
        internal readonly bool Primary;
        internal Output(string id,Rectangle bounds,bool primary){
            Id=id; Bounds=bounds; Primary=primary;
        }
    }
    readonly JavaScriptSerializer json=new JavaScriptSerializer();
    readonly Dictionary<string,Surface> walls=new Dictionary<string,Surface>();
    Output[] simulated;
    string active="",layout="";
    bool editorReady;
    Output[] Displays(){
        if(testing)return simulated;
        return Screen.AllScreens.Select(s=>new Output(
            s.DeviceName.Substring(s.DeviceName.LastIndexOf("DISPLAY",StringComparison.OrdinalIgnoreCase)+7),
            s.Bounds,s.Primary)).OrderBy(s=>s.Id.Length).ThenBy(s=>s.Id).ToArray();
    }
    void Publish(){
        if(!editorReady||editor==null||exiting)return;
        var screens=Displays().Select(s=>{
            Surface current;
            walls.TryGetValue(s.Id,out current);
            return new {id=s.Id,width=s.Bounds.Width,height=s.Bounds.Height,primary=s.Primary,
                pixels=current==null?null:current.Pixels,limit=current==null?0:current.Limit};
        }).ToArray();
        string login="";
        try{login=StartupTarget();startupUnavailable=false;}
        catch(Exception ex){startupUnavailable=true;startupError="无法读取开机自启设置。"+ex.Message;}
        editor.Send(json.Serialize(new {displays=screens,active=active,startup=login!="",
            startupUnavailable=startupUnavailable,startupError=startupError}));
    }
    async Task Settings(){
        if(editor!=null){
            editor.WindowState=FormWindowState.Normal;editor.Activate();
            if(editorReady){Publish();editor.Send("\"settings\"");}
            return;
        }
        var window=editor=new Surface(false,testing);
        window.FormClosed+=(s,e)=>{
            editorReady=false;editor=null;
            if(active==""&&!applying)Quit();
        };
        window.Received=message=>{
            if(message.StartsWith("\"startup:")){
                SetStartup(json.Deserialize<string>(message).Substring(8));
            }else if(message.StartsWith("\"apply:")){
                if(!preview)Apply(json.Deserialize<string>(message).Substring(6));
            }else if(message.StartsWith("{")){
                latest=message;
                foreach(var wall in walls.Values)wall.Send(message);
            }
        };
        window.Show();
        await OpenScene(window,"settings=1"+(preview?"&preview=1":""));
        if(window!=editor)return;
        editorReady=true;
        RefreshVisibility();
        Publish();
        if(!testing)monitor.Start();
    }
    async void OpenSettings(){
        try{await Settings();}catch(Exception ex){Error(ex);}
    }
    void EnableTray(){
        if(tray.ContextMenuStrip==null){
            tray.Icon=Icon.ExtractAssociatedIcon(Application.ExecutablePath);
            tray.Text="鸣潮 · 双击打开壁纸设置";
            var menu=tray.ContextMenuStrip=new ContextMenuStrip();
            menu.Items.Add("预览与设置",null,(s,e)=>OpenSettings());
            menu.Items.Add("停止壁纸",null,(s,e)=>StopWall());
            menu.Items.Add(new ToolStripSeparator());
            menu.Items.Add("退出",null,(s,e)=>Quit());
            tray.DoubleClick+=(s,e)=>OpenSettings();
        }
        tray.Visible=true;
    }
    async void Apply(string target){
        if(applying||exiting)return;
        try{
            applying=true;
            if(!testing&&active=="")layer=ShellLayer.Locate(true);
            if(layer==null)throw new Exception("未找到桌面背景层。请确认 Windows 资源管理器正在运行。");
            await Arrange(target,Displays());
            if(!startupUnavailable && StartupTarget()!=""){
                SetStartup(target);
                if(startupError!=null)return;
            }
            if(exiting||testing)return;
            EnableTray();
            if(editor!=null)editor.Close();
        }catch(Exception ex){
            if(!exiting){Publish();Error(ex);}
        }finally{
            applying=false;
            if(!exiting&&active==""&&editor==null)OpenSettings();
        }
    }
    static string LayoutKey(Output[] screens){
        return String.Join("|",screens.Select(s=>s.Id+s.Bounds.ToString()+s.Primary));
    }
    async Task<Surface> CreateWall(Output screen){
        var surface=new Surface(true,testing);
        var bounds=screen.Bounds;
        try{
            surface.Received=message=>{
                if(!message.StartsWith("{"))return;
                var data=json.Deserialize<Dictionary<string,object>>(message);
                if(data.ContainsKey("pixels")){
                    surface.Pixels=(string)data["pixels"];
                    surface.Limit=(int)data["limit"];
                    Publish();
                }
            };
            layer.Attach(surface.Handle,bounds);
            surface.Show();
            layer.Place(surface.Handle,bounds);
            await OpenScene(surface,"desktop=1&width="+bounds.Width+"&height="+bounds.Height);
            return surface;
        }catch{surface.Dispose();throw;}
    }
    // Keep an existing renderer on each retained monitor. Open missing ones
    // before retiring others so a failed move keeps the original wallpaper.
    async Task Arrange(string target,Output[] screens){
        var wanted=screens.Where(s=>target=="all"||s.Id==target).ToArray();
        if(wanted.Length==0)throw new InvalidOperationException("所选显示器已断开，请重新选择。");
        var added=new Dictionary<string,Surface>();
        try{
            foreach(var screen in wanted){
                if(walls.ContainsKey(screen.Id))continue;
                added.Add(screen.Id,await CreateWall(screen));
                if(exiting)return;
            }
            foreach(var screen in wanted){
                Surface surface;
                var b=screen.Bounds;
                if(walls.TryGetValue(screen.Id,out surface)){
                    layer.Place(surface.Handle,b);
                    surface.Send(json.Serialize(new {viewport=new[]{b.Width,b.Height}}));
                }
            }
            foreach(var pair in added){
                if(latest!=null)pair.Value.Send(latest);
            }
            foreach(var id in walls.Keys.Except(wanted.Select(s=>s.Id)).ToList()){
                walls[id].Dispose();
                walls.Remove(id);
            }
            foreach(var pair in added)walls.Add(pair.Key,pair.Value);
            added.Clear();
            active=target;
            layout=LayoutKey(screens);
            if(!testing){RefreshVisibility();visibilityTimer.Start();}
            Publish();
        }finally{
            foreach(var surface in added.Values)surface.Dispose();
        }
    }
    async void CheckDisplay(){
        if(applying||exiting)return;
        try{
            var screens=Displays();
            if(walls.Values.Any(w=>w.IsDisposed||!w.IsHandleCreated||!layer.IsAttached(w.Handle))){
                StopWall();return;
            }
            if(layout==LayoutKey(screens))return;
            if(active==""){layout=LayoutKey(screens);Publish();return;}
            if(active!="all"&&!screens.Any(s=>s.Id==active)){
                StopWall();return;
            }
            applying=true;
            await Arrange(active,screens);
        }catch(Exception ex){applying=false;if(!exiting){StopWall();Error(ex);}}
        finally{applying=false;}
    }
    void StopWall(){
        if(applying&&!exiting)return;
        visibilityTimer.Stop();
        tray.Visible=false;
        active="";
        foreach(var wall in walls.Values)wall.Dispose();
        walls.Clear();
        if(!exiting){
            if(editor!=null)Publish();
            else OpenSettings();
        }
    }
    void Quit(){
        if(exiting)return;
        exiting=true;
        monitor.Stop();
        StopWall();
        if(editor!=null)editor.Dispose();
        if(mock!=null)mock.Dispose();
        tray.Dispose();
        monitor.Dispose();
        visibilityTimer.Dispose();
        if(visibility!=null)visibility.Dispose();
        ExitThread();
    }
    void Error(Exception ex){
        Environment.ExitCode=1;
        if(testing)File.WriteAllText("self-test.log",ex.ToString());
        else MessageBox.Show(ex.Message+(env==null?"\n请确认已安装 Microsoft Edge WebView2 运行时。":""),"鸣潮",MessageBoxButtons.OK,MessageBoxIcon.Warning);
    }
    void CreateTestDesktop(){
        // Simulate a non-primary display to the left of the primary.
        mock=new Form{StartPosition=FormStartPosition.Manual,Location=new Point(-16000,-16000),
                      ShowInTaskbar=false,ClientSize=new Size(5120,1600),FormBorderStyle=FormBorderStyle.None};
        mock.Controls.Add(icons=new Panel{Size=new Size(1,1)});
        mock.Show();
        layer=new ShellLayer(mock.Handle,icons.Handle);
        var origin=mock.PointToScreen(Point.Empty);
        simulated=new[]{
            new Output("1",new Rectangle(origin,new Size(2560,1600)),false),
            new Output("2",new Rectangle(origin.X+2560,origin.Y,2560,1440),true)
        };
    }
    async Task Pick(string target,int count){
        var ui=editor.View.CoreWebView2;
        await ui.ExecuteScriptAsync("var picker=document.querySelector('#display');picker.value='"+target+"';picker.dispatchEvent(new Event('change'));document.querySelector('#apply').click()");
        for(int i=0;i<350&&active!=target&&!exiting;i++)await Task.Delay(100);
        if(active!=target||walls.Count!=count)throw new Exception("Display switch failed "+target);
        foreach(var screen in simulated){
            if(!walls.ContainsKey(screen.Id))continue;
            var surface=walls[screen.Id];
            var r=screen.Bounds;
            if(!layer.IsAttached(surface.Handle)||surface.PointToScreen(Point.Empty)!=r.Location||surface.ClientSize!=r.Size)
                throw new Exception("Incorrect placement "+screen.Id+" "+surface.PointToScreen(Point.Empty)+" "+surface.ClientSize+" expected "+r);
            var dimensions=await surface.View.CoreWebView2.ExecuteScriptAsync("document.querySelector('canvas').width+'x'+document.querySelector('canvas').height");
            if(dimensions!="\""+r.Width+"x"+r.Height+"\"")throw new Exception("Render size "+dimensions);
        }
    }
    // Each WebView applies its budget independently after the editor relays the change.
    async Task ExpectBudget(int limit){
        for(int i=0;i<200 && walls.Values.Any(w=>w.Limit!=limit);i++)await Task.Delay(50);
        foreach(var screen in simulated){
            var surface=walls[screen.Id];
            var expected=limit==1080?(screen.Primary?"1920 × 1080":"1821 × 1138"):
                screen.Bounds.Width+" × "+screen.Bounds.Height;
            var canvas=await surface.View.CoreWebView2.ExecuteScriptAsync("document.querySelector('canvas').width+' × '+document.querySelector('canvas').height");
            if(surface.Limit!=limit||surface.Pixels!=expected||canvas!=json.Serialize(expected))
                throw new Exception("Screen "+screen.Id+" expected "+limit+" / "+expected+" got "+surface.Limit+" / "+surface.Pixels+" canvas "+canvas);
        }
    }
    async Task VerifyVisibility(){
        var area=new Rectangle(-2560,0,2560,1600);
        var windows=new List<Rectangle>{new Rectangle(-2560,0,1280,1600),new Rectangle(-1280,0,1280,1599)};
        if(DesktopVisibility.Covered(area,windows))throw new Exception("One pixel of visible desktop");
        windows.Add(new Rectangle(-1280,1599,1280,1));
        if(!DesktopVisibility.Covered(area,windows)||DesktopVisibility.Covered(new Rectangle(0,0,2560,1440),windows))
            throw new Exception("Independent display occlusion");
        var first=walls["1"];
        var second=walls["2"];
        const string install="window.draws=0;var gl=document.querySelector('canvas').getContext('webgl2');"+
            "var original=gl.drawElements.bind(gl);gl.drawElements=(...a)=>{draws++;original(...a)}";
        await first.View.CoreWebView2.ExecuteScriptAsync(install);
        await second.View.CoreWebView2.ExecuteScriptAsync(install);
        first.SetCovered(true);
        await Task.Delay(300);
        await first.View.CoreWebView2.ExecuteScriptAsync("draws=0");
        await second.View.CoreWebView2.ExecuteScriptAsync("draws=0");
        await Task.Delay(650);
        if(await first.View.CoreWebView2.ExecuteScriptAsync("draws")!="0"||
           await second.View.CoreWebView2.ExecuteScriptAsync("draws>0")!="true")throw new Exception("Per-screen sleep failed");
        first.SetCovered(false);
        await Task.Delay(650);
        if(await first.View.CoreWebView2.ExecuteScriptAsync("draws>0")!="true")throw new Exception("Resume failed");
    }
    async Task VerifyContextRestore(CoreWebView2 core){
        // The CPU copies of the atlas, detail and vortex have been released.
        await core.ExecuteScriptAsync("window.lose=gl.getExtension('WEBGL_lose_context');lose.loseContext()");
        const string fallback="gl.isContextLost()&&document.querySelectorAll('.still').length>0";
        for(int i=0;i<40&&await core.ExecuteScriptAsync(fallback)!="true";i++)await Task.Delay(100);
        if(await core.ExecuteScriptAsync(fallback)!="true")throw new Exception("Missing fallback on WebGL context loss");
        await core.ExecuteScriptAsync("draws=0;lose.restoreContext()");
        const string live="!gl.isContextLost()&&draws>0&&document.querySelectorAll('.still').length===0";
        for(int i=0;i<100&&await core.ExecuteScriptAsync(live)!="true";i++)await Task.Delay(100);
        if(await core.ExecuteScriptAsync(live+"&&gl.getError()===0")!="true")
            throw new Exception("WebGL texture restore failed");
    }
    async Task VerifyDailyRotation(CoreWebView2 ui){
        const string enabled="document.querySelector('#worldCycle').getAttribute('aria-pressed')==='true'";
        await ui.ExecuteScriptAsync("if(!("+enabled+"))document.querySelector('#worldCycle').click()");
        foreach(var surface in walls.Values){
            var core=surface.View.CoreWebView2;
            for(int i=0;i<40&&await core.ExecuteScriptAsync(enabled)!="true";i++)await Task.Delay(50);
            if(await core.ExecuteScriptAsync(enabled)!="true")throw new Exception("Daily rotation relay failed");
        }
        // Advance just the wallpaper views. One screen sleeps across the date change.
        walls["1"].SetCovered(true);
        foreach(var surface in walls.Values){
            await surface.View.CoreWebView2.ExecuteScriptAsync(
                "window.realNow=Date.now;Date.now=()=>realNow()+86400000;document.dispatchEvent(new Event('visibilitychange'))");
        }
        walls["1"].SetCovered(false);
        foreach(var surface in walls.Values){
            var core=surface.View.CoreWebView2;
            for(int i=0;i<40&&await core.ExecuteScriptAsync("document.body.dataset.world")!="\"xuanfang\"";i++)await Task.Delay(50);
            if(await core.ExecuteScriptAsync("document.body.dataset.world")!="\"xuanfang\"")
                throw new Exception("Daily rotation on wake failed");
            await core.ExecuteScriptAsync("Date.now=realNow;document.dispatchEvent(new Event('visibilitychange'))");
        }
    }
    async Task Verify(){
        var ui=editor.View.CoreWebView2;
        if(await ui.ExecuteScriptAsync("document.querySelector('#display').options.length")!="3")
            throw new Exception("Display list missing");
        await ui.ExecuteScriptAsync("var budget=document.querySelector('#resolution');budget.value='2160';budget.dispatchEvent(new Event('change'))");
        await Pick("2",1);
        await Pick("1",1);
        await Pick("all",2);
        if(StartupTarget()!="all")throw new Exception("Login target not updated");
        await ui.ExecuteScriptAsync("document.querySelector('#startup').click()");
        for(int i=0;i<60&&StartupTarget()!="";i++)await Task.Delay(50);
        if(StartupTarget()!="")throw new Exception("Disable login launch failed");
        await ui.ExecuteScriptAsync("document.querySelector('#startup').click()");
        for(int i=0;i<60&&StartupTarget()!="all";i++)await Task.Delay(50);
        if(StartupTarget()!="all")throw new Exception("Enable login launch failed");
        await ui.ExecuteScriptAsync("budget.value='1080';budget.dispatchEvent(new Event('change'))");
        await ExpectBudget(1080);
        await ui.ExecuteScriptAsync("budget.value='2160';budget.dispatchEvent(new Event('change'))");
        await ExpectBudget(2160);
        await VerifyVisibility();
        var wall=walls["2"];
        var bg=wall.View.CoreWebView2;
        // Topology changes reuse the remaining surface, and add another on reconnect.
        var both=simulated;
        simulated=new[]{both[1]};
        await Arrange("all",simulated);
        if(walls.Count!=1||walls["2"]!=wall)throw new Exception("Disconnect handling");
        simulated=both;
        await Arrange("all",simulated);
        await Task.Delay(350);
        if(walls.Count!=2||walls["2"]!=wall)throw new Exception("Reconnect handling");
        const string selectWorld="var sceneSelector=document.querySelector('#world');sceneSelector.value=";
        const string applyWorld=";sceneSelector.dispatchEvent(new Event('change'))";
        await ui.ExecuteScriptAsync(selectWorld+"'lahai'"+applyWorld);
        await VerifyDailyRotation(ui);
        await ui.ExecuteScriptAsync("document.querySelector('[data-mode=auto]').click();document.querySelector('#reset').click()");
        if(await ui.ExecuteScriptAsync("document.querySelector('dialog').open")!="true")
            throw new Exception("Missing preferences");
        using(var file=File.Create("settings.png"))
            await ui.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,file);
        foreach(string name in new[]{"night","dusk","day","dawn","auto","loop"}){
            await ui.ExecuteScriptAsync("document.querySelector('[data-mode="+name+"]').click()");
            await Task.Delay(250);
            var result=await bg.ExecuteScriptAsync("document.querySelector('[data-mode][aria-pressed=true]').dataset.mode");
            if(result!="\""+name+"\"")throw new Exception("Settings relay failed "+name+" "+result);
        }
        await ui.ExecuteScriptAsync("document.querySelector('#waveTab').click();document.querySelector('#restoreWave').click();");
        await ui.ExecuteScriptAsync("const seek=document.querySelector('#phase');seek.value=1.5;seek.dispatchEvent(new Event('input'))");
        await Task.Delay(350);
        using(var file=File.Create("wave-settings.png"))
            await ui.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,file);
        await ui.ExecuteScriptAsync("const slider=document.querySelector('#wave-coverage');slider.value=37;slider.dispatchEvent(new Event('input'))");
        await Task.Delay(300);
        const string changed="document.querySelector('#wave-coverage').valueAsNumber===37";
        if(await bg.ExecuteScriptAsync(changed)!="true")throw new Exception("Wave update not delivered");
        await ui.ExecuteScriptAsync(selectWorld+"'xuanfang'"+applyWorld);
        await Task.Delay(750);
        const string city="document.body.dataset.world==='xuanfang' && !document.querySelector('#lightPane').hidden && document.querySelector('#wavePane').hidden";
        await ui.ExecuteScriptAsync("document.querySelector('[data-mode=day]').click()");
        const string cityDay="document.body.dataset.period==='day'";
        foreach(var surface in walls.Values){
            var core=surface.View.CoreWebView2;
            for(int i=0;i<50&&await core.ExecuteScriptAsync(cityDay)!="true";i++)await Task.Delay(100);
            if(await core.ExecuteScriptAsync(cityDay)!="true")throw new Exception("City lighting relay failed");
        }
        await ui.ExecuteScriptAsync("document.querySelector('[data-mode=night]').click()");
        await Task.Delay(750);
        foreach(var surface in walls.Values){
            if(await surface.View.CoreWebView2.ExecuteScriptAsync(city)!="true")throw new Exception("Scene relay failed");
            if(await surface.View.CoreWebView2.ExecuteScriptAsync(changed)!="true")throw new Exception("Wave relay failed");
        }
        using(var file=File.Create("city-settings.png"))
            await ui.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,file);
        await ui.ExecuteScriptAsync(selectWorld+"'rinascita'"+applyWorld);
        const string tidal="document.body.dataset.world==='rinascita' && document.querySelector('#waveTab').getAttribute('aria-controls')==='tidePane'";
        await ui.ExecuteScriptAsync("document.querySelector('[data-mode=dusk]').click()");
        foreach(var surface in walls.Values){
            var core=surface.View.CoreWebView2;
            for(int i=0;i<50&&await core.ExecuteScriptAsync("document.body.dataset.period")!="\"dusk\"";i++)await Task.Delay(100);
            if(await core.ExecuteScriptAsync("document.body.dataset.period")!="\"dusk\"")throw new Exception("Rinascita light relay failed");
        }
        await ui.ExecuteScriptAsync("document.querySelector('#waveTab').click()");
        const string vortexSaved="document.querySelector('#vortexSpeed').valueAsNumber===7";
        await ui.ExecuteScriptAsync("var spin=document.querySelector('#vortexSpeed');spin.value=7;spin.dispatchEvent(new Event('input'))");
        await ui.ExecuteScriptAsync("var kind=document.querySelector('#tideStyle');kind.value='shore';kind.dispatchEvent(new Event('change'));var tideControl=document.querySelector('#tidePeriod');tideControl.value=10.5;tideControl.dispatchEvent(new Event('input'))");
        await Task.Delay(750);
        const string tideSaved="document.querySelector('#tidePeriod').valueAsNumber===10.5 && document.querySelector('#tideStyle').value==='shore'";
        foreach(var surface in walls.Values){
            if(await surface.View.CoreWebView2.ExecuteScriptAsync(tidal)!="true")throw new Exception("Rinascita relay failed");
            if(await surface.View.CoreWebView2.ExecuteScriptAsync(tideSaved)!="true")throw new Exception("Tide settings relay failed");
            if(await surface.View.CoreWebView2.ExecuteScriptAsync(vortexSaved)!="true")throw new Exception("Vortex speed relay failed");
        }
        await VerifyContextRestore(bg);
        await ui.ExecuteScriptAsync("document.querySelector('#resetTide').click()");
        editor.Close();
        await Settings();
        if(await editor.View.CoreWebView2.ExecuteScriptAsync("document.querySelector('#display').value")!="\"all\"")
            throw new Exception("Display selection lost");
        if(await editor.View.CoreWebView2.ExecuteScriptAsync(tidal)!="true")throw new Exception("Scene setting lost");
        if(await editor.View.CoreWebView2.ExecuteScriptAsync("document.querySelector('#worldCycle').getAttribute('aria-pressed')==='true'")!="true")
            throw new Exception("Daily rotation setting lost");
        if(await editor.View.CoreWebView2.ExecuteScriptAsync(vortexSaved)!="true")throw new Exception("Vortex speed lost");
        const string combined="document.querySelector('#tideStyle').value==='combined'";
        foreach(var surface in walls.Values){
            if(await surface.View.CoreWebView2.ExecuteScriptAsync(combined)!="true")throw new Exception("Combined tide reset failed");
        }
        using(var file=File.Create("rina-settings.png"))
            await editor.View.CoreWebView2.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,file);
        await editor.View.CoreWebView2.ExecuteScriptAsync("document.querySelector('#waveTab').click();document.querySelector('#resetVortex').click()");
        await Task.Delay(500);
        using(var file=File.Create("tide-settings.png"))
            await editor.View.CoreWebView2.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,file);
        if(await editor.View.CoreWebView2.ExecuteScriptAsync(changed)!="true")throw new Exception("Wave setting lost");
        if(await editor.View.CoreWebView2.ExecuteScriptAsync("document.querySelector('[data-mode][aria-pressed=true]').dataset.mode")!="\"dusk\"")
            throw new Exception("Preferences did not persist");
        await editor.View.CoreWebView2.ExecuteScriptAsync("document.querySelector('#worldCycle').click()");
        if(!layer.IsAttached(wall.Handle)||await bg.ExecuteScriptAsync("document.querySelector('#fallback').hidden && !document.hidden && document.body.classList.contains('wallpaper')")!="true")
            throw new Exception("WebGL wallpaper did not start");
        await bg.ExecuteScriptAsync("window.testFrames=0;requestAnimationFrame(function check(){if(++window.testFrames<3)requestAnimationFrame(check)})");
        await Task.Delay(1200);
        if(await bg.ExecuteScriptAsync("window.testFrames")!="3")throw new Exception("Animation stalled in child window");
        using(var file=File.Create("wall.png"))
            await bg.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,file);
        File.WriteAllText("self-test.log","PASS WebView2 "+env.BrowserVersionString+" / daily scene rotation and persistence / WebGL context restore / per-screen stop and resume / mock 2 screens / 2560x1600 + 2560x1440 / single, all, disconnect, reconnect / all three scenes / city lighting / tide styles / tide and wave sliders / 6 modes / live shell (read only) "+(ShellLayer.Locate(false)==null?"not raised":"found"));
        Quit();
    }
    [STAThread] static void Main(string[] args){
        ShellLayer.SetProcessDpiAwarenessContext(new IntPtr(-4));
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        bool single;
        using(var mutex=new Mutex(true,Array.IndexOf(args,"--self-test")>=0?"Local\\WuwaLogin.Test":"Local\\WuwaLogin.Desktop",out single)){
            if(single)Application.Run(new Wallpaper(args));
            else if(Array.IndexOf(args,"--autostart")<0)MessageBox.Show("软件已在运行，请双击系统托盘中的「鳴」字图标。","鸣潮");
        }
    }
}
