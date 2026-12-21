interface DownloadEnv {
  API_HOST: string;
  DOWNLOAD_ORIGIN: string;
  CDN_ORIGIN: string;
  S3_ORIGIN: string;
  S3_BUCKET: string;
}

const uuid = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const apiPath = new RegExp(`^/api/download/bundles/${uuid}/(?:zip|file)/?$`, "i");
const zipPath = new RegExp(String.raw`^/bundles/${uuid}\.zip$`, "i");
const conditionalHeaders = [
  "If-Match",
  "If-None-Match",
  "If-Modified-Since",
  "If-Unmodified-Since",
];
const rangeHeaders = ["Range", "If-Range", ...conditionalHeaders];
const proofRange = "bytes=0-0";

function signedQuery(url: URL): boolean {
  return url.searchParams.has("X-Amz-Signature") && url.searchParams.has("X-Amz-Expires");
}

function downloadResponse(response: Response, source?: Response): Response {
  const headers = new Headers(response.headers);
  const disposition = source?.headers.get("Content-Disposition");
  if (disposition) {
    headers.set("Content-Disposition", disposition);
  }

  const cacheStatus = headers.get("CF-Cache-Status");
  if (source && cacheStatus) {
    headers.set("X-PGKO-Cache-Status", cacheStatus);
  }

  // The edge fetch caches the ZIP by version. The signed client URL is temporary.
  headers.set("Cache-Control", "private, no-store");
  return new Response(response.body, { status: response.status, headers });
}

function downloadError(status: number): Response {
  return new Response(null, { status, headers: { "Cache-Control": "private, no-store" } });
}

async function redirectDownload(request: Request, env: DownloadEnv): Promise<Response> {
  const response = await fetch(request, { redirect: "manual" });
  const location = response.headers.get("Location");
  if (response.status !== 302 || !location || !env.S3_ORIGIN || !env.S3_BUCKET) {
    return response;
  }

  const source = URL.parse(location);
  if (!source) {
    return response;
  }

  const bucketPath = `/${env.S3_BUCKET}`;
  const path = source.pathname.slice(bucketPath.length);
  if (
    source.origin !== env.S3_ORIGIN ||
    !source.pathname.startsWith(`${bucketPath}/`) ||
    !zipPath.test(path) ||
    !signedQuery(source)
  ) {
    return response;
  }

  const target = new URL(path, env.DOWNLOAD_ORIGIN);
  target.searchParams.set("source", source.search.slice(1));
  const headers = new Headers(response.headers);
  headers.set("Location", target.href);
  return new Response(response.body, { status: 302, headers });
}

function fetchSignedObject(source: URL, headers: HeadersInit): Promise<Response> {
  return fetch(source, {
    headers,
    redirect: "manual",
    cache: "no-store",
  });
}

function downloadHeaders(request: Request): Headers {
  const headers = new Headers();
  for (const header of request.method === "HEAD" ? conditionalHeaders : rangeHeaders) {
    const value = request.headers.get(header);
    if (value !== null) {
      headers.set(header, value);
    }
  }
  return headers;
}

async function readCachedDownload(
  pathname: string,
  method: string,
  cdnOrigin: string,
  headers: Headers,
  proof: Response,
): Promise<Response | null> {
  const etag = proof.headers.get("ETag");
  if (!etag) {
    return null;
  }

  try {
    const cdn = new URL(pathname, cdnOrigin);
    cdn.searchParams.set("download-version", etag);
    const cached = await fetch(cdn, {
      method,
      headers,
      redirect: "manual",
      cf: { cacheEverything: true, cacheTtlByStatus: { "200-299": 3600, "300-599": -1 } },
    });
    if ((cached.ok || cached.status === 304) && cached.headers.get("ETag") === etag) {
      return downloadResponse(cached, proof);
    }
    await cached.body?.cancel();
  } catch {
    // The signed object remains available even when the CDN fetch fails.
  }
  return null;
}

function headResponse(response: Response): Response {
  const headers = new Headers(response.headers);
  if (response.status === 206) {
    const total = headers.get("Content-Range")?.match(/\/(\d+)$/)?.[1];
    headers.delete("Content-Range");
    headers.delete("Content-Length");
    if (total) {
      headers.set("Content-Length", total);
    }
  }
  headers.set("Cache-Control", "private, no-store");
  return new Response(null, { status: response.status === 206 ? 200 : response.status, headers });
}

async function readHeadFromSource(
  source: URL,
  headers: Headers,
  proof: Response,
): Promise<Response> {
  if (headers.keys().next().done) {
    return headResponse(proof);
  }

  // A presigned GET cannot authorize HEAD. Let R2 evaluate the preconditions on a one-byte GET.
  const probeHeaders = new Headers(headers);
  probeHeaders.set("Range", proofRange);
  const response = await fetchSignedObject(source, probeHeaders);
  await response.body?.cancel();
  return headResponse(response);
}

async function serveDownload(request: Request, url: URL, env: DownloadEnv): Promise<Response> {
  const query = url.searchParams.get("source");
  const isHead = request.method === "HEAD";
  if (
    (request.method !== "GET" && !isHead) ||
    !zipPath.test(url.pathname) ||
    !query ||
    !env.S3_ORIGIN ||
    !env.S3_BUCKET
  ) {
    return downloadError(404);
  }

  const source = new URL(`/${env.S3_BUCKET}${url.pathname}`, env.S3_ORIGIN);
  source.search = query;
  if (!signedQuery(source)) {
    return downloadError(403);
  }

  // Validate the original presigned GET against R2 before reading from a shared cache.
  const proof = await fetchSignedObject(source, { Range: proofRange });
  if (!isHead && !proof.ok) {
    return downloadResponse(proof);
  }
  await proof.body?.cancel();
  if (proof.status !== 206) {
    return proof.ok ? downloadError(502) : headResponse(proof);
  }

  const headers = downloadHeaders(request);
  const cached = await readCachedDownload(
    url.pathname,
    request.method,
    env.CDN_ORIGIN,
    headers,
    proof,
  );
  if (cached) {
    return cached;
  }
  return isHead
    ? readHeadFromSource(source, headers, proof)
    : downloadResponse(await fetchSignedObject(source, headers));
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.origin === env.DOWNLOAD_ORIGIN) {
      try {
        return await serveDownload(request, url, env);
      } catch {
        return downloadError(502);
      }
    }
    if (request.method === "GET" && url.hostname === env.API_HOST && apiPath.test(url.pathname)) {
      return redirectDownload(request, env);
    }
    return fetch(request);
  },
} satisfies ExportedHandler<DownloadEnv>;
