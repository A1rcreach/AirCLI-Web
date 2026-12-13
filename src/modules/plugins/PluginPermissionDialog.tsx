import { useState, type ReactNode } from "react";
import { clsx } from "clsx";
import { AlertTriangle, ChevronRight, ShieldCheck } from "lucide-react";
import { Dialog, DialogContent } from "../../components/base/Dialog";
import { Badge } from "../../components/base/Badge";
import { Button } from "../../components/base/Button";
import { HoldToConfirmButton } from "../../components/base/HoldToConfirmButton";
import { useI18n } from "../../i18n/i18n-context";
import { useSettingValue } from "../../settings";
import type { PermissionItem, PluginManifest, PermissionRecord } from "./model";
import { diffPermissions, globallyBlocked, isHighRisk, itemKey, type DiffEntry } from "./permissions";
import { GLOBAL_KEY, useGlobalAllow } from "./global-allow";
import type { PermissionDecisionInput } from "./source";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  current: PluginManifest | undefined;
  records: readonly PermissionRecord[];
  next: PluginManifest;
  newSigner: boolean;
  onSubmit: (decisions: PermissionDecisionInput[]) => void;
}

/**
 * 安装与升级共用的权限差异对话框：新增（需要你决定，没有默认勾选）、将收回、不变（折叠）。
 * 风险说明由宿主按类型生成，开发者说明单独标出；高风险项始终完整展开，不受 plugin.risk_detail 影响；
 * 全局禁止的类别不可批准；首次出现的签名者在顶部标出。有批准项时按住确认，只有拒绝时点击确认。
 */
export function PluginPermissionDialog({ open, onOpenChange, current, records, next, newSigner, onSubmit }: Props) {
  const { t } = useI18n();
  const allow = useGlobalAllow();
  const holdMs = useSettingValue("ui.confirm_hold_ms", 1200);
  const detail = useSettingValue("plugin.risk_detail", "full");
  const diff = diffPermissions(current, records, next);
  const [choice, setChoice] = useState<Record<string, "approved" | "denied">>({});
  const [showUnchanged, setShowUnchanged] = useState(false);
  const decidable = diff.added.filter((e) => !globallyBlocked(e.item, allow));
  const undecided = decidable.filter((e) => !choice[itemKey(e.item)]).length;
  const anyApprove = Object.values(choice).includes("approved");
  const submit = () => onSubmit(decidable.map((e) => ({ item: itemKey(e.item), decision: choice[itemKey(e.item)] ?? "denied" })));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
      width="lg"
      title={current ? t("plugins.dialog.upgrade", { name: next.name, version: next.version }) : t("plugins.dialog.install", { name: next.name, version: next.version })}
      description={`${next.id} · ${t("plugins.signer")} ${next.signer}`}
      footer={
        <div className="flex w-full items-center justify-between gap-3">
          <span className="text-xs text-fg-tertiary">{undecided > 0 ? t("plugins.dialog.undecided", { count: undecided }) : null}</span>
          {anyApprove ? (
            <HoldToConfirmButton holdMs={holdMs} onConfirm={submit} unavailableReason={undecided > 0 ? t("plugins.dialog.undecided", { count: undecided }) : undefined}>
              {t("plugins.dialog.submitHold")}
            </HoldToConfirmButton>
          ) : (
            <Button variant="primary" onClick={submit} unavailableReason={undecided > 0 ? t("plugins.dialog.undecided", { count: undecided }) : undefined}>
              {t("plugins.dialog.submit")}
            </Button>
          )}
        </div>
      }
    >
      <div className="flex flex-col gap-5">
        {newSigner ? (
          <p role="alert" className="flex items-start gap-2 rounded-md border border-state-warning/40 bg-state-warning-soft px-3 py-2 text-sm text-state-warning">
            <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0" />
            {t("plugins.dialog.newSigner", { signer: next.signer })}
          </p>
        ) : null}
        <Group title={t("plugins.dialog.added")} count={diff.added.length}>
          {diff.added.map((e) => (
            <ItemRow key={itemKey(e.item)} entry={e} expanded={detail === "full" || isHighRisk(e.item)} blocked={globallyBlocked(e.item, allow)} value={choice[itemKey(e.item)]} onChange={(v) => setChoice((c) => ({ ...c, [itemKey(e.item)]: v }))} />
          ))}
        </Group>
        {diff.revoked.length ? (
          <Group title={t("plugins.dialog.revoked")} count={diff.revoked.length}>
            {diff.revoked.map((e) => (
              <ItemRow key={itemKey(e.item)} entry={e} expanded={false} muted />
            ))}
          </Group>
        ) : null}
        {diff.unchanged.length ? (
          <section>
            <button type="button" aria-expanded={showUnchanged} onClick={() => setShowUnchanged(!showUnchanged)} className="flex items-center gap-1 text-sm text-fg-secondary hover:text-fg">
              <ChevronRight aria-hidden className={clsx("size-4 transition-transform", showUnchanged && "rotate-90")} />
              {t("plugins.dialog.unchanged")} · {diff.unchanged.length}
            </button>
            {showUnchanged ? <div className="mt-2 flex flex-col gap-2">{diff.unchanged.map((e) => <ItemRow key={itemKey(e.item)} entry={e} expanded={false} muted />)}</div> : null}
          </section>
        ) : null}
      </div>
      </DialogContent>
    </Dialog>
  );
}

