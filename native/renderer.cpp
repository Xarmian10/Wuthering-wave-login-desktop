#include "api.h"
#include <d3d11.h>
#include <dxgi1_2.h>
#include <wincodec.h>
#include <wrl/client.h>
#include "Graphics/GraphicsEngineD3D11/interface/EngineFactoryD3D11.h"
#include "Graphics/GraphicsEngineD3D11/interface/RenderDeviceD3D11.h"
#include "Graphics/GraphicsEngineD3D11/interface/DeviceContextD3D11.h"
#include "Graphics/GraphicsEngineD3D11/interface/TextureD3D11.h"
#include "Graphics/GraphicsEngine/interface/Buffer.h"
#include "Graphics/GraphicsEngine/interface/ShaderResourceBinding.h"
#include "Graphics/GraphicsEngine/interface/PipelineState.h"
#include "Common/interface/RefCntAutoPtr.hpp"
#include <algorithm>
#include <cmath>
#include <fstream>
#include <memory>
#include <stdexcept>
#include <string>
#include <vector>
#include <array>
#include <map>
using namespace Diligent;
using Microsoft::WRL::ComPtr;
namespace {
void require(bool ok, const char *error) {
    if (!ok)
        throw std::runtime_error(error);
}
struct Image {
    UINT width = 0, height = 0;
    std::vector<uint8_t> pixels;
};
Image loadImage(const std::wstring &filename, UINT limit) {
    ComPtr<IWICImagingFactory> factory;
    HRESULT hr =
        CoCreateInstance(CLSID_WICImagingFactory, nullptr, CLSCTX_INPROC_SERVER, IID_PPV_ARGS(&factory));
    require(SUCCEEDED(hr), "WIC factory failed");
    ComPtr<IWICBitmapDecoder> decoder;
    hr = factory->CreateDecoderFromFilename(filename.c_str(), nullptr, GENERIC_READ,
                                            WICDecodeMetadataCacheOnDemand, &decoder);
    require(SUCCEEDED(hr), "WIC image open failed");
    ComPtr<IWICBitmapFrameDecode> frame;
    hr = decoder->GetFrame(0, &frame);
    require(SUCCEEDED(hr), "WIC frame failed");
    UINT w = 0, h = 0;
    frame->GetSize(&w, &h);
    require(w && h, "Image dimensions are zero");
    double scale = std::min(1.0, std::sqrt(double(limit) * limit * 16.0 / 9.0 / (double(w) * h)));
    UINT nw = std::max(1u, UINT(std::round(w * scale))), nh = std::max(1u, UINT(std::round(h * scale)));
    ComPtr<IWICBitmapSource> source;
    if (nw != w || nh != h) {
        ComPtr<IWICBitmapScaler> scaler;
        hr = factory->CreateBitmapScaler(&scaler);
        require(SUCCEEDED(hr), "WIC scaler failed");
        hr = scaler->Initialize(frame.Get(), nw, nh, WICBitmapInterpolationModeFant);
        require(SUCCEEDED(hr), "WIC scaling failed");
        scaler.As(&source);
    } else
        frame.As(&source);
    ComPtr<IWICFormatConverter> convert;
    hr = factory->CreateFormatConverter(&convert);
    require(SUCCEEDED(hr), "WIC converter failed");
    hr = convert->Initialize(source.Get(), GUID_WICPixelFormat32bppRGBA, WICBitmapDitherTypeNone,
                             nullptr, 0, WICBitmapPaletteTypeCustom);
    require(SUCCEEDED(hr), "WIC conversion failed");
    Image result;
    result.width = nw;
    result.height = nh;
    result.pixels.resize(size_t(nw) * nh * 4);
    hr = convert->CopyPixels(nullptr, nw * 4, UINT(result.pixels.size()), result.pixels.data());
    require(SUCCEEDED(hr), "WIC pixel copy failed");
    return result;
}
void writeBmp(const wchar_t *path, const void *pixels, UINT width, UINT height, UINT pitch) {
    BITMAPFILEHEADER fh{};
    BITMAPINFOHEADER ih{};
    fh.bfType = 0x4d42;
    fh.bfOffBits = sizeof(fh) + sizeof(ih);
    fh.bfSize = fh.bfOffBits + width * height * 4;
    ih.biSize = sizeof(ih);
    ih.biWidth = width;
    ih.biHeight = -LONG(height);
    ih.biPlanes = 1;
    ih.biBitCount = 32;
    ih.biCompression = BI_RGB;
    std::ofstream out(path, std::ios::binary);
    require(bool(out), "BMP open failed");
    out.write((const char *)&fh, sizeof(fh));
    out.write((const char *)&ih, sizeof(ih));
    for (UINT y = 0; y < height; ++y)
        out.write((const char *)pixels + size_t(y) * pitch, width * 4);
    require(bool(out), "BMP write failed");
}
} // namespace
namespace {
constexpr int N = 12;
const char *names[N] = {"u_base",        "u_reflect", "u_slopes",   "u_noise",
                        "u_strata",      "u_basin",   "u_lighting", "u_next",
                        "u_nextReflect", "u_mask",    "u_shore",    "u_liveMirror"};
struct SkyPass {
    RefCntAutoPtr<IPipelineState> pipeline;
    RefCntAutoPtr<IShaderResourceBinding> binding;
    RefCntAutoPtr<IBuffer> vertices, indices;
    Uint32 count = 0;
    // The reflection has a fixed projection. All displays at the same
    // animation time and lighting can sample one shared render target.
    std::array<float, 6> mirrorState{-1.f};
};
struct Core {
    std::unique_ptr<SkyPass> sky;
    HMODULE library = nullptr;
    IEngineFactoryD3D11 *factory = nullptr;
    RefCntAutoPtr<IRenderDevice> device;
    RefCntAutoPtr<IDeviceContext> context;
    RefCntAutoPtr<IPipelineState> pipeline;
    RefCntAutoPtr<IShaderResourceBinding> binding;
    RefCntAutoPtr<IBuffer> frame;
    std::array<RefCntAutoPtr<ITexture>, N> textures;
    // The scene is rendered at the requested pixel budget. DXGI scales it to
    // the full client rectangle, including when Explorer hosts a child HWND.
    struct Output {
        ComPtr<IDXGISwapChain1> swap;
        RefCntAutoPtr<ITexture> backBuffer;
    };
    std::map<HWND, Output> windows;
    std::vector<uint8_t> bytes(const std::wstring &path) {
        std::ifstream in(path, std::ios::binary | std::ios::ate);
        require(bool(in), "shader open failed");
        auto n = in.tellg();
        require(n > 0, "shader is empty");
        std::vector<uint8_t> b(static_cast<size_t>(n));
        in.seekg(0);
        in.read((char *)b.data(), b.size());
        require(bool(in), "shader read failed");
        return b;
    }
    void setup(const std::wstring &shaderDirectory) {
        library = LoadLibraryW(L"GraphicsEngineD3D11.dll");
        require(library, "Diligent library missing");
        auto get = (GetEngineFactoryD3D11Type)GetProcAddress(library, "GetEngineFactoryD3D11");
        require(get, "Diligent factory missing");
        factory = get();
        EngineD3D11CreateInfo ci;
        factory->CreateDeviceAndContextsD3D11(ci, &device, &context);
        require(device && context, "Diligent device failed");
        BufferDesc bd;
        bd.Name = "Frame";
        bd.Size = sizeof(app::Frame);
        bd.Usage = USAGE_DYNAMIC;
        bd.BindFlags = BIND_UNIFORM_BUFFER;
        bd.CPUAccessFlags = CPU_ACCESS_WRITE;
        device->CreateBuffer(bd, nullptr, &frame);
        require(frame, "Frame creation failed");
        createPipeline(shaderDirectory + L"/", names, N, false, pipeline, binding);
    }
    void createPipeline(const std::wstring &prefix, const char *const *slots, int count, bool mesh,
                        RefCntAutoPtr<IPipelineState> &pso, RefCntAutoPtr<IShaderResourceBinding> &srb) {
        auto vb = bytes(prefix + L"vs.cso"), pb = bytes(prefix + L"ps.cso");
        RefCntAutoPtr<IShader> vs, ps;
        ShaderCreateInfo sh;
        sh.Desc.UseCombinedTextureSamplers = True;
        sh.Desc.ShaderType = SHADER_TYPE_VERTEX;
        sh.ByteCode = vb.data();
        sh.ByteCodeSize = vb.size();
        device->CreateShader(sh, &vs);
        sh.Desc.ShaderType = SHADER_TYPE_PIXEL;
        sh.ByteCode = pb.data();
        sh.ByteCodeSize = pb.size();
        device->CreateShader(sh, &ps);
        require(vs && ps, "Shader creation failed");
        GraphicsPipelineStateCreateInfo p;
        p.PSODesc.Name = mesh ? "Rinascita sky" : "wallpaper";
        p.PSODesc.PipelineType = PIPELINE_TYPE_GRAPHICS;
        p.pVS = vs;
        p.pPS = ps;
        p.GraphicsPipeline.NumRenderTargets = 1;
        p.GraphicsPipeline.RTVFormats[0] = TEX_FORMAT_BGRA8_UNORM;
        p.GraphicsPipeline.PrimitiveTopology = PRIMITIVE_TOPOLOGY_TRIANGLE_LIST;
        p.GraphicsPipeline.RasterizerDesc.CullMode = CULL_MODE_NONE;
        p.GraphicsPipeline.DepthStencilDesc.DepthEnable = False;
        p.PSODesc.ResourceLayout.DefaultVariableType = SHADER_RESOURCE_VARIABLE_TYPE_MUTABLE;
        LayoutElement layout[] = {
            {0, 0, 3, VT_FLOAT32, False}, {1, 0, 2, VT_FLOAT32, False}, {2, 0, 1, VT_FLOAT32, False}};
        if (mesh) {
            p.GraphicsPipeline.InputLayout.LayoutElements = layout;
            p.GraphicsPipeline.InputLayout.NumElements = 3;
            auto &blend = p.GraphicsPipeline.BlendDesc.RenderTargets[0];
            blend.BlendEnable = True;
            blend.SrcBlend = blend.SrcBlendAlpha = BLEND_FACTOR_ONE;
            blend.DestBlend = blend.DestBlendAlpha = BLEND_FACTOR_INV_SRC_ALPHA;
        }
        std::vector<ImmutableSamplerDesc> samplers(count);
        for (int i = 0; i < count; i++) {
            samplers[i].ShaderStages = SHADER_TYPE_PIXEL;
            samplers[i].SamplerOrTextureName = slots[i];
            auto &s = samplers[i].Desc;
            s.MinFilter = FILTER_TYPE_LINEAR;
            s.MagFilter = FILTER_TYPE_LINEAR;
            s.MipFilter = mesh ? FILTER_TYPE_LINEAR : FILTER_TYPE_POINT;
            const bool repeat = mesh ? i == 2 : (i >= 2 && i <= 4);
            s.AddressU = s.AddressV = s.AddressW = repeat ? TEXTURE_ADDRESS_WRAP : TEXTURE_ADDRESS_CLAMP;
        }
        p.PSODesc.ResourceLayout.ImmutableSamplers = samplers.data();
        p.PSODesc.ResourceLayout.NumImmutableSamplers = count;
        device->CreateGraphicsPipelineState(p, &pso);
        require(pso, "Pipeline creation failed");
        pso->CreateShaderResourceBinding(&srb, true);
        require(srb, "Binding creation failed");
        for (auto stage : {SHADER_TYPE_PIXEL, SHADER_TYPE_VERTEX}) {
            if (stage == SHADER_TYPE_VERTEX && !mesh)
                continue;
            auto *v = srb->GetVariableByName(stage, "Frame");
            require(v, "Frame variable missing");
            v->Set(frame);
        }
    }
    RefCntAutoPtr<ITexture> texture(const Image &a, const char *name, bool mipmaps = false) {
        TextureDesc td;
        td.Name = name;
        td.Type = RESOURCE_DIM_TEX_2D;
        td.Width = a.width;
        td.Height = a.height;
        td.Format = TEX_FORMAT_RGBA8_UNORM;
        td.MipLevels = 1;
        td.Usage = USAGE_IMMUTABLE;
        td.BindFlags = BIND_SHADER_RESOURCE;
        TextureSubResData sub{a.pixels.data(), a.width * 4};
        TextureData data{&sub, 1};
        RefCntAutoPtr<ITexture> t;
        if (mipmaps) {
            td.MipLevels = 0;
            td.Usage = USAGE_DEFAULT;
            td.BindFlags = BIND_SHADER_RESOURCE | BIND_RENDER_TARGET;
            td.MiscFlags = MISC_TEXTURE_FLAG_GENERATE_MIPS;
            device->CreateTexture(td, nullptr, &t);
            require(t, "Sky texture creation failed");
            context->UpdateTexture(t, 0, 0, Box(0, a.width, 0, a.height), sub,
                                   RESOURCE_STATE_TRANSITION_MODE_TRANSITION,
                                   RESOURCE_STATE_TRANSITION_MODE_TRANSITION);
            context->GenerateMips(t->GetDefaultView(TEXTURE_VIEW_SHADER_RESOURCE));
        } else
            device->CreateTexture(td, &data, &t);
        require(t, "Texture creation failed");
        return t;
    }
    void bind(int i, RefCntAutoPtr<ITexture> t) {
        auto *v = binding->GetVariableByName(SHADER_TYPE_PIXEL, names[i]);
        require(v, "Texture variable missing");
        v->Set(t->GetDefaultView(TEXTURE_VIEW_SHADER_RESOURCE),
               SET_SHADER_RESOURCE_FLAG_ALLOW_OVERWRITE);
        textures[i] = t;
    }
    void setupSky(const std::wstring &dir, const Image &horizon) {
        sky = std::make_unique<SkyPass>();
        const char *slots[] = {"skyMap", "skyline", "noiseMap", "terrain"};
        createPipeline(dir + L"/sky-", slots, 4, true, sky->pipeline, sky->binding);
        auto map = texture(loadImage(dir + L"/rinascita-sky.png", 65535), slots[0], true);
        auto line = texture(horizon, slots[1]);
        ITexture *sources[] = {map, line, textures[3], textures[9]};
        for (int i = 0; i < 4; ++i) {
            auto *v = sky->binding->GetVariableByName(SHADER_TYPE_PIXEL, slots[i]);
            require(v, "Sky texture variable missing");
            v->Set(sources[i]->GetDefaultView(TEXTURE_VIEW_SHADER_RESOURCE));
        }
        auto buffer = [&](const wchar_t *file, Diligent::BIND_FLAGS flags, RefCntAutoPtr<IBuffer> &out) {
            auto data = bytes(dir + file);
            BufferDesc desc;
            desc.Size = data.size();
            desc.BindFlags = flags;
            desc.Usage = USAGE_IMMUTABLE;
            BufferData init{data.data(), data.size()};
            device->CreateBuffer(desc, &init, &out);
            require(out, "Sky mesh creation failed");
        };
        buffer(L"/sky.vb", BIND_VERTEX_BUFFER, sky->vertices);
        buffer(L"/sky.ib", BIND_INDEX_BUFFER, sky->indices);
        sky->count = Uint32(sky->indices->GetDesc().Size / sizeof(Uint32));
        TextureDesc td;
        td.Name = "Sky reflection";
        td.Type = RESOURCE_DIM_TEX_2D;
        td.Width = 1280;
        td.Height = 720;
        td.Format = TEX_FORMAT_BGRA8_UNORM;
        td.BindFlags = BIND_RENDER_TARGET | BIND_SHADER_RESOURCE;
        RefCntAutoPtr<ITexture> mirror;
        device->CreateTexture(td, nullptr, &mirror);
        require(mirror, "Sky reflection creation failed");
        bind(11, mirror);
    }
    void releaseSky() {
        if (sky) {
            context->SetVertexBuffers(0, 0, nullptr, nullptr, RESOURCE_STATE_TRANSITION_MODE_NONE,
                                      SET_VERTEX_BUFFERS_FLAG_RESET);
            context->SetIndexBuffer(nullptr, 0, RESOURCE_STATE_TRANSITION_MODE_NONE);
            sky.reset();
        }
        bind(11, textures[2]);
    }
    void drawSky() {
        context->SetPipelineState(sky->pipeline);
        context->CommitShaderResources(sky->binding, RESOURCE_STATE_TRANSITION_MODE_TRANSITION);
        IBuffer *vb = sky->vertices;
        Uint64 offset = 0;
        context->SetVertexBuffers(0, 1, &vb, &offset, RESOURCE_STATE_TRANSITION_MODE_TRANSITION,
                                  SET_VERTEX_BUFFERS_FLAG_RESET);
        context->SetIndexBuffer(sky->indices, 0, RESOURCE_STATE_TRANSITION_MODE_TRANSITION);
        DrawIndexedAttribs draw;
        draw.NumIndices = sky->count;
        draw.IndexType = VT_UINT32;
        context->DrawIndexed(draw);
    }
    void prepare(HWND window, UINT width, UINT height) {
        auto &output = windows[window];
        if (output.backBuffer) {
            auto &desc = output.backBuffer->GetDesc();
            if (desc.Width == width && desc.Height == height)
                return;
        }
        RefCntAutoPtr<IRenderDeviceD3D11> native{device, IID_RenderDeviceD3D11};
        require(native, "D3D11 device unavailable");
        if (!output.swap) {
            // Diligent 2.5.6's Win32 factory fixes Scaling to DXGI_SCALING_NONE.
            // Choose the presentation mode here and keep the rendering inside Diligent.
            auto *d3d = native->GetD3D11Device();
            ComPtr<IDXGIDevice> dxDevice;
            ComPtr<IDXGIAdapter> adapter;
            ComPtr<IDXGIFactory2> dxFactory;
            require(SUCCEEDED(d3d->QueryInterface(IID_PPV_ARGS(&dxDevice))) &&
                        SUCCEEDED(dxDevice->GetAdapter(&adapter)) &&
                        SUCCEEDED(adapter->GetParent(IID_PPV_ARGS(&dxFactory))),
                    "DXGI factory unavailable");
            DXGI_SWAP_CHAIN_DESC1 sd{};
            sd.Width = width;
            sd.Height = height;
            sd.Format = DXGI_FORMAT_B8G8R8A8_UNORM;
            sd.SampleDesc.Count = 1;
            sd.BufferUsage = DXGI_USAGE_RENDER_TARGET_OUTPUT;
            sd.BufferCount = 2;
            sd.Scaling = DXGI_SCALING_STRETCH;
            sd.SwapEffect = DXGI_SWAP_EFFECT_FLIP_SEQUENTIAL;
            require(SUCCEEDED(dxFactory->CreateSwapChainForHwnd(d3d, window, &sd, nullptr, nullptr,
                                                                &output.swap)),
                    "Swapchain creation failed");
            dxFactory->MakeWindowAssociation(window, DXGI_MWA_NO_ALT_ENTER);
        } else {
            output.backBuffer.Release();
            require(SUCCEEDED(output.swap->ResizeBuffers(0, width, height, DXGI_FORMAT_UNKNOWN, 0)),
                    "Swapchain resize failed");
        }
        ComPtr<ID3D11Texture2D> buffer;
        require(SUCCEEDED(output.swap->GetBuffer(0, IID_PPV_ARGS(&buffer))), "Back buffer unavailable");
        native->CreateTexture2DFromD3DResource(buffer.Get(), RESOURCE_STATE_UNDEFINED,
                                               &output.backBuffer);
        require(output.backBuffer && output.backBuffer->GetDefaultView(TEXTURE_VIEW_RENDER_TARGET),
                "Diligent back buffer import failed");
    }
    void remove(HWND window) { windows.erase(window); }
    void upload(app::Frame frameData, const TextureDesc &d, bool reflected) {
        void *mapped = nullptr;
        context->MapBuffer(frame, MAP_WRITE, MAP_FLAG_DISCARD, mapped);
        require(mapped, "Frame map failed");
        frameData.params[1] = float(d.Width);
        frameData.params[2] = float(d.Height);
        frameData.blend[3] = reflected ? 1.f : 0.f;
        memcpy(mapped, &frameData, sizeof(frameData));
        context->UnmapBuffer(frame, MAP_WRITE);
    }
    void render(HWND window, const app::Frame &input, const wchar_t *capture) {
        auto it = windows.find(window);
        require(it != windows.end(), "Unknown window");
        auto &output = it->second;
        const std::array<float, 6> mirrorState{input.params[0], input.blend[1], input.light[0],
                                               input.light[1],  input.light[2], input.light[3]};
        if (sky && sky->mirrorState != mirrorState) {
            upload(input, textures[11]->GetDesc(), true);
            auto *target = textures[11]->GetDefaultView(TEXTURE_VIEW_RENDER_TARGET);
            context->SetRenderTargets(1, &target, nullptr, RESOURCE_STATE_TRANSITION_MODE_TRANSITION);
            float clear[4]{};
            context->ClearRenderTarget(target, clear, RESOURCE_STATE_TRANSITION_MODE_TRANSITION);
            drawSky();
            sky->mirrorState = mirrorState;
        }
        upload(input, output.backBuffer->GetDesc(), false);
        auto *rt = output.backBuffer->GetDefaultView(TEXTURE_VIEW_RENDER_TARGET);
        context->SetRenderTargets(1, &rt, nullptr, RESOURCE_STATE_TRANSITION_MODE_TRANSITION);
        context->SetPipelineState(pipeline);
        context->CommitShaderResources(binding, RESOURCE_STATE_TRANSITION_MODE_TRANSITION);
        DrawAttribs draw;
        draw.NumVertices = 3;
        context->Draw(draw);
        if (sky)
            drawSky();
        if (capture) {
            RefCntAutoPtr<IRenderDeviceD3D11> nd{device, IID_RenderDeviceD3D11};
            RefCntAutoPtr<IDeviceContextD3D11> nc{context, IID_DeviceContextD3D11};
            RefCntAutoPtr<ITextureD3D11> nt{rt->GetTexture(), IID_TextureD3D11};
            require(nd && nc && nt, "Capture interfaces failed");
            ComPtr<ID3D11Texture2D> source;
            HRESULT hr = nt->GetD3D11Texture()->QueryInterface(IID_PPV_ARGS(&source));
            require(SUCCEEDED(hr), "Capture source failed");
            D3D11_TEXTURE2D_DESC desc;
            source->GetDesc(&desc);
            desc.Usage = D3D11_USAGE_STAGING;
            desc.BindFlags = 0;
            desc.CPUAccessFlags = D3D11_CPU_ACCESS_READ;
            desc.MiscFlags = 0;
            ComPtr<ID3D11Texture2D> staging;
            hr = nd->GetD3D11Device()->CreateTexture2D(&desc, nullptr, &staging);
            require(SUCCEEDED(hr), "Capture staging failed");
            auto *native = nc->GetD3D11DeviceContext();
            native->CopyResource(staging.Get(), source.Get());
            D3D11_MAPPED_SUBRESOURCE m{};
            hr = native->Map(staging.Get(), 0, D3D11_MAP_READ, 0, &m);
            require(SUCCEEDED(hr), "Capture map failed");
            try {
                writeBmp(capture, m.pData, desc.Width, desc.Height, m.RowPitch);
            } catch (...) {
                native->Unmap(staging.Get(), 0);
                throw;
            }
            native->Unmap(staging.Get(), 0);
        }
        // Present unbinds flip-model buffers. Keep the Diligent state cache in sync.
        context->SetRenderTargets(0, nullptr, nullptr, RESOURCE_STATE_TRANSITION_MODE_NONE);
        context->FinishFrame();
        require(SUCCEEDED(output.swap->Present(0, 0)), "DXGI present failed");
    }
    ~Core() {
        sky.reset();
        windows.clear();
        for (auto &t : textures)
            t.Release();
        frame.Release();
        binding.Release();
        pipeline.Release();
        context.Release();
        device.Release();
        if (library)
            FreeLibrary(library);
    }
};
} // namespace

