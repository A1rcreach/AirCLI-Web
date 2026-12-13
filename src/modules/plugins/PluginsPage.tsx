import { useCallback, useEffect, useState } from "react";
import { clsx } from "clsx";
import { Puzzle } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import { AppLink } from "../../routing";
import { ScrollRegion } from "../../layout/ScrollRegion";
import { Badge } from "../../components/base/Badge";
import { Button } from "../../components/base/Button";
import { useToast } from "../../components/base/toast-context";
import type { PluginState } from "./model";
import { PluginFrame } from "./PluginFrame";
import { PluginPermissionDialog } from "./PluginPermissionDialog";
import { declaredItems, effectivePermissions, globallyBlocked, itemKey } from "./permissions";
import { GLOBAL_KEY, useGlobalAllow } from "./global-allow";
import type { PluginsSearch, PluginTab } from "./search";
import type { PluginSource } from "./source";

/** 插件管理（宿主侧）：左列表、右详情（?plugin=&tab=，不新增路由）；升级与首装走同一个权限差异对话框。 */
export function PluginsPage({ source, search }: { source: PluginSource; search: PluginsSearch }) {
  const { t } = useI18n();
  const toast = useToast();
  const [plugins, setPlugins] = useState<readonly PluginState[]>([]);
  const [signers, setSigners] = useState<readonly string[]>([]);
  const [reviewing, setReviewing] = useState(false);
  const reload = useCallback(() => {
    void source.list().then((list) => {
      setPlugins(list);
      // 首装时绑定签名者：已装（非首装待批准）插件的签名者即已知签名者
      setSigners([...new Set(list.filter((p) => p.disabledReason !== "pending-first-install").map((p) => p.manifest.signer))]);
    });
  }, [source]);
  useEffect(reload, [reload]);
  const selected = plugins.find((p) => p.manifest.id === search.plugin) ?? plugins[0];
  const tab: PluginTab = search.tab ?? "permissions";

  return (
    <div className="flex min-h-0 flex-1">
      <section aria-label={t("plugins.list")} className="flex w-80 shrink-0 flex-col border-r border-line-subtle">
        <ScrollRegion label={t("plugins.list")} restorationId="plugins.list" className="p-3">
          {plugins.length === 0 ? <p className="p-4 text-sm text-fg-tertiary">{t("plugins.empty")}</p> : null}
          <ul className="flex flex-col gap-1">
            {plugins.map((p) => {
              const active = p === selected;
              return (
                <li key={p.manifest.id}>
                  <AppLink to="/plugins" search={{ plugin: p.manifest.id, tab }} exact
                    className={clsx("flex flex-col gap-1 rounded-md border px-3 py-2.5 transition-colors", active ? "border-accent/50 bg-accent-tint" : "border-transparent hover:bg-hover")}>
                    <span className="flex items-center gap-2 text-sm font-medium text-fg">
                      <Puzzle aria-hidden className="size-4 text-accent-fg" />
                      {p.manifest.name}
                      <span className="font-mono text-[11px] text-fg-tertiary">{p.manifest.version}</span>
                    </span>
                    <span className="flex flex-wrap items-center gap-1.5">
                      <Badge tone={p.state === "enabled" ? "success" : "warning"} dot>{t(`plugins.state.${p.state}`)}</Badge>
                      {p.pending ? <Badge tone="accent">{t("plugins.pending")}</Badge> : null}
                    </span>
                    {p.state === "disabled" && p.disabledReason ? <span className="text-xs text-fg-tertiary">{t(`plugins.disabled.${p.disabledReason}`)}</span> : null}
                  </AppLink>
                </li>
              );
            })}
          </ul>
        </ScrollRegion>
      </section>
      {selected ? (
        <ScrollRegion label={selected.manifest.name} id="main-scroll" restorationId="plugins.detail">
          <div className="mx-auto flex w-full max-w-4xl flex-col gap-5 px-8 pb-16 pt-8">
            <header className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="type-overline mb-2">{selected.manifest.id}</p>
                <h1 className="type-headline text-fg">{selected.manifest.name}</h1>
                <p className="mt-1 font-mono text-xs text-fg-tertiary">{t("plugins.signer")} {selected.manifest.signer}</p>
              </div>
              {selected.pending ? <Button variant="primary" onClick={() => setReviewing(true)}>{t("plugins.review", { version: selected.pending.version })}</Button> : null}
            </header>
            <nav className="flex gap-1 border-b border-line-subtle">
              {(["permissions", "versions", "history"] as const).map((k) => (
                <AppLink key={k} to="/plugins" search={{ plugin: selected.manifest.id, tab: k }} exact aria-current={k === tab ? "page" : undefined}
                  className={clsx("-mb-px border-b-2 px-3 py-2 text-sm", k === tab ? "border-accent text-fg" : "border-transparent text-fg-tertiary hover:text-fg")}>
                  {t(`plugins.tab.${k}`)}
                </AppLink>
              ))}
            </nav>
            {tab === "permissions" ? <PermissionsTab plugin={selected} /> : null}
            {tab === "versions" ? (
              <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
                <dt className="text-fg-tertiary">{t("plugins.versions.current")}</dt><dd className="font-mono text-fg">{selected.manifest.version}</dd>
                <dt className="text-fg-tertiary">{t("plugins.versions.pending")}</dt><dd className="font-mono text-fg">{selected.pending?.version ?? "—"}</dd>
                <dt className="text-fg-tertiary">{t("plugins.versions.previous")}</dt><dd className="font-mono text-fg">{selected.previousVersion ?? "—"}</dd>
              </dl>
            ) : null}
            {tab === "history" ? <p className="text-sm text-fg-tertiary">{t("plugins.history.note", { id: selected.manifest.id })}</p> : null}
            {selected.state === "enabled" ? (
              <AppLink to="/plugins/$id/$" params={{ id: selected.manifest.id, _splat: "" }} className="self-start text-sm text-accent-fg underline-offset-4 hover:underline">
                {t("plugins.open")}
              </AppLink>
            ) : (
              <PluginFrame plugin={selected} />
            )}
          </div>
          {selected.pending ? (
            <PluginPermissionDialog
              open={reviewing}
              onOpenChange={setReviewing}
              current={selected.manifest}
              records={selected.records}
              next={selected.pending}
              newSigner={!signers.includes(selected.pending.signer)}
              onSubmit={(decisions) => {
                const pending = selected.pending;
                if (!pending) return;
                void source.decide(selected.manifest.id, pending.version, decisions).then(() => {
                  setReviewing(false);
                  toast({ title: t("plugins.dialog.decided"), tone: "success" });
                  reload();
                });
              }}
            />
          ) : null}
        </ScrollRegion>
      ) : null}
    </div>
  );
}

