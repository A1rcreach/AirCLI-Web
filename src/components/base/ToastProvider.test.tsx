import { describe, expect, it } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "../../testing/render-with-providers";
import { findToast, getToast, getToastViewport, queryToast, withinToastViewport } from "../../testing/toast";
import { useToast } from "./toast-context";

const TITLE = "已重放 1 条，跳过 1 条";
const REASON = "跳过原因：delivery is not in dead state";

function Notify() {
  const notify = useToast();
  return (
    <button onClick={() => notify({ title: TITLE, description: REASON, tone: "warning", durationMs: Infinity })}>弹</button>
  );
}

/** Radix 播报节点：视口之外、body 下的隐藏 status span，文本出现前为空壳，出现后以 "Notification " 开头。 */
function announcer(): HTMLElement | null {
  return document.body.querySelector<HTMLElement>(':scope > span[role="status"][aria-live]');
}

async function showToastWithAnnouncer() {
  await renderWithProviders(<Notify />);
  await userEvent.click(screen.getByRole("button", { name: "弹" }));
  await findToast(TITLE);
  // 确定性等到播报文本真正写入（两帧之后），复现高负载下「播报节点先于断言挂出」的时序
  await waitFor(() => expect(announcer()?.textContent).toContain(TITLE));
  const live = announcer();
  if (!live) throw new Error("Radix 播报节点未挂载");
  return live;
}

describe("Toast 无障碍播报与可见 Toast 查询原语", () => {
  it("保留 Radix 屏幕阅读器播报：视口外挂载 role=status / aria-live=assertive 的播报节点", async () => {
    const live = await showToastWithAnnouncer();
    expect(live).toHaveAttribute("aria-live", "assertive");
    expect(live.textContent).toBe(`Notification ${TITLE}${REASON}`);
    expect(getToastViewport()).not.toContainElement(live);
    expect(getToastViewport()).toHaveAttribute("aria-label", "Notifications (F8)");
  });

  it("播报节点已挂载时，视口内原语仍只命中可见 Toast，而全局正则查询会撞上双节点", async () => {
    const live = await showToastWithAnnouncer();

    // 复现根因：全局正则查询同时命中可见描述与播报节点
    expect(() => screen.getByText(/delivery is not in dead state/)).toThrow(/Found multiple elements/);
    expect(screen.getAllByText(/delivery is not in dead state/)).toContain(live);

    expect(await findToast(/delivery is not in dead state/)).toHaveTextContent(REASON);
    expect(getToast(TITLE)).toBeInTheDocument();
    expect(getToast(/delivery is not in dead state/)).not.toBe(live);
    expect(queryToast(/delivery is not in dead state/)).toBe(getToast(/delivery is not in dead state/));
    expect(withinToastViewport().getAllByRole("listitem")).toHaveLength(1);
  });

  it("可见 Toast 关闭后 queryToast 返回 null，不受播报节点残留影响", async () => {
    await showToastWithAnnouncer();
    await userEvent.click(withinToastViewport().getByRole("button", { name: "关闭通知" }));
    await waitFor(() => expect(queryToast(TITLE)).toBeNull());
    expect(queryToast(/delivery is not in dead state/)).toBeNull();
  });
});
