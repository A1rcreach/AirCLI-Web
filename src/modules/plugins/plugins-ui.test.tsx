import { describe, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { renderWithProviders } from "../../testing/render-with-providers";
import { createTestSettingSource } from "../../settings/testing";
import { PluginFrame } from "./PluginFrame";
import { PluginPermissionDialog } from "./PluginPermissionDialog";
import { createTestPluginSource } from "./testing";
import { parsePluginsSearch } from "./search";

const plugins = await createTestPluginSource().list();
const board = plugins[0];
const runbook = plugins[1];
if (!board?.pending || !runbook) throw new Error("test source changed");
const pending = board.pending;

describe("PluginFrame", () => {
  it("停用时显示原因、不渲染 iframe", async () => {
    const { container } = await renderWithProviders(<PluginFrame plugin={runbook} />);
    expect(await screen.findByRole("status")).toHaveTextContent("plugin.rules");
    expect(container.querySelector("iframe")).toBeNull();
  });
  it("sandbox 只来自有效权限，全局禁止的类别不出现", async () => {
    const { container } = await renderWithProviders(<PluginFrame plugin={board} />);
    await waitFor(() => expect(container.querySelector("iframe")?.getAttribute("sandbox")).toBe("allow-scripts allow-forms"));
    const off = await renderWithProviders(<PluginFrame plugin={board} />, { settingSource: createTestSettingSource({ systemValues: { "plugin.allow_forms": false } }) });
    await waitFor(() => expect(off.container.querySelectorAll("iframe")[0]?.getAttribute("sandbox")).toBe("allow-scripts"));
    const csp = off.container.querySelector("iframe")?.getAttribute("csp") ?? "";
    expect(csp).toContain("default-src 'none'");
  });
});

describe("PluginPermissionDialog", () => {
  it("新增项没有默认选择，全部决定前不能提交；只拒绝时点击提交", async () => {
    const onSubmit = vi.fn();
    await renderWithProviders(<PluginPermissionDialog open onOpenChange={() => undefined} current={board.manifest} records={board.records} next={pending} newSigner onSubmit={onSubmit} />);
    expect(await screen.findByRole("alert")).toHaveTextContent(pending.signer);
    const radios = screen.getAllByRole("radio");
    expect(radios.every((r) => r.getAttribute("aria-checked") === "false")).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: /确认决定/ }));
    expect(onSubmit).not.toHaveBeenCalled();
    for (const r of screen.getAllByRole("radio", { name: "拒绝" })) fireEvent.click(r);
    fireEvent.click(screen.getByRole("button", { name: /确认决定/ }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit.mock.calls[0]?.[0].every((d: { decision: string }) => d.decision === "denied")).toBe(true);
  });
  it("全局禁止的项不可批准", async () => {
    await renderWithProviders(<PluginPermissionDialog open onOpenChange={() => undefined} current={board.manifest} records={board.records} next={pending} newSigner={false} onSubmit={() => undefined} />, {
      settingSource: createTestSettingSource({ systemValues: { "plugin.allow_popups": false } }),
    });
    expect(await screen.findByText(/plugin.allow_popups/)).toBeInTheDocument();
    expect(screen.queryByRole("radiogroup", { name: "sandbox.popups" })).toBeNull();
  });
});

describe("parsePluginsSearch", () => {
  it("非法 tab 丢弃", () => {
    expect(parsePluginsSearch({ plugin: "x", tab: "nope" })).toEqual({ plugin: "x" });
  });
});