function PermissionsTab({ plugin }: { plugin: PluginState }) {
  const { t } = useI18n();
  const allow = useGlobalAllow();
  const effective = effectivePermissions(plugin.manifest, plugin.records, allow);
  const live = new Set([...(effective.forms ? ["sandbox.forms"] : []), ...(effective.popups ? ["sandbox.popups"] : []), ...(effective.inspector ? ["inspector"] : []), ...effective.origins.map((o) => `origin:${o.origin}`)]);
  return (
    <ul className="flex flex-col divide-y divide-line-subtle rounded-lg border border-line-subtle bg-surface">
      {declaredItems(plugin.manifest).map((item) => {
        const key = itemKey(item);
        const record = plugin.records.find((r) => r.item === key);
        const blocked = globallyBlocked(item, allow);
        return (
          <li key={key} className="flex items-center justify-between gap-4 px-4 py-3">
            <div className="min-w-0">
              <p className="font-mono text-xs text-fg">{item.kind === "origin" ? `${item.origin} · ${item.kinds.join(" / ")}` : item.kind}</p>
              <p className="text-xs text-fg-tertiary">{item.reason}{record?.decidedBy ? ` · ${record.decidedBy} ${record.decidedAt?.slice(0, 10) ?? ""}` : ""}</p>
              {blocked ? <p className="text-xs text-state-warning">{t("plugins.dialog.globallyBlocked", { key: GLOBAL_KEY[item.kind] })}</p> : null}
            </div>
            <Badge tone={live.has(key) ? "success" : record?.decision === "denied" ? "danger" : "neutral"} dot>
              {t(`plugins.decision.${record?.decision ?? "pending"}`)}
            </Badge>
          </li>
        );
      })}
    </ul>
  );
}
