import { describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "../testing/render-with-providers";
import { ControlError } from "../control";

let failures = 0;
function Flaky({ error }: { error: unknown }) {
  if (failures > 0) {
    failures--;
    throw error;
  }
  return <p>正常内容</p>;
}

describe("全局错误边界", () => {
  it("渲染出错时显示错误页与细节，重试后恢复", async () => {
    failures = 2; // React 开发模式会重放一次渲染
    await renderWithProviders(<Flaky error={new Error("boom")} />);
    expect(await screen.findByRole("heading", { name: "页面出错了" })).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("boom");
    failures = 0;
    await userEvent.click(screen.getByRole("button", { name: "重试" }));
    expect(await screen.findByText("正常内容")).toBeInTheDocument();
  });

  it("控制服务未连接时给出连接提示与请求 ID", async () => {
    failures = 100;
    await renderWithProviders(<Flaky error={new ControlError(503, "unavailable", "AIR-UNAVAILABLE", "req-9", null)} />);
    expect(await screen.findByText(/连不上控制服务/)).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("request req-9");
    failures = 0;
  });
});
