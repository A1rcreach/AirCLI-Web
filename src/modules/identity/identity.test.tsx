import { describe, expect, it } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderRoute } from "../../testing/render-with-providers";
import { createTestSettingSource } from "../../settings/testing";
import { createTestFactSource, verdict } from "../../access/testing";
import { accountState, diffRules, templateState, filterAccounts, parseRoleSearch, parseCredentialSearch } from "./model";
import { parseAccountSearch } from "./search";
import { account, createTestIdentitySource, roleVersion, rule } from "./testing";
import { createControlIdentitySource } from "./source";
import { ControlError, type ControlTransport } from "../../control";
import { createTestSessionSource, signInSession } from "../../session/testing";

const ADMIN_OPS = Object.fromEntries(
  [
    ["identity.account.list", verdict(true)],
    ["access.grant.create", verdict(true, "write")],
    ["access.grant.revoke", verdict(true, "write")],
    ["identity.account.disable", verdict(true, "write")],
    ["access.show", verdict(true)],
    ["access.role.rollback", verdict(true, "write")],
    ["access.role.reset", verdict(true, "write")],
    ["cert.remote_cli.list", verdict(true)],
    ["cert.remote_cli.revoke", verdict(true, "write")],
  ] as const,
);

function identity() {
  const status = rule(["service.status", "service.logs"]);
  const template = [status, rule(["notify.list"])];
  return createTestIdentitySource({
    accounts: [account({ name: "zhu", roles: ["admin"], host: "zhu", hostUid: 1000, totp: true }), account({ name: "li", roles: ["member"], note: "值班" }), account({ name: "wang", roles: [], password: false })],
    roles: [
      { name: "admin", builtin: true, note: "everything", version: 0, createdBy: "", createdAt: 0 },
      { name: "member", builtin: true, note: "default", version: 3, createdBy: "airctl", createdAt: 0 },
      { name: "deployer", builtin: false, note: "", version: 1, createdBy: "zhu", createdAt: 0 },
    ],
    versions: {
      member: [
        roleVersion({ version: 1, rules: template, digest: "F1", source: "managed", templateDigest: "F1" }),
        roleVersion({ version: 2, rules: [...template, rule(["service.restart"], ["web"])], digest: "E2", source: "edit", templateDigest: "F1" }),
        roleVersion({ version: 3, rules: [status, rule(["service.restart"], ["web"])], digest: "E3", source: "edit", templateDigest: "F1" }),
      ],
      deployer: [roleVersion({ role: "deployer", version: 1, rules: [rule(["service.*"], [], ["services"], ["docker"])], digest: "D1" })],
    },
    remote: [{ name: "laptop", generation: 2, serial: "0a1b2c", notAfter: Math.floor(Date.now() / 1000) + 86400 * 30, revokedAt: 0, fingerprint: "ef".repeat(32), certificate: "-----BEGIN CERTIFICATE-----" }],
  });
}

describe("身份模型", () => {
  it("账号状态与过滤", () => {
    expect(accountState(account({ disabled: true, lockedUntil: 99 }), 10)).toBe("disabled");
    expect(accountState(account({ lockedUntil: 99 }), 10)).toBe("locked");
    expect(accountState(account({ password: false }), 10)).toBe("no-password");
    const all = [account({ name: "b", roles: ["member"] }), account({ name: "a", roles: ["admin"], note: "Ops" })];
    expect(filterAccounts(all, {}).map((a) => a.name)).toEqual(["a", "b"]);
    expect(filterAccounts(all, { role: "member" }).map((a) => a.name)).toEqual(["b"]);
    expect(filterAccounts(all, { q: "ops" }).map((a) => a.name)).toEqual(["a"]);
  });
  it("规则差异按整条规则比较，操作名另算增减；列表顺序不影响", () => {
    const d = diffRules([rule(["b", "a"], ["x"]), rule(["c"])], [rule(["a", "b"], ["x"]), rule(["d"])]);
    expect(d.kept).toHaveLength(1);
    expect(d.added.map((r) => r.ops)).toEqual([["d"]]);
    expect(d.removed.map((r) => r.ops)).toEqual([["c"]]);
    expect([d.opsAdded, d.opsRemoved]).toEqual([["d"], ["c"]]);
  });
  it("预置模板的值取最近一次预置或重置的版本", () => {
    const h = [roleVersion({ version: 1, digest: "F1", source: "managed", templateDigest: "F1" }), roleVersion({ version: 2, digest: "F1", source: "reset", templateDigest: "F1" }), roleVersion({ version: 3, digest: "X", templateDigest: "F2" })];
    const [, reset, edited] = h;
    expect(edited && templateState(edited, h)).toMatchObject({ baseline: { version: 2 }, matches: false, templateChanged: true });
    expect(reset && templateState(reset, h)).toMatchObject({ matches: true, templateChanged: false });
    expect(templateState(roleVersion({ templateDigest: "" }), h)).toBeNull();
  });
  it("地址参数", () => {
    expect(parseAccountSearch({ q: " a ", role: "" })).toEqual({ q: "a" });
    expect(parseRoleSearch({ version: "2", diff: "x" })).toEqual({ version: 2 });
    expect(parseRoleSearch({ diff: "template" })).toEqual({ diff: "template" });
    expect(parseCredentialSearch()).toEqual({});
  });
});

