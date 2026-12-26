import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { ArrowRight, ChevronDown, ChevronRight, Cpu, Fingerprint, Gavel, Link2, Link2Off, Scale } from "lucide-react";
import { clsx } from "clsx";
import { useI18n } from "../../i18n/i18n-context";

import { Button } from "../../components/base/Button";
import { Kbd } from "../../components/base/Kbd";
import { FingerprintText } from "../../domain-ui/composite/FingerprintText";
import { ResourceView } from "../../domain-ui/composite/ResourceView";
import {
  QueueCodeBlock,
  QueueDrawer,
  QueueFacts,
  QueueFieldList,
  QueueSection,
  type QueueStepperProps,
} from "../../domain-ui/composite/QueueDetail";
import { ExplainCard } from "../../domain-ui/access";
import { reasonText, ruleLabel, type OpName } from "../../access";
import { useListDetail } from "../../components/composite/list-detail";
import { AppLink, useNavigation } from "../../navigation";
import { useAuditData } from "./audit-data";
import { EntryLabel } from "../../domain-ui/composite/EntryLabel";
import type { PagedDomainResult } from "../../api";
import { AccountLabel, ResultBadge } from "./labels";
import {
  auditKey,
  chainLinks,
  execResult,
  formatProjection,
  pairRequests,
  requestResult,
  savedRequestBody,
} from "./model";
import type { AuditSearch } from "./search";
import type { DecisionRecord, ExecRecord } from "./source";
import { ops } from "../../contract/catalog/ops";
import { unixSeconds } from "../../primitive/time";

/**
 * /governance/audit/$layer/$seq：审计条目详情纯浮层抽屉。
 * 数据来自列表页读到的记录；这一条还没读到时接着往后翻页，直到读到它、翻到比它更旧的记录或翻完。
 */
