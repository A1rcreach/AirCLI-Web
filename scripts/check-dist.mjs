/**
 * 构建产物检查：体积观测 + 架构边界守卫。
 *
 * 守卫（任一失败即退出码 1）：
 * 1. 开发专用内容（设计样张的路由与代码）不得进入生产包；
 * 2. 产物根目录必须有 contract-fingerprint.txt，内容等于 src/contract/contract.ts 的指纹（后端 websync 据此拒绝别的契约的构建）；
 * 3. 旗舰玻璃主题运行时包（packs/glass）必须独立分包产出，且不得进入首屏静态闭包（入口 JS/CSS、index.html 预加载与其同步 import 的全部 chunk）；
 * 4. 懒加载边界守卫：本该按需加载的重型依赖（ECharts 图表、d3-geo/topojson/world-atlas 地图、cobe 3D 地球仪）
 *    不得被静态打进首屏静态闭包——既按 vite.config.ts 的分包组 chunk 名判定，也按库内特征串判定（防止分包组失效后被内联进其它 chunk）；
 * 5. 轨 A 性能观测浮窗懒加载守卫：PerfHudPanel 主体必须独立成懒加载 chunk，且不得进入首屏静态闭包；
 * 6. 字体构建管线守卫：禁止旧重复 CJK 字族、Smiley Sans、font-display:block 以及重复 .woff2 声明进入产物。
 *
 * 观测（只打印，不设体积阈值、不阻断构建）：首屏静态闭包、按需懒加载重型包与全部 JS/CSS/字体资源的 raw / gzip 体积清单。
 *
 * 用法：npm run build 之后 node scripts/check-dist.mjs（已接入 npm run build）。
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { basename, join } from "node:path";
import { gzipSync } from "node:zlib";

const dist = "dist";
const assetsDir = join(dist, "assets");
const failures = [];
const fail = (message) => failures.push(message);

const files = (d) =>
  readdirSync(d).flatMap((n) => {
    const p = join(d, n);
    return statSync(p).isDirectory() ? files(p) : [p.replace(/\\/g, "/")];
  });
const allFiles = files(dist);

const kb = (bytes) => (bytes / 1024).toFixed(2);
const sizeOf = (file) => {
  const buf = readFileSync(file);
  return { raw: buf.length, gzip: gzipSync(buf).length };
};

// 1. 开发专用内容守卫
const markers = [/showcase/i, /ShowcasePage/, /设计样张/];
const offenders = allFiles
  .filter((f) => /\.(js|css|html)$/.test(f))
  .flatMap((f) => {
    const text = readFileSync(f, "utf8");
    return markers.filter((m) => m.test(text)).map((m) => f + " ← " + m);
  });
if (offenders.length) fail("生产包里出现开发专用内容：\n  " + offenders.join("\n  "));

// 2. 契约指纹守卫
const declared = /export const fingerprint = "([0-9a-f]{64})";/.exec(
  readFileSync("src/contract/contract.ts", "utf8"),
)?.[1];
const written = existsSync(join(dist, "contract-fingerprint.txt"))
  ? readFileSync(join(dist, "contract-fingerprint.txt"), "utf8")
  : null;
if (!declared || written !== declared + "\n") {
  fail(
    "产物里的 contract-fingerprint.txt（" +
      JSON.stringify(written) +
      "）不等于 src/contract/contract.ts 的指纹 " +
      declared,
  );
}

// 首屏入口与静态闭包
const indexHtml = readFileSync(join(dist, "index.html"), "utf8");
const entryJsMatch = /<script[^>]+src="\/assets\/(index-[^"]+\.js)"/.exec(indexHtml);
const entryCssMatch = /<link[^>]+href="\/assets\/(index-[^"]+\.css)"/.exec(indexHtml);
if (!entryJsMatch || !entryCssMatch) {
  console.error("check-dist: 未在 dist/index.html 中找到首屏入口 index-*.js 或 index-*.css");
  process.exit(1);
}
const entryJs = entryJsMatch[1];
const entryCss = entryCssMatch[1];

/** 读取一个 chunk 的静态依赖（同步 import / re-export），动态 import() 不计入 */
function staticImports(name) {
  const text = readFileSync(join(assetsDir, name), "utf8");
  const dynamic = new Set([...text.matchAll(/import\(\s*["'\x60]\.\/([^"'\x60]+)["'\x60]/g)].map((m) => m[1]));
  const deps = new Set();
  for (const m of text.matchAll(/(?:\bfrom|\bimport)\s*["'\x60]\.\/([^"'\x60]+\.(?:js|css))["'\x60]/g)) deps.add(m[1]);
  return [...deps].filter((d) => !dynamic.has(d) && existsSync(join(assetsDir, d)));
}

// index.html 直接引用的脚本、modulepreload 与样式表是首屏根；沿同步 import 传递展开
const htmlRoots = [...indexHtml.matchAll(/(?:src|href)="\/assets\/([^"]+\.(?:js|css))"/g)].map((m) => m[1]);
const initial = new Map(); // chunk 名 -> 引入它的上一级（用于报告泄漏链路）
const queue = [...new Set(htmlRoots)];
for (const root of queue) initial.set(root, null);
while (queue.length) {
  const current = queue.shift();
  if (!current.endsWith(".js")) continue;
  for (const dep of staticImports(current)) {
    if (initial.has(dep)) continue;
    initial.set(dep, current);
    queue.push(dep);
  }
}
const chainOf = (name) => {
  const chain = [name];
  let parent = initial.get(name);
  while (parent) {
    chain.unshift(parent);
    parent = initial.get(parent);
  }
  return chain.join(" → ");
};
const initialJs = [...initial.keys()].filter((n) => n.endsWith(".js"));
const initialText = new Map(initialJs.map((n) => [n, readFileSync(join(assetsDir, n), "utf8")]));

// 3. 旗舰玻璃主题独立分包与首屏隔离守卫
const glassLazyJs = allFiles.filter((f) => /\/glass-[^/]+\.js$/.test(f));
const glassLazyCss = allFiles.filter((f) => /\/glass-[^/]+\.css$/.test(f));
if (glassLazyJs.length === 0 || glassLazyCss.length === 0) {
  fail("旗舰玻璃主题运行时包未产出独立懒加载 chunk（缺少 glass-*.js 或 glass-*.css）");
}
for (const name of initial.keys()) {
  if (/^glass-[^/]+\.(?:js|css)$/.test(name)) fail("旗舰玻璃主题 chunk 进入了首屏静态闭包：" + chainOf(name));
}
const glassLeakMarkers = [/aircreach-liquid-refract/, /ac-glass-stage-field/, /ac-glass-orb/];
for (const marker of glassLeakMarkers) {
  for (const [name, text] of initialText) {
    if (marker.test(text)) fail("旗舰玻璃主题代码泄漏进了首屏静态闭包：" + name + " ← " + marker);
  }
  if (marker.test(readFileSync(join(assetsDir, entryCss), "utf8"))) {
    fail("旗舰玻璃主题样式泄漏进了首屏入口 CSS：" + marker);
  }
}

// 4. 懒加载边界守卫：重型依赖不得静态进入首屏静态闭包
// chunk 名对应 vite.config.ts build.rolldownOptions.output.codeSplitting 的分组名；
// marker 为库内部特征串，用于发现分包组失效、依赖被并入其它 chunk 的情况。
// 终端为本仓自研 src/primitive/terminal（无 xterm 等第三方依赖），不在此列。

// 4b. i18n / 契约 messages 不得双份进入首屏静态闭包
{
  // 动态 import 的语言包文件名由打包器决定，用内容特征检测：中英完整目录不得同时出现在同一首屏 JS 内
  let zhHits = 0;
  let enHits = 0;
  const zhMarker = /主机态势|旗舰全局/;
  const enMarker = /Host wall|Global host/;
  for (const [, text] of initialText) {
    if (zhMarker.test(text)) zhHits += 1;
    if (enMarker.test(text)) enHits += 1;
  }
  if (zhHits > 0 && enHits > 0) {
    fail("i18n 双语词典同时泄漏进首屏静态闭包（应按语言动态分包）");
  }
  // 契约 messages 目录（backend-text）应动态装载，不应再与 ops/fingerprint 绑在同一首屏 contract chunk 内
  for (const [name, text] of initialText) {
    if (/^contract-[\w-]+\.js$/.test(name) && /err\.detail\.access\.admin_locked_rules_change/.test(text)) {
      fail("契约 messages 目录仍在首屏 contract chunk 内（应动态装载）：" + name);
    }
  }
}

const lazyHeavyDeps = [
  { label: "ECharts 图表库（echarts / zrender）", chunk: /^vendor-charts-[\w-]+\.js$/, markers: [/\bseriesIndex\b/] },
  {
    label: "地图投影与世界地图数据（d3-geo / topojson-client / world-atlas）",
    chunk: /^vendor-geo-[\w-]+\.js$/,
    markers: [/GeometryCollection/],
  },
  { label: "cobe 3D 点阵地球仪", chunk: /^vendor-cobe-[\w-]+\.js$/, markers: [/\bmapSamples\b/] },
];
const assetNames = readdirSync(assetsDir);
const lazyReport = [];
for (const dep of lazyHeavyDeps) {
  const chunks = assetNames.filter((n) => dep.chunk.test(n));
  const leakedChunks = chunks.filter((n) => initial.has(n));
  for (const n of leakedChunks) fail("懒加载边界被破坏：" + dep.label + " 的分包被静态打进首屏：" + chainOf(n));
  const markerLeaks = [];
  for (const marker of dep.markers) {
    for (const [name, text] of initialText) {
      if (marker.test(text)) markerLeaks.push(name + " ← " + marker);
    }
  }
  if (markerLeaks.length) {
    fail("懒加载边界被破坏：" + dep.label + " 的代码出现在首屏静态闭包：\n  " + markerLeaks.join("\n  "));
  }
  lazyReport.push({ label: dep.label, chunks, ok: leakedChunks.length === 0 && markerLeaks.length === 0 });
}

// 5. 轨 A 性能观测浮窗懒加载守卫：浮窗主体（PerfHudPanel）必须独立成懒加载 chunk，且不得进入首屏静态闭包
const hudPanelChunks = assetNames.filter((n) => /^PerfHudPanel-[\w-]+\.js$/.test(n));
const hudPanelMarker = /data-perf-hud-panel/;
let hudPanelOk = true;
if (hudPanelChunks.length === 0) {
  fail("轨 A 性能观测浮窗主体未产出独立懒加载 chunk（缺少 PerfHudPanel-*.js）");
  hudPanelOk = false;
}
for (const n of hudPanelChunks) {
  if (initial.has(n)) {
    fail("轨 A 性能观测浮窗主体 chunk 进入了首屏静态闭包：" + chainOf(n));
    hudPanelOk = false;
  }
}
for (const [name, text] of initialText) {
  if (hudPanelMarker.test(text)) {
    fail("轨 A 性能观测浮窗主体代码泄漏进了首屏静态闭包：" + name);
    hudPanelOk = false;
  }
}
if (!hudPanelChunks.some((n) => hudPanelMarker.test(readFileSync(join(assetsDir, n), "utf8")))) {
  fail("PerfHudPanel-*.js 中未找到浮窗主体特征串 data-perf-hud-panel");
  hudPanelOk = false;
}
lazyReport.push({ label: "轨 A 性能观测浮窗主体（PerfHudPanel）", chunks: hudPanelChunks, ok: hudPanelOk });

// 6. 字体管线去重与产物守卫
const entryCssText = readFileSync(join(assetsDir, entryCss), "utf8");
const forbiddenFontMarkers = [/AC CJK Text/, /AC CJK Display/, /AC CJK Mono/, /Smiley Sans/, /font-display:\s*block/];
for (const marker of forbiddenFontMarkers) {
  if (marker.test(entryCssText)) fail("首屏 CSS 出现已废弃字体或阻塞渲染声明：" + marker);
}
const woff2Refs = [...entryCssText.matchAll(/url\(([^)]+\.woff2)\)/g)].map((m) => m[1]);
if (new Set(woff2Refs).size !== woff2Refs.length) {
  fail(
    "首屏 CSS 存在重复的 .woff2 @font-face 引用（总计 " +
      woff2Refs.length +
      "，唯一 " +
      new Set(woff2Refs).size +
      "），禁止重复生成字体分片",
  );
}
const smileyAssets = allFiles.filter((f) => /smiley-sans/i.test(f));
if (smileyAssets.length > 0) fail("产物中仍存在已移除的 Smiley Sans 字体资源：\n  " + smileyAssets.join("\n  "));

