import { BundleFilterRules } from "@pgko.dev/schema";

export type DifficultyBadgePaint = {
  backgroundColor: string;
  backgroundImage: string;
  borderColor: string;
  color: string;
};

export type DifficultyAppearance = {
  name: string;
  light: string;
  dark: string;
  badgeStyle?: "ultima" | "worlds-end";
  badgePaint?: Readonly<Record<"light" | "dark", Readonly<DifficultyBadgePaint>>>;
};

const ultimaBadgePaint = {
  backgroundColor: "#180c10",
  backgroundImage: "linear-gradient(125deg, #180c10, #300e18 48%, #100c0e)",
  borderColor: "#fc305c",
  color: "#f8f4f6",
} satisfies DifficultyBadgePaint;

// Opaque stops preserve the WE tint in both browser badges and rendered sharing images.
const worldsEndBadgePaint = {
  light: {
    backgroundColor: "#ffffff",
    backgroundImage: "linear-gradient(125deg, #d5f7fb, #fce4f7 34%, #fff9de 68%, #dbfae7)",
    borderColor: "#3b7582",
    color: "#17333d",
  },
  dark: {
    backgroundColor: "#22211f",
    backgroundImage: "linear-gradient(125deg, #3b5b5e, #62495a 34%, #645e42 68%, #415e4a)",
    borderColor: "#9cdae7",
    color: "#f4faff",
  },
} satisfies Record<"light" | "dark", DifficultyBadgePaint>;

const appearances: Partial<Record<number, DifficultyAppearance>> = {
  0: { name: "BASIC", light: "#226737", dark: "#70dd8e" },
  1: { name: "ADVANCED", light: "#774900", dark: "#ffc268" },
  2: { name: "EXPERT", light: "#a42026", dark: "#ff9691" },
  3: { name: "MASTER", light: "#762399", dark: "#e1a4fc" },
  5: {
    name: "ULTIMA",
    light: "#90224f",
    dark: "#ffa6c9",
    badgeStyle: "ultima",
    badgePaint: { light: ultimaBadgePaint, dark: ultimaBadgePaint },
  },
  [BundleFilterRules.worldsEndDifficulty]: {
    name: "WORLD’S END",
    light: worldsEndBadgePaint.light.borderColor,
    dark: worldsEndBadgePaint.dark.borderColor,
    badgeStyle: "worlds-end",
    badgePaint: worldsEndBadgePaint,
  },
};

const unknownAppearance: DifficultyAppearance = {
  name: "?",
  light: "#605c52",
  dark: "#b9b4a8",
};

export function getDifficultyAppearance(difficulty: number): Readonly<DifficultyAppearance> {
  return appearances[difficulty] ?? unknownAppearance;
}

export function formatDifficultyLevel(difficulty: number, level: string | null): string {
  return difficulty === BundleFilterRules.worldsEndDifficulty
    ? `${level?.trim() ?? ""}★`
    : (level ?? "");
}
