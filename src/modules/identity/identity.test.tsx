import { describe, expect, it } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderRoute } from "../../testing/render-with-providers";
import { createTestSettingSource } from "../../settings/testing";
import { createTestFactSource, verdict } from "../../access/testing";
import { accountState, diffRules, factoryState, filterAccounts, parseAccountSearch, parseRoleSearch, parseTokenSearch } from "./model";
import { account, createTestIdentitySource, roleVersion, rule, session } from "./testing";

const ADMIN_OPS = Object.fromEntries(
  [
    ["identity.account.list", verdict(true)],
    ["identity.account.role.add", verdict(true, "write")],
    ["identity.account.disable", verdict(true, "write")],
    ["policy.show", verdict(true)],
    ["policy.role.rollback", verdict(true, "write")],
    ["policy.role.reset", verdict(true, "write")],
    ["cert.remote.revoke", verdict(true, "write")],
  ] as const,
);

function identity() {
  const status = rule(["service.status", "service.logs"]);
  const factory = [status, rule(["notify.list"])];
  return createTestIdentitySource({
    accounts: [account({ name: "zhu", roles: ["admin"], host: "zhu", hostUid: 1000, totp: true }), account({ name: "li", roles: ["user"], note: "值班" }), account({ name: "wang", roles: [], password: false })],
    roles: [
      { name: "admin", builtin: true, note: "everything", version: 0, createdBy: "", createdAt: 0 },
      { name: "user", builtin: true, note: "default", version: 3, createdBy: "airctl", createdAt: 0 },
      { name: "deployer", builtin: false, note: "", version: 1, createdBy: "zhu", createdAt: 0 },
    ],
    versions: {
      user: [
        roleVersion({ version: 1, rules: factory, digest: "F1", source: "factory", factoryDigest: "F1" }),
        roleVersion({ version: 2, rules: [...factory, rule(["service.restart"], ["web"])], digest: "E2", source: "edit", factoryDigest: "F1" }),
        roleVersion({ version: 3, rules: [status, rule(["service.restart"], ["web"])], digest: "E3", source: "edit", factoryDigest: "F1" }),
      ],
      deployer: [roleVersion({ role: "deployer", version: 1, rules: [rule(["service.*"], [], ["docker"])], digest: "D1" })],
    },
    remote: [{ name: "laptop", generation: 2, serial: "0a1b2c", notAfter: Math.floor(Date.now() / 1000) + 86400 * 30, revokedAt: 0, fingerprint: "ef".repeat(32), certificate: "-----BEGIN CERTIFICATE-----" }],
  });
}

describe("身份模型", () => {
  it("账号状态与过滤", () => {
    expect(accountState(account({ disabled: true, lockedUntil: 99 }), 10)).toBe("disabled");
    expect(accountState(account({ lockedUntil: 99 }), 10)).toBe("locked");
    expect(accountState(account({ password: false }), 10)).toBe("no-password");
    const all = [account({ name: "b", roles: ["user"] }), account({ name: "a", roles: ["admin"], note: "Ops" })];
    expect(filterAccounts(all, {}).map((a) => a.name)).toEqual(["a", "b"]);
    expect(filterAccounts(all, { role: "user" }).map((a) => a.name)).toEqual(["b"]);
    expect(filterAccounts(all, { q: "ops" }).map((a) => a.name)).toEqual(["a"]);
  });
  it("规则差异按整条规则比较，操作名另算增减；列表顺序不影响", () => {
    const d = diffRules([rule(["b", "a"], ["x"]), rule(["c"])], [rule(["a", "b"], ["x"]), rule(["d"])]);
    expect(d.kept).toHaveLength(1);
    expect(d.added.map((r) => r.ops)).toEqual([["d"]]);
    expect(d.removed.map((r) => r.ops)).toEqual([["c"]]);
    expect([d.opsAdded, d.opsRemoved]).toEqual([["d"], ["c"]]);
  });
  it("出厂值取最近一次出厂或重置的版本", () => {
    const h = [roleVersion({ version: 1, digest: "F1", source: "factory", factoryDigest: "F1" }), roleVersion({ version: 2, digest: "F1", source: "reset", factoryDigest: "F1" }), roleVersion({ version: 3, digest: "X", factoryDigest: "F2" })];
    const [, reset, edited] = h;
    expect(edited && factoryState(edited, h)).toMatchObject({ baseline: { version: 2 }, matches: false, templateChanged: true });
    expect(reset && factoryState(reset, h)).toMatchObject({ matches: true, templateChanged: false });
    expect(factoryState(roleVersion({ factoryDigest: "" }), h)).toBeNull();
  });
  it("地址参数", () => {
    expect(parseAccountSearch({ q: " a ", role: "" })).toEqual({ q: "a" });
    expect(parseRoleSearch({ version: "2", diff: "x" })).toEqual({ version: 2 });
    expect(parseRoleSearch({ diff: "factory" })).toEqual({ diff: "factory" });
    expect(parseTokenSearch({ kind: "remote" })).toEqual({ kind: "remote" });
    expect(parseTokenSearch({ kind: "client" })).toEqual({});
  });
});

