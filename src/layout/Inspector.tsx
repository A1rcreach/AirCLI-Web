import { useCallback, useRef } from "react";
import { X } from "lucide-react";
import { useI18n } from "../i18n/i18n-context";
import { Panel } from "./Panel";
import { useShell } from "./shell-context";

/**
 * 详情（检查）面板：页面经 InspectorContent 把选中项的只读详情放进来；没有内容时给一句说明。
 * 架构边界：宽屏（≥1280px）停靠态仅用于只读 Master-Detail 详情浏览，新增/编辑表单一律走 Dialog / Drawer / InlineExpand / PageScaffold。
 */
export function Inspector() {
  const { t } = useI18n();
  const { setInspectorOpen, setInspectorHost, inspectorMeta } = useShell();
  const ownedHostRef = useRef<HTMLDivElement | null>(null);

  // 跨 1280px 断点切换时，旧浮层退场卸载的 null 清理不得覆盖新停靠实例刚注册的挂载点
  const bindHost = useCallback(
    (el: HTMLDivElement | null) => {
      if (el) {
        ownedHostRef.current = el;
        setInspectorHost(el);
      } else if (ownedHostRef.current) {
        const prev = ownedHostRef.current;
        ownedHostRef.current = null;
        setInspectorHost((current) => (current === prev ? null : current));
      }
    },
    [setInspectorHost],
  );

  return (
    <Panel
      title={inspectorMeta?.title ?? t("shell.inspector.title")}
      label={t("shell.inspector.title")}
      className="h-full min-h-0 flex-1"
      actions={
        <button type="button" aria-label={t("dialog.close")} data-sound="close" onClick={() => (inspectorMeta ? inspectorMeta.onClose() : setInspectorOpen(false))} className="-mr-1.5 grid size-9 place-items-center rounded-md text-fg-tertiary hover:bg-hover hover:text-fg narrow:mr-0 narrow:size-7 narrow:rounded-sm">
          <X aria-hidden className="size-4" />
        </button>
      }
    >
      {inspectorMeta ? null : <p className="p-4 text-sm text-fg-tertiary">{t("shell.inspector.empty")}</p>}
      <div ref={bindHost} />
    </Panel>
  );
}
