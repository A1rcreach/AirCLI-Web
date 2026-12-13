import { useEffect, useState } from "react";
import { useI18n } from "../../i18n/i18n-context";
import { createFakePluginSource } from "./fake-source";
import type { PluginState } from "./model";
import { PluginFrame } from "./PluginFrame";
import { PluginsPage } from "./PluginsPage";
import type { PluginsSearch } from "./search";

/** 路由装配点：后端插件模块落地前，两个插件路由共用这一个内存数据源（演示用）；CTL 实现就绪后只改这一行。 */
const source = createFakePluginSource();

export function PluginsRoutePage({ search }: { search: PluginsSearch }) {
  return <PluginsPage source={source} search={search} />;
}

/** /plugins/$id/$：宿主渲染插件页；$ 为插件内部路径。 */
export function PluginFrameRoutePage({ id, path }: { id: string; path: string }) {
  const { t } = useI18n();
  const [plugin, setPlugin] = useState<PluginState | null | undefined>(undefined);
  useEffect(() => {
    void source.list().then((list) => setPlugin(list.find((p) => p.manifest.id === id) ?? null));
  }, [id]);
  if (plugin === undefined) return null;
  return (
    <div className="flex min-h-0 flex-1 flex-col p-6">
      {plugin ? <PluginFrame plugin={plugin} path={path || "index.html"} /> : <p role="status" className="text-sm text-fg-tertiary">{t("plugins.notFound", { id })}</p>}
    </div>
  );
}
