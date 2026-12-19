import { describe, expect, it } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "../testing/render-with-providers";
import { createTestFactSource, verdict } from "./testing";
import { renderBackendText } from "../i18n/backend-text";
import { SettingsPanel } from "../settings/SettingsPanel";

describe("AccessFieldset 与 ExplainCard", () => {
  it("无 setting.system.set 时系统设置组仍显示、写明原因、控件 aria-disabled；“为什么？”展开服务端说明", async () => {
    const accessSource = createTestFactSource({ ops: { "setting.system.set": verdict(false, "write", "critical", "admin-required") } });
    await renderWithProviders(<SettingsPanel category="plugins" scope="system" />, { route: "/governance/settings/plugins?scope=system", accessSource });
    const note = await screen.findByRole("note");
    expect(note).toHaveTextContent(renderBackendText("zh-CN", { key: "reason.admin-required" }));
    const sw = screen.getAllByRole("switch")[0] as HTMLElement;
    expect(sw).toHaveAttribute("aria-disabled", "true");
    expect(sw).not.toBeDisabled();
    await userEvent.click(within(note).getByRole("button", { name: "为什么？" }));
    const card = await screen.findByRole("region", { name: "服务端说明" });
    await waitFor(() => expect(card).toHaveTextContent("explained setting.system.set"));
    expect(card).toHaveTextContent("拒绝");
  });

  it("有权限时没有原因条，控件可用", async () => {
    const accessSource = createTestFactSource({ ops: { "setting.system.set": verdict(true, "write", "critical") } });
    await renderWithProviders(<SettingsPanel category="plugins" scope="system" />, { route: "/governance/settings/plugins?scope=system", accessSource });
    await waitFor(() => expect(screen.getAllByRole("switch")[0]).not.toHaveAttribute("aria-disabled"));
    expect(screen.queryByRole("note")).toBeNull();
  });
});
