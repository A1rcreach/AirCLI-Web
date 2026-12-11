"""计算主题文字变量的 WCAG 2.x 对比度。用法：python3 scripts/contrast.py"""

def hex_rgb(h):
    h = h.lstrip("#")
    return [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]

def over(fg_hex, alpha, bg_hex):
    f, b = hex_rgb(fg_hex), hex_rgb(bg_hex)
    c = [alpha * x + (1 - alpha) * y for x, y in zip(f, b)]
    return "#" + "".join(f"{round(v * 255):02x}" for v in c)

def lum(h):
    def ch(c):
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    r, g, b = (ch(c) for c in hex_rgb(h))
    return 0.2126 * r + 0.7152 * g + 0.0722 * b

def ratio(a, b):
    la, lb = sorted((lum(a), lum(b)), reverse=True)
    return (la + 0.05) / (lb + 0.05)

THEMES = {
    "dark": {
        "bg": {"page": "#08090b", "surface": "#101114", "overlay": "#1c1d22"},
        "fg": {"text-primary": "#f1f2f4", "text-secondary": "#a3a7b0", "text-tertiary": "#868b95",
               "text-disabled": "#4d5159", "accent-text": "#3dd6e6", "success": "#57d67f",
               "warning": "#f2b544", "danger": "#ff6b6e", "info": "#7ab0ff"},
    },
    "light": {
        "bg": {"page": "#fafafb", "surface": "#ffffff", "overlay": "#ffffff"},
        "fg": {"text-primary": "#16171a", "text-secondary": "#555a63", "text-tertiary": "#6e737c",
               "text-disabled": "#a8acb3", "accent-text": "#086a78", "success": "#187a3c",
               "warning": "#8a5a00", "danger": "#c4252c", "info": "#2a5fcc"},
    },
    "glass": {
        # 玻璃面为半透明白叠加在页面底上；最坏情况按叠在光晕最亮处 #0d2a30 计算
        "bg": {"page": "#04080b", "surface": over("#ffffff", 0.05, "#04080b"),
               "surface-on-glow": over("#ffffff", 0.05, "#0d2a30"),
               "overlay": over("#ffffff", 0.08, "#0d2a30")},
        "fg": {"text-primary": "#f4f5f8", "text-secondary": "#bcc2d0", "text-tertiary": "#a2a9ba",
               "text-disabled": "#555b6b", "accent-text": "#6fe3ee", "success": "#62e08a",
               "warning": "#f5bd55", "danger": "#ff8789", "info": "#8bbcff"},
    },
}

ACCENT_SOLID = {"dark": ("#041417", "#3dd6e6"), "light": ("#ffffff", "#0a7584"), "glass": ("#041417", "#5ce0ec")}
FOCUS = {"dark": "#7ce8f2", "light": "#0a7584", "glass": "#9ef0f6"}

for name, t in THEMES.items():
    print(f"#### {name}\n")
    print("| 文字变量 | 色值 | " + " | ".join(f"{k} {v}" for k, v in t["bg"].items()) + " |")
    print("| --- | --- | " + " | ".join("---" for _ in t["bg"]) + " |")
    for fk, fv in t["fg"].items():
        print(f"| {fk} | {fv} | " + " | ".join(f"{ratio(fv, bv):.2f}" for bv in t["bg"].values()) + " |")
    fg, bg = ACCENT_SOLID[name]
    print(f"\naccent-solid 按钮：{fg} on {bg} = {ratio(fg, bg):.2f}")
    print("焦点色 " + FOCUS[name] + "（非文字，要求 ≥3）：" + "，".join(f"{k} {ratio(FOCUS[name], v):.2f}" for k, v in t["bg"].items()))
    print()