export function AuditDetail({ layer, seq, search }: { layer: "authz" | "exec"; seq: number; search: AuditSearch }) {
  const { t } = useI18n();
  const data = useAuditData();
  const { navigate } = useNavigation();
  useListDetail(auditKey(layer, seq));

  const close = useCallback(
    () => void navigate({ to: "/governance/audit", search: { ...search } }),
    [navigate, search],
  );

  const openSeq = useCallback(
    (nextSeq: number) =>
      void navigate({
        to: "/governance/audit/$layer/$seq",
        params: { layer, seq: String(nextSeq) },
        search: { ...search },
      }),
    [navigate, layer, search],
  );

  const authzRows = data.authz?.data;
  const execRows = data.exec?.data;

  const authzRequests = useMemo(() => (layer === "authz" && authzRows ? pairRequests(authzRows) : []), [layer, authzRows]);

  const activeRecord = useMemo(() => {
    if (layer === "exec") return execRows?.find((x) => x.seq === seq) ?? null;
    return authzRows?.find((x) => x.seq === seq) ?? null;
  }, [layer, seq, authzRows, execRows]);

  const activeAuthzRequest = useMemo(() => {
    if (layer !== "authz") return null;
    return authzRequests.find((r) => r.intent?.seq === seq || r.result?.seq === seq) ?? null;
  }, [layer, authzRequests, seq]);

  const stepper: QueueStepperProps | undefined = useMemo(() => {
    if (layer === "authz") {
      if (authzRequests.length === 0) return undefined;
      const index = authzRequests.findIndex((r) => r.intent?.seq === seq || r.result?.seq === seq);
      return {
        index,
        total: authzRequests.length,
        hasPrev: index > 0,
        hasNext: index >= 0 && index < authzRequests.length - 1,
        onPrev: () => {
          const prev = index > 0 ? authzRequests[index - 1] : undefined;
          if (prev) openSeq(prev.head.seq);
        },
        onNext: () => {
          const next = index >= 0 ? authzRequests[index + 1] : undefined;
          if (next) openSeq(next.head.seq);
        },
      };
    }
    if (!execRows || execRows.length === 0) return undefined;
    const index = execRows.findIndex((r) => r.seq === seq);
    return {
      index,
      total: execRows.length,
      hasPrev: index > 0,
      hasNext: index >= 0 && index < execRows.length - 1,
      onPrev: () => {
        const prev = index > 0 ? execRows[index - 1] : undefined;
        if (prev) openSeq(prev.seq);
      },
      onNext: () => {
        const next = index >= 0 ? execRows[index + 1] : undefined;
        if (next) openSeq(next.seq);
      },
    };
  }, [layer, authzRequests, execRows, seq, openSeq]);

  const [explainForSeq, setExplainForSeq] = useState<number | null>(null);
  const explainOpen = layer === "authz" && explainForSeq === seq;

  const eyebrow = t("audit.detail.title", {
    layer: t(layer === "exec" ? "audit.layer.exec" : "audit.layer.authz"),
    seq,
  });

  const headerTitle = activeRecord ? (
    <span className="font-mono text-base font-semibold text-fg">{activeRecord.op}</span>
  ) : (
    eyebrow
  );

  const headerBadge =
    layer === "exec" && activeRecord ? (
      <ResultBadge result={execResult(activeRecord as ExecRecord)} />
    ) : layer === "authz" && activeAuthzRequest ? (
      <ResultBadge result={requestResult(activeAuthzRequest)} />
    ) : null;

  const canExplain = layer === "authz" && Boolean(activeRecord);

  return (
    <QueueDrawer
      open
      onOpenChange={(next) => {
        if (!next) close();
      }}
      title={headerTitle}
      eyebrow={activeRecord ? eyebrow : undefined}
      badge={headerBadge}
      stepper={stepper}
      extraHint={
        <span className="inline-flex items-center gap-1">
          <Kbd>C</Kbd>
          <span>{t("common.copy")}</span>
        </span>
      }
      footerActions={
        canExplain ? (
          <Button
            size="sm"
            variant="ghost"
            icon={<Scale aria-hidden className="size-3.5" />}
            onClick={() => setExplainForSeq((prev) => (prev === seq ? null : seq))}
          >
            {t("audit.detail.explainNow")}
          </Button>
        ) : undefined
      }
    >
      {layer === "exec" && data.exec ? (
        <ResourceView resource={data.exec}>
          {(rows) => (
            <Entry
              layer="exec"
              seq={seq}
              rows={rows}
              paged={data.exec as PagedDomainResult<ExecRecord>}
              search={search}
              explainOpen={false}
            />
          )}
        </ResourceView>
      ) : layer === "authz" && data.authz ? (
        <ResourceView resource={data.authz}>
          {(rows) => (
            <Entry
              layer="authz"
              seq={seq}
              rows={rows}
              paged={data.authz as PagedDomainResult<DecisionRecord>}
              search={search}
              explainOpen={explainOpen}
            />
          )}
        </ResourceView>
      ) : null}
    </QueueDrawer>
  );
}

type Paging = Pick<PagedDomainResult<unknown>, "hasMore" | "loadingMore" | "moreError" | "loadMore">;

function Entry({
  layer,
  seq,
  rows,
  paged,
  search,
  explainOpen,
}: {
  layer: "authz" | "exec";
  seq: number;
  rows: readonly (DecisionRecord | ExecRecord)[];
  paged: Paging;
  search: AuditSearch;
  explainOpen: boolean;
}) {
  const { t } = useI18n();
  const found = rows.find((x) => x.seq === seq);
  const oldest = rows.reduce<number>((m, x) => Math.min(m, x.seq), Infinity);
  const chase = !found && oldest > seq && paged.hasMore && !paged.loadingMore && paged.moreError === undefined;
  const { loadMore } = paged;
  useEffect(() => {
    if (chase) loadMore();
  }, [chase, loadMore, rows.length]);
  if (found)
    return layer === "exec" ? (
      <ExecDetail record={found as ExecRecord} records={rows as readonly ExecRecord[]} />
    ) : (
      <AuthzDetail
        record={found as DecisionRecord}
        records={rows as readonly DecisionRecord[]}
        search={search}
        explainOpen={explainOpen}
      />
    );
  if (chase || paged.loadingMore) return <p className="text-sm text-fg-tertiary">{t("common.loading")}</p>;
  return <p className="text-sm text-fg-tertiary">{t("audit.detail.missing", { seq, n: rows.length })}</p>;
}

