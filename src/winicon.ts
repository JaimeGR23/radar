/** Windows: Edge enlarges the page's 16px icon for the taskbar, which looks blurry. This gives the window the program's own icon in the right size. */
import { dlopen, FFIType as T, ptr } from "bun:ffi";

const wide = (s: string) => Buffer.from(s + String.fromCharCode(0), "utf16le");
let u: any, icon = 0n;

/** The person just double-clicked this program: let the Radar already running put its new window in front. */
export function letOthersComeToFront() {
  if (process.platform === "win32") try { dlopen("user32.dll", { AllowSetForegroundWindow: { args: [T.u32], returns: T.i32 } }).symbols.AllowSetForegroundWindow(0xffffffff); } catch { /* it may open behind */ }
}
export function sharpIcon(pid: number) {
  try {
    u ??= dlopen("user32.dll", {
      FindWindowExW: { args: [T.u64, T.u64, T.ptr, T.ptr], returns: T.u64 },
      GetWindowThreadProcessId: { args: [T.u64, T.ptr], returns: T.u32 },
      IsWindowVisible: { args: [T.u64], returns: T.i32 },
      GetDpiForWindow: { args: [T.u64], returns: T.u32 },
      PrivateExtractIconsW: { args: [T.ptr, T.i32, T.i32, T.i32, T.ptr, T.ptr, T.u32, T.u32], returns: T.u32 },
      SendMessageTimeoutW: { args: [T.u64, T.u32, T.u64, T.u64, T.u32, T.u32, T.ptr], returns: T.u64 },
    }).symbols;
    const owner = new Uint32Array(1), cls = wide("Chrome_WidgetWin_1");
    for (let w = 0n; (w = BigInt(u.FindWindowExW(0n, w, cls, null))); ) {
      u.GetWindowThreadProcessId(w, ptr(owner));
      if (owner[0] !== pid || !u.IsWindowVisible(w)) continue;
      if (!icon) {
        const h = new BigUint64Array(1), id = new Uint32Array(1), n = Math.round(24 * (u.GetDpiForWindow(w) || 96) / 96); // the size of the taskbar
        u.PrivateExtractIconsW(wide(process.execPath), 0, n, n, ptr(h), ptr(id), 1, 0);
        icon = h[0]!; if (!icon) return;
      }
      const now = new BigUint64Array(1);
      for (const kind of [1n, 0n]) { // the big and the small one: the taskbar keeps a blurry one until both change
        u.SendMessageTimeoutW(w, 0x7f, kind, 0n, 2, 200, ptr(now)); // WM_GETICON
        if (now[0] !== icon) u.SendMessageTimeoutW(w, 0x80, kind, icon, 2, 200, ptr(now)); // WM_SETICON
      }
    }
  } catch { /* the window keeps Edge's icon */ }
}
