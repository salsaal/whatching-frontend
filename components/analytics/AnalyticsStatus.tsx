import { AlertCircle } from "lucide-react";
import Link from "next/link";

import type { DashboardAnalytics } from "@/client-api/types/analytics.type";
import type { AttentionItem } from "@/lib/analyticsResults";
import { formatCount } from "@/lib/displayFormat";
import { formatCompactNumber } from "@/lib/utils";

const qualityLabel: Record<string, string> = {
  GREEN: "High",
  YELLOW: "Medium",
  RED: "Low"
};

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
export function StatusLine({ dashboard }: { dashboard: DashboardAnalytics }) {
  const whatsapp = dashboard.integrationHealth.whatsapp;
  const phoneNumbers = whatsapp.phoneNumbers || [];
  const representative =
    phoneNumbers.find((number) => number.isDefault) || phoneNumbers[0];
  const quality = representative?.qualityRating
    ? qualityLabel[representative.qualityRating.toUpperCase()]
    : null;
  const limit = whatsapp.messagingLimit;
  const { open, pending, resolved } = dashboard.conversationStatus;
  const channels = dashboard.channelDistribution;

  const health = [
    `${whatsapp.activePhoneNumbers} WhatsApp number${
      whatsapp.activePhoneNumbers === 1 ? "" : "s"
    } active`,
    quality ? `Quality ${quality}` : null,
    limit
      ? limit.isUnlimited
        ? "No daily limit"
        : limit.limit
          ? `Limit ${formatCompactNumber(limit.limit)} people a day`
          : null
      : null,
    dashboard.integrationHealth.instagram.status === "connected"
      ? "Instagram connected"
      : null
  ].filter(Boolean);

  return (
    <div className="flex flex-col gap-2 rounded-lg bg-white px-4 py-3 text-sm shadow-xs md:flex-row md:items-center md:justify-between">
      <p className="text-muted-foreground">
        <span className="mr-2 inline-block size-1.5 rounded-full bg-primary align-middle" />
        {health.join(" · ")}
      </p>
      <p className="tabular-nums">
        <span className="text-muted-foreground">Chats now: </span>
        {formatCount(open)} open · {formatCount(pending)} pending ·{" "}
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
