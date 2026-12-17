// External observer: PDH and working set sampling must stay out of the measured process.
#define NOMINMAX
#include <windows.h>
#include <psapi.h>
#include <pdh.h>
#include <pdhmsg.h>
#include <cstdio>
#include <cstdint>
#include <string>
#include <stdexcept>
#include <vector>
#include <fstream>
#include <filesystem>
#pragma comment(lib, "pdh.lib")
#pragma comment(lib, "psapi.lib")

static uint64_t now() {
    FILETIME ft;
    GetSystemTimePreciseAsFileTime(&ft);
    return (uint64_t(ft.dwHighDateTime) << 32) | ft.dwLowDateTime;
}
static void check(PDH_STATUS status, const char *what) {
    if (!status)
        return;
    std::fprintf(stderr, "PDH %s failed, 0x%08lx\n", what, status);
    throw std::runtime_error("Performance counters unavailable");
}
struct Counter {
    PDH_HCOUNTER h = {};
    Counter(PDH_HQUERY q, const wchar_t *key) {
        check(PdhAddEnglishCounterW(q, key, 0, &h), "register");
    }
    template <class F> void read(F use) {
        DWORD bytes = 0, n = 0;
        auto s = PdhGetRawCounterArrayW(h, &bytes, &n, nullptr);
        if (s != PDH_MORE_DATA) {
            check(s, "count");
            return;
        }
        std::vector<uint8_t> buf(bytes);
        auto a = (PDH_RAW_COUNTER_ITEM_W *)buf.data();
        check(PdhGetRawCounterArrayW(h, &bytes, &n, a), "read");
        for (DWORD i = 0; i < n; i++)
            if (a[i].RawValue.CStatus <= 1)
                use(std::wstring(a[i].szName), a[i].RawValue.FirstValue);
    }
};
int wmain(int argc, wchar_t **argv) {
    try {
        if (argc != 8)
            throw std::runtime_error("observe exe seconds warmup fps prefix monitorX wallpaperGpuPid");
        PDH_HQUERY q;
        check(PdhOpenQueryW(nullptr, 0, &q), "open");
        Counter engine(q, LR"(\GPU Engine(*)\Running Time)"),
            shared(q, LR"(\GPU Process Memory(*)\Shared Usage)"),
            dedicated(q, LR"(\GPU Process Memory(*)\Dedicated Usage)");
        std::wstring prefix = argv[5];
        std::ofstream csv(std::filesystem::path(prefix + L".samples.csv"));
        csv.exceptions(std::ios::failbit | std::ios::badbit);
        csv << "time,pid,private_ws,working_set,commit,gpu_shared,gpu_dedicated,render_100ns,copy_100ns,"
               "wallpaper_100ns,engines\n";
        auto app = std::filesystem::absolute(argv[1]).wstring();
        auto cmd = L"\"" + app + L"\" --run " + argv[2] + L" " + argv[3] + L" " + argv[4] + L" \"" +
                   prefix + L"\" " + argv[6];
        STARTUPINFOW si = {sizeof(si)};
        PROCESS_INFORMATION child = {};
        if (!CreateProcessW(app.c_str(), cmd.data(), nullptr, nullptr, FALSE, CREATE_NO_WINDOW, nullptr,
                            nullptr, &si, &child))
            throw std::runtime_error("Start benchmark failed");
        CloseHandle(child.hThread);
        const std::wstring own = L"pid_" + std::to_wstring(child.dwProcessId) + L"_",
                           wall = L"pid_" + std::wstring(argv[7]) + L"_";
        bool logged = false;
        while (WaitForSingleObject(child.hProcess, 500) == WAIT_TIMEOUT) {
            check(PdhCollectQueryData(q), "sample");
            const uint64_t time = now();
            PROCESS_MEMORY_COUNTERS_EX2 mem = {sizeof(mem)};
            if (!GetProcessMemoryInfo(child.hProcess, (PROCESS_MEMORY_COUNTERS *)&mem, sizeof(mem)))
                break;
            int64_t gpu = 0, ded = 0, render = 0, copy = 0, other = 0;
            int engines = 0;
            shared.read([&](const auto &n, auto v) {
                if (n.find(own) == 0)
                    gpu += v;
            });
            dedicated.read([&](const auto &n, auto v) {
                if (n.find(own) == 0)
                    ded += v;
            });
            engine.read([&](const auto &n, auto v) {
                const bool is3d = n.find(L"engtype_3D") != std::wstring::npos;
                if (n.find(wall) == 0 && is3d)
                    other += v;
                if (n.find(own) != 0)
                    return;
                if (is3d) {
                    if (!logged) {
                        std::wprintf(L"%ls\n", n.c_str());
                        logged = true;
                    }
                    ++engines;
                    render += v;
                }
                if (n.find(L"engtype_Copy") != std::wstring::npos)
                    copy += v;
            });
            csv << time << ',' << child.dwProcessId << ',' << mem.PrivateWorkingSetSize << ','
                << mem.WorkingSetSize << ',' << mem.PrivateUsage << ',' << gpu << ',' << ded << ','
                << render << ',' << copy << ',' << other << ',' << engines << std::endl;
        }
        DWORD exitCode = 1;
        WaitForSingleObject(child.hProcess, INFINITE);
        GetExitCodeProcess(child.hProcess, &exitCode);
        CloseHandle(child.hProcess);
        PdhCloseQuery(q);
        return int(exitCode);
    } catch (const std::exception &e) {
        std::fprintf(stderr, "%s\n", e.what());
        return 1;
    }
}
