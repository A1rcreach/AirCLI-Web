/**
 * 构建产物检查：开发专用内容（设计样张的路由与代码）不得进入生产包。
 * 用法：npm run build 之后 node scripts/check-dist.mjs（已接入 npm run build）。
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const dist = "dist";
const files = (d) => readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? files(join(d, n)) : [join(d, n)]));
const markers = [/showcase/i, /ShowcasePage/, /设计样张/];
const offenders = files(dist)
  .filter((f) => /\.(js|css|html)$/.test(f))
  .flatMap((f) => {
    const text = readFileSync(f, "utf8");
    return markers.filter((m) => m.test(text)).map((m) => f + " ← " + m);
  });
if (offenders.length) {
  console.error("生产包里出现开发专用内容：\n" + offenders.join("\n"));
  process.exit(1);
}
console.log("check-dist: 生产包不含设计样张");
