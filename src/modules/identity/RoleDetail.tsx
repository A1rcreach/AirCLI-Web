import { useCallback } from "react";
import { ChevronRight, Fingerprint, History, ListChecks, RotateCcw, ScrollText } from "lucide-react";
import { clsx } from "clsx";
import { useI18n } from "../../i18n/i18n-context";

import { InspectorContent } from "../../layout/InspectorContent";
import { Fields } from "../../components/composite/Fields";
import { FingerprintText } from "../../components/composite/FingerprintText";
import { DangerZone, DetailSection } from "../../components/composite/DetailSection";
import { Disclosure } from "../../components/base/Disclosure";
import { ResourceView } from "../../components/composite/ResourceView";
import { ActionButton } from "../../components/composite/ActionButton";
import { useListDetail } from "../../components/composite/list-detail";
import { Select } from "../../components/base/Select";
import { Badge } from "../../components/base/Badge";
import { useDomainQuery, useActionMutation, queryKeys } from "../../api";
import { useSources } from "../../app/sources-context";
import { AppLink, useNavigation } from "../../routing";
import { RuleRow, VersionSourceBadge } from "./labels";
import { diffRules, templateState, type RoleSearch } from "./model";
import type { RoleDetail as RoleDetailData, RoleVersion } from "./source";
import { unixSeconds } from "../../primitive/time";

const NONE = "none";
const TEMPLATE = "template";

/**
 * /identity/roles/$role（?version 查看哪个版本，?diff 与哪个版本比较）。
 * 版本不可变、改动只追加；回滚 = 把旧版本复制成新版本，重置 = 采用预置模板（只有 member）。两者都带 expect_version 防并发覆盖。
 * 预置模板的值不另造数据：取历史里最近一次预置或重置写入的版本。
 */
export function RoleDetail({ name, search }: { name: string; search: RoleSearch }) {
  const { t } = useI18n();
  const source = useSources().identity;
  const list = useListDetail(name);
  const { navigate } = useNavigation();
  const data = useDomainQuery(queryKeys.hub.identity.role(name), async (signal): Promise<{ detail: RoleDetailData; history: readonly RoleVersion[] }> => {
    const [detail, history] = await Promise.all([source.role(name, signal), source.history(name, signal)]);
    return { detail, history };
  });
  const close = useCallback(() => void navigate({ to: "/governance/identity/roles" }), [navigate]);
  const setSearch = (patch: Partial<RoleSearch>) => void navigate({ to: "/governance/identity/roles/$role", params: { role: name }, search: { ...search, ...patch }, replace: true });
  return (
    <InspectorContent title={name} onClose={close}>
      <ResourceView resource={data}>
        {({ detail, history }) =>
          detail.current ? (
            <VersionedRole
              current={detail.current}
              history={history}
              search={search}
              setSearch={setSearch}
              onChanged={() => {
                list.reload();
                data.reload();
                setSearch({ version: undefined, diff: undefined });
              }}
            />
          ) : (
            <div className="flex flex-col gap-3">
              <Badge tone="accent">{t("identity.role.locked")}</Badge>
              <p className="text-sm text-fg-secondary">{t("identity.role.adminLocked")}</p>
            </div>
          )
        }
      </ResourceView>
    </InspectorContent>
  );
}

