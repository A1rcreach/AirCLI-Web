import type { ThemeName } from "./names";

/**
 * 舞台主题提交回调：
 * - 主线程 WebGL / CSS 丝绸策略同步更新 uniform 并立即 renderFrame()，返回 void；
 * - OffscreenCanvas Worker 策略发送带 ackId 的 theme 消息并返回单帧回执 Promise。
 */
export type StageThemeCommitHandler = (theme: ThemeName) => void | Promise<void>;

/** Worker 回执硬超时上限（ms）：防止后台标签页节流冻结 View Transition 截图。 */
export const STAGE_COMMIT_TIMEOUT_MS = 32;

const committers = new Set<StageThemeCommitHandler>();

/** 注册当前挂载的极光舞台同步提交器，返回对称注销函数。 */
export function registerStageThemeCommitter(handler: StageThemeCommitHandler): () => void {
  committers.add(handler);
  return () => {
    committers.delete(handler);
  };
}

/**
 * Theme Commit Barrier：
 * 在 ThemeTransitionOrchestrator.commit 阶段同步广播目标主题给全部活跃舞台；
 * 若存在异步回执（如 OffscreenCanvas Worker WebGL），等待其首帧就绪或到达 timeoutMs 硬上限。
 */
export async function commitStageTheme(
  theme: ThemeName,
  timeoutMs: number = STAGE_COMMIT_TIMEOUT_MS,
): Promise<void> {
  if (committers.size === 0) return;

  const pending: Promise<void>[] = [];
  for (const handler of [...committers]) {
    try {
      const result = handler(theme);
      if (result && typeof (result as Promise<void>).then === "function") {
        pending.push(Promise.resolve(result).catch(() => undefined));
      }
    } catch {
      // 单个舞台提交异常不得阻塞全局主题切换
    }
  }

  if (pending.length === 0) return;

  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<void>((resolve) => {
    timer = globalThis.setTimeout(resolve, Math.max(0, timeoutMs));
  });

  try {
    await Promise.race([Promise.allSettled(pending).then(() => undefined), timeoutPromise]);
  } finally {
    if (timer !== undefined) {
      globalThis.clearTimeout(timer);
    }
  }
}

/** 仅供单测在隔离环境中重置注册表。 */
export function clearStageThemeCommitters(): void {
  committers.clear();
}
