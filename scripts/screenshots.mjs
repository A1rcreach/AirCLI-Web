/**
 * 用无头浏览器给样张页和 app-shell 截图，并检查“外框固定、区域独立滚动”。
 * 用法：npm run build && node scripts/screenshots.mjs [输出目录]
 * 默认输出到 /workspace/aircli-web-shots（仓库外，不进 git）。
 */
import { chromium } from "playwright";
import { preview } from "vite";
import { mkdirSync } from "node:fs";

const outDir = process.argv[2] ?? "/workspace/aircli-web-shots";
mkdirSync(outDir, { recursive: true });

const server = await preview({ preview: { port: 4179, strictPort: false }, logLevel: "error" });
const base = server.resolvedUrls.local[0];
const executablePath = process.env.CHROME_PATH ?? "/usr/bin/google-chrome";
const browser = await chromium.launch({ executablePath });
const results = [];

async function open(theme, hash, viewport = { width: 1440, height: 900 }) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 2, locale: "zh-CN" });
  await context.addInitScript((t) => {
    localStorage.setItem("aircreach.theme", t);
    localStorage.setItem("aircreach.locale", "zh-CN");
  }, theme);
  const page = await context.newPage();
  await page.goto(base + "#" + hash);
  await page.waitForSelector("[data-app-shell]");
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(600);
  return { context, page };
}

async function checkShell(page, label) {
  const report = await page.evaluate(() => {
    const doc = document.scrollingElement;
    const main = document.querySelector("main [data-scroll-region]");
    const nav = document.querySelector("nav [data-scroll-region]");
    const sidebarTop = document.querySelector("nav").getBoundingClientRect().top;
    const topbarTop = document.querySelector("header").getBoundingClientRect().top;
    const before = main.scrollTop;
    main.scrollTop = 900;
    window.scrollTo(0, 500);
    return {
      bodyScrollable: doc.scrollHeight > doc.clientHeight,
      docScrollTop: doc.scrollTop,
      mainScrolled: main.scrollTop > before,
      mainOverflow: main.scrollHeight > main.clientHeight,
      navScrollTop: nav.scrollTop,
      sidebarTopAfter: document.querySelector("nav").getBoundingClientRect().top,
      topbarTopAfter: document.querySelector("header").getBoundingClientRect().top,
      sidebarTop,
      topbarTop,
    };
  });
  const ok = !report.bodyScrollable && report.docScrollTop === 0 && (report.mainScrolled || !report.mainOverflow) && report.navScrollTop === 0 && report.sidebarTop === report.sidebarTopAfter && report.topbarTop === report.topbarTopAfter;
  results.push({ label, ok, ...report });
  await page.evaluate(() => (document.querySelector("main [data-scroll-region]").scrollTop = 0));
  await page.waitForTimeout(250);
}

for (const theme of ["dark", "light"]) {
  const { context, page } = await open(theme, "/showcase");
  await checkShell(page, "showcase-" + theme);
  await page.screenshot({ path: `${outDir}/showcase-${theme}.png` });
  await page.evaluate(() => (document.querySelector("main [data-scroll-region]").scrollTop = 1500));
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${outDir}/showcase-${theme}-components.png` });
  await context.close();
}

{
  const { context, page } = await open("dark", "/overview");
  await page.keyboard.press("Control+.");
  await page.waitForTimeout(500);
  await checkShell(page, "app-shell");
  await page.evaluate(() => {
    document.querySelector("main [data-scroll-region]").scrollTop = 260;
    document.querySelector("aside [data-scroll-region]").scrollTop = 200;
  });
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${outDir}/app-shell.png` });
  await page.keyboard.press("Control+k");
  await page.waitForTimeout(400);
  await page.keyboard.type("zheng");
  await page.keyboard.press("Backspace");
  await page.keyboard.press("Backspace");
  await page.keyboard.press("Backspace");
  await page.keyboard.press("Backspace");
  await page.keyboard.press("Backspace");
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${outDir}/command-palette.png` });
  await context.close();
}

{
  const { context, page } = await open("dark", "/services", { width: 900, height: 800 });
  await page.screenshot({ path: `${outDir}/app-shell-compact.png` });
  await context.close();
}

await browser.close();
await new Promise((resolve) => server.httpServer.close(resolve));
console.log(JSON.stringify(results, null, 2));
if (results.some((r) => !r.ok)) process.exitCode = 1;
