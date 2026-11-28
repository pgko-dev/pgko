import { useMutation, useQueryClient } from "@tanstack/react-query";

import { CommonSuccessSchema } from "@pgko.dev/schema";

import { apiClient } from "@/lib/api";
import { handleApiError } from "@/lib/parse-error";
import { MUTATION_KEYS, QUERY_KEYS } from "@/lib/query-keys";

export function useAcceptCollaborationRequest() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationKey: [MUTATION_KEYS.acceptCollaborationRequest],
    mutationFn: (bundleId: string) =>
      apiClient.post(`/api/bundles/${bundleId}/collab/accept`, CommonSuccessSchema),
    onSuccess: () => {
      return queryClient.invalidateQueries({ queryKey: QUERY_KEYS.bundleListAll, exact: false });
    },
    onError: handleApiError,
  });
}
