import { app } from "./zh-CN/app";
import { nav } from "./zh-CN/nav";
import { module } from "./zh-CN/module";
import { page } from "./zh-CN/page";
import { shell } from "./zh-CN/shell";
import { access } from "./zh-CN/access";
import { confirm } from "./zh-CN/confirm";
import { settings } from "./zh-CN/settings";
import { template } from "./zh-CN/template";
import { inbox } from "./zh-CN/inbox";
import { status } from "./zh-CN/status";
import { command } from "./zh-CN/command";
import { dialog } from "./zh-CN/dialog";
import { toast } from "./zh-CN/toast";
import { field } from "./zh-CN/field";
import { select } from "./zh-CN/select";
import { session } from "./zh-CN/session";
import { login } from "./zh-CN/login";
import { error } from "./zh-CN/error";
import { common } from "./zh-CN/common";
import { terminal } from "./zh-CN/terminal";
import { audit } from "./zh-CN/audit";
import { entry } from "./zh-CN/entry";
import { action } from "./zh-CN/action";
import { cert } from "./zh-CN/cert";
import { identity } from "./zh-CN/identity";
import { monitor } from "./zh-CN/monitor";
import { services } from "./zh-CN/services";
import { system } from "./zh-CN/system";
import { overview } from "./zh-CN/overview";
import { sites } from "./zh-CN/sites";
import { runtimes } from "./zh-CN/runtimes";
import { panel } from "./zh-CN/panel";
import { events } from "./zh-CN/events";
import { contract } from "./zh-CN/contract";
import { nodes } from "./zh-CN/nodes";
import { state } from "./zh-CN/state";
import { jit } from "./zh-CN/jit";
import { sso } from "./zh-CN/sso";
import { tokens } from "./zh-CN/tokens";
import { split } from "./zh-CN/split";
import { dashboard } from "./zh-CN/dashboard";
import { perf } from "./zh-CN/perf";
import { hostUsers } from "./zh-CN/host-users";
import { hostGroups } from "./zh-CN/host-groups";
import { alertDelivery } from "./zh-CN/alert-delivery";
import { backups } from "./zh-CN/backups";
import { configVersion } from "./zh-CN/config-version";
import { topology } from "./zh-CN/topology";

export const zhCN = {
  ...app,
  ...nav,
  ...module,
  ...page,
  ...shell,
  ...access,
  ...confirm,
  ...settings,
  ...template,
  ...inbox,
  ...status,
  ...command,
  ...dialog,
  ...toast,
  ...field,
  ...select,
  ...session,
  ...login,
  ...error,
  ...common,
  ...terminal,
  ...audit,
  ...entry,
  ...action,
  ...cert,
  ...identity,
  ...monitor,
  ...services,
  ...system,
  ...overview,
  ...sites,
  ...runtimes,
  ...panel,
  ...events,
  ...contract,
  ...nodes,
  ...state,
  ...jit,
  ...sso,
  ...tokens,
  ...split,
  ...dashboard,
  ...perf,
  ...hostUsers,
  ...hostGroups,
  ...alertDelivery,
  ...backups,
  ...configVersion,
  ...topology,
} as const;

export type ZhCNMessageKey = keyof typeof zhCN;
