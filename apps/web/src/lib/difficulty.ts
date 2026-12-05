import type { CSSProperties } from "react";

export function difficultyColorStyle({
  light,
  dark,
}: {
  light: string;
  dark: string;
}): CSSProperties {
  return { "--difficulty-light": light, "--difficulty-dark": dark } as CSSProperties;
}
