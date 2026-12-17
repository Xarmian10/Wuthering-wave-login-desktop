// Runs with a private configuration and no tray or login registration.
static void ensure(bool value, const char *why) {
    if (!value)
        throw std::runtime_error(why);
}
static void waitPanel(auto condition, const char *why) {
    double timeout = now() + 10;
    while (!condition() && now() < timeout) {
        pump();
        Sleep(12);
    }
    ensure(condition(), why);
}
static void testClock() {
    Config c;
    const double midnight = 21000. * 86400 - 28800;
    c.scene = 2;
    c.daily = true;
    c.day = 20999;
    ensure(activeScene(c, midnight - 1) == 2 && activeScene(c, midnight) == 0 &&
               activeScene(c, midnight + 86400) == 1,
           "daily rotation");
    for (int scene : {0, 1, 2}) {
        c.mode[scene] = -1;
        const auto order = periods(scene);
        auto at = [&](double minute) { return lightAt(c, scene, midnight + 60 * minute, 0); };
        for (size_t i = 0; i < order.size(); ++i) {
            auto t = c.schedule(scene)[i];
            auto previous = order[(i + order.size() - 1) % order.size()];
            auto start = at(t);
            ensure(at(t - 0.01).a == previous && start.a == previous && start.b == order[i] &&
                       start.mix == 0,
                   "schedule boundary");
            ensure(at(t + 1).mix > 0, "transition");
            const int end = i + 1 == order.size() ? 1440 : c.schedule(scene)[i + 1];
            ensure(at((t + end) * .5).a == order[i], "period stable");
        }
        ensure(at(0).a == 3 && at(1440).a == 3, "midnight");
        c.mode[scene] = -2;
        for (int m : {1, 5, 15, 30, 60, 120}) {
            c.minutes = m;
            int seen = 0;
            for (int sec = 0; sec <= 60 * m; ++sec) {
                auto l = lightAt(c, scene, 0, sec);
                ensure(l.a >= 0 && l.a < order.size() && l.b >= 0 && l.b < order.size() && l.mix >= 0 &&
                           l.mix <= 1,
                       "loop");
                if (l.a == l.b)
                    seen |= 1 << l.a;
            }
            ensure(seen == (1 << order.size()) - 1, "loop visits every light");
        }
    }
    c.mode[2] = -1;
    c.xuanTimes = {0, 1, 2, 3, 4, 1439};
    ensure(lightAt(c, 2, midnight + 42, 0).a == 4 && lightAt(c, 2, midnight - 12, 0).a == 3,
           "short over midnight");
    Timeline a;
    a.step(c, 1, 1);
    a.step(c, 2, 2);
    c.paused = true;
    a.step(c, 30, 30);
    ensure(a.clock == 1 && a.frozen == 30, "pause");
    c.paused = false;
    a.step(c, 31, 31);
    ensure(a.clock == 2 && !a.frozen, "resume");
}

