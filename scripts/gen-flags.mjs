/**
 * 彩色国旗 SVG Sprite 构建管线：
 * - 以 src/node-scope/host-meta.ts 的 REGION_CATALOG 为唯一真相源，提取全部唯一 ISO 3166-1 alpha-2 国家/地区码；
 * - 从本地 devDependency flag-icons（4x3，统一 viewBox="0 0 640 480"）读取 SVG，零外网请求、零运行时依赖；
 * - 为每个内部 id 统一加 `flag-<CC>-` 前缀并改写 url(#...) 与 href/xlink:href="#..."，彻底消除跨国 ID 碰撞；
 * - 将全部 <defs> 子节点提升至 sprite 根 <defs>，保证跨浏览器 <use> 引用 clipPath/渐变 100% 稳定；
 * - 强校验：零重复 id、零悬空内部引用，并将压缩后的单文件 sprite 写入 src/assets/flags.svg。
 *
 * 用法：node scripts/gen-flags.mjs（或 npm run flags:gen）
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { gzipSync } from "node:zlib";

const ROOT = join(import.meta.dirname, "..");
const HOST_META_PATH = join(ROOT, "src/node-scope/host-meta.ts");
const FLAG_SRC_DIR = join(ROOT, "node_modules/flag-icons/flags/4x3");
const OUTPUT_PATH = join(ROOT, "src/assets/flags.svg");
const EXPECTED_VIEWBOX = "0 0 640 480";

/** 从 src/node-scope/host-meta.ts 的 REGION_CATALOG 中解析唯一 ISO 国家/地区码（单一真相源）。 */
export function readRegionCodesFromHostMeta(source = readFileSync(HOST_META_PATH, "utf8")) {
  const start = source.indexOf("const REGION_CATALOG");
  if (start < 0) throw new Error("未在 src/node-scope/host-meta.ts 中找到 REGION_CATALOG");
  const end = source.indexOf("];", start);
  if (end < 0) throw new Error("REGION_CATALOG 块未正常闭合");
  const block = source.slice(start, end);
  const codes = [...block.matchAll(/\bcode:\s*"([A-Z]{2})"/g)].map((m) => m[1]);
  const unique = [...new Set(codes)].sort();
  if (unique.length === 0) throw new Error("未从 REGION_CATALOG 中解析到任何 2 位 ISO 地区码");
  return unique;
}

/** 轻量确定性 SVG 压缩（移除注释与标签间多余空白，保留属性与 path 精度）。 */
function minifySvgFragment(svg) {
  return svg
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/>\s+</g, "><")
    .trim();
}

/**
 * 解析单面旗帜 SVG：
 * - 校验 viewBox 一致性；
 * - 提取并提升 <defs>；
 * - 统一重写所有内部 id、url(#...) 及 href/xlink:href="#..." 为 `flag-<CC>-<name>`。
 */
