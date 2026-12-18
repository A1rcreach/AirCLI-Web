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
    const err = new ControlError("upstream timeout", { status: 504, code: "AIR-TIMEOUT", requestId: "req-42" });

    await renderWithProviders(<ErrorCallout error={err} onRetry={onRetry} />);

    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("这个页面在渲染或加载时出错");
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
    const offlineErr = new ControlError("Failed to fetch", { offline: true });

    await renderWithProviders(<ErrorCallout error={offlineErr} />);

    expect(screen.getByRole("alert")).toHaveTextContent("连不上控制服务。恢复连接后点重试。");
    await user.click(screen.getByRole("button", { name: "技术诊断详情" }));
    await user.click(screen.getByRole("button", { name: "复制" }));
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining("Failed to fetch"));
    expect(screen.getByText("已复制")).toBeInTheDocument();
  });
});
