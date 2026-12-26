import { useI18n } from "../../i18n/i18n-context";
import { entryOf } from "../../components/composite/entry";

/** 入口：已知的给中文名，插件带插件 ID，其余显示原值（审计记录和登录会话都用它） */
export function EntryLabel({ via }: { via: string }) {
  const { t } = useI18n();
  const e = entryOf(via);
  const name = t(("entry." + e) as "entry.web");
  if (e === "plugin") return <span title={via}>{name + " " + via.slice("web:plugin:".length)}</span>;
  if (e === "other") return <span className="font-mono text-xs">{via}</span>;
  return <span>{name}</span>;
}
