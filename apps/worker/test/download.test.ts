import { afterEach, expect, mock, spyOn, test } from "bun:test";

import download from "../src/download";

const env = {
  API_HOST: "api.example.com",
  DOWNLOAD_ORIGIN: "https://download.example.com",
  CDN_ORIGIN: "https://cdn.example.com",
  S3_ORIGIN: "https://bucket.example.com",
  S3_BUCKET: "bundles",
};

const path = "/bundles/019caff4-8d7e-7000-bac0-f1c744ba2ff9.zip";
const query = "X-Amz-Expires=3600&X-Amz-Signature=test%2Bsignature";
const source = new URL(`/bundles${path}?${query}`, env.S3_ORIGIN);
const target = new URL(path, env.DOWNLOAD_ORIGIN);
target.searchParams.set("source", query);

afterEach(() => mock.restore());

test("moves the signed /zip redirect to the download host", async () => {
  spyOn(globalThis, "fetch").mockResolvedValue(
    new Response(null, {
      status: 302,
      headers: { Location: source.href, "Cache-Control": "private, no-store" },
    }),
  );
  const request = new Request(`https://${env.API_HOST}/api/download${path.slice(0, -4)}/zip`);
  const response = await download.fetch(request, env);

  expect(response.status).toBe(302);
  expect(response.headers.get("Location")).toBe(target.href);
  expect(response.headers.get("Cache-Control")).toBe("private, no-store");
});

test("passes the retired /file path through without ZIP redirect handling", async () => {
  const missing = new Response(null, { status: 404 });
  const fetcher = spyOn(globalThis, "fetch").mockResolvedValue(missing);
  const request = new Request(`https://${env.API_HOST}/api/download${path.slice(0, -4)}/file`);
  expect(await download.fetch(request, env)).toBe(missing);
  expect(fetcher).toHaveBeenCalledWith(request);
});

test("passes file manifests through without ZIP redirect handling", async () => {
  const manifest = Response.json(
    { charts: [] },
    { headers: { "Cache-Control": "private, no-store" } },
  );
  const fetcher = spyOn(globalThis, "fetch").mockResolvedValue(manifest);
  const request = new Request(`https://${env.API_HOST}/api/download${path.slice(0, -4)}/files`);
  expect(await download.fetch(request, env)).toBe(manifest);
  expect(fetcher).toHaveBeenCalledWith(request);
});

test("passes through a relative redirect from the API", async () => {
  spyOn(globalThis, "fetch").mockResolvedValue(
    new Response(null, { status: 302, headers: { Location: "/maintenance" } }),
  );
  const request = new Request(`https://${env.API_HOST}/api/download${path.slice(0, -4)}/zip`);
  const response = await download.fetch(request, env);

  expect(response.status).toBe(302);
  expect(response.headers.get("Location")).toBe("/maintenance");
});

test("never tries the CDN when R2 rejects the signed URL", async () => {
  const fetcher = spyOn(globalThis, "fetch").mockResolvedValue(new Response(null, { status: 403 }));
  const response = await download.fetch(new Request(target), env);

  expect(response.status).toBe(403);
  expect(fetcher).toHaveBeenCalledTimes(1);
  expect(fetcher.mock.calls[0]?.[0]).toEqual(source);
});

test("serves the requested bytes from the CDN using a versioned key with no signed query", async () => {
  const fetcher = spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(new Response("a", { status: 206, headers: { ETag: '"v1"' } }))
    .mockResolvedValueOnce(
      new Response("b", {
        status: 206,
        headers: { ETag: '"v1"', "Content-Range": "bytes 1-1/3", "CF-Cache-Status": "HIT" },
      }),
    );
  const request = new Request(target, { headers: { Range: "bytes=1-1" } });
  const response = await download.fetch(request, env);

  expect(response.status).toBe(206);
  expect(response.headers.get("Content-Range")).toBe("bytes 1-1/3");
  expect(response.headers.get("X-PGKO-Cache-Status")).toBe("HIT");
  expect(await response.text()).toBe("b");
  expect(fetcher.mock.calls[1]?.[0]).toEqual(
    new URL(`${path}?download-version=%22v1%22`, env.CDN_ORIGIN),
  );
  expect(new Headers(fetcher.mock.calls[1]?.[1]?.headers).get("Range")).toBe("bytes=1-1");
});

test("falls back to R2 if the CDN has a different version", async () => {
  const fetcher = spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(new Response("a", { status: 206, headers: { ETag: '"v1"' } }))
    .mockResolvedValueOnce(new Response("old", { headers: { ETag: '"v0"' } }))
    .mockResolvedValueOnce(new Response("new"));
  const response = await download.fetch(new Request(target), env);

  expect(await response.text()).toBe("new");
  expect(fetcher.mock.calls[2]?.[0]).toEqual(source);
});

test("falls back to the signed object when the CDN origin is unavailable", async () => {
  const fetcher = spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(new Response("a", { status: 206, headers: { ETag: '"v1"' } }))
    .mockResolvedValueOnce(new Response("zip"));
  const response = await download.fetch(new Request(target), { ...env, CDN_ORIGIN: "" });

  expect(await response.text()).toBe("zip");
  expect(fetcher).toHaveBeenCalledTimes(2);
  expect(fetcher.mock.calls[1]?.[0]).toEqual(source);
  expect(response.headers.get("Cache-Control")).toBe("private, no-store");
});

test("HEAD fallback returns the full object length and ignores Range", async () => {
  const fetcher = spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(
      new Response("a", {
        status: 206,
        headers: { ETag: '"v1"', "Content-Range": "bytes 0-0/3", "Content-Length": "1" },
      }),
    )
    .mockRejectedValueOnce(new Error("CDN unavailable"));
  const request = new Request(target, {
    method: "HEAD",
    headers: { Range: "bytes=1-1", "If-Range": '"v1"' },
  });
  const response = await download.fetch(request, env);

  const cdnHeaders = new Headers(fetcher.mock.calls[1]?.[1]?.headers);
  expect(cdnHeaders.has("Range")).toBe(false);
  expect(cdnHeaders.has("If-Range")).toBe(false);
  expect(fetcher).toHaveBeenCalledTimes(2);
  expect(response.status).toBe(200);
  expect(response.headers.get("Content-Length")).toBe("3");
  expect(response.headers.has("Content-Range")).toBe(false);
  expect(response.body).toBeNull();
});

test("HEAD fallback lets R2 evaluate conditional requests after validating the signature", async () => {
  const fetcher = spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(new Response("a", { status: 206, headers: { ETag: '"v1"' } }))
    .mockRejectedValueOnce(new Error("CDN unavailable"))
    .mockResolvedValueOnce(new Response(null, { status: 304, headers: { ETag: '"v1"' } }));
  const request = new Request(target, { method: "HEAD", headers: { "If-None-Match": '"v1"' } });
  const response = await download.fetch(request, env);

  expect(fetcher.mock.calls[0]?.[0]).toEqual(source);
  expect(new Headers(fetcher.mock.calls[0]?.[1]?.headers).has("If-None-Match")).toBe(false);
  expect(fetcher.mock.calls[2]?.[0]).toEqual(source);
  const fallbackHeaders = new Headers(fetcher.mock.calls[2]?.[1]?.headers);
  expect(fallbackHeaders.get("If-None-Match")).toBe('"v1"');
  expect(fallbackHeaders.get("Range")).toBe("bytes=0-0");
  expect(response.status).toBe(304);
  expect(response.body).toBeNull();
});
