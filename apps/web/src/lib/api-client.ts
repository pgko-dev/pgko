import * as v from "valibot";

import { Common } from "@pgko.dev/config";

import { ApiError, ApiNetworkError } from "./api-error";

type QueryValue = string | number | readonly (string | number)[] | undefined;
type Options = {
  cache?: RequestCache;
  body?: unknown;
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

// Remove after the chart installation contract has reached all readers.
function adaptBundle(value: unknown) {
  if (!value || typeof value !== "object" || !("songs" in value) || !Array.isArray(value.songs))
    return;
  for (const song of value.songs) {
    if (song && typeof song.id === "string" && !("chartKey" in song))
      Object.assign(song, { chartKey: song.id, contentHash: null, playSongId: null });
  }
}

function adaptBundles(value: unknown) {
  if (!value || typeof value !== "object") return;
  if ("bundles" in value && Array.isArray(value.bundles)) value.bundles.forEach(adaptBundle);
  else adaptBundle("bundle" in value ? value.bundle : value);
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

  async function request(method: string, path: string, options: Options = {}) {
    const { signal, body: data } = options;
    signal?.throwIfAborted();
    const url = path + queryString(options.params);
    const headers = new Headers(options.headers);
    const body = data instanceof FormData ? data : JSON.stringify(data);
    if (typeof body === "string") headers.set("Content-Type", "application/json");
    const init = {
      method,
      signal,
      headers,
      body,
      ...(options.cache ? { cache: options.cache } : {}),
    };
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

  function withMethod(method: string) {
    function call(path: string, schema?: undefined, options?: Options): Promise<void>;
    function call<S extends v.GenericSchema>(
      path: string,
      schema: S,
      options?: Options,
    ): Promise<v.InferOutput<S>>;
    async function call(path: string, schema?: v.GenericSchema, options?: Options) {
      const { data } = await request(method, path, options);
      if (path.startsWith("/api/bundles")) adaptBundles(data);
      if (schema) return v.parse(schema, data);
    }
    return call;
  }

  return {
    get: withMethod("GET"),
    post: withMethod("POST"),
    put: withMethod("PUT"),
    patch: withMethod("PATCH"),
    delete: withMethod("DELETE"),
  };
}