static void selfTest(std::ofstream &log) {
    testClock();
    log << "PASS clock, rotation, lighting, pause\n";
    {
        std::ofstream old(configPath);
        old << "version=2\ntime0=420\ntime1=510\ntime2=1060\ntime3=1120\n";
    }
    auto prior = loadConfig(configPath);
    ensure(prior.xuanTimes == std::array<int, 6>{400, 420, 510, 1060, 1080, 1120}, "2.0.0 time import");
    log << "PASS 2.0.0 schedule import\n";
    Config c;
    c.scene = 0;
    c.day = beijingDay(utcSeconds());
    c.display = L"all";
    c.daily = true;
    saveConfig(configPath, c);
    auto persisted = loadConfig(configPath);
    ensure(persisted.display == L"all" && persisted.scene == 0 && persisted.day == c.day &&
               persisted.daily,
           "preferences");
    log << "PASS settings round trip\n";
    c.daily = false;
    Surface a{newSurface({-8000, 0, -6080, 1080})}, b{newSurface({-8000, 0, -6720, 800})};
    animation.step(c, 1, 1);
    animation.step(c, 2.86, 2.86);
    for (int scene = 0; scene < 3; ++scene) {
        c.scene = scene;
        for (int i = 0; i < (scene == 2 ? 6 : 4); ++i) {
            c.mode[scene] = i;
            auto file = std::to_wstring(scene) + L"-" + std::to_wstring(i) + L".bmp";
            paint(a, c, utcSeconds(), file.c_str());
            paint(b, c, utcSeconds());
            pump();
            log << "PASS scene " << scene << " period " << i << " twin swapchains\n";
        }
        {
            c.mode[scene] = scene == 2 ? 1 : 3;
            const auto savedClock = animation;
            auto captureAt = [&](double time, const std::wstring &file) {
                animation = {};
                animation.step(c, 1, 1);
                animation.step(c, 1 + time, 1 + time);
                paint(a, c, utcSeconds(), file.c_str());
                pump();
            };
            const int times[][6] = {{0, 1860, 6000, 12000, -1, -1}, {0, 400, 1860, 13550, 14000, 16000},
                                    {0, 1500, 3000, 4500, 6000, -1}};
            for (int ms : times[scene])
                if (ms >= 0)
                    captureAt(ms * .001,
                              L"sky-" + std::to_wstring(scene) + L"-" + std::to_wstring(ms) + L".bmp");
            if (GetEnvironmentVariableW(scene == 2 ? L"WUWA_CITY_CLIP" : L"WUWA_SKY_CLIPS", nullptr, 0)) {
                for (int i = 0; i < 210; i++) {
                    wchar_t file[64];
                    swprintf_s(file, L"clip%d-%04d.bmp", scene, i);
                    captureAt((scene == 1 ? 12.5 : 0.) + i / 30., file);
                }
            }
            animation = savedClock;
            log << "PASS animated sky samples " << scene << "\n";
        }
        c.mode[scene] = -1;
        paint(a, c, 21000. * 86400 - 28800 + (c.times[0] + 3) * 60);
        paint(b, c, 21000. * 86400 - 28800 + (c.times[1] + 4) * 60);
    }
    SetWindowPos(a.hwnd, nullptr, 0, 0, 3840, 2160, SWP_NOMOVE | SWP_NOZORDER | SWP_NOACTIVATE);
    for (int limit : {1440, 2160, 1080}) {
        c.limit = limit;
        paint(a, c, utcSeconds());
        log << "PASS resize " << limit << "\n";
    }
    dispose(b);
    dispose(a);
    shutdown();
    open();
    ensure(editor && view.hwnd, "editor");
    waitPanel(panelReady, "WebView2 panel initialization");
    ensure(panelScript(LR"JS(
        (()=>{
          const q=s=>document.querySelector(s), click=s=>q(s).click();
          const choose=(id,n)=>{const el=q(id);el.selectedIndex=n;el.dispatchEvent(new Event('change'));};
          const periods=()=>Array.from(document.querySelectorAll('#times input'),v=>v.dataset.period).join(',');
          for(const scene of [0,1,2]){
            choose('#world',scene);
            click('[data-mode=auto]');
            if(periods()!==(scene===2?'firstLight,dawn,day,dusk,afterglow,night':'dawn,day,dusk,night'))throw Error('periods');
            if(scene<2){
                click('#waveTab');
                if(q(scene?'#wavePane':'#tidePane').hidden)throw Error('effects');
                click(scene?'#classicWave':'#resetTide');
                click('#lightTab');
            }
          }
          const edit=(key,time)=>{
            const item=q('[data-period='+key+']');
            item.value=time;item.dispatchEvent(new Event('blur'));
            return item.value;
          };
          edit('firstLight','05:40');edit('afterglow','17:55');
          if(edit('night','17:55')!=='18:05'||q('#error').hidden)throw Error('order');
          click('#reset');
          if(q('[data-period=firstLight]').value!=='06:15')throw Error('reset');
          edit('firstLight','05:55');edit('afterglow','17:45');
          choose('#world',0);choose('#world',2);
          if(q('[data-period=firstLight]').value!=='05:55')throw Error('scene switch');
          choose('#fps',2);click('#worldCycle');click('#pause');
        })()
    )JS"),
           "execute panel actions");
    waitPanel([] { return draft.paused; }, "panel commands");
    ensure(draft.daily && draft.scene == 2 && draft.mode[2] == -1 && draft.fps == 60 &&
               draft.xuanTimes[0] == 355 && draft.xuanTimes[4] == 1065 &&
               draft.times == Config{}.times && draft.wave[7] == 10,
           "panel settings relay");
    saveConfig(configPath, draft);
    saved = loadConfig(configPath);
    ensure(saved.xuanTimes == draft.xuanTimes, "persist six times");
    paint(view, draft, utcSeconds());
    DestroyWindow(editor);
    ensure(!view.hwnd && !editor, "panel teardown");
    open();
    waitPanel(panelReady, "panel reopen");
    ensure(panelScript(LR"JS(
        if(document.querySelector('[data-period=firstLight]').value==='05:55'&&
           document.querySelector('[data-period=afterglow]').value==='17:45')
              document.querySelector('#pause').click();
    )JS"),
           "read saved times");
    waitPanel([] { return !draft.paused; }, "restored time fields");
    DestroyWindow(editor);
    log << "PASS legacy panel, effects, 4/6 chronological time fields, invalid time, reset and reopen\n";

    log << "Desktop available " << bool(locate(false).parent) << "\n";
}
// Probe the composed client image of our own HWND, not just the pre-scale GPU texture.
static bool fillsClient(HWND hwnd) {
    RECT r{};
    GetClientRect(hwnd, &r);
    HDC dc = GetDC(hwnd);
    HDC copy = CreateCompatibleDC(dc);
    HBITMAP image = CreateCompatibleBitmap(dc, r.right, r.bottom);
    auto old = SelectObject(copy, image);
    bool ok = PrintWindow(hwnd, copy, PW_CLIENTONLY | PW_RENDERFULLCONTENT);
    auto painted = [&](int x, int y) {
        auto rgb = GetPixel(copy, x, y);
        return rgb != CLR_INVALID && (GetRValue(rgb) + GetGValue(rgb) + GetBValue(rgb)) > 6;
    };
    bool right = false, bottom = false;
    for (int i = 1; i < 8; ++i) {
        right |= painted(r.right - 2, r.bottom * i / 8);
        bottom |= painted(r.right * i / 8, r.bottom - 2);
    }
    SelectObject(copy, old);
    DeleteObject(image);
    DeleteDC(copy);
    ReleaseDC(hwnd, dc);
    return ok && right && bottom;
}
static void desktopTest(std::ofstream &log) {
    Config c;
    c.display = L"all";
    c.mode[2] = 3;
    saved = c;
    open();
    waitPanel(panelReady, "desktop panel");
    ensure(panelScript(LR"JS(
        document.querySelector('[data-mode=auto]').click();
        const field=document.querySelector('[data-period=afterglow]');
        field.value='17:52';field.dispatchEvent(new Event('blur'));
        document.querySelector('#apply').click();
    )JS"),
           "apply command");
    waitPanel([] { return active && !editor; }, "desktop application");
    ensure(active && !editor && walls.size() == displays().size(), "apply all via panel");
    c = loadConfig(configPath);
    ensure(c.mode[2] == -1 && c.xuanTimes[4] == 1072, "apply current schedule");
    log << "PASS apply via settings panel\n";
    for (auto &s : walls) {
        ensure(mounted(shell, s.hwnd, s.screen.bounds), "desktop layer");
        RECT r;
        GetWindowRect(s.hwnd, &r);
        ensure(EqualRect(&r, &s.screen.bounds), "monitor placement");
        log << "PASS actual desktop " << width(r) << " x " << height(r) << " visible "
            << visiblePercent(s.screen.work) << "%\n";
    }
    for (int i = 0; i < 90; i++) {
        pump();
        animation.step(c, now(), utcSeconds());
        for (auto &s : walls)
            paint(s, c, utcSeconds());
        if (i == 30) {
            for (auto &s : walls) {
                ensure(fillsClient(s.hwnd), "unpainted desktop margin");
                log << "PASS painted right and bottom at " << width(s.screen.bounds) << " x "
                    << height(s.screen.bounds) << "\n";
            }
        }
        Sleep(32);
    }
    c.display = L"";
    ensure(arrange(c, false) && walls.size() == 1, "single screen");
    log << "PASS all to primary\n";
    saved = c;
    const auto screens = displays();
    const auto &target = screens.back();
    open();
    waitPanel(panelReady, "display picker");
    auto choose = L"(()=>{const el=document.querySelector('#display');el.value='" +
                  std::to_wstring(target.number) +
                  L"';if(!el.selectedOptions[0].text.startsWith('屏幕 '+el.value))throw "
                  L"Error('display label');"
                  L"el.dispatchEvent(new Event('change'));document.querySelector('#apply').click()})()";
    ensure(panelScript(choose.c_str()), "choose by device number");
    waitPanel([] { return !editor; }, "apply selected monitor");
    ensure(walls.size() == 1 && walls.front().screen.id == target.id && saved.display == target.id &&
               wallpaperActive(),
           "applied monitor and live status");
    auto hwnd = walls.front().hwnd;
    log << "PASS selected DISPLAY" << target.number << " at " << target.bounds.left << " x "
        << target.bounds.top << "\n";
    if (shell.after) {
        // Reproduce Explorer raising the backdrop without changing the parent or bounds.
        HWND backdrop = FindWindowExW(shell.parent, nullptr, L"WorkerW", nullptr);
        ensure(backdrop &&
                   SetWindowPos(hwnd, backdrop, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE),
               "simulate background reorder");
        ensure(attached(shell, hwnd) && !wallpaperActive(), "background must obscure test surface");
        open();
        waitPanel(panelReady, "recovery panel");
        ensure(panelScript(L"if(document.querySelector('#apply').textContent.startsWith('应用到屏幕'))"
                           L"document.querySelector('#pause').click()"),
               "probe inactive label");
        waitPanel([] { return draft.paused; }, "panel reports missing surface");
        layoutDue = 0;
        inspect(now());
        ensure(wallpaperActive() && walls.front().hwnd == hwnd, "restore z-order in place");
        ensure(panelScript(L"if(document.querySelector('#apply').textContent.startsWith('已应用'))"
                           L"document.querySelector('#pause').click()"),
               "probe restored label");
        waitPanel([] { return !draft.paused; }, "panel reports recovered surface");
        DestroyWindow(editor);
        log << "PASS covered wallpaper detected, same window restored and panel updated\n";
    }
    SetWindowPos(hwnd, nullptr, 0, 0, 512, 384, SWP_NOZORDER | SWP_NOACTIVATE | SWP_HIDEWINDOW);
    ensure(!wallpaperActive(), "hidden or displaced wallpaper");
    layoutDue = 0;
    inspect(now());
    ensure(wallpaperActive() && walls.front().hwnd == hwnd, "restore geometry and visibility");
    log << "PASS hidden and displaced wallpaper restored\n";
    stop();
    log << "PASS detach\n";
}