function Group({ title, count, children }: { title: string; count: number; children: ReactNode }) {
  return (
    <section>
      <h3 className="type-label mb-2 flex items-center gap-2 text-fg">
        {title}
        <Badge mono>{count}</Badge>
      </h3>
      <div className="flex flex-col gap-2">{children}</div>
    </section>
  );
}

function label(item: PermissionItem): string {
  return item.kind === "origin" ? item.origin : item.kind;
}

function ItemRow({ entry, expanded, blocked, muted, value, onChange }: { entry: DiffEntry; expanded: boolean; blocked?: boolean; muted?: boolean; value?: "approved" | "denied"; onChange?: (v: "approved" | "denied") => void }) {
  const { t } = useI18n();
  const item = entry.item;
  const high = isHighRisk(item);
  const risk = item.kind === "origin" ? t("plugins.risk.origin", { origin: item.origin, kinds: item.kinds.join(" / ") }) : t(`plugins.risk.${item.kind}`);
  const name = label(item);
  return (
    <div className={clsx("rounded-md border px-3 py-2.5", high && !muted ? "border-state-danger/40 bg-state-danger-soft" : "border-line-subtle bg-surface", muted && "opacity-70")} data-item={itemKey(item)}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="flex items-center gap-2 font-mono text-xs text-fg">
            {name}
            {high ? <Badge tone="danger">{t("plugins.dialog.highRisk")}</Badge> : null}
            {entry.addedKinds ? <span className="text-fg-tertiary">{t("plugins.dialog.addedKinds", { kinds: entry.addedKinds.join(" / ") })}</span> : null}
          </p>
          <p className={clsx("mt-1 text-sm text-fg-secondary", !expanded && "line-clamp-1")}>{risk}</p>
          {expanded ? (
            <p className="mt-1 text-xs text-fg-tertiary">
              <span className="text-fg-secondary">{t("plugins.dialog.developerNote")}：</span>
              {item.reason}
            </p>
          ) : null}
          {blocked ? <p className="mt-1 text-xs text-state-warning">{t("plugins.dialog.globallyBlocked", { key: GLOBAL_KEY[item.kind] })}</p> : null}
        </div>
        {onChange && !blocked ? (
          <div role="radiogroup" aria-label={name} className="inline-flex shrink-0 rounded-md border border-line-subtle bg-page p-0.5">
            {(["approved", "denied"] as const).map((v) => (
              <button key={v} type="button" role="radio" aria-checked={value === v} onClick={() => onChange(v)}
                className={clsx("flex h-7 items-center gap-1 rounded-sm px-2.5 text-xs", value === v ? (v === "approved" ? "bg-accent text-fg-on-accent" : "bg-raised text-fg") : "text-fg-tertiary hover:text-fg")}>
                {v === "approved" ? <ShieldCheck aria-hidden className="size-3.5" /> : null}
                {t(v === "approved" ? "plugins.dialog.approve" : "plugins.dialog.deny")}
              </button>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}
