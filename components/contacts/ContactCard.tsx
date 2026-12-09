import { Sparkles, X } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/** The small text button at the right of a card's heading ("Edit", "Add"). */
export const cardActionClass =
  "inline-flex h-6 cursor-pointer items-center gap-1 rounded-md px-1.5 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground disabled:cursor-default disabled:opacity-50";

/**
 * One part of a contact panel: a white card with a small bold heading and,
 * at its right, an optional action. `rows` cards hold rows split by
 * hairlines (CardRow), edge to edge.
 */
export function ContactCard({
  title,
  action,
  rows = false,
  children,
  className
}: {
  title: string;
  action?: ReactNode;
  rows?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      aria-label={title}
      className={cn(
        "rounded-xl border bg-white px-3.5 pt-3",
        rows ? "pb-0.5" : "pb-3.5",
        className
      )}
    >
      <div className="flex min-h-6 items-center justify-between gap-2">
        <h3 className="text-[13px] leading-5 font-semibold">{title}</h3>
        {action}
      </div>
      {/* Rows are split by hairlines; none under the heading. */}
      <div className={rows ? "[&>*:first-child]:border-t-0" : "mt-2"}>
        {children}
      </div>
    </section>
  );
}

/** A row in a `rows` card, under a hairline. */
export function CardRow({
  children,
  className
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("border-t border-border/70 py-3", className)}>
      {children}
    </div>
  );
}

/**
 * A tag as a plain chip. Whatching's own tags carry a small mark (no pill
 * inside the pill); `onRemove` adds the ×.
 */
export function TagChip({
  name,
  isWhatching = false,
  about,
  onRemove,
  disabled = false
}: {
  name: string;
  isWhatching?: boolean;
  about?: string;
  onRemove?: () => void;
  disabled?: boolean;
}) {
  return (
    <span
      className="inline-flex h-6 max-w-full items-center gap-1 rounded-md bg-muted px-2 text-xs text-foreground"
      title={isWhatching ? "Added by Whatching" : about}
    >
      {isWhatching && (
        <>
          <Sparkles aria-hidden className="size-3 shrink-0 text-primary" />
          <span className="sr-only">Added by Whatching:</span>
        </>
      )}
      <span className="truncate">{name}</span>
      {onRemove && (
        <button
          type="button"
          aria-label={`Remove ${name}`}
          disabled={disabled}
          onClick={onRemove}
          className="-mr-1 flex size-4 shrink-0 cursor-pointer items-center justify-center rounded-sm text-muted-foreground hover:bg-white hover:text-foreground"
        >
          <X className="size-3" />
        </button>
      )}
    </span>
  );
}
