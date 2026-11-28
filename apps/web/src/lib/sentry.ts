import * as Sentry from "@sentry/react";

import { env, isProduction } from "@/env";

let isInitialized = false;

type TanStackRouter = Parameters<typeof Sentry.tanstackRouterBrowserTracingIntegration>[0];
type SentryIntegration = ReturnType<typeof Sentry.tanstackRouterBrowserTracingIntegration>;

export function initSentry(router: TanStackRouter) {
  if (isInitialized || !env.PUBLIC_SENTRY_DSN) {
    return;
  }

  const integrations: SentryIntegration[] = [Sentry.extraErrorDataIntegration({ depth: 5 })];

  const tracesSampleRate = env.PUBLIC_SENTRY_TRACES_SAMPLE_RATE ?? 0;
  if (tracesSampleRate > 0) {
    integrations.push(Sentry.tanstackRouterBrowserTracingIntegration(router));
  }

  const tracePropagationTargets: Array<string | RegExp> = [/^\//];
  if (env.PUBLIC_API_URL) {
    tracePropagationTargets.push(env.PUBLIC_API_URL);
  }

  Sentry.init({
    dsn: env.PUBLIC_SENTRY_DSN,
    attachStacktrace: true,
    enabled: true,
    environment: isProduction ? "production" : "development",
    integrations,
    initialScope: {
      tags: {
        service: "web",
      },
    },
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
      genAI: { inputs: false, outputs: false },
      databaseQueryData: false,
      queues: false,
      graphQL: { document: false, variables: false },
    },
    tracePropagationTargets,
    tracesSampleRate,
  });

  isInitialized = true;
}

export function setSentryUser(user: { id: string; role: string; slug: string } | null) {
  Sentry.setUser(user ? { id: user.id, username: user.slug } : null);
  Sentry.setTag("user_role", user?.role ?? "anonymous");
}
