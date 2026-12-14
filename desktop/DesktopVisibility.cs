using System;
using System.Collections.Generic;
using System.Drawing;
using System.Runtime.InteropServices;
using System.Text;
using System.Windows.Forms;

// Keep the desktop live whenever even a strip of its usable area is exposed.
internal sealed class DesktopVisibility : NativeWindow, IDisposable {
    delegate bool Callback(IntPtr window,IntPtr arg);
    [StructLayout(LayoutKind.Sequential)] struct Rect {internal int Left,Top,Right,Bottom;}
    [DllImport("user32.dll")] static extern bool EnumWindows(Callback callback,IntPtr arg);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr window);
    [DllImport("user32.dll")] static extern bool IsIconic(IntPtr window);
    [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr window,int index);
    [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern int GetClassName(IntPtr w,StringBuilder name,int length);
    [DllImport("user32.dll")] static extern int GetWindowRgn(IntPtr w,IntPtr region);
    [DllImport("gdi32.dll")] static extern IntPtr CreateRectRgn(int l,int t,int r,int b);
    [DllImport("gdi32.dll")] static extern bool DeleteObject(IntPtr obj);
    [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr w,int id,out Rect rect,int size);
    [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr w,int id,out int value,int size);
    [DllImport("user32.dll")] static extern IntPtr RegisterPowerSettingNotification(IntPtr w,ref Guid setting,int flags);
    [DllImport("user32.dll")] static extern bool UnregisterPowerSettingNotification(IntPtr token);
    [DllImport("wtsapi32.dll")] static extern bool WTSRegisterSessionNotification(IntPtr w,int flags);
    [DllImport("wtsapi32.dll")] static extern bool WTSUnRegisterSessionNotification(IntPtr w);
    static Guid DisplayState=new Guid("6FE69556-704A-47A0-8F24-C28D936FDA47");
    readonly IntPtr power;
    readonly bool session;
    readonly Action changed;
    bool locked,displayOff,suspended;
    internal bool Asleep {get{return locked||displayOff||suspended;}}
    internal DesktopVisibility(Action update){
        changed=update;
        CreateHandle(new CreateParams{Caption="WuwaLogin display notifications"});
        power=RegisterPowerSettingNotification(Handle,ref DisplayState,0);
        session=WTSRegisterSessionNotification(Handle,0);
    }
    protected override void WndProc(ref Message m){
        bool before=Asleep;
        long code=m.WParam.ToInt64();
        if(m.Msg==0x02b1){ // WM_WTSSESSION_CHANGE
            if(code==7)locked=true;
            if(code==8)locked=false;
        }else if(m.Msg==0x0218){ // WM_POWERBROADCAST
            if(code==4)suspended=true;
            if(code==7||code==18)suspended=false;
            if(code==0x8013 && m.LParam!=IntPtr.Zero &&
                (Guid)Marshal.PtrToStructure(m.LParam,typeof(Guid))==DisplayState && Marshal.ReadInt32(m.LParam,16)>=4)
                displayOff=Marshal.ReadInt32(m.LParam,20)==0;
        }
        base.WndProc(ref m);
        if(before!=Asleep)changed();
    }
    public void Dispose(){
        if(session)WTSUnRegisterSessionNotification(Handle);
        if(power!=IntPtr.Zero)UnregisterPowerSettingNotification(power);
        DestroyHandle();
    }

    internal static List<Rectangle> Windows(){
        var result=new List<Rectangle>();
        var name=new StringBuilder(128);
        IntPtr region=CreateRectRgn(0,0,0,0);
        if(region==IntPtr.Zero)return result;
        try{
            EnumWindows(delegate(IntPtr w,IntPtr unused){
                const int transparent=0x20, layered=0x80000;
                if(!IsWindowVisible(w)||IsIconic(w)||(GetWindowLong(w,-20)&(transparent|layered))!=0)return true;
                int cloaked;
                Rect frame;
                if(DwmGetWindowAttribute(w,14,out cloaked,4)!=0||cloaked!=0||
                   DwmGetWindowAttribute(w,9,out frame,16)!=0)return true;
                if(frame.Right<=frame.Left||frame.Bottom<=frame.Top)return true;
                GetClassName(w,name,name.Capacity);
                switch(name.ToString()){
                    case "Progman": case "WorkerW": case "Shell_TrayWnd": case "Shell_SecondaryTrayWnd":return true;
                }
                // Shaped windows can expose desktop pixels inside their bounds.
                if(GetWindowRgn(w,region)!=0)return true;
                result.Add(Rectangle.FromLTRB(frame.Left,frame.Top,frame.Right,frame.Bottom));
                return true;
            },IntPtr.Zero);
        }finally{DeleteObject(region);}
        return result;
    }
    internal static bool Covered(Rectangle area,List<Rectangle> windows){
        if(area.Width<=0||area.Height<=0)return false;
        var visible=new List<Rectangle>{area};
        foreach(var window in windows){
            for(int i=visible.Count-1;i>=0;i--){
                var r=visible[i];
                var hit=Rectangle.Intersect(r,window);
                if(hit.Width<=0||hit.Height<=0)continue;
                visible.RemoveAt(i);
                if(r.Top<hit.Top)visible.Add(Rectangle.FromLTRB(r.Left,r.Top,r.Right,hit.Top));
                if(hit.Bottom<r.Bottom)visible.Add(Rectangle.FromLTRB(r.Left,hit.Bottom,r.Right,r.Bottom));
                if(r.Left<hit.Left)visible.Add(Rectangle.FromLTRB(r.Left,hit.Top,hit.Left,hit.Bottom));
                if(hit.Right<r.Right)visible.Add(Rectangle.FromLTRB(hit.Right,hit.Top,r.Right,hit.Bottom));
            }
            if(visible.Count==0)return true;
        }
        return false;
    }
}
