import * as v from "valibot";

import { BundleFilesResponseSchema } from "@pgko.dev/schema";
import type { ChartDiagnostic, ChartLayout, PreparedChart, UgcChart } from "@pgko.dev/ugc-render";

import { apiClient } from "@/lib/api";

import { parseInWorker } from "./worker-client";

// The previous manifest uses a separate digest namespace. Only read preview fields.
const sha256 = v.pipe(v.string(), v.regex(/^[a-f0-9]{64}$/));
const unavailable = v.picklist(["missing", "failed", "unsupported"]);
const legacy = v.object({
  ...v.pick(BundleFilesResponseSchema, ["bundleId", "revision", "status"]).entries,
  title: v.optional(v.never()),
  charts: v.array(
    v.object({
      id: v.string(),
      file: v.variant("status", [
        v.object({
          status: v.literal("ready"),
          url: v.string(),
          sha256,
          encoding: v.picklist(["utf-8", "shift_jis"]),
        }),
        v.object({ status: unavailable }),
      ]),
      dependencies: v.array(
        v.variant("status", [
          v.object({ role: v.string(), status: v.literal("ready"), assetId: sha256 }),
          v.object({ role: v.string(), status: unavailable }),
        ]),
      ),
    }),
  ),
  assets: v.record(sha256, v.object({ url: v.string(), contentType: v.string(), sha256 })),
});
const previewSchema = v.union([BundleFilesResponseSchema, legacy]);
type PreviewManifest = v.InferOutput<typeof previewSchema>;

function cacheKey(entry: PreviewManifest["charts"][number]) {
  const file = entry.file;
  if (file.status !== "ready") throw new PreviewLoadError("unavailable");
  const id = "chartKey" in entry ? entry.chartKey : entry.id;
  const hash = "blake3" in file ? "blake3:" + file.blake3 : "sha256:" + file.sha256;
  return `${id}:${hash}:${file.encoding}`;
}

export class PreviewLoadError extends Error {
  readonly code: "pending" | "unavailable" | "invalid" | "revision" | "network" | "timeout";
  readonly diagnostics: ChartDiagnostic[];
  constructor(code: PreviewLoadError["code"], diagnostics: ChartDiagnostic[] = []) {
    super(code);
    this.code = code;
    this.diagnostics = diagnostics;
  }
}

export type LoadedBeatmap = {
  chart: UgcChart;
  layout: ChartLayout;
  hits: number[];
  diagnostics: ChartDiagnostic[];
  musicUrl?: string;
  revision: number;
};
export function musicUrlFor(manifest: PreviewManifest, id: string) {
  const entry = manifest.charts.find((chart) => chart.id === id);
  const music = entry?.dependencies.find((item) => item.role === "bgm");
  if (music?.status !== "ready") return;
  const asset = manifest.assets[music.assetId];
  if (asset?.contentType !== "audio/ogg") return;
  if (("blake3" in asset ? asset.blake3 : asset.sha256) === music.assetId) return asset.url;
}

async function readBeatmap(response: Response): Promise<ArrayBuffer> {
  if (!response.ok) throw new PreviewLoadError("network");
  const maximumBytes = 16 * 1024 * 1024;
  const reader = response.body?.getReader();
  if (!reader) throw new PreviewLoadError("network");
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    while (true) {
      const next = await reader.read();
      if (next.done) break;
      length += next.value.byteLength;
      if (length > maximumBytes) throw new PreviewLoadError("invalid");
      chunks.push(next.value);
    }
  } finally {
    await reader.cancel();
    reader.releaseLock();
  }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes.buffer;
}

/** Song pack cache with a fixed entry limit. Never retains media, workers or canvases. */
export class PreviewLoader {
  private readonly cached = new Map<string, PreparedChart>();
  private scope?: string;

  async manifest(bundleId: string, revision: number, signal: AbortSignal, renew = false) {
    const scope = `${bundleId}:${revision}`;
    if (this.scope !== scope) {
      this.cached.clear();
      this.scope = scope;
    }
    const manifest = await apiClient.get(`/api/bundles/${bundleId}/files`, previewSchema, {
      signal,
      cache: renew ? "no-store" : undefined,
    });
    signal.throwIfAborted();
    if (manifest.bundleId !== bundleId || manifest.revision !== revision) {
      this.cached.clear();
      throw new PreviewLoadError("revision");
    }
    if (manifest.status === "pending") throw new PreviewLoadError("pending");
    return manifest;
  }

  async load(
    bundleId: string,
    beatmapId: string,
    revision: number,
    signal: AbortSignal,
  ): Promise<LoadedBeatmap> {
    let manifest = await this.manifest(bundleId, revision, signal);
    let entry = manifest.charts.find((beatmap) => beatmap.id === beatmapId);
    if (entry?.file.status !== "ready") throw new PreviewLoadError("unavailable");

    const key = cacheKey(entry);
    let parsed = this.cached.get(key);
    if (!parsed) {
      let bytes: ArrayBuffer;
      try {
        bytes = await readBeatmap(await fetch(entry.file.url, { signal, credentials: "omit" }));
      } catch (error) {
        if (signal.aborted || (error instanceof PreviewLoadError && error.code === "invalid"))
          throw error;
        manifest = await this.manifest(bundleId, revision, signal, true);
        entry = manifest.charts.find((beatmap) => beatmap.id === beatmapId);
        if (entry?.file.status !== "ready") throw new PreviewLoadError("unavailable");
        if (key !== cacheKey(entry)) throw new PreviewLoadError("revision");
        bytes = await readBeatmap(await fetch(entry.file.url, { signal, credentials: "omit" }));
      }
      parsed = await parseBeatmap(bytes, signal);
      this.cached.set(key, parsed);
      if (this.cached.size > 3) this.cached.delete(this.cached.keys().next().value!);
    }
    if (!parsed.chart || !parsed.layout || !parsed.hits)
      throw new PreviewLoadError("invalid", parsed.diagnostics);
    return {
      chart: parsed.chart,
      layout: parsed.layout,
      hits: parsed.hits,
      diagnostics: parsed.diagnostics,
      revision,
      musicUrl: musicUrlFor(manifest, beatmapId),
    };
  }
}

async function parseBeatmap(bytes: ArrayBuffer, signal: AbortSignal) {
  try {
    const parsed = await parseInWorker(bytes, signal);
    signal.throwIfAborted();
    return parsed;
  } catch (error) {
    if (signal.aborted) throw error;
    throw new PreviewLoadError("invalid");
  }
}
