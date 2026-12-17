#include "cycle.h"
#include <shellapi.h>
#include <shlobj.h>
#include <wtsapi32.h>
#include <powrprof.h>
#include <filesystem>
#include <stdexcept>
#include <memory>
#include <fstream>
#include <sstream>
#include <array>
#include <utility>

namespace app {
namespace fs = std::filesystem;
using std::wstring;
using Clock = std::chrono::steady_clock;
constexpr wchar_t className[] = L"WuwaLoginNative2";
constexpr wchar_t runKey[] = L"Software\\Microsoft\\Windows\\CurrentVersion\\Run";
constexpr wchar_t runName[] = L"WuwaLoginDesktop";
constexpr UINT trayMessage = WM_APP + 5, openMessage = WM_APP + 6;
constexpr int settingsId = 1, pauseId = 2, stopId = 3, exitId = 4;
bool testing = false;
static bool exiting = false, active = false, locked = false, dark = false, suspended = false,
            retry = false;
static HWND control = nullptr, editor = nullptr;
static UINT taskbarCreated = 0;
static HINSTANCE instance;
static NOTIFYICONDATAW tray{};
static wstring executable, configPath;
static Config saved, draft;
static Timeline animation;
static Shell shell;
static double visibilityDue = 0, layoutDue = 0, launchUntil = 0;
struct Surface {
    HWND hwnd = nullptr;
    Display screen{};
    int visible = 100;
    bool dirty = true;
    double next = 0;
};
static std::vector<Surface> walls;
static Surface view;
static double now() { return std::chrono::duration<double>(Clock::now().time_since_epoch()).count(); }
static int width(RECT r) { return r.right - r.left; }
static int height(RECT r) { return r.bottom - r.top; }
static void errorText(const wstring &msg) {
    if (testing)
        throw std::runtime_error("test control failure");
    MessageBoxW(editor, msg.c_str(), L"鸣潮 · 动态壁纸 2.0", MB_OK | MB_ICONWARNING);
}
static wstring message(const std::exception &e) {
    std::string s = e.what();
    return wstring(s.begin(), s.end());
}
std::vector<Display> displays() {
    std::vector<Display> out;
    EnumDisplayMonitors(
        nullptr, nullptr,
        [](HMONITOR m, HDC, LPRECT, LPARAM p) -> BOOL {
            MONITORINFOEXW info{};
            info.cbSize = sizeof(info);
            if (GetMonitorInfoW(m, &info)) {
                auto &list = *reinterpret_cast<std::vector<Display> *>(p);
                Display d{info.szDevice, 0, info.rcMonitor, info.rcWork};
                const auto n = d.id.find_last_not_of(L"0123456789");
                d.number = _wtoi(d.id.c_str() + (n + 1));
                if (info.dwFlags & MONITORINFOF_PRIMARY)
                    list.insert(list.begin(), d);
                else
                    list.push_back(d);
            }
            return TRUE;
        },
        reinterpret_cast<LPARAM>(&out));
    return out;
}
static std::vector<Display> selected(const Config &c) {
    auto all = displays();
    if (c.display.empty()) {
        if (!all.empty())
            all.resize(1);
        return all;
    }
    if (c.display != L"all")
        std::erase_if(all, [&](auto &d) { return d.id != c.display; });
    return all;
}
static wstring runCommand() { return L"\"" + executable + L"\" --autostart"; }
static wstring startup() {
    wchar_t data[32768] = {};
    DWORD bytes = sizeof(data);
    if (RegGetValueW(HKEY_CURRENT_USER, runKey, runName, RRF_RT_REG_SZ, nullptr, data, &bytes) ==
        ERROR_SUCCESS)
        return data;
    return {};
}
static void updateStartup(bool on) {
    const auto command = runCommand();
    if (testing || on == (startup() == command))
        return;
    LONG status = on ? RegSetKeyValueW(HKEY_CURRENT_USER, runKey, runName, REG_SZ, command.c_str(),
                                       DWORD((command.size() + 1) * sizeof(wchar_t)))
                     : RegDeleteKeyValueW(HKEY_CURRENT_USER, runKey, runName);
    if (status != ERROR_SUCCESS)
        throw std::runtime_error("Windows startup registration failed");
}
static void invalidate() {
    view.dirty = true;
    for (auto &w : walls)
        w.dirty = true;
}
static void dispose(Surface &s) {
    if (!s.hwnd)
        return;
    release(s.hwnd);
    if (IsWindow(s.hwnd))
        DestroyWindow(s.hwnd);
    s.hwnd = nullptr;
}
static void stop() {
    active = false;
    for (auto &w : walls)
        dispose(w);
    walls.clear();
    shell = {};
    refreshPanelStatus();
    if (!view.hwnd)
        shutdown();
}
static HWND newSurface(RECT r) {
    HWND h = CreateWindowExW(WS_EX_NOACTIVATE | WS_EX_TOOLWINDOW, className, L"", WS_POPUP, r.left,
                             r.top, width(r), height(r), nullptr, nullptr, instance, nullptr);
    if (!h)
        throw std::runtime_error("CreateWindow failed");
    return h;
}
static void paint(Surface &surface, const Config &c, double utc, const wchar_t *capture = nullptr) {
    RECT r{};
    GetClientRect(surface.hwnd, &r);
    if (!width(r) || !height(r))
        return;
    int scene = activeScene(c, utc);
    auto light = lightAt(c, scene, animation.frozen ? animation.frozen : utc, animation.loop);
    auto frame = animation.frame(c, scene, light, width(r), height(r));
    render(surface.hwnd, width(r), height(r), c.limit, scene, light.a, light.b, frame, capture);
    surface.dirty = false;
}
static bool reusable(Shell layer, const std::vector<Display> &screens) {
    if (screens.empty() || !layer.parent || layer.parent != shell.parent || layer.after != shell.after ||
        walls.size() != screens.size())
        return false;
    for (size_t i = 0; i < walls.size(); i++) {
        auto &w = walls[i];
        if (!attached(shell, w.hwnd) || w.screen.id != screens[i].id ||
            !EqualRect(&w.screen.bounds, &screens[i].bounds) ||
            !EqualRect(&w.screen.work, &screens[i].work))
            return false;
    }
    return true;
}
static bool sameLayout(const std::vector<Display> &screens) {
    if (!reusable(locate(false), screens))
        return false;
    for (auto &w : walls)
        if (!mounted(shell, w.hwnd, w.screen.bounds))
            return false;
    return true;
}
static bool arrange(const Config &c, bool request) {
    auto screens = selected(c);
    if (screens.empty())
        return false;
    Shell layer = locate(request);
    if (!layer.parent)
        return false;
    if (reusable(layer, screens)) {
        for (auto &w : walls) {
            if (!mounted(layer, w.hwnd, w.screen.bounds) &&
                !showWallpaper(layer, w.hwnd, w.screen.bounds))
                return false;
        }
        invalidate();
        visibilityDue = 0;
        return true;
    }
    std::vector<Surface> staged;
    auto discard = [&]() {
        for (auto &w : staged)
            dispose(w);
    };
    try {
        for (auto &screen : screens) {
            staged.push_back({newSurface(screen.bounds), screen});
            auto &w = staged.back();
            if (!attach(layer, w.hwnd, screen.bounds)) {
                discard();
                return false;
            }
            paint(w, c, utcSeconds());
            if (!showWallpaper(layer, w.hwnd, screen.bounds)) {
                discard();
                return false;
            }
            w.dirty = true;
        }
    } catch (...) {
        discard();
        throw;
    }
    walls.swap(staged);
    shell = layer;
    discard();
    visibilityDue = 0;
    return true;
}
static void addTray() {
    if (testing)
        return;
    tray.cbSize = sizeof(tray);
    tray.hWnd = control;
    tray.uID = 1;
    tray.uFlags = NIF_MESSAGE | NIF_ICON | NIF_TIP;
    tray.uCallbackMessage = trayMessage;
    tray.hIcon = LoadIconW(instance, MAKEINTRESOURCEW(1));
    wcscpy_s(tray.szTip, L"鸣潮 · 动态壁纸 2.0");
    Shell_NotifyIconW(NIM_ADD, &tray);
}
static void open() {
    if (editor) {
        ShowWindow(editor, SW_RESTORE);
        SetForegroundWindow(editor);
        showPanel();
        return;
    }
    draft = saved;
    draft.scene = activeScene(saved, utcSeconds());
    draft.day = beijingDay(utcSeconds());
    draft.startup = !testing && startup() == runCommand();
    editor = createSettings(draft);
    if (!editor)
        throw std::runtime_error("Cannot create settings");
}
bool wallpaperActive() { return active && sameLayout(selected(saved)); }
void seek(bool wave, double fraction) {
    (wave ? animation.wave : animation.tide) = fraction;
    invalidate();
}
void preview(HWND h, const Config &c) {
    if (!h)
        return;
    if (c.mode[c.scene] == -2 && (draft.mode[c.scene] != -2 || draft.minutes != c.minutes))
        animation.loop = 0;
    int anchor = c.scene != draft.scene || c.daily != draft.daily ? beijingDay(utcSeconds()) : draft.day;
    draft = c;
    draft.day = anchor;
    view.hwnd = h;
    invalidate();
}
bool apply(const Config &input) {
    Config c = input;
    c.day = draft.day;
    try {
        if (!arrange(c, true)) {
            errorText(L"目标屏幕或桌面尚未就绪，请重新选择显示器。");
            return false;
        }
        try {
            saveConfig(configPath, c);
            updateStartup(c.startup);
        } catch (...) {
            if (active)
                arrange(saved, true);
            else
                stop();
            saveConfig(configPath, saved);
            throw;
        }
        saved = c;
        active = true;
        launchUntil = 0;
        invalidate();
        return true;
    } catch (const std::exception &e) {
        errorText(L"应用壁纸失败，请检查桌面状态和配置目录。\n" + message(e));
        return false;
    }
}
void closed() {
    if (view.hwnd)
        release(view.hwnd);
    view = {};
    editor = nullptr;
    invalidate();
    if (!active && !testing)
        exiting = true;
}
static void menu() {
    HMENU m = CreatePopupMenu();
    AppendMenuW(m, MF_STRING, settingsId, L"预览与设置");
    if (active) {
        AppendMenuW(m, MF_STRING | (editor ? MF_GRAYED : 0), pauseId,
                    saved.paused ? L"继续播放" : L"暂停动画");
        AppendMenuW(m, MF_STRING, stopId, L"停止壁纸");
    }
    AppendMenuW(m, MF_SEPARATOR, 0, nullptr);
    AppendMenuW(m, MF_STRING, exitId, L"退出");
    POINT p;
    GetCursorPos(&p);
    SetForegroundWindow(control);
    int id =
        TrackPopupMenu(m, TPM_RETURNCMD | TPM_NONOTIFY | TPM_RIGHTBUTTON, p.x, p.y, 0, control, nullptr);
    DestroyMenu(m);
    PostMessageW(control, WM_NULL, 0, 0);
    if (id == exitId)
        exiting = true;
    if (id == settingsId)
        open();
    if (id == stopId) {
        stop();
        open();
    }
    if (id == pauseId) {
        saved.paused = !saved.paused;
        saveConfig(configPath, saved);
        invalidate();
    }
}
static LRESULT CALLBACK proc(HWND w, UINT msg, WPARAM wp, LPARAM lp) {
    try {
        if (w == control) {
            if (msg == taskbarCreated) {
                addTray();
                layoutDue = 0;
            }
            if (msg == trayMessage) {
                if (lp == WM_RBUTTONUP)
                    menu();
                if (lp == WM_LBUTTONDBLCLK)
                    open();
            }
            if (msg == openMessage)
                open();
            if (msg == WM_CLOSE || msg == WM_ENDSESSION)
                exiting = true;
            if (msg == WM_DISPLAYCHANGE)
                layoutDue = now() + .45;
            if (msg == WM_WTSSESSION_CHANGE) {
                if (wp == WTS_SESSION_LOCK)
                    locked = true;
                if (wp == WTS_SESSION_UNLOCK)
                    locked = false;
                invalidate();
                visibilityDue = 0;
            }
            if (msg == WM_POWERBROADCAST) {
                if (wp == PBT_APMSUSPEND)
                    suspended = true;
                if (wp == PBT_APMRESUMEAUTOMATIC || wp == PBT_APMRESUMESUSPEND)
                    suspended = false;
                if (wp == PBT_POWERSETTINGCHANGE && lp) {
                    auto *ev = reinterpret_cast<POWERBROADCAST_SETTING *>(lp);
                    if (ev->PowerSetting == GUID_CONSOLE_DISPLAY_STATE && ev->DataLength >= 4)
                        dark = ev->Data[0] == 0;
                }
                invalidate();
                visibilityDue = 0;
                return TRUE;
            }
        } else {
            if (msg == WM_ERASEBKGND)
                return TRUE;
            if (msg == WM_NCHITTEST)
                return HTTRANSPARENT;
        }
    } catch (const std::exception &e) {
        errorText(message(e));
    }
    return DefWindowProcW(w, msg, wp, lp);
}
static bool arrangeIfChanged() {
    auto screens = selected(saved);
    if (screens.empty()) {
        for (auto &w : walls)
            dispose(w);
        walls.clear();
        return false;
    }
    if (sameLayout(screens))
        return true;
    return arrange(saved, true);
}
static void inspect(double t) {
    if (t >= layoutDue && active) {
        layoutDue = t + 2;
        if (!arrangeIfChanged()) {
            if (launchUntil > 0 && t >= launchUntil) {
                launchUntil = 0;
                stop();
                open();
            }
        } else
            launchUntil = 0;
        refreshPanelStatus();
    }
    if (t >= visibilityDue) {
        for (auto &w : walls) {
            int fraction = visiblePercent(w.screen.work);
            if (fraction > 0 && w.visible == 0)
                w.dirty = true;
            w.visible = fraction;
        }
        visibilityDue = t + .4;
    }
}
static void pump() {
    MSG msg;
    while (PeekMessageW(&msg, nullptr, 0, 0, PM_REMOVE)) {
        if (msg.message == WM_QUIT) {
            exiting = true;
            break;
        }
        TranslateMessage(&msg);
        DispatchMessageW(&msg);
    }
}
struct Profile {
    bool fixedRate = false;
    double from = 0, until = 0;
    int frames = 0;
    uint64_t cpu = 0, stamp = 0;
    int minVisible = 100;
    static uint64_t ticks(FILETIME t) { return (uint64_t(t.dwHighDateTime) << 32) | t.dwLowDateTime; }
    static uint64_t wall() {
        FILETIME t;
        GetSystemTimePreciseAsFileTime(&t);
        return ticks(t);
    }
    static uint64_t cost() {
        FILETIME c, e, k, u;
        GetProcessTimes(GetCurrentProcess(), &c, &e, &k, &u);
        return ticks(k) + ticks(u);
    }
};
static void runLoop(Profile *profile = nullptr) {
    HANDLE timer = CreateWaitableTimerExW(nullptr, nullptr, 2, TIMER_ALL_ACCESS);
    if (!timer)
        timer = CreateWaitableTimerW(nullptr, FALSE, nullptr);
    int lastDay = -1;
    while (!exiting) {
        pump();
        if (exiting)
            break;
        if (profile && now() >= profile->until)
            break;
        if (locked || suspended || dark) {
            if (profile)
                throw std::runtime_error("Interrupted by power state");
            MsgWaitForMultipleObjectsEx(0, nullptr, INFINITE, QS_ALLINPUT, MWMO_INPUTAVAILABLE);
            continue;
        }
        double t = now(), utc = utcSeconds(), wake = t + .4;
        try {
            inspect(t);
            if (profile && t >= profile->from) {
                if (!profile->stamp) {
                    profile->stamp = Profile::wall();
                    profile->cpu = Profile::cost();
                }
                profile->minVisible =
                    std::min(profile->minVisible, walls.empty() ? 0 : walls.front().visible);
            }
            const Config &c = editor ? draft : saved;
            if (lastDay != beijingDay(utc)) {
                invalidate();
                lastDay = beijingDay(utc);
            }
            animation.step(c, t, utc);
            auto draw = [&](Surface &s) {
                // A controlled benchmark may request a constant load even on a covered desktop.
                const int visible = profile && profile->fixedRate ? 100 : s.visible;
                if (!s.hwnd || !IsWindow(s.hwnd) || !visible || (!s.dirty && c.paused))
                    return;
                double interval = 1. / (visible <= 10 ? std::min(8, c.fps) : c.fps);
                if (s.dirty || t >= s.next - .0002) {
                    bool reset = s.dirty || s.next < t - interval;
                    paint(s, c, utc);
                    if (profile && profile->stamp)
                        ++profile->frames;
                    s.next = (reset ? t : s.next) + interval;
                }
                if (!c.paused)
                    wake = std::min(wake, s.next);
            };
            if (editor && !IsIconic(editor)) {
                draw(view);
                const int scene = activeScene(c, utc);
                panelTick(lightAt(c, scene, animation.frozen ? animation.frozen : utc, animation.loop).b,
                          animation.wave, animation.tide);
            }
            for (auto &w : walls)
                draw(w);
            retry = false;
        } catch (const std::exception &e) {
            shutdown();
            invalidate();
            if (retry) {
                stop();
                errorText(L"图形设备或桌面资源不可用。\n" + message(e));
                exiting = true;
            }
            retry = true;
            wake = now() + .5;
        }
        const double delay = wake - now();
        if (delay <= 0)
            continue;
        LARGE_INTEGER due;
        due.QuadPart = -std::max(1LL, (long long)(delay * 1e7));
        if (timer && SetWaitableTimer(timer, &due, 0, nullptr, nullptr, FALSE))
            MsgWaitForMultipleObjectsEx(1, &timer, INFINITE, QS_ALLINPUT, MWMO_INPUTAVAILABLE);
        else
            MsgWaitForMultipleObjectsEx(0, nullptr, DWORD(std::ceil(delay * 1000)), QS_ALLINPUT,
                                        MWMO_INPUTAVAILABLE);
    }
    if (timer)
        CloseHandle(timer);
}
#include "diagnostics.h"
static int launch(const wstring &flag) {
    testing = flag == L"--self-test" || flag == L"--desktop-test" || flag.starts_with(L"--run ");
    std::ofstream log;
    if (testing)
        log.open("native-test.log");
    if (testing)
        log << std::unitbuf;
    int result = 0;
    HPOWERNOTIFY power = nullptr;
    HANDLE mutex = nullptr;
    try {
        wchar_t path[32768];
        GetModuleFileNameW(nullptr, path, 32768);
        executable = path;
        WNDCLASSW wc{};
        wc.hInstance = instance;
        wc.lpfnWndProc = proc;
        wc.lpszClassName = className;
        wc.hIcon = LoadIconW(instance, MAKEINTRESOURCEW(1));
        wc.hCursor = LoadCursorW(nullptr, IDC_ARROW);
        ensure(RegisterClassW(&wc), "Window class failed");
        if (!testing) {
            mutex = CreateMutexW(nullptr, TRUE, L"Local\\WuwaLogin.Desktop");
            if (!mutex || GetLastError() == ERROR_ALREADY_EXISTS) {
                HWND old = FindWindowW(className, L"WuwaLogin.2");
                if (old)
                    PostMessageW(old, openMessage, 0, 0);
                else if (flag != L"--autostart")
                    errorText(L"已有壁纸程序在运行，请先从托盘退出旧版。");
                if (mutex)
                    CloseHandle(mutex);
                return 0;
            }
        }
        taskbarCreated = RegisterWindowMessageW(L"TaskbarCreated");
        control =
            CreateWindowExW(WS_EX_TOOLWINDOW, className, testing ? L"WuwaLogin.Test" : L"WuwaLogin.2",
                            WS_POPUP, 0, 0, 1, 1, nullptr, nullptr, instance, nullptr);
        ensure(control, "Controller creation failed");
        if (testing) {
            configPath = L"test-settings.ini";
            if (flag.starts_with(L"--run "))
                profileDesktop(log);
            else if (flag == L"--desktop-test")
                desktopTest(log);
            else
                selfTest(log);
        } else {
            PWSTR local = nullptr;
            ensure(SUCCEEDED(SHGetKnownFolderPath(FOLDERID_LocalAppData, 0, nullptr, &local)),
                   "LocalAppData unavailable");
            fs::path dir = fs::path(local) / L"WuwaLogin" / L"Native2";
            CoTaskMemFree(local);
            fs::create_directories(dir);
            configPath = (dir / L"settings.ini").wstring();
            saved = loadConfig(configPath);
            saved.startup = startup() == runCommand();
            WTSRegisterSessionNotification(control, NOTIFY_FOR_THIS_SESSION);
            power = RegisterPowerSettingNotification(control, &GUID_CONSOLE_DISPLAY_STATE,
                                                     DEVICE_NOTIFY_WINDOW_HANDLE);
            addTray();
            if (flag == L"--autostart") {
                active = true;
                launchUntil = now() + 24;
            } else
                open();
            runLoop();
        }
    } catch (const std::exception &e) {
        result = 1;
        if (testing)
            log << "FAIL " << e.what() << "\n";
        else
            errorText(L"启动失败。\n" + message(e));
    }
    if (editor)
        DestroyWindow(editor);
    stop();
    shutdown();
    if (power)
        UnregisterPowerSettingNotification(power);
    if (!testing && control) {
        WTSUnRegisterSessionNotification(control);
        Shell_NotifyIconW(NIM_DELETE, &tray);
    }
    if (control)
        DestroyWindow(control);
    if (mutex)
        CloseHandle(mutex);
    return result;
}
} // namespace app
int WINAPI wWinMain(HINSTANCE h, HINSTANCE, LPWSTR args, int) {
    SetProcessDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
    SetDefaultDllDirectories(LOAD_LIBRARY_SEARCH_APPLICATION_DIR | LOAD_LIBRARY_SEARCH_SYSTEM32);
    app::instance = h;
    auto hr = CoInitializeEx(nullptr, COINIT_APARTMENTTHREADED);
    int rc = app::launch(args);
    if (SUCCEEDED(hr))
        CoUninitialize();
    return rc;
}
