import { useCallback, useState } from "react";

export interface UseDirtyDismissOptions {
  /** 当前是否存在未保存变更 */
  dirty?: boolean;
  /** 当前容器是否处于打开态 */
  open: boolean;
  /** 确认允许关闭时的回调 */
  onDismiss: () => void;
  /** 可选自定义脏态拦截处理；提供时由调用方接管二次确认 */
  onDirtyDismiss?: () => void;
}

export interface DirtyDismissState {
  /** 是否正在展示内联放弃确认条 */
  confirming: boolean;
  /** 请求关闭：干净时直接关闭并返回 true；脏态时拦截并返回 false */
  requestDismiss: () => boolean;
  /** 用户确认放弃未保存变更 */
  confirmDiscard: () => void;
  /** 用户取消放弃，继续编辑 */
  cancelDiscard: () => void;
}

/**
 * 统一的未保存变更关闭拦截状态机：
 * 供 Drawer、InlineExpand（以及未来带表单的浮层）共享，避免各处重复维护脏态二次确认。
 */
export function useDirtyDismiss({
  dirty = false,
  open,
  onDismiss,
  onDirtyDismiss,
}: UseDirtyDismissOptions): DirtyDismissState {
  const [confirming, setConfirming] = useState(false);
  const [prevOpen, setPrevOpen] = useState(open);

  // 关闭时复位确认态，确保下次打开绝不残留旧确认条
  if (prevOpen !== open) {
    setPrevOpen(open);
    if (!open && confirming) {
      setConfirming(false);
    }
  }

  const requestDismiss = useCallback(() => {
    if (!dirty) {
      setConfirming(false);
      onDismiss();
      return true;
    }
    if (onDirtyDismiss) {
      onDirtyDismiss();
      return false;
    }
    setConfirming(true);
    return false;
  }, [dirty, onDismiss, onDirtyDismiss]);

  const confirmDiscard = useCallback(() => {
    setConfirming(false);
    onDismiss();
  }, [onDismiss]);

  const cancelDiscard = useCallback(() => {
    setConfirming(false);
  }, []);

  return {
    confirming: confirming && open && dirty,
    requestDismiss,
    confirmDiscard,
    cancelDiscard,
  };
}
