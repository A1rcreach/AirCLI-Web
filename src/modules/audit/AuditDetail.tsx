import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { ArrowRight, Cpu, Fingerprint, Gavel, Link2, Link2Off, Scale } from "lucide-react";
import { clsx } from "clsx";
import { useI18n } from "../../i18n/i18n-context";

import { InspectorContent } from "../../layout/InspectorContent";
import { Button } from "../../components/base/Button";
import { Fields } from "../../components/composite/Fields";
import { FingerprintText } from "../../components/composite/FingerprintText";
import { DetailSection } from "../../components/composite/DetailSection";
import { Disclosure } from "../../components/base/Disclosure";
import { ResourceView } from "../../components/composite/ResourceView";
import { ExplainCard } from "../../access/ui";
import { reasonText, ruleLabel, type OpName } from "../../access";
import { useListDetail } from "../../components/composite/list-detail";
import { AppLink, useNavigation } from "../../routing";
import { useAuditData } from "./audit-data";
import { EntryLabel } from "../../components/composite/EntryLabel";
import type { PagedDomainResult } from "../../api";
import { AccountLabel, ResultBadge } from "./labels";
import { auditKey, chainLinks, execResult, pairRequests, requestResult, savedRequestBody, formatProjection } from "./model";
import type { AuditSearch } from "./search";
import type { DecisionRecord, ExecRecord } from "./source";
import { ops } from "../../contract/contract";
import { unixSeconds } from "../../primitive/time";

/**
 * /audit/$layer/$seq：审计条目详情，放进详情面板。数据来自列表页读到的记录；这一条还没读到时接着往后翻页，
 * 直到读到它、翻到比它更旧的记录（说明当前过滤条件下没有它）或翻完。
 */
export function AuditDetail({ layer, seq, search }: { layer: "authz" | "exec"; seq: number; search: AuditSearch }) {
  const { t } = useI18n();
  const data = useAuditData();
  const { navigate } = useNavigation();
  useListDetail(auditKey(layer, seq));
  const close = useCallback(() => void navigate({ to: "/governance/audit", search: { ...search } }), [navigate, search]);
  const title = t("audit.detail.title", { layer: t(layer === "exec" ? "audit.layer.exec" : "audit.layer.authz"), seq });
  return (
    <InspectorContent title={title} onClose={close}>
      {layer === "exec" && data.exec ? (
        <ResourceView resource={data.exec}>{(rows) => <Entry layer="exec" seq={seq} rows={rows} paged={data.exec as PagedDomainResult<ExecRecord>} search={search} />}</ResourceView>
      ) : layer === "authz" && data.authz ? (
        <ResourceView resource={data.authz}>{(rows) => <Entry layer="authz" seq={seq} rows={rows} paged={data.authz as PagedDomainResult<DecisionRecord>} search={search} />}</ResourceView>
      ) : null}
    </InspectorContent>
  );
}

type Paging = Pick<PagedDomainResult<unknown>, "hasMore" | "loadingMore" | "moreError" | "loadMore">;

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

/** 条目摘要：操作名是主标题，结果徽标紧随；时间、账号、入口、对象排成两列的小格，手机上一屏读完“谁、何时、对什么、结果如何” */
function Summary({ op, result, ts, account, via, target }: { op: string; result: ReactNode; ts: number; account: string; via: ReactNode; target: string }) {
  const { t, format } = useI18n();
  return (
    <header className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <p className="min-w-0 break-all font-mono text-base font-medium text-fg">{op}</p>
        {result}
      </div>
      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line-subtle bg-line-subtle text-sm">
        <SummaryCell label={t("audit.col.time")}>
          <span className="font-mono text-xs">{format.dateTime(unixSeconds(ts), { seconds: true })}</span>
        </SummaryCell>
        <SummaryCell label={t("audit.col.account")}><AccountLabel account={account} /></SummaryCell>
        <SummaryCell label={t("audit.col.entry")}>{via}</SummaryCell>
        <SummaryCell label={t("audit.col.target")}>
          <span className="block truncate font-mono text-xs" title={target}>{target || "—"}</span>
        </SummaryCell>
      </dl>
    </header>
  );
}

function SummaryCell({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5 bg-(--card-bg) px-3 py-2">
      <dt className="type-overline">{label}</dt>
      <dd className="min-w-0 text-fg-secondary">{children}</dd>
    </div>
  );
}

