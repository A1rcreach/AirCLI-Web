import { X } from "lucide-react";
import { useI18n } from "../i18n/i18n-context";
import { Panel } from "./Panel";
import { useShell } from "./shell-context";

/** 详情（检查）面板：页面经 InspectorContent 把选中项的详情放进来；没有内容时给一句说明。 */
export function Inspector() {
  const { t } = useI18n();
  const { setInspectorOpen, setInspectorHost, inspectorMeta } = useShell();
  return (
    <Panel
      title={inspectorMeta?.title ?? t("shell.inspector.title")}
      label={t("shell.inspector.title")}
      className="h-full"
      actions={
        <button type="button" aria-label={t("dialog.close")} onClick={() => (inspectorMeta ? inspectorMeta.onClose() : setInspectorOpen(false))} className="rounded-sm p-1 text-fg-tertiary hover:bg-hover hover:text-fg">
          <X aria-hidden className="size-4" />
        </button>
      }
    >
      {inspectorMeta ? null : <p className="p-4 text-sm text-fg-tertiary">{t("shell.inspector.empty")}</p>}
      <div ref={setInspectorHost} />
    </Panel>
  );
}
