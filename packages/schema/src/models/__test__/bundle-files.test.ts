import { expect, test } from "bun:test";

import * as v from "valibot";

import { BundleFileSchema, BundleFilesResponseSchema } from "../bundle-files.js";

import sample from "./chart-installation.json";

const bundleId = "01900000-0000-7000-8000-000000000000";
const hash = "a".repeat(64);
const metadata = {
  title: "Collection",
  artist: "Artists",
  uploadedBy: { id: bundleId, name: "Test" },
  tags: [],
};
const readyFile = {
  status: "ready",
  url: "https://assets.example.test/file",
  contentType: "audio/ogg",
  codec: "opus",
  bitrate: 128000,
  sampleRate: 48000,
  size: 42,
  hash,
} as const;

test("manifest contract preserves exact chart references and normalizes expiry", () => {
  const response = v.parse(BundleFilesResponseSchema, {
    ...metadata,
    bundleId,
    revision: 2,
    status: "partial",
    expiresAt: "2026-10-02T00:00:00.000Z",
    charts: [
      {
        id: bundleId,
        chartKey: bundleId,
        contentHash: hash,
        playSongId: 800000,
        songId: null,
        title: "Title",
        artist: "Artist",
        designer: "Designer",
        difficulty: 3,
        level: "14+",
        constant: 14.8,
        bpm: 180,
        weAttribute: null,
        installStatus: "partial",
        path: "folder/chart.ugc",
        file: { ...readyFile, contentType: "application/octet-stream", encoding: "shift_jis" },
        dependencies: [
          {
            role: "bgm",
            reference: "../Music Name.wav",
            status: "ready",
            assetId: hash,
            sourceHash: "b".repeat(64),
            audioProfile: "opus-v1-128000",
          },
          {
            role: "wall",
            reference: "missing.png",
            wallWidth: "wide",
            wallId: 42,
            status: "missing",
            reason: "missing_source",
          },
        ],
      },
    ],
    assets: { [hash]: readyFile },
  });

  expect(response.expiresAt).toEqual(new Date("2026-10-02T00:00:00.000Z"));
  expect(response.assets[hash]).toEqual(readyFile);
  expect(response.charts[0]?.dependencies[0]?.reference).toBe("../Music Name.wav");
  expect(response.charts[0]?.dependencies[1]).toMatchObject({
    status: "missing",
    reason: "missing_source",
  });
});

test("two charts share a transfer and retain independent installation versions", () => {
  const parsed = v.parse(BundleFilesResponseSchema, sample.manifest);
  expect(parsed.charts.map((c) => c.installStatus)).toEqual(["ready", "partial"]);
  expect(new Set(parsed.charts.map((c) => c.playSongId)).size).toBe(1);
  expect(new Set(parsed.charts.map((c) => c.contentHash)).size).toBe(2);
  for (const chart of parsed.charts) {
    expect(chart.contentHash).toBe(
      sample.vectors.find((v) => v.chartKey === chart.chartKey)!.contentHash,
    );
    expect(chart.id).not.toBe(chart.chartKey);
    const audio = chart.dependencies.find((d) => d.role === "bgm");
    if (audio?.status !== "ready" || audio.role !== "bgm" || chart.file.status !== "ready")
      throw Error("Missing playable files");
    const asset = parsed.assets[audio.assetId]!;
    expect(asset.hash).toBe(audio.assetId);
    expect(audio.sourceHash).not.toBe(asset.hash);
    for (const download of [asset, chart.file]) {
      const name = new URL(download.url).pathname.slice(1) as keyof typeof sample.filesBase64;
      expect(Buffer.from(sample.filesBase64[name], "base64")).toHaveLength(download.size);
    }
  }
  expect(parsed.charts[1]?.dependencies[1]?.wallId).toBe(0);
  for (const field of ["sourceHash", "audioProfile", "assetId"]) {
    const invalid = structuredClone(sample.manifest);
    Reflect.deleteProperty(invalid.charts[0]!.dependencies[0]!, field);
    expect(v.safeParse(BundleFilesResponseSchema, invalid).success).toBe(false);
  }
});

const invalidFiles: unknown[] = [
  { status: "ready", contentType: "audio/ogg" },
  { status: "ready", url: "https://assets.example.test/file" },
  { ...readyFile, codec: "vorbis" },
  { ...readyFile, hash: undefined },
  { ...readyFile, hash: "A".repeat(64) },
  { status: "failed" },
  { status: "missing", reason: "unknown" },
];

test.each(invalidFiles)("rejects incomplete or unsupported file descriptors: %j", (file) => {
  expect(v.safeParse(BundleFileSchema, file).success).toBe(false);
});

test("pending manifest supports an empty chart set without an expiry", () => {
  const pending = {
    ...metadata,
    bundleId,
    revision: 1,
    status: "pending" as const,
    expiresAt: null,
    charts: [],
    assets: {},
  };

  expect(v.parse(BundleFilesResponseSchema, pending)).toEqual(pending);
});
