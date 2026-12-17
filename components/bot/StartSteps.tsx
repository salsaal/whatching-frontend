import { Check } from "lucide-react";
import Link from "next/link";

import { cn } from "@/lib/utils";

export type StartStep = {
  title: string;
  note: string;
  done: boolean;
  href?: string;
};

/** The three steps to a working bot, with the first one not done marked. */
export const getStartSteps = ({
  hasFlow,
  hasNumber,
  isLive,
  isAiOn
}: {
  hasFlow: boolean;
  hasNumber: boolean;
  isLive: boolean;
  isAiOn: boolean;
}): StartStep[] => [
  {
    title: "Build a flow",
    note: "Press Add flow and start from the template.",
    done: hasFlow
  },
  // A flow is live once it answers on a number: the main flow answers
  // every number without its own, so with no number nothing is live.
  hasNumber
    ? {
        title: "Make it live",
        note: 'Choose it under "Flow on each number" below.',
        done: isLive
      }
    : {
        title: "Connect your WhatsApp number",
        note: "Your flow goes live on it.",
        done: false,
        href: "/overview#whatsapp-numbers"
      },
  {
    title: "Turn on AI replies",
    note: "Optional. The AI answers questions your flow doesn't cover.",
    done: isAiOn,
    href: "/bot/ai"
  }
];

export function StartSteps({ steps }: { steps: StartStep[] }) {
  const current = steps.findIndex((step) => !step.done);
  return (
    <section
      aria-label="Where to start"
      className="rounded-lg bg-white p-5 shadow-xs"
    >
      <h2 className="font-heading text-base font-semibold">Where to start</h2>
      <ol
        className={cn(
          "mt-4 grid gap-3",
          steps.length > 3 ? "sm:grid-cols-2 lg:grid-cols-4" : "sm:grid-cols-3"
        )}
      >
        {steps.map((step, index) => {
          const isCurrent = index === current;
          const body = (
            <>
              <span
                className={cn(
                  "flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold",
                  step.done
                    ? "bg-primary text-white"
                    : isCurrent
                      ? "border-2 border-primary text-primary"
                      : "border text-muted-foreground"
                )}
              >
                {step.done ? <Check className="size-4" /> : index + 1}
              </span>
              <span className="min-w-0">
                <span
                  className={cn(
                    "block text-sm font-medium",
                    step.done && "text-muted-foreground line-through"
                  )}
                >
                  {step.title}
                </span>
                <span className="block text-xs text-muted-foreground">
                  {step.note}
                </span>
              </span>
            </>
          );
          const className = cn(
            "flex items-start gap-3 rounded-md p-3",
            isCurrent ? "bg-primary/5 ring-1 ring-primary/20" : "bg-muted/40"
          );
          return (
            <li key={step.title}>
              {step.href && !step.done ? (
                <Link
                  href={step.href}
                  className={cn(className, "hover:bg-primary/10")}
                >
                  {body}
                </Link>
              ) : (
                <div className={className}>{body}</div>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
