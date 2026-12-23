import type { ControlTransport } from "../../control";
import type {
  BackupPolicyCreateParams,
  BackupPolicyInfo,
  BackupPolicyListResult,
  BackupPolicyPreviewResult,
  BackupPolicyUpdateParams,
  BackupRecoveryKeyConfirmParams,
  BackupRecoveryKeyInfo,
  BackupRecoveryKeyInitParams,
  BackupRecoveryKeyInitResult,
  BackupRecoveryKeyStatusResult,
  BackupRunInfo,
  BackupRunListParams,
  BackupRunListResult,
  BackupSnapshotDrillReportParams,
  BackupSnapshotInfo,
  BackupSnapshotListParams,
  BackupSnapshotListResult,
  BackupStatusResult,
  BackupTargetCreateParams,
  BackupTargetInfo,
  BackupTargetListResult,
  BackupTargetProbeResult,
  BackupTargetUpdateParams,
} from "../../contract/contract";
import {
  decodeBackupPolicy,
  decodeBackupRun,
  decodeBackupSnapshot,
  decodeBackupStatus,
  decodeBackupTarget,
  type BackupPolicy,
  type BackupPolicyPreview,
  type BackupRecoveryKey,
  type BackupRecoveryKeyInit,
  type BackupRecoveryKeyStatus,
  type BackupRun,
  type BackupSnapshot,
  type BackupStatus,
  type BackupTarget,
  type BackupTargetProbe,
} from "./model";

export interface BackupsSource {
  status(signal?: AbortSignal): Promise<BackupStatus>;
  targets(signal?: AbortSignal): Promise<readonly BackupTarget[]>;
  createTarget(params: BackupTargetCreateParams): Promise<BackupTarget>;
  updateTarget(params: BackupTargetUpdateParams): Promise<BackupTarget>;
  deleteTarget(id: string): Promise<void>;
  probeTarget(id: string): Promise<BackupTargetProbe>;

  policies(signal?: AbortSignal): Promise<readonly BackupPolicy[]>;
  createPolicy(params: BackupPolicyCreateParams): Promise<BackupPolicy>;
  updatePolicy(params: BackupPolicyUpdateParams): Promise<BackupPolicy>;
  enablePolicy(id: string): Promise<BackupPolicy>;
  disablePolicy(id: string): Promise<BackupPolicy>;
  deletePolicy(id: string): Promise<void>;
  previewPolicy(id: string, signal?: AbortSignal): Promise<BackupPolicyPreview>;

  runs(params?: BackupRunListParams, signal?: AbortSignal): Promise<readonly BackupRun[]>;
  startRun(policyId: string): Promise<BackupRun>;
  cancelRun(id: string): Promise<void>;

  snapshots(params?: BackupSnapshotListParams, signal?: AbortSignal): Promise<readonly BackupSnapshot[]>;
  verifySnapshot(id: string): Promise<BackupSnapshot>;
  pinSnapshot(id: string): Promise<BackupSnapshot>;
  unpinSnapshot(id: string): Promise<BackupSnapshot>;
  deleteSnapshot(id: string): Promise<void>;
  reportDrill(params: BackupSnapshotDrillReportParams): Promise<BackupSnapshot>;

  recoveryKeyStatus(signal?: AbortSignal): Promise<BackupRecoveryKeyStatus>;
  initRecoveryKey(params: BackupRecoveryKeyInitParams): Promise<BackupRecoveryKeyInit>;
  rotateRecoveryKey(params: BackupRecoveryKeyInitParams): Promise<BackupRecoveryKeyInit>;
  confirmRecoveryKey(params: BackupRecoveryKeyConfirmParams): Promise<BackupRecoveryKey>;
}

