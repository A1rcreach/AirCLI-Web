/**
 * 构建产物检查：
 * 1. 开发专用内容（设计样张的路由与代码）不得进入生产包；
 * 2. 产物根目录必须有 contract-fingerprint.txt，内容等于 src/contract/contract.ts 的指纹（后端 websync 据此拒绝别的契约的构建）；
 * 3. 旗舰玻璃主题运行时包（packs/glass）必须独立分包产出，不得打入首屏入口 JS/CSS 或静态预加载；
 * 4. 首屏入口 JS 与入口 CSS 的 gzip 体积不得超过预设预算上限；
 * 5. 字体构建管线守卫：禁止旧重复 CJK 字族、Smiley Sans、font-display:block 以及重复 .woff2 声明进入产物。
 * 用法：npm run build 之后 node scripts/check-dist.mjs（已接入 npm run build）。
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";

const dist = "dist";
const files = (d) =>
  readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? files(join(d, n)) : [join(d, n)]));

// 1. 开发专用内容守卫
const markers = [/showcase/i, /ShowcasePage/, /设计样张/];
const allFiles = files(dist);
const offenders = allFiles
  .filter((f) => /\.(js|css|html)$/.test(f))
  .flatMap((f) => {
    const text = readFileSync(f, "utf8");
    return markers.filter((m) => m.test(text)).map((m) => f + " ← " + m);
  });
if (offenders.length) {
  console.error("生产包里出现开发专用内容：\n" + offenders.join("\n"));
  process.exit(1);
}

// 2. 契约指纹守卫
const declared = /export const fingerprint = "([0-9a-f]{64})";/.exec(
  readFileSync("src/contract/contract.ts", "utf8"),
)?.[1];
const written = existsSync(join(dist, "contract-fingerprint.txt"))
  ? readFileSync(join(dist, "contract-fingerprint.txt"), "utf8")
  : null;
if (!declared || written !== declared + "\n") {
  console.error(
    "产物里的 contract-fingerprint.txt（" +
      JSON.stringify(written) +
      "）不等于 src/contract/contract.ts 的指纹 " +
      declared,
  );
  process.exit(1);
}

// 3. 旗舰玻璃主题独立分包与首屏隔离守卫
const indexHtml = readFileSync(join(dist, "index.html"), "utf8");
const entryJsMatch = /<script[^>]+src="\/assets\/(index-[^"]+\.js)"/.exec(indexHtml);
const entryCssMatch = /<link[^>]+href="\/assets\/(index-[^"]+\.css)"/.exec(indexHtml);
if (!entryJsMatch || !entryCssMatch) {
  console.error("未在 dist/index.html 中找到首屏入口 index-*.js 或 index-*.css");
  process.exit(1);
}

const entryJsPath = join(dist, "assets", entryJsMatch[1]);
const entryCssPath = join(dist, "assets", entryCssMatch[1]);
const entryJsBuf = readFileSync(entryJsPath);
const entryCssBuf = readFileSync(entryCssPath);
const entryJsText = entryJsBuf.toString("utf8");
const entryCssText = entryCssBuf.toString("utf8");

const glassLazyJs = allFiles.filter((f) => /\/glass-[^/]+\.js$/.test(f));
const glassLazyCss = allFiles.filter((f) => /\/glass-[^/]+\.css$/.test(f));
if (glassLazyJs.length === 0 || glassLazyCss.length === 0) {
  console.error("旗舰玻璃主题运行时包未产出独立懒加载 chunk（缺少 glass-*.js 或 glass-*.css）");
  process.exit(1);
}

if (/glass-[^"]+\.(?:js|css)/.test(indexHtml)) {
  console.error("旗舰玻璃主题 chunk 不得出现在 dist/index.html 首屏静态预加载列表里");
  process.exit(1);
}

const glassLeakMarkers = [/aircreach-liquid-refract/, /ac-glass-stage-field/, /ac-glass-orb/];
for (const marker of glassLeakMarkers) {
  if (marker.test(entryJsText) || marker.test(entryCssText)) {
    console.error("旗舰玻璃主题代码泄漏进了首屏入口包：" + marker);
    process.exit(1);
  }
}

// 4. 首屏入口 gzip 体积预算守卫（按当前实测留出约 15–20 kB 演进余量）
const ENTRY_JS_GZIP_BUDGET_KB = 130;
const ENTRY_CSS_GZIP_BUDGET_KB = 75;
const entryJsGzipKb = +(gzipSync(entryJsBuf).length / 1024).toFixed(2);
const entryCssGzipKb = +(gzipSync(entryCssBuf).length / 1024).toFixed(2);
const glassJsGzipKb = +(gzipSync(readFileSync(glassLazyJs[0])).length / 1024).toFixed(2);
const glassCssGzipKb = +(gzipSync(readFileSync(glassLazyCss[0])).length / 1024).toFixed(2);

if (entryJsGzipKb > ENTRY_JS_GZIP_BUDGET_KB) {
  console.error(
    `首屏入口 JS（${entryJsMatch[1]}）gzip 体积 ${entryJsGzipKb} kB 超过预算上限 ${ENTRY_JS_GZIP_BUDGET_KB} kB`,
  );
  process.exit(1);
}
if (entryCssGzipKb > ENTRY_CSS_GZIP_BUDGET_KB) {
  console.error(
    `首屏入口 CSS（${entryCssMatch[1]}）gzip 体积 ${entryCssGzipKb} kB 超过预算上限 ${ENTRY_CSS_GZIP_BUDGET_KB} kB`,
  );
  process.exit(1);
}

// 5. 字体管线去重与产物守卫
const forbiddenFontMarkers = [/AC CJK Text/, /AC CJK Display/, /AC CJK Mono/, /Smiley Sans/, /font-display:\s*block/];
for (const marker of forbiddenFontMarkers) {
  if (marker.test(entryCssText)) {
    console.error("首屏 CSS 出现已废弃字体或阻塞渲染声明：" + marker);
    process.exit(1);
  }
}

const woff2Refs = [...entryCssText.matchAll(/url\(([^)]+\.woff2)\)/g)].map((m) => m[1]);
if (new Set(woff2Refs).size !== woff2Refs.length) {
  console.error(
    `首屏 CSS 存在重复的 .woff2 @font-face 引用（总计 ${woff2Refs.length}，唯一 ${new Set(woff2Refs).size}），禁止重复生成字体分片`,
  );
  process.exit(1);
}

const smileyAssets = allFiles.filter((f) => /smiley-sans/i.test(f));
if (smileyAssets.length > 0) {
  console.error("产物中仍存在已移除的 Smiley Sans 字体资源：\n" + smileyAssets.join("\n"));
  process.exit(1);
}

const woff2Files = allFiles.filter((f) => f.endsWith(".woff2"));
const woff2TotalMb = +(
  woff2Files.reduce((sum, f) => sum + statSync(f).size, 0) /
  (1024 * 1024)
).toFixed(2);

console.log(
  `check-dist: 校验通过 | 契约指纹 ${declared.slice(0, 12)}… | 首屏 JS ${entryJsGzipKb}/${ENTRY_JS_GZIP_BUDGET_KB} kB gzip | 首屏 CSS ${entryCssGzipKb}/${ENTRY_CSS_GZIP_BUDGET_KB} kB gzip | woff2 ${woff2Files.length} 个（${woff2TotalMb} MB）| glass 懒加载包 ${glassJsGzipKb} kB JS + ${glassCssGzipKb} kB CSS`,
);
