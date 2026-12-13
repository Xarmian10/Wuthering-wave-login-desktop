using System;
using System.Drawing;
using System.Runtime.InteropServices;
using System.Windows.Forms;

// The shell owns the icon and wallpaper windows. Only change our own HWND.
internal sealed class ShellLayer {
    static readonly IntPtr None = IntPtr.Zero;
    readonly IntPtr parent, after;
    readonly bool test;
    const int Style = -16, Extended = -20;
    delegate bool Callback(IntPtr window, IntPtr param);
    [DllImport("user32.dll")] static extern IntPtr FindWindow(string kind, string title);
    [DllImport("user32.dll")] static extern IntPtr FindWindowEx(IntPtr root,IntPtr prev,string kind,string title);
    [DllImport("user32.dll")] static extern bool EnumWindows(Callback callback, IntPtr param);
    [DllImport("user32.dll")] static extern IntPtr SendMessageTimeout(IntPtr w,uint msg,IntPtr wp,IntPtr lp,uint flags,uint timeout,out IntPtr result);
    [DllImport("user32.dll")] static extern IntPtr SetParent(IntPtr child,IntPtr root);
    [DllImport("user32.dll")] static extern IntPtr GetParent(IntPtr child);
    [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr w,int index);
    [DllImport("user32.dll")] static extern int SetWindowLong(IntPtr w,int index,int value);
    [DllImport("user32.dll")] static extern bool SetLayeredWindowAttributes(IntPtr w,uint color,byte alpha,int flags);
    [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr w,IntPtr behind,int x,int y,int width,int height,uint flags);
    [DllImport("user32.dll")] static extern bool ScreenToClient(IntPtr w,ref Point p);
    [DllImport("user32.dll")] static extern bool IsWindow(IntPtr w);
    [DllImport("user32.dll")] internal static extern bool SetProcessDpiAwarenessContext(IntPtr context);

    internal ShellLayer(IntPtr root,IntPtr icons,bool mock) {
        parent=root; after=icons; test=mock;
    }
    static IntPtr Child(IntPtr w,string name) { return FindWindowEx(w,None,name,null); }
    internal static ShellLayer Locate(bool request) {
        IntPtr shell=FindWindow("Progman",null);
        if(shell==None)return null;
        if(request) {
            IntPtr ignored;
            for(int i=0;i<2;i++)
                SendMessageTimeout(shell,0x052C,new IntPtr(13),new IntPtr(i),2,1250,out ignored);
        }
        IntPtr view=Child(shell,"SHELLDLL_DefView");
        if(view!=None && Child(shell,"WorkerW")!=None)
            return new ShellLayer(shell,view,false);
        IntPtr worker=None;
        EnumWindows(delegate(IntPtr w,IntPtr unused) {
            if(Child(w,"SHELLDLL_DefView")!=None)
                worker=FindWindowEx(None,w,"WorkerW",null);
            return worker==None;
        },None);
        if(worker==None || Child(worker,"SHELLDLL_DefView")!=None)return null;
        return new ShellLayer(worker,None,false);
    }
    public override string ToString() {return after==None?"WorkerW":"Progman / DefView";}
    internal bool IsAttached(IntPtr w) {
        return IsWindow(parent) && GetParent(w)==parent && (after==None || GetParent(after)==parent);
    }
    internal void Attach(IntPtr w) {
        const int child=0x40000000, popup=unchecked((int)0x80000000);
        SetWindowLong(w,Style,(GetWindowLong(w,Style)&~popup)|child);
        int flags=GetWindowLong(w,Extended)|0x08000000|0x80|0x20;
        if(after!=None)flags|=0x80000;
        SetWindowLong(w,Extended,flags);
        if(after!=None && !SetLayeredWindowAttributes(w,0,255,2))
            throw new InvalidOperationException("无法初始化透明桌面图层。");
        SetParent(w,parent);
        Place(w);
    }
    internal void Place(IntPtr w) {
        Rectangle area=test?new Rectangle(0,0,800,450):Screen.PrimaryScreen.Bounds;
        Point p=area.Location;
        if(!IsAttached(w) || (!test && !ScreenToClient(parent,ref p)) ||
           !SetWindowPos(w,after,p.X,p.Y,area.Width,area.Height,0x10|0x20))
            throw new InvalidOperationException("桌面图层不可用，请在资源管理器就绪后重新应用。");
    }
}
