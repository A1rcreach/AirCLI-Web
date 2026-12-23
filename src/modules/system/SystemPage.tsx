import { RefreshCw } from "lucide-react";
import * as m from "motion/react-m";
import { useI18n } from "../../i18n/i18n-context";
import { formatDuration } from "../../i18n/format";
import { PageScaffold } from "../../layout/PageScaffold";
import { Badge } from "../../components/base/Badge";
import { Button } from "../../components/base/Button";
import { Card, CardBody, CardHeader } from "../../components/base/Card";
import { Fields } from "../../components/composite/Fields";
import { ResourceView } from "../../components/composite/ResourceView";
import { useHostQuery, queryKeys } from "../../api";
import { useSources } from "../../app/sources-context";
import { AppLink } from "../../routing";
import { KpiTile, MetricIcon } from "../../components/visual";
import { SPRING_SNAPPY } from "../../primitive/motion";

/**
 * /system：系统信息（只读，system.config.show）。主机代理与控制服务的配置文件设置、内部通道证书代次。
 * 配置文件的设置改文件后重启生效，网页不改；运行时能改的设置是 setting.* 的 system 项，只在设置面板里改，这里只给入口。
 */
export function SystemPage() {
  const { t, locale } = useI18n();
  const source = useSources().system;
  const info = useHostQuery((n) => queryKeys.host.system.config(n), (signal) => source.show(signal));
  const status = useHostQuery((n) => queryKeys.host.system.status(n), (signal) => source.status(signal));
  const health = useHostQuery((n) => queryKeys.host.system.health(n), (signal) => source.health(signal));
  const title = t("module.system");
  const none = <span className="text-fg-tertiary">{t("system.none")}</span>;
  return (
    <PageScaffold
      title={title}
      description={t("module.system.desc")}
      eyebrow={t("nav.host.group.system")}
      regionLabel={title}
      actions={
        <Button
          size="sm"
          icon={<RefreshCw aria-hidden className="size-3.5" />}
          onClick={() => {
            void info.reload();
            void status.reload();
            void health.reload();
          }}
        >
          {t("common.refresh")}
        </Button>
      }
    >
      <ResourceView resource={info}>
        {(s) => (
          <div className="flex flex-col gap-5">
            <m.section
              aria-label={title}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={SPRING_SNAPPY}
              className="grid grid-cols-2 gap-2.5 narrow:grid-cols-4"
            >
              <KpiTile
                label={t("system.agent")}
                value={s.agent.controlUnit || "aircli"}
                icon="hosts"
                iconTinted
              />
              <KpiTile
                label={t("system.control.readOnly")}
                value={s.control.configured ? (s.control.readOnly ? t("system.control.readOnlyOn") : t("system.control.readOnlyOff")) : "—"}
                tone={s.control.readOnly ? "warning" : "success"}
                icon="security"
                iconTinted
              />
              <KpiTile
                label={t("system.control.channel")}
                value={s.control.configured ? s.control.channelMode.toUpperCase() : "—"}
                icon="network"
                iconTinted
              />
              <KpiTile
                label={t("system.channels")}
                value={s.channels.length}
                tone="accent"
                icon="certificates"
                iconTinted
              />
              <KpiTile
                label={t("system.status")}
                value={status.data ? t("system.status.count", { n: (status.data.services ?? []).length }) : "—"}
                icon="hosts"
                iconTinted
              />
              <KpiTile
                label={t("system.health")}
                value={health.data ? t("system.health.ops", { n: health.data.operations }) : "—"}
                icon="security"
                iconTinted
              />
            </m.section>
            <div className="grid grid-cols-1 gap-4 compact:grid-cols-2">
              <Card as="section" className="surface-hero surface-chamfer-sm hairline-top">
                <CardHeader title={<span className="inline-flex items-center gap-2"><MetricIcon kind="hosts" tinted size="sm" />{t("system.agent")}</span>} />
                <CardBody>
                  <Fields
                    items={[
                      [t("system.agent.root"), s.agent.root, { mono: true }],
                      [t("system.agent.socket"), s.agent.socket, { mono: true }],
                      [t("system.agent.unitDir"), s.agent.unitDir, { mono: true }],
                      [t("system.agent.controlUnit"), s.agent.controlUnit || none, { mono: Boolean(s.agent.controlUnit) }],
                      [t("system.agent.controlUser"), s.agent.controlUser || none, { mono: Boolean(s.agent.controlUser) }],
                    ]}
                  />
                </CardBody>
              </Card>
              <Card as="section" className="surface-hero surface-chamfer-sm hairline-top">
                <CardHeader title={<span className="inline-flex items-center gap-2"><MetricIcon kind="hub" tinted size="sm" />{t("system.control")}</span>} />
                <CardBody>
                  {s.control.configured ? (
                    <Fields
                      items={[
                        [t("system.control.readOnly"), s.control.readOnly ? <Badge key="r" tone="warning" dot>{t("system.control.readOnlyOn")}</Badge> : <span key="r" className="text-fg-secondary">{t("system.control.readOnlyOff")}</span>],
                        [t("system.control.sessionTtl"), formatDuration(locale, s.control.sessionTtl)],
                        [t("system.control.channel"), s.control.channelMode + " · " + s.control.channelListen, { mono: true }],
                        [t("system.control.oidcIssuer"), s.control.oidcIssuer || none, { mono: Boolean(s.control.oidcIssuer) }],
                        [t("system.control.remoteCli"), s.control.remoteCliListen ? s.control.remoteCliListen + " · " + t("system.control.sessionFor", { d: formatDuration(locale, s.control.remoteCliSessionTtl) }) : t("system.control.remoteCliOff"), { mono: Boolean(s.control.remoteCliListen) }],
                      ]}
                    />
                  ) : (
                    <p className="text-sm text-fg-tertiary">{t("system.control.unconfigured")}</p>
                  )}
                </CardBody>
              </Card>
            </div>
            <Card as="section" className="hairline-top">
              <CardHeader title={<span className="inline-flex items-center gap-2"><MetricIcon kind="certificates" tinted size="sm" />{t("system.channels")}</span>} />
              <CardBody className="flex flex-col gap-3">
                <p className="text-xs text-fg-tertiary">{t("system.channels.desc")}</p>
                {s.channels.length ? (
                  <ul className="flex flex-wrap gap-3">
                    {s.channels.map((l) => (
                      <li key={l.channel} className="flex items-baseline gap-3 rounded-md border border-line-subtle bg-inset px-4 py-2">
                        <span className="font-mono text-sm text-fg">{l.channel}</span>
                        <span className="text-xs text-fg-tertiary">{t("system.channels.generation")}</span>
                        <span className="type-metric text-fg">{l.generation}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-fg-tertiary">{t("system.channels.none")}</p>
                )}
              </CardBody>
            </Card>
            <p className="text-xs text-fg-tertiary">
              {t("system.runtime.desc")}{" "}
              <AppLink to="/governance/settings" className="text-accent-fg hover:underline">
                {t("system.runtime.settingsLink")}
              </AppLink>
            </p>
          </div>
        )}
      </ResourceView>
    </PageScaffold>
  );
}