/** 规则编号给人看的名字，悬停看原编号 */
function Rule({ rule }: { rule: string }) {
  const { t } = useI18n();
  return <span title={rule}>{ruleLabel(rule, t)}</span>;
}

function AuditFacts({
  ts,
  account,
  via,
  target,
}: {
  ts: number;
  account: string;
  via: ReactNode;
  target: string;
}) {
  const { t, format } = useI18n();
  return (
    <QueueFacts
      items={[
        { label: t("audit.col.time"), value: format.dateTime(unixSeconds(ts), { seconds: true }), mono: true },
        { label: t("audit.col.account"), value: <AccountLabel account={account} /> },
        { label: t("audit.col.entry"), value: via },
        { label: t("audit.col.target"), value: target || "—", mono: Boolean(target), copyValue: target || undefined },
      ]}
    />
  );
}

function AuthzDetail({
  record,
  records,
  search,
  explainOpen,
}: {
  record: DecisionRecord;
  records: readonly DecisionRecord[];
  search: AuditSearch;
  explainOpen: boolean;
}) {
  const i18n = useI18n();
  const { t } = i18n;
  const request = useMemo(
    () => pairRequests(records).find((r) => r.intent?.seq === record.seq || r.result?.seq === record.seq),
    [records, record.seq],
  );
  const intent = request?.intent;
  const result = request?.result;

  return (
    <>
      <AuditFacts
        ts={record.ts}
        account={record.account}
        via={<EntryLabel via={record.via} />}
        target={record.target}
      />

      <Phases intent={intent} result={result} current={record.seq} search={search} />

      <QueueSection title={t("audit.detail.group.decision")} icon={<Gavel aria-hidden />} borderTop={false}>
        <QueueFieldList
          items={[
            { label: t("audit.detail.decision"), value: intent?.decision, mono: true },
            { label: t("audit.detail.rule"), value: intent?.rule ? <Rule rule={intent.rule} /> : null },
            {
              label: t("audit.detail.reason"),
              value: intent?.reasonCode ? reasonText(intent.reasonCode, i18n) : null,
            },
            { label: t("audit.detail.detail"), value: intent?.detail, mono: true },
            { label: t("audit.detail.roles"), value: intent?.roles.length ? intent.roles.join(" + ") : null, mono: true },
            {
              label: t("audit.detail.revision"),
              value: intent?.authzRevision ? String(intent.authzRevision) : null,
              mono: true,
            },
          ]}
        />
      </QueueSection>

      <QueueSection title={t("audit.detail.group.request")} icon={<Fingerprint aria-hidden />}>
        <QueueFieldList
          items={[
            { label: t("audit.col.request"), value: record.requestId, mono: true, copyValue: record.requestId },
            {
              label: t("audit.detail.requestSha"),
              value: record.requestSha ? <FingerprintText value={record.requestSha} compact /> : null,
            },
            { label: t("audit.detail.outcome"), value: result?.outcome, mono: true },
            { label: t("audit.detail.code"), value: result?.code, mono: true },
            {
              label: t("audit.detail.exec"),
              value: result?.execSeq ? (
                <AppLink
                  to="/governance/audit/$layer/$seq"
                  params={{ layer: "exec", seq: String(result.execSeq) }}
                  search={{ ...search, layer: "exec" }}
                  className="inline-flex items-center gap-1 font-mono text-xs text-accent-fg underline-offset-4 hover:underline"
                >
                  {t("audit.detail.execLink", { seq: result.execSeq })}
                </AppLink>
              ) : null,
            },
          ]}
        />
      </QueueSection>

      {ops[record.op as keyof typeof ops]?.sensitive ? (
        <SavedProjection body={savedRequestBody(record, records)} />
      ) : null}

      {explainOpen ? (
        <QueueSection title={t("audit.detail.explainNow")} icon={<Scale aria-hidden />}>
          <p className="text-xs leading-relaxed text-fg-tertiary">{t("audit.detail.explainNote")}</p>
          <ExplainCard need={{ op: record.op as OpName, ...(record.account ? { account: record.account } : {}) }} />
        </QueueSection>
      ) : null}

      <ChainSection record={record} records={records} />
    </>
  );
}

