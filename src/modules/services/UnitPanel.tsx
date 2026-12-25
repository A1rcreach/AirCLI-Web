import { useState } from "react";
import { FileDiff } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import { ScrollRegion } from "../../layout/ScrollRegion";
import { Button } from "../../components/base/Button";
import { ResourceView } from "../../components/composite/ResourceView";
import {
  ConfigPreviewDrawer,
  ConfigVersionTimeline,
  type ConfigHistorySource,
  type ConfigPreviewAdapter,
  type ConfigPreviewRequest,
} from "../../components/composite/config-version";
import { Segmented } from "../../components/base/Segmented";
import { useHostQuery, useActionMutation, queryKeys, queryMatchers } from "../../api";
import { useSources } from "../../app/sources-context";
import { describeCause, useAvailability } from "../../access";
import { useCurrentHostId } from "../../routing";
import { useServiceDetail } from "./service-detail-context";

/**
 * systemd 专属面板（/services/$name/x/systemd.unit）：
 * - 展示 airctl 写在 unit 上的 drop-in 原文（service.unit）；
 * - 「预演并应用」拉起纯配置变更预演门禁，并以「当前内容 / 变更历史」切换展示只读变更历史时间线（不提供回滚）（service.unit.{history,show,preview,apply}）。
 */
export function UnitPanel() {
  const i18n = useI18n();
  const { t } = i18n;
  const { detail } = useServiceDetail();
  const a = useAvailability("service.unit");
  return (
    <ScrollRegion label={t("services.tab.systemd.unit")} restorationId="services.tab">
      <div className="p-4 narrow:p-6">
        {a.state === "unavailable" ? (
          <p className="text-sm text-fg-tertiary">{describeCause(a.cause, i18n)}</p>
        ) : a.state === "pending" ? null : (
          <UnitText name={detail.info.name} />
        )}
      </div>
    </ScrollRegion>
  );
}

function UnitText({ name }: { name: string }) {
  const { t } = useI18n();
  const hostId = useCurrentHostId();
  const { services: source } = useSources();
  const unit = useHostQuery((n) => queryKeys.host.services.unit(n, name), (signal) => source.unit(name, signal));
  const applyUnit = useActionMutation({
    mutationFn: (params: Parameters<typeof source.unitApply>[0]) => source.unitApply(params),
    errorToast: false,
    invalidate: [queryMatchers.hostServiceDetail(name)],
  });
  const previewAvail = useAvailability("service.unit.preview", name);

  const [pane, setPane] = useState<"content" | "history">("content");
  const [previewRequest, setPreviewRequest] = useState<ConfigPreviewRequest | null>(null);
  const [historyRefresh, setHistoryRefresh] = useState(0);
  const scopeKey = (hostId ?? "local") + ":unit:" + name;

  const historySource: ConfigHistorySource = {
    domain: "systemd_unit",
    targetLabel: name,
    path: unit.data?.unit,
    scopeKey,
    resource: name,
    historyOp: "service.unit.history",
    fetchHistory: (params, signal) => source.unitHistory(name, params, signal),
    fetchVersion: (revision, signal) => source.unitShow(name, revision, signal),
  };

  const previewAdapter: ConfigPreviewAdapter = {
    domain: "systemd_unit",
    targetLabel: name,
    path: unit.data?.unit,
    scopeKey,
    resource: name,
    previewOp: "service.unit.preview",
    writeOp: "service.unit.apply",
    fetchPreview: (_req, signal) => source.unitPreview({ name }, signal),
    commit: (_req, plan, note) =>
      applyUnit.runAsync({
        name,
        expect_revision: plan.expected_revision,
        expect_sha256: plan.expected_sha256,
        note: note || undefined,
      }),
  };

  return (
    <ResourceView resource={unit}>
      {(u) => (
        <section aria-label={t("services.unit.dropIn")} className="flex flex-col gap-3">
          <header className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <h3 className="text-sm font-medium text-fg-secondary">{t("services.unit.dropIn")}</h3>
              <span className="font-mono text-xs text-fg-tertiary">{u.unit}</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Segmented
                label={t("configVersion.view.switcher")}
                value={pane}
                onValueChange={setPane}
                options={[
                  { value: "content", label: t("configVersion.view.content") },
                  { value: "history", label: t("configVersion.history.title") },
                ]}
              />
              {previewAvail.state === "available" ? (
                <Button
                  variant="primary"
                  size="sm"
                  icon={<FileDiff aria-hidden className="size-3.5" />}
                  onClick={() => setPreviewRequest({ kind: "current" })}
                >
                  {t("configVersion.entry.previewApply")}
                </Button>
              ) : null}
            </div>
          </header>
          {pane === "history" ? (
            <ConfigVersionTimeline source={historySource} refreshToken={historyRefresh} />
          ) : u.text ? (
            <pre className="overflow-x-auto rounded-lg border border-line-subtle bg-inset px-3 py-3 font-mono text-xs leading-5 narrow:p-4">
              {u.text.split("\n").map((line, i) => (
                <div key={i} className="flex gap-3 narrow:gap-4">
                  <span className="w-6 shrink-0 select-none text-right text-fg-disabled">{i + 1}</span>
                  <IniLine line={line} />
                </div>
              ))}
            </pre>
          ) : (
            <p className="text-sm text-fg-tertiary">{t("services.unit.empty")}</p>
          )}
          <ConfigPreviewDrawer
            open={previewRequest !== null}
            onClose={() => setPreviewRequest(null)}
            adapter={{ ...previewAdapter, onCommitted: () => setHistoryRefresh((n) => n + 1) }}
            request={previewRequest}
          />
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
