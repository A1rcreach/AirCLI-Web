import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "../../../testing/render-with-providers";
import { buildTopologyGraph, TopologyMiniPreview, TopologyWorkspace, type TopologyGraph } from "./index";

const NOW_SEC = 1_800_000_000;
const DAY = 86_400;

function makeSampleGraph(): TopologyGraph {
  return buildTopologyGraph({
    currentHostId: "local",
    nowMs: NOW_SEC * 1000,
    gatewayStatus: { phase: "running" },
    sites: [
      { name: "status", hosts: ["status.aircreach.dev"], cert: "status", routes: [{ path: "/", upstream: "127.0.0.1:3002" }] },
      { name: "shop-draft", hosts: ["shop.aircreach.dev"], cert: "", routes: [{ path: "/", upstream: "127.0.0.1:8080" }] },
    ],
    certs: [
      { name: "status", domains: ["status.aircreach.dev"], issuer: "Let's Encrypt", notAfter: NOW_SEC + 50 * DAY },
    ],
    services: [
      { name: "uptime-kuma", runtime: "docker", phase: "running", ports: [3002], listeningPorts: [3002], target: "n-edge-a" },
      { name: "shop", runtime: "docker", phase: "running", ports: [8080], listeningPorts: [8080], target: "" },
    ],
    nodes: [
      { id: "hub-1", name: "tokyo-hub", status: "online", labels: { role: "hub" } },
      { id: "n-edge-a", name: "edge-osaka", status: "online", labels: { role: "edge" } },
    ],
  });
}

function ControlledWorkspace({ initialFocus = null }: { initialFocus?: string | null }) {
  const [focus, setFocus] = useState<string | null>(initialFocus);
  return (
    <TopologyWorkspace
      graph={makeSampleGraph()}
      focusedId={focus}
      onFocusChange={setFocus}
    />
  );
}

describe("TopologyWorkspace & TopologyMiniPreview", () => {
  it("点击节点高亮上下游并打开右侧详情 Drawer，按 Escape 取消聚焦并关闭", async () => {
    const user = userEvent.setup();
    renderWithProviders(<ControlledWorkspace />);

    const svcNode = await screen.findByRole("button", { name: /uptime-kuma/ });
    await user.click(svcNode);

    // 详情 Drawer 打开并展示上游与下游
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText("上游依赖 (2)")).toBeInTheDocument();
    expect(screen.getByText("下游承载 (1)")).toBeInTheDocument();

    // 关联节点高亮、无关节点柔化
    expect(document.querySelector('[data-topology-node="gateway:status"]')?.getAttribute("data-related")).toBe("true");
    expect(document.querySelector('[data-topology-node="gateway:shop-draft"]')?.getAttribute("data-related")).toBe("false");

    // 按 Escape 关闭 Drawer 并取消聚焦
    await user.keyboard("{Escape}");
    await waitFor(
      () => {
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      },
      { timeout: 3000 },
    );
    expect(document.querySelector('[data-topology-node="service:uptime-kuma"]')?.getAttribute("data-focused")).toBe("false");
  });

  it("支持缩放 +/- 与复位视图按钮", async () => {
    const user = userEvent.setup();
    renderWithProviders(<ControlledWorkspace />);

    const zoomIn = await screen.findByRole("button", { name: "放大" });
    const reset = screen.getByRole("button", { name: "复位视图" });

    await user.click(zoomIn);
    await user.click(reset);
    expect(screen.getByLabelText("缩放比例 100%")).toBeInTheDocument();
  });

  it("无权限时展示友好降级提示", async () => {
    const empty = buildTopologyGraph({ currentHostId: "local", nowMs: NOW_SEC * 1000 });
    renderWithProviders(
      <TopologyWorkspace graph={empty} hasAnySource={false} focusedId={null} onFocusChange={() => undefined} />,
    );
    expect(await screen.findByText(/无权读取拓扑所需/)).toBeInTheDocument();
  });

  it("空图时展示空态说明", async () => {
    const empty = buildTopologyGraph({ currentHostId: "local", nowMs: NOW_SEC * 1000 });
    renderWithProviders(
      <TopologyWorkspace graph={empty} hasAnySource focusedId={null} onFocusChange={() => undefined} />,
    );
    expect(await screen.findByText("暂无可绘制的拓扑关系")).toBeInTheDocument();
  });

  it("TopologyMiniPreview 渲染缩略图并在点击后携带当前宿主机焦点深链回调", async () => {
    const user = userEvent.setup();
    const onOpenFull = vi.fn();
    renderWithProviders(
      <TopologyMiniPreview
        graph={makeSampleGraph()}
        hostNodeId="n-edge-a"
        onOpenFull={onOpenFull}
      />,
    );

    expect(await screen.findByText("空间拓扑预览")).toBeInTheDocument();
    const [firstBtn] = screen.getAllByRole("button", { name: "进入全局拓扑" });
    expect(firstBtn).toBeDefined();
    if (firstBtn) await user.click(firstBtn);
    expect(onOpenFull).toHaveBeenCalledWith("node:n-edge-a");
  });
});
