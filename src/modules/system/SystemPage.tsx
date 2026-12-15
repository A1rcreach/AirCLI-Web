import { RefreshCw } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import { formatDuration } from "../../i18n/format";
import { PageScaffold } from "../../layout/PageScaffold";
import { Badge } from "../../components/base/Badge";
import { Button } from "../../components/base/Button";
import { Card, CardBody, CardHeader } from "../../components/base/Card";
import { Fields } from "../../components/composite/Fields";
import { ResourceView } from "../../components/composite/ResourceView";
import { useResource } from "../../primitive/async";
import { AppLink } from "../../routing";
import { useSystemSource } from "./system-source-context";

/**
 * /system：系统信息（只读，system.config.show）。守护进程与 CTL 服务的配置文件设置、链路证书代次。
 * 配置文件的设置改文件后重启生效，网页不改；运行时能改的设置是 setting.* 的 system 项，只在设置面板里改，这里只给入口。
 */
export function SystemPage() {
  const { t, locale } = useI18n();
  const source = useSystemSource();
  const info = useResource((signal) => source.show(signal), [source]);
  const title = t("module.system");
  const none = <span className="text-fg-tertiary">{t("system.none")}</span>;
  return (
    <PageScaffold
      title={title}
      description={t("module.system.desc")}
      eyebrow={t("nav.group.system")}
      regionLabel={title}
      actions={
        <Button icon={<RefreshCw aria-hidden className="size-3.5" />} onClick={info.reload}>
          {t("common.refresh")}
        </Button>
      }
    >
      <ResourceView resource={info}>
        {(s) => (
          <div className="flex flex-col gap-5">
            <div className="grid grid-cols-1 gap-4 compact:grid-cols-2">
              <Card as="section">
                <CardHeader title={t("system.daemon")} />
                <CardBody>
                  <Fields
                    items={[
                      [t("system.daemon.root"), s.daemon.root, { mono: true }],
                      [t("system.daemon.socket"), s.daemon.socket, { mono: true }],
                      [t("system.daemon.unitDir"), s.daemon.unitDir, { mono: true }],
                      [t("system.daemon.ctlUnit"), s.daemon.ctlUnit || none, { mono: Boolean(s.daemon.ctlUnit) }],
                      [t("system.daemon.ctlUser"), s.daemon.ctlUser || none, { mono: Boolean(s.daemon.ctlUser) }],
                    ]}
                  />
                </CardBody>
              </Card>
              <Card as="section">
                <CardHeader title={t("system.ctl")} />
                <CardBody>
                  {s.ctl.configured ? (
                    <Fields
                      items={[
                        [t("system.ctl.readOnly"), s.ctl.readOnly ? <Badge key="r" tone="warning" dot>{t("system.ctl.readOnlyOn")}</Badge> : <span key="r" className="text-fg-secondary">{t("system.ctl.readOnlyOff")}</span>],
                        [t("system.ctl.sessionTtl"), formatDuration(locale, s.ctl.sessionTtl)],
                        [t("system.ctl.link"), s.ctl.linkMode + " · " + s.ctl.linkListen, { mono: true }],
                        [t("system.ctl.oidcIssuer"), s.ctl.oidcIssuer || none, { mono: Boolean(s.ctl.oidcIssuer) }],
                        [t("system.ctl.remoteCli"), s.ctl.remoteCliListen ? s.ctl.remoteCliListen + " · " + t("system.ctl.sessionFor", { d: formatDuration(locale, s.ctl.remoteCliSessionTtl) }) : t("system.ctl.remoteCliOff"), { mono: Boolean(s.ctl.remoteCliListen) }],
                      ]}
                    />
                  ) : (
                    <p className="text-sm text-fg-tertiary">{t("system.ctl.unconfigured")}</p>
                  )}
                </CardBody>
              </Card>
            </div>
            <Card as="section">
              <CardHeader title={t("system.links")} />
              <CardBody className="flex flex-col gap-3">
                <p className="text-xs text-fg-tertiary">{t("system.links.desc")}</p>
                {s.links.length ? (
                  <ul className="flex flex-wrap gap-3">
                    {s.links.map((l) => (
                      <li key={l.link} className="flex items-baseline gap-3 rounded-md border border-line-subtle bg-inset px-4 py-2">
                        <span className="font-mono text-sm text-fg">{l.link}</span>
                        <span className="text-xs text-fg-tertiary">{t("system.links.generation")}</span>
                        <span className="type-metric text-fg">{l.generation}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-fg-tertiary">{t("system.links.none")}</p>
                )}
              </CardBody>
            </Card>
            <p className="text-xs text-fg-tertiary">
              {t("system.runtime.desc")}{" "}
              <AppLink to="/settings" className="text-accent-fg hover:underline">
                {t("system.runtime.settingsLink")}
              </AppLink>
            </p>
          </div>
        )}
      </ResourceView>
    </PageScaffold>
  );
}
