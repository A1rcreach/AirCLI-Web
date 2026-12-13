import { useEffect, useState } from "react";
import { useI18n } from "../../i18n/i18n-context";
import { usePluginSource } from "./plugin-source-context";
import type { PluginState } from "./model";
import { PluginFrame } from "./PluginFrame";
import { PluginsPage } from "./PluginsPage";
import type { PluginsSearch } from "./search";

/** 路由装配点：两个插件路由共用应用注入的插件数据源。 */
export function PluginsRoutePage({ search }: { search: PluginsSearch }) {
  const source = usePluginSource();
  return <PluginsPage source={source} search={search} />;
}

/** /plugins/$id/$：宿主渲染插件页；$ 为插件内部路径。 */
export function PluginFrameRoutePage({ id, path }: { id: string; path: string }) {
  const { t } = useI18n();
  const source = usePluginSource();
  const [plugin, setPlugin] = useState<PluginState | null | undefined>(undefined);
  useEffect(() => {
    void source.list().then((list) => setPlugin(list.find((p) => p.manifest.id === id) ?? null));
  }, [source, id]);
  if (plugin === undefined) return null;
  return (
    <div className="flex min-h-0 flex-1 flex-col p-6">
      {plugin ? <PluginFrame plugin={plugin} path={path || "index.html"} /> : <p role="status" className="text-sm text-fg-tertiary">{t("plugins.notFound", { id })}</p>}
    </div>
  );
}
