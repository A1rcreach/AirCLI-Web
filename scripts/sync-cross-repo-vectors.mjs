#!/usr/bin/env node
/**
 * 以 AirCLI-CTL/testdata/cross-repo 为单一真相源，同步（或校验）到本仓 testdata/cross-repo。
 * 用法：
 *   node scripts/sync-cross-repo-vectors.mjs          # 若 CTL 旁路存在则覆盖拷贝
 *   node scripts/sync-cross-repo-vectors.mjs --check  # 仅校验字节一致（CI）
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const ctlRoot = resolve(root, "../AirCLI-CTL");
const files = ["schedule-next-vectors.json", "retention-evaluate-vectors.json"];
const checkOnly = process.argv.includes("--check");

function sha(buf) {
  return createHash("sha256").update(buf).digest("hex");
}

mkdirSync(join(root, "testdata/cross-repo"), { recursive: true });
let drift = 0;
for (const name of files) {
  const src = join(ctlRoot, "testdata/cross-repo", name);
  const dst = join(root, "testdata/cross-repo", name);
  if (!existsSync(src)) {
    if (!existsSync(dst)) {
      console.error("missing both CTL source and local copy:", name);
      process.exit(2);
    }
    console.warn("CTL source absent; keeping local copy:", name);
    continue;
  }
  const srcBuf = readFileSync(src);
  if (checkOnly) {
    if (!existsSync(dst)) {
      console.error("local copy missing:", name);
      drift++;
      continue;
    }
    const dstBuf = readFileSync(dst);
    if (sha(srcBuf) !== sha(dstBuf)) {
      console.error("drift:", name);
      drift++;
    } else {
      console.log("ok:", name);
    }
  } else {
    writeFileSync(dst, srcBuf);
    console.log("synced:", name);
  }
}
if (drift) process.exit(1);
