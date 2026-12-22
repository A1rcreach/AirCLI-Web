import { useCallback } from "react";
import { useMutation, useQueryClient, type QueryClient, type QueryKey } from "@tanstack/react-query";
import { useI18n } from "../i18n/i18n-context";
import { useToast } from "../components/base/toast-context";
import { ControlError } from "../control";
import type { QueryMatcher } from "./keys";

/** 规范化后的写操作错误：界面与日志只消费这一形状。 */
export interface ActionError {
  readonly message: string;
  readonly code: string | null;
  readonly requestId: string | null;
  readonly status: number | null;
  readonly cause: unknown;
}

export function normalizeActionError(err: unknown): ActionError {
  if (err instanceof ControlError) {
    return { message: err.message, code: err.code, requestId: err.requestId, status: err.status, cause: err };
  }
  return {
    message: err instanceof Error ? err.message : String(err),
    code: null,
    requestId: null,
    status: null,
    cause: err,
  };
}

/** 成功后要精准失效的目标：工厂 key 或匹配器（均来自 src/api/keys.ts）的列表。 */
export type InvalidationTarget = readonly (QueryKey | QueryMatcher)[];

/** 成功提示：标题字符串，或带描述的 { title, description }。 */
export type ActionSuccessMessage = string | { readonly title: string; readonly description?: string };
type Message<TData, TVars> = ActionSuccessMessage | ((data: TData, vars: TVars) => ActionSuccessMessage);

export interface ActionMutationOptions<TData, TVars> {
  /** 执行写操作 */
  readonly mutationFn: (vars: TVars) => Promise<TData>;
  /** 成功提示文案；省略则不提示 */
  readonly success?: Message<TData, TVars>;
  /** 失败时是否弹出错误提示（默认 true） */
  readonly errorToast?: boolean;
  /** 成功后精准失效的查询；省略则不失效 */
  readonly invalidate?: InvalidationTarget | ((data: TData, vars: TVars) => InvalidationTarget);
  /** 失败后需要重读的查询（例如版本冲突后拉取最新版本）；省略则不失效 */
  readonly invalidateOnError?: InvalidationTarget | ((error: ActionError, vars: TVars) => InvalidationTarget | undefined);
  readonly onSuccess?: (data: TData, vars: TVars) => void | Promise<void>;
  readonly onError?: (error: ActionError, vars: TVars) => void;
  readonly onSettled?: (vars: TVars) => void;
}

export interface ActionMutationResult<TData, TVars> {
  /** 执行一次写操作：成功返回 true，失败（已提示）返回 false，不向外抛错。 */
  readonly run: (vars: TVars) => Promise<boolean>;
  /** 执行一次写操作并返回结果；失败时抛出原始错误。 */
  readonly runAsync: (vars: TVars) => Promise<TData>;
  readonly isPending: boolean;
  readonly error: ActionError | null;
  readonly reset: () => void;
}

const resolve = <TData, TVars>(m: Message<TData, TVars> | undefined, data: TData, vars: TVars): ActionSuccessMessage | undefined =>
  typeof m === "function" ? m(data, vars) : m;

async function invalidateTargets(qc: QueryClient, targets: InvalidationTarget | undefined): Promise<void> {
  if (!targets?.length) return;
  await Promise.all(
    targets.map((target) =>
      typeof target === "function" ? qc.invalidateQueries({ predicate: target }) : qc.invalidateQueries({ queryKey: target }),
    ),
  );
}

/**
 * 标准 Mutation 管道：统一执行、错误规范化、成功/失败反馈、成功后精准失效与回调钩子。
 * 业务写操作一律经此管道，不再手写 try/catch + busy + 手动 invalidateQueries。
 */
export function useActionMutation<TData = unknown, TVars = void>(
  options: ActionMutationOptions<TData, TVars>,
): ActionMutationResult<TData, TVars> {
  const qc = useQueryClient();
  const toast = useToast();
  const { t, text } = useI18n();
  const { mutationFn, success, errorToast = true, invalidate, invalidateOnError, onSuccess, onError, onSettled } = options;

  const mutation = useMutation<TData, unknown, TVars>({
    mutationFn,
    onSuccess: async (data, vars) => {
      const message = resolve(success, data, vars);
      if (message !== undefined) {
        toast(typeof message === "string" ? { title: message, tone: "success" } : { ...message, tone: "success" });
      }
      await invalidateTargets(qc, typeof invalidate === "function" ? invalidate(data, vars) : invalidate);
      await onSuccess?.(data, vars);
    },
    onError: async (err, vars) => {
      const error = normalizeActionError(err);
      if (invalidateOnError) {
        await invalidateTargets(qc, typeof invalidateOnError === "function" ? invalidateOnError(error, vars) : invalidateOnError);
      }
      if (errorToast) {
        const rendered = error.cause instanceof ControlError && error.cause.text ? text(error.cause.text) : error.message;
        const detail = [rendered, error.code, error.requestId && t("error.requestId", { id: error.requestId })]
          .filter(Boolean)
          .join(" · ");
        toast({ title: t("action.failed"), description: detail, tone: "danger" });
      }
      onError?.(error, vars);
    },
    onSettled: (_data, _err, vars) => {
      onSettled?.(vars);
    },
  });

  const { mutateAsync, isPending, error, reset } = mutation;

  const runAsync = useCallback((vars: TVars) => mutateAsync(vars), [mutateAsync]);
  const run = useCallback(
    async (vars: TVars) => {
      try {
        await mutateAsync(vars);
        return true;
      } catch {
        return false;
      }
    },
    [mutateAsync],
  );

  return { run, runAsync, isPending, error: error === null ? null : normalizeActionError(error), reset };
}
