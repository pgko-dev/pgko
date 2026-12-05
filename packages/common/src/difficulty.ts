import { BundleFilterRules } from "@pgko.dev/schema";

type DifficultyAppearance = {
  name: string;
  light: string;
  dark: string;
};

const appearances: Partial<Record<number, DifficultyAppearance>> = {
  0: { name: "BASIC", light: "#226737", dark: "#70dd8e" },
  1: { name: "ADVANCED", light: "#774900", dark: "#ffc268" },
  2: { name: "EXPERT", light: "#a42026", dark: "#ff9691" },
  3: { name: "MASTER", light: "#762399", dark: "#e1a4fc" },
  5: { name: "ULTIMA", light: "#90224f", dark: "#ffa6c9" },
  [BundleFilterRules.worldsEndDifficulty]: {
    name: "WORLD’S END",
    light: "#211f1a",
    dark: "#f4f1e8",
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
