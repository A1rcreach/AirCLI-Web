import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { resolveHostMeta } from "../../node-scope/host-meta";
import { I18nProvider } from "../../i18n/I18nProvider";
import { SettingsProvider } from "../../settings";
import { createTestSettingSource } from "../../settings/testing";
import { CapabilityBadges, OsBadge, RegionBadge } from "../../domain-ui/visual/HostMetaBadges";
import { KpiTile } from "./KpiTile";
import { MetricIcon } from "./MetricIcon";

describe("KpiTile & MetricIcon", () => {
  it("渲染标签、主数值、单位、副指标、语义微图标与可选极细进度条", () => {
    render(
      <KpiTile
        label="内存占用"
        value="889.4"
        unit="MB"
        subtext="共 23.4 GB"
        icon="memory"
        iconTinted
        meter={{ value: 3.7, tone: "memory" }}
      />,
    );

    expect(screen.getByText("内存占用")).toBeInTheDocument();
    expect(screen.getByText("889.4")).toBeInTheDocument();
    expect(screen.getByText("MB")).toBeInTheDocument();
    expect(screen.getByText("共 23.4 GB")).toBeInTheDocument();
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "3.7");
  });

  it("传入 onClick 时渲染为可交互按钮并响应点击与激活态", () => {
    const handleClick = vi.fn();
    render(
      <KpiTile
        label="点亮地区"
        value={3}
        icon="region"
        active
        onClick={handleClick}
      />,
    );
    const btn = screen.getByRole("button");
    expect(btn).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(btn);
    expect(handleClick).toHaveBeenCalledTimes(1);
  });

  it("MetricIcon 支持普通与 tinted 两种渲染形态", () => {
    const { container, rerender } = render(<MetricIcon kind="cpu" />);
    expect(container.querySelector("svg")).not.toBeNull();
    rerender(<MetricIcon kind="alerts" tinted size="md" />);
    expect(container.querySelector("span")).not.toBeNull();
  });
});

describe("HostMetaBadges", () => {
  it("正确渲染 OS、地区与能力微徽章，并支持 max 折叠", () => {
    const meta = resolveHostMeta({
      name: "Aircreach-Tokyo-Server",
      labels: { os: "Ubuntu 24.04", arch: "arm64" },
      hostCapabilities: [{ kind: "docker", state: "ready" }, { kind: "systemd", state: "ready" }],
      isHub: true,
    });

    const source = createTestSettingSource({ values: { "ui.locale": "zh-CN" } });
    render(
      <SettingsProvider source={source} hints={[]}>
        <I18nProvider forced="zh-CN">
          <div>
            <OsBadge os={meta.os} showArch />
            <RegionBadge region={meta.region} />
            <CapabilityBadges capabilities={meta.capabilities} max={3} />
          </div>
        </I18nProvider>
      </SettingsProvider>,
    );

    expect(screen.getByText("Ubuntu 24.04")).toBeInTheDocument();
    expect(screen.getByText("arm64")).toBeInTheDocument();
    expect(screen.getByText("东京")).toBeInTheDocument();
    expect(document.querySelector('[data-region-flag="JP"] use')?.getAttribute("href")).toContain("#flag-JP");
    expect(screen.getByText("Hub")).toBeInTheDocument();
    expect(screen.getByText("Docker")).toBeInTheDocument();
    expect(screen.getByText("systemd")).toBeInTheDocument();
  });

  it("RegionBadge 在缺省地区时优雅回退", () => {
    render(<RegionBadge region={null} fallback="未知地区" />);
    expect(screen.getByText("未知地区")).toBeInTheDocument();
  });
});
