import { createContext, useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { Sparkles } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import { useAccessState, useAvailability } from "../../access";
import { ActionButton } from "../../components/composite/ActionButton";
import { AppLink } from "../../navigation";
import { TemplateNoticeStore, type TemplateSource } from "./template";

const Ctx = createContext<TemplateNoticeStore | null>(null);

/** 只在有 access.template.show 权限时拉取；无权的人没有这条提示（不是隐藏控件，而是没有数据）。 */
export function TemplateNoticeProvider({ source, children }: { source: TemplateSource; children: ReactNode }) {
  const [store] = useState(() => new TemplateNoticeStore(source));
  const can = useAvailability("access.template.show").state === "available";
  const revision = useAccessState().snapshot?.revision;
  useEffect(() => {
    if (!can) return;
    void store.refresh();
    const onFocus = () => void store.refresh();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [store, can, revision]);
  return <Ctx.Provider value={store}>{children}</Ctx.Provider>;
}

function useTemplateNotice() {
  const store = useContext(Ctx);
  if (!store) throw new Error("必须在 TemplateNoticeProvider 内使用");
  return { store, pending: useSyncExternalStore(store.subscribe, store.get) };
}

/** 两处共用的提示卡：placement 只影响措辞与链接，状态与操作完全相同。 */
export function TemplateNotice({ placement }: { placement: "roles" | "inbox" }) {
  const { t } = useI18n();
  const { store, pending } = useTemplateNotice();
  if (!pending) return null;
  return (
    <section aria-label={t("template.title")} data-surface="panel" data-panel-tone="glass" className="mb-5 flex items-start gap-3 rounded-lg p-4">
      <Sparkles aria-hidden className="mt-0.5 size-4 shrink-0 text-accent-fg" />
      <div className="min-w-0 flex-1">
        <p className="type-label text-fg">{t("template.title")}</p>
        <p className="mt-1 text-sm text-fg-secondary">{t("template.body", { role: pending.role, version: pending.currentVersion })}</p>
        <p className="mt-1 break-words font-mono text-2xs text-fg-secondary">
          {t("template.added")} {pending.added.length ? pending.added.join(", ") : t("template.none")}
        </p>
        <p className="break-words font-mono text-2xs text-fg-secondary">
          {t("template.dropped")} {pending.dropped.length ? pending.dropped.join(", ") : t("template.none")}
        </p>
        <p className="mt-1 font-mono text-2xs text-fg-tertiary">{pending.digest.slice(0, 12)}</p>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {placement === "inbox" ? (
          <AppLink to="/governance/identity/roles/$role" params={{ role: pending.role }} search={{ diff: "template" }} className="text-sm text-accent-fg underline-offset-4 hover:underline">
            {t("template.review")}
          </AppLink>
        ) : null}
        <ActionButton op="access.template.dismiss" variant="ghost" onRun={() => void store.dismiss()}>
          {t("template.dismiss")}
        </ActionButton>
      </div>
    </section>
  );
}