describe("身份页", () => {
  it("/identity 进账号表；按角色过滤", async () => {
    await renderRoute("/governance/identity?x=1", { identitySource: identity(), accessSource: createTestFactSource({ ops: ADMIN_OPS }) });
    const table = await screen.findByRole("table", { name: "账号" });
    await waitFor(() => expect(within(table).getAllByRole("row")).toHaveLength(4));
    expect(within(table).getByText("未设密码")).toBeTruthy();
    expect(within(table).getByText("zhu · uid 1000")).toBeTruthy();
  });

  it("账号详情：添加角色、停用", async () => {
    const src = identity();
    await renderRoute("/governance/identity/accounts/li", { identitySource: src, accessSource: createTestFactSource({ ops: ADMIN_OPS }) });
    await screen.findByText("多个角色取并集；改角色立即生效，正在进行的会话下一次请求就按新权限判定。");
    await userEvent.click(await screen.findByRole("button", { name: "添加" }));
    await waitFor(() => expect(src.calls).toContain("role+ li admin"));
    await userEvent.click(screen.getByRole("button", { name: "停用" }));
    await waitFor(() => expect(src.calls).toContain("disable li"));
    expect(await screen.findAllByText("已停用")).not.toHaveLength(0);
  });

  it("账号详情：绑定与解绑 Hub 本机 OS 账号", async () => {
    const src = identity();
    const bindOps = {
      ...ADMIN_OPS,
      "identity.account.bind": verdict(true, "write"),
      "identity.account.unbind": verdict(true, "write"),
    };
    const r1 = await renderRoute("/governance/identity/accounts/li", { identitySource: src, accessSource: createTestFactSource({ ops: bindOps }) });
    expect(await screen.findByText("仅绑定 Hub 控制面所在本机的 OS 账号，不影响远端节点。")).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("本机账号"), "ops-local");
    await userEvent.click(screen.getByRole("button", { name: "绑定本机账号" }));
    await waitFor(() => expect(src.calls).toContain("bind li ops-local"));
    r1.unmount();

    await renderRoute("/governance/identity/accounts/zhu", { identitySource: src, accessSource: createTestFactSource({ ops: bindOps }) });
    await userEvent.click(await screen.findByRole("button", { name: "解绑本机账号" }));
    await waitFor(() => expect(src.calls).toContain("unbind zhu"));
  });

  it("角色详情：与预置模板的值比较，回滚到旧版本", async () => {
    const src = identity();
    await renderRoute("/governance/identity/roles/member?diff=template", { identitySource: src, accessSource: createTestFactSource({ ops: ADMIN_OPS }) });
    expect(await screen.findByText("已偏离预置模板")).toBeTruthy();
    expect(screen.getByText("v1 → v3：新增 1 条规则，移除 1 条")).toBeTruthy();
    expect(screen.getByText("+service.restart")).toBeTruthy();
    expect(screen.getByText("−notify.list")).toBeTruthy();
    await userEvent.click(screen.getByRole("link", { name: /v2/ }));
    await userEvent.click(await screen.findByRole("button", { name: "回滚到 v2" }));
    await waitFor(() => expect(src.calls).toEqual(["rollback member 2 @3"]));
    expect(await screen.findAllByText("v4")).not.toHaveLength(0);
  });

  it("admin 角色锁死，没有版本", async () => {
    await renderRoute("/governance/identity/roles/admin", { identitySource: identity(), accessSource: createTestFactSource({ ops: ADMIN_OPS }) });
    expect(await screen.findByText("admin 走锁定模板，规则锁死，没有版本，不能编辑。拒绝规则可以收回它的操作。")).toBeTruthy();
  });

  it("凭据与集成：远程命令行客户端证书详情与吊销；类别和地址保持一致", async () => {
    const src = identity();
    await renderRoute("/governance/identity/credentials/remote/laptop", { identitySource: src, accessSource: createTestFactSource({ ops: ADMIN_OPS }) });
    const table = await screen.findByRole("table", { name: "远程命令行客户端证书" });
    expect(within(table).getByText("laptop")).toBeTruthy();
    expect((await screen.findByRole("button", { name: /^吊销证书/ })).getAttribute("aria-disabled")).toBe("true");
    await userEvent.type(screen.getByLabelText("吊销理由"), "笔记本丢失");
    await userEvent.click(screen.getByRole("button", { name: "吊销证书" }));
    await waitFor(() => expect(src.calls).toEqual(["revoke laptop 笔记本丢失"]));
    expect(await within(table).findByText("已吊销")).toBeTruthy();
  });

  it("账号详情里管理别人的登录会话：只列这个账号的，结束后重读", async () => {
    const sessionSource = createTestSessionSource(undefined, [signInSession({ id: "a", account: "li", via: "web", createdAt: 1_766_000_300 }), signInSession({ id: "b", account: "li", via: "remote-cli", createdAt: 1_766_000_200 }), signInSession({ id: "c", account: "zhu", current: true })]);
    await renderRoute("/governance/identity/accounts/li", { identitySource: identity(), sessionSource, accessSource: createTestFactSource({ ops: { ...ADMIN_OPS, "identity.session.list": verdict(true), "identity.session.revoke": verdict(true, "write", "standard") } }) });
    const list = await screen.findByRole("list", { name: "li 的登录会话" });
    expect(within(list).getAllByRole("listitem")).toHaveLength(2);
    expect(sessionSource.sessionCalls).toEqual(["list li"]);
    await userEvent.click(within(within(list).getAllByRole("listitem")[1] as HTMLElement).getByRole("button", { name: "结束会话" }));
    expect(await screen.findByText("结束 li 的这个会话？它的令牌从下一个请求起被拒绝。")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "确认" }));
    await waitFor(() => expect(sessionSource.sessionCalls).toContain("revoke b"));
    await waitFor(() => expect(within(screen.getByRole("list", { name: "li 的登录会话" })).getAllByRole("listitem")).toHaveLength(1));
  });

  it("账号详情的“结束全部会话”是管理员的 hold 档：输入账号名确认后结束这个账号的全部会话", async () => {
    const sessionSource = createTestSessionSource(undefined, [signInSession({ id: "a", account: "li", via: "web", createdAt: 1_766_000_300 }), signInSession({ id: "b", account: "li", via: "remote-cli", createdAt: 1_766_000_200 }), signInSession({ id: "c", account: "zhu", current: true })]);
    const settingSource = createTestSettingSource({ values: { "ui.confirm_method": "type" } });
    await renderRoute("/governance/identity/accounts/li", { identitySource: identity(), sessionSource, settingSource, accessSource: createTestFactSource({ ops: { ...ADMIN_OPS, "identity.session.list": verdict(true), "identity.session.revoke_all": verdict(true, "write", "critical") } }) });
    await screen.findByRole("list", { name: "li 的登录会话" });
    const button = screen.getByRole("button", { name: "结束全部会话" });
    await waitFor(() => expect(button).not.toHaveAttribute("aria-disabled"));
    await userEvent.click(button);
    await userEvent.type(await screen.findByLabelText(/输入下面的名字以确认/), "li{Enter}");
    await waitFor(() => expect(sessionSource.sessionCalls).toContain("revoke-all li"));
    expect(await screen.findByText("没有登录会话。")).toBeTruthy();
    expect(sessionSource.data.sessions.map((s) => s.account)).toEqual(["zhu"]);
    expect(screen.queryByRole("button", { name: "结束全部会话" })).toBeNull();
  });

  it("账号详情打开自己的账号：不列会话，指向设置页", async () => {
    const sessionSource = createTestSessionSource(undefined, [signInSession({ id: "c", account: "zhu", current: true })]);
    await renderRoute("/governance/identity/accounts/zhu", { identitySource: identity(), sessionSource, accessSource: createTestFactSource({ account: "zhu", ops: ADMIN_OPS }) });
    const link = await screen.findByRole("link", { name: "前往“我的登录会话”" });
    expect(link.getAttribute("href")).toBe("/governance/settings/sessions");
    expect(sessionSource.sessionCalls).toEqual([]);
    expect(screen.queryByRole("button", { name: "结束全部会话" })).toBeNull();
  });

  it("身份页没有单独的会话分区", async () => {
    await renderRoute("/governance/identity/accounts", { identitySource: identity(), accessSource: createTestFactSource({ ops: ADMIN_OPS }) });
    // 导航拆分后：页内只保留「账号与角色」同域 Tab；API 令牌、凭据与集成分别是侧栏独立入口，会话不在此域出现。
    const tabs = await screen.findByRole("navigation", { name: "账号与角色" });
    expect(within(tabs).getAllByRole("link").map((l) => l.textContent)).toEqual(["账号", "角色"]);
    const main = within(screen.getByRole("main"));
    expect(main.queryByRole("link", { name: /会话/ })).toBeNull();
    expect(main.queryByRole("navigation", { name: "身份和角色分区" })).toBeNull();
  });
});

