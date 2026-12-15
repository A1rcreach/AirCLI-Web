import { createContext, useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { Sparkles } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import { useAccessState, useAvailability } from "../../access";
import { ActionButton } from "../../components/composite/ActionButton";
import { AppLink } from "../../routing";
import { FactoryNoticeStore, type FactorySource } from "./factory";

const Ctx = createContext<FactoryNoticeStore | null>(null);

/** 只在有 policy.factory.show 权限时拉取；无权的人没有这条提示（不是隐藏控件，而是没有数据）。 */
export function FactoryNoticeProvider({ source, children }: { source: FactorySource; children: ReactNode }) {
  const [store] = useState(() => new FactoryNoticeStore(source));
  const can = useAvailability("policy.factory.show").state === "available";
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

function useFactoryNotice() {
  const store = useContext(Ctx);
  if (!store) throw new Error("必须在 FactoryNoticeProvider 内使用");
  return { store, pending: useSyncExternalStore(store.subscribe, store.get) };
}

/** 两处共用的提示卡：placement 只影响措辞与链接，状态与操作完全相同。 */
export function FactoryNotice({ placement }: { placement: "roles" | "inbox" }) {
  const { t } = useI18n();
  const { store, pending } = useFactoryNotice();
  if (!pending) return null;
  return (
    <section aria-label={t("factory.title")} className="material-glass mb-5 flex items-start gap-3 rounded-lg p-4">
      <Sparkles aria-hidden className="mt-0.5 size-4 shrink-0 text-accent-fg" />
      <div className="min-w-0 flex-1">
        <p className="type-label text-fg">{t("factory.title")}</p>
        <p className="mt-1 text-sm text-fg-secondary">{t("factory.body", { role: pending.role, version: pending.currentVersion })}</p>
        <p className="mt-1 break-words font-mono text-[11px] text-fg-secondary">
          {t("factory.added")} {pending.added.length ? pending.added.join(", ") : t("factory.none")}
        </p>
        <p className="break-words font-mono text-[11px] text-fg-secondary">
          {t("factory.dropped")} {pending.dropped.length ? pending.dropped.join(", ") : t("factory.none")}
        </p>
        <p className="mt-1 font-mono text-[11px] text-fg-tertiary">{pending.digest.slice(0, 12)}</p>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {placement === "inbox" ? (
          <AppLink to="/identity/roles/$role" params={{ role: pending.role }} search={{ diff: "factory" }} className="text-sm text-accent-fg underline-offset-4 hover:underline">
            {t("factory.review")}
          </AppLink>
        ) : null}
        <ActionButton op="policy.factory.dismiss" variant="ghost" onRun={() => void store.dismiss()}>
          {t("factory.dismiss")}
        </ActionButton>
      </div>
    </section>
  );
}
