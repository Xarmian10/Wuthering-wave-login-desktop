#include "cycle.h"
#include <shlobj.h>
#include <dwmapi.h>
#include <wrl.h>
#include <WebView2.h>
#include <sstream>
#include <filesystem>
#include <iomanip>
#include <fstream>

namespace app {
namespace {
using Microsoft::WRL::Callback;
using Microsoft::WRL::ComPtr;
using std::wstring;
constexpr UINT applyMessage = WM_APP + 31, failedMessage = WM_APP + 32;
HWND window{}, surface{}, layer{};
ComPtr<ICoreWebView2Controller> controller;
ComPtr<ICoreWebView2> web;
Config config;
std::vector<Display> screens;
wstring activeDisplay;
bool lastActive = false;
bool loaded = false, fullscreen = false, compact = false, editing = false;
WINDOWPLACEMENT placement{sizeof(placement)};
ULONGLONG nextTick = 0;
int lastPeriod = -1;
void post(const wstring &json) {
    if (web && FAILED(web->PostWebMessageAsJson(json.c_str())) && testing)
        std::wofstream("panel.log", std::ios::app) << L"post failed " << json << '\n';
}
void event(const wchar_t *type) { post(wstring(L"{\"type\":\"") + type + L"\"}"); }
int displayIndex(const wstring &id) {
    if (id.empty() && !screens.empty())
        return 0;
    if (id == L"all")
        return -1;
    for (size_t i = 0; i < screens.size(); i++)
        if (id == screens[i].id)
            return int(i);
    return -2;
}
int displayNumber(const wstring &id) {
    const int i = displayIndex(id);
    return i < 0 ? i : screens[i].number;
}
void sendState(bool init) {
    screens = displays();
    std::wostringstream out;
    out << std::setprecision(7);
    auto array = [&](auto &&data) {
        out << '[';
        bool first = true;
        for (auto value : data) {
            if (!first)
                out << ',';
            out << value;
            first = false;
        }
        out << ']';
    };
    out << L"{\"type\":\"" << (init ? L"init" : L"displays") << L"\",\"screens\":[";
    for (size_t i = 0; i < screens.size(); i++) {
        if (i)
            out << ',';
        const RECT &r = screens[i].bounds;
        out << '[' << r.right - r.left << ',' << r.bottom - r.top << ',' << screens[i].number << ']';
    }
    lastActive = wallpaperActive();
    out << L"],\"display\":" << displayNumber(config.display) << L",\"active\":"
        << (lastActive ? displayNumber(activeDisplay) : -3);
    if (init) {
        out << L",\"scene\":" << config.scene << L",\"modes\":";
        array(config.mode);
        out << L",\"current\":" << lightAt(config, config.scene, utcSeconds(), 0).b << L",\"daily\":"
            << config.daily << L",\"startup\":" << config.startup << L",\"paused\":" << config.paused
            << L",\"fps\":" << config.fps << L",\"limit\":" << config.limit << L",\"minutes\":"
            << config.minutes << L",\"vortex\":" << config.vortex << L",\"period\":" << config.tidePeriod
            << L",\"power\":" << config.tidePower << L",\"style\":" << config.tideStyle << L",\"wave\":";
        array(config.wave);
        out << L",\"orders\":[";
        array(periods(0));
        out << ',';
        array(periods(2));
        out << L"],\"times\":[";
        array(config.times);
        out << ',';
        array(config.xuanTimes);
        const Config defaults;
        out << L"],\"defaults\":[";
        array(defaults.times);
        out << ',';
        array(defaults.xuanTimes);
        out << ']';
    }
    out << '}';
    post(out.str());
}
void resizePreview(RECT box, bool tuning, int panelLeft, int panelTop) {
    int w = box.right, h = box.bottom, x = 0, y = 0;
    if (tuning) {
        int border = MulDiv(12, GetDpiForWindow(window), 96);
        const bool below = panelLeft < border * 2;
        int roomW = std::max(1, (below ? w : panelLeft) - border * 2);
        int roomH = std::max(1, (below ? panelTop : h) - border * 2);
        double ratio = 16. / 9.;
        int index = displayIndex(config.display);
        if (index >= 0 && index < int(screens.size())) {
            auto r = screens[index].bounds;
            ratio = double(r.right - r.left) / (r.bottom - r.top);
        }
        w = std::min(roomW, int(roomH * ratio));
        h = std::max(1, int(w / ratio));
        x = border + (roomW - w) / 2;
        y = border + (roomH - h) / 2;
    }
    MoveWindow(surface, x, y, w, h, TRUE);
    preview(surface, config);
}
void resize() {
    if (!surface || IsIconic(window))
        return;
    RECT box{};
    GetClientRect(window, &box);
    MoveWindow(layer, 0, 0, box.right, box.bottom, TRUE);
    if (controller)
        controller->put_Bounds(box);
    if (!compact)
        resizePreview(box, false, 0, 0);
}
void toggleFullscreen() {
    if (!fullscreen) {
        GetWindowPlacement(window, &placement);
        MONITORINFO m{sizeof(m)};
        GetMonitorInfoW(MonitorFromWindow(window, MONITOR_DEFAULTTONEAREST), &m);
        RECT r = m.rcMonitor;
        SetWindowLongW(window, GWL_STYLE, WS_VISIBLE | WS_POPUP | WS_CLIPCHILDREN);
        SetWindowPos(window, HWND_TOP, r.left, r.top, r.right - r.left, r.bottom - r.top,
                     SWP_FRAMECHANGED);
    } else {
        SetWindowLongW(window, GWL_STYLE, WS_VISIBLE | WS_OVERLAPPEDWINDOW | WS_CLIPCHILDREN);
        SetWindowPlacement(window, &placement);
        SetWindowPos(window, nullptr, 0, 0, 0, 0,
                     SWP_FRAMECHANGED | SWP_NOMOVE | SWP_NOSIZE | SWP_NOZORDER);
    }
    fullscreen = !fullscreen;
}
void receive(const wstring &message) {
    std::wistringstream in(message);
    wstring key;
    in >> key;
    if (testing)
        std::wofstream("panel.log", std::ios::app) << message << '\n';
    if (key == L"ready") {
        sendState(true);
        return;
    }
    if (key == L"loaded") {
        loaded = true;
        return;
    }
    if (key == L"editing") {
        in >> editing;
        return;
    }
    if (key == L"bounds") {
        int x, y, right, bottom, radius, tuning;
        if (!(in >> x >> y >> right >> bottom >> radius >> tuning) || right <= x || bottom <= y)
            return;
        // Clip the browser to the floating card. The rest of the window is the live D3D swapchain.
        HRGN clip = CreateRoundRectRgn(x, y, right + 1, bottom + 1, radius * 2, radius * 2);
        if (!SetWindowRgn(layer, clip, TRUE))
            DeleteObject(clip);
        RECT r{};
        GetClientRect(window, &r);
        if (tuning || compact)
            resizePreview(r, tuning != 0, x, y);
        compact = tuning != 0;
        ShowWindow(layer, SW_SHOWNOACTIVATE);
        return;
    }
    if (key == L"fullscreen") {
        toggleFullscreen();
        return;
    }
    if (key == L"apply") {
        PostMessageW(window, applyMessage, 0, 0);
        return;
    }
    if (key == L"times") {
        auto read = [&](auto &schedule) {
            auto times = schedule;
            for (auto &v : times)
                if (!(in >> v))
                    return;
            if (chronological(times))
                schedule = times;
        };
        if (config.scene == 2)
            read(config.xuanTimes);
        else
            read(config.times);
    } else if (key == L"wave") {
        const float lo[] = {10, 1, 10, 0, .1f, .1f, .6f, 2}, hi[] = {55, 10, 65, 160, 3, 3, 3.5f, 24};
        auto next = config;
        for (int i = 0; i < 8; i++)
            if (!(in >> next.wave[i]) || !std::isfinite(next.wave[i]) || next.wave[i] < lo[i] ||
                next.wave[i] > hi[i])
                return;
        config = next;
    } else {
        double v;
        if (!(in >> v) || !std::isfinite(v) || std::abs(v) > 65536)
            return;
        const int n = int(v);
        if (key == L"scene" && n >= 0 && n < 3)
            config.scene = n;
        else if (key == L"mode" && n >= -2 && n < (config.scene == 2 ? 6 : 4))
            config.mode[config.scene] = n;
        else if (key == L"daily")
            config.daily = n == 1;
        else if (key == L"startup")
            config.startup = n == 1;
        else if (key == L"pause")
            config.paused = n == 1;
        else if (key == L"fps" && (n == 24 || n == 30 || n == 60))
            config.fps = n;
        else if (key == L"limit" && (n == 1080 || n == 1440 || n == 2160))
            config.limit = n;
        else if (key == L"minutes" && (n == 1 || n == 5 || n == 15 || n == 30 || n == 60 || n == 120))
            config.minutes = n;
        else if (key == L"display" && n == -1)
            config.display = L"all";
        else if (key == L"display") {
            auto it = std::find_if(screens.begin(), screens.end(),
                                   [n](const Display &s) { return s.number == n; });
            if (it == screens.end()) {
                sendState(false);
                return;
            }
            config.display = it->id;
        } else if (key == L"vortex" && v >= 0 && v <= 100)
            config.vortex = float(v);
        else if (key == L"period" && v >= 4 && v <= 16)
            config.tidePeriod = float(v);
        else if (key == L"power" && v >= 0 && v <= 150)
            config.tidePower = float(v);
        else if (key == L"style" && n >= 0 && n <= 2)
            config.tideStyle = n;
        else if ((key == L"wavePhase" || key == L"tidePhase") && v >= 0 && v <= 1)
            seek(key == L"wavePhase", v);
        else
            return;
    }
    lastPeriod = -1;
    preview(surface, config);
}
void failed(HWND owner) {
    if (owner == window)
        PostMessageW(owner, failedMessage, 0, 0);
}
void mount(HWND owner, ICoreWebView2Controller *host) {
    controller = host;
    if (FAILED(controller->get_CoreWebView2(&web)) || !web) {
        failed(owner);
        return;
    }
    ComPtr<ICoreWebView2Settings> prefs;
    if (SUCCEEDED(web->get_Settings(&prefs))) {
        prefs->put_AreDevToolsEnabled(FALSE);
        prefs->put_AreDefaultContextMenusEnabled(FALSE);
        prefs->put_IsZoomControlEnabled(FALSE);
        prefs->put_IsStatusBarEnabled(FALSE);
    }
    EventRegistrationToken token{};
    web->add_WebMessageReceived(
        Callback<ICoreWebView2WebMessageReceivedEventHandler>(
            [owner](ICoreWebView2 *, ICoreWebView2WebMessageReceivedEventArgs *args) -> HRESULT {
                LPWSTR data = nullptr;
                if (owner == window && SUCCEEDED(args->TryGetWebMessageAsString(&data))) {
                    wstring text(data);
                    CoTaskMemFree(data);
                    receive(text);
                }
                return S_OK;
            })
            .Get(),
        &token);
    web->add_NavigationStarting(
        Callback<ICoreWebView2NavigationStartingEventHandler>(
            [first = true](ICoreWebView2 *,
                           ICoreWebView2NavigationStartingEventArgs *args) mutable -> HRESULT {
                if (!first)
                    args->put_Cancel(TRUE);
                first = false;
                return S_OK;
            })
            .Get(),
        &token);
    auto module = GetModuleHandleW(nullptr);
    auto resource = FindResourceW(module, MAKEINTRESOURCEW(2), RT_RCDATA);
    auto data = static_cast<const wchar_t *>(LockResource(LoadResource(module, resource)));
    if (!data) {
        failed(owner);
        return;
    }
    wstring html(data, SizeofResource(module, resource) / sizeof(wchar_t));
    resize();
    controller->put_IsVisible(TRUE);
    if (FAILED(web->NavigateToString(html.c_str())))
        failed(owner);
}
void load(HWND owner) {
    PWSTR local = nullptr;
    if (FAILED(SHGetKnownFolderPath(FOLDERID_LocalAppData, 0, nullptr, &local))) {
        failed(owner);
        return;
    }
    auto folder = std::filesystem::path(local) / L"WuwaLogin" / L"Native2" / L"Panel";
    CoTaskMemFree(local);
    HRESULT start = CreateCoreWebView2EnvironmentWithOptions(
        nullptr, folder.c_str(), nullptr,
        Callback<ICoreWebView2CreateCoreWebView2EnvironmentCompletedHandler>(
            [owner](HRESULT result, ICoreWebView2Environment *env) -> HRESULT {
                if (owner != window)
                    return S_OK;
                if (FAILED(result) || !env) {
                    failed(owner);
                    return S_OK;
                }
                HRESULT create = env->CreateCoreWebView2Controller(
                    layer, Callback<ICoreWebView2CreateCoreWebView2ControllerCompletedHandler>(
                               [owner](HRESULT hr, ICoreWebView2Controller *host) -> HRESULT {
                                   if (owner != window) {
                                       if (host)
                                           host->Close();
                                       return S_OK;
                                   }
                                   if (FAILED(hr) || !host)
                                       failed(owner);
                                   else
                                       mount(owner, host);
                                   return S_OK;
                               })
                               .Get());
                if (FAILED(create))
                    failed(owner);
                return S_OK;
            })
            .Get());
    if (FAILED(start))
        failed(owner);
}
LRESULT CALLBACK proc(HWND h, UINT msg, WPARAM w, LPARAM l) {
    switch (msg) {
    case WM_CREATE: {
        window = h;
        BOOL dark = TRUE;
        DwmSetWindowAttribute(h, 20, &dark, sizeof(dark));
        auto module = GetModuleHandleW(nullptr);
        surface = CreateWindowExW(0, L"STATIC", L"",
                                  WS_CHILD | WS_VISIBLE | WS_CLIPSIBLINGS | SS_NOTIFY | SS_BLACKRECT, 0,
                                  0, 1, 1, h, (HMENU)1, module, nullptr);
        layer =
            CreateWindowExW(0, L"STATIC", L"", WS_CHILD | WS_VISIBLE | WS_CLIPCHILDREN | WS_CLIPSIBLINGS,
                            0, 0, 1, 1, h, nullptr, module, nullptr);
        SetWindowRgn(layer, CreateRectRgn(0, 0, 1, 1), FALSE);
        SetWindowPos(layer, HWND_TOP, 0, 0, 0, 0, SWP_NOSIZE | SWP_NOMOVE | SWP_NOACTIVATE);
        resize();
        load(h);
        return 0;
    }
    case WM_COMMAND:
        if ((HWND)l == surface && HIWORD(w) == STN_CLICKED)
            event(L"toggle");
        return 0;
    case WM_KEYDOWN:
        if (w == 'S' || w == VK_ESCAPE)
            event(L"toggle");
        if (w == 'F')
            toggleFullscreen();
        if (w == VK_SPACE)
            event(L"pause");
        return 0;
    case WM_MOVE:
        if (controller)
            controller->NotifyParentWindowPositionChanged();
        break;
    case WM_SIZE:
        if (controller)
            controller->put_IsVisible(w != SIZE_MINIMIZED);
        resize();
        return 0;
    case WM_DISPLAYCHANGE:
        if (loaded)
            sendState(false);
        return 0;
    case WM_DPICHANGED: {
        RECT r = *(RECT *)l;
        SetWindowPos(h, nullptr, r.left, r.top, r.right - r.left, r.bottom - r.top,
                     SWP_NOZORDER | SWP_NOACTIVATE);
        return 0;
    }
    case WM_GETMINMAXINFO:
        ((MINMAXINFO *)l)->ptMinTrackSize = {460, 400};
        return 0;
    case applyMessage:
        if (apply(config))
            DestroyWindow(h);
        return 0;
    case failedMessage:
        if (!testing)
            MessageBoxW(h, L"设置面板加载失败，请安装或修复 Microsoft Edge WebView2 运行时。",
                        L"鸣潮 · 动态壁纸", MB_ICONWARNING);
        DestroyWindow(h);
        return 0;
    case WM_DESTROY:
        window = nullptr;
        loaded = fullscreen = compact = editing = false;
        if (controller)
            controller->Close();
        web.Reset();
        controller.Reset();
        closed();
        surface = layer = nullptr;
        return 0;
    }
    return DefWindowProcW(h, msg, w, l);
}
} // namespace
void refreshPanelStatus() {
    if (loaded && lastActive != wallpaperActive())
        sendState(false);
}
void panelTick(int period, double wave, double tide) {
    if (!loaded)
        return;
    ULONGLONG now = GetTickCount64();
    if (lastPeriod == period && (!editing || now < nextTick))
        return;
    lastPeriod = period;
    nextTick = now + 80;
    std::wostringstream out;
    out << L"{\"type\":\"tick\",\"period\":" << period << L",\"wave\":" << wave << L",\"tide\":" << tide
        << '}';
    post(out.str());
}
bool panelReady() { return loaded; }
bool panelScript(const wchar_t *script) {
    return testing && web && SUCCEEDED(web->ExecuteScript(script, nullptr));
}
void showPanel() { event(L"show"); }
HWND createSettings(const Config &initial) {
    if (testing)
        std::wofstream("panel.log") << L"Loading\n";
    config = initial;
    activeDisplay = initial.display;
    lastPeriod = -1;
    WNDCLASSW cls{};
    cls.lpfnWndProc = proc;
    cls.hInstance = GetModuleHandleW(nullptr);
    cls.hCursor = LoadCursorW(nullptr, IDC_ARROW);
    cls.hIcon = LoadIconW(cls.hInstance, MAKEINTRESOURCEW(1));
    cls.lpszClassName = L"WuWaSettingsWindow";
    cls.hbrBackground = (HBRUSH)GetStockObject(BLACK_BRUSH);
    RegisterClassW(&cls);
    RECT r{};
    SystemParametersInfoW(SPI_GETWORKAREA, 0, &r, 0);
    int width = r.right - r.left, height = r.bottom - r.top;
    int w = std::min(width - 64, std::max(1100, width * 2 / 3)),
        h = std::min(height - 76, std::max(730, height * 2 / 3));
    return CreateWindowExW(WS_EX_APPWINDOW, cls.lpszClassName, L"鸣潮 · 动态壁纸",
                           WS_OVERLAPPEDWINDOW | WS_CLIPCHILDREN | (testing ? 0 : WS_VISIBLE),
                           r.left + (width - w) / 2, r.top + (height - h) / 2, w, h, nullptr, nullptr,
                           cls.hInstance, nullptr);
}
} // namespace app