// Command line matches the separate PDH observer used for the renderer comparison.
static void profileDesktop(std::ofstream &log) {
    int argc = 0;
    auto argv = CommandLineToArgvW(GetCommandLineW(), &argc);
    ensure(argv && argc == 7, "--run seconds warmup fps prefix monitorX");
    int duration = std::stoi(argv[2]), warmup = std::stoi(argv[3]), fps = std::stoi(argv[4]),
        x = std::stoi(argv[6]);
    wstring prefix = argv[5];
    LocalFree(argv);
    int scene = std::stoi(fs::path(prefix).filename().wstring());
    ensure(duration > 0 && duration <= 600 && warmup >= 0 && warmup <= 60 && scene >= 0 && scene < 3 &&
               fps > 0 && fps <= 60,
           "profile parameters");
    for (auto &screen : displays())
        if (screen.bounds.left == x)
            saved.display = screen.id;
    ensure(!saved.display.empty(), "profile monitor");
    saved.fps = fps;
    saved.scene = scene;
    saved.mode[scene] = 3;
    ensure(arrange(saved, true), "profile attachment");
    active = true;
    Profile p;
    p.fixedRate = prefix.ends_with(L"-fixed");
    p.from = now() + warmup;
    p.until = p.from + duration;
    runLoop(&p);
    auto end = Profile::wall(), cost = Profile::cost() - p.cpu;
    ensure(p.stamp && end > p.stamp && !exiting, "profile interrupted");
    std::ofstream result(fs::path(prefix + L".run.csv"));
    result << "begin,end,cpu,frames,min_visible\n"
           << p.stamp << ',' << end << ',' << cost << ',' << p.frames << ',' << p.minVisible << '\n';
    ensure(bool(result), "profile output");
    log << "scene " << scene << " frames " << p.frames << " visible " << p.minVisible << "%\n";
}
