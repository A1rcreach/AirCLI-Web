import { describe, expect, it } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { AppClient } from "../api";
import { createTestFactSource, verdict } from "../access/testing";
import { renderWithProviders } from "../testing/render-with-providers";
import { NodeSwitcher } from "./NodeSwitcher";

function makeNodeClient(nodes: Array<{ id: string; name: string; status: string; capabilities?: string[] }>): AppClient {
  return {
    async call(op: string) {
      if (op === "node.list") return { nodes };
      return {};
    },
    forNode() {
      return this;
    },
  } as unknown as AppClient;
}

describe("NodeSwitcher 节点切换器", () => {
  it("无 node.list 权限且未选中远端节点时不渲染切换器", async () => {
    await renderWithProviders(<NodeSwitcher />, {
      accessSource: createTestFactSource({ ops: {} }),
      client: makeNodeClient([{ id: "n1", name: "edge-1", status: "online" }]),
    });

    expect(screen.queryByRole("button", { name: "切换目标节点" })).toBeNull();
  });

  it("存在托管节点时可切换至远端节点并随时切回本机 Hub", async () => {
    const user = userEvent.setup();
    await renderWithProviders(<NodeSwitcher />, {
      accessSource: createTestFactSource({ ops: { "node.list": verdict(true) } }),
      client: makeNodeClient([
        { id: "n1", name: "edge-hk", status: "online", capabilities: ["docker"] },
        { id: "n2", name: "edge-sg", status: "offline" },
      ]),
    });

    const trigger = await screen.findByRole("button", { name: "切换目标节点" });
    expect(trigger).toHaveTextContent("本机 (Hub)");

    await user.click(trigger);
    await user.click(await screen.findByRole("menuitem", { name: /edge-hk/ }));
    await waitFor(() => expect(screen.getByRole("button", { name: "切换目标节点" })).toHaveTextContent("edge-hk"));

    await user.click(screen.getByRole("button", { name: "切换目标节点" }));
    await user.click(await screen.findByRole("menuitem", { name: "本机 (Hub)" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "切换目标节点" })).toHaveTextContent("本机 (Hub)"));
  });
});
