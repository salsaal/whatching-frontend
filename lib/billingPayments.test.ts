import { describe, expect, it } from "vitest";

import type {
  BillingTransaction,
  Invoice
} from "@/client-api/types/organizations.type";
import { mergePayments, paymentTypeLabel } from "@/lib/billingPayments";

const transaction = (
  id: string,
  extra: Partial<BillingTransaction>
): BillingTransaction =>
  ({
    _id: id,
    orgId: "org-1",
    amount: 2948.82,
    type: "subscription_payment",
    status: "success",
    description: "Basic plan, monthly",
    createdAt: "2026-11-26T10:00:00Z",
    updatedAt: "2026-11-26T10:00:00Z",
    ...extra
  }) as BillingTransaction;

const invoice = (id: string, extra: Partial<Invoice>): Invoice =>
  ({
    _id: id,
    invoiceNumber: `WHT/2026-27/${id}`,
    status: "sent",
    invoiceDate: "2026-11-26T10:05:00Z",
    paidAt: "2026-11-26T10:00:00Z",
    amountTotalPaise: 294882,
    description: "Basic plan, monthly",
    ...extra
  }) as Invoice;

describe("Payments and invoices: one list", () => {
  it("shows each paid payment once, with its invoice", () => {
    const rows = mergePayments([transaction("t1", {})], [invoice("0142", {})]);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      label: "Basic plan, monthly",
      amount: 2948.82,
      status: "paid",
      invoice: { invoiceNumber: "WHT/2026-27/0142" }
    });
  });

  it("adds payments that failed or are processing, newest first", () => {
    const rows = mergePayments(
      [
        transaction("t1", {}),
        transaction("t2", {
          status: "failed",
          createdAt: "2026-10-27T10:00:00Z"
        }),
        transaction("t3", {
          type: "ai_token_topup",
          amount: 81.42,
          status: "pending",
          description: "",
          createdAt: "2026-12-01T10:00:00Z"
        })
      ],
      [invoice("0142", {})]
    );
    expect(rows.map((row) => [row.label, row.status])).toEqual([
      ["AI tokens", "processing"],
      ["Basic plan, monthly", "paid"],
      ["Basic plan, monthly", "failed"]
    ]);
  });

  it("keeps an older payment that never had an invoice", () => {
    const rows = mergePayments(
      [transaction("t1", { amount: 589, description: "1M AI tokens" })],
      [invoice("0142", {})]
    );
    expect(rows).toHaveLength(2);
    expect(rows.find((row) => row.id === "t1")?.invoice).toBeUndefined();
  });

  it("names raw payment types in plain words", () => {
    expect(paymentTypeLabel("ai_token_topup")).toBe("AI tokens");
    expect(paymentTypeLabel("store_addon")).toBe("Store add-on");
    expect(paymentTypeLabel("something_new")).toBe("Payment");
  });
});
