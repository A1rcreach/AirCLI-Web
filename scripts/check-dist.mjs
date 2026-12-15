/**
 * 构建产物检查：开发专用内容（设计样张的路由与代码）不得进入生产包；
 * 产物根目录必须有 contract-fingerprint.txt，内容等于 src/contract/contract.ts 的指纹（后端 websync 据此拒绝别的契约的构建）。
 * 用法：npm run build 之后 node scripts/check-dist.mjs（已接入 npm run build）。
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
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
const declared = /export const fingerprint = "([0-9a-f]{64})";/.exec(readFileSync("src/contract/contract.ts", "utf8"))?.[1];
const written = existsSync(join(dist, "contract-fingerprint.txt")) ? readFileSync(join(dist, "contract-fingerprint.txt"), "utf8") : null;
if (!declared || written !== declared + "\n") {
  console.error("产物里的 contract-fingerprint.txt（" + JSON.stringify(written) + "）不等于 src/contract/contract.ts 的指纹 " + declared);
  process.exit(1);
}
console.log("check-dist: 生产包不含设计样张；契约指纹 " + declared);
