import { CheckCircle2, Circle } from "lucide-react";

import { cn } from "@/lib/utils";

interface Step {
  key: string;
  title: string;
  detail: React.ReactNode;
  done: boolean;
  optional?: boolean;
}

/**
 * Getting started with ads, shown until a reply is chosen and the first
 * ad is here. Connecting the ad account is optional and only listed while
 * it isn't connected.
 */
export function AdsChecklist({
  replyChosen,
  adAccountConnected,
  hasAds
}: {
  replyChosen: boolean;
  adAccountConnected: boolean;
  hasAds: boolean;
}) {
  if (replyChosen && hasAds) return null;
  const steps: Step[] = [
    {
      key: "reply",
      title: "Choose what people from your ads get back",
      detail: "Below, under “When someone messages you from an ad”.",
      done: replyChosen
    },
    ...(adAccountConnected
      ? []
      : [
          {
            key: "account",
            title: "Connect your Meta ad account",
            detail:
              "Optional. Your ads then show up here before anyone messages, with their real names and what they cost.",
            done: false,
            optional: true
          }
        ]),
    {
      key: "ad",
      title: "Run an ad that opens WhatsApp",
      detail: (
        <>
          In{" "}
          <a
            href="https://adsmanager.facebook.com/"
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-primary hover:underline"
          >
            Meta Ads Manager
          </a>
          , choose WhatsApp as where people go, with this WhatsApp number.
        </>
      ),
      done: hasAds
    }
  ];

  return (
    <section
      aria-labelledby="ads-getting-started"
      className="rounded-lg border border-primary/20 bg-primary/5 p-4"
    >
      <h2 id="ads-getting-started" className="text-sm font-semibold">
        Getting started with ads
      </h2>
      <ol className="mt-3 space-y-3">
        {steps.map((step) => (
          <li key={step.key} className="flex gap-3 text-sm">
            {step.done ? (
              <CheckCircle2
                className="mt-0.5 size-4 shrink-0 text-primary"
                aria-label="Done"
              />
            ) : (
              <Circle
                className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                aria-label="Not done yet"
              />
            )}
            <div className="min-w-0">
              <p
                className={cn(
                  "font-medium",
                  step.done && "text-muted-foreground line-through"
                )}
              >
                {step.title}
              </p>
              {!step.done && (
                <p className="mt-0.5 text-muted-foreground">{step.detail}</p>
              )}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
