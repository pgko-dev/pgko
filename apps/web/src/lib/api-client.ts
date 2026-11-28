import { Common } from "@pgko.dev/config";

import { ApiError, ApiNetworkError } from "./api-error";

type QueryValue = string | number | readonly (string | number)[] | undefined;
type Options = {
  params?: Record<string, QueryValue>;
  headers?: Record<string, string>;
  signal?: AbortSignal;
};
type FetchRequest = (url: string, init: RequestInit) => Promise<Response>;

function queryString(params?: Options["params"]): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params ?? {})) {
    if (value === undefined) continue;
    for (const item of Array.isArray(value) ? value : [value]) {
      search.append(key, String(item));
    }
  }
  return search.size ? `?${search}` : "";
}

function parseBody(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    // Gateways and validation errors can return plain text.
    return text;
  }
}

function isCsrfRejection(error: unknown): boolean {
  if (
    !(error instanceof ApiError) ||
    error.status !== 403 ||
    !error.headers.get(Common.CsrfToken)
  ) {
    return false;
  }

  const { body } = error;
  return (
    typeof body === "object" &&
    body !== null &&
    "message" in body &&
    body.message === "api.error.auth.csrfInvalid"
  );
}

export function createApiClient(baseUrl = "", fetchRequest: FetchRequest = fetch) {
  const base = baseUrl.replace(/\/+$/, "");
  let token: string | undefined;
  let initializing: Promise<void> | undefined;

  async function send(path: string, init: RequestInit) {
    let response: Response;
    let text: string;
    try {
      response = await fetchRequest(base + path, { ...init, credentials: "include" });
      token = response.headers.get(Common.CsrfToken) || token;
      text = await response.text();
    } catch (cause) {
      init.signal?.throwIfAborted();
      throw new ApiNetworkError("API request failed", { cause });
    }

    const data = parseBody(text);
    if (!response.ok) throw new ApiError(response, data);
    return { data, headers: response.headers };
  }

  async function ensureToken(refresh = false) {
    if (token && !refresh && !initializing) return;
    initializing ??= send("/api/config", {
      method: "GET",
      headers: { "Cache-Control": "no-cache, no-store" },
    })
      .then(({ headers }) => {
        if (!headers.get(Common.CsrfToken)) throw new Error("CSRF token was not initialized");
      })
      .finally(() => {
        initializing = undefined;
      });
    await initializing;
  }

  async function request(
    method: string,
    path: string,
    data?: unknown,
    options: Options = {},
  ): Promise<{ data: unknown }> {
    const { signal } = options;
    signal?.throwIfAborted();
    const url = path + queryString(options.params);
    const headers = new Headers(options.headers);
    const body = data instanceof FormData ? data : JSON.stringify(data);
    if (typeof body === "string") headers.set("Content-Type", "application/json");
    const init = { method, signal, headers, body };
    if (method === "GET") return send(url, init);

    await ensureToken();
    signal?.throwIfAborted();
    headers.set(Common.CsrfToken, token!);
    try {
      return await send(url, init);
    } catch (error) {
      // Only this rejection is known to occur before the mutation runs.
      if (!isCsrfRejection(error)) throw error;

      signal?.throwIfAborted();
      // Another response may already have replaced the cookie. Resync before replaying once.
      try {
        await ensureToken(true);
      } catch {
        signal?.throwIfAborted();
        throw error;
      }
      signal?.throwIfAborted();
      headers.set(Common.CsrfToken, token!);
      return send(url, init);
    }
  }

  return {
    get: (path: string, options?: Options) => request("GET", path, undefined, options),
    post: (path: string, data?: unknown, options?: Options) => request("POST", path, data, options),
    put: (path: string, data?: unknown, options?: Options) => request("PUT", path, data, options),
    patch: (path: string, data?: unknown, options?: Options) =>
      request("PATCH", path, data, options),
    delete: (path: string, options?: Options & { data?: unknown }) =>
      request("DELETE", path, options?.data, options),
  };
}
