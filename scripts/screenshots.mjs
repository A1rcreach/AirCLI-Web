/**
 * 三套主题的截图，并检查“外框固定、区域独立滚动”。
 * 用法：npm run build && node scripts/screenshots.mjs [输出目录]（默认 /workspace/aircli-web-shots，仓库外）。
 * 后端接口用 Playwright 拦截 /api/op/* 并返回夹具（测试替身，只在本脚本里），生产代码不含任何假实现。
 */
import { chromium } from "playwright";
import { preview } from "vite";
import { mkdirSync } from "node:fs";

const outDir = process.argv[2] ?? "/workspace/aircli-web-shots";
mkdirSync(outDir, { recursive: true });

const allow = (effect = "read", confirm = "none") => ({ allow: true, effect, confirm });
const deny = (reason_code) => ({ allow: false, reason_code, effect: "read", confirm: "none" });
const FIXTURES = {
  "policy.capabilities": {
    authz_revision: 42,
    subject: { account: "zhu", roles: ["member", "ops"] },
    web_read_only: false,
    ops: {
      "system.status": allow(), "service.list": allow(), "gateway.status": allow(), "cert.list": allow(),
      "identity.account.list": deny("class-admin-only"), "audit.authz.list": deny("no-role"),
      "notify.list": allow(), "monitor.items": allow(), "plugin.list": allow(), "system.config.show": allow(),
      "policy.factory.show": allow(), "policy.factory.dismiss": allow("write", "none"),
    },
  },
  "policy.factory.show": { pending: { role: "member", from_digest: "3f9a1c0e7b2d44aa", to_digest: "8c21de9f0a6b13ce", published_at: "2026-12-13T08:00:00Z" } },
  "policy.explain": { allow: false, rule: "class admin-only", reason: "identity.account.list 属于 admin-only 类，只有 admin 角色可以执行", reason_code: "class-admin-only", roles: ["member", "ops"] },
};

const server = await preview({ preview: { port: 4179, strictPort: false }, logLevel: "error" });
const base = server.resolvedUrls.local[0].replace(/\/$/, "");
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/usr/bin/google-chrome" });
const results = [];

async function open(path) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, locale: "zh-CN" });
  await context.route("**/api/op/**", (route) => {
    const op = new URL(route.request().url()).pathname.split("/").pop();
    const result = FIXTURES[op];
    return route.fulfill(result ? { status: 200, contentType: "application/json", body: JSON.stringify({ result, authz_revision: 42 }) } : { status: 404, contentType: "application/json", body: JSON.stringify({ error: { message: "unknown op " + op } }) });
  });
  const page = await context.newPage();
  await page.goto(base + path);
  await page.waitForSelector("[data-app-shell]");
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(700);
  return { context, page };
}

async function setTheme(page, theme) {
  for (let i = 0; i < 3; i++) {
    if ((await page.evaluate(() => document.documentElement.dataset.theme)) === theme) return;
    await page.keyboard.press("Control+k");
    await page.keyboard.type("主题");
    await page.keyboard.press("Enter");
    await page.waitForTimeout(400);
  }
}

async function checkShell(page, label) {
  const r = await page.evaluate(() => {
    const doc = document.scrollingElement;
    window.scrollTo(0, 500);
    return { bodyScrollable: doc.scrollHeight > doc.clientHeight, docScrollTop: doc.scrollTop, theme: document.documentElement.dataset.theme };
  });
  results.push({ label, ok: !r.bodyScrollable && r.docScrollTop === 0, ...r });
}

for (const theme of ["dark", "light", "glass"]) {
  const { context, page } = await open("/notifications");
  await setTheme(page, theme);
  await page.mouse.move(120, 300);
  // 聚焦一个无权导航项，让原因提示出现（Q6）
  await page.getByRole("link", { name: "身份和角色" }).focus();
  await page.waitForTimeout(700);
  await checkShell(page, "notifications-" + theme);
  await page.screenshot({ path: outDir + "/theme-" + theme + ".png" });
  await context.close();
}
{
  const { context, page } = await open("/identity");
  await page.waitForTimeout(500);
  await page.screenshot({ path: outDir + "/no-access-dark.png" });
  await context.close();
}

await browser.close();
await server.close();
console.table(results);
if (results.some((r) => !r.ok)) process.exit(1);
