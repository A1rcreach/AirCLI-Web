import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { ShortcutProvider } from "../../runtime/keyboard";
import { WorldTopologyMap, type WorldMapHost } from "./WorldTopologyMap";

const SAMPLE_HOSTS: WorldMapHost[] = [
  { id: "h-tyo", name: "Aircreach-Tokyo-Hub", online: true, isHub: true, region: "tokyo", cpuPercent: 12 },
  { id: "h-sg", name: "edge-singapore", online: true, region: "singapore", cpuPercent: 35 },
  { id: "h-fra", name: "edge-frankfurt", online: true, health: "warning", region: "frankfurt", cpuPercent: 86 },
  { id: "h-fra2", name: "edge-frankfurt-2", online: false, region: "frankfurt" },
];

describe("WorldTopologyMap", () => {
  it("异步加载 50m Natural Earth 真实国界矢量，精准按国家点亮且彻底无斜线 pattern", async () => {
    const { container } = render(<WorldTopologyMap hosts={SAMPLE_HOSTS} />);

    expect(screen.getByTestId("world-map-summary")).toHaveTextContent("点亮地区 3 · 在线 3 / 4");

    await waitFor(() => {
      expect(container.querySelector('[data-country="JP"]')).toHaveAttribute("data-lit", "true");
    });

    // 有主机的国家（JP、SG、DE）点亮，无主机的国家（CN、FR、US）保持未点亮
    expect(container.querySelector('[data-country="SG"]')).toHaveAttribute("data-lit", "true");
    expect(container.querySelector('[data-country="DE"]')).toHaveAttribute("data-lit", "true");
    expect(container.querySelector('[data-country="CN"]')).toHaveAttribute("data-lit", "false");
    expect(container.querySelector('[data-country="US"]')).toHaveAttribute("data-lit", "false");
    expect(container.querySelector('[data-country="FR"]')).toHaveAttribute("data-lit", "false");

    // 确认无任何斜线 <pattern> 残留
    expect(container.querySelector("pattern")).toBeNull();

    // 验证 5 层 SVG 结构（海洋球面、国家、弧线、信标、微标注）全部存在
    expect(container.querySelector('[data-layer="ocean"]')).not.toBeNull();
    expect(container.querySelector('[data-layer="countries"]')).not.toBeNull();
    expect(container.querySelector('[data-layer="arcs"]')).not.toBeNull();
    expect(container.querySelector('[data-layer="beacons"]')).not.toBeNull();
    expect(container.querySelector('[data-layer="labels"]')).not.toBeNull();
  });

  it("从 Hub 向其余地区绘制二次贝塞尔拓扑弧线，并为同国多城提供微距分离与微标注", () => {
    const jpMultiCity: WorldMapHost[] = [
      { id: "h-tyo", name: "tokyo-hub", online: true, isHub: true, region: "tokyo" },
      { id: "h-osa", name: "edge-osaka", online: true, region: "osaka" },
      { id: "h-fuk", name: "edge-fukuoka", online: false, region: "fukuoka" },
    ];

    const { container } = render(<WorldTopologyMap hosts={jpMultiCity} />);

    // Hub → Edge 两条短弧线
    expect(container.querySelector('[data-arc="jp-tokyo->jp-osaka"]')).not.toBeNull();
    expect(container.querySelector('[data-arc="jp-tokyo->jp-fukuoka"]')).not.toBeNull();

    // 三个同国城市微标注均渲染
    expect(container.querySelector('[data-label="jp-tokyo"]')).not.toBeNull();
    expect(container.querySelector('[data-label="jp-osaka"]')).not.toBeNull();
    expect(container.querySelector('[data-label="jp-fukuoka"]')).not.toBeNull();

    // 验证三个信标之间已做微距防重叠分离（距离 ≥ 17 SVG 单位）
    const parsePos = (region: string) => {
      const el = container.querySelector(`[data-region="${region}"]`);
      const m = /translate\(([\d.]+),\s*([\d.]+)\)/.exec(el?.getAttribute("transform") ?? "");
      if (!m) throw new Error(`Missing transform on ${region}`);
      return { x: Number(m[1]), y: Number(m[2]) };
    };
    const pTyo = parsePos("jp-tokyo");
    const pOsa = parsePos("jp-osaka");
    const pFuk = parsePos("jp-fukuoka");
    expect(Math.hypot(pTyo.x - pOsa.x, pTyo.y - pOsa.y)).toBeGreaterThanOrEqual(17);
    expect(Math.hypot(pOsa.x - pFuk.x, pOsa.y - pFuk.y)).toBeGreaterThanOrEqual(17);
  });

  it("悬停（含 40ms Hover Intent）或点击地区信标展示悬浮气泡，支持点击主机直达与按地区筛选", async () => {
    const onSelectRegion = vi.fn();
    const onSelectHost = vi.fn();

    render(
      <WorldTopologyMap
        hosts={SAMPLE_HOSTS}
        onSelectRegion={onSelectRegion}
        onSelectHost={onSelectHost}
      />,
    );

    const tokyoBeacon = screen.getByRole("button", { name: "东京 (1/1)" });
    fireEvent.mouseEnter(tokyoBeacon);

    const popover = await screen.findByTestId("world-map-popover");
    expect(popover).toHaveTextContent("东京");
    expect(popover).toHaveTextContent("Aircreach-Tokyo-Hub");

    fireEvent.click(tokyoBeacon);
    expect(onSelectRegion).toHaveBeenCalledWith("jp-tokyo");

    const hostBtn = screen.getByRole("button", { name: /Aircreach-Tokyo-Hub/ });
    fireEvent.click(hostBtn);
    expect(onSelectHost).toHaveBeenCalledWith("h-tyo");
  });

  it("selectedRegion 筛选不永久钉死浮窗，且外部点击、空白画布点击与 Escape 均可关闭浮窗", async () => {
    render(
      <ShortcutProvider>
        <div>
          <button type="button" data-testid="outside-btn">
            外部区域
          </button>
          <WorldTopologyMap hosts={SAMPLE_HOSTS} selectedRegion="jp-tokyo" />
        </div>
      </ShortcutProvider>,
    );

    // 仅传入 selectedRegion 时，浮窗不会被强行钉死在屏幕上
    expect(screen.queryByTestId("world-map-popover")).toBeNull();

    // 点击信标固定浮窗
    const tokyoBeacon = screen.getByRole("button", { name: "东京 (1/1)" });
    fireEvent.click(tokyoBeacon);
    expect(screen.getByTestId("world-map-popover")).toHaveTextContent("东京");

    // 外部 pointerdown 立即关闭
    fireEvent.pointerDown(screen.getByTestId("outside-btn"));
    await waitFor(() => {
      expect(screen.queryByTestId("world-map-popover")).toBeNull();
    });

    // 再次打开并用 Escape 关闭（经由 ShortcutProvider 全局分发）
    fireEvent.click(tokyoBeacon);
    expect(screen.getByTestId("world-map-popover")).toHaveTextContent("东京");
    fireEvent.keyDown(document.body, { key: "Escape" });
    await waitFor(() => {
      expect(screen.queryByTestId("world-map-popover")).toBeNull();
    });

    // 再次打开并点击 SVG 空白画布关闭
    fireEvent.click(tokyoBeacon);
    expect(screen.getByTestId("world-map-popover")).toHaveTextContent("东京");
    const svg = screen.getByRole("img", { name: "全球主机分布拓扑图" });
    fireEvent.click(svg);
    await waitFor(() => {
      expect(screen.queryByTestId("world-map-popover")).toBeNull();
    });
  });

  it("跨洋多洲节点分布下「聚焦集群」按钮依然可见可用", () => {
    const globalHosts: WorldMapHost[] = [
      { id: "h-tyo", name: "tokyo-hub", online: true, isHub: true, region: "tokyo" },
      { id: "h-fra", name: "edge-fra", online: true, region: "frankfurt" },
      { id: "h-nyc", name: "edge-nyc", online: true, region: "newyork" },
      { id: "h-syd", name: "edge-syd", online: true, region: "sydney" },
    ];
    render(<WorldTopologyMap hosts={globalHosts} />);
    const toggleBtn = screen.getByTestId("world-map-view-toggle");
    expect(toggleBtn).toHaveTextContent("聚焦集群");
    fireEvent.click(toggleBtn);
    expect(toggleBtn).toHaveTextContent("全球全览");
  });

  it("支持英文文案与键盘回车触发信标", () => {
    const onSelectRegion = vi.fn();
    render(
      <WorldTopologyMap
        hosts={SAMPLE_HOSTS}
        locale="en"
        selectedRegion="jp-tokyo"
        onSelectRegion={onSelectRegion}
      />,
    );

    expect(screen.getByTestId("world-map-summary")).toHaveTextContent("3 Regions · 3 / 4 Online");
    const tokyoBeacon = screen.getByRole("button", { name: "Tokyo (1/1)" });
    fireEvent.keyDown(tokyoBeacon, { key: "Enter" });
    expect(onSelectRegion).toHaveBeenCalledWith(null);
  });

  it("默认舒展全球全览并支持一键切换聚焦集群，且城市标签零重叠", () => {
    const jpCluster: WorldMapHost[] = [
      { id: "h-tyo", name: "tokyo-hub", online: true, isHub: true, region: "tokyo" },
      { id: "h-osa", name: "edge-osaka", online: true, region: "osaka" },
      { id: "h-fuk", name: "edge-fukuoka", online: false, region: "fukuoka" },
    ];

    const { container } = render(<WorldTopologyMap hosts={jpCluster} />);
    const mapSection = container.querySelector('[data-part="world-topology-map"]');
    const svg = container.querySelector("svg");
    expect(mapSection).toHaveAttribute("data-view-mode", "global");

    // 点击右上角胶囊切换到「聚焦集群」
    const toggleBtn = screen.getByTestId("world-map-view-toggle");
    expect(toggleBtn).toHaveTextContent("聚焦集群");
    fireEvent.click(toggleBtn);
    expect(mapSection).toHaveAttribute("data-view-mode", "focus");
    expect(toggleBtn).toHaveTextContent("全球全览");

    const focusVb = (svg?.getAttribute("viewBox") ?? "").split(/\s+/).map(Number);
    expect(focusVb[2]).toBeLessThan(600);

    // 验证 3 个城市胶囊矩形两两零重叠
    const rects = Array.from(container.querySelectorAll('[data-layer="labels"] rect')).map((r) => ({
      x1: Number(r.getAttribute("x")),
      y1: Number(r.getAttribute("y")),
      x2: Number(r.getAttribute("x")) + Number(r.getAttribute("width")),
      y2: Number(r.getAttribute("y")) + Number(r.getAttribute("height")),
    }));
    expect(rects.length).toBe(3);
    for (let i = 0; i < rects.length; i += 1) {
      for (let j = i + 1; j < rects.length; j += 1) {
        const a = rects[i];
        const b = rects[j];
        if (!a || !b) continue;
        const overlapped = !(a.x2 <= b.x1 || a.x1 >= b.x2 || a.y2 <= b.y1 || a.y1 >= b.y2);
        expect(overlapped).toBe(false);
      }
    }
  });

  it("支持 2D 光学地图与 3D 地球仪一键切换，并在无 WebGL 测试环境下优雅降级", async () => {
    const onModeChange = vi.fn();
    const { container } = render(
      <WorldTopologyMap hosts={SAMPLE_HOSTS} onModeChange={onModeChange} />,
    );
    const mapSection = container.querySelector('[data-part="world-topology-map"]');
    expect(mapSection).toHaveAttribute("data-map-mode", "2d");

    fireEvent.click(screen.getByTestId("world-map-mode-3d"));
    expect(onModeChange).toHaveBeenCalledWith("3d");
    expect(mapSection).toHaveAttribute("data-map-mode", "3d");

    await waitFor(() => {
      const hasGlobeOrFallback =
        screen.queryByTestId("world-optical-globe") !== null ||
        screen.queryByTestId("world-globe-fallback") !== null;
      expect(hasGlobeOrFallback).toBe(true);
    });
  });
});
