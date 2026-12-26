import { describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "../../testing/render-with-providers";
import { createTestFactSource, verdict } from "../../access/testing";
import { createTestSettingSource } from "../../settings/testing";
import { ActionButton } from "./ActionButton";

describe("ActionButton", () => {
  it("确认档来自快照：普通确认档弹确认气泡", async () => {
    const onRun = vi.fn();
    await renderWithProviders(<ActionButton op="service.restart" onRun={onRun} question="重启？">重启</ActionButton>, { accessSource: createTestFactSource({ ops: { "service.restart": verdict(true, "write", "standard") } }) });
    await waitFor(() => expect(screen.getByRole("button", { name: "重启" })).not.toHaveAttribute("aria-disabled"));
    await userEvent.click(screen.getByRole("button", { name: "重启" }));
    expect(await screen.findByText("重启？")).toBeInTheDocument();
    expect(onRun).not.toHaveBeenCalled();
  });

  it("业务状态不允许（blocked）时即使有权限也不可点，原因写后端给的那条", async () => {
    const onRun = vi.fn();
    await renderWithProviders(<ActionButton op="service.start" blocked="the service is running" onRun={onRun}>启动</ActionButton>, { accessSource: createTestFactSource({ ops: { "service.start": verdict(true, "write", "standard") } }) });
    await waitFor(() => expect(screen.getByRole("button", { name: /启动/ })).toHaveAccessibleDescription("the service is running"));
    await userEvent.click(screen.getByRole("button", { name: /启动/ }));
    expect(onRun).not.toHaveBeenCalled();
  });

  it("只读模式下写操作不可用并给原因", async () => {
    await renderWithProviders(<ActionButton op="service.restart" onRun={() => undefined}>重启</ActionButton>, { accessSource: createTestFactSource({ webReadOnly: true, ops: { "service.restart": verdict(true, "write", "standard") } }) });
    await waitFor(() => expect(screen.getByRole("button", { name: /重启/ })).toHaveAccessibleDescription(/只读模式/));
  });

  it("高危档在 ui.confirm_method = type 时要求输入对象名（不是操作名）", async () => {
    const onRun = vi.fn();
    const settingSource = createTestSettingSource({ values: { "ui.confirm_method": "type" } });
    await renderWithProviders(<ActionButton op="service.uninstall" resource="web" onRun={onRun}>卸载</ActionButton>, { settingSource, accessSource: createTestFactSource({ ops: { "service.uninstall@web": verdict(true, "write", "critical") } }) });
    await waitFor(() => expect(screen.getByRole("button", { name: "卸载" })).not.toHaveAttribute("aria-disabled"));
    await userEvent.click(screen.getByRole("button", { name: "卸载" }));
    const input = await screen.findByLabelText(/输入下面的名字以确认/);
    expect(screen.getByText("web").tagName).toBe("CODE");
    await userEvent.type(input, "service.uninstall{Enter}");
    expect(onRun).not.toHaveBeenCalled();
    await userEvent.clear(input);
    await userEvent.type(input, "web{Enter}");
    expect(onRun).toHaveBeenCalledTimes(1);
  });

  it("没有对象时输入 subject；没有 subject 时输入按钮文字", async () => {
    const onRun = vi.fn();
    const settingSource = createTestSettingSource({ values: { "ui.confirm_method": "type" } });
    await renderWithProviders(
      <>
        <ActionButton op="gateway.apply" onRun={onRun}>应用到网关</ActionButton>
        <ActionButton op="gateway.site.delete" subject="shop" onRun={onRun}>删除</ActionButton>
      </>,
      { settingSource, accessSource: createTestFactSource({ ops: { "gateway.apply": verdict(true, "write", "critical"), "gateway.site.delete": verdict(true, "write", "critical") } }) },
    );
    await waitFor(() => expect(screen.getByRole("button", { name: "删除" })).not.toHaveAttribute("aria-disabled"));
    await userEvent.click(screen.getByRole("button", { name: "删除" }));
    await userEvent.type(await screen.findByLabelText(/输入下面的名字以确认/), "shop{Enter}");
    expect(onRun).toHaveBeenCalledTimes(1);
    await userEvent.click(screen.getByRole("button", { name: "应用到网关" }));
    await userEvent.type(await screen.findByLabelText(/输入下面的名字以确认/), "应用到网关{Enter}");
    expect(onRun).toHaveBeenCalledTimes(2);
  });
});
