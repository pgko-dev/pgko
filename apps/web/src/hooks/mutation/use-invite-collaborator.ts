import { useMutation, useQueryClient } from "@tanstack/react-query";

import { InviteCollaboratorResponseSchema } from "@pgko.dev/schema";

import { apiClient } from "@/lib/api";
import { handleApiError } from "@/lib/parse-error";
import { MUTATION_KEYS, QUERY_KEYS } from "@/lib/query-keys";

export function useInviteCollaborator(bundleId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationKey: [MUTATION_KEYS.inviteCollaborator, bundleId],
    mutationFn: (jointId: string) =>
      apiClient.post(
        `/api/bundles/manage/${bundleId}/collaborators`,
        InviteCollaboratorResponseSchema,
        {
          body: {
            jointId: jointId.trim(),
          },
        },
      ),
    onSuccess: () => {
      return Promise.all([
        queryClient.invalidateQueries({
          queryKey: QUERY_KEYS.bundleCollaborationRequests(bundleId),
        }),
        queryClient.invalidateQueries({ queryKey: QUERY_KEYS.bundlePrivate(bundleId) }),
        queryClient.invalidateQueries({ queryKey: QUERY_KEYS.bundlePublic(bundleId) }),
      ]);
    },
    onError: handleApiError,
  });
}
