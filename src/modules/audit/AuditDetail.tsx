import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowDown, Link2, Link2Off, Scale } from "lucide-react";
import { clsx } from "clsx";
import { useI18n } from "../../i18n/i18n-context";

import { InspectorContent } from "../../layout/InspectorContent";
import { Button } from "../../components/base/Button";
import { Fields } from "../../components/composite/Fields";
import { HashText } from "../../components/composite/HashText";
import { ResourceView } from "../../components/composite/ResourceView";
import { ExplainCard, reasonText, ruleLabel, type OpName } from "../../access";
import { useListDetail } from "../../components/composite/list-detail";
import { AppLink, useNavigation } from "../../routing";
import { useAuditData } from "./audit-data";
import { EntryLabel } from "../../components/composite/EntryLabel";
import type { PagedResource } from "../../primitive/async";
import { ResultBadge } from "./labels";
import { auditKey, chainLinks, execResult, pairRequests, requestResult, savedRequestBody, formatProjection } from "./model";
import type { AuditSearch } from "./search";
import type { DecisionRecord, ExecRecord } from "./source";
import { ops } from "../../contract/contract";

/**
 * /audit/$layer/$seq：审计条目详情，放进详情面板。数据来自列表页读到的记录；这一条还没读到时接着往后翻页，
 * 直到读到它、翻到比它更旧的记录（说明当前过滤条件下没有它）或翻完。
 */
export function AuditDetail({ layer, seq, search }: { layer: "authz" | "exec"; seq: number; search: AuditSearch }) {
  const { t } = useI18n();
  const data = useAuditData();
  const { navigate } = useNavigation();
  useListDetail(auditKey(layer, seq));
  const close = useCallback(() => void navigate({ to: "/audit", search: { ...search } }), [navigate, search]);
  const title = t("audit.detail.title", { layer: t(layer === "exec" ? "audit.layer.exec" : "audit.layer.authz"), seq });
  return (
    <InspectorContent title={title} onClose={close}>
      {layer === "exec" && data.exec ? (
        <ResourceView resource={data.exec}>{(rows) => <Entry layer="exec" seq={seq} rows={rows} paged={data.exec as PagedResource<ExecRecord>} search={search} />}</ResourceView>
      ) : layer === "authz" && data.authz ? (
        <ResourceView resource={data.authz}>{(rows) => <Entry layer="authz" seq={seq} rows={rows} paged={data.authz as PagedResource<DecisionRecord>} search={search} />}</ResourceView>
      ) : null}
    </InspectorContent>
  );
}

type Paging = Pick<PagedResource<unknown>, "hasMore" | "loadingMore" | "moreError" | "loadMore">;

function Entry({ layer, seq, rows, paged, search }: { layer: "authz" | "exec"; seq: number; rows: readonly (DecisionRecord | ExecRecord)[]; paged: Paging; search: AuditSearch }) {
  const { t } = useI18n();
  const found = rows.find((x) => x.seq === seq);
  const oldest = rows.reduce<number>((m, x) => Math.min(m, x.seq), Infinity);
  const chase = !found && oldest > seq && paged.hasMore && !paged.loadingMore && paged.moreError === undefined;
  const { loadMore } = paged;
  useEffect(() => {
    if (chase) loadMore();
  }, [chase, loadMore, rows.length]);
  if (found) return layer === "exec" ? <ExecDetail record={found as ExecRecord} records={rows as readonly ExecRecord[]} /> : <AuthzDetail record={found as DecisionRecord} records={rows as readonly DecisionRecord[]} search={search} />;
  if (chase || paged.loadingMore) return <p className="text-sm text-fg-tertiary">{t("common.loading")}</p>;
  return <p className="text-sm text-fg-tertiary">{t("audit.detail.missing", { seq, n: rows.length })}</p>;
}

/** 规则编号给人看的名字，悬停看原编号 */
function Rule({ rule }: { rule: string }) {
  const { t } = useI18n();
  return <span title={rule}>{ruleLabel(rule, t)}</span>;
}

