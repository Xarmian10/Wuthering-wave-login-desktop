#include "../common/bench.h"
#include <bgfx/bgfx.h>
#include <cstdio>
#include <cstdlib>
#include <stdexcept>
#include <cstring>
namespace xuan {
struct Callback final : bgfx::CallbackI {
    void fatal(const char *file, uint16_t line, bgfx::Fatal::Enum, const char *msg) override {
        fprintf(stderr, "bgfx fatal %s:%u %s\n", file, line, msg);
        abort();
    }
    void traceVargs(const char *, uint16_t, const char *, va_list) override {}
    void screenShot(const char *, uint32_t w, uint32_t h, uint32_t pitch, bgfx::TextureFormat::Enum,
                    const void *data, uint32_t, bool flip) override {
        if (w == Width && h == Height)
            saveFrame(data, pitch, flip);
    }
};
static Callback callback;
static bool captureRequested = false;
static bgfx::ProgramHandle program;
static bgfx::UniformHandle params, samplers[TextureCount];
static bgfx::TextureHandle textures[TextureCount];
template <class T> void append(std::vector<uint8_t> &b, T x) {
    auto p = reinterpret_cast<const uint8_t *>(&x);
    b.insert(b.end(), p, p + sizeof(x));
}
static void uniform(std::vector<uint8_t> &b, const char *name, uint8_t type, uint16_t reg, uint8_t dim) {
    uint8_t n = (uint8_t)strlen(name);
    append(b, n);
    b.insert(b.end(), name, name + n);
    append(b, type);
    append<uint16_t>(b, 1);
    append(b, reg);
    append<uint16_t>(b, 1);
    append<uint8_t>(b, 0);
    append(b, dim);
    append<uint16_t>(b, 0);
}
static bgfx::ShaderHandle shader(const std::vector<uint8_t> &dxbc, bool fragment) {
    // bgfx API 178 accepts a v14 header followed by DXBC. Both backends
    // consume the same fxc output and binding slots.
    static_assert(BGFX_API_VERSION == 178, "Review bgfx shader format before upgrading the backend");
    std::vector<uint8_t> b;
    append<uint8_t>(b, fragment ? 'F' : 'V');
    append<uint8_t>(b, 'S');
    append<uint8_t>(b, 'H');
    append<uint8_t>(b, 14);
    append<uint32_t>(b, 0);
    append<uint32_t>(b, 0);
    append<uint32_t>(b, 0);
    append<uint32_t>(b, 0);
    append<uint16_t>(b, fragment ? TextureCount + 1 : 0);
    if (fragment) {
        uniform(b, "u_params", uint8_t(bgfx::UniformType::Vec4) | 0x10, 0, 0);
        for (int i = 0; i < TextureCount; i++)
            uniform(b, Names[i], 0x30, i, 2);
    }
    append<uint32_t>(b, (uint32_t)dxbc.size());
    b.insert(b.end(), dxbc.begin(), dxbc.end());
    append<uint8_t>(b, 0);
    append<uint8_t>(b, 0);
    append<uint16_t>(b, fragment ? 16 : 0);
    auto h = bgfx::createShader(bgfx::copy(b.data(), (uint32_t)b.size()));
    if (!bgfx::isValid(h))
        throw std::runtime_error("bgfx shader creation failed");
    return h;
}
void init(HWND window, const Assets &a) {
    bgfx::renderFrame();
    bgfx::Init config;
    config.callback = &callback;
    config.type = bgfx::RendererType::Direct3D11;
    config.swapChain.nwh = window;
    config.swapChain.width = Width;
    config.swapChain.height = Height;
    config.swapChain.numBackBuffers = 2;
    config.swapChain.formatColor = bgfx::TextureFormat::BGRA8;
    config.swapChain.formatDepthStencil = bgfx::TextureFormat::Count;
#ifdef XUAN_SMALL_POOLS
    // The fullscreen triangle uses SV_VertexID, so we need no transient geometry.
    config.limits.maxEncoders = 1;
    config.limits.minTransientVbSize = 64 * 1024;
    config.limits.minTransientIbSize = 64 * 1024;
#endif
    if (!bgfx::init(config))
        throw std::runtime_error("bgfx init failed");
    params = bgfx::createUniform("u_params", bgfx::UniformType::Vec4);
    for (int i = 0; i < TextureCount; i++) {
        samplers[i] = bgfx::createUniform(Names[i], bgfx::UniformType::Sampler);
        auto &im = a.images[i];
        textures[i] = bgfx::createTexture2D((uint16_t)im.width, (uint16_t)im.height, false, 1,
                                            bgfx::TextureFormat::RGBA8, 0,
                                            bgfx::copy(im.pixels.data(), (uint32_t)im.pixels.size()));
        if (!bgfx::isValid(textures[i]) || !bgfx::isValid(samplers[i]))
            throw std::runtime_error("bgfx texture creation failed");
    }
    auto vs = shader(a.vs, false), ps = shader(a.ps, true);
    program = bgfx::createProgram(vs, ps, true);
    if (!bgfx::isValid(program))
        throw std::runtime_error("bgfx program failed");
    bgfx::setViewRect(0, 0, 0, Width, Height);
}
void draw(float seconds) {
    float p[4] = {seconds, (float)Width, (float)Height, 0};
    bgfx::setUniform(params, p);
    for (int i = 0; i < TextureCount; i++) {
        uint32_t flags = (i >= 2 && i <= 4) ? 0 : BGFX_SAMPLER_U_CLAMP | BGFX_SAMPLER_V_CLAMP;
        bgfx::setTexture((uint8_t)i, samplers[i], textures[i], flags);
    }
    bgfx::setState(BGFX_STATE_WRITE_RGB | BGFX_STATE_WRITE_A);
    bgfx::setVertexCount(3);
    bgfx::submit(0, program);
    if (capturePath && !captureRequested) {
        captureRequested = true;
        bgfx::requestScreenShot(BGFX_INVALID_HANDLE, capturePath);
    }
    bgfx::frame();
}
void shutdown() {
    for (int i = 0; i < TextureCount; i++) {
        bgfx::destroy(textures[i]);
        bgfx::destroy(samplers[i]);
    }
    bgfx::destroy(params);
    bgfx::destroy(program);
    bgfx::shutdown();
}
} // namespace xuan
