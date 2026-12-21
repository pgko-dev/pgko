# Downloading charts and media

Use `GET /api/bundles/{bundleId}/files` once per released bundle. There are no processing options. The web preview, offline players and download managers share this response. Fetching a manifest or downloading media never increments ZIP download counts.

```json
{
  "bundleId": "01900000-0000-7000-8000-000000000000",
  "revision": 3,
  "status": "partial",
  "expiresAt": "2026-12-21T12:00:00Z",
  "charts": [
    {
      "id": "01900000-0000-7000-8000-000000000001",
      "path": "Charts/Master.ugc",
      "file": {
        "status": "ready",
        "encoding": "shift_jis",
        "contentType": "application/octet-stream",
        "url": "https://example.org/chart",
        "sha256": "abababababababababababababababababababababababababababababababab",
        "size": 14921
      },
      "dependencies": [
        {
          "role": "bgm",
          "reference": "../Music.wav",
          "status": "ready",
          "assetId": "cdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcd"
        },
        {
          "role": "wall",
          "reference": "../Images/Wall A.png",
          "wallWidth": "normal",
          "wallId": 42,
          "status": "missing",
          "reason": "missing_source"
        }
      ]
    }
  ],
  "assets": {
    "cdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcd": {
      "status": "ready",
      "contentType": "audio/ogg",
      "codec": "opus",
      "bitrate": 128000,
      "sampleRate": 48000,
      "size": 3243941,
      "sha256": "cdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcd",
      "url": "https://example.org/audio"
    }
  }
}
```

## Choose files

Match the bundle revision and chart UUID. Original UGC bytes include the author's comments, paths, timing and song ID. Decode using `utf-8` or `shift_jis` only if needed. Treat paths and references as untrusted metadata. Keep the original bytes in a hash cache and do any player-specific adaptation locally.

| Role           | Effective declaration | Download                                          |
| -------------- | --------------------- | ------------------------------------------------- |
| bgm            | @BGM                  | Full Ogg Opus, 48 kHz, 128 kbit/s target VBR      |
| jacket         | @JACKET               | 300 × 300 WebP                                    |
| background     | @BGIMG                | WebP up to 1920 × 1080, aspect preserved          |
| metaBackground | @CMT #meta bg         | Same background policy, preferred by PenguinTools |
| fieldImage     | @FLDIMG               | Original dimensions, lossless WebP                |
| wall           | @CMT #meta wall       | Original dimensions, lossless WebP                |

Images include pixel `width` and `height`. Both background declarations can coexist. Keep field and wall bindings separate even when the bytes match. Standard header fields are tab-separated. The last declaration per source wins. Extension commands take quoted paths with spaces. A wall accepts optional `normal` or `wide` (default) followed by an optional non-negative integer ID. Omitted ID follows the player default. A malformed argument list does not erase a valid extension. See [PenguinTools command handling](https://github.com/ChuniPingu/PenguinTools/blob/cc8dfda449d0a358ba2c4feff1dfc5d40cfedb1e/PenguinTools.Chart/Parser/ChartPostProcessor.cs).

Missing declarations have no dependency. Inspect each file and dependency even on a `partial` bundle. A `pending` response may have no charts or expiry. Retry later. A `failed` bundle has no usable chart. Unavailable entries omit the URL or asset ID.

- `missing` with `missing_source` or `invalid_path` means an absent or unsafe source.
- `unsupported` with `unsupported_format` includes video, animations and unsupported media. Static PNG, JPEG and WebP are accepted for visual conversion. Skip the effect or let the user explicitly choose the original ZIP.
- `failed` with `processing_failed` indicates a processing error. Other charts and audio may still work.

## Cache and resume

1. Look up each ready dependency in `assets[assetId]`. The ID equals the lowercase SHA-256 of the delivered bytes. Sum `size` in bytes once per uncached digest, including the chart. The preview only needs the chart and optionally its BGM.
2. Use the opaque signed GET URL without cookies or API credentials. Do not persist it as identity. Prefer one GET for small files. For large files send one range per request, e.g. `Range: bytes=1048576-2097151`. Check 206, Content-Range, Content-Length and the strong ETag before assembling chunks. Use If-Match for subsequent chunks. Restart on validator mismatch or an unexpected 200. Verify the complete SHA-256 before installing.
3. Refresh the manifest after expiry or a rejected signature. URLs typically last one hour. Compare hashes even at the same revision because derived files can change. Keep matching local bytes. Recheck the revision when switching charts. Never fetch a URL embedded in a chart.

## Upgrading clients

This contract replaces `fileMappings[reference]`. Select by role on each chart and follow its asset ID. The same path can produce different outputs. Deploy readers that can handle either response before switching the service. Refresh open browser tabs when upgrading. Only the current format is exported in the shared schema and API reference.
