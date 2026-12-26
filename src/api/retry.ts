import { ControlError } from "../control";

/**
 * HTTP 错误是否属于确定性失败、不应再重试或轮询：
 * - 4xx 表示请求本身的问题，重试不会改变结果；但 408（请求超时）与 429（限流）是短暂状态，仍可按既有上限重试；
 * - 501（AIR-UNSUPPORTED，如链路 CA 未配置）同样是确定性结果。
 * 非 ControlError（网络异常、解析错误等）不在此列，按调用方的默认上限处理。
 * 查询重试策略（query-client.ts）与任务详情轮询（modules/sync-restore 的 jobPollInterval）共用这一处判定。
 */
export function isNonRetryableHttpError(error: unknown): boolean {
  if (!(error instanceof ControlError)) return false;
  const { status } = error;
  if (status === 408 || status === 429) return false;
  return (status >= 400 && status < 500) || status === 501;
}
