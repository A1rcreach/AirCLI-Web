import { describe, expect, it } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "../../testing/render-with-providers";
import { createTestFactSource, verdict } from "../../access/testing";
import { NotificationBell } from "./NotificationBell";
import { NotificationsPage } from "./NotificationsPage";
import { createTestNotificationSource, notification } from "./testing";

const ops = { "notify.list": verdict(true), "notify.read": verdict(true, "write"), "notify.read_all": verdict(true, "write") };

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

  it("无 notify.list 权限时铃铛仍显示、aria-disabled 并给原因", async () => {
    await renderWithProviders(<NotificationBell />, { accessSource: createTestFactSource({ ops: { "notify.list": verdict(false, "read", "none", "no-role") } }) });
    await waitFor(() => expect(screen.getByRole("button", { name: "通知" })).toHaveAttribute("aria-disabled", "true"));
    expect(screen.getByRole("button", { name: "通知" })).toHaveAccessibleDescription("你的角色都没有这项权限。");
  });
});