describe("账号表的列", () => {
  it("按 identity.columns 的选择和顺序显示", async () => {
    await renderRoute("/governance/identity/accounts", { identitySource: identity(), accessSource: createTestFactSource({ ops: ADMIN_OPS }), settingSource: createTestSettingSource({ values: { "identity.columns": ["totp", "name", "locked_until"] } }) });
    const table = await screen.findByRole("table", { name: "账号" });
    expect(within(table).getAllByRole("columnheader").map((h) => h.textContent)).toEqual(["两步验证", "账号", "锁定到"]);
  });
});
describe("凭据与集成：链路 CA 未配置（AIR-UNSUPPORTED 501）", () => {
  it("真实数据源将 cert.remote_cli.list 的 AIR-UNSUPPORTED 翻译为 configured=false，其余错误继续抛出", async () => {
    const mkTransport = (err: ControlError): ControlTransport => ({
      fingerprint: "fp",
      login: async () => ({ account: "admin", expiresAt: 0 }),
      logout: async () => undefined,
      contract: async () => "fp",
      onResponse: () => () => undefined,
      call: async () => {
        throw err;
      },
    });
    const unsupported = createControlIdentitySource(
      mkTransport(new ControlError(501, "no link CA", "AIR-UNSUPPORTED", "r-1", null)),
    );
    expect(await unsupported.remoteCerts()).toEqual({ configured: false });

    const internal = createControlIdentitySource(
      mkTransport(new ControlError(500, "boom", "AIR-INTERNAL", "r-2", null)),
    );
    await expect(internal.remoteCerts()).rejects.toThrow("boom");
  });

  it("列表页与详情页在未配置链路 CA 时渲染未配置空态，不展示错误卡", async () => {
    const identitySource = createTestIdentitySource({ linkCaConfigured: false });
    await renderRoute("/governance/identity/credentials", { identitySource });
    expect(await screen.findByText("未配置内部链路 CA")).toBeTruthy();
    expect(screen.queryByText(/渲染或加载时出错/)).toBeNull();

    await renderRoute("/governance/identity/credentials/remote/ops", { identitySource });
    expect((await screen.findAllByText("未配置内部链路 CA")).length).toBeGreaterThan(0);
    expect(screen.queryByText(/渲染或加载时出错/)).toBeNull();
  });
});

