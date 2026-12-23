import type { BadgeTone } from "../../components/base/Badge";
import type {
  BackupTarget,
  ConditionalCreate,
  NetworkScope,
  RetentionLockMode,
  TargetKind,
  TransferMode,
} from "./model";
import { assertNever, type ProbeState } from "./model";

export interface TargetFormState {
  name: string;
  kind: TargetKind;
  transfer_mode: TransferMode;
  node_id: string;
  network_scope: NetworkScope;
  conditional_create: ConditionalCreate;
  retention_lock_mode: RetentionLockMode;
  s3_lock_mode: "governance" | "compliance";
  s3_lock_days: string;
  generate_target_key: boolean;
  enabled: boolean;
  // S3
  s3_endpoint: string;
  s3_bucket: string;
  s3_region: string;
  s3_prefix: string;
  s3_addressing: "virtual" | "path";
  s3_access_key: string;
  s3_secret_key: string;
  s3_session_token: string;
  // SFTP
  sftp_host: string;
  sftp_port: string;
  sftp_username: string;
  sftp_path: string;
  sftp_prefix: string;
  sftp_host_key_pins: string;
  sftp_auth: "private_key" | "password";
  sftp_private_key: string;
  sftp_passphrase: string;
  sftp_password: string;
  // Filesystem
  fs_path: string;
  fs_prefix: string;
}

export function emptyTargetForm(): TargetFormState {
  return {
    name: "",
    kind: "s3",
    transfer_mode: "hub_relay",
    node_id: "",
    network_scope: "public",
    conditional_create: "required",
    retention_lock_mode: "none",
    s3_lock_mode: "governance",
    s3_lock_days: "30",
    generate_target_key: true,
    enabled: false,
    s3_endpoint: "",
    s3_bucket: "",
    s3_region: "us-east-1",
    s3_prefix: "",
    s3_addressing: "virtual",
    s3_access_key: "",
    s3_secret_key: "",
    s3_session_token: "",
    sftp_host: "",
    sftp_port: "22",
    sftp_username: "",
    sftp_path: "",
    sftp_prefix: "",
    sftp_host_key_pins: "",
    sftp_auth: "private_key",
    sftp_private_key: "",
    sftp_passphrase: "",
    sftp_password: "",
    fs_path: "",
    fs_prefix: "",
  };
}

export function formFromTarget(tgt: BackupTarget): TargetFormState {
  const base = emptyTargetForm();
  base.name = tgt.name;
  base.kind = tgt.kind;
  base.transfer_mode = tgt.transfer_mode;
  base.node_id = tgt.node_id ?? "";
  base.network_scope = tgt.network_scope;
  base.conditional_create = tgt.conditional_create;
  base.retention_lock_mode = tgt.retention_lock.mode;
  if (tgt.retention_lock.mode === "s3_object_lock") {
    base.s3_lock_mode = tgt.retention_lock.lock_mode;
    base.s3_lock_days = String(tgt.retention_lock.days);
  }
  base.enabled = tgt.enabled;

  switch (tgt.kind) {
    case "s3":
      base.s3_endpoint = tgt.config.endpoint;
      base.s3_bucket = tgt.config.bucket;
      base.s3_region = tgt.config.region;
      base.s3_prefix = tgt.config.prefix;
      base.s3_addressing = tgt.config.addressing;
      break;
    case "sftp":
      base.sftp_host = tgt.config.host;
      base.sftp_port = String(tgt.config.port);
      base.sftp_username = tgt.config.username;
      base.sftp_path = tgt.config.path;
      base.sftp_prefix = tgt.config.prefix;
      base.sftp_host_key_pins = tgt.config.host_key_pins.join("\n");
      base.sftp_auth = tgt.config.auth;
      break;
    case "filesystem":
      base.fs_path = tgt.config.path;
      base.fs_prefix = tgt.config.prefix;
      break;
    default:
      assertNever(tgt);
  }
  return base;
}

/** 探测状态 → 徽标色调 */
export function probeTone(state: ProbeState): BadgeTone {
  switch (state) {
    case "passed":
      return "success";
    case "failed":
      return "danger";
    case "unprobed":
      return "neutral";
    default:
      return assertNever(state);
  }
}
