import { useI18n } from "../../i18n/i18n-context";
import type { PluginState } from "./model";
import { contentSecurityPolicy, effectivePermissions, sandboxAttribute } from "./permissions";
import { useGlobalAllow } from "./global-allow";

/**
 * 宿主渲染插件页：只按有效权限（已批准 ∩ 全局允许 ∩ 当前声明）生成 sandbox 与 CSP；有效权限一变 key 跟着变，iframe 重建并重载。
 * 插件停用或首装未启用时只显示原因，不渲染 iframe。CSP 由 CTL 在 /plugin-assets/ 响应头里下发同一份，iframe 的 csp 属性是第二道约束。
 */
export function PluginFrame({ plugin, path = "index.html" }: { plugin: PluginState; path?: string }) {
  const { t } = useI18n();
  const allow = useGlobalAllow();
  if (plugin.state !== "enabled") {
    return (
      <div role="status" className="flex flex-1 items-center justify-center rounded-lg border border-dashed border-line-subtle p-8 text-center text-sm text-fg-secondary">
        {t(`plugins.disabled.${plugin.disabledReason ?? "admin"}`)}
      </div>
    );
  }
  const effective = effectivePermissions(plugin.manifest, plugin.records, allow);
  const sandbox = sandboxAttribute(effective);
  const csp = contentSecurityPolicy(effective);
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <p className="font-mono text-[11px] text-fg-tertiary">{t("plugins.effective", { sandbox })}</p>
      <iframe
        key={sandbox + csp}
        title={t("plugins.frame.title", { name: plugin.manifest.name })}
        src={`/plugin-assets/${encodeURIComponent(plugin.manifest.id)}/${path}`}
        sandbox={sandbox}
        {...{ csp }}
        referrerPolicy="no-referrer"
        className="min-h-64 flex-1 rounded-lg border border-line-subtle bg-page"
      />
    </div>
  );
}
