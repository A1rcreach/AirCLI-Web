import { describe, expect, it, vi } from "vitest";
import { act, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "../testing/render-with-providers";
import { createTestContractGuard } from "../control/testing";

const ours = "a".repeat(64);
const theirs = "b".repeat(60) + "cdef";

describe("契约门", () => {
  it("核对中不渲染应用（不发任何 op），并发起核对", async () => {
    const guard = createTestContractGuard({ kind: "checking" });
    await renderWithProviders(<p>应用</p>, { contractGuard: guard });
    expect(screen.queryByText("应用")).toBeNull();
    expect(guard.checks).toBe(1);
  });

  it("打开时就对不上：整页说明版本不一致，两边指纹，只给刷新；应用不渲染", async () => {
    await renderWithProviders(<p>应用</p>, { contractGuard: createTestContractGuard({ kind: "mismatch", ours, theirs, when: "connect" }) });
    const dialog = screen.getByRole("alertdialog", { name: "网页和控制服务的版本不一致" });
    expect(dialog.textContent).toContain("页面没有继续加载");
    expect(screen.getByText("aaaaaaaaaaaa…aaaa")).toBeTruthy();
    expect(screen.getByText("bbbbbbbbbbbb…cdef")).toBeTruthy();
    expect(screen.getByRole("button", { name: "刷新页面" })).toBeTruthy();
    expect(screen.queryByText("应用")).toBeNull();
  });

  it("用着时被拒：应用还在但不可操作（inert），上面盖说明", async () => {
    const guard = createTestContractGuard();
    await renderWithProviders(<button type="button">保存</button>, { contractGuard: guard });
    const app = screen.getByRole("button", { name: "保存" });
    act(() => guard.set({ kind: "mismatch", ours, theirs: null, when: "request" }));
    expect(screen.getByRole("alertdialog").textContent).toContain("控制服务刚刚拒绝了这个页面的请求");
    expect(app.closest("[inert]")).not.toBeNull();
    expect(screen.getByText("—")).toBeTruthy();
  });

  it("连不上：写出原因，可重试", async () => {
    const guard = createTestContractGuard({ kind: "unreachable", error: new TypeError("Failed to fetch") });
    const check = vi.spyOn(guard, "check");
    await renderWithProviders(<p>应用</p>, { contractGuard: guard });
    expect(screen.getByRole("alertdialog", { name: "连不上控制服务" })).toBeTruthy();
    expect(screen.getByText("Failed to fetch")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "重试" }));
    expect(check).toHaveBeenCalled();
  });
});
