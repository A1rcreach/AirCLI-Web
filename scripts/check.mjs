import { spawn } from "node:child_process";
import { performance } from "node:perf_hooks";

const NPX = process.platform === "win32" ? "npx.cmd" : "npx";
const NODE = process.execPath;

/**
 * 运行单个校验步骤并捕获完整输出（失败时原样吐出，不吞任何错误）。
 * @param {string} name
 * @param {string} cmd
 * @param {string[]} args
 */
function runStep(name, cmd, args) {
  return new Promise((resolve) => {
    const start = performance.now();
    const child = spawn(cmd, args, {
      stdio: ["ignore", "pipe", "pipe"],
      env: process.env,
    });
    const out = [];
    const err = [];
    child.stdout.on("data", (chunk) => out.push(chunk));
    child.stderr.on("data", (chunk) => err.push(chunk));
    child.on("error", (error) => {
      resolve({
        name,
        code: 1,
        ms: Math.round(performance.now() - start),
        stdout: Buffer.concat(out).toString("utf8"),
        stderr: Buffer.concat(err).toString("utf8") + "\n" + String(error),
      });
    });
    child.on("close", (code, signal) => {
      resolve({
        name,
        code: code ?? (signal ? 1 : 0),
        ms: Math.round(performance.now() - start),
        stdout: Buffer.concat(out).toString("utf8"),
        stderr: Buffer.concat(err).toString("utf8"),
      });
    });
  });
}

function fmt(ms) {
  return (ms / 1000).toFixed(2) + "s";
}

function printFailures(results) {
  for (const r of results) {
    if (r.code === 0) continue;
    process.stderr.write(`\n========== FAIL: ${r.name} (exit ${r.code}, ${fmt(r.ms)}) ==========\n`);
    if (r.stdout.trim()) process.stderr.write(r.stdout + (r.stdout.endsWith("\n") ? "" : "\n"));
    if (r.stderr.trim()) process.stderr.write(r.stderr + (r.stderr.endsWith("\n") ? "" : "\n"));
  }
}

const totalStart = performance.now();

// 阶段一：纯读校验并发（typecheck 1 核 + lint 2 核 + vitest <=4 核），无文件写入竞态
const phase1 = await Promise.all([
  runStep("typecheck", NPX, ["tsc", "--noEmit", "-p", "tsconfig.json"]),
  runStep("lint", NPX, ["eslint", ".", "--max-warnings", "0", "--concurrency", "2"]),
  runStep("test", NPX, ["vitest", "run"]),
]);

for (const r of phase1) {
  const mark = r.code === 0 ? "PASS" : "FAIL";
  const summary =
    r.name === "test"
      ? " | " +
        r.stdout
          .split("\n")
          .filter((l) => /Test Files|Tests /.test(l))
          .map((l) => l.trim())
          .slice(-2)
          .join(" ; ")
      : "";
  process.stdout.write(`[${mark}] ${r.name.padEnd(10)} ${fmt(r.ms)}${summary}\n`);
}

if (phase1.some((r) => r.code !== 0)) {
  printFailures(phase1);
  process.exit(1);
}

// 阶段二：构建与产物边界守卫（顺序执行，避免与阶段一争用 routeTree.gen.ts 与 dist/）
const buildRes = await runStep("build", NPX, ["vite", "build"]);
process.stdout.write(`[${buildRes.code === 0 ? "PASS" : "FAIL"}] ${"build".padEnd(10)} ${fmt(buildRes.ms)}\n`);
if (buildRes.code !== 0) {
  printFailures([buildRes]);
  process.exit(buildRes.code);
}

const distRes = await runStep("check-dist", NODE, ["scripts/check-dist.mjs"]);
const distSummary = distRes.stdout
  .split("\n")
  .find((l) => l.includes("check-dist: 校验通过"));
process.stdout.write(
  `[${distRes.code === 0 ? "PASS" : "FAIL"}] ${"check-dist".padEnd(10)} ${fmt(distRes.ms)}${distSummary ? " | " + distSummary.trim() : ""}\n`,
);
if (distRes.code !== 0) {
  printFailures([distRes]);
  process.exit(distRes.code);
}

const totalMs = Math.round(performance.now() - totalStart);
process.stdout.write(`[DONE] check      ${fmt(totalMs)}\n`);
