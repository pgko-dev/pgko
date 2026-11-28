import { expect, test } from "bun:test";

import * as v from "valibot";

import { Common } from "@pgko.dev/config";

import { createApiClient } from "../api-client";
import { isTransientUploadError } from "../api-error";

const baseUrl = "https://api.example.test/prefix/";
const configResponse = () => Response.json({}, { headers: { [Common.CsrfToken]: "token" } });

test("sends credentials and repeated query parameters and returns validated data", async () => {
  const client = createApiClient(baseUrl, async (url, init) => {
    const requestUrl = new URL(url);
    expect(requestUrl.pathname).toBe("/prefix/api/bundles");
    expect([...requestUrl.searchParams]).toEqual([
      ["tag", "a+b"],
      ["tag", "b & c"],
      ["diff", "0"],
    ]);
    expect(init.credentials).toBe("include");
    return Response.json({ count: 3, extra: true });
  });
  const result = await client.get("/api/bundles", v.object({ count: v.number() }), {
    params: { tag: ["a+b", "b & c"], diff: [0], cursor: undefined },
  });
  expect(result).toEqual({ count: 3 });
});

test("preserves multipart boundaries and sends JSON bodies on DELETE", async () => {
  const requests: Request[] = [];
  const client = createApiClient(baseUrl, async (url, init) => {
    const request = new Request(url, init);
    requests.push(request);
    return request.method === "GET" ? configResponse() : new Response(null, { status: 204 });
  });
  const form = new FormData();
  form.append("cover", new File(["image bytes"], "cover.png"));
  await client.put("/api/cover", undefined, { body: form });
  await client.delete("/api/collab/cancel", undefined, { body: { toUserId: "member" } });
  expect(requests.map((request) => request.method)).toEqual(["GET", "PUT", "DELETE"]);
  const [, upload, cancel] = requests;
  expect(upload!.headers.get("Content-Type")).toContain("multipart/form-data; boundary=");
  const file = (await upload!.formData()).get("cover") as File;
  expect(file.name).toBe("cover.png");
  expect(await file.text()).toBe("image bytes");
  expect(cancel!.headers.get("Content-Type")).toBe("application/json");
  expect(await cancel!.json()).toEqual({ toUserId: "member" });
});

test("distinguishes an invalid success body from an HTTP error with a text body", async () => {
  const invalid = createApiClient(baseUrl, async () => Response.json({ count: "three" }));
  await expect(invalid.get("/api/example", v.object({ count: v.number() }))).rejects.toBeInstanceOf(
    v.ValiError,
  );

  const unavailable = createApiClient(
    baseUrl,
    async () =>
      new Response("unavailable", {
        status: 503,
        headers: { "Retry-After": "12" },
      }),
  );
  const error = await unavailable.get("/api/example").catch((cause) => cause);
  expect(error).toMatchObject({ name: "ApiError", status: 503, body: "unavailable" });
  expect(error.headers.get("Retry-After")).toBe("12");
});

test("keeps an in-flight abort distinct from a retryable timeout", async () => {
  for (const name of ["AbortError", "TimeoutError"]) {
    const controller = new AbortController();
    const reason = new DOMException("stopped", name);
    const client = createApiClient(baseUrl, async (_url, init) => {
      controller.abort(reason);
      init.signal!.throwIfAborted();
      throw new Error("expected an aborted signal");
    });
    const error = await client
      .get("/api/example", undefined, { signal: controller.signal })
      .catch((cause) => cause);
    expect(error).toBe(reason);
    expect(isTransientUploadError(error)).toBe(name === "TimeoutError");
  }
});
