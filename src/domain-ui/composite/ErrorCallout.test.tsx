import { describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ControlError } from "../../control";
import { renderWithProviders } from "../../testing/render-with-providers";
import { ErrorCallout } from "./ErrorCallout";

describe("ErrorCallout 错误提示卡片", () => {
  it("区分离线错误与一般错误文案，并按需展开技术诊断与触发重试", async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();
    const err = new ControlError(504, "upstream timeout", "AIR-TIMEOUT", "req-42", null);

    await renderWithProviders(<ErrorCallout error={err} onRetry={onRetry} />);

    const alert = screen.getByRole("alert");
    // AIR-TIMEOUT 不在契约错误码表内：控制服务失败按「数据加载失败」说明，不再复用渲染崩溃文案
    expect(alert).toHaveTextContent("数据加载失败");
    expect(alert).not.toHaveTextContent("这个页面在渲染或加载时出错");
    expect(alert).toHaveTextContent("upstream timeout");
    expect(alert).toHaveTextContent("request req-42");
    expect(screen.queryByText(/HTTP 504/)).toBeNull();

    await user.click(screen.getByRole("button", { name: "技术诊断详情" }));
    expect(screen.getByText(/HTTP 504/)).toBeInTheDocument();
    expect(screen.getByText(/code AIR-TIMEOUT/)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "重试" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("控制服务离线时展示离线指引并支持复制诊断文本", async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(globalThis.navigator, "clipboard", { configurable: true, value: { writeText } });
    const offlineErr = new ControlError(0, "Failed to fetch", null, null, null);

    await renderWithProviders(<ErrorCallout error={offlineErr} />);

    expect(screen.getByRole("alert")).toHaveTextContent("连不上控制服务。恢复连接后点重试。");
    await user.click(screen.getByRole("button", { name: "技术诊断详情" }));
    await user.click(screen.getByRole("button", { name: "复制" }));
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining("Failed to fetch"));
    expect(screen.getByText("已复制")).toBeInTheDocument();
  });

  it("按契约错误码区分无权限、对象不存在与能力未配置，原因仍取后端本地化文本", async () => {
    const cases: [string, number, string][] = [
      ["AIR-DENIED", 403, "没有权限"],
      ["AIR-NOT-FOUND", 404, "对象不存在"],
      ["AIR-UNSUPPORTED", 501, "不支持这个操作"],
    ];
    for (const [code, status, title] of cases) {
      const view = await renderWithProviders(<ErrorCallout error={new ControlError(status, "backend says no", code, "req-7", null)} />);
      const alert = screen.getByRole("alert");
      expect(alert).toHaveTextContent(title);
      expect(alert).toHaveTextContent("backend says no");
      expect(alert).not.toHaveTextContent("这个页面在渲染或加载时出错");
      view.unmount();
    }
  });

  it("非控制服务异常（渲染期崩溃）沿用通用页面出错说明，且不展示调用栈", async () => {
    const crash = new TypeError("Cannot read properties of undefined");
    await renderWithProviders(<ErrorCallout error={crash} />);
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("这个页面在渲染或加载时出错");
    expect(alert).not.toHaveTextContent("ErrorCallout.test");
  });
});
