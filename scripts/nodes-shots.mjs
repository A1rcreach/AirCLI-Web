/**
 * 节点模块截图（开发服务器，无需 build）。输出到参数目录，默认 /workspace/programs/aircli-notes。
 * 用法：node scripts/nodes-shots.mjs [输出目录]
 */
import { chromium } from "playwright";
import { createServer } from "vite";
import { mkdirSync } from "node:fs";
import { createContractFixture, createControlFixtures, createEventsFixture, createTerminalSocketFixture } from "./control-fixtures.mjs";

const outDir = process.argv[2] ?? "/workspace/programs/aircli-notes";
mkdirSync(outDir, { recursive: true });

const server = await createServer({
  configFile: new URL("../vite.config.ts", import.meta.url).pathname,
  server: { port: 5193, strictPort: true },
  logLevel: "error",
});
await server.listen();
const base = server.resolvedUrls.local[0].replace(/\/$/, "");
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/usr/bin/google-chrome" });

async function open(path, theme = "dark") {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1100 }, deviceScaleFactor: 2, locale: "zh-CN" });
  await context.route("**/api/contract", createContractFixture());
  await context.route("**/api/events**", createEventsFixture());
  await context.route("**/api/op/**", createControlFixtures({ theme, admin: true }));
  await context.routeWebSocket("**/api/session/channel", createTerminalSocketFixture());
  await context.addInitScript((th) => localStorage.setItem("aircli.settings.cache", JSON.stringify({ catalog: { items: [] }, snapshot: { account: "zhu", values: { "ui.theme": th } } })), theme);
  const page = await context.newPage();
  page.setDefaultTimeout(120000);
  await page.goto(base + path);
  await page.waitForSelector("[data-app-shell]");
  await page.waitForFunction((t) => document.documentElement.dataset.theme === t, theme);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(900);
  return { context, page };
}

async function shot(path, file, waitText) {
  const { context, page } = await open(path);
  if (waitText) await page.getByText(waitText).first().waitFor();
  await page.waitForTimeout(400);
  const dest = outDir + "/" + file;
  await page.screenshot({ path: dest, fullPage: false });
  await context.close();
  console.log("wrote", dest);
}

try {
  await shot("/hosts/local/services", "nodes-ref-services.png", "服务");
  await shot("/overview", "nodes-fleet.png", "tokyo-hub");
  {
    const { context, page } = await open("/hosts/n-edge-a");
    await page.getByText("edge-osaka").first().waitFor();
    await page.getByText("签名期望").first().scrollIntoViewIfNeeded();
    await page.waitForTimeout(400);
    await page.screenshot({ path: outDir + "/nodes-detail-edge-osaka.png", fullPage: false });
    await context.close();
    console.log("wrote", outDir + "/nodes-detail-edge-osaka.png");
  }
  await shot("/governance/enroll/tokens", "nodes-tokens.png", "现场登记");
  await shot("/hosts/local/sync", "nodes-sync.png", "sync-1");
  await shot("/hosts/local/restore", "nodes-restore.png", "rst-1");
  await shot("/hosts/local/restore/rst-1", "nodes-restore-detail-staged.png", "等待目标确认");
  await shot("/governance/enroll/setup", "nodes-enroll.png", "本机正在作为 Hub 运行");
} finally {
  await browser.close();
  await server.close();
}
