import { createFileRoute, notFound } from "@tanstack/react-router";
import { useMemo } from "react";

import { sortSongs } from "@pgko.dev/common";

import { BundleDetailContent, BundleDetailSkeleton } from "@/components/bundle";
import { bundlePublicQueryOptions, useBundlePublic } from "@/hooks/query/use-bundle-public";
import { ApiError } from "@/lib/api-error";
import { validateBundleBeatmapSearch } from "@/lib/bundle-beatmap-search";

export const Route = createFileRoute("/bundles/$bundleId/")({
  validateSearch: validateBundleBeatmapSearch,
  beforeLoad: async ({ params: { bundleId }, context }) => {
    try {
      await context.queryClient.query({
        ...bundlePublicQueryOptions(bundleId),
        staleTime: "static",
      });
    } catch (error) {
      if (error instanceof ApiError && (error.status === 404 || error.status === 410)) {
        throw notFound();
      }
      throw error;
    }
  },
  component: RouteComponent,
});

function RouteComponent() {
  const { bundleId } = Route.useParams();
  const { data, isPending } = useBundlePublic(bundleId);
  const songs = useMemo(() => sortSongs(data?.songs ?? []), [data?.songs]);

  if (isPending || !data) {
    return <BundleDetailSkeleton />;
  }

  return <BundleDetailContent data={data} bundleId={bundleId} songs={songs} />;
}
