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
      className="h-full min-h-0 flex-1"
      actions={
        <button type="button" aria-label={t("dialog.close")} data-sound="close" onClick={() => (inspectorMeta ? inspectorMeta.onClose() : setInspectorOpen(false))} className="-mr-1.5 grid size-9 place-items-center rounded-md text-fg-tertiary hover:bg-hover hover:text-fg narrow:mr-0 narrow:size-7 narrow:rounded-sm">
          <X aria-hidden className="size-4" />
        </button>
      }
    >
      {inspectorMeta ? null : <p className="p-4 text-sm text-fg-tertiary">{t("shell.inspector.empty")}</p>}
      <div ref={setInspectorHost} />
    </Panel>
  );
}
