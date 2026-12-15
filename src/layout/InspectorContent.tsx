import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useShell } from "./shell-context";

/**
 * 把详情放进外框右侧的详情面板（pages.md：详情子路由默认进详情面板）。挂载时打开面板，卸载时清掉内容并关上。
 * onClose：面板的关闭按钮做什么（详情子路由一般回到列表地址）。标题是纯文本，变化时才更新面板头部。
 */
export function InspectorContent({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const { inspectorHost, setInspectorOpen, setInspectorMeta } = useShell();
  const close = useRef(onClose);
  useLayoutEffect(() => {
    close.current = onClose;
  });
  useEffect(() => {
    setInspectorMeta({ title, onClose: () => close.current() });
  }, [title, setInspectorMeta]);
  useEffect(() => {
    setInspectorOpen(true);
    return () => {
      setInspectorMeta(null);
      setInspectorOpen(false);
    };
  }, [setInspectorOpen, setInspectorMeta]);
  return inspectorHost ? createPortal(<div className="flex flex-col gap-5 p-4">{children}</div>, inspectorHost) : null;
}
