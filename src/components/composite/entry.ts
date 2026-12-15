/** 入口：web、web:plugin:<id>、cli、cli-remote、oidc；空表示 CTL 自己的后台主体 */
export type Entry = "web" | "plugin" | "cli" | "cli-remote" | "oidc" | "system" | "other";

export function entryOf(via: string): Entry {
  if (via === "") return "system";
  if (via === "web" || via === "cli" || via === "cli-remote" || via === "oidc") return via;
  if (via.startsWith("web:plugin:")) return "plugin";
  return "other";
}
