import { expect, test } from "bun:test";

import { ugcDependencies, parseUgc } from "./index";

async function read(...lines: string[]) {
  const header = [
    "@SONGID\tx",
    "@TITLE\tT",
    "@ARTIST\tA",
    "@DESIGN\tD",
    "@DIFF\t1",
    "@LEVEL\t1",
    "@CONST\t1",
    ...lines,
    "@ENDHEAD",
    "@BGM\tignored",
  ].join("\n");
  return ugcDependencies((await parseUgc(new Response(header).body!)).header);
}
test("keeps both backgrounds, independent field and last valid custom wall", async () => {
  expect(
    await read(
      "@BGM\told",
      "@bgm\t..\\音 楽.ogg",
      "@BGM",
      "@JACKET\tcover.png",
      '@CMT\t#meta bg "背景 #1.png"',
      "@CMT\t#meta bg bad args",
      "@BGIMG\tbase.mp4",
      "@FLDIMG\tfield.png",
      "@CMT\t#meta wall first.png",
      '@CMT\t#meta wall "画像\\墙 面.png" Normal 0',
      "@CMT\t#meta wall bad sideways",
      "@CMT\t#meta wall bad 2147483648",
      "@CMT\t#meta stage 1",
    ),
  ).toEqual([
    { role: "bgm", reference: "..\\音 楽.ogg" },
    { role: "jacket", reference: "cover.png" },
    { role: "background", reference: "base.mp4" },
    { role: "fieldImage", reference: "field.png" },
    { role: "metaBackground", reference: "背景 #1.png" },
    { role: "wall", reference: "画像\\墙 面.png", wallWidth: "normal", wallId: 0 },
  ]);
});
test("escaped command lines, explicit ID without width and empty bg reset", async () => {
  expect(
    await read(
      '@CMT\t#meta bg old\\r\\n#meta wall "a\\n#meta.png" 42',
      '@CMT\t#meta bg ""',
      "@CMT\t#meta wall other.png -1",
    ),
  ).toEqual([{ role: "wall", reference: "a\\n#meta.png", wallId: 42, wallWidth: "wide" }]);
});