function ExecDetail({ record, records }: { record: ExecRecord; records: readonly ExecRecord[] }) {
  const i18n = useI18n();
  const { t } = i18n;
  return (
    <>
      <AuditFacts
        ts={record.ts}
        account={record.account}
        via={<EntryLabel via={record.via} />}
        target={record.target}
      />

      <QueueSection title={t("audit.detail.group.decision")} icon={<Gavel aria-hidden />} borderTop={false}>
        <QueueFieldList
          items={[
            { label: t("audit.detail.decision"), value: record.decision, mono: true },
            { label: t("audit.detail.rule"), value: record.rule ? <Rule rule={record.rule} /> : null },
            {
              label: t("audit.detail.reason"),
              value: record.reasonCode ? reasonText(record.reasonCode, i18n) : null,
            },
            { label: t("audit.detail.detail"), value: record.detail, mono: true },
            { label: t("audit.detail.outcome"), value: record.outcome, mono: true },
            { label: t("audit.detail.code"), value: record.code, mono: true },
          ]}
        />
      </QueueSection>

      <QueueSection title={t("audit.detail.group.process")} icon={<Cpu aria-hidden />}>
        <QueueFieldList
          items={[
            { label: t("audit.col.request"), value: record.requestId, mono: true, copyValue: record.requestId },
            { label: t("audit.col.opId"), value: record.opId, mono: true, copyValue: record.opId },
            { label: t("audit.detail.delegate"), value: record.delegate, mono: true },
            { label: t("audit.detail.uid"), value: record.uid !== undefined ? String(record.uid) : null, mono: true },
            { label: t("audit.detail.pid"), value: record.pid ? String(record.pid) : null, mono: true },
            
            {
              label: t("audit.detail.requestSha"),
              value: record.requestSha ? <FingerprintText value={record.requestSha} compact /> : null,
            },
          ]}
        />
      </QueueSection>

      {ops[record.op as keyof typeof ops]?.sensitive ? (
        <SavedProjection body={savedRequestBody(record, records)} />
      ) : null}

      <ChainSection record={record} records={records} />
    </>
  );
}

/** 敏感请求在审计里保存的投影：敏感字段不会入库，这里直接展示保存下来的部分（与协议同构，不提供明文查看）。 */
function SavedProjection({ body }: { body: string }) {
  const { t } = useI18n();
  const formatted = formatProjection(body);
  return (
    <QueueSection title={t("audit.detail.projection")} icon={<Fingerprint aria-hidden />}>
      {formatted ? (
        <QueueCodeBlock code={formatted} note={t("audit.detail.sensitiveOmitted")} defaultOpen />
      ) : (
        <p className="text-xs leading-relaxed text-fg-tertiary">{t("audit.detail.sensitiveOmitted")}</p>
      )}
    </QueueSection>
  );
}

/** 同一个请求的意图和结果：清爽分段轨道，无厚重双层矩形框 */
function Phases({
  intent,
  result,
  current,
  search,
}: {
  intent?: DecisionRecord;
  result?: DecisionRecord;
  current: number;
  search: AuditSearch;
}) {
  const { t } = useI18n();
  return (
    <div className="flex flex-col gap-2">
      <p className="type-overline">{t("audit.detail.phases")}</p>
      <div className="flex items-center gap-2 rounded-lg bg-inset/65 p-1">
        <PhaseNode
          label={t("audit.detail.intent")}
          record={intent}
          sub={intent ? `#${intent.seq} · ${intent.decision}` : "—"}
          active={intent?.seq === current}
          search={search}
        />
        <ArrowRight aria-hidden className="size-3.5 shrink-0 text-fg-disabled" />
        <PhaseNode
          label={t("audit.detail.resultPhase")}
          record={result}
          sub={result ? `#${result.seq} · ${result.outcome}` : "—"}
          active={result?.seq === current}
          search={search}
        />
      </div>
    </div>
  );
}

