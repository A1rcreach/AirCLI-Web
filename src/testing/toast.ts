import { screen, within } from "@testing-library/react";
import type { Matcher } from "@testing-library/react";

/**
 * 可见 Toast 的语义边界：Radix Toast 视口外层是 `role="region"`，默认 `aria-label="Notifications (F8)"`
 * （`ToastProvider` 未改写 label）。Radix 为屏幕阅读器异步挂载的播报节点
 * `<span role="status" aria-live="assertive">Notification …</span>` 经 Portal 挂在视口之外（document.body 下），
 * 两帧后出现、约 1 秒后移除，文本为 "Notification " 加 Toast 全文。
 * 因此全局 `getByText` / `findByText` 一旦用正则或子串匹配 Toast 文案，就会在播报节点存在的窗口内命中两个节点；
 * 限定在视口 region 内查询只看得到用户可见的 Toast，且不触碰生产无障碍结构。
 */
const TOAST_VIEWPORT = { name: /^Notifications \(/ } as const;

/** 取 Toast 视口 region（即使当前没有 Toast 也始终挂载）。 */
export function getToastViewport(): HTMLElement {
  return screen.getByRole("region", TOAST_VIEWPORT);
}

/** 在 Toast 视口内查询：`withinToastViewport().getAllByRole("listitem")` 可数出当前可见 Toast。 */
export function withinToastViewport() {
  return within(getToastViewport());
}

/** 同步断言某条可见 Toast 已出现。 */
export function getToast(text: Matcher): HTMLElement {
  return withinToastViewport().getByText(text);
}

/** 等待某条可见 Toast 出现（视口本身始终存在，等待的是其中的文案）。 */
export async function findToast(text: Matcher): Promise<HTMLElement> {
  const viewport = await screen.findByRole("region", TOAST_VIEWPORT);
  return within(viewport).findByText(text);
}

/** 查询某条可见 Toast，不存在时返回 null（用于断言消失）；多条命中仍按 Testing Library 规则抛错。 */
export function queryToast(text: Matcher): HTMLElement | null {
  const viewport = screen.queryByRole("region", TOAST_VIEWPORT);
  return viewport ? within(viewport).queryByText(text) : null;
}
