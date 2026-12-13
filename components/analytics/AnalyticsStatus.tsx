import { AlertCircle } from "lucide-react";
import Link from "next/link";

import type { DashboardAnalytics } from "@/client-api/types/analytics.type";
import {
  type AttentionItem,
  dailyLimit,
  dailyLimitText,
  qualitySummary
} from "@/lib/analyticsResults";
import { formatCount } from "@/lib/displayFormat";
import { cn } from "@/lib/utils";

/** Only when something needs someone to act; nothing otherwise. */
export function NeedsAttention({ items }: { items: AttentionItem[] }) {
  if (!items.length) return null;
  return (
    <section
      aria-labelledby="needs-attention"
      className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-amber-950"
    >
      <h2
        id="needs-attention"
        className="flex items-center gap-2 text-sm font-semibold"
      >
        <AlertCircle className="size-4 shrink-0 text-amber-600" />
        Needs attention
      </h2>
      <ul className="mt-2 space-y-2">
        {items.slice(0, 5).map((item) => (
          <li
            key={item.key}
            className="flex flex-col gap-1 rounded-md bg-white/70 px-3 py-2 text-sm sm:flex-row sm:items-center sm:justify-between sm:gap-4"
          >
            <p className="min-w-0 break-words">
              {item.subject && (
                <span className="font-medium">{item.subject}: </span>
              )}
              {item.text}
            </p>
            {item.action &&
              (item.action.external ? (
                <a
                  href={item.action.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="shrink-0 font-medium text-amber-900 underline underline-offset-2"
                >
                  {item.action.label}
                </a>
              ) : (
                <Link
                  href={item.action.href}
                  className="shrink-0 font-medium text-amber-900 underline underline-offset-2"
                >
                  {item.action.label}
                </Link>
              ))}
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * One slim line: the numbers' health on the left, where chats stand now on
 * the right.
 */
export function StatusLine({
  dashboard,
  bare = false
}: {
  dashboard: DashboardAnalytics;
  /** Inside another card: no card of its own. */
  bare?: boolean;
}) {
  const whatsapp = dashboard.integrationHealth.whatsapp;
  const quality = qualitySummary(whatsapp.phoneNumbers);
  const limit = dailyLimit(whatsapp);
  const { open, pending, resolved } = dashboard.conversationStatus;
  const channels = dashboard.channelDistribution;

  const health = [
    `${whatsapp.activePhoneNumbers} WhatsApp number${
      whatsapp.activePhoneNumbers === 1 ? "" : "s"
    } active`,
    quality,
    dailyLimitText(limit),
    dashboard.integrationHealth.instagram.status === "connected"
      ? "Instagram connected"
      : null
  ].filter(Boolean);

  return (
    // One line on wide screens: the health side gives way (full text on
    // hover) so the chats side stays whole.
    <div
      className={cn(
        "flex flex-col gap-2 px-4 py-3 text-sm lg:flex-row lg:items-center lg:justify-between lg:gap-6",
        !bare && "rounded-lg border bg-white shadow-xs"
      )}
    >
      <p
        className="min-w-0 text-muted-foreground lg:truncate"
        title={health.join(" · ")}
      >
        <span className="mr-2 inline-block size-1.5 rounded-full bg-primary align-middle" />
        {health.join(" · ")}
      </p>
      <p className="tabular-nums lg:shrink-0 lg:whitespace-nowrap">
        <span className="text-muted-foreground">Chats now: </span>
        {formatCount(open)} open · {formatCount(pending)} waiting for a person ·{" "}
        {formatCount(resolved)} resolved
        {channels.instagram > 0 &&
          ` · ${formatCount(channels.instagram)} on Instagram`}{" "}
        <Link
          href="/conversations"
          className="ml-1 font-medium whitespace-nowrap text-primary hover:underline"
        >
          Open inbox
        </Link>
      </p>
    </div>
  );
}

/**
 * The top of Analytics in one card: how the numbers and chats stand, with
 * anything that needs someone to act listed under it in amber.
 */
export function StatusStrip({
  dashboard,
  attention
}: {
  dashboard: DashboardAnalytics;
  attention: AttentionItem[];
}) {
  return (
    <section
      aria-label="Status"
      className="overflow-hidden rounded-lg border bg-white shadow-xs"
    >
      <StatusLine dashboard={dashboard} bare />
      {attention.length > 0 && (
        <div className="border-t border-amber-200 bg-amber-50/70 px-4 py-3 text-amber-950">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <AlertCircle className="size-4 shrink-0 text-amber-600" />
            Needs attention
          </h2>
          <ul className="mt-1.5 space-y-1.5">
            {attention.slice(0, 5).map((item) => (
              <li
                key={item.key}
                className="flex flex-col gap-1 text-sm sm:flex-row sm:items-baseline sm:justify-between sm:gap-4"
              >
                <p className="min-w-0 break-words">
                  {item.subject && (
                    <span className="font-medium">{item.subject}: </span>
                  )}
                  {item.text}
                </p>
                {item.action &&
                  (item.action.external ? (
                    <a
                      href={item.action.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="shrink-0 font-medium text-amber-900 underline underline-offset-2"
                    >
                      {item.action.label}
                    </a>
                  ) : (
                    <Link
                      href={item.action.href}
                      className="shrink-0 font-medium text-amber-900 underline underline-offset-2"
                    >
                      {item.action.label}
                    </Link>
                  ))}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
