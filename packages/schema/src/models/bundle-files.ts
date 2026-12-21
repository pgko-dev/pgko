import * as v from "valibot";

import { dateFrom, uuidString } from "../primitives.js";

const sha256 = v.pipe(v.string(), v.regex(/^[a-f0-9]{64}$/));
const positive = v.pipe(v.number(), v.integer(), v.minValue(1));
const download = {
  status: v.literal("ready"),
  url: v.string(),
  size: positive,
  sha256,
};
const unavailable = {
  status: v.picklist(["missing", "failed", "unsupported"]),
  reason: v.picklist(["missing_source", "invalid_path", "unsupported_format", "processing_failed"]),
};
export const BundleFileSchema = v.variant("status", [
  v.object({
    ...download,
    contentType: v.literal("application/octet-stream"),
    encoding: v.picklist(["utf-8", "shift_jis"]),
  }),
  v.object(unavailable),
]);
export type BundleFile = v.InferOutput<typeof BundleFileSchema>;

export const BundleAssetSchema = v.variant("contentType", [
  v.object({
    ...download,
    contentType: v.literal("audio/ogg"),
    codec: v.literal("opus"),
    bitrate: positive,
    sampleRate: v.literal(48000),
  }),
  v.object({
    ...download,
    contentType: v.literal("image/webp"),
    width: positive,
    height: positive,
  }),
]);
const dependency = {
  role: v.picklist(["bgm", "jacket", "background", "fieldImage", "metaBackground", "wall"]),
  reference: v.string(),
  wallWidth: v.optional(v.picklist(["normal", "wide"])),
  wallId: v.optional(v.pipe(v.number(), v.integer(), v.minValue(0), v.maxValue(2147483647))),
};
export const BundleDependencySchema = v.variant("status", [
  v.object({ ...dependency, status: v.literal("ready"), assetId: sha256 }),
  v.object({ ...dependency, ...unavailable }),
]);

export const BundleFilesResponseSchema = v.object({
  bundleId: uuidString(),
  revision: positive,
  status: v.picklist(["pending", "ready", "partial", "failed"]),
  expiresAt: v.nullable(dateFrom()),
  charts: v.array(
    v.object({
      id: uuidString(),
      path: v.string(),
      file: BundleFileSchema,
      dependencies: v.array(BundleDependencySchema),
    }),
  ),
  assets: v.record(sha256, BundleAssetSchema),
});
export type BundleFilesResponse = v.InferOutput<typeof BundleFilesResponseSchema>;
