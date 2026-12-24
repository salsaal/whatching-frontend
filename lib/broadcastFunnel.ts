import { BroadcastStats } from "@/client-api/types/broadcasts.type";

// The backend's per-status counters are exclusive: a recipient who read the
// message is counted only in readRecipients, not also in delivered/sent.
// Shown raw, a broadcast everyone read reported "Delivered 0%". The funnel
// is therefore cumulative: read implies delivered implies sent.
export interface BroadcastFunnel {
  total: number;
  sent: number;
  delivered: number;
  read: number;
  failed: number;
  skipped: number;
  notDelivered: number;
  waiting: number;
  queued: number;
  canceled: number;
  /** Sent but not yet confirmed delivered. */
  sentOnly: number;
}

export const computeBroadcastFunnel = (
  stats?: Partial<BroadcastStats> | null
): BroadcastFunnel => {
  const n = (value?: number) => (Number.isFinite(value) ? Number(value) : 0);
  const read = n(stats?.readRecipients);
  const delivered = n(stats?.deliveredRecipients) + read;
  const sent = n(stats?.sentRecipients) + delivered;
  const failed = n(stats?.failedRecipients);
  const skipped = n(stats?.skippedRecipients);
  return {
    total: n(stats?.totalRecipients),
    sent,
    delivered,
    read,
    failed,
    skipped,
    notDelivered: failed + skipped,
    waiting: n(stats?.deferredRecipients),
    queued: n(stats?.queuedRecipients),
    canceled: n(stats?.canceledRecipients),
    sentOnly: n(stats?.sentRecipients)
  };
};

/** Who-got-it rows are kept this long; the totals stay for good. */
export const RECIPIENT_ROWS_KEPT_DAYS = 180;

export const RECIPIENTS_CLEARED_TEXT =
  "The list of who got this broadcast is kept for 180 days. The totals above stay.";

/**
 * An old broadcast whose per-person list has been cleared, so the list
 * shouldn't read "0 recipients" next to totals that say otherwise.
 */
export const recipientsCleared = ({
  startedAt,
  statsTotal,
  listTotal,
  now = Date.now()
}: {
  startedAt?: string | null;
  statsTotal: number;
  listTotal: number;
  now?: number;
}) => {
  if (!startedAt || statsTotal <= 0 || listTotal > 0) return false;
  const age = now - new Date(startedAt).getTime();
  return age > RECIPIENT_ROWS_KEPT_DAYS * 24 * 60 * 60 * 1000;
};

/** How long to wait after typing before searching a broadcast's people. */
export const RECIPIENT_SEARCH_DELAY_MS = 300;

/**
 * One page of a broadcast's people: the server searches and filters the whole
 * broadcast, not just the rows already loaded.
 */
export const recipientPageParams = ({
  page,
  limit,
  status,
  search
}: {
  page: number;
  limit: number;
  status?: string;
  search?: string;
}) => {
  const q = (search || "").trim();
  return {
    page,
    limit,
    ...(status ? { recipientStatus: status } : {}),
    ...(q ? { q } : {})
  };
};