function PhaseNode({
  label,
  record,
  sub,
  active,
  search,
}: {
  label: string;
  record?: DecisionRecord;
  sub: string;
  active: boolean;
  search: AuditSearch;
}) {
  const cls = clsx(
    "flex min-w-0 flex-1 flex-col gap-0.5 rounded-md px-3 py-1.5 transition-colors duration-fast",
    active ? "bg-selected text-fg shadow-[inset_0_0_0_1px_var(--color-accent)]" : "text-fg-secondary hover:bg-hover",
  );
  const body = (
    <>
      <span className="text-xs font-medium">{label}</span>
      <span className="truncate font-mono text-2xs tabular-nums text-fg-tertiary">{sub}</span>
    </>
  );
  if (!record || active) return <div className={cls}>{body}</div>;
  return (
    <AppLink
      to="/governance/audit/$layer/$seq"
      params={{ layer: "authz", seq: String(record.seq) }}
      search={{ ...search }}
      className={cls}
    >
      {body}
    </AppLink>
  );
}

/** 哈希链相邻校验：无厚重外框，断链默认展开，正常默认折叠以保持首屏清爽 */
function ChainSection({
  record,
  records,
}: {
  record: { seq: number; prevHash: string; hash: string };
  records: readonly { seq: number; prevHash: string; hash: string }[];
}) {
  const { t } = useI18n();
  const links = useMemo(() => chainLinks(records), [records]);
  const state = links.get(record.seq) ?? "edge";
  const next = records.find((r) => r.seq === record.seq + 1);
  const nextState = next ? links.get(next.seq) : undefined;
  const [open, setOpen] = useState(state === "broken");
  const Icon = state === "broken" ? Link2Off : Link2;

  return (
    <QueueSection
      title={t("audit.detail.chain")}
      icon={<Icon aria-hidden className={state === "broken" ? "text-state-danger" : undefined} />}
      aside={
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className={clsx(
            "inline-flex items-center gap-1 rounded-sm px-1.5 py-0.5 text-2xs transition-colors hover:bg-hover",
            state === "broken" ? "text-state-danger" : "text-fg-tertiary hover:text-fg",
          )}
        >
          <span>{t(("audit.detail.chain." + state) as "audit.detail.chain.linked")}</span>
          {open ? <ChevronDown aria-hidden className="size-3.5" /> : <ChevronRight aria-hidden className="size-3.5" />}
        </button>
      }
    >
      {open ? (
        <ol className="relative flex flex-col gap-3 pl-5 before:absolute before:bottom-2 before:left-[5px] before:top-2 before:w-px before:bg-[linear-gradient(var(--brand-ribbon-start),transparent)] before:opacity-50">
          <ChainNode
            label={t("audit.detail.prevHash")}
            hash={record.prevHash}
            tone={state === "broken" ? "danger" : "muted"}
          />
          <ChainNode label={"#" + record.seq + " · " + t("audit.detail.hash")} hash={record.hash} tone="current" />
          {next ? (
            <ChainNode
              label={"#" + next.seq}
              hash={next.hash}
              tone={nextState === "broken" ? "danger" : "muted"}
            />
          ) : null}
        </ol>
      ) : null}
    </QueueSection>
  );
}

function ChainNode({
  label,
  hash,
  tone,
}: {
  label: string;
  hash: string;
  tone: "current" | "muted" | "danger";
}) {
  return (
    <li className="relative">
      <span
        aria-hidden
        className={clsx(
          "absolute -left-5 top-1.5 size-2.5 rounded-full border-2",
          tone === "current"
            ? "border-fg bg-accent shadow-[0_0_8px_var(--color-accent-glow)]"
            : tone === "danger"
              ? "border-state-danger bg-page"
              : "border-line-strong bg-page",
        )}
      />
      <p
        className={clsx(
          "mb-1 text-xs",
          tone === "danger" ? "text-state-danger" : tone === "current" ? "text-fg-secondary" : "text-fg-tertiary",
        )}
      >
        {label}
      </p>
      <FingerprintText value={hash} compact />
    </li>
  );
}
