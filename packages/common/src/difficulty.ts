import { BundleFilterRules } from "@pgko.dev/schema";

type DifficultyAppearance = {
  name: string;
  light: string;
  dark: string;
  badgeStyle?: "ultima" | "worlds-end";
};

const appearances: Partial<Record<number, DifficultyAppearance>> = {
  0: { name: "BASIC", light: "#226737", dark: "#70dd8e" },
  1: { name: "ADVANCED", light: "#774900", dark: "#ffc268" },
  2: { name: "EXPERT", light: "#a42026", dark: "#ff9691" },
  3: { name: "MASTER", light: "#762399", dark: "#e1a4fc" },
  5: { name: "ULTIMA", light: "#90224f", dark: "#ffa6c9", badgeStyle: "ultima" },
  [BundleFilterRules.worldsEndDifficulty]: {
    name: "WORLD’S END",
    light: "#3b7582",
    dark: "#9cdae7",
    badgeStyle: "worlds-end",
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
