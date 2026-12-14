// What an upgrade costs, in plain words, from GET /billing/change-plan/preview.
// Today's amount is the difference for the days left in this billing period,
// worked out the way Razorpay charges it. Pure and tested.

import type { PlanChangePreview } from "@/client-api/types/organizations.type";
import { formatDate, formatPaise } from "@/lib/billing";
import { PERIOD_EVERY } from "@/lib/billingPeriods";

const DAY_MS = 24 * 60 * 60 * 1000;

export interface UpgradePrice {
  /** "₹1,234.56", or null when there's nothing extra to pay today. */
  todayText: string | null;
  /** "₹2,948.82 a month". */
  renewalText: string | null;
  renewalAt: string | null;
  /** "You pay ₹X now for the 12 days left, then ₹Y a month from 10 Jan." */
  sentence: string;
}

const daysLeft = (until: string | null | undefined, now: number) => {
  if (!until) return null;
  const time = new Date(until).getTime();
  if (!Number.isFinite(time)) return null;
  return Math.max(1, Math.ceil((time - now) / DAY_MS));
};

/** Null unless the server priced an upgrade (a downgrade, a trial or a first plan say nothing here). */
export const describeUpgradePrice = (
  preview: PlanChangePreview | null | undefined,
  now = Date.now()
): UpgradePrice | null => {
  if (!preview || preview.kind !== "upgrade") return null;
  const every = PERIOD_EVERY[preview.period || "monthly"];
  // A renewal date already past (stale data) isn't worth showing.
  const renewalAt =
    preview.renewalAt && new Date(preview.renewalAt).getTime() > now
      ? preview.renewalAt
      : null;
  const renewalText =
    typeof preview.renewalAmountPaise === "number"
      ? `${formatPaise(preview.renewalAmountPaise)} ${every}`
      : null;
  const today =
    typeof preview.todayAmountPaise === "number" && preview.todayAmountPaise > 0
      ? formatPaise(preview.todayAmountPaise)
      : null;
  const days = daysLeft(renewalAt, now);
  const daysText =
    days === null
      ? "the rest of this billing period"
      : `the ${days} day${days === 1 ? "" : "s"} left`;
  const from = renewalAt ? ` from ${formatDate(renewalAt)}` : " after that";
  const then = renewalText ? `, then ${renewalText}${from}` : "";
  return {
    todayText: today,
    renewalText,
    renewalAt,
    sentence: today
      ? `You pay ${today} now for ${daysText}${then}.`
      : `Pro starts now with nothing extra to pay today${then}.`
  };
};
