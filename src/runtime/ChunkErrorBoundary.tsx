import { Component, type ErrorInfo, type ReactNode } from "react";
import { defaultReload, isChunkLoadError, type ChunkErrorFallbackProps } from "./chunk-recovery-core";

export interface ChunkErrorBoundaryProps {
  readonly children: ReactNode;
  readonly fallback: ReactNode | ((props: ChunkErrorFallbackProps) => ReactNode);
  readonly onError?: (error: unknown, info: ErrorInfo) => void;
  readonly reload?: () => void;
}

interface ChunkErrorBoundaryState {
  readonly hasError: boolean;
  readonly error: unknown;
}

/**
 * 非核心懒加载模块专属错误边界：
 * 当动态 chunk 自愈重载已被防死循环守卫拦截或遇到不可恢复异常时，
 * 渲染优雅降级界面（如回退 2D 地图并提示刷新最新界面），永不导致整页白屏。
 */
export class ChunkErrorBoundary extends Component<
  ChunkErrorBoundaryProps,
  ChunkErrorBoundaryState
> {
  override state: ChunkErrorBoundaryState = {
    hasError: false,
    error: null,
  };

  static getDerivedStateFromError(error: unknown): ChunkErrorBoundaryState {
    return { hasError: true, error };
  }

  override componentDidCatch(error: unknown, info: ErrorInfo): void {
    this.props.onError?.(error, info);
  }

  private readonly handleRetry = (): void => {
    this.setState({ hasError: false, error: null });
  };

  private readonly handleReload = (): void => {
    (this.props.reload ?? defaultReload)();
  };

  override render(): ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }
    const { fallback } = this.props;
    if (typeof fallback === "function") {
      return fallback({
        error: this.state.error,
        isChunkError: isChunkLoadError(this.state.error),
        reload: this.handleReload,
        retry: this.handleRetry,
      });
    }
    return fallback;
  }
}