namespace app {
namespace {
std::unique_ptr<Core> core;
std::wstring assets;
int oldScene = -1, oldCurrent = -1, oldNext = -1, oldLimit = -1;
std::wstring basepath() {
    wchar_t path[32768];
    DWORD n = GetModuleFileNameW(nullptr, path, 32768);
    require(n > 0 && n < 32768, "Executable path failed");
    std::wstring s(path, n);
    auto pos = s.find_last_of(L"\\/");
    return s.substr(0, pos) + L"\\assets";
}
Image rawImage(const std::wstring &path) {
    std::ifstream in(path, std::ios::binary);
    require(bool(in), "Raw texture open failed");
    Image out;
    in.read((char *)&out.width, 4);
    in.read((char *)&out.height, 4);
    require(bool(in) && out.width && out.height && out.width <= 16384 && out.height <= 16384,
            "Invalid raw texture dimensions");
    out.pixels.resize(size_t(out.width) * out.height * 4);
    in.read((char *)out.pixels.data(), out.pixels.size());
    require(bool(in), "Raw texture read failed");
    return out;
}
void ensureCore() {
    if (core)
        return;
    assets = basepath();
    auto next = std::make_unique<Core>();
    next->setup(assets);
    const wchar_t *raw[] = {L"u_slopes.rgba", L"u_noise.rgba", L"u_basin.rgba", L"u_shore.rgba"};
    int slots[] = {2, 3, 5, 10};
    for (int i = 0; i < 4; i++)
        next->bind(slots[i], next->texture(rawImage(assets + L"\\" + raw[i]), names[slots[i]]));
    core = std::move(next);
}
void setPicture(int slot, const std::wstring &path, UINT limit) {
    auto img = loadImage(path, limit);
    core->bind(slot, core->texture(img, names[slot]));
}
void updateTextures(int scene, int current, int next, int limit) {
    require(scene >= 0 && scene <= 2 && current >= 0 && current <= 5 && next >= 0 && next <= 5,
            "Invalid scene or lighting period");
    auto stem = assets + L"\\" + std::to_wstring(scene) + L"-";

    // Only the mountain and crystal scenes sample rock detail and valley lighting.
    // Bind an existing view for the unused slots in the coastal scene.
    if (oldScene < 0 || (scene == 0) != (oldScene == 0)) {
        auto material = [&](int slot, const wchar_t *file) {
            if (scene == 0)
                core->bind(slot, core->textures[2]);
            else
                core->bind(slot, core->texture(rawImage(assets + file), names[slot]));
        };
        material(4, L"\\u_strata.rgba");
        material(6, L"\\u_lighting.rgba");
    }
    if (scene != oldScene) {
        auto im = rawImage(assets + L"\\" + std::to_wstring(scene) + L"-mask.rgba");
        core->bind(9, core->texture(im, names[9]));
        if (scene == 0)
            core->setupSky(assets, rawImage(assets + L"/skyline.rgba"));
        else
            core->releaseSky();
    }
    if (scene != oldScene || current != oldCurrent || limit != oldLimit) {
        setPicture(0, stem + std::to_wstring(current) + L".jpg", limit);
        setPicture(1, stem + std::to_wstring(current) + L"-mirror.jpg", 65535);
    }
    if (scene != oldScene || next != oldNext || limit != oldLimit || oldCurrent != current) {
        if (next == current) {
            core->bind(7, core->textures[0]);
            core->bind(8, core->textures[1]);
        } else {
            setPicture(7, stem + std::to_wstring(next) + L".jpg", limit);
            setPicture(8, stem + std::to_wstring(next) + L"-mirror.jpg", 65535);
        }
    }
    oldScene = scene;
    oldCurrent = current;
    oldNext = next;
    oldLimit = limit;
}
} // namespace
void render(HWND w, int width, int height, int limit, int scene, int current, int next,
            const Frame &frame, const wchar_t *bmp) {
    require(width > 0 && height > 0 && limit > 0, "Invalid output size");
    ensureCore();
    updateTextures(scene, current, next, limit);
    double scale =
        std::min(1.0, std::sqrt(double(limit) * limit * 16.0 / 9.0 / (double(width) * height)));
    UINT rw = std::max(1u, UINT(std::round(width * scale))),
         rh = std::max(1u, UINT(std::round(height * scale)));
    core->prepare(w, rw, rh);
    core->render(w, frame, bmp);
}
void release(HWND w) {
    if (core)
        core->remove(w);
}
void shutdown() {
    core.reset();
    oldScene = oldCurrent = oldNext = oldLimit = -1;
}
} // namespace app
