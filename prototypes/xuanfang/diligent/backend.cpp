#include "../common/bench.h"
#include <d3d11.h>
#include "Graphics/GraphicsEngineD3D11/interface/EngineFactoryD3D11.h"
#include "Graphics/GraphicsEngineD3D11/interface/RenderDeviceD3D11.h"
#include "Graphics/GraphicsEngineD3D11/interface/DeviceContextD3D11.h"
#include "Graphics/GraphicsEngineD3D11/interface/TextureD3D11.h"
#include "Graphics/GraphicsEngine/interface/Buffer.h"
#include "Graphics/GraphicsEngine/interface/ShaderResourceBinding.h"
#include "Graphics/GraphicsEngine/interface/PipelineState.h"
#include "Common/interface/RefCntAutoPtr.hpp"
#include <stdexcept>
#include <string>
using namespace Diligent;
namespace xuan {
static RefCntAutoPtr<IRenderDevice> dev;
static RefCntAutoPtr<IDeviceContext> ctx;
static RefCntAutoPtr<ISwapChain> swap;
static RefCntAutoPtr<IPipelineState> pso;
static RefCntAutoPtr<IShaderResourceBinding> srb;
static RefCntAutoPtr<IBuffer> frame;
static RefCntAutoPtr<ITexture> tex[TextureCount];
static HMODULE lib;
static bool captured;
static void require(bool ok, const char *what) {
    if (!ok)
        throw std::runtime_error(what);
}
void init(HWND window, const Assets &assets) {
    lib = LoadLibraryW(L"GraphicsEngineD3D11.dll");
    require(lib != nullptr, "Diligent DLL loading failed");
    auto proc = (GetEngineFactoryD3D11Type)GetProcAddress(lib, "GetEngineFactoryD3D11");
    require(proc != nullptr, "Diligent factory missing");
    auto *factory = proc();
    EngineD3D11CreateInfo e;
    factory->CreateDeviceAndContextsD3D11(e, &dev, &ctx);
    require(dev && ctx, "Diligent device creation failed");
    SwapChainDesc sd;
    sd.Width = Width;
    sd.Height = Height;
    sd.ColorBufferFormat = TEX_FORMAT_BGRA8_UNORM;
    sd.DepthBufferFormat = TEX_FORMAT_UNKNOWN;
    sd.BufferCount = 2;
    FullScreenModeDesc fs;
    Win32NativeWindow wnd{window};
    factory->CreateSwapChainD3D11(dev, ctx, sd, fs, wnd, &swap);
    require(swap, "Diligent swapchain failed");
    RefCntAutoPtr<IShader> vs, ps;
    ShaderCreateInfo sh;
    sh.Desc.UseCombinedTextureSamplers = True;
    sh.Desc.Name = "vertex";
    sh.Desc.ShaderType = SHADER_TYPE_VERTEX;
    sh.ByteCode = assets.vs.data();
    sh.ByteCodeSize = assets.vs.size();
    dev->CreateShader(sh, &vs);
    sh.Desc.Name = "pixel";
    sh.Desc.ShaderType = SHADER_TYPE_PIXEL;
    sh.ByteCode = assets.ps.data();
    sh.ByteCodeSize = assets.ps.size();
    dev->CreateShader(sh, &ps);
    require(vs && ps, "Diligent shader creation failed");
    GraphicsPipelineStateCreateInfo p;
    p.PSODesc.Name = "xuanfang";
    p.PSODesc.PipelineType = PIPELINE_TYPE_GRAPHICS;
    p.pVS = vs;
    p.pPS = ps;
    p.GraphicsPipeline.NumRenderTargets = 1;
    p.GraphicsPipeline.RTVFormats[0] = TEX_FORMAT_BGRA8_UNORM;
    p.GraphicsPipeline.PrimitiveTopology = PRIMITIVE_TOPOLOGY_TRIANGLE_LIST;
    p.GraphicsPipeline.RasterizerDesc.CullMode = CULL_MODE_NONE;
    p.GraphicsPipeline.DepthStencilDesc.DepthEnable = False;
    p.PSODesc.ResourceLayout.DefaultVariableType = SHADER_RESOURCE_VARIABLE_TYPE_MUTABLE;
    ImmutableSamplerDesc samplers[TextureCount];
    for (int i = 0; i < TextureCount; i++) {
        samplers[i].ShaderStages = SHADER_TYPE_PIXEL;
        samplers[i].SamplerOrTextureName = Names[i];
        auto &s = samplers[i].Desc;
        s.MinFilter = FILTER_TYPE_LINEAR;
        s.MagFilter = FILTER_TYPE_LINEAR;
        s.MipFilter = FILTER_TYPE_POINT;
        s.AddressU = s.AddressV = s.AddressW =
            (i >= 2 && i <= 4) ? TEXTURE_ADDRESS_WRAP : TEXTURE_ADDRESS_CLAMP;
    }
    p.PSODesc.ResourceLayout.ImmutableSamplers = samplers;
    p.PSODesc.ResourceLayout.NumImmutableSamplers = TextureCount;
    dev->CreateGraphicsPipelineState(p, &pso);
    require(pso, "Diligent PSO failed");
    pso->CreateShaderResourceBinding(&srb, true);
    require(srb, "Diligent bindings failed");
    BufferDesc bd;
    bd.Name = "Frame";
    bd.Size = 16;
    bd.Usage = USAGE_DYNAMIC;
    bd.BindFlags = BIND_UNIFORM_BUFFER;
    bd.CPUAccessFlags = CPU_ACCESS_WRITE;
    dev->CreateBuffer(bd, nullptr, &frame);
    require(frame, "Frame buffer failed");
    auto *var = srb->GetVariableByName(SHADER_TYPE_PIXEL, "Frame");
    require(var, "Frame variable missing");
    var->Set(frame);
    for (int i = 0; i < TextureCount; i++) {
        auto &a = assets.images[i];
        TextureDesc td;
        td.Name = Names[i];
        td.Type = RESOURCE_DIM_TEX_2D;
        td.Width = a.width;
        td.Height = a.height;
        td.Format = TEX_FORMAT_RGBA8_UNORM;
        td.MipLevels = 1;
        td.Usage = USAGE_IMMUTABLE;
        td.BindFlags = BIND_SHADER_RESOURCE;
        TextureSubResData sub{a.pixels.data(), a.width * 4};
        TextureData data{&sub, 1};
        dev->CreateTexture(td, &data, &tex[i]);
        require(tex[i], "texture failed");
        auto *v = srb->GetVariableByName(SHADER_TYPE_PIXEL, Names[i]);
        require(v, "texture variable missing");
        v->Set(tex[i]->GetDefaultView(TEXTURE_VIEW_SHADER_RESOURCE));
    }
}
void draw(float seconds) {
    void *mapped = nullptr;
    ctx->MapBuffer(frame, MAP_WRITE, MAP_FLAG_DISCARD, mapped);
    require(mapped, "map failed");
    auto *f = (float *)mapped;
    f[0] = seconds;
    f[1] = Width;
    f[2] = Height;
    f[3] = 0;
    ctx->UnmapBuffer(frame, MAP_WRITE);
    auto *rt = swap->GetCurrentBackBufferRTV();
    ctx->SetRenderTargets(1, &rt, nullptr, RESOURCE_STATE_TRANSITION_MODE_TRANSITION);
    ctx->SetPipelineState(pso);
    ctx->CommitShaderResources(srb, RESOURCE_STATE_TRANSITION_MODE_TRANSITION);
    DrawAttribs draw;
    draw.NumVertices = 3;
    ctx->Draw(draw);
    if (capturePath && !captured) {
        captured = true;
        RefCntAutoPtr<IRenderDeviceD3D11> nd{dev, IID_RenderDeviceD3D11};
        RefCntAutoPtr<IDeviceContextD3D11> nc{ctx, IID_DeviceContextD3D11};
        RefCntAutoPtr<ITextureD3D11> nt{rt->GetTexture(), IID_TextureD3D11};
        require(nd && nc && nt, "native capture interfaces failed");
        ID3D11Texture2D *source = nullptr;
        nt->GetD3D11Texture()->QueryInterface(__uuidof(ID3D11Texture2D), (void **)&source);
        require(source, "capture source failed");
        D3D11_TEXTURE2D_DESC desc;
        source->GetDesc(&desc);
        desc.Usage = D3D11_USAGE_STAGING;
        desc.BindFlags = 0;
        desc.CPUAccessFlags = D3D11_CPU_ACCESS_READ;
        desc.MiscFlags = 0;
        ID3D11Texture2D *staging = nullptr;
        auto hr = nd->GetD3D11Device()->CreateTexture2D(&desc, nullptr, &staging);
        require(SUCCEEDED(hr), "capture staging failed");
        auto *native = nc->GetD3D11DeviceContext();
        native->CopyResource(staging, source);
        D3D11_MAPPED_SUBRESOURCE m{};
        hr = native->Map(staging, 0, D3D11_MAP_READ, 0, &m);
        require(SUCCEEDED(hr), "capture map failed");
        saveFrame(m.pData, m.RowPitch, false);
        native->Unmap(staging, 0);
        staging->Release();
        source->Release();
    }
    swap->Present(0);
}
void shutdown() {
    for (auto &t : tex)
        t.Release();
    frame.Release();
    srb.Release();
    pso.Release();
    swap.Release();
    ctx.Release();
    dev.Release();
    if (lib) {
        FreeLibrary(lib);
        lib = nullptr;
    }
}
} // namespace xuan
