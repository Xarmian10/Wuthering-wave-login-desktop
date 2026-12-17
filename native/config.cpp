#include "api.h"
#include <windows.h>
#include <algorithm>
#include <cmath>
#include <fstream>
#include <sstream>
#include <locale>
#include <iomanip>
#include <stdexcept>
#include <string>
#include <map>

namespace {
std::string utf8(const std::wstring &s) {
    if (s.empty())
        return {};
    int n = WideCharToMultiByte(CP_UTF8, WC_ERR_INVALID_CHARS, s.data(), int(s.size()), nullptr, 0,
                                nullptr, nullptr);
    if (!n)
        throw std::runtime_error("Invalid display name");
    std::string out(n, '\0');
    WideCharToMultiByte(CP_UTF8, WC_ERR_INVALID_CHARS, s.data(), int(s.size()), out.data(), n, nullptr,
                        nullptr);
    return out;
}
std::wstring wide(const std::string &s) {
    if (s.empty())
        return {};
    int n = MultiByteToWideChar(CP_UTF8, MB_ERR_INVALID_CHARS, s.data(), int(s.size()), nullptr, 0);
    if (!n)
        return {};
    std::wstring out(n, L'\0');
    MultiByteToWideChar(CP_UTF8, MB_ERR_INVALID_CHARS, s.data(), int(s.size()), out.data(), n);
    return out;
}
std::string escape(const std::wstring &s) {
    static const char hex[] = "0123456789ABCDEF";
    std::string result;
    for (unsigned char c : utf8(s)) {
        if (c > 32 && c < 127 && c != '%' && c != '=')
            result += char(c);
        else {
            result += '%';
            result += hex[c >> 4];
            result += hex[c & 15];
        }
    }
    return result;
}
std::wstring unescape(const std::string &s) {
    auto digit = [](char c) -> int {
        if (c >= '0' && c <= '9')
            return c - '0';
        if (c >= 'A' && c <= 'F')
            return c - 'A' + 10;
        if (c >= 'a' && c <= 'f')
            return c - 'a' + 10;
        return -1;
    };
    std::string out;
    for (size_t i = 0; i < s.size(); i++) {
        char c = s[i];
        if (c == '%') {
            if (i + 2 >= s.size())
                return {};
            int a = digit(s[i + 1]), b = digit(s[i + 2]);
            if (a < 0 || b < 0)
                return {};
            c = char(a * 16 + b);
            i += 2;
        }
        if (c == 0)
            return {};
        out += c;
    }
    return wide(out);
}
template <class T>
bool number(const std::map<std::string, std::string> &values, const std::string &key, T &out) {
    auto it = values.find(key);
    if (it == values.end())
        return false;
    std::istringstream in(it->second);
    in.imbue(std::locale::classic());
    T v;
    in >> v;
    if (!in)
        return false;
    in >> std::ws;
    if (!in.eof())
        return false;
    out = v;
    return true;
}
void readInt(const std::map<std::string, std::string> &m, const std::string &key, int &field, int lo,
             int hi) {
    int x;
    if (number(m, key, x) && x >= lo && x <= hi)
        field = x;
}
void readFloat(const std::map<std::string, std::string> &m, const std::string &key, float &field,
               float lo, float hi) {
    float x;
    if (number(m, key, x) && std::isfinite(x) && x >= lo && x <= hi)
        field = x;
}
void readBool(const std::map<std::string, std::string> &m, const char *key, bool &field) {
    int v;
    if (number(m, key, v) && (v == 0 || v == 1))
        field = v != 0;
}
} // namespace
namespace app {
Config loadConfig(const std::wstring &path) {
    Config c;
    std::ifstream in(path, std::ios::binary);
    if (!in)
        return c;
    std::map<std::string, std::string> values;
    std::string line;
    while (std::getline(in, line)) {
        if (line.size() > 4096)
            continue;
        if (!line.empty() && line.back() == '\r')
            line.pop_back();
        auto at = line.find('=');
        if (at != std::string::npos && at > 0 && at < 40)
            values[line.substr(0, at)] = line.substr(at + 1);
    }
    readInt(values, "scene", c.scene, 0, 2);
    for (int i = 0; i < 3; i++) {
        int mode = c.mode[i];
        readInt(values, "mode" + std::to_string(i), mode, -2, i == 2 ? 5 : 3);
        c.mode[i] = mode;
    }
    int v = c.fps;
    if (number(values, "fps", v) && (v == 24 || v == 30 || v == 60))
        c.fps = v;
    v = c.limit;
    if (number(values, "limit", v) && (v == 1080 || v == 1440 || v == 2160))
        c.limit = v;
    v = c.minutes;
    if (number(values, "minutes", v) && (v == 1 || v == 5 || v == 15 || v == 30 || v == 60 || v == 120))
        c.minutes = v;
    auto readSchedule = [&](const char *prefix, auto &schedule) {
        auto candidate = schedule;
        for (size_t i = 0; i < candidate.size(); ++i)
            if (!number(values, prefix + std::to_string(i), candidate[i]))
                return;
        if (chronological(candidate))
            schedule = candidate;
    };
    readSchedule("time", c.times);
    // Seed the two additional starts from 2.0.0's shared four times where there is room.
    auto [morning, day, dusk, night] = c.times;
    if (morning > 0 && night - dusk >= 2)
        c.xuanTimes = {std::max(0, morning - 20),      morning, day, dusk,
                       std::min(dusk + 20, night - 1), night};
    readSchedule("xuanTime", c.xuanTimes);
    readBool(values, "daily", c.daily);
    readBool(values, "paused", c.paused);
    readBool(values, "startup", c.startup);
    readInt(values, "day", c.day, 0, 1000000);
    readFloat(values, "vortex", c.vortex, 0, 100);
    readFloat(values, "tidePeriod", c.tidePeriod, 4, 16);
    readFloat(values, "tidePower", c.tidePower, 0, 150);
    readInt(values, "tideStyle", c.tideStyle, 0, 2);
    const float lo[] = {10, 1, 10, 0, .1f, .1f, .6f, 2}, hi[] = {55, 10, 65, 160, 3, 3, 3.5f, 24};
    for (int i = 0; i < 8; i++)
        readFloat(values, "wave" + std::to_string(i), c.wave[i], lo[i], hi[i]);
    auto it = values.find("display");
    if (it != values.end() && it->second.size() < 2048)
        c.display = unescape(it->second);
    return c;
}
void saveConfig(const std::wstring &path, const Config &c) {
    std::ostringstream s;
    s.imbue(std::locale::classic());
    s << std::setprecision(9);
    s << "version=2\nscene=" << c.scene << '\n';
    for (int i = 0; i < 3; i++)
        s << "mode" << i << '=' << c.mode[i] << '\n';
    s << "fps=" << c.fps << "\nlimit=" << c.limit << "\nminutes=" << c.minutes << '\n';
    for (int i = 0; i < 4; i++)
        s << "time" << i << '=' << c.times[i] << '\n';
    for (size_t i = 0; i < c.xuanTimes.size(); ++i)
        s << "xuanTime" << i << '=' << c.xuanTimes[i] << '\n';
    s << "daily=" << int(c.daily) << "\npaused=" << int(c.paused) << "\nstartup=" << int(c.startup)
      << "\nday=" << c.day << "\ndisplay=" << escape(c.display) << "\nvortex=" << c.vortex
      << "\ntidePeriod=" << c.tidePeriod << "\ntidePower=" << c.tidePower
      << "\ntideStyle=" << c.tideStyle << '\n';
    for (int i = 0; i < 8; i++)
        s << "wave" << i << '=' << c.wave[i] << '\n';
    auto data = s.str();
    std::wstring temporary = path + L".tmp-" + std::to_wstring(GetCurrentProcessId());
    HANDLE file = CreateFileW(temporary.c_str(), GENERIC_WRITE, 0, nullptr, CREATE_ALWAYS,
                              FILE_ATTRIBUTE_NORMAL, nullptr);
    if (file == INVALID_HANDLE_VALUE)
        throw std::runtime_error("Cannot create settings file");
    DWORD written = 0;
    bool ok = WriteFile(file, data.data(), DWORD(data.size()), &written, nullptr) &&
              written == data.size() && FlushFileBuffers(file);
    CloseHandle(file);
    if (!ok) {
        DeleteFileW(temporary.c_str());
        throw std::runtime_error("Cannot write settings file");
    }
    if (!MoveFileExW(temporary.c_str(), path.c_str(),
                     MOVEFILE_REPLACE_EXISTING | MOVEFILE_WRITE_THROUGH)) {
        DeleteFileW(temporary.c_str());
        throw std::runtime_error("Cannot save settings file");
    }
}
} // namespace app
