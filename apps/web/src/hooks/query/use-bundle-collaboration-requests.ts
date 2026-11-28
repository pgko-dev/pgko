import { useQuery } from "@tanstack/react-query";

import { BundleCollaborationRequestsResponseSchema } from "@pgko.dev/schema";

import { apiClient } from "@/lib/api";
import { QUERY_KEYS } from "@/lib/query-keys";

export function useBundleCollaborationRequests(bundleId: string | undefined) {
  return useQuery({
    queryKey: QUERY_KEYS.bundleCollaborationRequests(bundleId),
    queryFn: ({ signal }) =>
      apiClient.get(
        `/api/bundles/manage/${bundleId}/collaboration-requests`,
        BundleCollaborationRequestsResponseSchema,
        { signal },
      ),
    enabled: !!bundleId,
    staleTime: 1000 * 60, // 1 minute
  });
}
