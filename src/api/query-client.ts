import { QueryClient } from "@tanstack/react-query";
import { ControlError } from "../control";

export function createAppQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 15_000,
        gcTime: 5 * 60_000,
        refetchOnWindowFocus: false,
        retry: (failureCount, error) => {
          // 4xx 是请求本身的问题，重试不会改变结果；501（AIR-UNSUPPORTED，如链路 CA 未配置）同样是确定性结果
          if (error instanceof ControlError && ((error.status >= 400 && error.status < 500) || error.status === 501)) {
            return false;
          }
          return failureCount < 1;
        },
      },
      mutations: {
        retry: false,
      },
    },
  });
}
