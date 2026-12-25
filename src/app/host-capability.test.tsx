import { describe, expect, it } from "vitest";
import { act, screen, waitFor } from "@testing-library/react";
import { renderWithProviders } from "../testing/render-with-providers";
import { createTestFactSource, verdict } from "../access/testing";
import { createNodeScopeStore } from "../node-scope";
import { createTestFleetSource, sampleNode } from "../modules/fleet/testing";
import { composeService, containerService, createTestServicesSource } from "../modules/services/testing";
import { createTestRuntimesSource, dockerInventory, runtimeStatus } from "../modules/runtimes/testing";
import { ServiceDetail } from "../modules/services/ServiceDetail";
import { ComposeFiles } from "../modules/services/ComposeFiles";
import { BackupPanel } from "../modules/services/BackupPanel";
import { CreateServiceDialog } from "../modules/services/CreateService";
import { RuntimesPage } from "../modules/runtimes/RuntimesPage";
import { ServiceDetailContext } from "../modules/services/service-detail-context";
import { useTargetHostCapability } from "./host-capability";

function adminAccess() {
  return createTestFactSource({
    ops: {
      "node.list": verdict(true),
      "service.list": verdict(true),
      "service.show": verdict(true),
      "service.logs": verdict(true),
      "service.stats": verdict(true),
      "service.start": verdict(true, "write", "standard"),
      "service.stop": verdict(true, "write", "standard"),
      "service.restart": verdict(true, "write", "standard"),
      "service.reload": verdict(true, "write", "standard"),
      "service.enable": verdict(true, "write", "standard"),
      "service.disable": verdict(true, "write", "standard"),
      "service.create": verdict(true, "write", "standard"),
      "service.backup": verdict(true, "write", "standard"),
      "service.restore": verdict(true, "write", "critical"),
      "service.compose.history": verdict(true),
      "service.compose.show": verdict(true),
      "service.compose.import": verdict(true, "write", "standard"),
      "service.compose.set": verdict(true, "write", "critical"),
      "backup.snapshot.list": verdict(true),
      "runtime.list": verdict(true),
      "runtime.start": verdict(true, "write", "standard"),
      "runtime.docker.inventory": verdict(true),
      "runtime.ext.docker.engine.show": verdict(true),
      "runtime.ext.docker.engine.preview": verdict(true),
      "runtime.ext.docker.engine.set": verdict(true, "write", "critical"),
      "runtime.ext.docker.image.pull": verdict(true, "write", "standard"),
      "runtime.ext.docker.image.prune": verdict(true, "write", "standard"),
    },
  });
}

function ProbeCap({ kind }: { kind: string | null }) {
  const cap = useTargetHostCapability(kind);
  return (
    <div data-testid="probe" data-state={cap.state} data-blocked={String(cap.blocked)} data-stale={String(cap.stale)}>
      {cap.reason ?? cap.hint ?? "ok"}
    </div>
  );
}

