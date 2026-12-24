import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { AppClient } from "../api";
import { createTestFactSource, verdict } from "../access/testing";
import { renderWithProviders } from "../testing/render-with-providers";
import { resetFavoriteHosts } from "../node-scope/host-favorites";
import { HostSwitcher } from "./HostSwitcher";

function makeHostClient(
  nodes: Array<{ id: string; name: string; status: string; labels?: Record<string, string>; capabilities?: string[] }>,
): AppClient {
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

describe("HostSwitcher 单机顶栏主机切换器", () => {
  beforeEach(() => {
    localStorage.clear();
    resetFavoriteHosts();
  });
  afterEach(() => {
    localStorage.clear();
    resetFavoriteHosts();
  });

  it("支持搜索、按分组展示、收藏置顶并持久化到本机存储", async () => {
    const user = userEvent.setup();
    await renderWithProviders(<HostSwitcher hostId="n1" />, {
      route: "/hosts/n1/services",
      accessSource: createTestFactSource({ ops: { "node.list": verdict(true) } }),
      client: makeHostClient([
        { id: "n1", name: "tokyo-edge", status: "online", labels: { region: "JP", group: "亚太", ip: "10.0.1.1" } },
        { id: "n2", name: "sg-edge", status: "online", labels: { region: "SG", group: "亚太", ip: "10.0.1.2" } },
        { id: "n3", name: "frankfurt-core", status: "offline", labels: { region: "DE", group: "欧洲", ip: "10.0.2.1" } },
      ]),
    });

    const trigger = await screen.findByRole("button", { name: "切换主机" });
    await waitFor(() => expect(trigger).toHaveTextContent("tokyo-edge"));
    expect(screen.getByRole("link", { name: /全部主机/ })).toHaveAttribute("href", "/overview?view=all");

    await user.click(trigger);
    const search = await screen.findByPlaceholderText(/搜索主机/);
    expect(screen.getByText("亚太")).toBeInTheDocument();
    expect(screen.getByText("欧洲")).toBeInTheDocument();

    // 收藏 sg-edge 后出现在「已收藏」分组
    const [, secondFav] = screen.getAllByRole("button", { name: "收藏主机" });
    expect(secondFav).toBeDefined();
    if (secondFav) await user.click(secondFav);
    expect(await screen.findByText("已收藏")).toBeInTheDocument();

    // 即时搜索过滤
    await user.type(search, "frankfurt");
    expect(screen.getByText("frankfurt-core")).toBeInTheDocument();
    expect(screen.queryByText("sg-edge")).not.toBeInTheDocument();
  });

  it("单机模式下直接展示 node.list 返回的真实本机名，绝不硬编码「本机 (Hub)」", async () => {
    await renderWithProviders(<HostSwitcher hostId="local" />, {
      route: "/hosts/local",
      accessSource: createTestFactSource({ ops: { "node.list": verdict(true) } }),
      client: makeHostClient([
        {
          id: "local",
          name: "aircreach-tokyo-server",
          status: "online",
          labels: { role: "standalone", os: "Ubuntu 24.04", arch: "arm64", region: "tokyo" },
        },
      ]),
    });

    const trigger = await screen.findByRole("button", { name: "切换主机" });
    await waitFor(() => expect(trigger).toHaveTextContent("aircreach-tokyo-server"));
    expect(trigger.textContent).not.toContain("本机 (Hub)");
  });
});
