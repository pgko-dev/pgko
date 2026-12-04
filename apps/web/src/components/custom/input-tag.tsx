"use client";

import { X } from "lucide-react";
import type React from "react";

import { cn } from "@/lib/utils";

export interface InputTagsProps extends Omit<React.ComponentProps<"input">, "value"> {
  value: string[];
  onAdd: (tags: string[]) => boolean;
  onRemove: (tag: string) => void;
  inputGroup?: boolean;
}

function InputTags({
  className,
  inputGroup,
  onAdd,
  onRemove,
  value: tags,
  ...props
}: Readonly<InputTagsProps>) {
  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    const { key, nativeEvent, currentTarget } = event;
    // Older Safari can report the IME confirmation Enter after compositionend.
    if (nativeEvent.isComposing || (key === "Enter" && nativeEvent.keyCode === 229)) {
      return;
    }

    const { value } = currentTarget;
    const lastTag = tags.at(-1);
    if (key === "Backspace" && !value && lastTag !== undefined) {
      event.preventDefault();
      onRemove(lastTag);
      return;
    }

    if (key !== "Enter" && key !== "," && key !== ";") {
      return;
    }

    const pendingTags = value
      .split(/[,;]+/u)
      .map((tag) => tag.trim())
      .filter(Boolean);
    if (pendingTags.length === 0) {
      return;
    }

    event.preventDefault();
    if (onAdd(pendingTags)) {
      currentTarget.value = "";
    }
  };

  return (
    <div
      className={cn(
        "flex w-full flex-wrap items-center gap-1 p-1.5 text-sm transition-[color,box-shadow] disabled:cursor-not-allowed disabled:opacity-50",
        inputGroup
          ? "min-h-8 flex-1 rounded-none border-0 bg-transparent px-2 py-1.5 shadow-none ring-0 has-[input:focus-visible]:ring-0 dark:bg-transparent dark:disabled:bg-transparent"
          : "min-h-10 rounded-md border border-input bg-transparent has-[input:focus-visible]:border-ring has-[input:focus-visible]:ring-[3px] has-[input:focus-visible]:ring-ring/50",
        className,
      )}
    >
      {tags.map((t) => (
        <span
          key={t}
          className="inline-flex items-center gap-1 rounded-full border border-border/50 bg-foreground/[0.06] px-1.5 py-0.5 text-xs font-medium text-foreground transition-colors hover:bg-foreground/[0.1] dark:border-border/40 dark:bg-white/[0.08] dark:hover:bg-white/[0.12]"
        >
          <span className="badge-label">{t}</span>
          <button
            type="button"
            className="inline-flex rounded-full text-muted-foreground transition-colors hover:text-destructive focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:outline-none"
            aria-label={`Remove tag ${t}`}
            onClick={() => onRemove(t)}
          >
            <X className="size-2.5 cursor-pointer" data-slot="icon" />
          </button>
        </span>
      ))}
      <input
        data-slot={inputGroup ? "input-group-control" : undefined}
        className={cn(
          "h-8 min-w-0 flex-1 appearance-none border-0 bg-transparent px-1 py-0 text-sm font-medium text-foreground ring-0 transition-all duration-200 ease-out outline-none placeholder:text-zinc-500 placeholder:capitalize focus:outline-none dark:text-white",
          tags.length ? "w-0 placeholder:opacity-0" : "",
        )}
        type="text"
        {...props}
        onKeyDown={handleKeyDown}
      />
    </div>
  );
}

InputTags.displayName = "InputTags";

export default InputTags;
