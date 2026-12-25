import { RefreshCcw } from "lucide-react";
import { showBackendText } from "../../i18n/backend-text";
import { useI18n } from "../../i18n/i18n-context";
import { ScrollRegion } from "../../layout/ScrollRegion";
import { describeCause, useAvailability } from "../../access";
import { Button } from "../../components/base/Button";
import { Fields } from "../../components/composite/Fields";
import { HostCapabilityNotice } from "../../components/composite/HostCapabilityNotice";
import { ResourceView } from "../../components/composite/ResourceView";
import { useHostQuery, queryKeys } from "../../api";
import { useSources } from "../../app/sources-context";
import { useTargetHostCapability } from "../../app/host-capability";
import { panelRead, servicePanels } from "./ext";
import { panelOf, type PanelKind } from "./panels";
import { PANEL_POLL_MS } from "./model";
import type { PanelCell, PanelData } from "./panels";
import { useServiceDetail } from "./service-detail-context";
import { TerminalPanel } from "./TerminalPanel";
import { fromUnixMillis } from "../../primitive/time";

/**
 * 运行时声明的面板（capabilities.panels）：后端只说种类（table、kv、logs），前端按种类画，不认运行时。
 * 内容是填充它的那个扩展读（读的结果怎样整理成表格或键值见 panels.ts）；那个读现在不能做时（能力描述符 ext 里）写原因。
 * 表格与键值定时重读，日志手动刷新（整段导出，不轮询）；终端是经会话通道的交互会话，见 TerminalPanel。
 */
export function ExtPanel({ panel }: { panel: string }) {
  const i18n = useI18n();
  const { t, tOr, text } = i18n;
  const { detail } = useServiceDetail();
  const s = detail.info;
  const p = servicePanels(s).find((x) => x.id === panel);
  const title = p ? tOr(p.title, p.title) : panel;
  const read = panelRead(s, panel);
  const hostCap = useTargetHostCapability(s.runtime);
  const a = useAvailability(panelOf(panel)?.readOp ?? "service.show", s.name);
  if (p?.kind === "terminal")
    return (
      <div className="flex h-full min-h-0 flex-col p-3 narrow:p-6">
        <TerminalPanel service={s} panel={p} />
      </div>
    );
  return (
    <ScrollRegion label={title} restorationId="services.tab">
      <div className="p-4 narrow:p-6">
        {!p ? (
          <p className="text-sm text-fg-tertiary">{t("services.panel.unknown", { panel })}</p>
        ) : hostCap.blocked ? (
          <HostCapabilityNotice message={hostCap.reason} tone="blocked" />
        ) : !read.ok ? (
          <p className="text-sm text-fg-tertiary">{showBackendText(read.reason, text, t("services.noCaps"))}</p>
        ) : a.state === "unavailable" ? (
          <p className="text-sm text-fg-tertiary">{describeCause(a.cause, i18n)}</p>
        ) : a.state === "pending" ? null : (
          <PanelBody name={s.name} panel={panel} kind={p.kind} title={title} />
        )}
      </div>
    </ScrollRegion>
  );
}

function PanelBody({ name, panel, kind, title }: { name: string; panel: string; kind: PanelKind; title: string }) {
  const i18n = useI18n();
  const { t } = i18n;
  const { services: source } = useSources();
  const data = useHostQuery((n) => queryKeys.host.services.panel(n, name, panel), (signal) => source.panel(name, panel, signal), {
    refetchInterval: kind === "logs" ? false : PANEL_POLL_MS,
  });
  return (
    <section aria-label={title} className="flex flex-col gap-3">
      <header className="flex items-center justify-between gap-3">
        <h3 className="text-sm font-medium text-fg-secondary">{title}</h3>
        {kind === "logs" ? (
          <Button icon={<RefreshCcw aria-hidden className="size-3.5" />} onClick={data.reload}>
            {t("common.refresh")}
          </Button>
        ) : null}
      </header>
      <ResourceView resource={data}>{(d) => <PanelContent panel={panel} data={d} />}</ResourceView>
    </section>
  );
}

function PanelContent({ panel, data }: { panel: string; data: PanelData }) {
  const i18n = useI18n();
  const { t, tOr } = i18n;
  if (data.kind === "table") {
    return data.rows.length === 0 ? (
      <p className="text-sm text-fg-tertiary">{t("services.panel.empty")}</p>
    ) : (
      <div className="overflow-x-auto rounded-lg border border-line-subtle bg-surface">
        <table className="w-full border-collapse font-mono text-xs">
          <thead>
            <tr className="border-b border-line-subtle text-left">
              {data.columns.map((c, i) => (
                <th key={i} scope="col" className="whitespace-nowrap px-3 py-2 font-medium text-fg-tertiary">
                  {typeof c === "string" ? c : tOr("panel." + panel + ".col." + c.key, c.key)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.rows.map((row, i) => (
              <tr key={i} className="border-b border-line-subtle last:border-b-0">
                {row.map((cell, j) => (
                  <td key={j} className="whitespace-nowrap px-3 py-1.5 text-fg-secondary">
                    <Cell value={cell} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }
  if (data.kind === "kv") {
    return (
      <Fields
        items={data.items.map((it) => [tOr("panel." + panel + "." + it.key, it.key), it.value, { mono: true, key: it.key }] as const)}
        className="max-w-md"
      />
    );
  }
  return (
    <>
      {data.cut ? <p className="text-xs text-state-warning">{t("services.panel.cut")}</p> : null}
      {data.text ? <pre className="overflow-x-auto whitespace-pre rounded-lg border border-line-subtle bg-inset p-4 font-mono text-xs leading-5 text-fg-secondary">{data.text}</pre> : <p className="text-sm text-fg-tertiary">{t("services.panel.empty")}</p>}
    </>
  );
}

/** 表格单元格：布尔写是 / 否，时间写本地时间，空的写破折号 */
function Cell({ value }: { value: PanelCell }) {
  const i18n = useI18n();
  const { t, format } = i18n;
  if (typeof value === "boolean") return <>{value ? t("common.yes") : t("common.no")}</>;
  if (value instanceof Date) return <>{format.dateTime(fromUnixMillis(value.getTime()))}</>;
  return <>{value === "" ? "—" : value}</>;
}