describe("身份页", () => {
  it("/identity 进账号表；按角色过滤", async () => {
    await renderRoute("/identity?x=1", { identitySource: identity(), accessSource: createTestFactSource({ ops: ADMIN_OPS }) });
    const table = await screen.findByRole("table", { name: "账号" });
    await waitFor(() => expect(within(table).getAllByRole("row")).toHaveLength(4));
    expect(within(table).getByText("未设密码")).toBeTruthy();
    expect(within(table).getByText("zhu · uid 1000")).toBeTruthy();
  });

  it("账号详情：添加角色、停用", async () => {
    const src = identity();
    await renderRoute("/identity/accounts/li", { identitySource: src, accessSource: createTestFactSource({ ops: ADMIN_OPS }) });
    await screen.findByText("多个角色取并集；改角色立即生效，正在进行的会话下一次请求就按新权限判定。");
    await userEvent.click(await screen.findByRole("button", { name: "添加" }));
    await waitFor(() => expect(src.calls).toContain("role+ li admin"));
    await userEvent.click(screen.getByRole("button", { name: "停用" }));
    await waitFor(() => expect(src.calls).toContain("disable li"));
    expect(await screen.findAllByText("已停用")).not.toHaveLength(0);
  });

  it("角色详情：与出厂值比较，回滚到旧版本", async () => {
    const src = identity();
    await renderRoute("/identity/roles/user?diff=factory", { identitySource: src, accessSource: createTestFactSource({ ops: ADMIN_OPS }) });
    expect(await screen.findByText("已偏离出厂")).toBeTruthy();
    expect(screen.getByText("v1 → v3：新增 1 条规则，移除 1 条")).toBeTruthy();
    expect(screen.getByText("+service.restart")).toBeTruthy();
    expect(screen.getByText("−notify.list")).toBeTruthy();
    await userEvent.click(screen.getByRole("link", { name: /v2/ }));
    await userEvent.click(await screen.findByRole("button", { name: "回滚到 v2" }));
    await waitFor(() => expect(src.calls).toEqual(["rollback user 2 @3"]));
    expect(await screen.findAllByText("v4")).not.toHaveLength(0);
  });

  it("admin 角色锁死，没有版本", async () => {
    await renderRoute("/identity/roles/admin", { identitySource: identity(), accessSource: createTestFactSource({ ops: ADMIN_OPS }) });
    expect(await screen.findByText("admin 拥有全部权限，规则锁死，没有版本，不能编辑。")).toBeTruthy();
  });

  it("令牌：远程证书详情与吊销；类别和地址保持一致", async () => {
    const src = identity();
    await renderRoute("/identity/tokens/remote/laptop", { identitySource: src, accessSource: createTestFactSource({ ops: ADMIN_OPS }) });
    const table = await screen.findByRole("table", { name: "远程 CLI 证书" });
    expect(within(table).getByText("laptop")).toBeTruthy();
    expect((await screen.findByRole("button", { name: /^吊销证书/ })).getAttribute("aria-disabled")).toBe("true");
    await userEvent.type(screen.getByLabelText("吊销理由"), "笔记本丢失");
    await userEvent.click(screen.getByRole("button", { name: "吊销证书" }));
    await waitFor(() => expect(src.calls).toEqual(["revoke laptop 笔记本丢失"]));
    expect(await within(table).findByText("已吊销")).toBeTruthy();
  });

  it("会话：默认是自己的，当前会话有标记；结束别的会话后重读", async () => {
    const src = createTestIdentitySource({
      accounts: [account({ name: "zhu" })],
      sessions: [session({ id: "a", via: "web", createdAt: 1_766_000_300, current: true }), session({ id: "b", via: "cli-remote", createdAt: 1_766_000_200 }), session({ id: "c", user: "li", createdAt: 1_766_000_100 })],
    });
    await renderRoute("/identity/sessions", { identitySource: src, accessSource: createTestFactSource({ ops: { ...ADMIN_OPS, "identity.session.list": verdict(true), "identity.session.revoke": verdict(true, "write", "click") } }) });
    const table = await screen.findByRole("table", { name: "会话" });
    expect(within(table).getAllByRole("row")).toHaveLength(3);
    expect(within(table).getByText("当前会话")).toBeTruthy();
    expect(src.calls).toEqual(["sessions "]);
    const rows = within(table).getAllByRole("row");
    await userEvent.click(within(rows[2] as HTMLElement).getByRole("button", { name: "结束会话" }));
    await userEvent.click(await screen.findByRole("button", { name: "确认" }));
    await waitFor(() => expect(src.calls).toContain("session- b"));
    await waitFor(() => expect(within(screen.getByRole("table", { name: "会话" })).getAllByRole("row")).toHaveLength(2));
  });

  it("会话：?user= 看别人的；输入框回车换人；没有权限时按钮写明原因", async () => {
    const src = createTestIdentitySource({ sessions: [session({ id: "c", user: "li" }), session({ id: "a" })] });
    await renderRoute("/identity/sessions?user=li", { identitySource: src, accessSource: createTestFactSource({ ops: { ...ADMIN_OPS, "identity.session.list": verdict(true), "identity.session.revoke": verdict(false, "write", "click", "class-admin-only") } }) });
    const table = await screen.findByRole("table", { name: "会话" });
    expect(within(table).getAllByRole("row")).toHaveLength(2);
    expect(src.calls).toEqual(["sessions li"]);
    expect(within(table).getByRole("button", { name: /^结束会话/ }).getAttribute("aria-disabled")).toBe("true");
    const input = screen.getByRole("textbox", { name: "账号" });
    await userEvent.clear(input);
    await userEvent.keyboard("{Enter}");
    await waitFor(() => expect(src.calls.at(-1)).toBe("sessions "));
  });
});

describe("账号表的列", () => {
  it("按 identity.columns 的选择和顺序显示", async () => {
    await renderRoute("/identity/accounts", { identitySource: identity(), accessSource: createTestFactSource({ ops: ADMIN_OPS }), settingSource: createTestSettingSource({ values: { "identity.columns": ["totp", "name", "locked_until"] } }) });
    const table = await screen.findByRole("table", { name: "账号" });
    expect(within(table).getAllByRole("columnheader").map((h) => h.textContent)).toEqual(["两步验证", "账号", "锁定到"]);
  });
});