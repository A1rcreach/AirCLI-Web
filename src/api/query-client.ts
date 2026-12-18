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
          if (error instanceof ControlError) {
            if (error.status === 401 || error.status === 403 || error.status === 404 || error.status === 409 || error.status === 422) {
              return false;
            }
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
