import { describe, expect, it } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderRoute } from "../../testing/render-with-providers";
import { createTestFactSource, verdict } from "../../access/testing";
import type { AppClient } from "../../api";

function jitClient(hasNodes: boolean): AppClient & { calls: Array<{ op: string; params: unknown }> } {
  const calls: Array<{ op: string; params: unknown }> = [];
  const grants = [
    {
      id: "grant-1",
      node_id: "node-1",
      host_user: "root",
      account: "zhu",
      reason: "incident",
      state: "active",
      ttl_seconds: 600,
      granted_at: 1_700_000_000,
      expires_at: Math.floor(Date.now() / 1000) + 600,
      revoked_at: 0,
    },
  ];
  return {
    calls,
    async call(op: string, params?: unknown): Promise<unknown> {
      calls.push({ op, params });
      if (op === "node.list") {
        return { nodes: hasNodes ? [{ id: "node-1", name: "edge-1", status: "online" }] : [] };
      }
      if (op === "jit.grant.list") return grants;
      if (op === "jit.grant.request") {
        const p = params as { node_id: string; host_user: string; ttl_seconds: number; reason?: string };
        grants.push({
          id: "grant-2",
          node_id: p.node_id,
          host_user: p.host_user,
          account: "zhu",
          reason: p.reason ?? "",
          state: "active",
          ttl_seconds: p.ttl_seconds,
          granted_at: 1_700_000_100,
          expires_at: Math.floor(Date.now() / 1000) + p.ttl_seconds,
          revoked_at: 0,
        });
        return grants[grants.length - 1];
      }
      if (op === "jit.grant.revoke") {
        const p = params as { id: string };
        const g = grants.find((item) => item.id === p.id);
        if (g) g.state = "revoked";
        return {};
      }
      return {};
    },
    forNode() {
      return this;
    },
  } as unknown as AppClient & { calls: Array<{ op: string; params: unknown }> };
}

describe("临时提权（JIT）模块", () => {
  it("无可用托管节点时渲染空状态指引", async () => {
    await renderRoute("/governance/jit", {
      accessSource: createTestFactSource({
        ops: {
          "node.list": verdict(true),
          "jit.grant.list": verdict(true),
          "jit.grant.request": verdict(true, "write"),
        },
      }),
      client: jitClient(false),
    });

    expect(await screen.findByText("暂无可用主机")).toBeInTheDocument();
  });

  it("选中节点后可按指定用户、原因与有效期签发临时提权并立即回收授权", async () => {
    const client = jitClient(true);
    const user = userEvent.setup();
    await renderRoute("/governance/jit", {
      accessSource: createTestFactSource({
        ops: {
          "node.list": verdict(true),
          "jit.grant.list": verdict(true),
          "jit.grant.request": verdict(true, "write"),
          "jit.grant.revoke": verdict(true, "write", "standard"),
        },
      }),
      client,
    });

    expect(await screen.findByText("incident")).toBeInTheDocument();

    const hostUserInput = screen.getByLabelText("宿主机用户");
    await user.clear(hostUserInput);
    await user.type(hostUserInput, "deploy");
    await user.type(screen.getByLabelText("申请原因"), "port debug");
    await user.click(screen.getByRole("button", { name: "30m" }));
    await user.click(screen.getByRole("button", { name: "签发授权" }));

    await waitFor(() =>
      expect(client.calls).toContainEqual({
        op: "jit.grant.request",
        params: { node_id: "node-1", host_user: "deploy", ttl_seconds: 1800, reason: "port debug" },
      }),
    );
    expect(await screen.findByText("port debug")).toBeInTheDocument();

    const revokeBtns = screen.getAllByRole("button", { name: "立即回收" });
    await user.click(revokeBtns[0] as HTMLElement);
    await user.click(await screen.findByRole("button", { name: "确认" }));
    await waitFor(() => expect(client.calls).toContainEqual({ op: "jit.grant.revoke", params: { id: "grant-1" } }));
  });
});

describe("JIT 授权时间按 Unix 秒显示与判定", () => {
  it("授权时间是授权本身的年份；已到期的 active 授权不再算作生效", async () => {
    const base = jitClient(true);
    const client = {
      ...base,
      async call(op: string, params?: unknown): Promise<unknown> {
        if (op === "jit.grant.list") {
          return [
            { id: "grant-old", node_id: "node-1", host_user: "root", account: "zhu", reason: "", state: "active", ttl_seconds: 600, granted_at: 1_700_000_000, expires_at: 1_700_000_600, revoked_at: 0 },
          ];
        }
        return base.call(op as never, params as never);
      },
    } as unknown as AppClient;
    await renderRoute("/governance/jit", {
      client,
      accessSource: createTestFactSource({ ops: { "node.list": verdict(true), "jit.grant.list": verdict(true), "jit.grant.request": verdict(true, "write") } }),
    });
    const rows = await waitFor(() => {
      const found = [...document.querySelectorAll<HTMLElement>("div[data-state]")];
      expect(found.length).toBe(1);
      return found;
    });
    const row = rows[0];
    if (!row) throw new Error("没有授权行");
    expect(within(row).getByText("已过期")).toBeTruthy();
    expect(within(row).queryByText("生效中")).toBeNull();
    expect(row.querySelector("time")?.getAttribute("datetime")).toBe("2023-11-14T22:13:20.000Z");
  });
});
