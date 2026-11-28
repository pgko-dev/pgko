import { useQuery } from "@tanstack/react-query";

import { ConfigResponseSchema } from "@pgko.dev/schema";

import { apiClient } from "@/lib/api.ts";
import { QUERY_KEYS } from "@/lib/query-keys.ts";

export const useServerConfig = () => {
  return useQuery({
    queryKey: QUERY_KEYS.serverConfig,
    staleTime: 1000 * 60 * 60, // 1 hour
    queryFn: ({ signal }) => apiClient.get("/api/config", ConfigResponseSchema, { signal }),
  });
};
