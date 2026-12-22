import { expect, test } from "bun:test";

import { parseUgc, UgcError } from "./parser";

const encoder = new TextEncoder();
const validHeader = [
  "@SONGID\ttest",
  "@TITLE\tTest",
  "@ARTIST\tTest",
  "@DESIGN\tTest",
  "@DIFF\t1",
  "@LEVEL\t1",
  "@CONST\t1",
].join("\n");

test("distinguishes absent, empty and non-numeric author numbers", async () => {
  for (const [line, expected] of [
    ["", null],
    ["@SONGID\t", ""],
    ["@SONGID\tcustom-A", "custom-A"],
  ] as const) {
    const ugc = validHeader.replace("@SONGID\ttest", line);
    expect((await parseUgc(new Response(ugc).body!)).header.songId).toBe(expected);
  }
});

test("keeps exact music, jacket, and background references", async () => {
  const header = [
    validHeader,
    "@BGM\t../song.ogg",
    "@JACKET\tcover.png",
    "@BGIMG\tbackground.mp4",
    "@FLDIMG\tfield.png",
    "@ENDHEAD",
  ].join("\n");
  const parsed = await parseUgc(new Response(header).body!);

  expect(parsed.header.bgm).toBe("../song.ogg");
  expect(parsed.header.jacket).toBe("cover.png");
  expect(parsed.header.bgImg).toBe("background.mp4");
  expect(parsed.header.fldImg).toBe("field.png");
});

test.each([
  ["@MAINBPM\t172\n@ENDHEAD\n@BPM\t0'0\t120", 172],
  ["@BPM\t0'0\t120\n@MAINBPM\t142.5", 142.5],
  ["@BPM\t0'0\t123.5\n@ENDHEAD", 123.5],
  ["@MAINBPM\t0\n@ENDHEAD\n@BEAT\t0\t4\t4\n@BPM\t0'0\t155.25", 155.25],
  ["@MAINBPM\t-1\n@BPM\t1'0\t160\n@BPM\t0'0\t150", 150],
  ["@MAINBPM\tNaN\n@ENDHEAD\n@bpm\t0'0\t128", 128],
  ["@MAINBPM\tInfinity\n@ENDHEAD\n@BPM\t0'1\t144", undefined],
  ["@ENDHEAD\n@BPM\t0'0\t-1\n@BPM\t1'0\t120", undefined],
  ["@ENDHEAD\n#0'0:t04\n@BPM\t0'0\t160", undefined],
  ["@MAINBPM\t0\n@BPM\t0'0\t0", undefined],
] as const)("selects a positive display BPM from %s", async (timing, expected) => {
  const { header } = await parseUgc(new Response(validHeader + "\n" + timing).body!);
  expect(header.bpm).toBe(expected);
});

test("reads only the initial tempo after ENDHEAD across chunks", async () => {
  const chunks = [
    "\uFEFF" + validHeader + "\r\n@ENDHEAD\r\n@TITLE\tIgnored\n@MAINBPM\t180\n@BP",
    "M\t0'0\t147.5\r\n",
    "#0'0:t04\n",
  ];
  const stream = new ReadableStream<Uint8Array<ArrayBuffer>>(
    {
      pull(controller) {
        const chunk = chunks.shift();
        if (chunk) controller.enqueue(encoder.encode(chunk));
        else controller.close();
      },
    },
    { highWaterMark: 0 },
  );
  const { header } = await parseUgc(stream);
  expect(header).toMatchObject({ title: "Test", bpm: 147.5 });
  expect(chunks).toHaveLength(1);
});

test("stops reading and cancels after ENDHEAD, without consuming a large chart body", async () => {
  let reads = 0;
  let canceled = false;
  const stream = new ReadableStream<Uint8Array<ArrayBuffer>>(
    {
      pull(controller) {
        reads++;
        controller.enqueue(
          encoder.encode(validHeader + "\n@ENDHEAD\n" + "x".repeat(2 * 1024 * 1024)),
        );
      },
      cancel() {
        canceled = true;
      },
    },
    { highWaterMark: 0 },
  );

  expect((await parseUgc(stream)).header.title).toBe("Test");
  expect(reads).toBe(1);
  expect(canceled).toBe(true);
});

test("rejects an oversized unterminated header and cancels its stream", async () => {
  let canceled = false;
  const stream = new ReadableStream<Uint8Array<ArrayBuffer>>(
    {
      pull(controller) {
        controller.enqueue(encoder.encode("@TITLE\t" + "x".repeat(1024 * 1024)));
      },
      cancel() {
        canceled = true;
      },
    },
    { highWaterMark: 0 },
  );

  await expect(parseUgc(stream)).rejects.toBeInstanceOf(UgcError);
  expect(canceled).toBe(true);
});

test("handles split UTF-8, CRLF and a header ending at EOF", async () => {
  const bytes = encoder.encode(validHeader.replace("Test", "楽曲").replaceAll("\n", "\r\n"));
  let offset = 0;
  const stream = new ReadableStream<Uint8Array<ArrayBuffer>>({
    pull(controller) {
      if (offset === bytes.length) {
        controller.close();
      } else {
        controller.enqueue(bytes.slice(offset, ++offset));
      }
    },
  });

  expect((await parseUgc(stream)).header.title).toBe("楽曲");
});

test("accepts extended editor headers larger than 64 KiB", async () => {
  const header = validHeader + "\n" + "' editor metadata\n".repeat(5000) + "@ENDHEAD\n";
  const stream = new Response(header).body!;

  expect((await parseUgc(stream)).header.title).toBe("Test");
});
