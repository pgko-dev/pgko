import { formatDifficultyLevel } from "@pgko.dev/common";
import { BundleFilterRules } from "@pgko.dev/schema";

import { DifficultyBadge } from "@/components/difficulty-badge";
import { cn } from "@/lib/utils";

export function DifficultyLevelChip({
  difficulty,
  level,
  constant,
  weAttribute,
  alignColumns = false,
}: Readonly<{
  difficulty: number;
  level: string;
  constant: number;
  weAttribute: string | null;
  alignColumns?: boolean;
}>) {
  const worldsEnd = difficulty === BundleFilterRules.worldsEndDifficulty;

  return (
    <span
      className={cn(
        "inline-grid grid-flow-col items-center gap-1.5",
        alignColumns && "shrink-0 grid-cols-[2.25rem_2rem] text-center",
      )}
    >
      <DifficultyBadge difficulty={difficulty}>
        {worldsEnd ? weAttribute?.trim() || "WE" : level}
      </DifficultyBadge>
      <span className="text-xs font-medium whitespace-nowrap text-muted-foreground tabular-nums">
        {worldsEnd ? formatDifficultyLevel(difficulty, level) : constant.toFixed(1)}
      </span>
    </span>
  );
}
