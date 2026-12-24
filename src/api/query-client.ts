import { QueryClient } from "@tanstack/react-query";
import { isNonRetryableHttpError } from "./retry";

export function createAppQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 15_000,
        gcTime: 5 * 60_000,
        refetchOnWindowFocus: false,
        retry: (failureCount, error) => (isNonRetryableHttpError(error) ? false : failureCount < 1),
      },
      mutations: {
        retry: false,
      },
    },
  });
}
