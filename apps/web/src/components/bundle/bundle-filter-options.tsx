import { Popover as PopoverPrimitive } from "@base-ui/react/popover";
import { Check, ChevronDown, Layers, ListOrdered, Tag, X } from "lucide-react";
import { type ReactNode, useId, useState } from "react";
import { useTranslation } from "react-i18next";
import * as v from "valibot";

import { BundleRules } from "@pgko.dev/config";
import { BundleFilterRules, tBundleTagsSchema, type BundleListQuery } from "@pgko.dev/schema";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import { Separator } from "@/components/ui/separator";
import { DIFFICULTY_COLORS } from "@/lib/difficulty";
import { cn } from "@/lib/utils";

import { TagSuggestionInput } from "./tag-suggestion-input";

export type BundleFilterValues = Pick<BundleListQuery, "diff" | "level" | "tag">;
type Level = NonNullable<BundleFilterValues["level"]>[number];

const VISIBLE_LEVEL_CHIPS = 4;
const WORLDS_END_LABEL = "WORLD’S END";
const CENTERED_LEVEL_TOGGLE =
  "relative justify-center [&>svg]:absolute [&>svg]:end-1 [&>svg]:top-0.5 [&>svg]:size-2.5!";

const DIFFICULTY_NAMES: Record<number, string> = {
  0: "BASIC",
  1: "ADVANCED",
  2: "EXPERT",
  3: "MASTER",
  5: "ULTIMA",
  [BundleFilterRules.worldsEndDifficulty]: WORLDS_END_LABEL,
};

function FilterPopover({
  label,
  selectedCount,
  showCount = true,
  icon,
  children,
  contentClassName,
  trigger,
}: Readonly<{
  label: string;
  selectedCount: number;
  showCount?: boolean;
  icon?: ReactNode;
  children: ReactNode;
  contentClassName?: string;
  trigger?: { id: string; handle: PopoverPrimitive.Handle<unknown> };
}>) {
  const active = selectedCount > 0;

  return (
    <Popover handle={trigger?.handle}>
      <PopoverTrigger
        {...trigger}
        render={<Button variant={active ? "secondary" : "outline"} size="sm" />}
      >
        {icon}
        {label}
        {showCount && active && (
          <Badge
            aria-hidden
            className="h-3 min-w-3 px-0.5 py-0 text-[0.625rem] leading-none tabular-nums"
          >
            {selectedCount}
          </Badge>
        )}
        <ChevronDown className="text-muted-foreground" />
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className={cn("max-w-[calc(100vw-2rem)] gap-2 p-2", contentClassName)}
      >
        <PopoverTitle className="sr-only">{label}</PopoverTitle>
        {children}
      </PopoverContent>
    </Popover>
  );
}

function FilterToggle({
  label,
  selected,
  onToggle,
  className,
}: Readonly<{
  label: ReactNode;
  selected: boolean;
  onToggle: () => void;
  className?: string;
}>) {
  return (
    <Button
      size="sm"
      className={cn(
        "h-8 justify-between focus-visible:ring-foreground/55 pointer-coarse:h-11",
        selected ? "border-ring/75" : "border-border bg-muted/35 hover:border-ring/60",
        className,
      )}
      variant={selected ? "secondary" : "ghost"}
      aria-pressed={selected}
      onClick={onToggle}
    >
      {label}
      {selected && <Check aria-hidden />}
    </Button>
  );
}

function FilterChip({ label, onRemove }: Readonly<{ label: string; onRemove: () => void }>) {
  const { t } = useTranslation();

  return (
    <Button
      variant="secondary"
      size="xs"
      className="max-w-full font-normal"
      aria-label={t("ui.bundleList.filters.remove", { value: label })}
      onClick={onRemove}
    >
      <span className="truncate">{label}</span>
      <X />
    </Button>
  );
}

