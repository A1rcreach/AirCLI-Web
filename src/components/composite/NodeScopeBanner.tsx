import { Globe, Undo2 } from "lucide-react";
import { useNodeScope } from "../../node-scope";
import { useI18n } from "../../i18n/i18n-context";
import { useNavigation } from "../../routing";
import { Button } from "../base/Button";

/**
 * 宿主机域远端节点上下文横幅：
 * 当用户在远端 Spoke 主机路由下时，在页面顶部给予清晰提示，
 * 并通过真实路由导航切回本地概览，确保 URL 与数据作用域始终一致。
 */
export function NodeScopeBanner() {
  const { t } = useI18n();
  const { nodeId, label, isRemote } = useNodeScope();
  const { navigatePath } = useNavigation();

  if (!isRemote) return null;

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-accent/35 bg-accent-soft/45 px-3.5 py-2 text-xs text-fg shadow-[inset_0_1px_0_rgb(255_255_255/0.06)]">
      <div className="flex items-center gap-2">
        <Globe aria-hidden className="size-3.5 shrink-0 text-accent-fg" />
        <span>
          {t("shell.host.remoteBanner", { host: label || nodeId || "" })}
        </span>
      </div>
      <Button
        size="sm"
        variant="ghost"
        icon={<Undo2 aria-hidden className="size-3.5" />}
        onClick={() => navigatePath("/overview")}
      >
        {t("shell.host.backToLocal")}
      </Button>
    </div>
  );
}