describe("主机能力操作预判集成", () => {
  it("Docker stopped / not_installed / unreachable 时精准禁用服务操作并写明原因", async () => {
    const dockerSvc = containerService({ name: "api", status: "running" });

    for (const [state, expectedSnippet] of [
      ["stopped", "已停止"],
      ["not_installed", "未安装"],
      ["unreachable", "不可达"],
    ] as const) {
      const fleetSource = createTestFleetSource({
        nodes: [
          sampleNode({
            id: "local",
            labels: { role: "standalone" },
            hostCapabilities: [{ kind: "docker", state }],
            hostCapabilitiesAsOf: 1_766_000_000,
            hostCapabilitiesStale: false,
          }),
        ],
      });
      const servicesSource = createTestServicesSource({ services: [dockerSvc] });
      const { unmount } = await renderWithProviders(
        <ServiceDetail name="api" search={{}}>
          <div />
        </ServiceDetail>,
        { accessSource: adminAccess(), fleetSource, servicesSource },
      );

      await waitFor(() => {
        const restartBtn = screen.getByRole("button", { name: /^重启/ });
        expect(restartBtn).toHaveAttribute("aria-disabled", "true");
        expect(restartBtn.textContent ?? "").toContain(expectedSnippet);
      });
      unmount();
    }
  });

  it("快照过期（stale=true）时不死锁操作按钮，并展示温和核对提示", async () => {
    const dockerSvc = containerService({ name: "api", status: "running" });
    const fleetSource = createTestFleetSource({
      nodes: [
        sampleNode({
          id: "local",
          labels: { role: "standalone" },
          hostCapabilities: [{ kind: "docker", state: "stopped" }],
          hostCapabilitiesAsOf: 1_766_000_000,
          hostCapabilitiesStale: true,
        }),
      ],
    });
    const servicesSource = createTestServicesSource({ services: [dockerSvc] });
    await renderWithProviders(
      <ServiceDetail name="api" search={{}}>
        <div />
      </ServiceDetail>,
      { accessSource: adminAccess(), fleetSource, servicesSource },
    );

    const notice = await screen.findByRole("status");
    expect(notice.textContent).toContain("现场核对");
    await waitFor(() => {
      expect(screen.getByRole("button", { name: /^重启/ })).not.toHaveAttribute("aria-disabled", "true");
    });
  });

  it("免禁操作：runtime.start 在 docker stopped 时仍可点击；service.create 在 systemd not_installed 时不被主机能力拦截", async () => {
    const fleetSource = createTestFleetSource({
      nodes: [
        sampleNode({
          id: "local",
          labels: { role: "standalone" },
          hostCapabilities: [
            { kind: "docker", state: "stopped" },
            { kind: "systemd", state: "not_installed" },
          ],
          hostCapabilitiesAsOf: 1_766_000_000,
          hostCapabilitiesStale: false,
        }),
      ],
    });
    const runtimesSource = createTestRuntimesSource({
      runtimes: {
        docker: runtimeStatus("stopped", { version: "27.0", endpoint: "/var/run/docker.sock", flavor: "docker" }),
      },
    });

    const rtView = await renderWithProviders(<RuntimesPage kind="docker" />, {
      accessSource: adminAccess(),
      fleetSource,
      runtimesSource,
    });
    const startBtn = await screen.findByRole("button", { name: /启动/ });
    expect(startBtn).not.toHaveAttribute("aria-disabled", "true");
    rtView.unmount();

    await renderWithProviders(<CreateServiceDialog />, { accessSource: adminAccess(), fleetSource });
    const customTab = await screen.findByRole("tab", { name: /自定义/ });
    customTab.click();
    const createBtn = await screen.findByRole("button", { name: /新建服务/ });
    const descId = createBtn.getAttribute("aria-describedby");
    expect(descId ? document.getElementById(descId)?.textContent ?? "" : "").not.toContain("未安装");
  });

  it("RuntimesPage：docker 明确观测 stopped 时拦截 runtime.docker.inventory 与 runtime.ext.*", async () => {
    const fleetSource = createTestFleetSource({
      nodes: [
        sampleNode({
          id: "local",
          labels: { role: "standalone" },
          hostCapabilities: [{ kind: "docker", state: "stopped" }],
          hostCapabilitiesAsOf: 1_766_000_000,
          hostCapabilitiesStale: false,
        }),
      ],
    });
    const runtimesSource = createTestRuntimesSource({
      runtimes: {
        docker: runtimeStatus("ready", { version: "27.0", endpoint: "/var/run/docker.sock", flavor: "docker" }),
      },
      inventory: dockerInventory(),
    });

    await renderWithProviders(<RuntimesPage kind="docker" />, {
      accessSource: adminAccess(),
      fleetSource,
      runtimesSource,
    });
    const alerts = await screen.findAllByRole("alert");
    expect(alerts.some((a) => a.textContent?.includes("已停止"))).toBe(true);
    const extBtns = await screen.findAllByRole("button", { name: /镜像|网络|卷/ });
    expect(extBtns.length).toBeGreaterThan(0);
    await waitFor(() => {
      expect(extBtns.some((b) => b.getAttribute("aria-disabled") === "true")).toBe(true);
    });
  });

  it("Compose 导入与 Docker 备份在 docker 不可用时禁用；systemd 目录备份免禁", async () => {
    const dockerSvc = containerService({ name: "web", status: "running" });
    const cpSvc = composeService({ name: "shop", project: "shop" });
    const fleetSource = createTestFleetSource({
      nodes: [
        sampleNode({
          id: "local",
          labels: { role: "standalone" },
          hostCapabilities: [
            { kind: "docker", state: "not_installed" },
            { kind: "systemd", state: "stopped" },
          ],
          hostCapabilitiesAsOf: 1_766_000_000,
          hostCapabilitiesStale: false,
        }),
      ],
    });
    const servicesSource = createTestServicesSource({ services: [dockerSvc, cpSvc] });
    const cpDetail = await servicesSource.show("shop");
    const dkDetail = await servicesSource.show("web");

    const composeView = await renderWithProviders(
      <ServiceDetailContext.Provider value={{ detail: cpDetail, reload: () => {}, stats: { samples: [], error: null, support: { ok: false, reason: { key: "" } } } }}>
        <ComposeFiles />
      </ServiceDetailContext.Provider>,
      { accessSource: adminAccess(), fleetSource, servicesSource },
    );
    const importBtn = await screen.findByRole("button", { name: /导入/ });
    await waitFor(() => expect(importBtn).toHaveAttribute("aria-disabled", "true"));
    composeView.unmount();

    const backupView = await renderWithProviders(
      <ServiceDetailContext.Provider value={{ detail: dkDetail, reload: () => {}, stats: { samples: [], error: null, support: { ok: false, reason: { key: "" } } } }}>
        <BackupPanel />
      </ServiceDetailContext.Provider>,
      { accessSource: adminAccess(), fleetSource, servicesSource },
    );
    const backupBtn = await screen.findByRole("button", { name: /备份/ });
    await waitFor(() => expect(backupBtn).toHaveAttribute("aria-disabled", "true"));
    backupView.unmount();

    // systemd 目录备份传 kind=null → 不拦截
    await renderWithProviders(<ProbeCap kind={null} />, { accessSource: adminAccess(), fleetSource });
    expect(screen.getByTestId("probe")).toHaveAttribute("data-blocked", "false");
  });

  it("多节点切换对称更新：从 docker stopped 节点切到 docker ready 节点后立即解除禁用，无残留态", async () => {
    const nodeScope = createNodeScopeStore(undefined);
    nodeScope.set({ nodeId: "edge-a", label: "edge-a" });
    const fleetSource = createTestFleetSource({
      nodes: [
        sampleNode({
          id: "edge-a",
          name: "edge-a",
          labels: { role: "spoke" },
          hostCapabilities: [{ kind: "docker", state: "stopped" }],
          hostCapabilitiesAsOf: 1_766_000_000,
          hostCapabilitiesStale: false,
        }),
        sampleNode({
          id: "edge-b",
          name: "edge-b",
          labels: { role: "spoke" },
          hostCapabilities: [{ kind: "docker", state: "ready" }],
          hostCapabilitiesAsOf: 1_766_000_000,
          hostCapabilitiesStale: false,
        }),
      ],
    });
    const dockerSvc = containerService({ name: "api", status: "running" });
    const servicesSource = createTestServicesSource({ services: [dockerSvc] });

    await renderWithProviders(
      <ServiceDetail name="api" search={{}}>
        <div />
      </ServiceDetail>,
      { accessSource: adminAccess(), fleetSource, servicesSource, nodeScope },
    );

    const restartBtn = await screen.findByRole("button", { name: /^重启/ });
    await waitFor(() => expect(restartBtn).toHaveAttribute("aria-disabled", "true"));

    act(() => {
      nodeScope.set({ nodeId: "edge-b", label: "edge-b" });
    });

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /^重启/ })).not.toHaveAttribute("aria-disabled", "true");
    });

    act(() => {
      nodeScope.set({ nodeId: "edge-a", label: "edge-a" });
    });

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /^重启/ })).toHaveAttribute("aria-disabled", "true");
    });
  });
});
