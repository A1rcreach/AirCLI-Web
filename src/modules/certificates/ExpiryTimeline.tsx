import { clsx } from "clsx";
import { useI18n } from "../../i18n/i18n-context";
import { daysUntil } from "../../i18n/format";
import { AppLink, useCurrentHostId } from "../../navigation";
import { BREAKPOINTS } from "../../primitive/viewport";
import { useViewportWidth } from "../../runtime/viewport";
import { Card, CardBody, CardHeader } from "../../components/base/Card";
import { expiryTier } from "./model";
import { ExpiryBadge } from "./labels";
import type { SiteCert } from "./source";
import { unixSeconds } from "../../primitive/time";

const SPAN = 90;

/**
 * 到期时间线：宽屏是未来 90 天的紧凑水平轴；窄屏改成按到期远近排列的列表。
 */
export function ExpiryTimeline({ certs, now, className }: { certs: readonly SiteCert[]; now: number; className?: string }) {
  const narrow = useViewportWidth() < BREAKPOINTS.narrow;
  return narrow ? <TimelineList certs={certs} now={now} className={className} /> : <TimelineAxis certs={certs} now={now} className={className} />;
}

function TimelineList({ certs, now, className }: { certs: readonly SiteCert[]; now: number; className?: string }) {
  const { t } = useI18n();
  const hostId = useCurrentHostId();
  const sorted = [...certs].sort((a, b) => a.notAfter - b.notAfter);
  return (
    <Card as="section" aria-label={t("cert.timeline")} className={className}>
      <CardHeader title={t("cert.timeline")} description={t("cert.timelineSpan", { n: SPAN })} />
      <CardBody className="flex flex-col gap-1 !p-0">
        <ol className="divide-y divide-line-subtle">
          {sorted.map((c) => {
            const tier = expiryTier(c.notAfter, now);
            const d = daysUntil(unixSeconds(c.notAfter), unixSeconds(now));
            return (
              <li key={c.name}>
                <AppLink
                  to="/hosts/$hostId/certificates/$name"
                  params={{ hostId, name: c.name }}
                  className="flex min-h-11 items-center gap-3 px-4 py-2.5 transition-colors duration-fast hover:bg-hover active:bg-pressed"
                >
                  <span
                    aria-hidden
                    className={clsx(
                      "size-2.5 shrink-0 rounded-full",
                      tier === "expired" || tier === "d7" ? "bg-state-danger" : tier === "d14" ? "bg-state-warning" : tier === "d30" ? "bg-state-info" : "bg-state-success",
                    )}
                  />
                  <span className="min-w-0 flex-1 font-mono text-sm font-medium text-fg">{c.name}</span>
                  <span className="shrink-0 font-mono text-xs text-fg-tertiary">{d < 0 ? t("cert.today") : d + "d"}</span>
                  <ExpiryBadge notAfter={c.notAfter} now={now} />
                </AppLink>
              </li>
            );
          })}
        </ol>
      </CardBody>
    </Card>
  );
}

function TimelineAxis({ certs, now, className }: { certs: readonly SiteCert[]; now: number; className?: string }) {
  const { t } = useI18n();
  const hostId = useCurrentHostId();
  const pos = (c: SiteCert) => Math.min(Math.max(daysUntil(unixSeconds(c.notAfter), unixSeconds(now)), -1), SPAN + 1);
  const pct = (d: number) => ((d + 1) / (SPAN + 2)) * 100;
  const sorted = [...certs].sort((a, b) => a.notAfter - b.notAfter);
  return (
    <section
      aria-label={t("cert.timeline")}
      className={clsx(
        "hairline-top flex flex-col justify-between overflow-hidden rounded-(--card-radius) border border-(--card-border) bg-(--card-bg) px-4 pb-3 pt-2.5 shadow-(--card-shadow)",
        className,
      )}
    >
      <div className="mb-4 flex items-center justify-between gap-2">
        <p className="type-overline">{t("cert.timeline")}</p>
        <p className="font-mono text-2xs text-fg-tertiary">{t("cert.timelineSpan", { n: SPAN })}</p>
      </div>
      <div className="relative mx-2 h-11">
        <div className="absolute inset-x-0 top-5 h-1 overflow-hidden rounded-full bg-inset">
          <div className="absolute inset-y-0 left-0 bg-state-danger/70" style={{ width: pct(7) + "%" }} />
          <div className="absolute inset-y-0 bg-state-warning/60" style={{ left: pct(7) + "%", width: pct(14) - pct(7) + "%" }} />
          <div className="absolute inset-y-0 bg-state-info/40" style={{ left: pct(14) + "%", width: pct(30) - pct(14) + "%" }} />
          <div className="absolute inset-y-0 bg-[linear-gradient(90deg,var(--brand-ribbon-start),transparent)] opacity-30" style={{ left: pct(30) + "%", right: 0 }} />
        </div>
        {[0, 7, 14, 30, 60, 90].map((d) => (
          <span key={d} aria-hidden className="absolute top-7 -translate-x-1/2 font-mono text-[calc(10px*var(--font-scale))] text-fg-tertiary" style={{ left: pct(d) + "%" }}>
            {d === 0 ? t("cert.today") : d + "d"}
          </span>
        ))}
        <ol>
          {sorted.map((c, i) => {
            const tier = expiryTier(c.notAfter, now);
            return (
              <li key={c.name} className="absolute top-0 -translate-x-1/2" style={{ left: pct(pos(c)) + "%" }}>
                <AppLink to="/hosts/$hostId/certificates/$name" params={{ hostId, name: c.name }} className="group flex flex-col items-center">
                  <span
                    className={clsx(
                      "mb-0.5 whitespace-nowrap rounded-sm px-1 font-mono text-[calc(10px*var(--font-scale))] leading-3.5 text-fg-secondary group-hover:text-fg",
                      i % 2 ? "-translate-y-3" : "",
                    )}
                  >
                    {c.name}
                  </span>
                  <span
                    className={clsx(
                      "size-2.5 rounded-full border-2 border-page shadow-[0_0_0_1px_var(--color-border-default)] transition-transform group-hover:scale-125",
                      tier === "expired" || tier === "d7" ? "bg-state-danger" : tier === "d14" ? "bg-state-warning" : tier === "d30" ? "bg-state-info" : "bg-state-success",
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
