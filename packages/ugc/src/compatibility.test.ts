import { expect, test } from "bun:test";

import { inspectUgcContent } from "./compatibility.js";
import { parseUgc } from "./parser.js";

function stream(bytes: Uint8Array<ArrayBuffer>, chunkSize = 1) {
  let offset = 0;
  return new ReadableStream<Uint8Array<ArrayBuffer>>({
    pull(controller) {
      if (offset === bytes.length) controller.close();
      else {
        controller.enqueue(bytes.slice(offset, offset + chunkSize));
        offset = Math.min(bytes.length, offset + chunkSize);
      }
    },
  });
}

test("content checks accept editor comments, future versions and preview-only failures", async () => {
  for (const body of [
    "' Created with AnyEditor v999\n@VER\t99\n@FUTURE\t1\n#0'0:q04",
    "\uFEFF@VER\t8\r\n#0'0:S0428N\r\n#60>c\uE000428",
    "@TITLE\t曲名\n@ENDHEAD\n#0'0:s04\n#120>b42",
    "@BPM\t0'0\tbad\n#100:s",
  ]) {
    expect(await inspectUgcContent(stream(new TextEncoder().encode(body)))).toEqual({
      supported: true,
      encoding: "utf-8",
    });
  }
});

test("content checks reject binary and non-UGC files, including after ENDHEAD", async () => {
  for (const [content, reason] of [
    ["", "format"],
    ["not a beatmap", "format"],
    ["' @VER\t8", "format"],
    ["@VERnot-a-command\t8", "format"],
    ["@VER\t8\n@ENDHEAD\n\0", "binary"],
  ] as const) {
    expect(await inspectUgcContent(stream(new TextEncoder().encode(content)))).toEqual({
      supported: false,
      reason,
    });
  }
  const truncated = new Uint8Array([...new TextEncoder().encode("@VER\t8\n@ENDHEAD\n"), 0x81]);
  expect(await inspectUgcContent(stream(truncated))).toEqual({
    supported: false,
    reason: "encoding",
  });
});

test("CP932 detection also selects the correct metadata decoder", async () => {
  const prefix = new TextEncoder().encode("@SONGID\ttest\n@TITLE\t");
  const suffix = new TextEncoder().encode(
    "\n@ARTIST\tTest\n@DESIGN\tTest\n@DIFF\t1\n@LEVEL\t1\n@CONST\t1\n@ENDHEAD\n",
  );
  const bytes = new Uint8Array([...prefix, 0x83, 0x65, 0x83, 0x58, 0x83, 0x67, ...suffix]);
  const result = await inspectUgcContent(stream(bytes));
  expect(result).toEqual({ supported: true, encoding: "shift_jis" });
  if (!result.supported) throw new Error("Expected compatible text");
  expect((await parseUgc(stream(bytes), result.encoding)).header.title).toBe("テスト");
});

test("a marker inside a long non-UGC line is not treated as a directive at a chunk boundary", async () => {
  const bytes = new TextEncoder().encode("x".repeat(64) + "@VER\t8");
  expect(await inspectUgcContent(stream(bytes, 32))).toEqual({
    supported: false,
    reason: "format",
  });
});
