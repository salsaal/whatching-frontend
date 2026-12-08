import { useQuery } from "@tanstack/react-query";
import { Pencil } from "lucide-react";
import { useState } from "react";

import { getBillingProfile } from "@/client-api/functions/organizations";
import BillingProfileForm from "@/components/billing/BillingProfileForm";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export function useInvoiceDetails() {
  const query = useQuery({
    queryKey: ["billing-profile"],
    queryFn: () => getBillingProfile()
  });
  const profile = query.data?.data.billingProfile || null;
  return {
    ...query,
    profile,
    isComplete: Boolean(query.data?.data.complete)
  };
}

/** The invoice details form in a dialog. */
export function InvoiceDetailsDialog({
  open,
  onOpenChange,
  onSaved,
  description = "These go on your GST invoices. GSTIN is optional."
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved?: () => void;
  description?: string;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Invoice details</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <BillingProfileForm
          onSaved={() => {
            onOpenChange(false);
            onSaved?.();
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

/**
 * "Invoice details: Linen House Pvt Ltd, Maharashtra, GSTIN 27AB… · Edit":
 * the GST billing profile as one line, edited in a dialog.
 */
export function InvoiceDetailsLine({ className }: { className?: string }) {
  const { profile, isComplete, isLoading } = useInvoiceDetails();
  const [isEditing, setIsEditing] = useState(false);

  if (isLoading) return <Skeleton className={cn("h-5 w-72", className)} />;

  const parts = profile
    ? [
        profile.legalName,
        profile.state,
        profile.gstin ? `GSTIN ${profile.gstin}` : ""
      ].filter(Boolean)
    : [];

  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-x-2 gap-y-1 text-sm",
        className
      )}
    >
      <span className="text-muted-foreground">Invoice details:</span>
      {isComplete && parts.length ? (
        <span className="min-w-0 break-words">{parts.join(", ")}</span>
      ) : (
        <span className="text-amber-800">Not added yet</span>
      )}
      <button
        type="button"
        className="inline-flex cursor-pointer items-center gap-1 font-medium text-primary hover:underline focus-visible:underline focus-visible:outline-none"
        onClick={() => setIsEditing(true)}
      >
        <Pencil className="size-3.5" />
        {isComplete ? "Edit" : "Add"}
      </button>
      <InvoiceDetailsDialog open={isEditing} onOpenChange={setIsEditing} />
    </div>
  );
}
