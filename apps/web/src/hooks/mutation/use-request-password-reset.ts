import { useMutation } from "@tanstack/react-query";

import { CommonSuccessSchema } from "@pgko.dev/schema";

import { apiClient } from "@/lib/api.ts";
import { handleApiError } from "@/lib/parse-error";
import { MUTATION_KEYS } from "@/lib/query-keys.ts";

export function useRequestPasswordReset() {
  // react-doctor-disable-next-line react-doctor/query-mutation-missing-invalidation
  return useMutation({
    mutationKey: [MUTATION_KEYS.requestPasswordReset],
    mutationFn: ({ email }: { email: string }) =>
      apiClient.post("/api/auth/reset/password", CommonSuccessSchema, { body: { email } }),
    onError: handleApiError,
  });
}
