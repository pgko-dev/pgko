import { QueryClient } from "@tanstack/react-query";

import { ApiError } from "@/lib/api-error";

export function getContext() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 1000 * 60 * 5, // 5 minutes
        gcTime: 1000 * 60 * 10, // 10 minutes
        retry: (failureCount, error) => !(error instanceof ApiError) && failureCount < 2,
      },
    },
  });

  return { queryClient };
}
