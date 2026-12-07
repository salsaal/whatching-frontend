import { CheckCircle2, Circle, X } from "lucide-react";
import { useEffect, useState } from "react";

import { cn } from "@/lib/utils";

interface Step {
  key: string;
  title: string;
  detail: React.ReactNode;
  done: boolean;
  optional?: boolean;
}

const hiddenKey = (orgId: string) => `whatching:ads-checklist-hidden:${orgId}`;

/** Whether this workspace's checklist was hidden in this browser. */
const readHidden = (orgId: string) => {
  try {
    return window.localStorage.getItem(hiddenKey(orgId)) === "1";
  } catch {
    return false;
  }
};

/**
 * Getting started with ads, shown until a reply is saved and the first ad
 * is here (from a message, or listed from Meta). Connecting the ad account
 * is optional: listed while it isn't connected, but it never keeps the
 * checklist up. "Hide" dismisses it early, per workspace in this browser.
 */
export function AdsChecklist({
  orgId,
  replyChosen,
  adAccountConnected,
  hasAds
}: {
  orgId: string;
  replyChosen: boolean;
  adAccountConnected: boolean;
  hasAds: boolean;
}) {
  const [hidden, setHidden] = useState(true);
  useEffect(() => setHidden(readHidden(orgId)), [orgId]);
  if (hidden || (replyChosen && hasAds)) return null;
  const hide = () => {
    setHidden(true);
    try {
      window.localStorage.setItem(hiddenKey(orgId), "1");
    } catch {
      // Private mode: hidden for this visit only.
    }
  };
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
      <div className="flex items-start justify-between gap-3">
        <h2 id="ads-getting-started" className="text-sm font-semibold">
          Getting started with ads
        </h2>
        <button
          type="button"
          onClick={hide}
          className="-mt-1 -mr-1 inline-flex items-center gap-1 rounded-sm px-1.5 py-1 text-xs text-muted-foreground hover:bg-white/70 hover:text-foreground"
        >
          Hide
          <X className="size-3.5" />
        </button>
      </div>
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
