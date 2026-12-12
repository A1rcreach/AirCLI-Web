import { X } from "lucide-react";
import { useI18n } from "../i18n/i18n-context";
import { Skeleton } from "../components/base/Skeleton";
import { Panel } from "./Panel";
import { useShell } from "./shell-context";

/** 详情（检查）面板：第一阶段只放占位结构；业务页通过它展示选中项、explain 和审计。 */
export function Inspector() {
  const { t } = useI18n();
  const { setInspectorOpen } = useShell();
  return (
    <Panel
      title={t("shell.inspector.title")}
      className="h-full"
      actions={
        <button type="button" aria-label={t("dialog.close")} onClick={() => setInspectorOpen(false)} className="rounded-sm p-1 text-fg-tertiary hover:bg-hover hover:text-fg">
          <X aria-hidden className="size-4" />
        </button>
      }
    >
      <div className="flex flex-col gap-5 p-4">
        <p className="text-sm text-fg-tertiary">{t("shell.inspector.empty")}</p>
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="flex flex-col gap-2">
            <Skeleton className="h-3 w-1/3" />
            <Skeleton className="h-3 w-full" />
            <Skeleton className="h-3 w-4/5" />
          </div>
        ))}
      </div>
    </Panel>
  );
}
