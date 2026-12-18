import { Globe, Undo2 } from "lucide-react";
import { useNodeScope } from "../../node-scope";
import { useI18n } from "../../i18n/i18n-context";
import { Button } from "../base/Button";

/**
 * 宿主机域远端节点上下文横幅：
 * 当用户在全局节点切换器中选择了远端 Spoke 时，在服务 / 运行时 / 发现页面顶部给予清晰提示，
 * 避免误操作远端主机，同时支持一键切回本机。
 */
export function NodeScopeBanner() {
  const { t } = useI18n();
  const { nodeId, label, isRemote, resetNode } = useNodeScope();

  if (!isRemote) return null;

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-accent/35 bg-accent-soft/45 px-3.5 py-2 text-xs text-fg shadow-[inset_0_1px_0_rgb(255_255_255/0.06)]">
      <div className="flex items-center gap-2">
        <Globe aria-hidden className="size-3.5 shrink-0 text-accent-fg" />
        <span>
          {t("shell.node.remoteBanner", { node: label || nodeId || "" })}
        </span>
      </div>
      <Button size="sm" variant="ghost" icon={<Undo2 aria-hidden className="size-3.5" />} onClick={resetNode}>
        {t("shell.node.backToLocal")}
      </Button>
    </div>
  );
}