// 观测：体积清单（仅打印）
const pad = (s, w) => String(s).padEnd(w);
const padL = (s, w) => String(s).padStart(w);
function printTable(title, rows) {
  const width = Math.max(...rows.map((r) => r.name.length), 12);
  console.log("\n" + title);
  console.log("  " + pad("文件", width) + "  " + padL("raw kB", 10) + "  " + padL("gzip kB", 10));
  for (const r of rows) console.log("  " + pad(r.name, width) + "  " + padL(kb(r.raw), 10) + "  " + padL(kb(r.gzip), 10));
}
const row = (name) => ({ name, ...sizeOf(join(assetsDir, name)) });
const sum = (rows) => rows.reduce((acc, r) => ({ raw: acc.raw + r.raw, gzip: acc.gzip + r.gzip }), { raw: 0, gzip: 0 });

const initialRows = [...initial.keys()].map(row).sort((a, b) => b.gzip - a.gzip);
const initialTotal = sum(initialRows);
printTable("首屏静态闭包（入口 + index.html 预加载 + 同步 import，共 " + initialRows.length + " 个文件）", [
  ...initialRows,
  { name: "合计", ...initialTotal },
]);

const heavyChunks = lazyReport.flatMap((d) => d.chunks);
if (heavyChunks.length) printTable("按需懒加载的重型依赖分包", heavyChunks.map(row).sort((a, b) => b.gzip - a.gzip));