export function createControlBackupsSource(transport: ControlTransport): BackupsSource {
  return {
    async status(signal) {
      const r = (await transport.call<BackupStatusResult>("backup.status", {}, { signal })).result;
      return decodeBackupStatus(r);
    },
    async targets(signal) {
      const r = (await transport.call<BackupTargetListResult>("backup.target.list", {}, { signal })).result;
      return (r.targets ?? []).map(decodeBackupTarget);
    },
    async createTarget(params) {
      const r = (await transport.call<BackupTargetInfo>("backup.target.create", params)).result;
      return decodeBackupTarget(r);
    },
    async updateTarget(params) {
      const r = (await transport.call<BackupTargetInfo>("backup.target.update", params)).result;
      return decodeBackupTarget(r);
    },
    async deleteTarget(id) {
      await transport.call("backup.target.delete", { id });
    },
    async probeTarget(id) {
      return (await transport.call<BackupTargetProbeResult>("backup.target.probe", { id })).result;
    },

    async policies(signal) {
      const r = (await transport.call<BackupPolicyListResult>("backup.policy.list", {}, { signal })).result;
      return (r.policies ?? []).map(decodeBackupPolicy);
    },
    async createPolicy(params) {
      const r = (await transport.call<BackupPolicyInfo>("backup.policy.create", params)).result;
      return decodeBackupPolicy(r);
    },
    async updatePolicy(params) {
      const r = (await transport.call<BackupPolicyInfo>("backup.policy.update", params)).result;
      return decodeBackupPolicy(r);
    },
    async enablePolicy(id) {
      const r = (await transport.call<BackupPolicyInfo>("backup.policy.enable", { id })).result;
      return decodeBackupPolicy(r);
    },
    async disablePolicy(id) {
      const r = (await transport.call<BackupPolicyInfo>("backup.policy.disable", { id })).result;
      return decodeBackupPolicy(r);
    },
    async deletePolicy(id) {
      await transport.call("backup.policy.delete", { id });
    },
    async previewPolicy(id, signal) {
      return (await transport.call<BackupPolicyPreviewResult>("backup.policy.preview", { id }, { signal })).result;
    },

    async runs(params = {}, signal) {
      const r = (await transport.call<BackupRunListResult>("backup.run.list", params, { signal })).result;
      return (r.runs ?? []).map(decodeBackupRun);
    },
    async startRun(policyId) {
      const r = (await transport.call<BackupRunInfo>("backup.run.start", { policy_id: policyId })).result;
      return decodeBackupRun(r);
    },
    async cancelRun(id) {
      await transport.call("backup.run.cancel", { id });
    },

    async snapshots(params = {}, signal) {
      const r = (await transport.call<BackupSnapshotListResult>("backup.snapshot.list", params, { signal })).result;
      return (r.snapshots ?? []).map(decodeBackupSnapshot);
    },
    async verifySnapshot(id) {
      const r = (await transport.call<BackupSnapshotInfo>("backup.snapshot.verify", { id })).result;
      return decodeBackupSnapshot(r);
    },
    async pinSnapshot(id) {
      const r = (await transport.call<BackupSnapshotInfo>("backup.snapshot.pin", { id })).result;
      return decodeBackupSnapshot(r);
    },
    async unpinSnapshot(id) {
      const r = (await transport.call<BackupSnapshotInfo>("backup.snapshot.unpin", { id })).result;
      return decodeBackupSnapshot(r);
    },
    async deleteSnapshot(id) {
      await transport.call("backup.snapshot.delete", { id });
    },
    async reportDrill(params) {
      const r = (await transport.call<BackupSnapshotInfo>("backup.snapshot.drill.report", params)).result;
      return decodeBackupSnapshot(r);
    },

    async recoveryKeyStatus(signal) {
      const r = (await transport.call<BackupRecoveryKeyStatusResult>("backup.recovery_key.status", {}, { signal })).result;
      return { active: r.active, keys: r.keys ?? [] };
    },
    async initRecoveryKey(params) {
      return (await transport.call<BackupRecoveryKeyInitResult>("backup.recovery_key.init", params)).result;
    },
    async rotateRecoveryKey(params) {
      return (await transport.call<BackupRecoveryKeyInitResult>("backup.recovery_key.rotate", params)).result;
    },
    async confirmRecoveryKey(params) {
      return (await transport.call<BackupRecoveryKeyInfo>("backup.recovery_key.confirm", params)).result;
    },
  };
}
