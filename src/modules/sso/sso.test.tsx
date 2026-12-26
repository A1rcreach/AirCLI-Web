import { describe, expect, it } from "vitest";
import { cleanup, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderRoute } from "../../testing/render-with-providers";
import { createTestFactSource, verdict } from "../../access/testing";
import type { AppClient } from "../../api";
import { findToast } from "../../testing/toast";

function ssoClient(
  initialAccounts = [
    {
      username: "alice",
      display_name: "Alice",
      email: "alice@example.com",
      groups: ["ops"],
      disabled: false,
      created_at: 1_700_000_000,
      updated_at: 1_700_000_000,
    },
  ],
): AppClient & { calls: Array<{ op: string; params: unknown }> } {
  const accounts = [...initialAccounts];
  const sessions = [
    {
      id_hash: "sess_hash_abcdef123456",
      username: "alice",
      groups: ["ops"],
      expires_at: Math.floor(Date.now() / 1000) + 3600,
    },
  ];
  const calls: Array<{ op: string; params: unknown }> = [];
  return {
    calls,
    async call(op: string, params?: unknown) {
      calls.push({ op, params });
      if (op === "sso.account.list") return accounts.map((a) => ({ ...a }));
      if (op === "sso.session.list") return sessions;
      if (op === "sso.session.revoke") {
        const p = params as { id_hash: string };
        const idx = sessions.findIndex((s) => s.id_hash === p.id_hash);
        if (idx >= 0) sessions.splice(idx, 1);
        return {};
      }
      if (op === "sso.oidc.client.list") return [];
      if (op === "sso.oidc.key.list") return [];
      if (op === "sso.account.create") {
        const p = params as {
          username: string;
          display_name?: string;
          email?: string;
          groups?: string[];
        };
        accounts.push({
          username: p.username,
          display_name: p.display_name ?? "",
          email: p.email ?? "",
          groups: p.groups ?? [],
          disabled: false,
          created_at: 1_700_000_100,
          updated_at: 1_700_000_100,
        });
        return {};
      }
      if (op === "sso.account.delete") {
        const p = params as { name: string };
        const idx = accounts.findIndex((a) => a.username === p.name);
        if (idx >= 0) accounts.splice(idx, 1);
        return {};
      }
      return {};
    },
    forNode() {
      return this;
    },
  } as unknown as AppClient & { calls: Array<{ op: string; params: unknown }> };
}

describe("单点登录（SSO）模块", () => {
  it("展示业务用户与活跃会话并支持标签页切换与创建业务用户", async () => {
    const client = ssoClient();
    const user = userEvent.setup();
    await renderRoute("/governance/sso/users", {
      accessSource: createTestFactSource({
        ops: {
          "sso.account.list": verdict(true),
          "sso.account.create": verdict(true, "write"),
          "sso.session.list": verdict(true),
          "sso.session.revoke": verdict(true, "write", "standard"),
        },
      }),
      client,
    });

    expect(await screen.findByText("alice")).toBeInTheDocument();
    expect(screen.getByText("ops")).toBeInTheDocument();

    await user.click(screen.getByRole("link", { name: "活跃会话" }));
    await waitFor(() =>
      expect(client.calls.some((c) => c.op === "sso.session.list")).toBe(true),
    );
    expect(await screen.findByText(/sess_hash_ab/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "吊销" }));
    await user.click(await screen.findByRole("button", { name: "确认" }));
    await waitFor(() =>
      expect(client.calls).toContainEqual({
        op: "sso.session.revoke",
        params: { id_hash: "sess_hash_abcdef123456" },
      }),
    );

    // 回到「业务用户」Tab：限定在正文 main 内的页内 Tab 导航，避免命中左侧侧栏同名入口。
    const usersTabs = within(screen.getByRole("main")).getByRole("navigation", {
      name: "业务用户",
    });
    await user.click(within(usersTabs).getByRole("link", { name: "业务用户" }));
    await user.click(screen.getByRole("button", { name: "新建业务用户" }));

    const dialog = await screen.findByRole("dialog", { name: "新建业务用户" });
    await user.type(within(dialog).getByLabelText("用户名"), "bob");
    await user.type(within(dialog).getByLabelText("显示名称"), "Bob");
    await user.type(within(dialog).getByLabelText("邮箱"), "bob@example.com");
    await user.type(
      within(dialog).getByLabelText("密码（至少 12 位）"),
      "very-secure-password-123",
    );
    await user.type(
      within(dialog).getByLabelText("所属分组（逗号分隔）"),
      "ops, devs",
    );
    await user.click(within(dialog).getByRole("button", { name: "创建" }));

    await waitFor(() =>
      expect(client.calls).toContainEqual({
        op: "sso.account.create",
        params: {
          username: "bob",
          password: "very-secure-password-123",
          display_name: "Bob",
          email: "bob@example.com",
          groups: ["ops", "devs"],
        },
      }),
    );
    expect(await screen.findByText("bob")).toBeInTheDocument();
  });

  it("删除业务用户需经二次确认并传递目标用户名", async () => {
    const client = ssoClient();
    const user = userEvent.setup();
    await renderRoute("/governance/sso/users", {
      accessSource: createTestFactSource({
        ops: {
          "sso.account.list": verdict(true),
          "sso.account.delete": verdict(true, "write", "standard"),
        },
      }),
      client,
    });

    expect(await screen.findByText("alice")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "删除" }));
    expect(
      await screen.findByText("确认删除业务用户 alice？"),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "确认" }));

    await waitFor(() =>
      expect(client.calls).toContainEqual({
        op: "sso.account.delete",
        params: { name: "alice" },
      }),
    );
    expect(await findToast("已删除业务用户")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText("alice")).toBeNull());
  });
  it("OIDC 应用与票据密钥各自拥有独立直达路由", async () => {
    const client = ssoClient();
    await renderRoute("/governance/sso/oidc", {
      accessSource: createTestFactSource({
        ops: {
          "sso.account.list": verdict(true),
          "sso.oidc.client.list": verdict(true),
          "sso.oidc.key.list": verdict(true),
        },
      }),
      client,
    });
    await waitFor(() =>
      expect(client.calls.some((c) => c.op === "sso.oidc.client.list")).toBe(
        true,
      ),
    );
    expect(
      within(screen.getByRole("main")).getByRole("heading", {
        level: 1,
        name: "OIDC 应用",
      }),
    ).toBeInTheDocument();

    // 两条独立路由各自单独挂载，避免两次渲染叠在同一文档里。
    cleanup();
    await renderRoute("/governance/sso/tickets", {
      accessSource: createTestFactSource({
        ops: {
          "sso.account.list": verdict(true),
        },
      }),
      client,
    });
    expect(
      await within(screen.getByRole("main")).findByRole("heading", {
        level: 1,
        name: "票据密钥",
      }),
    ).toBeInTheDocument();
  });
});

