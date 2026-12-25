import type { zhCN } from "./zh-CN";

import { app } from "./en/app";
import { nav } from "./en/nav";
import { module } from "./en/module";
import { page } from "./en/page";
import { shell } from "./en/shell";
import { access } from "./en/access";
import { confirm } from "./en/confirm";
import { settings } from "./en/settings";
import { template } from "./en/template";
import { inbox } from "./en/inbox";
import { status } from "./en/status";
import { command } from "./en/command";
import { dialog } from "./en/dialog";
import { toast } from "./en/toast";
import { field } from "./en/field";
import { select } from "./en/select";
import { session } from "./en/session";
import { login } from "./en/login";
import { error } from "./en/error";
import { common } from "./en/common";
import { terminal } from "./en/terminal";
import { audit } from "./en/audit";
import { entry } from "./en/entry";
import { action } from "./en/action";
import { cert } from "./en/cert";
import { identity } from "./en/identity";
import { monitor } from "./en/monitor";
import { services } from "./en/services";
import { system } from "./en/system";
import { overview } from "./en/overview";
import { sites } from "./en/sites";
import { runtimes } from "./en/runtimes";
import { panel } from "./en/panel";
import { events } from "./en/events";
import { contract } from "./en/contract";
import { nodes } from "./en/nodes";
import { state } from "./en/state";
import { jit } from "./en/jit";
import { sso } from "./en/sso";
import { tokens } from "./en/tokens";
import { split } from "./en/split";
import { dashboard } from "./en/dashboard";
import { perf } from "./en/perf";
import { hostUsers } from "./en/host-users";
import { hostGroups } from "./en/host-groups";
import { alertDelivery } from "./en/alert-delivery";
import { backups } from "./en/backups";
import { configVersion } from "./en/config-version";
import { topology } from "./en/topology";

export const en: Record<keyof typeof zhCN, string> = {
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
};
