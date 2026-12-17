#pragma once
#ifndef NOMINMAX
#define NOMINMAX
#endif
#ifndef WIN32_LEAN_AND_MEAN
#define WIN32_LEAN_AND_MEAN
#endif
#include <windows.h>
#include <array>
#include <vector>
#include <cstdint>

namespace xuan {
constexpr int Width = 1920, Height = 1080, TextureCount = 7;
struct Image {
    uint32_t width, height;
    std::vector<uint8_t> pixels;
};
struct Assets {
    std::array<Image, TextureCount> images;
    std::vector<uint8_t> vs, ps;
};
inline constexpr const char *Names[] = {"u_base",   "u_reflect", "u_slopes",  "u_noise",
                                        "u_strata", "u_basin",   "u_lighting"};
void init(HWND window, const Assets &assets);
void draw(float seconds);
void shutdown();
extern const char *capturePath;
void saveFrame(const void *bgra, uint32_t pitch, bool flip);
} // namespace xuan
