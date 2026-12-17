#pragma once
#include "api.h"
#include <algorithm>
#include <cmath>
#include <chrono>
#include <cstdint>

namespace app {
inline double utcSeconds() {
    return std::chrono::duration<double>(std::chrono::system_clock::now().time_since_epoch()).count();
}
inline int beijingDay(double utc) { return int(std::floor((utc + 28800.) / 86400.)); }
inline int activeScene(const Config &c, double utc) {
    if (!c.daily)
        return c.scene;
    return (c.scene + ((beijingDay(utc) - c.day) % 3) + 3) % 3;
}
struct Light {
    int a, b;
    float mix;
};
// Clock order is independent of the baked texture IDs.
inline std::span<const int> periods(int scene) {
    static constexpr int standard[] = {0, 1, 2, 3}, xuan[] = {4, 0, 1, 2, 5, 3};
    return scene == 2 ? std::span<const int>(xuan) : std::span<const int>(standard);
}
inline Light lightAt(const Config &c, int scene, double utc, double elapsed) {
    const int mode = c.mode[scene];
    if (mode >= 0)
        return {mode, mode, 0};
    const bool loop = mode == -2;
    const double span = loop ? c.minutes : 1440.;
    const double pos = std::fmod(loop ? elapsed / 60. + span * .1 : utc / 60. + 480., span);
    const auto order = periods(scene);
    const auto times = c.schedule(scene);
    constexpr double marks[] = {.0, .2, .54, .66}, xuanMarks[] = {0, .07, .24, .53, .62, .70};
    auto start = [&](int i) {
        return loop ? span * (scene == 2 ? xuanMarks[i] : marks[i]) : double(times[i]);
    };
    int count = int(order.size()), i = count - 1;
    for (int j = 0; j < count; j++)
        if (pos >= start(j))
            i = j;
    const double len = (i == count - 1 ? span + start(0) : start(i + 1)) - start(i);
    const double duration = loop ? std::min(span * .085, len * .65) : std::min(20., len * .5);
    const double x = std::fmod(pos - start(i) + span, span) / duration;
    if (x >= 1.)
        return {order[i], order[i], 0};
    auto ease = [](double v) { return float(v * v * (3 - 2 * v)); };
    return {order[(i + count - 1) % count], order[i], ease(x)};
}
struct Timeline {
    double last = 0, clock = 0, orbit = 0, tide = 0, wave = 0, loop = 0, frozen = 0;
    void step(const Config &c, double now, double utc) {
        const double dt = last > 0 ? std::max(0., now - last) : 0.;
        last = now;
        if (c.paused) {
            if (!frozen)
                frozen = utc;
            return;
        }
        frozen = 0;
        clock += dt;
        orbit += dt * c.vortex * .01;
        tide = std::fmod(tide + dt / c.tidePeriod, 1.);
        wave = std::fmod(wave + dt / c.wave[7], 1.);
        loop += dt;
    }
    Frame frame(const Config &c, int scene, Light l, int w, int h) const {
        Frame f{};
        f.params[0] = float(clock);
        f.params[1] = float(w);
        f.params[2] = float(h);
        f.params[3] = float(scene);
        auto add = [&](int i, float wt) {
            if (i == 4) {
                f.light[0] += .46f * wt;
                f.light[3] += .54f * wt;
            } else if (i == 5) {
                f.light[2] += .34f * wt;
                f.light[3] += .66f * wt;
            } else
                f.light[i] += wt;
        };
        add(l.a, 1 - l.mix);
        add(l.b, l.mix);
        f.blend[0] = l.mix;
        f.blend[1] = float(orbit);
        f.blend[2] = float(tide);
        f.tide[0] = float(tide);
        f.tide[1] = c.tideStyle == 2 ? 0 : c.tidePower * .01f;
        f.tide[2] = c.tideStyle == 1 ? 0 : c.tidePower * .01f;
        const auto *p = c.wave;
        float travel = 5.2f / p[6], half = travel * p[0] / 200;
        f.waveClock[0] = float(wave * p[7]);
        f.waveClock[1] = p[7];
        f.waveClock[2] = travel;
        f.waveClock[3] = half + p[4];
        f.waveBand[0] = half;
        f.waveBand[1] = travel * p[1] / 200;
        f.waveBand[2] = p[4];
        f.waveBand[3] = p[5];
        f.wave[0] = p[2] * .01f;
        f.wave[1] = p[3] * .01f;
        return f;
    }
};
} // namespace app