function AuthzDetail({ record, records, search }: { record: DecisionRecord; records: readonly DecisionRecord[]; search: AuditSearch }) {
  const i18n = useI18n();
  const { t, format } = i18n;
  const [explain, setExplain] = useState(false);
  const request = useMemo(() => pairRequests(records).find((r) => r.intent?.seq === record.seq || r.result?.seq === record.seq), [records, record.seq]);
  const intent = request?.intent;
  const result = request?.result;
  return (
    <>
      <header className="flex flex-col gap-2">
        <p className="font-mono text-base text-fg">{record.op}</p>
        <div className="flex flex-wrap items-center gap-2 text-xs text-fg-tertiary">
          {request ? <ResultBadge result={requestResult(request)} /> : null}
          <span className="font-mono">{format.dateTime(record.ts, { seconds: true })}</span>
          <span>·</span>
          <span className="text-fg-secondary">{record.account || "—"}</span>
          <span>·</span>
          <EntryLabel via={record.via} />
        </div>
      </header>

      {ops[record.op as keyof typeof ops]?.sensitive ? <SavedProjection body={savedRequestBody(record, records)} /> : null}

      <Phases intent={intent} result={result} current={record.seq} search={search} />

      <Fields
        items={[
          [t("audit.col.target"), record.target, { mono: true }],
          [t("audit.col.request"), record.requestId ? <span className="font-mono text-xs">{record.requestId}</span> : null],
          [t("audit.detail.decision"), intent?.decision, { mono: true }],
          [t("audit.detail.rule"), intent?.rule ? <Rule key="rule" rule={intent.rule} /> : null],
          [t("audit.detail.reason"), intent?.reasonCode ? reasonText(intent.reasonCode, i18n) : null],
          [t("audit.detail.detail"), intent?.detail, { mono: true }],
          [t("audit.detail.roles"), intent?.roles.length ? intent.roles.join(" + ") : null, { mono: true }],
          [t("audit.detail.revision"), intent?.authzRevision ? String(intent.authzRevision) : null, { mono: true }],
          [t("audit.detail.outcome"), result?.outcome, { mono: true }],
          [t("audit.detail.code"), result?.code, { mono: true }],
          [t("audit.detail.exec"), result?.execSeq ? <AppLink to="/audit/$layer/$seq" params={{ layer: "exec", seq: String(result.execSeq) }} search={{ layer: "exec", range: "all" }} className="text-accent-fg hover:underline">{t("audit.detail.execLink", { seq: result.execSeq })}</AppLink> : null],
          [t("audit.detail.requestSha"), <HashText key="sha" value={record.requestSha} size={16} />],
        ]}
      />

      <Chain record={record} records={records} />

      <section className="flex flex-col gap-2">
        {explain ? (
          <>
            <ExplainCard need={{ op: record.op as OpName, ...(record.account ? { account: record.account } : {}) }} />
            <p className="text-xs text-fg-tertiary">{t("audit.detail.explainNote")}</p>
          </>
        ) : (
          <Button variant="secondary" size="sm" icon={<Scale aria-hidden className="size-3.5" />} onClick={() => setExplain(true)}>
            {t("audit.detail.explainNow")}
          </Button>
        )}
      </section>
    </>
  );
}

/** 一次请求的两段：意图 → 结果，当前查看的一段高亮，另一段可点过去 */
function Phases({ intent, result, current, search }: { intent?: DecisionRecord; result?: DecisionRecord; current: number; search: AuditSearch }) {
  const { t } = useI18n();
  const step = (r: DecisionRecord | undefined, label: string, detail: string) => {
    const box = (
      <div className={clsx("flex items-center justify-between rounded-md border px-3 py-2 text-sm", r?.seq === current ? "border-accent bg-selected" : "border-line-subtle bg-surface", !r && "opacity-50")}>
        <span className="text-fg">{label}</span>
        <span className="font-mono text-xs text-fg-tertiary">{r ? "#" + r.seq + " · " + detail : "—"}</span>
      </div>
    );
    return r && r.seq !== current ? (
      <AppLink to="/audit/$layer/$seq" params={{ layer: "authz", seq: String(r.seq) }} search={{ ...search }} className="block hover:opacity-90">
        {box}
      </AppLink>
    ) : (
      box
    );
  };
  return (
    <section aria-label={t("audit.detail.phases")} className="flex flex-col items-stretch gap-1">
      <p className="type-overline">{t("audit.detail.phases")}</p>
      {step(intent, t("audit.detail.intent"), intent?.decision ?? "")}
      <ArrowDown aria-hidden className="mx-auto size-3.5 text-fg-tertiary" />
      {step(result, t("audit.detail.resultPhase"), result?.outcome || result?.code || "")}
    </section>
  );
}