function AuthzDetail({ record, records, search }: { record: DecisionRecord; records: readonly DecisionRecord[]; search: AuditSearch }) {
  const i18n = useI18n();
  const { t } = i18n;
  const [explain, setExplain] = useState(false);
  const request = useMemo(() => pairRequests(records).find((r) => r.intent?.seq === record.seq || r.result?.seq === record.seq), [records, record.seq]);
  const intent = request?.intent;
  const result = request?.result;
  return (
    <>
      <Summary op={record.op} result={request ? <ResultBadge result={requestResult(request)} /> : null} ts={record.ts} account={record.account} via={<EntryLabel via={record.via} />} target={record.target} />

      <Phases intent={intent} result={result} current={record.seq} search={search} />

      {ops[record.op as keyof typeof ops]?.sensitive ? <SavedProjection body={savedRequestBody(record, records)} /> : null}

      <DetailSection title={t("audit.detail.group.decision")} icon={<Gavel aria-hidden />}>
        <Fields
          items={[
            [t("audit.detail.decision"), intent?.decision, { mono: true }],
            [t("audit.detail.rule"), intent?.rule ? <Rule key="rule" rule={intent.rule} /> : null],
            [t("audit.detail.reason"), intent?.reasonCode ? reasonText(intent.reasonCode, i18n) : null],
            [t("audit.detail.detail"), intent?.detail, { mono: true }],
            [t("audit.detail.roles"), intent?.roles.length ? intent.roles.join(" + ") : null, { mono: true }],
            [t("audit.detail.revision"), intent?.authzRevision ? String(intent.authzRevision) : null, { mono: true }],
          ]}
        />
      </DetailSection>

      <DetailSection title={t("audit.detail.group.request")} icon={<Fingerprint aria-hidden />}>
        <Fields
          items={[
            [t("audit.col.request"), record.requestId, { mono: true }],
            [t("audit.detail.outcome"), result?.outcome, { mono: true }],
            [t("audit.detail.code"), result?.code, { mono: true }],
            [t("audit.detail.exec"), result?.execSeq ? <AppLink to="/governance/audit/$layer/$seq" params={{ layer: "exec", seq: String(result.execSeq) }} search={{ layer: "exec", range: "all" }} className="text-accent-fg hover:underline">{t("audit.detail.execLink", { seq: result.execSeq })}</AppLink> : null],
            [t("audit.detail.requestSha"), <FingerprintText key="sha" value={record.requestSha} />],
          ]}
        />
      </DetailSection>

      <Chain record={record} records={records} />

      <section className="flex flex-col gap-2">
        {explain ? (
          <>
            <ExplainCard need={{ op: record.op as OpName, ...(record.account ? { account: record.account } : {}) }} />
            <p className="text-xs text-fg-tertiary">{t("audit.detail.explainNote")}</p>
          </>
        ) : (
          <Button variant="secondary" icon={<Scale aria-hidden className="size-3.5" />} onClick={() => setExplain(true)} className="w-full narrow:w-auto narrow:self-start">
            {t("audit.detail.explainNow")}
          </Button>
        )}
      </section>
    </>
  );
}

/** 一次请求的两段：意图 → 结果，并排两格（手机上也不竖排占高），当前查看的一段高亮，另一段可点过去 */
function Phases({ intent, result, current, search }: { intent?: DecisionRecord; result?: DecisionRecord; current: number; search: AuditSearch }) {
  const { t } = useI18n();
  const step = (r: DecisionRecord | undefined, label: string, detail: string) => {
    const box = (
      <div className={clsx("flex h-full min-w-0 flex-col gap-0.5 rounded-md border px-3 py-2 transition-colors duration-fast", r?.seq === current ? "border-accent bg-selected" : "border-line-subtle bg-surface", !r && "opacity-50")}>
        <span className="text-sm text-fg">{label}</span>
        <span className="truncate font-mono text-2xs text-fg-tertiary">{r ? "#" + r.seq + (detail ? " · " + detail : "") : "—"}</span>
      </div>
    );
    return r && r.seq !== current ? (
      <AppLink to="/governance/audit/$layer/$seq" params={{ layer: "authz", seq: String(r.seq) }} search={{ ...search }} className="block min-w-0 rounded-md hover:opacity-90">
        {box}
      </AppLink>
    ) : (
      box
    );
  };
  return (
    <section aria-label={t("audit.detail.phases")} className="flex flex-col gap-1.5">
      <p className="type-overline">{t("audit.detail.phases")}</p>
      <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-stretch gap-2">
        {step(intent, t("audit.detail.intent"), intent?.decision ?? "")}
        <ArrowRight aria-hidden className="size-3.5 self-center text-fg-tertiary" />
        {step(result, t("audit.detail.resultPhase"), result?.outcome || result?.code || "")}
      </div>
    </section>
  );
}

