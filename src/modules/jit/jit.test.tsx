import { describe, expect, it } from "vitest";
import { screen, waitFor } from "@testing-library/react";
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
    async call(op: string, params?: unknown) {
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
      return {};
    },
    forNode() {
      return this;
    },
  } as unknown as AppClient & { calls: Array<{ op: string; params: unknown }> };
}

describe("JIT 授权模块", () => {
  it("shows empty state when no nodes are enrolled", async () => {
    await renderRoute("/jit", {
      accessSource: createTestFactSource({
        ops: {
          "node.list": verdict(true),
          "jit.grant.list": verdict(true),
          "jit.grant.request": verdict(true, "write"),
        },
      }),
      client: jitClient(false),
    });

    expect(await screen.findByText("暂无可用节点")).toBeInTheDocument();
  });

  it("lists active grants for a selected node and requests a new grant", async () => {
    const client = jitClient(true);
    const user = userEvent.setup();
    await renderRoute("/jit", {
      accessSource: createTestFactSource({
        ops: {
          "node.list": verdict(true),
          "jit.grant.list": verdict(true),
          "jit.grant.request": verdict(true, "write"),
        },
      }),
      client,
    });

    expect(await screen.findByText("incident")).toBeInTheDocument();

    const submit = screen.getByRole("button", { name: /申请|请求|授权/ });
    await user.click(submit);
    await waitFor(() => expect(client.calls.some((c) => c.op === "jit.grant.request")).toBe(true));
  });
});
