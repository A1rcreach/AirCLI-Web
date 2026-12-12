/**
 * 字体全部来自 npm 包（Fontsource），随 Vite 产物进入 dist/ 并嵌入 Go 二进制，不访问任何 CDN。
 * 只打包拉丁字符子集；中文回退系统字体（苹方 / 思源黑体 / Noto Sans CJK / 微软雅黑），见 tokens.md。
 */
import "@fontsource-variable/sora/wght.css";
import "@fontsource/ibm-plex-sans/latin-400.css";
import "@fontsource/ibm-plex-sans/latin-500.css";
import "@fontsource/ibm-plex-sans/latin-600.css";
import "@fontsource-variable/jetbrains-mono/wght.css";
