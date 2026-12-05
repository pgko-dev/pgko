import type { CSSProperties } from "react";

import type { DifficultyAppearance } from "@pgko.dev/common";

export function difficultyColorStyle({
  light,
  dark,
  badgePaint,
}: DifficultyAppearance): CSSProperties {
  return {
    "--difficulty-light": light,
    "--difficulty-dark": dark,
    "--difficulty-light-fill": badgePaint?.light.backgroundColor,
    "--difficulty-dark-fill": badgePaint?.dark.backgroundColor,
    "--difficulty-light-image": badgePaint?.light.backgroundImage,
    "--difficulty-dark-image": badgePaint?.dark.backgroundImage,
    "--difficulty-light-edge": badgePaint?.light.borderColor,
    "--difficulty-dark-edge": badgePaint?.dark.borderColor,
    "--difficulty-light-text": badgePaint?.light.color,
    "--difficulty-dark-text": badgePaint?.dark.color,
  } as CSSProperties;
}
