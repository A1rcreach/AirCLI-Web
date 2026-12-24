import { describe, expect, it } from "vitest";
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "../../testing/render-with-providers";
import { createTestFactSource, verdict } from "../../access/testing";
import { createTestSettingSource } from "../../settings/testing";
import { createNodeScopeStore } from "../../node-scope";
import { lazyServicesSource } from "../../app/lazy-source";
import { servicePanels } from "./ext";
import { TerminalPanel } from "./TerminalPanel";
import { containerService, createTestServicesSource } from "./testing";
import type { ServicesSource, TerminalEvents, TerminalSession } from "./source";

const ADMIN = { "service.ext.docker.exec": verdict(true, "write", "critical") };

describe("容器终端：作用域切换时的会话生命周期", () => {
  it("连接中（底层实现尚未加载）切节点：立即回到未连接、旧屏幕输出清空，并能在新节点重新连接", async () => {
    const nodeScope = createNodeScopeStore(undefined);
    nodeScope.set({ nodeId: "node-a", label: "node-a" });
    const inner = createTestServicesSource({ services: [containerService()] });
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const opened: string[] = [];
    const lateEvents: TerminalEvents[] = [];
    const servicesSource = lazyServicesSource(
      () => nodeScope.get().nodeId,
      async () => {
        await gate;
        return (pinned) => ({
          ...inner,
          terminal(params, events) {
            opened.push(pinned ?? "local");
            lateEvents.push(events);
            return inner.terminal(params, events);
          },
        });
      },
    );
    const service = containerService();
    const panel = servicePanels(service).find((p) => p.kind === "terminal");
    if (!panel) throw new Error("no terminal panel");
    await renderWithProviders(<TerminalPanel service={service} panel={panel} />, {
      servicesSource,
      nodeScope,
      accessSource: createTestFactSource({ ops: ADMIN }),
      settingSource: createTestSettingSource({ values: { "ui.confirm_method": "type" } }),
    });
    const term = await screen.findByRole("figure", { name: "终端" });
    const connect = () => screen.getByRole("button", { name: /^(连接|重新连接)/ });
    await waitFor(() => expect(connect().getAttribute("aria-disabled")).toBeNull());
    await userEvent.click(connect());
    await userEvent.type(await screen.findByLabelText(/输入下面的名字以确认/), "grafana{Enter}");
    await waitFor(() => expect(term.textContent).toContain("连接中"));
    // 底层实现仍未加载：连接按钮已变成“断开”
    expect(screen.getByRole("button", { name: /^断开$/ })).toBeTruthy();

    await act(async () => {
      nodeScope.set({ nodeId: "node-b", label: "node-b" });
    });
    await waitFor(() => expect(term.textContent).toContain("未连接"));
    expect(term.textContent).not.toContain("连接中");
    expect(term.textContent).toContain("按住“连接”在容器里打开 /bin/sh。");
    expect(screen.queryByRole("button", { name: /^断开$/ })).toBeNull();

    // 放行加载：旧会话已关闭，不会再打开；新节点可重新连接
    release();
    await waitFor(() => expect(connect().getAttribute("aria-disabled")).toBeNull());
    await userEvent.click(connect());
    await userEvent.type(await screen.findByLabelText(/输入下面的名字以确认/), "grafana{Enter}");
    await waitFor(() => expect(term.textContent).toContain("已连接"));
    expect(opened).toEqual(["node-b"]);
    expect(inner.calls.filter((c) => c.startsWith("terminal"))).toHaveLength(1);
    expect(within(term).getByRole("textbox", { name: "终端" })).toBeTruthy();
  });

  it("已连接并有输出后切节点：旧屏幕清空；旧会话迟到的输出与结束回调不写入新作用域", async () => {
    const nodeScope = createNodeScopeStore(undefined);
    nodeScope.set({ nodeId: "node-a", label: "node-a" });
    const captured: TerminalEvents[] = [];
    const inner = createTestServicesSource({ services: [containerService()] });
    const servicesSource: ServicesSource = {
      ...inner,
      terminal(params, events): TerminalSession {
        captured.push(events);
        return inner.terminal(params, events);
      },
    };
    const service = containerService();
    const panel = servicePanels(service).find((p) => p.kind === "terminal");
    if (!panel) throw new Error("no terminal panel");
    await renderWithProviders(<TerminalPanel service={service} panel={panel} />, {
      servicesSource,
      nodeScope,
      accessSource: createTestFactSource({ ops: ADMIN }),
      settingSource: createTestSettingSource({ values: { "ui.confirm_method": "type" } }),
    });
    const term = await screen.findByRole("figure", { name: "终端" });
    await waitFor(() => expect(screen.getByRole("button", { name: /^连接/ }).getAttribute("aria-disabled")).toBeNull());
    await userEvent.click(screen.getByRole("button", { name: /^连接/ }));
    await userEvent.type(await screen.findByLabelText(/输入下面的名字以确认/), "grafana{Enter}");
    await waitFor(() => expect(term.textContent).toContain("已连接"));
    await waitFor(() => expect(term.textContent).toContain("/ #"));

    await act(async () => {
      nodeScope.set({ nodeId: "node-b", label: "node-b" });
    });
    await waitFor(() => expect(term.textContent).toContain("未连接"));
    expect(term.textContent).not.toContain("/ #");
    expect(inner.calls).toContain("close");

    const old = captured[0];
    if (!old) throw new Error("no session");
    await act(async () => {
      old.onOutput(new TextEncoder().encode("LATE-OUTPUT-FROM-OLD-NODE"));
      old.onStart("deadbeefdeadbeef");
      old.onEnd({ kind: "closed", code: 1006, reason: null });
    });
    expect(term.textContent).not.toContain("LATE-OUTPUT-FROM-OLD-NODE");
    expect(term.textContent).not.toContain("deadbeef");
    expect(term.textContent).toContain("未连接");
    expect(term.textContent).not.toContain("已结束");
  });
});