function ExecDetail({ record, records }: { record: ExecRecord; records: readonly ExecRecord[] }) {
  const i18n = useI18n();
  const { t, format } = i18n;
  return (
    <>
      <header className="flex flex-col gap-2">
        <p className="font-mono text-base text-fg">{record.op}</p>
        <div className="flex flex-wrap items-center gap-2 text-xs text-fg-tertiary">
          <ResultBadge result={execResult(record)} />
          <span className="font-mono">{format.dateTime(record.ts, { seconds: true })}</span>
          <span>·</span>
          <span className="text-fg-secondary">{record.account || "—"}</span>
          <span>·</span>
          <EntryLabel via={record.via} />
        </div>
      </header>
      {ops[record.op as keyof typeof ops]?.sensitive ? <SavedProjection body={savedRequestBody(record, records)} /> : null}
      <Fields
        items={[
          [t("audit.col.target"), record.target, { mono: true }],
          [t("audit.detail.delegate"), record.delegate, { mono: true }],
          [t("audit.col.opId"), record.opId, { mono: true }],
          [t("audit.col.request"), record.requestId, { mono: true }],
          [t("audit.detail.uid"), String(record.uid), { mono: true }],
          [t("audit.detail.pid"), String(record.pid), { mono: true }],
          [t("audit.detail.decision"), record.decision, { mono: true }],
          [t("audit.detail.rule"), record.rule ? <Rule key="rule" rule={record.rule} /> : null],
          [t("audit.detail.reason"), record.reasonCode ? reasonText(record.reasonCode, i18n) : null],
          [t("audit.detail.detail"), record.detail, { mono: true }],
          [t("audit.detail.outcome"), record.outcome, { mono: true }],
          [t("audit.detail.code"), record.code, { mono: true }],
          [t("audit.detail.requestSha"), <HashText key="sha" value={record.requestSha} size={16} />],
        ]}
      />
      <Chain record={record} records={records} />
    </>
  );
}

function SavedProjection({ body }: { body: string }) {
  const { t } = useI18n();
  return (
    <section className="flex flex-col gap-2">
      <p className="type-overline">{t("audit.detail.projection")}</p>
      <p className="text-sm text-fg-secondary">{t("audit.detail.sensitiveOmitted")}</p>
      {body ? <pre className="overflow-x-auto whitespace-pre-wrap break-all rounded-md border border-line-subtle bg-inset px-3 py-2 font-mono text-xs leading-relaxed text-fg">{formatProjection(body)}</pre> : null}
    </section>
  );
}

/** 哈希链：上一条 → 本条 → 下一条，标出与上一条是否相连（窗口内的相邻检查；权威结论看页头的服务端校验）。 */
function Chain<T extends { seq: number; prevHash: string; hash: string }>({ record, records }: { record: T; records: readonly T[] }) {
  const { t } = useI18n();
  const links = useMemo(() => chainLinks(records), [records]);
  const state = links.get(record.seq) ?? "edge";
  const next = records.find((r) => r.seq === record.seq + 1);
  const nextState = next ? links.get(next.seq) : undefined;
  const Icon = state === "broken" ? Link2Off : Link2;
  return (
    <section aria-label={t("audit.detail.chain")} className="flex flex-col gap-2">
      <p className="type-overline">{t("audit.detail.chain")}</p>
      <ol className="relative flex flex-col gap-3 pl-5 before:absolute before:bottom-2 before:left-[5px] before:top-2 before:w-px before:bg-[linear-gradient(var(--brand-contrail),transparent)] before:opacity-50">
        <ChainNode label={t("audit.detail.prevHash")} hash={record.prevHash} tone={state === "broken" ? "danger" : "muted"} />
        <ChainNode label={"#" + record.seq + " · " + t("audit.detail.hash")} hash={record.hash} tone="current" />
        {next ? <ChainNode label={"#" + next.seq} hash={next.hash} tone={nextState === "broken" ? "danger" : "muted"} /> : null}
      </ol>
      <p className={clsx("flex items-center gap-1.5 text-xs", state === "broken" ? "text-state-danger" : "text-fg-tertiary")}>
        <Icon aria-hidden className="size-3.5" />
        {t(("audit.detail.chain." + state) as "audit.detail.chain.linked")}
      </p>
    </section>
  );
}

function ChainNode({ label, hash, tone }: { label: string; hash: string; tone: "current" | "muted" | "danger" }) {
  return (
    <li className="relative">
      <span aria-hidden className={clsx("absolute -left-5 top-1.5 size-2.5 rounded-full border-2", tone === "current" ? "border-white bg-[var(--brand-contrail)] shadow-[0_0_8px_var(--brand-contrail)]" : tone === "danger" ? "border-state-danger bg-page" : "border-line-strong bg-page")} />
      <p className="text-xs text-fg-tertiary">{label}</p>
      <p className={clsx("break-all font-mono text-xs", tone === "current" ? "text-fg" : tone === "danger" ? "text-state-danger" : "text-fg-secondary")}>{hash || "—"}</p>
    </li>
  );
}
