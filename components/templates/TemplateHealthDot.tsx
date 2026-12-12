import type { MessageTemplate } from "@/client-api/types/templates.type";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger
} from "@/components/ui/tooltip";
import { templateHealthDot } from "@/lib/templateHealth";
import { cn } from "@/lib/utils";

/**
 * Green, amber, red or grey: how Meta sees this template (safe sending 1).
 * Grey is "Not rated yet". `withLabel` writes the rating beside the dot.
 */
export function TemplateHealthDot({
  template,
  withLabel = false
}: {
  template: Pick<MessageTemplate, "health" | "qualityScore">;
  withLabel?: boolean;
}) {
  const tone = templateHealthDot(template);
  const dot = (
    <span
      className={cn("inline-block size-2 shrink-0 rounded-full", tone.dot)}
      aria-hidden={withLabel || undefined}
      aria-label={withLabel ? undefined : `WhatsApp's rating: ${tone.label}`}
    />
  );
  if (withLabel) {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
        {dot}
        {tone.label}
      </span>
    );
  }
  return (
    <Tooltip>
      <TooltipTrigger asChild>{dot}</TooltipTrigger>
      <TooltipContent>WhatsApp&apos;s rating: {tone.label}</TooltipContent>
    </Tooltip>
  );
}
