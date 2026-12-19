/**
 * 轨 A 观测浮窗呼出快捷键的约定（纯常量与纯函数）。
 * 实际按键监听统一归 primitive/keyboard 的唯一全局分发器，本模块不挂任何 keydown 监听。
 */

/** 登记到唯一快捷键分发器的按键串：Alt+Shift + 物理键码 KeyP（避开 macOS Option 特殊字符与 Ctrl/Cmd+Shift+P） */
export const PERF_HUD_HOTKEY = "alt+shift+p";

/** 展示文案（命令面板与设置说明共用） */
export const PERF_HUD_HOTKEY_LABEL = "Alt+Shift+P";

export interface HotkeyEventLike {
  code: string;
  altKey: boolean;
  shiftKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
}

/**
 * 物理键码判定 Alt+Shift+P：macOS 下 Option 会把 e.key 变成特殊字符，故只看 e.code；
 * 排除 Ctrl/Cmd 以避免与浏览器保留的 Ctrl/Cmd+Shift+P 冲突。
 */
export function isPerfHudHotkey(e: HotkeyEventLike): boolean {
  return e.code === "KeyP" && e.altKey && e.shiftKey && !e.ctrlKey && !e.metaKey;
}
