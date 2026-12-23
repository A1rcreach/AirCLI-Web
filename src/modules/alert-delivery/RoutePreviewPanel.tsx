import { useState } from "react";
import { Compass, Play, Plus, Trash2 } from "lucide-react";
import type { NotifyChannelInfo, NotifyRouteInfo, NotifyRoutePreviewResult } from "../../contract/contract";
import { useI18n } from "../../i18n/i18n-context";
import { Badge } from "../../components/base/Badge";
import { Button } from "../../components/base/Button";
import { usePreviewRouteMutation } from "./query";

interface LabelPair {
  key: string;
  value: string;
}

/** 交互式路由预览器（Dry-Run） */
export function RoutePreviewPanel({
  channelById,
  routeById,
}: {
  channelById: ReadonlyMap<string, NotifyChannelInfo>;
  routeById: ReadonlyMap<string, NotifyRouteInfo>;
}) {
  const { t } = useI18n();
  const previewMut = usePreviewRouteMutation();
  const [previewLabels, setPreviewLabels] = useState<readonly LabelPair[]>([
    { key: "topic", value: "monitor.alert" },
    { key: "severity", value: "critical" },
  ]);
  const [previewFp, setPreviewFp] = useState("");
  const [previewResult, setPreviewResult] = useState<NotifyRoutePreviewResult | null>(null);

  const runPreview = async () => {
    const labels: Record<string, string> = {};
    for (const p of previewLabels) {
      const k = p.key.trim();
      if (k) labels[k] = p.value;
    }
    try {
      const res = await previewMut.runAsync({
        labels,
        ...(previewFp.trim() ? { fingerprint: previewFp.trim() } : {}),
      });
      setPreviewResult(res);
    } catch {
      // useActionMutation 已弹出错误提示
    }
  };

  const updatePreviewLabels = (updater: (prev: readonly LabelPair[]) => readonly LabelPair[]) => {
    setPreviewLabels(updater);
    setPreviewResult(null);
  };

  return (
      <section className="flex flex-col gap-3 rounded-(--card-radius) border border-(--card-border) bg-(--card-bg) p-4 shadow-(--card-shadow)">
        <div className="flex flex-wrap items-start justify-between gap-2 border-b border-line-subtle pb-3">
          <div className="flex items-start gap-2">
            <Compass aria-hidden className="mt-0.5 size-4 shrink-0 text-fg-tertiary" />
            <div>
              <h3 className="text-sm font-medium text-fg">{t("alertDelivery.preview.title")}</h3>
              <p className="text-xs text-fg-tertiary">{t("alertDelivery.preview.desc")}</p>
            </div>
          </div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={previewMut.isPending}
            onClick={() => void runPreview()}
          >
            <Play aria-hidden className="size-3.5" />
            {t("alertDelivery.preview.run")}
          </Button>
        </div>

        <div className="grid grid-cols-1 gap-4 narrow:grid-cols-2">
          <div className="flex flex-col gap-2">
            {previewLabels.map((pair, idx) => (
              <div key={idx} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_auto] items-center gap-1.5">
                <input
                  type="text"
                  value={pair.key}
                  placeholder="label"
                  onChange={(e) =>
                    updatePreviewLabels((prev) => prev.map((p, i) => (i === idx ? { ...p, key: e.target.value } : p)))
                  }
                  className="h-8 rounded-md border border-line bg-page px-2.5 font-mono text-xs text-fg focus:border-accent focus:outline-none"
                />
                <input
                  type="text"
                  value={pair.value}
                  placeholder="value"
                  onChange={(e) =>
                    updatePreviewLabels((prev) => prev.map((p, i) => (i === idx ? { ...p, value: e.target.value } : p)))
                  }
                  className="h-8 rounded-md border border-line bg-page px-2.5 font-mono text-xs text-fg focus:border-accent focus:outline-none"
                />
                <button
                  type="button"
                  aria-label={t("matcher.remove")}
                  onClick={() => updatePreviewLabels((prev) => prev.filter((_, i) => i !== idx))}
                  className="grid size-8 place-items-center rounded-md text-fg-tertiary hover:bg-hover hover:text-state-danger"
                >
                  <Trash2 aria-hidden className="size-3.5" />
                </button>
              </div>
            ))}
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => updatePreviewLabels((prev) => [...prev, { key: "", value: "" }])}
              >
                <Plus aria-hidden className="size-3.5" />
                {t("alertDelivery.preview.addLabel")}
              </Button>
              <input
                type="text"
                value={previewFp}
                placeholder={t("alertDelivery.preview.fingerprint")}
                onChange={(e) => {
                  setPreviewFp(e.target.value);
                  setPreviewResult(null);
                }}
                className="h-8 min-w-0 flex-1 rounded-md border border-line bg-page px-2.5 font-mono text-xs text-fg placeholder:text-fg-tertiary focus:border-accent focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-col gap-2 border-t border-line-subtle pt-3 narrow:border-t-0 narrow:border-l narrow:pt-0 narrow:pl-4">
            {!previewResult ? (
              <p className="text-xs text-fg-tertiary">{t("alertDelivery.preview.desc")}</p>
            ) : previewResult.matched_route_ids.length === 0 ? (
              <div className="flex items-center gap-2 text-xs text-fg-secondary">
                <Badge tone="neutral">{t("alertDelivery.preview.noMatchBadge")}</Badge>
                <span>{t("alertDelivery.preview.noMatch")}</span>
              </div>
            ) : (
              <div className="flex flex-col gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-1.5">
                  {previewResult.silenced ? (
                    <Badge tone="warning" dot>
                      {t("alertDelivery.preview.silenced", { id: previewResult.silence_id ?? "" })}
                    </Badge>
                  ) : null}
                  {previewResult.inhibited ? (
                    <Badge tone="warning" dot>
                      {t("alertDelivery.preview.inhibited", { id: previewResult.inhibit_rule_id ?? "" })}
                    </Badge>
                  ) : null}
                  {!previewResult.silenced && !previewResult.inhibited ? (
                    <Badge tone="success" dot>
                      {t("alertDelivery.preview.active")}
                    </Badge>
                  ) : null}
                </div>
                <div>
                  <span className="text-fg-tertiary">{t("alertDelivery.preview.matchedRoutes")}: </span>
                  <span className="font-medium text-fg">
                    {previewResult.matched_route_ids.map((id) => routeById.get(id)?.name ?? id).join(" → ")}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  <span className="text-fg-tertiary">{t("alertDelivery.preview.targetChannels")}: </span>
                  {previewResult.channel_ids.map((id) => (
                    <Badge key={id} tone="accent">
                      {channelById.get(id)?.name ?? id}
                    </Badge>
                  ))}
                </div>
                <div>
                  <span className="text-fg-tertiary">{t("alertDelivery.preview.groupKey")}: </span>
                  <span className="font-mono text-fg">{previewResult.group_key}</span>
                </div>
                {previewResult.escalate_after_sec && previewResult.escalate_channel_ids?.length ? (
                  <p className="text-fg-secondary">
                    {t("alertDelivery.preview.escalation", {
                      sec: previewResult.escalate_after_sec,
                      channels: previewResult.escalate_channel_ids.map((id) => channelById.get(id)?.name ?? id).join(", "),
                    })}
                  </p>
                ) : null}
              </div>
            )}
          </div>
        </div>
      </section>
  );
}