function transformFlagSvg(code, rawSvg) {
  const cc = code.toUpperCase();
  const lc = code.toLowerCase();
  const openMatch = /<svg\b([^>]*)>([\s\S]*?)<\/svg>/i.exec(rawSvg);
  if (!openMatch) throw new Error(`flag-icons/${lc}.svg 格式异常：缺少 <svg> 根节点`);

  const attrs = openMatch[1] ?? "";
  const viewBox = /\bviewBox="([^"]+)"/i.exec(attrs)?.[1];
  if (viewBox !== EXPECTED_VIEWBOX) {
    throw new Error(`flag-icons/${lc}.svg 的 viewBox="${viewBox}" 不等于预期 "${EXPECTED_VIEWBOX}"`);
  }

  let inner = openMatch[2] ?? "";
  if (/<style\b/i.test(inner)) {
    throw new Error(`flag-icons/${lc}.svg 包含 <style> 标签，暂不支持合并以避免类名污染`);
  }

  // 收集全部内部 ID 并生成唯一前缀映射（跳过重复冗余的 `<lc>-` 前缀）
  const idMap = new Map();
  for (const m of inner.matchAll(/\bid="([^"]+)"/g)) {
    const rawId = m[1];
    if (!rawId || idMap.has(rawId)) continue;
    const stripped = rawId.startsWith(`${lc}-`) ? rawId.slice(lc.length + 1) : rawId;
    const mapped = `flag-${cc}-${stripped}`;
    idMap.set(rawId, mapped);
  }

  // 重写定义与所有引用（xlink:href 统一升级为现代 SVG 2 href）
  inner = inner
    .replace(/\bid="([^"]+)"/g, (_, id) => `id="${idMap.get(id) ?? `flag-${cc}-${id}`}"`)
    .replace(/url\(#([^)\s]+)\)/g, (_, id) => `url(#${idMap.get(id) ?? id})`)
    .replace(/\bxlink:href="#([^"]+)"/g, (_, id) => `href="#${idMap.get(id) ?? id}"`)
    .replace(/\bhref="#([^"]+)"/g, (_, id) => `href="#${idMap.get(id) ?? id}"`);

  // 提取全部 <defs> 子节点提升至 sprite 根 <defs>
  const defsParts = [];
  inner = inner.replace(/<defs\b[^>]*>([\s\S]*?)<\/defs>/gi, (_, content) => {
    const cleaned = minifySvgFragment(content);
    if (cleaned) defsParts.push(cleaned);
    return "";
  });

  return {
    symbolId: `flag-${cc}`,
    defs: defsParts.join(""),
    body: minifySvgFragment(inner),
  };
}

/** 校验整份 Sprite 不存在重复 id 或悬空 #id 引用。 */
function validateSprite(svg) {
  const seenIds = new Set();
  for (const m of svg.matchAll(/\bid="([^"]+)"/g)) {
    const id = m[1];
    if (seenIds.has(id)) throw new Error(`flags.svg 检测到重复 id: "${id}"`);
    seenIds.add(id);
  }
  for (const m of svg.matchAll(/url\(#([^)\s]+)\)/g)) {
    const ref = m[1];
    if (!seenIds.has(ref)) throw new Error(`flags.svg 检测到悬空 url(#${ref}) 引用`);
  }
  for (const m of svg.matchAll(/\b(?:xlink:)?href="#([^"]+)"/g)) {
    const ref = m[1];
    if (!seenIds.has(ref)) throw new Error(`flags.svg 检测到悬空 href="#${ref}" 引用`);
  }
  return seenIds.size;
}

/** 构建完整的单文件 SVG Sprite 字符串与统计信息。 */
export function buildFlagsSprite(codes = readRegionCodesFromHostMeta()) {
  const allDefs = [];
  const symbols = [];
  for (const code of codes) {
    const file = join(FLAG_SRC_DIR, `${code.toLowerCase()}.svg`);
    const rawSvg = readFileSync(file, "utf8");
    const entry = transformFlagSvg(code, rawSvg);
    if (entry.defs) allDefs.push(entry.defs);
    symbols.push(`<symbol id="${entry.symbolId}" viewBox="${EXPECTED_VIEWBOX}">${entry.body}</symbol>`);
  }

  const defsBlock = allDefs.length > 0 ? `<defs>${allDefs.join("")}</defs>` : "";
  const svg =
    `<!-- 由 scripts/gen-flags.mjs 生成，不要手改。 -->\n` +
    `<svg xmlns="http://www.w3.org/2000/svg">${defsBlock}${symbols.join("")}</svg>\n`;

  const idCount = validateSprite(svg);
  return {
    svg,
    codes,
    idCount,
    rawBytes: Buffer.byteLength(svg, "utf8"),
    gzipBytes: gzipSync(svg).length,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = buildFlagsSprite();
  mkdirSync(dirname(OUTPUT_PATH), { recursive: true });
  writeFileSync(OUTPUT_PATH, result.svg, "utf8");
  console.log(
    `flags.svg: ${result.codes.length} flags (${result.codes.join(", ")}) | ${result.idCount} unique ids | ${(result.rawBytes / 1024).toFixed(2)} kB raw / ${(result.gzipBytes / 1024).toFixed(2)} kB gzip`,
  );
}
