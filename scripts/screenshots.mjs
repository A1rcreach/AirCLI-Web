/**
 * 截图：三套主题（通知页：顶栏铃铛、收件箱、升级提示、Q6 无权导航提示）、总览与设置页、无权页，
 * 并确认生产包里没有 /showcase。同时检查“整页不滚动”。开发服务器里的样张页见 dev-shots.mjs。
 * 用法：npm run build && node scripts/screenshots.mjs [输出目录]（默认 /workspace/aircli-web-shots，仓库外）。
 * 后端接口由 ctl-fixtures.mjs 拦截返回（测试替身，只在脚本里）。
 */
import { chromium } from "playwright";
import { preview } from "vite";
import { mkdirSync } from "node:fs";
import { createCtlFixtures } from "./ctl-fixtures.mjs";

const outDir = process.argv[2] ?? "/workspace/aircli-web-shots";
mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/usr/bin/google-chrome" });
const results = [];

async function open(base, path, theme) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, locale: "zh-CN" });
  await context.route("**/api/op/**", createCtlFixtures({ theme }));
  const page = await context.newPage();
  // 开发服务器首次访问要预构建依赖，放宽等待
  page.setDefaultTimeout(120000);
  await page.goto(base + path);
  await page.waitForSelector("[data-app-shell]");
  await page.waitForFunction((t) => document.documentElement.dataset.theme === t, theme);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(800);
  return { context, page };
}

async function checkShell(page, label) {
  const r = await page.evaluate(() => {
    const doc = document.scrollingElement;
    window.scrollTo(0, 500);
    return { bodyScrollable: doc.scrollHeight > doc.clientHeight, docScrollTop: doc.scrollTop, theme: document.documentElement.dataset.theme };
  });
  results.push({ label, ok: !r.bodyScrollable && r.docScrollTop === 0, ...r });
}

const prod = await preview({ preview: { port: 4179, strictPort: false }, logLevel: "error" });
const prodBase = prod.resolvedUrls.local[0].replace(/\/$/, "");
for (const theme of ["dark", "light", "glass"]) {
  {
    const { context, page } = await open(prodBase, "/notifications", theme);
    await page.getByRole("link", { name: "身份和角色" }).focus();
    await page.waitForTimeout(600);
    await checkShell(page, "notifications-" + theme);
    await page.screenshot({ path: outDir + "/theme-" + theme + ".png" });
    await page.getByRole("button", { name: /^通知/ }).click();
    await page.waitForTimeout(600);
    await page.screenshot({ path: outDir + "/bell-" + theme + ".png" });
    await context.close();
  }
  {
    const { context, page } = await open(prodBase, "/settings/interaction", theme);
    await checkShell(page, "settings-" + theme);
    await page.screenshot({ path: outDir + "/settings-" + theme + ".png" });
    await context.close();
  }
  {
    const { context, page } = await open(prodBase, "/overview", theme);
    await checkShell(page, "overview-" + theme);
    await page.screenshot({ path: outDir + "/overview-" + theme + ".png" });
    await context.close();
  }
}
{
  const { context, page } = await open(prodBase, "/identity", "glass");
  await page.waitForTimeout(500);
  await page.screenshot({ path: outDir + "/no-access-glass.png" });
  await context.close();
}
{
  // 生产包里 /showcase 不存在：落到根级 404 页
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: "zh-CN" });
  await context.route("**/api/op/**", createCtlFixtures({ theme: "dark" }));
  const page = await context.newPage();
  await page.goto(prodBase + "/showcase");
  await page.waitForTimeout(1500);
  const notFound = await page.getByText("页面不存在").count();
  const showcase = await page.getByText("设计样张").count();
  results.push({ label: "prod-showcase-absent", ok: notFound > 0 && showcase === 0 });
  await context.close();
}
await prod.close();

await browser.close();
console.table(results);
if (results.some((r) => !r.ok)) process.exit(1);
