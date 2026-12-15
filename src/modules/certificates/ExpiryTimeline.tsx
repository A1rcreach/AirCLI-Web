import { clsx } from "clsx";
import { useI18n } from "../../i18n/i18n-context";
import { daysUntil } from "../../i18n/format";
import { AppLink } from "../../routing";
import { expiryTier } from "./model";
import type { SiteCert } from "./source";

const SPAN = 90;

/**
 * 到期时间线：未来 90 天一条轴，7 / 14 / 30 天三档底色；每张证书一个节点，超过 90 天的收在右端，过期的收在左端。
 * 节点是链接（进详情），名字直接标在节点旁，读屏按列表读。
 */
export function ExpiryTimeline({ certs, now }: { certs: readonly SiteCert[]; now: number }) {
  const { t } = useI18n();
  const pos = (c: SiteCert) => Math.min(Math.max(daysUntil(c.notAfter, now), -1), SPAN + 1);
  const pct = (d: number) => ((d + 1) / (SPAN + 2)) * 100;
  const sorted = [...certs].sort((a, b) => a.notAfter - b.notAfter);
  return (
    <section aria-label={t("cert.timeline")} className="rounded-lg border border-line-subtle bg-surface px-5 pb-4 pt-3">
      <div className="mb-8 flex items-center justify-between">
        <p className="type-overline">{t("cert.timeline")}</p>
        <p className="font-mono text-xs text-fg-tertiary">{t("cert.timelineSpan", { n: SPAN })}</p>
      </div>
      <div className="relative h-14">
        {/* 分档底色 */}
        <div aria-hidden className="absolute inset-x-0 top-5 h-1.5 overflow-hidden rounded-full bg-pressed">
          <div className="absolute inset-y-0 left-0 bg-state-danger/70" style={{ width: pct(7) + "%" }} />
          <div className="absolute inset-y-0 bg-state-warning/60" style={{ left: pct(7) + "%", width: pct(14) - pct(7) + "%" }} />
          <div className="absolute inset-y-0 bg-state-info/40" style={{ left: pct(14) + "%", width: pct(30) - pct(14) + "%" }} />
          <div className="absolute inset-y-0 bg-[linear-gradient(90deg,var(--brand-contrail),transparent)] opacity-30" style={{ left: pct(30) + "%", right: 0 }} />
        </div>
        {[0, 7, 14, 30, 60, 90].map((d) => (
          <span key={d} aria-hidden className="absolute top-9 -translate-x-1/2 font-mono text-[calc(10px*var(--font-scale))] text-fg-tertiary" style={{ left: pct(d) + "%" }}>
            {d === 0 ? t("cert.today") : d + "d"}
          </span>
        ))}
        <ol>
          {sorted.map((c, i) => {
            const tier = expiryTier(c.notAfter, now);
            return (
              <li key={c.name} className="absolute top-0 -translate-x-1/2" style={{ left: pct(pos(c)) + "%" }}>
                <AppLink to="/certificates/$name" params={{ name: c.name }} className="group flex flex-col items-center">
                  <span className={clsx("mb-1 whitespace-nowrap rounded-sm px-1 font-mono text-[calc(10px*var(--font-scale))] leading-4 text-fg-secondary group-hover:text-fg", i % 2 ? "-translate-y-4" : "")}>{c.name}</span>
                  <span
                    className={clsx(
                      "size-3 rounded-full border-2 border-page shadow-[0_0_0_1px_var(--color-border-default)] transition-transform group-hover:scale-125",
                      tier === "expired" || tier === "d7" ? "bg-state-danger" : tier === "d14" ? "bg-state-warning" : tier === "d30" ? "bg-state-info" : "bg-[var(--brand-contrail)]",
                    )}
                  />
                </AppLink>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
