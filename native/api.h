#pragma once
#ifndef NOMINMAX
#define NOMINMAX
#endif
#ifndef WIN32_LEAN_AND_MEAN
#define WIN32_LEAN_AND_MEAN
#endif
#include <windows.h>
#include <string>
#include <vector>
#include <array>
#include <span>

namespace app {
extern bool testing;
struct Config {
    int scene = 2, mode[3] = {3, -1, 3}, fps = 30, limit = 1080, minutes = 15;
    std::array<int, 4> times{395, 480, 1050, 1085};
    std::array<int, 6> xuanTimes{375, 395, 480, 1050, 1070, 1085};
    std::span<const int> schedule(int world) const {
        return world == 2 ? std::span<const int>(xuanTimes) : std::span<const int>(times);
    }
    bool daily = false, paused = false, startup = false;
    std::wstring display = L"";
    float vortex = 15, tidePeriod = 12.4f, tidePower = 100;
    int tideStyle = 0;
    float wave[8] = {26, 5, 38, 100, .4f, 1.3f, 2.45f, 4.76f};
    int day = 0;
};
inline bool chronological(std::span<const int> times) {
    int previous = -1;
    for (int time : times) {
        if (time <= previous || time >= 1440)
            return false;
        previous = time;
    }
    return true;
}
struct Display {
    std::wstring id;
    int number;
    RECT bounds, work;
};
Config loadConfig(const std::wstring &path);
void saveConfig(const std::wstring &path, const Config &c);
struct Shell {
    HWND parent = nullptr, after = nullptr;
};
Shell locate(bool request);
bool attach(Shell shell, HWND w, RECT bounds);
bool attached(Shell shell, HWND w);
bool mounted(Shell shell, HWND w, const RECT &bounds);
bool showWallpaper(Shell shell, HWND w, const RECT &bounds);
int visiblePercent(RECT work);
std::vector<Display> displays();
HWND createSettings(const Config &initial);
void preview(HWND hwnd, const Config &config);
bool apply(const Config &config);
void closed();
void seek(bool wave, double fraction);
void panelTick(int period, double wave, double tide);
void showPanel();
bool panelReady();
bool panelScript(const wchar_t *script);
bool wallpaperActive();
void refreshPanelStatus();

struct Frame {
    float params[4], light[4], blend[4], tide[4], waveClock[4], waveBand[4], wave[4];
};
void render(HWND w, int width, int height, int limit, int scene, int current, int next,
            const Frame &frame, const wchar_t *bmp = nullptr);
void release(HWND w);
void shutdown();
} // namespace app
