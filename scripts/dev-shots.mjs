/**
 * 在开发服务器里打开设计样张页并截图（样张只在开发模式存在）。
 * 用法：node scripts/dev-shots.mjs [输出目录]（默认 /workspace/aircli-web-shots）。后端接口由 control-fixtures.mjs 拦截返回。
 */
import { chromium } from "playwright";
import { createServer } from "vite";
import { mkdirSync } from "node:fs";
import { createContractFixture, createControlFixtures, createEventsFixture } from "./control-fixtures.mjs";

const outDir = process.argv[2] ?? "/workspace/aircli-web-shots";
mkdirSync(outDir, { recursive: true });
const dev = await createServer({ server: { port: 5179, strictPort: false }, logLevel: "error" });
await dev.listen();
const base = dev.resolvedUrls.local[0].replace(/\/$/, "");
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/usr/bin/google-chrome" });
const results = [];
for (const theme of ["dark", "light", "glass"]) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, locale: "zh-CN" });
  await context.route("**/api/contract", createContractFixture());
  await context.route("**/api/events**", createEventsFixture());
  await context.route("**/api/op/**", createControlFixtures({ theme }));
  const page = await context.newPage();
  page.setDefaultTimeout(180000);
  await page.goto(base + "/showcase");
  await page.waitForFunction(() => document.querySelector("header [aria-current=page]")?.textContent?.includes("样张") && document.querySelector("main h1")?.textContent?.includes("Contrail"));
  await page.waitForFunction((t) => document.documentElement.dataset.theme === t, theme);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(1200);
  results.push({ label: "dev-showcase-" + theme, ok: true, title: await page.locator("header [aria-current=page]").first().innerText() });
  await page.screenshot({ path: outDir + "/dev-showcase-" + theme + ".png" });
  await context.close();
}
await browser.close();
await dev.close();
console.table(results);
