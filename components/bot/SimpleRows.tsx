import { LucideIcon } from "lucide-react";
import { ReactNode } from "react";

import { PausedNote } from "@/components/bot/SettingRow";
import { cn } from "@/lib/utils";

/** A white card of settings rows, one line each, split by thin lines. */
export function SimpleCard({
  children,
  className
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cn("divide-y rounded-lg bg-white shadow-xs", className)}
    >
      {children}
    </section>
  );
}

/**
 * One setting: icon, name and its current value on one line, the control on
 * the right. The editor (children) only shows while `open`.
 */
export function SimpleRow({
  id,
  icon: Icon,
  title,
  summary,
  summaryTone,
  pausedLabel,
  action,
  open,
  children
}: {
  id?: string;
  icon: LucideIcon;
  title: string;
  summary: ReactNode;
  summaryTone?: "warning";
  pausedLabel?: string;
  action?: ReactNode;
  open?: boolean;
  children?: ReactNode;
}) {
  return (
    <div id={id} className="scroll-mt-24 px-5 py-4">
      <div className="flex items-center gap-3">
        <div className="flex size-9 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
          <Icon className="size-4" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-semibold">{title}</h2>
            {pausedLabel && <PausedNote label={pausedLabel} />}
          </div>
          {/* While open, the editor below shows the value itself. */}
          <div
            hidden={Boolean(open && children)}
            className={cn(
              "mt-0.5 truncate text-sm",
              summaryTone === "warning"
                ? "text-amber-800"
                : "text-muted-foreground"
            )}
          >
            {summary}
          </div>
        </div>
        {action && (
          <div className="flex shrink-0 items-center gap-2">{action}</div>
        )}
      </div>
      {open && children && <div className="mt-4 sm:pl-12">{children}</div>}
    </div>
  );
}
