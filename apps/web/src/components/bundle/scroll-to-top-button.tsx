import { ChevronUp } from "lucide-react";
import { memo } from "react";
import { createPortal } from "react-dom";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface ScrollToTopButtonProps {
  onClick: (fromKeyboard: boolean) => void;
  ariaLabel: string;
  className?: string;
  visible?: boolean;
}

export const ScrollToTopButton = memo(function ScrollToTopButton({
  onClick,
  ariaLabel,
  className,
  visible = true,
}: ScrollToTopButtonProps) {
  return createPortal(
    <Button
      variant="secondary"
      size="icon"
      aria-label={ariaLabel}
      onClick={(event) => onClick(event.detail === 0)}
      className={cn(
        "fixed right-6 bottom-6 z-[100] size-12 cursor-pointer rounded-full motion-safe:transition-all motion-safe:duration-200 motion-safe:ease-out motion-reduce:transition-none",
        "border border-foreground/20 bg-foreground text-background shadow-[0_2px_16px_rgba(0,0,0,0.4)] hover:bg-foreground/85 motion-safe:hover:scale-105",
        visible ? "opacity-100" : "pointer-events-none opacity-0 motion-safe:translate-y-2",
        className,
      )}
      aria-hidden={!visible}
      inert={!visible}
    >
      <ChevronUp className="size-6" strokeWidth={2.5} aria-hidden />
    </Button>,
    document.body,
  );
});
