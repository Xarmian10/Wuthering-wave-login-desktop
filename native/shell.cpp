#include "api.h"
#include <dwmapi.h>
#include <cstdint>
#include <cwchar>
#include <vector>

namespace app {
namespace {
HWND child(HWND window, const wchar_t *name) { return FindWindowExW(window, nullptr, name, nullptr); }
BOOL CALLBACK findWorker(HWND w, LPARAM value) {
    if (child(w, L"SHELLDLL_DefView")) {
        auto *worker = reinterpret_cast<HWND *>(value);
        *worker = FindWindowExW(nullptr, w, L"WorkerW", nullptr);
        if (*worker && IsWindowVisible(*worker))
            return FALSE;
        *worker = nullptr;
    }
    return TRUE;
}
struct Areas {
    HRGN visible;
    bool failed = false;
};
BOOL CALLBACK subtractWindow(HWND w, LPARAM value) {
    auto *state = reinterpret_cast<Areas *>(value);
    if (!IsWindowVisible(w) || IsIconic(w))
        return TRUE;
    LONG_PTR ex = GetWindowLongPtrW(w, GWL_EXSTYLE);
    if (ex & (WS_EX_TRANSPARENT | WS_EX_LAYERED))
        return TRUE;
    DWORD cloaked = 0;
    RECT frame{};
    if (FAILED(DwmGetWindowAttribute(w, DWMWA_CLOAKED, &cloaked, sizeof(cloaked))) || cloaked ||
        FAILED(DwmGetWindowAttribute(w, DWMWA_EXTENDED_FRAME_BOUNDS, &frame, sizeof(frame))))
        return TRUE;
    if (frame.right <= frame.left || frame.bottom <= frame.top)
        return TRUE;
    wchar_t name[128]{};
    GetClassNameW(w, name, 128);
    if (!wcscmp(name, L"Progman") || !wcscmp(name, L"WorkerW") || !wcscmp(name, L"Shell_TrayWnd") ||
        !wcscmp(name, L"Shell_SecondaryTrayWnd"))
        return TRUE;
    HRGN shape = CreateRectRgn(0, 0, 0, 0);
    if (!shape) {
        state->failed = true;
        return FALSE;
    }
    int kind = GetWindowRgn(w, shape);
    DeleteObject(shape);
    if (kind != ERROR)
        return TRUE;
    HRGN area = CreateRectRgnIndirect(&frame);
    if (!area) {
        state->failed = true;
        return FALSE;
    }
    int result = CombineRgn(state->visible, state->visible, area, RGN_DIFF);
    DeleteObject(area);
    if (result == ERROR) {
        state->failed = true;
        return FALSE;
    }
    return result != NULLREGION;
}
} // namespace
static Shell desktopHost(HWND prog) {
    HWND view = child(prog, L"SHELLDLL_DefView");
    if (view && child(prog, L"WorkerW"))
        return {prog, view};
    HWND worker = nullptr;
    EnumWindows(findWorker, reinterpret_cast<LPARAM>(&worker));
    if (!worker || child(worker, L"SHELLDLL_DefView"))
        return {};
    return {worker, nullptr};
}
Shell locate(bool request) {
    HWND prog = FindWindowW(L"Progman", nullptr);
    if (!prog)
        return {};
    // Requesting another backdrop can move Explorer's WorkerW over existing wallpapers.
    auto existing = desktopHost(prog);
    if (existing.parent || !request)
        return existing;
    DWORD_PTR ignored;
    for (int i = 0; i < 2; i++)
        SendMessageTimeoutW(prog, 0x052C, 13, i, SMTO_ABORTIFHUNG, 1250, &ignored);
    return desktopHost(prog);
}
bool attached(Shell shell, HWND w) {
    return IsWindow(shell.parent) && IsWindow(w) && GetParent(w) == shell.parent &&
           (!shell.after || GetParent(shell.after) == shell.parent);
}
bool mounted(Shell shell, HWND w, const RECT &bounds) {
    RECT actual{};
    if (!attached(shell, w) || !IsWindowVisible(w) || !GetWindowRect(w, &actual) ||
        !EqualRect(&actual, &bounds))
        return false;
    // Classic desktops host the surface directly inside the background worker.
    if (!shell.after)
        return true;
    // Raised desktops put the icon view, wallpapers and background in the same
    // sibling list. Other screens can have their own windows in this interval.
    HWND background = child(shell.parent, L"WorkerW");
    if (!background)
        return false;
    bool found = false;
    for (HWND h = GetWindow(shell.after, GW_HWNDNEXT); h; h = GetWindow(h, GW_HWNDNEXT)) {
        if (h == background)
            return found;
        if (h == w)
            found = true;
    }
    return false;
}
static bool position(Shell shell, HWND w, const RECT &bounds, UINT flags) {
    POINT p{bounds.left, bounds.top};
    if (!attached(shell, w) || !ScreenToClient(shell.parent, &p))
        return false;
    return SetWindowPos(w, shell.after, p.x, p.y, bounds.right - bounds.left, bounds.bottom - bounds.top,
                        SWP_NOACTIVATE | flags) != FALSE;
}
bool showWallpaper(Shell shell, HWND w, const RECT &bounds) {
    return position(shell, w, bounds, SWP_SHOWWINDOW) && mounted(shell, w, bounds);
}
bool attach(Shell shell, HWND w, RECT bounds) {
    if (!IsWindow(shell.parent) || !IsWindow(w))
        return false;
    LONG_PTR style = GetWindowLongPtrW(w, GWL_STYLE);
    SetWindowLongPtrW(w, GWL_STYLE, (style & ~WS_POPUP) | WS_CHILD);
    LONG_PTR ex =
        GetWindowLongPtrW(w, GWL_EXSTYLE) | WS_EX_NOACTIVATE | WS_EX_TOOLWINDOW | WS_EX_TRANSPARENT;
    if (shell.after)
        ex |= WS_EX_LAYERED;
    SetWindowLongPtrW(w, GWL_EXSTYLE, ex);
    if (shell.after && !SetLayeredWindowAttributes(w, 0, 255, LWA_ALPHA))
        return false;
    SetParent(w, shell.parent);
    return position(shell, w, bounds, SWP_FRAMECHANGED);
}
int visiblePercent(RECT work) {
    int64_t total = int64_t(work.right - work.left) * int64_t(work.bottom - work.top);
    if (total <= 0)
        return 100;
    HRGN region = CreateRectRgnIndirect(&work);
    if (!region)
        return 100;
    Areas areas{region};
    EnumWindows(subtractWindow, reinterpret_cast<LPARAM>(&areas));
    if (areas.failed) {
        DeleteObject(region);
        return 100;
    }
    DWORD bytes = GetRegionData(region, 0, nullptr);
    if (!bytes) {
        DeleteObject(region);
        return 100;
    }
    std::vector<unsigned char> buffer(bytes);
    auto *data = reinterpret_cast<RGNDATA *>(buffer.data());
    if (!GetRegionData(region, bytes, data)) {
        DeleteObject(region);
        return 100;
    }
    auto *rects = reinterpret_cast<RECT *>(data->Buffer);
    int64_t visible = 0;
    for (DWORD i = 0; i < data->rdh.nCount; i++)
        visible += int64_t(rects[i].right - rects[i].left) * (rects[i].bottom - rects[i].top);
    DeleteObject(region);
    return int((visible * 100 + total - 1) / total);
}
} // namespace app
