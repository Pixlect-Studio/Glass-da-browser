// Prints the desktop's icons as Windows Explorer shows them: name, path, position and picture.
// Read-only. One item per line: x \t y \t name \t parsing-name \t size \t base64 BGRA pixels
#include <windows.h>
#include <shlobj.h>
#include <shobjidl.h>
#include <shlwapi.h>
#include <exdisp.h>
#include <servprov.h>
#include <cstdio>
#include <string>
#include <vector>
#include <fcntl.h>
#include <io.h>

static const GUID SID_TopBrowser = {0x4C96BE40, 0x915C, 0x11CF, {0x99, 0xD3, 0x00, 0xAA, 0x00, 0x4A, 0xE8, 0x37}};

static std::string utf8(const wchar_t* w) {
  int n = WideCharToMultiByte(CP_UTF8, 0, w, -1, nullptr, 0, nullptr, nullptr);
  if (n <= 1) return "";
  std::string s(n, 0);
  WideCharToMultiByte(CP_UTF8, 0, w, -1, &s[0], n, nullptr, nullptr);
  s.resize(n - 1);
  for (char& c : s) if (c == '\t' || c == '\n' || c == '\r') c = ' ';
  return s;
}
static std::string nameOf(IShellFolder* f, PCUITEMID_CHILD id, SHGDNF how) {
  STRRET r; wchar_t* w = nullptr; std::string s;
  if (SUCCEEDED(f->GetDisplayNameOf(id, how, &r)) && SUCCEEDED(StrRetToStrW(&r, id, &w)) && w) { s = utf8(w); CoTaskMemFree(w); }
  return s;
}
static std::string base64(const std::vector<BYTE>& d) {
  static const char* T = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  std::string o; o.reserve(d.size() * 4 / 3 + 4);
  for (size_t i = 0; i < d.size(); i += 3) {
    unsigned v = d[i] << 16 | (i + 1 < d.size() ? d[i + 1] << 8 : 0) | (i + 2 < d.size() ? d[i + 2] : 0);
    o += T[v >> 18]; o += T[v >> 12 & 63]; o += i + 1 < d.size() ? T[v >> 6 & 63] : '='; o += i + 2 < d.size() ? T[v & 63] : '=';
  }
  return o;
}
static bool pixels(HBITMAP b, int& w, int& h, std::vector<BYTE>& out) {
  BITMAP bm;
  if (!GetObjectW(b, sizeof bm, &bm) || bm.bmWidth < 1 || bm.bmWidth > 512 || bm.bmHeight < 1 || bm.bmHeight > 512) return false;
  w = bm.bmWidth; h = bm.bmHeight;
  BITMAPINFO bi = {}; bi.bmiHeader = {sizeof(BITMAPINFOHEADER), w, -h, 1, 32, BI_RGB, 0, 0, 0, 0, 0};
  out.assign((size_t)w * h * 4, 0);
  HDC dc = GetDC(nullptr);
  bool ok = GetDIBits(dc, b, 0, h, out.data(), &bi, DIB_RGB_COLORS) == h;
  ReleaseDC(nullptr, dc);
  bool alpha = false;
  for (size_t i = 3; i < out.size(); i += 4) if (out[i]) { alpha = true; break; }
  if (!alpha) for (size_t i = 3; i < out.size(); i += 4) out[i] = 255;
  return ok;
}
static void item(IShellFolder* f, PCUITEMID_CHILD id, int x, int y) {
  std::string name = nameOf(f, id, SHGDN_NORMAL), path = nameOf(f, id, SHGDN_FORPARSING), px;
  if (name.empty() || path.empty()) return;
  int w = 0, h = 0;
  IShellItemImageFactory* im = nullptr;
  if (SUCCEEDED(SHCreateItemWithParent(nullptr, f, id, IID_PPV_ARGS(&im)))) {
    HBITMAP b = nullptr; SIZE want = {96, 96};
    // Icons only for programs; let pictures show their thumbnail like the desktop does.
    if (SUCCEEDED(im->GetImage(want, SIIGBF_RESIZETOFIT, &b)) && b) { std::vector<BYTE> d; if (pixels(b, w, h, d)) px = base64(d); DeleteObject(b); }
    im->Release();
  }
  if (px.empty()) { // older route
    IExtractIconW* e = nullptr; wchar_t file[MAX_PATH]; int i = 0; UINT fl = 0; HICON big = nullptr;
    if (SUCCEEDED(f->GetUIObjectOf(nullptr, 1, &id, IID_IExtractIconW, nullptr, (void**)&e))) {
      if (e->GetIconLocation(GIL_FORSHELL, file, MAX_PATH, &i, &fl) == S_OK) {
        if (e->Extract(file, i, &big, nullptr, MAKELONG(48, 16)) != S_OK || !big) SHDefExtractIconW(file, i, 0, &big, nullptr, 48);
      }
      e->Release();
    }
    ICONINFO ii;
    if (big && GetIconInfo(big, &ii)) { std::vector<BYTE> d; if (ii.hbmColor && pixels(ii.hbmColor, w, h, d)) px = base64(d); DeleteObject(ii.hbmColor); DeleteObject(ii.hbmMask); }
    if (big) DestroyIcon(big);
  }
  printf("%d\t%d\t%s\t%s\t%dx%d\t%s\n", x, y, name.c_str(), path.c_str(), w, h, px.c_str());
}
static int stage = 0; static HRESULT why = 0; // for the status line in Customize
static bool step(int s, HRESULT hr) { stage = s; why = hr; return hr == S_OK; }
static IFolderView* desktopView() {
  IShellWindows* sw = nullptr; IDispatch* d = nullptr; IServiceProvider* sp = nullptr; IShellBrowser* br = nullptr; IShellView* v = nullptr; IFolderView* fv = nullptr;
  VARIANT loc, none; VariantInit(&loc); VariantInit(&none); loc.vt = VT_I4; loc.lVal = CSIDL_DESKTOP;
  long hwnd = 0;
  if (step(1, CoCreateInstance(CLSID_ShellWindows, nullptr, CLSCTX_ALL, IID_PPV_ARGS(&sw)))
      && step(2, sw->FindWindowSW(&loc, &none, SWC_DESKTOP, &hwnd, SWFO_NEEDDISPATCH, &d)) && d
      && step(3, d->QueryInterface(IID_PPV_ARGS(&sp)))
      && step(4, sp->QueryService(SID_TopBrowser, IID_PPV_ARGS(&br)))
      && step(5, br->QueryActiveShellView(&v)) && v) step(6, v->QueryInterface(IID_PPV_ARGS(&fv)));
  if (v) v->Release(); if (br) br->Release(); if (sp) sp->Release(); if (d) d->Release(); if (sw) sw->Release();
  return fv;
}
static IEnumIDList* items(IFolderView* fv) {
  IEnumIDList* e = nullptr;
  if (FAILED(fv->Items(SVGIO_ALLVIEW | SVGIO_FLAG_VIEWORDER, IID_PPV_ARGS(&e))) || !e) { e = nullptr; step(7, fv->Items(SVGIO_ALLVIEW, IID_PPV_ARGS(&e))); }
  return e;
}
static unsigned long long stamp(IFolderView* fv) { // changes when anything on the desktop is moved, added or renamed
  unsigned long long h = 1469598103934665603ull;
  auto mix = [&](const void* p, size_t n) { for (size_t i = 0; i < n; i++) h = (h ^ ((const BYTE*)p)[i]) * 1099511628211ull; };
  IEnumIDList* e = items(fv);
  if (!e) return 0;
  PITEMID_CHILD id = nullptr;
  while (e->Next(1, &id, nullptr) == S_OK) { POINT p = {-1, -1}; fv->GetItemPosition(id, &p); mix(&p, sizeof p); mix(id, ILGetSize(id)); CoTaskMemFree(id); }
  e->Release();
  return h ? h : 1;
}
static int show(IFolderView* fv) {
  int seen = 0, size = 48; POINT gap = {76, 101};
  IFolderView2* v2 = nullptr; FOLDERVIEWMODE mode;
  if (SUCCEEDED(fv->QueryInterface(IID_PPV_ARGS(&v2)))) { v2->GetViewModeAndIconSize(&mode, &size); v2->Release(); }
  fv->GetSpacing(&gap);
  printf("#\t%d\t%d\t%d\t%ld\t%ld\n", GetSystemMetrics(SM_XVIRTUALSCREEN), GetSystemMetrics(SM_YVIRTUALSCREEN), size, gap.x, gap.y);
  IShellFolder* f = nullptr; IEnumIDList* e = nullptr;
  if (step(8, fv->GetFolder(IID_PPV_ARGS(&f))) && (e = items(fv))) {
    PITEMID_CHILD id = nullptr;
    while (seen < 200 && e->Next(1, &id, nullptr) == S_OK) { POINT p = {-1, -1}; fv->GetItemPosition(id, &p); item(f, id, p.x, p.y); CoTaskMemFree(id); seen++; }
  }
  if (e) e->Release();
  if (f) f->Release();
  return seen;
}
static void rest(DWORD ms) {
  DWORD end = GetTickCount() + ms, now; MSG m;
  while ((now = GetTickCount()) < end) {
    MsgWaitForMultipleObjects(0, nullptr, FALSE, end - now, QS_ALLINPUT);
    while (PeekMessageW(&m, nullptr, 0, 0, PM_REMOVE)) DispatchMessageW(&m);
  }
}
int wmain(int argc, wchar_t** argv) {
  bool watch = argc > 1 && !wcscmp(argv[1], L"--watch");
  typedef BOOL(WINAPI * Aware)(HANDLE);
  Aware aware = (Aware)(void*)GetProcAddress(GetModuleHandleW(L"user32"), "SetProcessDpiAwarenessContext");
  if (!aware || !aware((HANDLE)-4)) SetProcessDPIAware(); // real pixels on every monitor
  _setmode(_fileno(stdout), _O_BINARY);
  if (FAILED(CoInitializeEx(nullptr, COINIT_APARTMENTTHREADED))) return 1;
  IFolderView* fv = nullptr; int seen = 0;
  for (int i = 0; i < 5 && !seen; i++) { // Explorer can be busy for a moment
    if (i) rest(400);
    if (fv) fv->Release();
    fv = desktopView();
    seen = fv ? show(fv) : 0;
  }
  if (!seen) printf("!\t%d\t%08lx\n", stage, (unsigned long)why);
  if (!seen) { // the live view isn't available: still list the items, without positions
    IShellFolder* f = nullptr; IEnumIDList* e = nullptr; PITEMID_CHILD id = nullptr;
    if (SUCCEEDED(SHGetDesktopFolder(&f)) && f->EnumObjects(nullptr, SHCONTF_FOLDERS | SHCONTF_NONFOLDERS, &e) == S_OK)
      while (seen < 200 && e->Next(1, &id, nullptr) == S_OK) { item(f, id, -100000, -100000); CoTaskMemFree(id); seen++; }
    watch = false;
  }
  printf(".\n"); fflush(stdout);
  unsigned long long last = watch ? stamp(fv) : 0; HANDLE in = GetStdHandle(STD_INPUT_HANDLE); int n = 0;
  while (watch) {
    rest(400);
    if (!PeekNamedPipe(in, nullptr, 0, nullptr, nullptr, nullptr)) break; // the browser has closed
    unsigned long long now = stamp(fv);
    if (!now) return 2; // Explorer restarted; the browser will start us again
    if (now != last || ++n >= 150) { last = now; n = 0; show(fv); if (printf(".\n") < 0 || fflush(stdout)) break; }
  }
  return 0;
}