function VersionedRole({ current, history, search, setSearch, onChanged }: { current: RoleVersion; history: readonly RoleVersion[]; search: RoleSearch; setSearch: (p: Partial<RoleSearch>) => void; onChanged: () => void }) {
  const { t, format } = useI18n();
  const source = useSources().identity;
  const rollback = useActionMutation({
    mutationFn: () => source.rollback(current.role, viewed.version, current.version),
    success: () => t("identity.rolledBack", { role: current.role, v: viewed.version }),
    invalidate: [queryKeys.hub.identity.roles, queryKeys.hub.identity.role(current.role)],
    onSuccess: () => onChanged(),
  });
  const resetRole = useActionMutation({
    mutationFn: () => source.reset(current.role, current.version),
    success: () => t("identity.wasReset", { role: current.role }),
    invalidate: [queryKeys.hub.identity.roles, queryKeys.hub.identity.role(current.role)],
    onSuccess: () => onChanged(),
  });
  const viewed = history.find((v) => v.version === search.version) ?? current;
  const template = templateState(current, history);
  const against = search.diff === "template" ? template?.baseline : search.diff ? history.find((v) => v.version === search.diff) : undefined;
  const diff = against ? diffRules(against.rules, viewed.rules) : null;
  const diffOptions = [
    { value: NONE, label: t("identity.diff.none") },
    ...(template ? [{ value: TEMPLATE, label: t("identity.diff.template", { v: template.baseline.version }) }] : []),
    ...[...history].reverse().filter((v) => v.version !== viewed.version).map((v) => ({ value: String(v.version), label: "v" + v.version + (v.version === current.version ? " · " + t("identity.version.current") : "") })),
  ];
  const diffValue = !against ? NONE : search.diff === "template" ? TEMPLATE : String(against.version);
  const rewrite = viewed.version !== current.version || Boolean(template && (!template.matches || template.templateChanged));
  return (
    <>
      <header className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-base text-fg">v{current.version}</span>
          <VersionSourceBadge source={current.source} />
          {template ? (
            template.templateChanged ? (
              <Badge tone="warning" dot>{t("identity.template.newTemplate")}</Badge>
            ) : template.matches ? (
              <Badge tone="success" dot>{t("identity.template.matches")}</Badge>
            ) : (
              <Badge tone="info" dot>{t("identity.template.diverged")}</Badge>
            )
          ) : null}
        </div>
        <p className="text-xs text-fg-tertiary">{t("identity.version.by", { by: current.createdBy, at: format.dateTime(unixSeconds(current.createdAt)) })}</p>
      </header>
      <DetailSection title={t("identity.group.integrity")} icon={<Fingerprint aria-hidden />}>
        <Fields
          items={[
            [t("identity.digest"), <FingerprintText key="d" value={current.digest} />],
            ...(current.templateDigest ? [[t("identity.templateDigest"), <FingerprintText key="f" value={current.templateDigest} />] as const] : []),
            ...(template ? [[t("identity.template.baseline"), "v" + template.baseline.version + " · " + format.dateTime(unixSeconds(template.baseline.createdAt))] as const] : []),
          ]}
        />
      </DetailSection>
      {template?.templateChanged ? <p className="rounded-md bg-state-warning-soft px-3 py-2 text-xs text-state-warning">{t("identity.template.newTemplateHint")}</p> : null}

      <DetailSection title={t("identity.rules")} icon={<ListChecks aria-hidden />} aside={<span className="font-mono">{t("identity.rulesCount", { n: viewed.rules.length })}</span>}>
        <div className="flex flex-col gap-3">
        <div className="grid grid-cols-2 gap-2">
          <Select label={t("identity.version.view")} value={String(viewed.version)} onValueChange={(v) => setSearch({ version: Number(v) === current.version ? undefined : Number(v) })} options={[...history].reverse().map((v) => ({ value: String(v.version), label: "v" + v.version + (v.version === current.version ? " · " + t("identity.version.current") : "") }))} />
          <Select label={t("identity.diff.against")} value={diffValue} onValueChange={(v) => setSearch({ diff: v === NONE ? undefined : v === TEMPLATE ? "template" : Number(v) })} options={diffOptions} />
        </div>
        {diff && against ? (
          <>
            <p className="text-xs text-fg-secondary">
              {t("identity.diff.summary", { from: "v" + against.version, to: "v" + viewed.version, added: diff.added.length, removed: diff.removed.length })}
            </p>
            {diff.opsAdded.length || diff.opsRemoved.length ? (
              <p className="flex flex-wrap gap-x-2 font-mono text-2xs leading-5">
                {diff.opsAdded.map((o) => <span key={"+" + o} className="text-state-success">+{o}</span>)}
                {diff.opsRemoved.map((o) => <span key={"-" + o} className="text-state-danger">−{o}</span>)}
              </p>
            ) : null}
            <ul aria-label={t("identity.rules")} className="flex flex-col gap-1.5">
              {diff.removed.map((r, i) => <RuleRow key={"r" + i} rule={r} tone="removed" />)}
              {diff.added.map((r, i) => <RuleRow key={"a" + i} rule={r} tone="added" />)}
              {diff.kept.map((r, i) => <RuleRow key={"k" + i} rule={r} />)}
            </ul>
          </>
        ) : (
          <ul aria-label={t("identity.rules")} className="flex flex-col gap-1.5">
            {viewed.rules.map((r, i) => <RuleRow key={i} rule={r} />)}
            {viewed.rules.length === 0 ? <li className="text-sm text-fg-tertiary">{t("identity.rules.empty")}</li> : null}
          </ul>
        )}
        </div>
      </DetailSection>

      {rewrite ? (
      <DangerZone title={t("identity.role.changeTitle")} description={t("identity.role.changeHint")}>
        {viewed.version !== current.version ? (
          <ActionButton op="access.role.rollback" subject={current.role} icon={<History aria-hidden className="size-3.5" />} question={t("identity.rollbackQuestion", { role: current.role, v: viewed.version })} onRun={() => void rollback.run()}>
            {t("identity.rollback", { v: viewed.version })}
          </ActionButton>
        ) : null}
        {template && (!template.matches || template.templateChanged) ? (
          <ActionButton op="access.role.reset" subject={current.role} icon={<RotateCcw aria-hidden className="size-3.5" />} question={t("identity.resetQuestion", { role: current.role })} onRun={() => void resetRole.run()}>
            {t("identity.reset")}
          </ActionButton>
        ) : null}
      </DangerZone>
      ) : null}

      <Disclosure framed summary={t("identity.history")} icon={<History aria-hidden className="size-4" />} hint={t("identity.historyCount", { n: history.length })} label={t("identity.history")}>
        <ol className="-mx-2 -my-1 flex flex-col">
          {[...history].reverse().map((v) => (
            <li key={v.version}>
              <AppLink
                to="/governance/identity/roles/$role"
                params={{ role: current.role }}
                search={v.version === current.version ? {} : { version: v.version }}
                aria-current={v.version === viewed.version ? "true" : undefined}
                className={clsx("flex min-h-10 items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-hover", v.version === viewed.version && "bg-selected")}
              >
                <span className="w-9 font-mono text-xs text-fg">v{v.version}</span>
                <VersionSourceBadge source={v.source} />
                <span className="min-w-0 flex-1 truncate text-xs text-fg-tertiary">{v.createdBy + " · " + format.dateTime(unixSeconds(v.createdAt))}</span>
                <span className="font-mono text-2xs text-fg-tertiary">{t("identity.rulesCount", { n: v.rules.length })}</span>
              </AppLink>
            </li>
          ))}
        </ol>
      </Disclosure>
      <AppLink to="/governance/audit" search={{ op: "access.role." }} className="flex min-h-11 items-center gap-2 rounded-lg border border-line-subtle px-3.5 text-sm text-fg-secondary transition-colors duration-fast hover:border-line hover:text-fg">
        <ScrollText aria-hidden className="size-4 text-accent-fg" />
        <span className="flex-1">{t("identity.role.auditLink")}</span>
        <ChevronRight aria-hidden className="size-4 text-fg-tertiary" />
      </AppLink>
    </>
  );
}
