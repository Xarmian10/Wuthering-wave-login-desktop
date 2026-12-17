#include "bench.h"
#include <algorithm>
#include <chrono>
#include <cmath>
#include <cstdio>
#include <fstream>
#include <filesystem>
#include <stdexcept>
#include <string>
#include <psapi.h>

namespace xuan {
namespace fs = std::filesystem;
using Clock = std::chrono::steady_clock;
const char *capturePath = nullptr;
static bool captured = false;
static bool running = true;
static fs::path assetPath;

void saveFrame(const void *bgra, uint32_t pitch, bool flip) {
    BITMAPFILEHEADER fh = {};
    BITMAPINFOHEADER ih = {};
    fh.bfType = 0x4d42;
    fh.bfOffBits = sizeof(fh) + sizeof(ih);
    fh.bfSize = fh.bfOffBits + Width * Height * 4;
    ih.biSize = sizeof(ih);
    ih.biWidth = Width;
    ih.biHeight = -Height;
    ih.biPlanes = 1;
    ih.biBitCount = 32;
    ih.biCompression = BI_RGB;
    std::ofstream out(capturePath, std::ios::binary);
    out.exceptions(std::ios::failbit | std::ios::badbit);
    out.write((const char *)&fh, sizeof(fh));
    out.write((const char *)&ih, sizeof(ih));
    for (int y = 0; y < Height; y++)
        out.write((const char *)bgra + pitch * (flip ? Height - 1 - y : y), Width * 4);
    captured = true;
}
static std::vector<uint8_t> bytes(const char *name) {
    std::ifstream stream(assetPath / name, std::ios::binary | std::ios::ate);
    if (!stream)
        throw std::runtime_error(std::string("Cannot open ") + name);
    std::vector<uint8_t> data((size_t)stream.tellg());
    stream.seekg(0);
    stream.read((char *)data.data(), data.size());
    return data;
}
static Assets load() {
    Assets a;
    for (int i = 0; i < TextureCount; ++i) {
        auto &image = a.images[i];
        std::ifstream in(assetPath / (std::string(Names[i]) + ".rgba"), std::ios::binary);
        in.exceptions(std::ios::failbit | std::ios::badbit);
        in.read((char *)&image.width, 4);
        in.read((char *)&image.height, 4);
        image.pixels.resize(size_t(image.width) * image.height * 4);
        in.read((char *)image.pixels.data(), image.pixels.size());
    }
    a.vs = bytes("vs.cso");
    a.ps = bytes("ps.cso");
    return a;
}
static LRESULT CALLBACK handle(HWND w, UINT msg, WPARAM wp, LPARAM lp) {
    if (msg == WM_CLOSE || (msg == WM_KEYDOWN && wp == VK_ESCAPE)) {
        running = false;
        return 0;
    }
    if (msg == WM_ERASEBKGND)
        return 1;
    return DefWindowProcW(w, msg, wp, lp);
}
static bool pump() {
    MSG m;
    while (PeekMessageW(&m, nullptr, 0, 0, PM_REMOVE)) {
        TranslateMessage(&m);
        DispatchMessageW(&m);
    }
    return running;
}
static uint64_t ticks(FILETIME t) { return (uint64_t(t.dwHighDateTime) << 32) | t.dwLowDateTime; }
static uint64_t cpu() {
    FILETIME c, e, k, u;
    GetProcessTimes(GetCurrentProcess(), &c, &e, &k, &u);
    return ticks(k) + ticks(u);
}
static uint64_t utc() {
    FILETIME t;
    GetSystemTimePreciseAsFileTime(&t);
    return ticks(t);
}
static double ms(Clock::duration d) { return std::chrono::duration<double, std::milli>(d).count(); }
static void waitUntil(HANDLE timer, Clock::time_point target) {
    auto remaining = std::chrono::duration_cast<std::chrono::nanoseconds>(target - Clock::now()).count();
    if (remaining <= 0)
        return;
    LARGE_INTEGER t;
    t.QuadPart = -std::max<int64_t>(1, remaining / 100);
    if (!SetWaitableTimer(timer, &t, 0, nullptr, nullptr, FALSE))
        throw std::runtime_error("waitable timer");
    WaitForSingleObject(timer, INFINITE);
}
// --run <seconds> <warmup> <fps> <prefix> <monitor-x>
// --capture <bmp> <scene-seconds> or launch without arguments for a live preview.
static int execute(int argc, char **argv) {
    SetThreadDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
    wchar_t path[MAX_PATH];
    GetModuleFileNameW(nullptr, path, MAX_PATH);
    assetPath = fs::path(path).parent_path() / L"assets";
    const bool measure = argc == 7 && std::string(argv[1]) == "--run";
    const bool shot = argc == 4 && std::string(argv[1]) == "--capture";
    if (argc != 1 && !measure && !shot)
        throw std::runtime_error(
            "usage: --run seconds warmup fps prefix monitorX | --capture file.bmp time");
    const int seconds = measure ? std::stoi(argv[2]) : 0, warm = measure ? std::stoi(argv[3]) : 0;
    const int fps = measure ? std::stoi(argv[4]) : 30;
    if (measure && (seconds < 1 || warm < 1 || fps < 1 || fps > 240))
        throw std::runtime_error("Invalid timing parameters");
    MONITORINFO mi = {sizeof(mi)};
    GetMonitorInfoW(MonitorFromPoint({measure ? std::stoi(argv[6]) : 0, 0}, MONITOR_DEFAULTTONEAREST),
                    &mi);
    RECT area = mi.rcWork;
    const int w = area.right - area.left, h = area.bottom - area.top;
    WNDCLASSW wc = {};
    wc.lpfnWndProc = handle;
    wc.hInstance = GetModuleHandleW(nullptr);
    wc.lpszClassName = L"XuanSceneStudy";
    wc.hCursor = LoadCursor(nullptr, IDC_ARROW);
    if (!RegisterClassW(&wc))
        throw std::runtime_error("RegisterClass");
    HWND matte = nullptr;
    if (measure) {
        // This opaque, non-activating background triggers the existing wallpaper's
        // per-display pause rule without changing its settings or process.
        matte =
            CreateWindowExW(WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE, L"STATIC", L"", WS_POPUP | SS_BLACKRECT,
                            area.left, area.top, w, h, nullptr, nullptr, wc.hInstance, nullptr);
        SetWindowPos(matte, HWND_BOTTOM, 0, 0, 0, 0,
                     SWP_SHOWWINDOW | SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE);
    }
    HWND win = CreateWindowExW(measure || shot ? WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE : 0,
                               wc.lpszClassName, L"Xuanfang  |  D3D11  1920 x 1080  |  Esc", WS_POPUP,
                               area.left + (w - Width) / 2, area.top + (h - Height) / 2, Width, Height,
                               matte, nullptr, wc.hInstance, nullptr);
    if (!win)
        throw std::runtime_error("CreateWindow");
    if (measure || shot)
        SetWindowPos(win, HWND_BOTTOM, 0, 0, 0, 0,
                     SWP_SHOWWINDOW | SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE);
    else
        ShowWindow(win, SW_SHOW);
    init(win, load());
    HANDLE timer = CreateWaitableTimerExW(nullptr, nullptr, 0x2, TIMER_ALL_ACCESS);
    if (!timer)
        timer = CreateWaitableTimerW(nullptr, FALSE, nullptr);
    std::vector<double> ends, cost;
    if (measure) {
        ends.reserve(seconds * fps);
        cost.reserve(seconds * fps);
    }
    const auto step = [fps](int i) { return std::chrono::nanoseconds(1000000000LL * i / fps); };
    auto origin = Clock::now();
    for (int i = 0; i < warm * fps && pump(); i++) {
        waitUntil(timer, origin + step(i));
        draw((i - warm * fps) / float(fps) + 12.f * std::ceil(warm / 12.f));
    }
    waitUntil(timer, origin + step(warm * fps));
    const auto beginCpu = cpu(), beginTime = utc();
    origin = Clock::now();
    int skipped = 0;
    for (int i = 0; pump(); i++) {
        if (measure && i >= seconds * fps)
            break;
        if (shot && i >= 40)
            break;
        waitUntil(timer, origin + step(i));
        auto now = Clock::now();
        if (measure) {
            const int slot = int(ms(now - origin) * fps / 1000);
            if (slot > i) {
                skipped += std::min(slot, seconds * fps) - i;
                i = slot;
            }
            if (i >= seconds * fps)
                break;
        }
        if (shot && i == 7)
            capturePath = argv[2];
        draw(shot ? std::stof(argv[3]) : float(i) / fps);
        if (shot && captured)
            break;
        if (measure) {
            auto end = Clock::now();
            ends.push_back(ms(end - origin));
            cost.push_back(ms(end - now));
        }
    }
    if (measure && running) {
        waitUntil(timer, origin + step(seconds * fps));
        const double elapsed = ms(Clock::now() - origin);
        const auto endTime = utc(), usedCpu = cpu() - beginCpu;
        const std::string prefix = argv[5];
        std::ofstream f(prefix + ".frames.csv");
        f.exceptions(std::ios::failbit | std::ios::badbit);
        f.precision(12);
        f << "end_ms,submit_ms\n";
        for (size_t j = 0; j < ends.size(); j++)
            f << ends[j] << "," << cost[j] << "\n";
        std::ofstream summary(prefix + ".run.csv");
        summary.exceptions(std::ios::failbit | std::ios::badbit);
        summary.precision(14);
        summary << "pid,start,end,elapsed_ms,fps,skipped,cpu_pct,logical\n"
                << GetCurrentProcessId() << "," << beginTime << "," << endTime << "," << elapsed << ","
                << ends.size() * 1000 / elapsed << "," << skipped << ","
                << usedCpu / 10000. / elapsed * 100 / GetActiveProcessorCount(ALL_PROCESSOR_GROUPS)
                << "," << GetActiveProcessorCount(ALL_PROCESSOR_GROUPS) << "\n";
    }
    shutdown();
    CloseHandle(timer);
    DestroyWindow(win);
    if (matte)
        DestroyWindow(matte);
    if (shot && !captured)
        throw std::runtime_error("No capture callback");
    return running || !measure ? 0 : 3;
}
} // namespace xuan
int main(int argc, char **argv) {
    try {
        return xuan::execute(argc, argv);
    } catch (const std::exception &e) {
        std::fprintf(stderr, "%s\n", e.what());
        return 1;
    }
}
