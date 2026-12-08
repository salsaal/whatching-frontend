// "Payments and invoices" on Plan & billing: one list from two sources.
// An invoice is a payment that went through (with its PDF); the history
// adds the ones that failed or are still processing, and older payments
// that never had an invoice. The two share no id, so a history entry that
// went through is matched to an invoice by amount and date. Pure, tested.

import type {
  BillingTransaction,
  Invoice
} from "@/client-api/types/organizations.type";

export type PaymentRowStatus = "paid" | "failed" | "processing" | "refunded";

export interface PaymentRow {
  id: string;
  date: string;
  /** "Basic plan, monthly", "Store add-on", "AI tokens". */
  label: string;
  /** Rupees. */
  amount: number;
  status: PaymentRowStatus;
  /** Set when there's an invoice to download. */
  invoice?: Invoice;
}

// History types in plain words (the raw ones read "Ai Token Topup").
const TYPE_LABELS: Record<string, string> = {
  subscription_payment: "Plan",
  store_addon: "Store add-on",
  ai_token_topup: "AI tokens",
  topup: "Wallet top-up",
  broadcast_fee: "Broadcast fee",
  refund: "Refund"
};

export const paymentTypeLabel = (type: string) =>
  TYPE_LABELS[type] || "Payment";

export const PAYMENT_STATUS_TEXT: Record<PaymentRowStatus, string> = {
  paid: "Paid",
  failed: "Didn't go through",
  processing: "Processing",
  refunded: "Refunded"
};

const MATCH_WINDOW_MS = 3 * 24 * 60 * 60 * 1000;

const time = (value?: string | null) => {
  const parsed = value ? new Date(value).getTime() : NaN;
  return Number.isFinite(parsed) ? parsed : 0;
};

const transactionStatus = (
  transaction: BillingTransaction
): PaymentRowStatus => {
  if (transaction.type === "refund") return "refunded";
  const value = transaction.status.toLowerCase();
  if (value === "failed") return "failed";
  if (value === "pending") return "processing";
  return "paid";
};

/** Newest first: every invoice, plus history entries without one. */
export const mergePayments = (
  transactions: BillingTransaction[],
  invoices: Invoice[]
): PaymentRow[] => {
  const rows: PaymentRow[] = invoices.map((invoice) => ({
    id: invoice._id,
    date: invoice.paidAt || invoice.invoiceDate,
    label: invoice.description || "Payment",
    amount: invoice.amountTotalPaise / 100,
    status: "paid",
    invoice
  }));
  const unmatched = new Set(invoices.map((invoice) => invoice._id));

  for (const transaction of transactions) {
    const rowStatus = transactionStatus(transaction);
    if (rowStatus === "paid") {
      const amountPaise = Math.round(Math.abs(transaction.amount) * 100);
      const match = invoices.find(
        (invoice) =>
          unmatched.has(invoice._id) &&
          invoice.amountTotalPaise === amountPaise &&
          Math.abs(
            time(invoice.paidAt || invoice.invoiceDate) -
              time(transaction.createdAt)
          ) <= MATCH_WINDOW_MS
      );
      if (match) {
        unmatched.delete(match._id);
        continue;
      }
    }
    rows.push({
      id: transaction._id,
      date: transaction.createdAt,
      label: transaction.description || paymentTypeLabel(transaction.type),
      amount: Math.abs(transaction.amount),
      status: rowStatus
    });
  }

  return rows.sort((a, b) => time(b.date) - time(a.date));
};
