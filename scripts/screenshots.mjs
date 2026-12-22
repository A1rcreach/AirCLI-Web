/**
 * 截图与外壳不滚动回归验证脚本：遍历关键页面与暗色/亮色/玻璃主题，确认整页不滚动且无 /showcase 泄露。
 * 用法：npm run build && node scripts/screenshots.mjs [输出目录]（默认系统临时目录 aircli-web-shots）。
 * 后端接口由 control-fixtures.mjs 拦截返回（测试替身，仅用于脚本）。
 */
import { chromium } from "playwright";
import { preview } from "vite";
import { mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { contractMismatchFixture, createContractFixture, createControlFixtures, createEventsFixture, createTerminalSocketFixture } from "./control-fixtures.mjs";

const outDir = process.argv[2] ?? process.env.AIRCTL_SHOT_DIR ?? join(tmpdir(), "aircli-web-shots");
mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
const results = [];

async function open(base, path, theme, { admin = false, gateway = "running", podman = false, imageUpdate = false, composeRace = false } = {}) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, locale: "zh-CN" });
  await context.route("**/api/contract", createContractFixture());
  await context.route("**/api/events**", createEventsFixture());
  await context.route("**/api/op/**", createControlFixtures({ theme, admin, gateway, podman, imageUpdate, composeRace }));
  await context.routeWebSocket("**/api/session/channel", createTerminalSocketFixture());
  const page = await context.newPage();
  // 开发服务器首次访问要预构建依赖，放宽等待
  page.setDefaultTimeout(120000);
  await page.goto(base + path);
  await page.waitForSelector("[data-app-shell]");
  await page.waitForFunction((t) => document.documentElement.dataset.theme === t, theme);
  await page.evaluate(() => document.fonts.ready);
  // 终端光标不闪，截图每次一样
  await page.addStyleTag({ content: ".animate-term-cursor { animation: none !important }" });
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
    await page.getByRole("link", { name: "身份和权限" }).focus();
    await page.waitForTimeout(600);
    await checkShell(page, "notifications-" + theme);
    await page.screenshot({ path: outDir + "/theme-" + theme + ".png" });
    await page.getByRole("button", { name: /^通知/ }).click();
    await page.waitForTimeout(600);
    await page.screenshot({ path: outDir + "/bell-" + theme + ".png" });
    await context.close();
  }
  {
    const { context, page } = await open(prodBase, "/governance/settings/interaction", theme);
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
async function openLogin(theme, viewport = { width: 1440, height: 900 }) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 2, locale: "zh-CN" });
  await context.route("**/api/contract", createContractFixture());
  await context.route("**/api/events**", createEventsFixture());
  await context.route("**/api/op/**", createControlFixtures({ theme }));
  // 登录夹具：密码 demo 之外一律按后端的统一拒绝返回 403
  await context.route("**/api/login", (route) => {
    const body = JSON.parse(route.request().postData() ?? "{}");
    return body.password === "demo"
      ? route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ result: { account: body.account, expires_at: 0 } }) })
      : route.fulfill({ status: 403, contentType: "application/json", body: JSON.stringify({ error: { code: "AIR-DENIED", text: { key: "err.detail.sign_in_refused_wrong_user_name_password_1cd7cd" }, request_id: "r-7f3a" } }) });
  });
  const page = await context.newPage();
  page.setDefaultTimeout(120000);
  await page.goto(prodBase + "/login?redirect=/governance/audit");
  await page.waitForSelector("form[aria-label]");
  await page.waitForFunction((t) => document.documentElement.dataset.theme === t, theme);
  await page.evaluate(() => document.fonts.ready);
  // 等航迹描线（1400ms）和入场动画走完
  await page.waitForTimeout(2200);
  return { context, page };
}
for (const theme of ["dark", "light", "glass"]) {
  const { context, page } = await openLogin(theme);
  await checkShell(page, "login-" + theme);
  await page.screenshot({ path: outDir + "/login-" + theme + ".png" });
  if (theme === "dark") {
    await page.getByLabel("账号").fill("zhu");
    await page.getByLabel("密码", { exact: true }).fill("wrong");
    await page.getByRole("button", { name: "登录" }).click();
    await page.getByRole("alert").waitFor();
    await page.waitForTimeout(300);
    await page.screenshot({ path: outDir + "/login-refused-dark.png" });
  }
  await context.close();
}
{
  const { context, page } = await openLogin("glass", { width: 390, height: 844 });
  await checkShell(page, "login-narrow-glass");
  await page.screenshot({ path: outDir + "/login-narrow-glass.png" });
  await context.close();
}
for (const theme of ["dark", "light", "glass"]) {
  const { context, page } = await open(prodBase, "/governance/audit", theme);
  await page.getByRole("table").waitFor();
  await page.screenshot({ path: outDir + "/audit-" + theme + ".png" });
  if (theme === "dark") {
    await page.getByText("service.restart").first().click();
    await page.getByText("意图").waitFor();
    await page.getByRole("button", { name: "按现在的规则重新判定" }).click();
    await page.waitForTimeout(500);
    await page.screenshot({ path: outDir + "/audit-detail-dark.png" });
  }
  await context.close();
}
{
  // 敏感请求的详情：授权审计的登录意图显示保存的投影；执行审计的 plan.apply 结果显示同一请求意图的投影，而不是结果上的计划状态
  const { context, page } = await open(prodBase, "/governance/audit?range=all", "dark");
  await page.getByRole("table").waitFor();
  await page.getByText("identity.login").first().click();
  const panel = page.getByRole("region", { name: "详情" });
  await panel.getByText("已保存的请求").waitFor();
  await page.waitForTimeout(400);
  results.push({ label: "audit-projection-login", ok: (await panel.getByText('"account": "alice"', { exact: false }).count()) > 0 });
  await page.screenshot({ path: outDir + "/audit-projection-login-dark.png" });
  await context.close();
}
{
  const { context, page } = await open(prodBase, "/governance/audit?layer=exec&range=all", "light");
  const table = page.getByRole("table", { name: "执行审计" });
  await table.waitFor();
  await table.getByText("plan.apply").first().click();
  const panel = page.getByRole("region", { name: "详情" });
  await panel.getByText("已保存的请求").waitFor();
  await page.waitForTimeout(400);
  results.push({ label: "audit-projection-plan-result-shows-intent", ok: (await panel.getByText("cert-import-7f3a", { exact: false }).count()) > 0 && (await panel.getByText('"state":"applied"', { exact: false }).count()) === 0 });
  await page.screenshot({ path: outDir + "/audit-projection-plan-light.png" });
  await context.close();
}
for (const theme of ["dark", "light", "glass"]) {
  const { context, page } = await open(prodBase, "/hosts/local/certificates", theme);
  await page.getByRole("table").waitFor();
  await page.waitForTimeout(400);
  await page.screenshot({ path: outDir + "/certificates-" + theme + ".png" });
  if (theme === "dark") {
    await page.getByRole("table").getByText("api", { exact: true }).click();
    await page.getByText("SHA-256 指纹").waitFor();
    await page.waitForTimeout(400);
    await page.screenshot({ path: outDir + "/certificates-detail-dark.png" });
    await page.goto(prodBase + "/hosts/local/certificates");
    await page.getByRole("button", { name: "申请证书" }).click();
    await page.getByLabel("名字").fill("shop");
    await page.getByLabel("域名").fill("shop.aircreach.dev, www.shop.aircreach.dev");
    await page.waitForTimeout(400);
    await page.screenshot({ path: outDir + "/certificates-acme-dark.png" });
  }
  await context.close();
}
for (const theme of ["dark", "light", "glass"]) {
  const { context, page } = await open(prodBase, "/hosts/local/certificates?view=channel", theme, { admin: true });
  await page.getByRole("table", { name: "内部通道证书" }).waitFor();
  await page.getByRole("region", { name: "内部通道 CA（主机代理）" }).getByText(/^[0-9a-f]{2}:/).waitFor();
  await page.waitForTimeout(400);
  await page.screenshot({ path: outDir + "/certificates-channel-" + theme + ".png" });
  if (theme === "dark") {
    await page.getByRole("button", { name: "吊销并换发" }).click();
    await page.getByLabel("吊销理由").fill("例行轮换：怀疑旧主机泄露");
    await page.waitForTimeout(400);
    await page.screenshot({ path: outDir + "/certificates-channel-revoke-dark.png" });
  }
  await context.close();
}
for (const theme of ["dark", "light", "glass"]) {
  const { context, page } = await open(prodBase, "/hosts/local/sites", theme, { admin: true });
  await page.getByRole("table", { name: "站点列表" }).waitFor();
  await page.getByRole("region", { name: "网关进程" }).getByText("运行中").waitFor();
  await page.waitForTimeout(400);
  await page.screenshot({ path: outDir + "/sites-" + theme + ".png" });
  if (theme === "dark") {
    await page.getByRole("table", { name: "站点列表" }).getByText("aircreach.dev, www.aircreach.dev").click();
    await page.getByText("/grafana").waitFor();
    await page.waitForTimeout(400);
    await page.screenshot({ path: outDir + "/sites-detail-dark.png" });
    await page.getByRole("button", { name: "编辑站点" }).click();
    await page.getByRole("dialog").waitFor();
    await page.waitForTimeout(400);
    await page.screenshot({ path: outDir + "/sites-edit-dark.png" });
  }
  await context.close();
}
{
  const { context, page } = await open(prodBase, "/hosts/local/sites", "dark", { admin: true, gateway: "backoff" });
  await page.getByRole("region", { name: "网关进程" }).getByText("等待重试").waitFor();
  await page.waitForTimeout(400);
  await page.screenshot({ path: outDir + "/sites-backoff-dark.png" });
  await context.close();
}
for (const theme of ["dark", "light", "glass"]) {
  const { context, page } = await open(prodBase, "/hosts/local/system", theme);
  await page.getByText("受管根目录").waitFor();
  await page.waitForTimeout(300);
  await page.screenshot({ path: outDir + "/system-" + theme + ".png" });
  await context.close();
}
for (const theme of ["dark", "light", "glass"]) {
  const { context, page } = await open(prodBase, "/hosts/local/discovery", theme);
  await page.getByRole("table").waitFor();
  if (theme === "dark") {
    await page.getByLabel("服务名").fill("web");
    await page.getByRole("button", { name: "检查", exact: true }).click();
    await page.getByText("mode 0777", { exact: true }).scrollIntoViewIfNeeded();
  }
  await page.waitForTimeout(300);
  await page.screenshot({ path: outDir + "/monitoring-" + theme + ".png" });
  await context.close();
}
{
  const { context, page } = await open(prodBase, "/hosts/local/discovery?view=items&category=external", "dark");
  await page.getByRole("table").waitFor();
  await page.screenshot({ path: outDir + "/monitoring-items-dark.png" });
  await context.close();
}
for (const theme of ["dark", "light", "glass"]) {
  const { context, page } = await open(prodBase, "/governance/identity/accounts", theme, { admin: true });
  await page.getByRole("table").waitFor();
  await page.screenshot({ path: outDir + "/identity-accounts-" + theme + ".png" });
  await context.close();
}
{
  const shots = [
    ["/governance/identity/accounts/li", "identity-account-detail-dark", "多个角色取并集"],
    ["/governance/identity/roles/member?diff=template", "identity-role-diff-dark", "版本历史"],
    ["/governance/identity/roles", "identity-roles-dark", null],
    ["/governance/identity/credentials", "identity-credentials-dark", null],
    ["/governance/identity/credentials/remote/li-desktop?kind=remote", "identity-remote-detail-dark", "吊销证书"],
    ["/governance/sso/users", "sso-accounts-glass", null],
    ["/governance/settings/sessions", "settings-sessions-light", "当前会话"],
    ["/governance/identity/accounts/li", "identity-account-sessions-light", "结束会话"],
  ];
  for (const [path, name, waitText] of shots) {
    const theme = name.split("-").pop();
    const { context, page } = await open(prodBase, path, theme, { admin: true });
    if (waitText) await page.getByText(waitText).first().waitFor();
    await page.waitForTimeout(400);
    await page.screenshot({ path: outDir + "/" + name + ".png" });
    await context.close();
  }
}
{
  // 服务：列表 + 概况、详情各标签页、收养向导（三步）、窄屏单栏
  const shots = [
    ["/hosts/local/services", "services-dark", "服务概况", { admin: true }],
    ["/hosts/local/services", "services-light", "服务概况", { admin: true }],
    ["/hosts/local/services/web", "services-detail-dark", "期望与实际", { admin: true }],
    ["/hosts/local/services/worker", "services-failed-glass", "期望与实际", { admin: true }],
    ["/hosts/local/services/api/logs", "services-logs-dark", "GET /healthz 200 0ms", { admin: true }],
    ["/hosts/local/services/web/metrics", "services-metrics-dark", "任务数", { admin: true, wait: 16000 }],
    ["/hosts/local/services/nginx/x/systemd.unit", "services-unit-light", "AirCreach 写的 drop-in", { admin: true }],
    ["/hosts/local/services/adopt?source=unit&ref=grafana-server.service&step=service", "services-adopt-dark", "把 grafana-server.service 交给哪个服务？", { admin: true }],
    ["/hosts/local/services/new", "services-new-dark", "从模板开始", { admin: true }],
    ["/hosts/local/services/adopt", "services-adopt-objects-light", "Docker 容器", { admin: true }],
    ["/hosts/local/services/adopt?source=container&ref=watchtower&step=service", "services-adopt-container-dark", "服务名", { admin: true }],
    ["/hosts/local/services/adopt?source=process&ref=4242", "services-adopt-processes-dark", "进程", { admin: true }],
    ["/hosts/local/services/adopt?source=process&ref=4242&step=service", "services-adopt-process-dark", "带进服务的环境变量", { admin: true }],
    ["/hosts/local/services/minio", "services-registered-light", "仅登记", { admin: true }],
    ["/hosts/local/services/backup", "services-member-dark", "期望与实际", {}],
    ["/hosts/local/services/uptime-kuma", "services-docker-dark", "期望与实际", { admin: true }],
    ["/hosts/local/services/minio", "services-docker-light", "期望与实际", { admin: true }],
    ["/hosts/local/services/uptime-kuma/x/docker.top", "services-docker-top-dark", "COMMAND", { admin: true }],
    ["/hosts/local/services/uptime-kuma/x/docker.logs", "services-docker-logs-light", "GET /healthz", { admin: true }],
  ];
  for (const [path, name, waitText, opts] of shots) {
    const theme = name.split("-").pop();
    const { context, page } = await open(prodBase, path, theme, opts);
    await page.getByText(waitText).first().waitFor();
    await page.waitForTimeout(opts.wait ?? 600);
    await checkShell(page, name);
    await page.screenshot({ path: outDir + "/" + name + ".png" });
    if (name === "services-adopt-dark") {
      await page.getByRole("radio", { name: /grafana/ }).click();
      await page.getByRole("button", { name: "预览" }).click();
      await page.getByText("预览摘要", { exact: true }).waitFor();
      await page.waitForTimeout(400);
      await page.screenshot({ path: outDir + "/services-adopt-preview-dark.png" });
    }
    if (name === "services-adopt-processes-dark") {
      await page.getByRole("region", { name: "进程" }).scrollIntoViewIfNeeded();
      await page.waitForTimeout(300);
      await page.screenshot({ path: outDir + "/services-adopt-processes-dark.png" });
    }
    if (name === "services-adopt-process-dark") {
      await page.getByRole("textbox", { name: "服务名" }).fill("api-worker");
      await page.getByRole("switch", { name: "NODE_ENV" }).click();
      await page.getByRole("switch", { name: "PORT" }).click();
      await page.getByRole("switch", { name: "TZ" }).click();
      await page.waitForTimeout(300);
      await page.screenshot({ path: outDir + "/services-adopt-process-dark.png" });
      await page.getByRole("button", { name: "预览" }).click();
      await page.getByRole("region", { name: "计划步骤" }).waitFor();
      if (await page.getByText("<redacted>").count()) throw new Error("环境变量的值出现在页面上");
      await page.waitForTimeout(400);
      await page.screenshot({ path: outDir + "/services-adopt-process-preview-dark.png" });
      await page.getByRole("region", { name: "后端的说明" }).scrollIntoViewIfNeeded();
      await page.waitForTimeout(300);
      await page.screenshot({ path: outDir + "/services-adopt-process-plan-dark.png" });
    }
    if (name === "services-docker-dark") {
      await page.getByRole("button", { name: "发信号终止" }).click();
      await page.waitForTimeout(300);
      await page.screenshot({ path: outDir + "/services-docker-kill-dark.png" });
      await page.keyboard.press("Escape");
      await page.getByRole("button", { name: "彻底删除" }).click();
      await page.getByRole("dialog", { name: "彻底删除 uptime-kuma" }).waitFor();
      await page.waitForTimeout(300);
      await page.screenshot({ path: outDir + "/services-docker-purge-dark.png" });
    }
    if (name === "services-adopt-container-dark") {
      await page.getByRole("button", { name: "预览" }).click();
      await page.getByText("unless-stopped").waitFor();
      await page.waitForTimeout(400);
      await page.screenshot({ path: outDir + "/services-adopt-container-preview-dark.png" });
    }
    await context.close();
  }
  const narrow = await browser.newContext({ viewport: { width: 900, height: 820 }, deviceScaleFactor: 2, locale: "zh-CN" });
  await narrow.route("**/api/contract", createContractFixture());
  await narrow.route("**/api/events**", createEventsFixture());
  await narrow.route("**/api/op/**", createControlFixtures({ theme: "dark", admin: true }));
  const page = await narrow.newPage();
  await page.goto(prodBase + "/hosts/local/services/redis");
  await page.getByText("期望与实际").waitFor();
  await page.waitForTimeout(600);
  await checkShell(page, "services-narrow-dark");
  await page.screenshot({ path: outDir + "/services-narrow-dark.png" });
  await narrow.close();
}
/** 按住确认（默认 1.2 秒，多按一会儿） */
async function hold(page, locator) {
  await locator.scrollIntoViewIfNeeded();
  const box = await locator.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(1600);
  await page.mouse.up();
}
{
  // S7：运行时页（引擎配置预演、Podman）、compose 项目（成员、合并日志、文件版本与冲突）、备份恢复、模板、镜像更新、容器终端
  {
    const { context, page } = await open(prodBase, "/hosts/local/runtimes/docker", "dark", { admin: true });
    await page.getByRole("meter", { name: "可回收比例" }).first().waitFor();
    await page.waitForTimeout(600);
    await checkShell(page, "runtimes-docker-dark");
    await page.screenshot({ path: outDir + "/runtimes-docker-dark.png" });
    const engine = page.getByRole("region", { name: "引擎配置" });
    await engine.scrollIntoViewIfNeeded();
    await engine.getByRole("textbox", { name: /单个日志文件上限/ }).fill("50m");
    await engine.getByRole("switch", { name: /^live-restore/ }).click();
    await engine.getByRole("button", { name: /预演改动/ }).click();
    const warning = engine.getByRole("complementary", { name: "预演结果" }).getByRole("alert");
    await warning.waitFor();
    await warning.scrollIntoViewIfNeeded();
    await page.waitForTimeout(400);
    await page.screenshot({ path: outDir + "/runtimes-engine-preview-dark.png" });
    await context.close();
  }
  {
    // 网络与卷清单：引擎自带的不能删、被容器用着的点名拒绝、没人用的从清单里选了删（删完清单刷新）
    const { context, page } = await open(prodBase, "/hosts/local/runtimes/docker", "dark", { admin: true });
    const inventory = page.getByRole("region", { name: "网络与卷" });
    await inventory.getByText("scratch-net", { exact: true }).waitFor();
    await inventory.scrollIntoViewIfNeeded();
    await page.waitForTimeout(500);
    await checkShell(page, "runtimes-inventory-dark");
    await page.screenshot({ path: outDir + "/runtimes-inventory-dark.png" });
    results.push({ label: "runtimes-inventory-builtin-disabled", ok: (await inventory.getByRole("button", { name: "删除网络 bridge" }).getAttribute("aria-disabled")) === "true" });
    await inventory.getByRole("button", { name: "删除网络 shop_default" }).click();
    const inUse = page.getByRole("dialog", { name: "删除网络 shop_default" });
    await inUse.getByRole("alert").waitFor();
    await page.waitForTimeout(400);
    results.push({ label: "runtimes-inventory-network-in-use-blocked", ok: (await inUse.getByRole("button", { name: /^删除网络/ }).getAttribute("aria-disabled")) === "true" && (await inUse.getByRole("alert").innerText()).includes("shop-db-1") });
    await page.screenshot({ path: outDir + "/runtimes-network-in-use-dark.png" });
    await page.keyboard.press("Escape");
    await inventory.getByRole("button", { name: "删除网络 scratch-net" }).click();
    const free = page.getByRole("dialog", { name: "删除网络 scratch-net" });
    await free.getByRole("button", { name: /^删除网络/ }).click();
    await page.getByRole("button", { name: "确认" }).waitFor();
    await page.waitForTimeout(300);
    await page.screenshot({ path: outDir + "/runtimes-network-delete-dark.png" });
    await page.getByRole("button", { name: "确认" }).click();
    await inventory.getByText("scratch-net", { exact: true }).waitFor({ state: "detached" });
    results.push({ label: "runtimes-inventory-network-removed", ok: (await inventory.getByText("scratch-net", { exact: true }).count()) === 0 });
    await context.close();
  }
  {
    const { context, page } = await open(prodBase, "/hosts/local/runtimes/docker", "light", { admin: true });
    const inventory = page.getByRole("region", { name: "网络与卷" });
    await inventory.getByText("tmp-import", { exact: true }).waitFor();
    await inventory.scrollIntoViewIfNeeded();
    await inventory.getByRole("button", { name: "删除卷 grafana-storage" }).click();
    const inUse = page.getByRole("dialog", { name: "删除卷 grafana-storage" });
    await inUse.getByRole("alert").waitFor();
    await page.waitForTimeout(400);
    await page.screenshot({ path: outDir + "/runtimes-volume-in-use-light.png" });
    await page.keyboard.press("Escape");
    await inventory.getByRole("button", { name: "删除卷 tmp-import" }).click();
    const free = page.getByRole("dialog", { name: "删除卷 tmp-import" });
    await free.getByRole("button", { name: /^删除卷/ }).waitFor();
    await page.waitForTimeout(400);
    await page.screenshot({ path: outDir + "/runtimes-volume-delete-light.png" });
    await hold(page, free.getByRole("button", { name: /^删除卷/ }));
    await inventory.getByText("tmp-import", { exact: true }).waitFor({ state: "detached" });
    results.push({ label: "runtimes-inventory-volume-removed", ok: (await inventory.getByText("tmp-import", { exact: true }).count()) === 0 });
    await context.close();
  }
  {
    const { context, page } = await open(prodBase, "/hosts/local/runtimes/docker", "light", { admin: true, podman: true });
    await page.getByText("这台机器上的“Docker”是 Podman").waitFor();
    await page.waitForTimeout(600);
    await checkShell(page, "runtimes-podman-light");
    await page.screenshot({ path: outDir + "/runtimes-podman-light.png" });
    await context.close();
  }
  {
    const { context, page } = await open(prodBase, "/hosts/local/runtimes/docker", "glass", {});
    await page.getByRole("meter", { name: "可回收比例" }).first().waitFor();
    await page.waitForTimeout(600);
    results.push({ label: "runtimes-member-no-engine", ok: (await page.getByRole("region", { name: "引擎配置" }).count()) === 0 && (await page.getByRole("region", { name: "网络与卷" }).count()) === 0 && (await page.getByRole("button", { name: /^删除(卷|网络)/ }).count()) === 0 });
    await page.screenshot({ path: outDir + "/runtimes-member-glass.png" });
    await context.close();
  }
  for (const [path, name, waitText] of [
    ["/hosts/local/services/shop", "services-compose-dark", "期望与实际"],
    ["/hosts/local/services/shop/x/docker.compose", "services-compose-members-light", "shop-worker-1"],
    ["/hosts/local/services/shop/logs", "services-compose-logs-dark", "shop-web-1"],
  ]) {
    const { context, page } = await open(prodBase, path, name.split("-").pop(), { admin: true });
    await page.getByText(waitText).first().waitFor();
    await page.waitForTimeout(600);
    await checkShell(page, name);
    await page.screenshot({ path: outDir + "/" + name + ".png" });
    await context.close();
  }
  {
    const { context, page } = await open(prodBase, "/hosts/local/services/shop/x/compose.files", "dark", { admin: true, composeRace: true });
    const viewer = page.getByRole("region", { name: "文件内容" });
    await viewer.getByText("CONCURRENCY").first().waitFor();
    await page.waitForTimeout(400);
    await checkShell(page, "services-compose-files-dark");
    await page.screenshot({ path: outDir + "/services-compose-files-dark.png" });
    await viewer.getByRole("button", { name: /对比 #2/ }).click();
    await page.getByLabel("逐行对比").waitFor();
    await page.waitForTimeout(300);
    await page.screenshot({ path: outDir + "/services-compose-diff-dark.png" });
    await viewer.getByRole("button", { name: /对比 #2/ }).click();
    await viewer.getByRole("button", { name: "编辑" }).click();
    const editor = page.getByRole("region", { name: "编辑 compose 文件" });
    const box = editor.getByRole("textbox", { name: "编辑 compose 文件" });
    await box.press("Control+End");
    await box.pressSequentially("  redis:\n    image: redis:7\n");
    await hold(page, editor.getByRole("button", { name: /保存/ }));
    await editor.getByText("你编辑期间这个文件有了新版本 #4").waitFor();
    await page.waitForTimeout(400);
    await checkShell(page, "services-compose-conflict-dark");
    await page.screenshot({ path: outDir + "/services-compose-conflict-dark.png" });
    await context.close();
  }
  {
    const { context, page } = await open(prodBase, "/hosts/local/services/uptime-kuma/x/docker.backup", "dark", { admin: true });
    await page.getByRole("list", { name: "备份归档" }).waitFor();
    await page.waitForTimeout(400);
    await checkShell(page, "services-backup-dark");
    await page.screenshot({ path: outDir + "/services-backup-dark.png" });
    await page.getByRole("list", { name: "备份归档" }).getByRole("button", { name: /^恢复/ }).first().click();
    await page.getByRole("dialog", { name: "恢复 uptime-kuma" }).waitFor();
    await page.waitForTimeout(400);
    await page.screenshot({ path: outDir + "/services-restore-dark.png" });
    await context.close();
  }
  {
    const { context, page } = await open(prodBase, "/hosts/local/services/new", "glass", { admin: true });
    await page.getByRole("radiogroup", { name: "内置模板" }).waitFor();
    await page.getByRole("radio", { name: /Redis 缓存/ }).click();
    await page.getByText("映射到容器 6379/tcp").waitFor();
    await page.getByRole("textbox", { name: /^服务名/ }).fill("cache");
    await page.getByRole("textbox", { name: /映射到容器 6379/ }).fill("6380");
    await page.waitForTimeout(400);
    await page.screenshot({ path: outDir + "/services-template-glass.png" });
    await context.close();
  }
  {
    const { context, page } = await open(prodBase, "/hosts/local/services/uptime-kuma", "light", { admin: true, imageUpdate: true });
    await page.getByText("期望与实际").first().waitFor();
    await page.getByRole("button", { name: /检查更新/ }).click();
    await page.getByText("有更新").waitFor();
    await page.waitForTimeout(400);
    await page.screenshot({ path: outDir + "/services-image-update-light.png" });
    await context.close();
  }
  for (const theme of ["dark", "glass"]) {
    const { context, page } = await open(prodBase, "/hosts/local/services/uptime-kuma/x/docker.terminal", theme, { admin: true });
    const term = page.getByRole("figure", { name: "终端" });
    await term.waitFor();
    await hold(page, page.getByRole("button", { name: /^连接/ }));
    await term.getByText(/^已连接容器/).waitFor();
    for (const cmd of ["ls", "ps", "df -h", "uname -a"]) {
      await page.keyboard.type(cmd);
      await page.keyboard.press("Enter");
      await page.waitForTimeout(150);
    }
    await page.keyboard.type("echo $HOME");
    await page.waitForTimeout(500);
    results.push({ label: "terminal-live-" + theme, ok: (await term.getByText("node server/server.js").count()) > 0 });
    await checkShell(page, "services-terminal-" + theme);
    await page.screenshot({ path: outDir + "/services-terminal-" + theme + ".png" });
    if (theme === "dark") {
      for (let i = 0; i < "echo $HOME".length; i++) await page.keyboard.press("Backspace");
      await page.keyboard.type("exit");
      await page.keyboard.press("Enter");
      await term.getByText("进程已退出（退出码 0）").waitFor();
      await page.waitForTimeout(300);
      await page.screenshot({ path: outDir + "/services-terminal-ended-dark.png" });
    }
    await context.close();
  }
}
for (const [theme, cmd, expect] of [["dark", "vim", "AirCreach 示例"], ["glass", "htop", "PID"], ["light", "top", "Tasks:"]]) {
  // 全屏程序：点“全屏”放大终端，输入命令后回放真实录下的 vim / htop / top 输出（备用屏、滚动区域、光标定位、256 色）
  const { context, page } = await open(prodBase, "/hosts/local/services/uptime-kuma/x/docker.terminal", theme, { admin: true });
  const term = page.getByRole("figure", { name: "终端" });
  await term.waitFor();
  await hold(page, page.getByRole("button", { name: /^连接/ }));
  await term.getByText(/^已连接容器/).waitFor();
  await page.getByRole("button", { name: "全屏" }).click();
  await page.waitForTimeout(500);
  await page.keyboard.type(cmd);
  await page.keyboard.press("Enter");
  await term.getByText(expect).first().waitFor();
  await page.waitForTimeout(500);
  results.push({ label: "terminal-app-" + cmd, ok: (await term.getByText(expect).count()) > 0 });
  await page.screenshot({ path: outDir + "/services-terminal-" + cmd + "-" + theme + ".png" });
  await context.close();
}
{
  // 契约：打开时就对不上（整页说明，不发 op）；用着用着被 409 拒（应用不可操作，上面盖说明）；每个请求都带契约头
  const stale = "0969".padEnd(64, "e");
  for (const theme of ["dark", "light"]) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, locale: "zh-CN" });
    await context.route("**/api/contract", createContractFixture(stale));
    await context.route("**/api/events**", createEventsFixture());
    // 上次登录留下的设置缓存：应用没起来时，说明页按它的主题显示
    await context.addInitScript((th) => localStorage.setItem("aircli.settings.cache", JSON.stringify({ catalog: { items: [] }, snapshot: { account: "zhu", values: { "ui.theme": th } } })), theme);
    let ops = 0;
    await context.route("**/api/op/**", (route) => ((ops += 1), createControlFixtures({ theme })(route)));
    const page = await context.newPage();
    await page.goto(prodBase + "/overview");
    await page.getByText("网页和控制服务的版本不一致").waitFor();
    await page.waitForTimeout(300);
    await checkShell(page, "contract-connect-" + theme);
    results.push({ label: "contract-connect-no-ops-" + theme, ok: ops === 0 });
    await page.screenshot({ path: outDir + "/contract-connect-" + theme + ".png" });
    await context.close();
  }
  const { context, page } = await open(prodBase, "/hosts/local/services", "dark", { admin: true });
  const header = page.waitForRequest((r) => r.url().includes("/api/op/"));
  await page.getByText("服务概况").first().waitFor();
  const sent = (await header).headers()["x-aircreach-contract"];
  // 控制服务升级了：之后的请求都被 409 拒，/api/contract 报新指纹
  await context.unroute("**/api/op/**");
  await context.unroute("**/api/contract");
  await context.route("**/api/op/**", contractMismatchFixture(stale));
  await context.route("**/api/contract", createContractFixture(stale));
  await context.route("**/api/events**", createEventsFixture());
  await page.getByRole("button", { name: "刷新" }).first().click();
  await page.getByText("网页和控制服务的版本不一致").waitFor();
  await page.waitForTimeout(500);
  results.push({ label: "contract-header", ok: /^[0-9a-f]{64}$/.test(sent ?? "") });
  await checkShell(page, "contract-request-dark");
  await page.screenshot({ path: outDir + "/contract-request-dark.png" });
  await context.close();
}
{
  const { context, page } = await open(prodBase, "/governance/identity/accounts", "glass");
  await page.waitForTimeout(500);
  await page.screenshot({ path: outDir + "/no-access-glass.png" });
  await context.close();
}
{
  // 生产包里 /showcase 不存在：落到根级 404 页
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: "zh-CN" });
  await context.route("**/api/contract", createContractFixture());
  await context.route("**/api/events**", createEventsFixture());
  await context.route("**/api/op/**", createControlFixtures({ theme: "dark" }));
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
