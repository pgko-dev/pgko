/// <reference types="bun" />

import { describe, expect, it } from "bun:test";

import { Common } from "@pgko.dev/config";

import { createApiClient } from "../api-client";

function response(token?: string, status = 200, message?: string): Response {
  return Response.json(
    { message },
    {
      status,
      headers: token ? { [Common.CsrfToken]: token } : {},
    },
  );
}

describe("API CSRF recovery", () => {
  it("resynchronizes when a late response changes the cookie before the CSRF rejection arrives", async () => {
    let reads = 0;
    let browserCookie = "initial-token";
    const tokens: unknown[] = [];
    let writes = 0;
    const client = createApiClient("https://api.example.test", async (url, init) => {
      const request = new Request(url, init);
      if (request.method === "GET") {
        reads++;
        return response(browserCookie);
      }
      tokens.push(request.headers.get(Common.CsrfToken));
      if (tokens.length === 1) {
        // The rejection describes an earlier cookie. Another in-flight response
        // reaches the browser and stores a new cookie before the client handles the 403.
        browserCookie = "latest-browser-cookie";
        return response("superseded-replacement", 403, "api.error.auth.csrfInvalid");
      }
      if (request.headers.get(Common.CsrfToken) !== browserCookie) {
        return response(browserCookie, 403, "api.error.auth.csrfInvalid");
      }
      writes++;
      return response(browserCookie);
    });

    await client.post("/api/example", undefined, { body: { value: 42 } });

    expect(tokens).toEqual(["initial-token", "latest-browser-cookie"]);
    expect(reads).toBe(2);
    expect(writes).toBe(1);
  });

  it("replays a rejected mutation with the replacement token and preserves its body", async () => {
    const tokens: unknown[] = [];
    const bodies: unknown[] = [];
    const client = createApiClient("https://api.example.test", async (url, init) => {
      const request = new Request(url, init);
      if (request.method === "GET") {
        return response(tokens.length ? "fresh-token" : "stale-token");
      }
      tokens.push(request.headers.get(Common.CsrfToken));
      bodies.push(await request.text());
      if (tokens.length === 1) {
        return response("fresh-token", 403, "api.error.auth.csrfInvalid");
      }
      return response("fresh-token");
    });

    await client.post("/api/example", undefined, { body: { value: 42 } });

    expect(tokens).toEqual(["stale-token", "fresh-token"]);
    expect(bodies).toEqual(['{"value":42}', '{"value":42}']);
  });

  it("stops after one retry when the cookie remains unavailable", async () => {
    let mutations = 0;
    const client = createApiClient("https://api.example.test", async (url, init) => {
      const request = new Request(url, init);
      if (request.method === "GET") return response("initial-token");
      mutations++;
      return response(`token-${mutations}`, 403, "api.error.auth.csrfInvalid");
    });

    await expect(client.post("/api/example")).rejects.toThrow("HTTP 403");
    expect(mutations).toBe(2);
  });

  for (const [status, message, token] of [
    [403, "api.error.auth.forbidden", "new-token"],
    [500, "api.error.auth.csrfInvalid", "new-token"],
    [403, "api.error.auth.csrfInvalid", undefined],
  ] as const) {
    it(`does not replay status ${status}, message ${message}, token ${token}`, async () => {
      let mutations = 0;
      const client = createApiClient("https://api.example.test", async (url, init) => {
        const request = new Request(url, init);
        if (request.method === "GET") return response("initial-token");
        mutations++;
        return response(token, status, message);
      });

      await expect(client.post("/api/example")).rejects.toThrow(`HTTP ${status}`);
      expect(mutations).toBe(1);
    });
  }

  it("shares initialization across concurrent mutations", async () => {
    let reads = 0;
    const tokens: unknown[] = [];
    const client = createApiClient("https://api.example.test", async (url, init) => {
      const request = new Request(url, init);
      if (request.method === "GET") {
        reads++;
        return response("shared-token");
      }
      tokens.push(request.headers.get(Common.CsrfToken));
      return response("shared-token");
    });

    await Promise.all([client.post("/api/first"), client.post("/api/second")]);
    expect(reads).toBe(1);
    expect(tokens).toEqual(["shared-token", "shared-token"]);
  });

  it("shares a fresh cookie lookup across concurrent CSRF rejections", async () => {
    let reads = 0;
    let writes = 0;
    const refreshing = Promise.withResolvers<void>();
    const release = Promise.withResolvers<void>();
    const client = createApiClient("https://api.example.test", async (url, init) => {
      const request = new Request(url, init);
      if (request.method === "GET") {
        reads++;
        if (reads === 1) return response("initial-token");
        expect(request.headers.get("Cache-Control")).toBe("no-cache, no-store");
        refreshing.resolve();
        await release.promise;
        return response("current-cookie");
      }
      if (request.headers.get(Common.CsrfToken) !== "current-cookie") {
        return response("old-replacement", 403, "api.error.auth.csrfInvalid");
      }
      writes++;
      return response("current-cookie");
    });

    const requests = Promise.all([client.post("/api/first"), client.post("/api/second")]);
    await refreshing.promise;
    release.resolve();
    await requests;

    expect(reads).toBe(2);
    expect(writes).toBe(2);
  });

  for (const refreshFails of [false, true]) {
    it(`does not retry if the refresh ${refreshFails ? "fails" : "omits the token"}`, async () => {
      let reads = 0;
      let mutations = 0;
      const client = createApiClient("https://api.example.test", async (url, init) => {
        const request = new Request(url, init);
        if (request.method === "GET") {
          if (++reads === 1) return response("initial-token");
          if (refreshFails) throw new Error("Refresh unavailable");
          return response();
        }
        mutations++;
        return response("old-replacement", 403, "api.error.auth.csrfInvalid");
      });

      await expect(client.post("/api/example")).rejects.toThrow("HTTP 403");
      expect(reads).toBe(2);
      expect(mutations).toBe(1);
    });
  }
});
