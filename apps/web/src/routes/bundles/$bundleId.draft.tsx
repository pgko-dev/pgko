import { createFileRoute, notFound, redirect } from "@tanstack/react-router";

import type { BundleDetail } from "@pgko.dev/schema";

import { DraftContent } from "@/components/manage/draft-content";
import { bundlePrivateQueryOptions } from "@/hooks/query/use-bundle-private";
import { ApiError } from "@/lib/api-error";
import { ensureAuthenticated } from "@/lib/ensure-auth";

import { BundleManageProvider } from "../../components/manage/use-bundle-manage";

export const Route = createFileRoute("/bundles/$bundleId/draft")({
  beforeLoad: async ({ params: { bundleId }, context, location }) => {
    await ensureAuthenticated(context, location);

    let bundle: BundleDetail | undefined;
    try {
      bundle = await context.queryClient.query({
        ...bundlePrivateQueryOptions(bundleId),
        staleTime: "static",
      });
    } catch (error) {
      if (error instanceof ApiError && (error.status === 404 || error.status === 410)) {
        throw notFound();
      }
      throw error;
    }

    if (bundle?.status === "released") {
      throw redirect({ to: "/bundles/$bundleId/manage", params: { bundleId } });
    }
  },
  component: RouteComponent,
});

function RouteComponent() {
  const { bundleId } = Route.useParams();
  return (
    <BundleManageProvider bundleId={bundleId}>
      <DraftContent />
    </BundleManageProvider>
  );
}