function ExecDetail({ record, records }: { record: ExecRecord; records: readonly ExecRecord[] }) {
  const i18n = useI18n();
  const { t } = i18n;
  return (
    <>
      <Summary op={record.op} result={<ResultBadge result={execResult(record)} />} ts={record.ts} account={record.account} via={<EntryLabel via={record.via} />} target={record.target} />
      {ops[record.op as keyof typeof ops]?.sensitive ? <SavedProjection body={savedRequestBody(record, records)} /> : null}
      <DetailSection title={t("audit.detail.group.decision")} icon={<Gavel aria-hidden />}>
        <Fields
          items={[
            [t("audit.detail.decision"), record.decision, { mono: true }],
            [t("audit.detail.rule"), record.rule ? <Rule key="rule" rule={record.rule} /> : null],
            [t("audit.detail.reason"), record.reasonCode ? reasonText(record.reasonCode, i18n) : null],
            [t("audit.detail.detail"), record.detail, { mono: true }],
            [t("audit.detail.outcome"), record.outcome, { mono: true }],
            [t("audit.detail.code"), record.code, { mono: true }],
          ]}
        />
      </DetailSection>
      <DetailSection title={t("audit.detail.group.process")} icon={<Cpu aria-hidden />}>
        <Fields
          items={[
            [t("audit.detail.delegate"), record.delegate, { mono: true }],
            [t("audit.detail.uid"), String(record.uid), { mono: true }],
            [t("audit.detail.pid"), String(record.pid), { mono: true }],
            [t("audit.col.opId"), record.opId, { mono: true }],
            [t("audit.col.request"), record.requestId, { mono: true }],
            [t("audit.detail.requestSha"), <FingerprintText key="sha" value={record.requestSha} />],
          ]}
        />
      </DetailSection>
      <Chain record={record} records={records} />
    </>
  );
}

function SavedProjection({ body }: { body: string }) {
  const { t } = useI18n();
  return (
    <DetailSection title={t("audit.detail.projection")}>
      <p className="text-sm text-fg-secondary">{t("audit.detail.sensitiveOmitted")}</p>
      {body ? <pre className="mt-2 overflow-x-auto whitespace-pre-wrap break-all rounded-md border border-line-subtle bg-inset px-3 py-2 font-mono text-xs leading-relaxed text-fg">{formatProjection(body)}</pre> : null}
    </DetailSection>
  );
}

/**
 * 哈希链：上一条 → 本条 → 下一条，标出与上一条是否相连（窗口内的相邻检查；权威结论看页头的服务端校验）。
 * 64 位哈希默认收起在折叠块里（断链时默认展开），摘要行直接写出相连状态；展开后每条哈希一行、等宽不折行，可一键复制。
 */
function Chain<T extends { seq: number; prevHash: string; hash: string }>({ record, records }: { record: T; records: readonly T[] }) {
  const { t } = useI18n();
  const links = useMemo(() => chainLinks(records), [records]);
  const state = links.get(record.seq) ?? "edge";
  const next = records.find((r) => r.seq === record.seq + 1);
  const nextState = next ? links.get(next.seq) : undefined;
  const Icon = state === "broken" ? Link2Off : Link2;
  const status = (
    <span className={clsx("inline-flex items-center gap-1.5", state === "broken" ? "text-state-danger" : "text-fg-tertiary")}>
      <Icon aria-hidden className="size-3.5" />
      {t(("audit.detail.chain." + state) as "audit.detail.chain.linked")}
    </span>
  );
  return (
    <Disclosure
      framed
      summary={
        <span className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
          {t("audit.detail.chain")}
          <span className="text-xs font-normal">{status}</span>
        </span>
      }
      defaultOpen={state === "broken"}
      label={t("audit.detail.chain")}
    >
      <ol className="relative flex flex-col gap-3 pl-5 before:absolute before:bottom-2 before:left-[5px] before:top-2 before:w-px before:bg-[linear-gradient(var(--brand-ribbon-start),transparent)] before:opacity-50">
        <ChainNode label={t("audit.detail.prevHash")} hash={record.prevHash} tone={state === "broken" ? "danger" : "muted"} />
        <ChainNode label={"#" + record.seq + " · " + t("audit.detail.hash")} hash={record.hash} tone="current" />
        {next ? <ChainNode label={"#" + next.seq} hash={next.hash} tone={nextState === "broken" ? "danger" : "muted"} /> : null}
      </ol>
    </Disclosure>
  );
}

function ChainNode({ label, hash, tone }: { label: string; hash: string; tone: "current" | "muted" | "danger" }) {
  return (
    <li className="relative">
      <span aria-hidden className={clsx("absolute -left-5 top-1.5 size-2.5 rounded-full border-2", tone === "current" ? "border-fg bg-accent shadow-[0_0_8px_var(--color-accent-glow)]" : tone === "danger" ? "border-state-danger bg-page" : "border-line-strong bg-page")} />
      <p className={clsx("mb-1 text-xs", tone === "danger" ? "text-state-danger" : tone === "current" ? "text-fg-secondary" : "text-fg-tertiary")}>{label}</p>
      <FingerprintText value={hash} />
    </li>
  );
}
