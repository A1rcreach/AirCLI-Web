import { useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { ErrorPage } from "../app/ErrorPage";

/** 全局错误边界：作为路由器的 defaultErrorComponent，任一路由渲染或加载出错都落到这里；重试 = 重置边界并让路由重新加载。 */
export function RouteErrorBoundary({ error, reset }: ErrorComponentProps) {
  const router = useRouter();
  return (
    <ErrorPage
      error={error}
      onRetry={() => {
        reset();
        void router.invalidate();
      }}
    />
  );
}
