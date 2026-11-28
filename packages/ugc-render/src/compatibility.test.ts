import { expect, test } from "bun:test";

import { parseUgcChart } from "./parser.js";

// Authored regression fixtures for compatible lane encodings.
function parse(body: string, version = 8) {
  return parseUgcChart(new TextEncoder().encode(`@VER\t${version}\n@BPM\t0'0\t120\n${body}`));
}

test("lane decoding is case sensitive in v8 and v9", () => {
  const characters = "09AZaz";
  for (const [version, lanes] of [
    [8, [0, 9, 10, 35, 36, 61]],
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

test("unrecognized lane characters use zero before the version offset", () => {
  for (const version of [8, 9]) {
    for (const character of ["?", "\uE000", "\uE003", "\uF8FF", "中"]) {
      const result = parse(
        `#0'0:t${character}4\n#0'0:S${character}48N\n#240>c${character}48\n#480>s${character}48`,
        version,
      );
      expect(result.diagnostics).toEqual([]);
      const [tap, airSlide] = result.chart!.notes;
      expect(tap.lane).toBe(version === 9 ? -16 : 0);
      expect(airSlide.lane).toBe(tap.lane);
      expect(airSlide.pairId).toBe(tap.id);
      expect(airSlide.children.map((child) => child.lane)).toEqual([tap.lane, tap.lane]);
    }
  }
});

test("private-use AIR-SLIDE controls and endpoints preserve geometry and timing", () => {
  for (const comment of ["", "' Created with Margrete v999.0\n", "' arbitrary editor\n"]) {
    const result = parse(
      `${comment}@FLAG\tHIPRECISION\tTRUE\n@EXVER\t1\n` +
        "#0'0:t04\n#0'0:S0428N\n#30>c1428\n#60>c\uE000428\n" +
        "#960>s\uE000628\n#3360>s\uE003c28",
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
      [60, 0, 4, 80, false],
      [960, 0, 6, 80, true],
      [3360, 0, 12, 80, true],
    ]);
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
