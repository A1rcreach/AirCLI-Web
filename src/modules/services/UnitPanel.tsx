import { useI18n } from "../../i18n/i18n-context";
import { ScrollRegion } from "../../layout/ScrollRegion";
import { ResourceView } from "../../components/composite/ResourceView";
import { useResource } from "../../primitive/async";
import { describeCause, useAvailability } from "../../access";
import { useServiceDetail } from "./service-detail-context";
import { useServicesSource } from "./services-source-context";
import { RUNTIME_PANELS } from "./model";

/**
 * systemd 专属面板（/services/$name/x/systemd.unit）：airctl 写在 unit 上的 drop-in 原文（service.unit，只有管理员能读）。
 * 厂商原件不在这里：它的路径和 drop-in 清单在概览里（native.systemd）。
 */
export function UnitPanel({ panel }: { panel: string }) {
  const { t } = useI18n();
  const { detail } = useServiceDetail();
  const a = useAvailability("service.unit");
  const known = (RUNTIME_PANELS[detail.info.runtime] ?? []).includes(panel);
  return (
    <ScrollRegion label={t("services.tab.unit")} restorationId="services.tab">
      <div className="p-6">
        {!known ? (
          <p className="text-sm text-fg-tertiary">{t("services.panel.unknown", { panel })}</p>
        ) : a.state === "unavailable" ? (
          <p className="text-sm text-fg-tertiary">{describeCause(a.cause, t)}</p>
        ) : a.state === "pending" ? null : (
          <UnitText name={detail.info.name} />
        )}
      </div>
    </ScrollRegion>
  );
}

function UnitText({ name }: { name: string }) {
  const { t } = useI18n();
  const source = useServicesSource();
  const unit = useResource((signal) => source.unit(name, signal), [source, name]);
  return (
    <ResourceView resource={unit}>
      {(u) => (
        <section aria-label={t("services.unit.dropIn")} className="flex flex-col gap-3">
          <header className="flex items-baseline justify-between gap-3">
            <h3 className="text-sm font-medium text-fg-secondary">{t("services.unit.dropIn")}</h3>
            <span className="font-mono text-xs text-fg-tertiary">{u.unit}</span>
          </header>
          {u.text ? (
            <pre className="overflow-x-auto rounded-lg border border-line-subtle bg-inset p-4 font-mono text-xs leading-5">
              {u.text.split("\n").map((line, i) => (
                <div key={i} className="flex gap-4">
                  <span className="w-6 shrink-0 select-none text-right text-fg-disabled">{i + 1}</span>
                  <IniLine line={line} />
                </div>
              ))}
            </pre>
          ) : (
            <p className="text-sm text-fg-tertiary">{t("services.unit.empty")}</p>
          )}
        </section>
      )}
    </ResourceView>
  );
}

/** unit 文件的一行：节名、注释、键 = 值分别着色 */
function IniLine({ line }: { line: string }) {
  if (/^\s*\[.*\]\s*$/.test(line)) return <span className="font-semibold text-accent-fg">{line}</span>;
  if (/^\s*[#;]/.test(line)) return <span className="text-fg-tertiary italic">{line}</span>;
  const eq = line.indexOf("=");
  if (eq > 0)
    return (
      <span>
        <span className="text-fg">{line.slice(0, eq)}</span>
        <span className="text-fg-tertiary">=</span>
        <span className="text-fg-secondary">{line.slice(eq + 1)}</span>
      </span>
    );
  return <span className="text-fg-secondary">{line || " "}</span>;
}