export function BundleFilterOptions({
  value,
  onChange,
  sorter,
  extraFilters,
}: Readonly<{
  value: BundleFilterValues;
  onChange: (value: BundleFilterValues) => void;
  sorter: ReactNode;
  extraFilters?: ReactNode;
}>) {
  const { t } = useTranslation();
  const levelTriggerId = useId();
  const [levelPopover] = useState(PopoverPrimitive.createHandle);
  const difficulties = value.diff ?? [];
  const selectedDifficulties = new Set(difficulties);
  const selectedLevels = new Set(value.level);
  const levels = BundleFilterRules.levels.filter((level) => selectedLevels.has(level));
  const hiddenLevelCount = levels.length - VISIBLE_LEVEL_CHIPS;
  const tags = value.tag ?? [];
  const levelLabel = t("ui.bundleList.filters.level");
  const specialLevelLabels = {
    other: t("ui.bundleList.filters.levelOther"),
    "worlds-end": WORLDS_END_LABEL,
  };
  const getLevelLabel = (level: Level) =>
    level === "other" || level === "worlds-end" ? specialLevelLabels[level] : level;
  const setLevel = (level: Level, checked: boolean) =>
    onChange({
      ...value,
      level: checked ? [...levels, level] : levels.filter((item) => item !== level),
    });
  const toggleLevel = (level: Level) => setLevel(level, !selectedLevels.has(level));

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <div
          data-testid="bundle-sorter"
          className="flex w-max max-w-full flex-none flex-wrap items-center gap-2"
        >
          {sorter}
        </div>
        <div
          data-testid="bundle-filters"
          className="flex w-max max-w-full flex-none flex-wrap items-center gap-2"
        >
          <FilterPopover
            label={t("ui.bundleList.filters.difficulty")}
            selectedCount={difficulties.length}
            icon={<Layers />}
          >
            <div className="grid grid-cols-2 gap-1.5">
              {BundleFilterRules.difficulties.map((difficulty) => (
                <FilterToggle
                  key={difficulty}
                  label={
                    <span className="flex items-center gap-1.5">
                      <span
                        aria-hidden
                        className={cn(
                          "size-2 shrink-0 border border-current",
                          difficulty === BundleFilterRules.worldsEndDifficulty
                            ? "bg-white"
                            : "bg-current",
                        )}
                        style={{ color: DIFFICULTY_COLORS[difficulty] }}
                      />
                      {DIFFICULTY_NAMES[difficulty]}
                    </span>
                  }
                  className="px-2"
                  selected={selectedDifficulties.has(difficulty)}
                  onToggle={() =>
                    onChange({
                      ...value,
                      diff: selectedDifficulties.has(difficulty)
                        ? difficulties.filter((item) => item !== difficulty)
                        : [...difficulties, difficulty],
                    })
                  }
                />
              ))}
            </div>
          </FilterPopover>
          <FilterPopover
            label={levelLabel}
            selectedCount={levels.length}
            icon={<ListOrdered />}
            trigger={{ id: levelTriggerId, handle: levelPopover }}
            contentClassName="max-h-(--available-height) overflow-y-auto overscroll-contain"
          >
            <div className="grid grid-cols-5 gap-1.5">
              {BundleFilterRules.numberedLevels.map((level) => (
                <FilterToggle
                  key={level}
                  label={level}
                  className={cn(CENTERED_LEVEL_TOGGLE, "px-1 tabular-nums")}
                  selected={selectedLevels.has(level)}
                  onToggle={() => toggleLevel(level)}
                />
              ))}
            </div>
            <Separator />
            <div className="grid grid-cols-2 gap-1.5">
              {BundleFilterRules.specialLevels.map((level) => (
                <FilterToggle
                  key={level}
                  label={specialLevelLabels[level]}
                  className={CENTERED_LEVEL_TOGGLE}
                  selected={selectedLevels.has(level)}
                  onToggle={() => toggleLevel(level)}
                />
              ))}
            </div>
          </FilterPopover>
          <FilterPopover
            label={t("ui.bundleList.filters.tags")}
            selectedCount={tags.length}
            showCount={false}
            icon={<Tag />}
            contentClassName="gap-0 p-0"
          >
            <TagSuggestionInput
              label={t("ui.bundleList.filters.tags")}
              placeholder={t("ui.bundleList.filters.tagPlaceholder")}
              selected={tags}
              maxLength={BundleRules.tag.maxLength}
              onAdd={(input) => {
                const parsed = v.safeParse(tBundleTagsSchema(t), [
                  ...new Set([...tags, input.trim().toLowerCase()]),
                ]);

                if (!parsed.success) {
                  return parsed.issues[0].message;
                }

                onChange({ ...value, tag: parsed.output });
                return undefined;
              }}
            />
            {tags.length > 0 && (
              <div className="flex flex-wrap gap-2 border-t p-2">
                {tags.map((tag) => (
                  <Button
                    key={tag}
                    variant="secondary"
                    size="xs"
                    aria-label={t("ui.bundleList.filters.remove", { value: tag })}
                    onClick={() => onChange({ ...value, tag: tags.filter((item) => item !== tag) })}
                  >
                    {tag}
                    <X />
                  </Button>
                ))}
              </div>
            )}
          </FilterPopover>
          {extraFilters}
        </div>
      </div>
      {(difficulties.length > 0 || levels.length > 0 || tags.length > 0) && (
        <div
          className="flex flex-wrap items-center gap-2"
          aria-label={t("ui.bundleList.filters.active")}
        >
          {difficulties.map((difficulty) => (
            <FilterChip
              key={`difficulty-${difficulty}`}
              label={DIFFICULTY_NAMES[difficulty]!}
              onRemove={() =>
                onChange({ ...value, diff: difficulties.filter((item) => item !== difficulty) })
              }
            />
          ))}
          {levels.slice(0, VISIBLE_LEVEL_CHIPS).map((level) => (
            <FilterChip
              key={`level-${level}`}
              label={getLevelLabel(level)}
              onRemove={() => setLevel(level, false)}
            />
          ))}
          {hiddenLevelCount > 0 && (
            <Button
              variant="outline"
              size="xs"
              aria-haspopup="dialog"
              aria-label={t("ui.bundleList.filters.showMoreLevels", { count: hiddenLevelCount })}
              onClick={() => levelPopover.open(levelTriggerId)}
            >
              +{hiddenLevelCount}
            </Button>
          )}
          {tags.map((tag) => (
            <FilterChip
              key={`tag-${tag}`}
              label={tag}
              onRemove={() => onChange({ ...value, tag: tags.filter((item) => item !== tag) })}
            />
          ))}
          <Button variant="ghost" size="xs" onClick={() => onChange({})}>
            {t("ui.bundleList.filters.clear")}
          </Button>
        </div>
      )}
    </div>
  );
}
