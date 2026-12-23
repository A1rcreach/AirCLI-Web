/**
 * 服务采集配置与告警规则的契约级领域模型与编解码（供 services 与 monitoring 共享，无 app/UI 依赖）。
 */
import type { MonitorAlertRule as WireRule } from "./contract";

/** 一个服务的采集配置：0 / 空表表示用系统默认（intervalSeconds、retentionDays、metrics） */
export interface CollectConfig {
  enabled: boolean;
  intervalSeconds: number;
  metrics: readonly string[];
  retentionDays: number;
}

/** 一条告警规则：op 在 catalog.ops 里；forSeconds === 0 表示一次采样越界就触发 */
export interface AlertRule {
  metric: string;
  op: string;
  threshold: number;
  forSeconds: number;
}

export const toRule = (r: WireRule): AlertRule => ({
  metric: r.metric,
  op: r.op,
  threshold: r.threshold,
  forSeconds: r.for_seconds ?? 0,
});

export const wireRule = (r: AlertRule): WireRule => ({
  metric: r.metric,
  op: r.op,
  threshold: r.threshold,
  ...(r.forSeconds ? { for_seconds: r.forSeconds } : {}),
});
