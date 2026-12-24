/**
 * 字体构建管线：从本地 Fontsource 包生成 src/styles/fonts.css。
 * - 全量内置 woff2 字体资源（随 Vite 打包并嵌入 Go 二进制），不访问外部 CDN、不写 local()。
 * - 中文 Noto Sans SC 可变字体分片收敛为单一 "AC CJK" 字族并配置均衡度量覆盖，消除三份重复声明。
 * - 统一采用 font-display: swap，消除弱网环境下的 FOIT 白字阻塞。
 *
 * 用法：node scripts/gen-fonts.mjs（或 npm run fonts:gen）
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { gzipSync } from "node:zlib";

const ROOT = join(import.meta.dirname, "..");
const OUTPUT_PATH = join(ROOT, "src/styles/fonts.css");

/** @typedef {{ ascentOverride: string; descentOverride: string; lineGapOverride: string }} MetricOverrides */
/** @typedef {{ pkgCss: string; family: string; display: "swap" | "fallback" | "optional"; metrics?: MetricOverrides }} FontSourceSpec */

/**
 * 声明式字体管线清单：
 * - 拉丁正文：IBM Plex Sans Variable
 * - 标题与品牌展示：Sora Variable
 * - 代码与终端：JetBrains Mono Variable
 * - 中文全场景统一分片：AC CJK（Noto Sans SC Variable，均衡度量与三套拉丁字族对齐）
 *
 * @type {readonly FontSourceSpec[]}
 */
export const FONT_PIPELINE = [
  {
    pkgCss: "@fontsource-variable/ibm-plex-sans/wght.css",
    family: "IBM Plex Sans Variable",
    display: "swap",
  },
  {
    pkgCss: "@fontsource-variable/sora/wght.css",
    family: "Sora Variable",
    display: "swap",
  },
  {
    pkgCss: "@fontsource-variable/jetbrains-mono/wght.css",
    family: "JetBrains Mono Variable",
    display: "swap",
  },
  {
    pkgCss: "@fontsource-variable/noto-sans-sc/wght.css",
    family: "AC CJK",
    display: "swap",
    metrics: {
      ascentOverride: "101%",
      descentOverride: "28%",
      lineGapOverride: "0%",
    },
  },
];

/** @param {MetricOverrides | undefined} metrics */
function formatMetrics(metrics) {
  if (!metrics) return "";
  return `  ascent-override: ${metrics.ascentOverride}; descent-override: ${metrics.descentOverride}; line-gap-override: ${metrics.lineGapOverride};`;
}

/**
 * Unicode 区域指示符（U+1F1E6–U+1F1FF，用于国旗 Emoji 组合）必须从 AC CJK 中剔除，
 * 避免 Noto Sans SC 截胡字形；全站国旗已统一由离线 SVG Sprite 渲染。
 */
const EXCLUDED_UNICODE_RANGES = [[0x1f1e6, 0x1f1ff]];

/** @param {number} n */
const hexCp = (n) => n.toString(16);

/**
 * 从 CSS unicode-range 值中精确剔除指定码点区间。
 * @param {string} rangeValue
 * @returns {string | null} 若整个 @font-face 码点被清空则返回 null
 */
function stripExcludedUnicodeRanges(rangeValue) {
  const kept = [];
  for (const rawToken of rangeValue.split(",")) {
    const token = rawToken.trim();
    const match = /^U\+([0-9a-fA-F]+)(?:-([0-9a-fA-F]+))?$/.exec(token);
    if (!match) {
      if (token) kept.push(token);
      continue;
    }
    let segments = [[parseInt(match[1], 16), parseInt(match[2] ?? match[1], 16)]];
    for (const [exLo, exHi] of EXCLUDED_UNICODE_RANGES) {
      segments = segments.flatMap(([lo, hi]) => {
        if (hi < exLo || lo > exHi) return [[lo, hi]];
        const out = [];
        if (lo < exLo) out.push([lo, exLo - 1]);
        if (hi > exHi) out.push([exHi + 1, hi]);
        return out;
      });
    }
    for (const [lo, hi] of segments) {
      kept.push(lo === hi ? `U+${hexCp(lo)}` : `U+${hexCp(lo)}-${hexCp(hi)}`);
    }
  }
  return kept.length > 0 ? kept.join(",") : null;
}

/**
 * 解析并改写单个 @font-face 规则：统一字族名、font-display、相对资源路径与度量覆盖，且只保留 woff2。
 * @param {string} rawBlock
 * @param {FontSourceSpec} spec
 * @param {string} pkgDir
 * @returns {string | null}
 */
function transformFontFace(rawBlock, spec, pkgDir) {
  let face = rawBlock
    .replace(/font-family:\s*'[^']+'/, `font-family: "${spec.family}"`)
    .replace(/font-display:\s*[a-z]+/, `font-display: ${spec.display}`)
    .replace(/url\(\.\/files\//g, `url(../../node_modules/${pkgDir}/files/`)
    .replace(/,\s*url\([^)]*\.woff\) format\('woff'\)/g, "");

  if (spec.family === "AC CJK") {
    const rangeMatch = /unicode-range:\s*([^;]+);/.exec(face);
    if (rangeMatch) {
      const stripped = stripExcludedUnicodeRanges(rangeMatch[1]);
      if (stripped === null) return null;
      face = face.replace(rangeMatch[0], `unicode-range: ${stripped};`);
    }
  }

  const metricLine = formatMetrics(spec.metrics);
  if (metricLine) {
    face = face.replace(/\}\s*$/, `${metricLine}\n}`);
  }
  return face;
}

/** 生成完整的 fonts.css 文本与校验统计 */
export function buildFontsCss() {
  const seenUrls = new Set();
  const blocks = ["/* 由 scripts/gen-fonts.mjs 生成，不要手改。 */"];

  for (const spec of FONT_PIPELINE) {
    const pkgDir = spec.pkgCss.split("/").slice(0, -1).join("/");
    const sourceCss = readFileSync(join(ROOT, "node_modules", spec.pkgCss), "utf8");
    const rawFaces = sourceCss.match(/@font-face\s*\{[^}]*\}/g) ?? [];
    if (rawFaces.length === 0) {
      throw new Error(`字体源 ${spec.pkgCss} 未解析到任何 @font-face 规则`);
    }

    for (const rawBlock of rawFaces) {
      const face = transformFontFace(rawBlock, spec, pkgDir);
      if (face === null) continue;
      const urlMatch = /url\(([^)]+\.woff2)\)/.exec(face);
      if (!urlMatch) {
        throw new Error(`字体源 ${spec.pkgCss} 存在缺少 .woff2 的 @font-face 规则`);
      }
      if (seenUrls.has(urlMatch[1])) {
        throw new Error(`检测到重复生成的字体资源引用：${urlMatch[1]}（禁止重复注册同一分片）`);
      }
      seenUrls.add(urlMatch[1]);
      blocks.push(face);
    }
  }

  const css = blocks.join("\n\n") + "\n";
  return {
    css,
    families: FONT_PIPELINE.map((s) => s.family),
    faceCount: blocks.length - 1,
    rawBytes: Buffer.byteLength(css, "utf8"),
    gzipBytes: gzipSync(css).length,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = buildFontsCss();
  writeFileSync(OUTPUT_PATH, result.css, "utf8");
  console.log(
    `fonts.css: ${result.families.length} families (${result.families.join(", ")}) | ${result.faceCount} faces | ${(result.rawBytes / 1024).toFixed(2)} kB raw / ${(result.gzipBytes / 1024).toFixed(2)} kB gzip`,
  );
}
