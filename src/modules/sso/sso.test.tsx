import { describe, expect, it } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderRoute } from "../../testing/render-with-providers";
import { createTestFactSource, verdict } from "../../access/testing";
import type { AppClient } from "../../api";

function ssoClient(initialAccounts = [
  { username: "alice", display_name: "Alice", email: "alice@example.com", groups: ["ops"], disabled: false, created_at: 1_700_000_000 },
]): AppClient & { calls: Array<{ op: string; params: unknown }> } {
  const accounts = [...initialAccounts];
  const calls: Array<{ op: string; params: unknown }> = [];
  return {
    calls,
    async call(op: string, params?: unknown) {
      calls.push({ op, params });
      if (op === "sso.account.list") return accounts;
      if (op === "sso.session.list") return [];
      if (op === "sso.oidc.client.list") return [];
      if (op === "sso.oidc.key.list") return [];
      if (op === "sso.account.create") {
        const p = params as { username: string; display_name?: string; email?: string; groups?: string[] };
        accounts.push({
          username: p.username,
          display_name: p.display_name ?? "",
          email: p.email ?? "",
          groups: p.groups ?? [],
          disabled: false,
          created_at: 1_700_000_100,
        });
        return {};
      }
      return {};
    },
    forNode() {
      return this;
    },
  } as unknown as AppClient & { calls: Array<{ op: string; params: unknown }> };
}

describe("SSO 模块", () => {
  it("renders SSO accounts, switches tabs, and creates an account", async () => {
    const client = ssoClient();
    const user = userEvent.setup();
    await renderRoute("/sso", {
      accessSource: createTestFactSource({
        ops: {
          "sso.account.list": verdict(true),
          "sso.account.create": verdict(true, "write"),
        },
      }),
      client,
    });

    expect(await screen.findByText("alice")).toBeInTheDocument();
    expect(screen.getByText("ops")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "活跃会话" }));
    await waitFor(() => expect(client.calls.some((c) => c.op === "sso.session.list")).toBe(true));

    await user.click(screen.getByRole("button", { name: "OIDC 应用" }));
    await waitFor(() => expect(client.calls.some((c) => c.op === "sso.oidc.client.list")).toBe(true));

    await user.click(screen.getByRole("button", { name: "业务用户" }));
    await user.click(screen.getByRole("button", { name: /新建|创建/ }));

    const dialog = await screen.findByRole("dialog");
    const [userInput, , , passInput] = Array.from(dialog.querySelectorAll("input"));
    expect(userInput).toBeDefined();
    expect(passInput).toBeDefined();
    if (userInput && passInput) {
      await user.type(userInput, "bob");
      await user.type(passInput, "very-secure-password-123");
    }
    const createBtn = Array.from(dialog.querySelectorAll("button")).pop();
    expect(createBtn).toBeDefined();
    if (createBtn) await user.click(createBtn);

    await waitFor(() => expect(client.calls.some((c) => c.op === "sso.account.create")).toBe(true));
  });
});
