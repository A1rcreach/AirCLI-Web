import { describe, expect, it } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "../../testing/render-with-providers";
import { createTestFactSource, verdict } from "../../access/testing";
import { NotificationBell } from "./NotificationBell";
import { NotificationsPage } from "./NotificationsPage";
import { createTestNotificationSource, notification } from "./testing";
import { renderBackendText } from "../../i18n/backend-text";

const ops = { "notify.list": verdict(true), "notify.read": verdict(true, "self_service"), "notify.read_all": verdict(true, "self_service") };

describe("通知入口与收件箱共用一份状态", () => {
  it("铃铛显示未读数；在页面上全部标为已读后铃铛同步清零", async () => {
    const notificationSource = createTestNotificationSource([notification(1), notification(2), notification(3, { read: true })]);
    await renderWithProviders(
      <>
        <NotificationBell />
        <NotificationsPage />
      </>,
      { accessSource: createTestFactSource({ ops }), notificationSource },
    );
    await waitFor(() => expect(screen.getByRole("button", { name: "通知（2 条未读）" })).toBeInTheDocument());
    await userEvent.click(screen.getByRole("button", { name: "全部标为已读" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "通知" })).toBeInTheDocument());
    expect(notificationSource.items().every((n) => n.read)).toBe(true);
  });

  it("网关升级成功是一条 info 通知（同类合并累计次数）：标题、正文按契约文案键渲染，主题显示大类名、悬停看原文", async () => {
    const upgraded = notification(7, { topic: "gateway.upgraded", severity: "info", subject: "gateway", title: { key: "notify.gateway.upgraded.title" }, body: { key: "notify.gateway.upgraded.body", args: { generation: "4", pid: "5120", old: "3" } }, count: 2 });
    await renderWithProviders(<NotificationsPage />, { accessSource: createTestFactSource({ ops }), notificationSource: createTestNotificationSource([upgraded]) });
    expect(await screen.findByText("网关已升级")).toBeInTheDocument();
    expect(screen.getByText("×2")).toBeInTheDocument();
    expect(screen.getByText("网关")).toHaveAttribute("title", "gateway.upgraded");
    expect(screen.getByText("替换后的网关程序已接管：第 4 代（pid 5120）取代第 3 代提供服务。")).toBeInTheDocument();
  });

  it("不认识的主题大类显示主题原文", async () => {
    const n = notification(8, { topic: "replay", title: { key: "notify.cert.expiring.title", args: { name: "api", not_after: "2026-12-20T00:00:00Z" } } });
    await renderWithProviders(<NotificationsPage />, { accessSource: createTestFactSource({ ops }), notificationSource: createTestNotificationSource([n]) });
    // 到期时间按用户的时间偏好显示（不是后端的 RFC3339 原文）
    expect(await screen.findByText(renderBackendText("zh-CN", n.title))).toBeInTheDocument();
    expect(screen.queryByText(/2026-12-20T00:00:00Z/)).toBeNull();
    expect(screen.getByText("replay")).toBeInTheDocument();
  });

  it("无 notify.list 权限时铃铛仍显示、aria-disabled 并给原因", async () => {
    await renderWithProviders(<NotificationBell />, { accessSource: createTestFactSource({ ops: { "notify.list": verdict(false, "read", "none", "no-role") } }) });
    await waitFor(() => expect(screen.getByRole("button", { name: "通知" })).toHaveAttribute("aria-disabled", "true"));
    expect(screen.getByRole("button", { name: "通知" })).toHaveAccessibleDescription(renderBackendText("zh-CN", { key: "reason.no-role" }));
  });

  it("展示 critical 严重级别徽标、来源 nodeId 与通知外送主题大类", async () => {
    const source = createTestNotificationSource([
      {
        id: 99,
        nodeId: "edge-tokyo-01",
        topic: "notify.spoke.overflow",
        severity: "critical",
        subject: "edge-tokyo-01",
        title: { key: "notify.spoke.overflow.title", args: {} },
        body: { key: "notify.spoke.overflow.body", args: {} },
        count: 1,
        lastAt: 1700000000,
        read: false,
      },
    ]);
    await renderWithProviders(<NotificationsPage />, { notificationSource: source });
    expect(await screen.findByText("严重")).toBeInTheDocument();
    expect(screen.getAllByText("edge-tokyo-01").length).toBeGreaterThan(0);
    expect(screen.getByText("通知外送")).toBeInTheDocument();
  });
  it("支持点击打开详情抽屉及 J/K/Enter/M/Escape 键盘巡检", async () => {
    const source = createTestNotificationSource([
      notification(10, { read: false }),
      notification(11, { read: false }),
    ]);
    await renderWithProviders(<NotificationsPage />, {
      accessSource: createTestFactSource({ ops }),
      notificationSource: source,
    });
    await waitFor(() => expect(document.querySelectorAll("[data-queue-row]").length).toBe(2));

    await userEvent.keyboard("j");
    await userEvent.keyboard("{Enter}");
    const drawer = await screen.findByRole("dialog");
    expect(drawer).toBeInTheDocument();
    expect(drawer.textContent).toContain("1 / 2");

    await userEvent.keyboard("m");
    await waitFor(() => expect(source.items().find((n) => n.id === 10)?.read).toBe(true));

    await userEvent.keyboard("j");
    await waitFor(() => expect(screen.getByRole("dialog").textContent).toContain("2 / 2"));

    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")?.getAttribute("data-state")).not.toBe("open"), { timeout: 3000 });
  });
});
