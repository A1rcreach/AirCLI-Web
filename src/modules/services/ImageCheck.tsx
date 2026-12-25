import { useState } from "react";
import { clsx } from "clsx";
import { ArrowUpCircle, CheckCircle2, RefreshCw } from "lucide-react";
import { errorDetail, showBackendText } from "../../i18n/backend-text";
import { useI18n } from "../../i18n/i18n-context";
import { describeCause, useAvailability } from "../../access";
import { Tooltip } from "../../components/base/Tooltip";
import type { ExtImageCheckResult } from "../../contract/contract";
import { useSources } from "../../app/sources-context";
import { useTargetHostCapability } from "../../app/host-capability";
import type { Service } from "./source";

/**
 * 概况里的镜像名，旁边是 image.check 的结果：手动点“检查更新”才去问仓库（不定时请求，避免频繁访问仓库）。
 * 有新版本时是“有更新”徽标，悬停看本机与仓库的摘要；只是提示，更新要拉取镜像再重建。
 * 能力描述符说不能查（Podman、按摘要固定的镜像）时按钮置灰并写原因。
 */
export function ImageFact({ service: s, image }: { service: Service; image: string }) {
  const i18n = useI18n();
  const { t, text } = i18n;
  const { services: source } = useSources();
  const sup = s.capabilities?.ext["image.check"];
  const hostCap = useTargetHostCapability("docker");
  const a = useAvailability("service.ext.docker.image.check", s.name);
  const [state, setState] = useState<{ busy: boolean; result: ExtImageCheckResult | null; error: string }>({ busy: false, result: null, error: "" });
  const reason = hostCap.reason ?? (sup && !sup.ok ? showBackendText(sup.reason, text) : a.state === "unavailable" ? describeCause(a.cause, i18n) : undefined);
  const check = () => {
    setState({ ...state, busy: true, error: "" });
    source.imageCheck(s.name).then(
      (result) => setState({ busy: false, result, error: "" }),
      (err: unknown) => setState({ busy: false, result: null, error: errorDetail(err, text) }),
    );
  };
  const r = state.result;
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <span>{image}</span>
      {!sup ? null : r ? (
        <Tooltip content={<span className="font-mono text-2xs">{t("services.image.digests", { local: r.local[0] ?? "—", remote: r.remote || "—" })}</span>}>
          <span tabIndex={0} className={clsx("inline-flex h-5 items-center gap-1 rounded-full px-2 font-sans text-2xs font-medium", r.update ? "bg-accent-soft text-accent-fg shadow-[0_0_12px_var(--color-accent-glow)]" : "bg-state-success-soft text-state-success")}>
            {r.update ? <ArrowUpCircle aria-hidden className="size-3" /> : <CheckCircle2 aria-hidden className="size-3" />}
            {r.update ? t("services.image.update") : t("services.image.current")}
          </span>
        </Tooltip>
      ) : (
        <Tooltip content={reason || state.error || t("services.image.checkHint")}>
          <button
            type="button"
            aria-disabled={reason ? true : undefined}
            onClick={reason || state.busy ? undefined : check}
            className={clsx("inline-flex h-5 items-center gap-1 rounded-full border border-line-subtle px-2 font-sans text-2xs text-fg-secondary", reason ? "cursor-not-allowed opacity-60" : "hover:border-line hover:text-fg")}
          >
            <RefreshCw aria-hidden className={clsx("size-3", state.busy && "animate-spin")} />
            {state.error ? t("services.image.retry") : t("services.image.check")}
          </button>
        </Tooltip>
      )}
      {r ? (
        <Tooltip content={reason || t("services.image.recheck")}>
          <button type="button" aria-label={t("services.image.recheck")} aria-disabled={reason ? true : undefined} onClick={reason || state.busy ? undefined : check} className={clsx("rounded-full p-0.5 text-fg-tertiary", reason ? "cursor-not-allowed opacity-60" : "hover:text-fg")}>
            <RefreshCw aria-hidden className={clsx("size-3", state.busy && "animate-spin")} />
          </button>
        </Tooltip>
      ) : null}
    </span>
  );
}
