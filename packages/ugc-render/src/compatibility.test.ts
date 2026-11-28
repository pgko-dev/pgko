import { expect, test } from "bun:test";

import { measureField } from "./field.js";
import { parseUgcChart } from "./parser.js";

// Authored regression fixtures for compatible lane encodings.
function parse(body: string, version = 8) {
  return parseUgcChart(new TextEncoder().encode(`@VER\t${version}\n@BPM\t0'0\t120\n${body}`));
}

test("v8 lanes use base-36 while v9 lanes use case-sensitive base-62", () => {
  const characters = "09AZaz";
  for (const [version, lanes] of [
    [8, [0, 9, 10, 35, 10, 35]],
    [9, [-16, -7, -6, 19, 20, 45]],
  ] as const) {
    const result = parse(
      Array.from(characters, (character, index) => `#0'${index * 120}:t${character}1`).join("\n"),
      version,
    );
    expect(result.diagnostics).toEqual([]);
    expect(result.chart!.notes.map((note) => note.lane)).toEqual([...lanes]);
  }
});

test("lowercase v8 lanes preserve paths and field bounds across a v9 export", () => {
  const legacy = parse(
    "@FLAG\tHIPRECISION\tTRUE\n#0'0:tc4\n#0'0:Sc428N\n#240>ca428\n#480>sc428\n" +
      "#1'0:s04\n#120>c64\n#240>ca4\n#360>cc4\n#480>sc4",
  );
  const current = parse(
    "@FLAG\tHIPRECISION\tTRUE\n#0'0:tS4\n#0'0:SS428N\n#240>cQ428\n#480>sS428\n" +
      "#1'0:sG40\n#120>cM4\n#240>cQ4\n#360>cS4\n#480>sS4",
    9,
  );
  expect(legacy.diagnostics).toEqual([]);
  expect(current.diagnostics).toEqual([]);
  expect(legacy.chart!.notes).toEqual(current.chart!.notes);
  expect(measureField(legacy.chart!.notes)).toEqual({ minLane: 0, maxLane: 16 });
  expect(legacy.chart!.notes[1].lane).toBe(12);
  expect(legacy.chart!.notes[2].children.map(({ lane }) => lane)).toEqual([6, 10, 12, 12]);
});

test("unrecognized lane characters use zero before the version offset", () => {
  for (const version of [8, 9]) {
    const lane = version === 9 ? "G" : "0";
    for (const character of ["?", "\uE000", "\uE003", "\uF8FF", "中"]) {
      const result = parse(
        `#0'0:t${character}4\n#0'0:S${character}48N\n#240>c${character}48\n#480>s${character}48\n` +
          `#1'0:s${lane}4\n#240>c${character}4\n#480>s${character}4`,
        version,
      );
      expect(result.diagnostics).toEqual([]);
      const [tap, airSlide, slide] = result.chart!.notes;
      const fallbackLane = version === 9 ? -16 : 0;
      expect(tap.lane).toBe(fallbackLane);
      expect(airSlide.lane).toBe(fallbackLane);
      expect(airSlide.pairId).toBe(tap.id);
      expect(airSlide.children.map(({ lane }) => lane)).toEqual([fallbackLane, fallbackLane]);
      expect(slide.lane).toBe(0);
      expect(slide.children.map(({ lane }) => lane)).toEqual([fallbackLane, fallbackLane]);
    }
  }
});

test("editor comments and metadata do not change coordinate decoding", () => {
  for (const comment of ["", "' Created with Margrete v999.0\n", "' arbitrary editor\n"]) {
    const result = parse(
      `${comment}@TITLE\t\uE000\n@FLAG\tHIPRECISION\tTRUE\n@EXVER\t1\n` +
        "#0'0:t04\n#0'0:S0428N\n#30>c1428\n#60>cc428\n" +
        "#960>sa628\n#3360>s4c28",
    );
    expect(result.diagnostics).toEqual([]);
    const airSlide = result.chart!.notes[1];
    expect(airSlide.endTick).toBe(3360);
    expect(
      airSlide.children.map(({ tick, lane, width, height, action }) => [
        tick,
        lane,
        width,
        height,
        action,
      ]),
    ).toEqual([
      [30, 1, 4, 80, false],
      [60, 12, 4, 80, false],
      [960, 10, 6, 80, true],
      [3360, 4, 12, 80, true],
    ]);
    const fallback = parse(`${comment}#0'0:t\uE0004`);
    expect(fallback.diagnostics).toEqual([]);
    expect(fallback.chart!.notes[0].lane).toBe(0);
  }
});

test("lane compatibility does not accept missing geometry, invalid widths or heights", () => {
  for (const version of [8, 9]) {
    for (const body of [
      "#0'0:t",
      "#0'0:t4",
      "#0'0:t0?",
      "#0'0:t0\uE000",
      "#0'0:t00",
      "#0'0:C04\uE0000,0\n#480>c048",
    ]) {
      const result = parse(body, version);
      expect(result.chart).toBeNull();
      expect(result.diagnostics.some(({ severity }) => severity === "error")).toBe(true);
    }
  }
});
