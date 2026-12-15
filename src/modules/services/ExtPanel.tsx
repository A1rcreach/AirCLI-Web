import { RefreshCcw } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import type { MessageKey } from "../../i18n/locale";
import { ScrollRegion } from "../../layout/ScrollRegion";
import { describeCause, useAvailability } from "../../access";
import { Button } from "../../components/base/Button";
import { ResourceView } from "../../components/composite/ResourceView";
import { usePoll, useResource } from "../../primitive/async";
import { panelRead, panelOf, servicePanels } from "./ext";
import { PANEL_POLL_MS } from "./model";
import type { PanelData } from "./source";
import { useServiceDetail } from "./service-detail-context";
import { useServicesSource } from "./services-source-context";

/**
 * 运行时声明的面板（capabilities.panels）：后端只说种类（table、logs），前端按种类画，不认运行时。
 * 内容是填充它的那个扩展读；那个读现在不能做时（能力描述符 ext 里）写原因。表格定时重读，日志手动刷新（整段导出，不轮询）。
 */
export function ExtPanel({ panel }: { panel: string }) {
  const { t } = useI18n();
  const { detail } = useServiceDetail();
  const s = detail.info;
  const p = servicePanels(s).find((x) => x.id === panel);
  const title = p ? t(p.title as MessageKey) : panel;
  const read = panelRead(s, panel);
  const a = useAvailability(panelOf(panel)?.readOp ?? "", s.name);
  return (
    <ScrollRegion label={title} restorationId="services.tab">
      <div className="p-6">
        {!p ? (
          <p className="text-sm text-fg-tertiary">{t("services.panel.unknown", { panel })}</p>
        ) : !read.ok ? (
          <p className="text-sm text-fg-tertiary">{read.reason || t("services.noCaps")}</p>
        ) : a.state === "unavailable" ? (
          <p className="text-sm text-fg-tertiary">{describeCause(a.cause, t)}</p>
        ) : a.state === "pending" ? null : (
          <PanelBody name={s.name} panel={panel} kind={p.kind} title={title} />
        )}
      </div>
    </ScrollRegion>
  );
}

function PanelBody({ name, panel, kind, title }: { name: string; panel: string; kind: "table" | "logs"; title: string }) {
  const { t } = useI18n();
  const source = useServicesSource();
  const data = useResource((signal) => source.panel(name, panel, signal), [source, name, panel]);
  usePoll(kind === "table" ? data.reload : () => undefined, PANEL_POLL_MS);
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
      <ResourceView resource={data}>{(d) => <PanelContent data={d} />}</ResourceView>
    </section>
  );
}

function PanelContent({ data }: { data: PanelData }) {
  const { t } = useI18n();
  if (data.kind === "table") {
    return data.rows.length === 0 ? (
      <p className="text-sm text-fg-tertiary">{t("services.panel.empty")}</p>
    ) : (
      <div className="overflow-x-auto rounded-lg border border-line-subtle bg-surface">
        <table className="w-full border-collapse font-mono text-xs">
          <thead>
            <tr className="border-b border-line-subtle text-left">
              {data.titles.map((h) => (
                <th key={h} scope="col" className="whitespace-nowrap px-3 py-2 font-medium text-fg-tertiary">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.rows.map((row, i) => (
              <tr key={i} className="border-b border-line-subtle last:border-b-0">
                {row.map((cell, j) => (
                  <td key={j} className="whitespace-nowrap px-3 py-1.5 text-fg-secondary">
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }
  return (
    <>
      {data.cut ? <p className="text-xs text-state-warning">{t("services.panel.cut")}</p> : null}
      {data.text ? <pre className="overflow-x-auto whitespace-pre rounded-lg border border-line-subtle bg-inset p-4 font-mono text-xs leading-5 text-fg-secondary">{data.text}</pre> : <p className="text-sm text-fg-tertiary">{t("services.panel.empty")}</p>}
    </>
  );
}
