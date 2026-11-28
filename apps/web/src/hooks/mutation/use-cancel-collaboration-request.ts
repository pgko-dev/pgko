import { useMutation, useQueryClient } from "@tanstack/react-query";

import { CommonSuccessSchema } from "@pgko.dev/schema";

import { apiClient } from "@/lib/api";
import { handleApiError } from "@/lib/parse-error";
import { MUTATION_KEYS, QUERY_KEYS } from "@/lib/query-keys";

export function useCancelCollaborationRequest() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationKey: [MUTATION_KEYS.cancelCollaborationRequest],
    mutationFn: ({ bundleId, toUserId }: { bundleId: string; toUserId: string }) =>
      apiClient.delete(`/api/bundles/${bundleId}/collab/cancel`, CommonSuccessSchema, {
        body: { toUserId },
      }),
    onSuccess: (_data, { bundleId }) => {
      return Promise.all([
        queryClient.invalidateQueries({
          queryKey: QUERY_KEYS.bundleCollaborationRequests(bundleId),
        }),
        queryClient.invalidateQueries({ queryKey: QUERY_KEYS.bundlePrivate(bundleId) }),
        queryClient.invalidateQueries({ queryKey: QUERY_KEYS.bundlePublic(bundleId) }),
        queryClient.invalidateQueries({ queryKey: QUERY_KEYS.bundleListAll, exact: false }),
      ]);
    },
    onError: handleApiError,
  });
}