describe("SSO 时间按 Unix 秒显示", () => {
  const access = () =>
    createTestFactSource({
      ops: {
        "sso.account.list": verdict(true),
        "sso.session.list": verdict(true),
      },
    });

  it("业务用户的创建时间是账号本身的年份而不是公元 5 万余年", async () => {
    await renderRoute("/governance/sso/users", {
      accessSource: access(),
      client: ssoClient(),
    });
    const row = (await screen.findByText("alice")).closest<HTMLElement>(
      "div.justify-between",
    );
    if (!row) throw new Error("alice 不在账号行里");
    expect(row.querySelector("time")?.getAttribute("datetime")).toBe(
      "2023-11-14T22:13:20.000Z",
    );
  });

  it("活跃会话的到期时间按 Unix 秒显示", async () => {
    await renderRoute("/governance/sso/users?view=sessions", {
      accessSource: access(),
      client: ssoClient(),
    });
    const row = (await screen.findByText(/sess_hash_ab/)).closest<HTMLElement>(
      "div",
    );
    if (!row) throw new Error("会话行不存在");
    const dt = row.querySelector("time")?.getAttribute("datetime") ?? "";
    expect(dt.startsWith("202")).toBe(true);
  });
});

describe("新建业务用户弹窗的密码不残留", () => {
  it("打开创建弹窗填写密码后取消关闭，再次打开时密码框为空", async () => {
    const user = userEvent.setup();
    await renderRoute("/governance/sso/users", {
      accessSource: createTestFactSource({
        ops: {
          "sso.account.list": verdict(true),
          "sso.account.create": verdict(true, "write"),
        },
      }),
      client: ssoClient(),
    });
    await screen.findByText("alice");
    await user.click(screen.getByRole("button", { name: "新建业务用户" }));
    let dialog = await screen.findByRole("dialog", { name: "新建业务用户" });
    await user.type(within(dialog).getByLabelText("用户名"), "carol");
    await user.type(
      within(dialog).getByLabelText("密码（至少 12 位）"),
      "plain-text-password-1",
    );
    expect(within(dialog).getByLabelText("密码（至少 12 位）")).toHaveValue(
      "plain-text-password-1",
    );
    await user.click(within(dialog).getByRole("button", { name: "取消" }));
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "新建业务用户" })).toBeNull(),
    );

    await user.click(screen.getByRole("button", { name: "新建业务用户" }));
    dialog = await screen.findByRole("dialog", { name: "新建业务用户" });
    expect(within(dialog).getByLabelText("密码（至少 12 位）")).toHaveValue("");
    expect(within(dialog).getByLabelText("用户名")).toHaveValue("");

    // ESC 关闭同样清空
    await user.type(
      within(dialog).getByLabelText("密码（至少 12 位）"),
      "plain-text-password-2",
    );
    await user.keyboard("{Escape}");
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "新建业务用户" })).toBeNull(),
    );
    await user.click(screen.getByRole("button", { name: "新建业务用户" }));
    dialog = await screen.findByRole("dialog", { name: "新建业务用户" });
    expect(within(dialog).getByLabelText("密码（至少 12 位）")).toHaveValue("");
  });
});
