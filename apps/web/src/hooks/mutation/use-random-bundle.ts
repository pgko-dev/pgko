import { useMutation } from "@tanstack/react-query";
import { useLocation, useNavigate } from "@tanstack/react-router";

import { BundleRandomResponseSchema } from "@pgko.dev/schema";

import { apiClient } from "@/lib/api.ts";
import { setBundleReturnTo } from "@/lib/bundle-return";
import { handleApiError } from "@/lib/parse-error";
import { MUTATION_KEYS } from "@/lib/query-keys.ts";

export function useRandomBundle() {
  const navigate = useNavigate();
  const location = useLocation();

  // react-doctor-disable-next-line react-doctor/query-mutation-missing-invalidation
  return useMutation({
    mutationKey: [MUTATION_KEYS.randomBundle],
    mutationFn: (exclude?: string) =>
      apiClient.get("/api/bundles/random", BundleRandomResponseSchema, {
        params: exclude ? { exclude } : undefined,
      }),
    onSuccess: (data) => {
      setBundleReturnTo(location.pathname);
      void navigate({ to: "/bundles/$bundleId", params: { bundleId: data.bundleId } });
    },
    onError: handleApiError,
  });
}