describe("远程凭据时间按 Unix 秒显示与判定", () => {
  it("已过期的远端证书显示过期徽标，到期时间是证书本身的年份而不是公元 5 万余年", async () => {
    const src = createTestIdentitySource({
      remote: [
        { name: "old-laptop", generation: 1, serial: "0c0d", notAfter: 1_700_000_000, revokedAt: 0, fingerprint: "ab".repeat(32), certificate: "-----BEGIN CERTIFICATE-----" },
        { name: "fresh", generation: 1, serial: "0c0e", notAfter: Math.floor(Date.now() / 1000) + 86400 * 30, revokedAt: 0, fingerprint: "cd".repeat(32), certificate: "-----BEGIN CERTIFICATE-----" },
      ],
    });
    await renderRoute("/governance/identity/credentials", { identitySource: src, accessSource: createTestFactSource({ ops: ADMIN_OPS }) });
    const table = await screen.findByRole("table", { name: "远程命令行客户端证书" });
    const oldRow = (await within(table).findByText("old-laptop")).closest("tr");
    if (!oldRow) throw new Error("old-laptop 不在表格行里");
    expect(within(oldRow).getByText("已过期")).toBeTruthy();
    expect(oldRow.querySelector("time")?.getAttribute("datetime")).toBe("2023-11-14T22:13:20.000Z");
    const freshRow = within(table).getByText("fresh").closest("tr");
    if (!freshRow) throw new Error("fresh 不在表格行里");
    expect(within(freshRow).getByText("有效")).toBeTruthy();
  });

  it("远端证书详情的到期时间按 Unix 秒显示", async () => {
    const src = createTestIdentitySource({
      remote: [{ name: "old-laptop", generation: 1, serial: "0c0d", notAfter: 1_700_000_000, revokedAt: 0, fingerprint: "ab".repeat(32), certificate: "-----BEGIN CERTIFICATE-----" }],
    });
    await renderRoute("/governance/identity/credentials/remote/old-laptop", { identitySource: src, accessSource: createTestFactSource({ ops: ADMIN_OPS }) });
    await screen.findAllByText("old-laptop");
    await waitFor(() => expect([...document.querySelectorAll("time")].some((el) => el.getAttribute("datetime") === "2023-11-14T22:13:20.000Z")).toBe(true));
  });
});
