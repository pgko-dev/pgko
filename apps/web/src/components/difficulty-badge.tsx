import { getDifficultyAppearance } from "@pgko.dev/common";

import { difficultyColorStyle } from "@/lib/difficulty";

export function DifficultyBadge({
  difficulty,
  children,
}: Readonly<{ difficulty: number; children: string }>) {
  const appearance = getDifficultyAppearance(difficulty);

  return (
    <span
      className="inline-flex max-w-24 min-w-8 items-center justify-center border difficulty-badge px-1 text-xs leading-4 font-semibold whitespace-nowrap tabular-nums"
      data-difficulty-style={appearance.badgeStyle}
      style={difficultyColorStyle(appearance)}
      title={appearance.name}
    >
      <span className="sr-only">{appearance.name} </span>
      <span className="badge-label min-w-0 truncate">{children}</span>
    </span>
  );
}
