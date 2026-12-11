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
               "text-disabled": "#4d5159", "accent-text": "#8b97ff", "success": "#3fd18b",
               "warning": "#f2b544", "danger": "#ff6b6e", "info": "#5ab8ff"},
    },
    "light": {
        "bg": {"page": "#fafafb", "surface": "#ffffff", "overlay": "#ffffff"},
        "fg": {"text-primary": "#16171a", "text-secondary": "#555a63", "text-tertiary": "#6e737c",
               "text-disabled": "#a8acb3", "accent-text": "#4352d6", "success": "#137a48",
               "warning": "#8a5a00", "danger": "#c4252c", "info": "#0d64b8"},
    },
    "glass": {
        # 玻璃面为半透明白叠加在页面底上；最坏情况按叠在光晕最亮处 #1b2048 计算
        "bg": {"page": "#05060c", "surface": over("#ffffff", 0.05, "#05060c"),
               "surface-on-glow": over("#ffffff", 0.05, "#1b2048"),
               "overlay": over("#ffffff", 0.08, "#1b2048")},
        "fg": {"text-primary": "#f4f5f8", "text-secondary": "#aab1c3", "text-tertiary": "#979eb0",
               "text-disabled": "#555b6b", "accent-text": "#9aa6ff", "success": "#45dc96",
               "warning": "#f5bd55", "danger": "#ff7a7d", "info": "#68c0ff"},
    },
}

ACCENT_SOLID = {"dark": ("#ffffff", "#5563eb"), "light": ("#ffffff", "#4352d6"), "glass": ("#ffffff", "#5a66f0")}

for name, t in THEMES.items():
    print(f"#### {name}\n")
    print("| 文字变量 | 色值 | " + " | ".join(f"{k} {v}" for k, v in t["bg"].items()) + " |")
    print("| --- | --- | " + " | ".join("---" for _ in t["bg"]) + " |")
    for fk, fv in t["fg"].items():
        print(f"| {fk} | {fv} | " + " | ".join(f"{ratio(fv, bv):.2f}" for bv in t["bg"].values()) + " |")
    fg, bg = ACCENT_SOLID[name]
    print(f"\naccent-solid 按钮：{fg} on {bg} = {ratio(fg, bg):.2f}")
    print()
