import { RefreshCw } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import type { Locale } from "../../i18n/locale";
import { formatDateTime, formatDuration } from "../../i18n/format";
import { PageScaffold } from "../../layout/PageScaffold";
import { Badge } from "../../components/base/Badge";
import { Button } from "../../components/base/Button";
import { Card, CardBody, CardHeader } from "../../components/base/Card";
import { DataTable, type Column } from "../../components/composite/DataTable";
import { Fields } from "../../components/composite/Fields";
import { ResourceView } from "../../components/composite/ResourceView";
import { useResource } from "../../primitive/async";
import { AppLink } from "../../routing";
import { useSystemSource } from "./system-source-context";
import type { RuntimeSetting } from "./source";

/** 带单位的设置值：键名以 _seconds 结尾的按时长显示，其余原样 */
const settingText = (locale: Locale, key: string, v: number) => (key.endsWith("_seconds") ? formatDuration(locale, v) : String(v));

/**
 * /system：系统信息（只读）。守护进程与 CTL 服务的配置文件设置、链路证书代次、运行时设置的当前值。
 * 配置文件的设置改文件后重启生效，网页不改；运行时设置的修改入口在设置面板，不在这里另开一套。
 */
export function SystemPage() {
  const { t, locale } = useI18n();
  const source = useSystemSource();
  const info = useResource((signal) => source.show(signal), [source]);
  const value = (key: string, v: number) => settingText(locale, key, v);
  const title = t("module.system");
  const none = <span className="text-fg-tertiary">{t("system.none")}</span>;
  const columns: Column<RuntimeSetting>[] = [
    {
      key: "key",
      header: t("system.col.key"),
      cell: (s) => (
        <span className="flex flex-col gap-0.5">
          <span className="font-mono text-xs text-fg">{s.key}</span>
          {s.note ? <span className="text-xs text-fg-tertiary">{s.note}</span> : null}
        </span>
      ),
    },
    {
      key: "current",
      header: t("system.col.current"),
      cell: (s) => (
        <span className="flex items-center gap-2 whitespace-nowrap">
          <span className="font-mono text-sm text-fg">{value(s.key, s.current)}</span>
          {s.current !== s.default ? <Badge tone="accent">{t("system.changed")}</Badge> : null}
        </span>
      ),
    },
    { key: "default", header: t("system.col.default"), cell: (s) => <span className="whitespace-nowrap font-mono text-xs text-fg-secondary">{value(s.key, s.default)}</span> },
    { key: "range", header: t("system.col.range"), cell: (s) => <span className="whitespace-nowrap font-mono text-xs text-fg-tertiary">{value(s.key, s.min) + " – " + value(s.key, s.max)}</span> },
    { key: "updated", header: t("system.col.updated"), cell: (s) => (s.updatedBy ? <span className="whitespace-nowrap text-xs text-fg-tertiary">{s.updatedBy + " · " + formatDateTime(locale, s.updatedAt)}</span> : <span className="text-xs text-fg-tertiary">{t("system.default")}</span>) },
  ];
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
            <section className="flex flex-col gap-3">
              <div>
                <p className="type-label text-fg">{t("system.runtime")}</p>
                <p className="mt-1 text-xs text-fg-tertiary">
                  {t("system.runtime.desc")}{" "}
                  <AppLink to="/settings" className="text-accent-fg hover:underline">
                    {t("system.runtime.settingsLink")}
                  </AppLink>
                </p>
              </div>
              <DataTable label={t("system.runtime")} columns={columns} rows={s.runtime} rowKey={(r) => r.key} empty={t("system.runtime.empty")} />
            </section>
          </div>
        )}
      </ResourceView>
    </PageScaffold>
  );
}