const jsFiles = allFiles.filter((f) => f.endsWith(".js"));
const cssFiles = allFiles.filter((f) => f.endsWith(".css"));
const woff2Files = allFiles.filter((f) => f.endsWith(".woff2"));
const total = (list) => sum(list.map((f) => sizeOf(f)));
const lazyJs = jsFiles.filter((f) => !initial.has(basename(f)));
const fontBytes = woff2Files.reduce((s, f) => s + statSync(f).size, 0);
printTable("全部产物汇总", [
  { name: "全部 JS（" + jsFiles.length + " 个）", ...total(jsFiles) },
  { name: "其中按需懒加载 JS（" + lazyJs.length + " 个）", ...total(lazyJs) },
  { name: "全部 CSS（" + cssFiles.length + " 个）", ...total(cssFiles) },
  { name: "woff2 字体（" + woff2Files.length + " 个，原始体积）", raw: fontBytes, gzip: fontBytes },
]);

console.log("\n懒加载边界守卫：");
for (const d of lazyReport) {
  const where = d.chunks.length ? d.chunks.join(", ") : "（未单独产出分包，按特征串检查）";
  console.log("  " + (d.ok ? "✓" : "✗") + " " + d.label + "：" + where);
}

if (failures.length) {
  console.error("\ncheck-dist: 校验失败\n- " + failures.join("\n- "));
  process.exit(1);
}

const entryJsSize = sizeOf(join(assetsDir, entryJs));
const entryCssSize = sizeOf(join(assetsDir, entryCss));
console.log(
  "\ncheck-dist: 校验通过 | 契约指纹 " +
    declared.slice(0, 12) +
    "… | 入口 JS " +
    kb(entryJsSize.gzip) +
    " kB gzip | 入口 CSS " +
    kb(entryCssSize.gzip) +
    " kB gzip | 首屏静态闭包 " +
    initialRows.length +
    " 个文件 " +
    kb(initialTotal.gzip) +
    " kB gzip | 懒加载边界 " +
    lazyReport.length +
    "/" +
    lazyReport.length +
    " 通过 | glass 懒加载包 " +
    glassLazyJs.length +
    " JS + " +
    glassLazyCss.length +
    " CSS",
);
