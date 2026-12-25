/** 跨机同步与恢复任务模块对外唯一出口。 */
export { JobPhaseBadge, TargetPhaseBadge } from "./labels";
export { isJobTerminal, jobPhaseTone, jobPollInterval, jobReallySucceeded, restoreReadyToConfirm, targetPhaseTone } from "./model";
export type { RestoreJob, SyncJob, SyncRestoreSource, TargetResult } from "./source";
