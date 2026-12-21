import * as v from "valibot";

import { dateFrom, uuidString } from "../primitives.js";

import { Blake3Schema, ChartMetadataSchema, BundlePublicUploaderSchema } from "./bundle.js";

const positive = v.pipe(v.number(), v.integer(), v.minValue(1));
const download = {
  status: v.literal("ready"),
  url: v.string(),
  size: positive,
  blake3: Blake3Schema,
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
  reference: v.string(),
  wallWidth: v.optional(v.picklist(["normal", "wide"])),
  wallId: v.optional(v.pipe(v.number(), v.integer(), v.minValue(0), v.maxValue(2147483647))),
};
const visualRoles = ["jacket", "background", "fieldImage", "metaBackground", "wall"] as const;
const available = { status: v.literal("ready"), assetId: Blake3Schema };
export const BundleDependencySchema = v.union([
  v.object({
    ...dependency,
    ...available,
    role: v.literal("bgm"),
    sourceBlake3: Blake3Schema,
    audioProfile: v.string(),
  }),
  v.object({ ...dependency, ...available, role: v.picklist(visualRoles) }),
  v.object({ ...dependency, role: v.picklist(["bgm", ...visualRoles]), ...unavailable }),
]);

export const BundleFilesResponseSchema = v.object({
  bundleId: uuidString(),
  title: v.string(),
  artist: v.string(),
  uploadedBy: BundlePublicUploaderSchema,
  tags: v.array(v.string()),
  revision: positive,
  status: v.picklist(["pending", "ready", "partial", "failed"]),
  expiresAt: v.nullable(dateFrom()),
  charts: v.array(
    v.object({
      ...ChartMetadataSchema.entries,
      id: uuidString(),
      installStatus: v.picklist(["ready", "partial", "unavailable"]),
      path: v.string(),
      file: BundleFileSchema,
      dependencies: v.array(BundleDependencySchema),
    }),
  ),
  assets: v.record(Blake3Schema, BundleAssetSchema),
});
export type BundleFilesResponse = v.InferOutput<typeof BundleFilesResponseSchema>;
