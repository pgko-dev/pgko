import { queryOptions, useQuery } from "@tanstack/react-query";

import { BundleStatsSchema } from "@pgko.dev/schema";

import { apiClient } from "@/lib/api.ts";
import { QUERY_KEYS } from "@/lib/query-keys.ts";

export const bundleStatsQueryOptions = (bundleId?: string) =>
  queryOptions({
    queryKey: QUERY_KEYS.bundleStats(bundleId),
    staleTime: 1000 * 60 * 5, // 5 minutes
    queryFn: ({ signal }) =>
      apiClient.get(`/api/bundles/manage/${bundleId}/stats`, BundleStatsSchema, { signal }),
    enabled: !!bundleId,
  });

export const useBundleStats = (bundleId?: string) => {
  return useQuery(bundleStatsQueryOptions(bundleId));
};
