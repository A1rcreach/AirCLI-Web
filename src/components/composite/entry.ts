/** 入口（后端 via）：cli、remote-cli、web、web:plugin:<id>、oidc、system（控制服务自己的内部任务；旧记录可能为空） */
export type Entry = "web" | "plugin" | "cli" | "remote-cli" | "oidc" | "system" | "other";

export function entryOf(via: string): Entry {
  if (via === "" || via === "system") return "system";
  if (via === "web" || via === "cli" || via === "remote-cli" || via === "oidc") return via;
  if (via.startsWith("web:plugin:")) return "plugin";
  return "other";
}
