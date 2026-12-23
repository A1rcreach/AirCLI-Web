import { DEFAULT_RETENTION_POLICY, type RetentionPolicy } from "../../primitive/retention";
import { assertNever, type BackupPolicy, type MisfirePolicy, type SourceKind } from "./model";

export interface PolicyFormState {
  name: string;
  source_kind: SourceKind;
  node_id: string;
  service_name: string;
  mounts_text: string;
  paths_text: string;
  target_id: string;
  schedule_expr: string;
  timezone: string;
  misfire_policy: MisfirePolicy;
  verify_schedule_expr: string;
  restore_drill_days: string;
  failure_alert_threshold: string;
  retention: RetentionPolicy;
  enabled: boolean;
}

export function emptyPolicyForm(defaultTargetId = ""): PolicyFormState {
  return {
    name: "",
    source_kind: "hub_control",
    node_id: "",
    service_name: "",
    mounts_text: "",
    paths_text: "",
    target_id: defaultTargetId,
    schedule_expr: "0 3 * * *",
    timezone: "UTC",
    misfire_policy: "skip",
    verify_schedule_expr: "",
    restore_drill_days: "30",
    failure_alert_threshold: "2",
    retention: { ...DEFAULT_RETENTION_POLICY },
    enabled: false,
  };
}

export function formFromPolicy(p: BackupPolicy): PolicyFormState {
  return {
    name: p.name,
    source_kind: p.source_kind,
    node_id: p.node_id ?? "",
    service_name: p.source_spec.service_name ?? "",
    mounts_text: (p.source_spec.mounts ?? []).join("\n"),
    paths_text: (p.source_spec.paths ?? []).join("\n"),
    target_id: p.target_id,
    schedule_expr: p.schedule_expr,
    timezone: p.timezone,
    misfire_policy: p.misfire_policy,
    verify_schedule_expr: p.verify_schedule_expr ?? "",
    restore_drill_days: String(p.restore_drill_days),
    failure_alert_threshold: String(p.failure_alert_threshold),
    retention: { ...p.retention },
    enabled: p.enabled,
  };
}

export function sourceKindLabelKey(kind: SourceKind) {
  switch (kind) {
    case "hub_control":
      return "backups.sourceKind.hub_control" as const;
    case "service_docker":
      return "backups.sourceKind.service_docker" as const;
    case "service_systemd_dir":
      return "backups.sourceKind.service_systemd_dir" as const;
    case "host_paths":
      return "backups.sourceKind.host_paths" as const;
    default:
      return assertNever(kind);
  }
}

export function splitLines(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
}
