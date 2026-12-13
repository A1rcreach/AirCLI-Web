// 生成 src/styles/fonts.css：全部字体都是内置资源（node_modules 里的 Fontsource 包，随 Vite 产物打包），不用系统字体、不写 local()。
// 中文 Noto Sans SC 可变字体分片按三种角色注册别名族（同一批文件，浏览器只缓存一份），并覆盖纵向度量与对应拉丁字体对齐（brand.md 第 5.3 节）。
// 用法：node scripts/gen-fonts.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dirname, "..");
const pkg = (p) => join(root, "node_modules", p);

/** [包 CSS, 包内 files 目录的相对引用前缀, 输出族名, 度量覆盖] */
const SOURCES = [
  ["@fontsource-variable/ibm-plex-sans/wght.css", "IBM Plex Sans Variable", null],
  ["@fontsource-variable/sora/wght.css", "Sora Variable", null],
  ["@fontsource-variable/jetbrains-mono/wght.css", "JetBrains Mono Variable", null],
  ["@fontsource-variable/noto-sans-sc/wght.css", "AC CJK Text", "ascent-override: 102.5%; descent-override: 27.5%; line-gap-override: 0%;"],
  ["@fontsource-variable/noto-sans-sc/wght.css", "AC CJK Display", "ascent-override: 97%; descent-override: 29%; line-gap-override: 0%;"],
  ["@fontsource-variable/noto-sans-sc/wght.css", "AC CJK Mono", "ascent-override: 102%; descent-override: 30%; line-gap-override: 0%;"],
  ["@fontsource/smiley-sans/chinese-simplified-400-italic.css", "Smiley Sans", "ascent-override: 97%; descent-override: 29%; line-gap-override: 0%;"],
];

const out = ["/* 由 scripts/gen-fonts.mjs 生成，不要手改。 */"];
for (const [css, family, metrics] of SOURCES) {
  const dir = css.split("/").slice(0, -1).join("/");
  const text = readFileSync(pkg(css), "utf8");
  for (const block of text.match(/@font-face\s*\{[^}]*\}/g) ?? []) {
    let face = block
      .replace(/font-family:\s*'[^']+'/, `font-family: "${family}"`)
      .replace(/font-display:\s*swap/, "font-display: block")
      .replace(/url\(\.\/files\//g, `url(../../node_modules/${dir}/files/`)
      // 只保留 woff2，不打包 woff
      .replace(/,\s*url\([^)]*\.woff\) format\('woff'\)/g, "");
    if (metrics) face = face.replace(/\}\s*$/, `  ${metrics}\n}`);
    out.push(face);
  }
}
writeFileSync(join(root, "src/styles/fonts.css"), out.join("\n\n") + "\n");
console.log("fonts.css:", out.length - 1, "faces");
