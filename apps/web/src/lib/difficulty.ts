import type { CSSProperties } from "react";

const DIFFICULTY_FILLS: Record<number, string> = {
  0: "var(--diff-basic)",
  1: "var(--diff-advanced)",
  2: "var(--diff-expert)",
  3: "var(--diff-master)",
  4: "var(--diff-we)",
  5: "var(--diff-ultima)",
};

export const DIFFICULTY_COLORS: Record<number, string> = {
  0: "var(--diff-basic-label)",
  1: "var(--diff-advanced-label)",
  2: "var(--diff-expert-label)",
  3: "var(--diff-master-label)",
  4: "var(--diff-we)",
  5: "var(--diff-ultima-label)",
};

const DIFFICULTY_BADGE_FOREGROUNDS: Record<number, string> = {
  0: "var(--diff-bright-foreground)",
  1: "var(--diff-bright-foreground)",
  2: "var(--diff-bright-foreground)",
  3: "var(--diff-master-foreground)",
  4: "var(--diff-we-text)",
  5: "#ffffff",
};

export type DifficultyBadgeSize = "mini" | "chip";

function difficultyTint(levelColor: string, opacity: number): string {
  return `color-mix(in srgb, ${levelColor} ${opacity}%, transparent)`;
}

/** Solid pill for dense rows (popover). Tinted chip for card strip & song panel. */
export function getDifficultyBadgeStyle(
  difficulty: number,
  size: DifficultyBadgeSize,
): CSSProperties {
  const isWorldsEnd = difficulty === 4;
  const fill = DIFFICULTY_FILLS[difficulty] ?? "#666666";

  if (size === "chip") {
    const tint = isWorldsEnd ? 12 : 18;
    const ring = isWorldsEnd ? 28 : 35;
    return {
      backgroundColor: difficultyTint(fill, tint),
      color: DIFFICULTY_COLORS[difficulty] ?? "var(--muted-foreground)",
      boxShadow: `inset 0 0 0 1px ${difficultyTint(fill, ring)}`,
    };
  }

  return {
    backgroundColor: fill,
    color: DIFFICULTY_BADGE_FOREGROUNDS[difficulty] ?? "#ffffff",
  };
}
