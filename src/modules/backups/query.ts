import { useQuery } from "@tanstack/react-query";
import { queryKeys, useActionMutation } from "../../api";
import { useSources } from "../../app/sources-context";
import { useI18n } from "../../i18n/i18n-context";
import type {
  BackupPolicyCreateParams,
  BackupPolicyUpdateParams,
  BackupRecoveryKeyConfirmParams,
  BackupRecoveryKeyInitParams,
  BackupRunListParams,
  BackupSnapshotListParams,
  BackupTargetCreateParams,
  BackupTargetUpdateParams,
} from "../../contract/contract";

const ALL_BACKUPS = [queryKeys.hub.backups.all] as const;

export function useBackupStatus() {
  const source = useSources().backups;
  return useQuery({
    queryKey: queryKeys.hub.backups.status,
    queryFn: ({ signal }) => source.status(signal),
  });
}

export function useBackupTargets() {
  const source = useSources().backups;
  return useQuery({
    queryKey: queryKeys.hub.backups.targets,
    queryFn: ({ signal }) => source.targets(signal),
  });
}

export function useBackupPolicies() {
  const source = useSources().backups;
  return useQuery({
    queryKey: queryKeys.hub.backups.policies,
    queryFn: ({ signal }) => source.policies(signal),
  });
}

export function useBackupRuns(params: BackupRunListParams = { limit: 20 }) {
  const source = useSources().backups;
  return useQuery({
    queryKey: queryKeys.hub.backups.runs(params),
    queryFn: ({ signal }) => source.runs(params, signal),
  });
}

export function useBackupSnapshots(params: BackupSnapshotListParams = {}) {
  const source = useSources().backups;
  return useQuery({
    queryKey: queryKeys.hub.backups.snapshots(params),
    queryFn: ({ signal }) => source.snapshots(params, signal),
  });
}

export function useRecoveryKeyStatus() {
  const source = useSources().backups;
  return useQuery({
    queryKey: queryKeys.hub.backups.recoveryKey,
    queryFn: ({ signal }) => source.recoveryKeyStatus(signal),
  });
}

export function useBackupTargetMutations() {
  const source = useSources().backups;
  const { t } = useI18n();
  return {
    create: useActionMutation({
      mutationFn: (params: BackupTargetCreateParams) => source.createTarget(params),
      success: () => ({ title: t("backups.targets.created") }),
      invalidate: [...ALL_BACKUPS],
    }),
    update: useActionMutation({
      mutationFn: (params: BackupTargetUpdateParams) => source.updateTarget(params),
      success: () => ({ title: t("backups.targets.updated") }),
      invalidate: [...ALL_BACKUPS],
    }),
    remove: useActionMutation({
      mutationFn: (id: string) => source.deleteTarget(id),
      success: () => ({ title: t("backups.targets.deleted") }),
      invalidate: [...ALL_BACKUPS],
    }),
    probe: useActionMutation({
      mutationFn: (id: string) => source.probeTarget(id),
      success: () => ({ title: t("backups.targets.probeDone") }),
      invalidate: [...ALL_BACKUPS],
    }),
  };
}

export function useBackupPolicyMutations() {
  const source = useSources().backups;
  const { t } = useI18n();
  return {
    create: useActionMutation({
      mutationFn: (params: BackupPolicyCreateParams) => source.createPolicy(params),
      success: () => ({ title: t("backups.policies.created") }),
      invalidate: [...ALL_BACKUPS],
    }),
    update: useActionMutation({
      mutationFn: (params: BackupPolicyUpdateParams) => source.updatePolicy(params),
      success: () => ({ title: t("backups.policies.updated") }),
      invalidate: [...ALL_BACKUPS],
    }),
    enable: useActionMutation({
      mutationFn: (id: string) => source.enablePolicy(id),
      success: () => ({ title: t("backups.policies.enabledToast") }),
      invalidate: [...ALL_BACKUPS],
    }),
    disable: useActionMutation({
      mutationFn: (id: string) => source.disablePolicy(id),
      success: () => ({ title: t("backups.policies.disabledToast") }),
      invalidate: [...ALL_BACKUPS],
    }),
    remove: useActionMutation({
      mutationFn: (id: string) => source.deletePolicy(id),
      success: () => ({ title: t("backups.policies.deleted") }),
      invalidate: [...ALL_BACKUPS],
    }),
    startRun: useActionMutation({
      mutationFn: (policyId: string) => source.startRun(policyId),
      success: () => ({ title: t("backups.policies.runStarted") }),
      invalidate: [...ALL_BACKUPS],
    }),
    cancelRun: useActionMutation({
      mutationFn: (runId: string) => source.cancelRun(runId),
      success: () => ({ title: t("backups.runs.cancelled") }),
      invalidate: [...ALL_BACKUPS],
    }),
  };
}

export function useBackupSnapshotMutations() {
  const source = useSources().backups;
  const { t } = useI18n();
  return {
    verify: useActionMutation({
      mutationFn: (id: string) => source.verifySnapshot(id),
      success: () => ({ title: t("backups.snapshots.verifiedToast") }),
      invalidate: [...ALL_BACKUPS],
    }),
    pin: useActionMutation({
      mutationFn: (id: string) => source.pinSnapshot(id),
      success: () => ({ title: t("backups.snapshots.pinnedToast") }),
      invalidate: [...ALL_BACKUPS],
    }),
    unpin: useActionMutation({
      mutationFn: (id: string) => source.unpinSnapshot(id),
      success: () => ({ title: t("backups.snapshots.unpinnedToast") }),
      invalidate: [...ALL_BACKUPS],
    }),
    remove: useActionMutation({
      mutationFn: (id: string) => source.deleteSnapshot(id),
      success: () => ({ title: t("backups.snapshots.deletedToast") }),
      invalidate: [...ALL_BACKUPS],
    }),
  };
}

export function useRecoveryKeyMutations() {
  const source = useSources().backups;
  const { t } = useI18n();
  return {
    init: useActionMutation({
      mutationFn: (params: BackupRecoveryKeyInitParams) => source.initRecoveryKey(params),
      invalidate: [],
    }),
    rotate: useActionMutation({
      mutationFn: (params: BackupRecoveryKeyInitParams) => source.rotateRecoveryKey(params),
      invalidate: [],
    }),
    confirm: useActionMutation({
      mutationFn: (params: BackupRecoveryKeyConfirmParams) => source.confirmRecoveryKey(params),
      success: () => ({ title: t("backups.rk.confirmed") }),
      invalidate: [...ALL_BACKUPS],
    }),
  };
}
