import { describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "../../testing/render-with-providers";
import { createTestSessionSource } from "../../session/testing";
import { ControlError } from "../../control";
import { LoginPage } from "./LoginPage";

describe("登录页", () => {
  it("账号密码登录后整页跳回原地址；验证码空时不发送", async () => {
    const session = createTestSessionSource();
    const onSignedIn = vi.fn();
    await renderWithProviders(<LoginPage redirect="/audit?layer=authz" onSignedIn={onSignedIn} />, { sessionSource: session });
    await userEvent.type(screen.getByLabelText("账号"), " zhu ");
    await userEvent.type(screen.getByLabelText("密码"), "s3cret");
    await userEvent.click(screen.getByRole("button", { name: "登录" }));
    await waitFor(() => expect(onSignedIn).toHaveBeenCalledWith("/audit?layer=authz"));
    expect(session.calls).toEqual([{ account: "zhu", password: "s3cret" }]);
  });

  it("默认只有账号和密码，看不到验证码框", async () => {
    await renderWithProviders(<LoginPage onSignedIn={vi.fn()} />);
    expect(screen.getByLabelText("账号")).toBeTruthy();
    expect(screen.queryByLabelText("验证码")).toBeNull();
  });

  it("两步验证：第二步自动聚焦分段验证码，满 6 位自动提交；没有回跳地址时去概览", async () => {
    const session = createTestSessionSource();
    const onSignedIn = vi.fn();
    await renderWithProviders(<LoginPage onSignedIn={onSignedIn} />, { sessionSource: session });
    await userEvent.type(screen.getByLabelText("账号"), "zhu");
    await userEvent.type(screen.getByLabelText("密码"), "pw");
    await userEvent.click(screen.getByRole("button", { name: "使用两步验证码登录" }));
    const code = screen.getByLabelText("验证码");
    expect(document.activeElement).toBe(code);
    expect(screen.queryByLabelText("密码")).toBeNull();
    await userEvent.type(code, "123 456");
    await waitFor(() => expect(onSignedIn).toHaveBeenCalledWith("/overview"));
    expect(session.calls).toEqual([{ account: "zhu", password: "pw", totp: "123456" }]);
  });

  it("两步验证：缺密码时不进入第二步；第二步可以返回", async () => {
    await renderWithProviders(<LoginPage onSignedIn={vi.fn()} />);
    await userEvent.type(screen.getByLabelText("账号"), "zhu");
    await userEvent.click(screen.getByRole("button", { name: "使用两步验证码登录" }));
    expect(screen.getByText("请填写密码。")).toBeTruthy();
    expect(screen.queryByLabelText("验证码")).toBeNull();
    await userEvent.type(screen.getByLabelText("密码"), "pw");
    await userEvent.click(screen.getByRole("button", { name: "使用两步验证码登录" }));
    await userEvent.click(screen.getByRole("button", { name: "返回修改账号或密码" }));
    expect((screen.getByLabelText("账号") as HTMLInputElement).value).toBe("zhu");
    expect(screen.queryByLabelText("验证码")).toBeNull();
  });

  it("缺账号或密码时不请求，标出缺的那一项", async () => {
    const session = createTestSessionSource();
    await renderWithProviders(<LoginPage onSignedIn={vi.fn()} />, { sessionSource: session });
    await userEvent.click(screen.getByRole("button", { name: "登录" }));
    expect(screen.getByText("请填写账号。")).toBeTruthy();
    await userEvent.type(screen.getByLabelText("账号"), "zhu");
    await userEvent.click(screen.getByRole("button", { name: "登录" }));
    expect(screen.getByText("请填写密码。")).toBeTruthy();
    expect(session.calls).toEqual([]);
  });

  it("被拒绝：统一提示、清空密码和验证码并聚焦密码", async () => {
    const session = createTestSessionSource(async () => {
      throw new ControlError(403, "sign-in refused", "denied", "r-42", null);
    });
    const onSignedIn = vi.fn();
    await renderWithProviders(<LoginPage onSignedIn={onSignedIn} />, { sessionSource: session });
    await userEvent.type(screen.getByLabelText("账号"), "zhu");
    await userEvent.type(screen.getByLabelText("密码"), "bad");
    await userEvent.click(screen.getByRole("button", { name: "登录" }));
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("账号、密码或验证码不对");
    expect(alert.textContent).toContain("r-42");
    expect((screen.getByLabelText("密码") as HTMLInputElement).value).toBe("");
    expect(document.activeElement).toBe(screen.getByLabelText("密码"));
    expect(onSignedIn).not.toHaveBeenCalled();
  });

  it("连不上服务时给离线提示", async () => {
    const session = createTestSessionSource(async () => {
      throw new ControlError(0, "Failed to fetch", null, null, null);
    });
    await renderWithProviders(<LoginPage onSignedIn={vi.fn()} />, { sessionSource: session });
    await userEvent.type(screen.getByLabelText("账号"), "zhu");
    await userEvent.type(screen.getByLabelText("密码"), "pw");
    await userEvent.click(screen.getByRole("button", { name: "登录" }));
    expect((await screen.findByRole("alert")).textContent).toContain("连不上控制服务");
  });

  it("可以切换显示密码", async () => {
    await renderWithProviders(<LoginPage onSignedIn={vi.fn()} />);
    const input = screen.getByLabelText("密码") as HTMLInputElement;
    expect(input.type).toBe("password");
    await userEvent.click(screen.getByRole("button", { name: "显示密码" }));
    expect(input.type).toBe("text");
  });

  it("呈现极光深度舞台、阶梯式视觉层级与 1px 方向性高光描边登录面板", async () => {
    const { container } = await renderWithProviders(<LoginPage onSignedIn={vi.fn()} />);
    expect(container.querySelector('[data-surface="login-backdrop"]')).not.toBeNull();
    expect(container.querySelector('[data-stage-depth="ambient"]')).not.toBeNull();
    expect(container.querySelector('[data-stage-depth="silk"]')).not.toBeNull();
    expect(container.querySelector('[data-stage-depth="orbit"]')).not.toBeNull();
    expect(container.querySelector('[data-stage-hierarchy="stepped"]')).not.toBeNull();
    const card = container.querySelector('[data-surface="login-card"]');
    expect(card?.className).toContain("material-rim");
    expect(card?.className).toContain("material-rim-flagship");
    expect(card?.getAttribute("data-login-step")).toBe("credentials");
  });
});
