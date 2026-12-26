import { AlertTriangle, ExternalLink, Loader2, UsersRound } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { InvoiceDetailsDialog } from "@/components/billing/InvoiceDetails";
import { useContactLimit } from "@/components/contacts/MakeRoom";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { useCurrentMembership } from "@/hooks/useCurrentMembership";
import {
  useContactPackOffer,
  useContactPacksPicker,
  useContactPacksPurchase
} from "@/hooks/useContactPacks";
import { formatDate } from "@/lib/billing";
import {
  contactPacksEndText,
  contactPacksIntro,
  contactPacksLine,
  fewerPacksWarning,
  packsSizeAndPrice,
  packWord
} from "@/lib/contactPacks";
import { formatCount } from "@/lib/displayFormat";
import { isShopifyLinked } from "@/lib/shopifyBilling";
import { cn } from "@/lib/utils";
import { useOrganizationStore } from "@/stores/organizationStore";

const Warning = ({ text }: { text: string }) => (
  <p className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
    <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" />
    {text}
  </p>
);

/**
 * How many contact packs: 1 … the plan's most, with what it costs today and
 * monthly, then the payment page. Fewer packs warn first when the sending
 * list would go over. Opened from Plan & billing, Make room and the banner.
 */
export function ContactPacksDialog() {
  const { isOpen, setOpen, add } = useContactPacksPicker();
  const { data, isLoading } = useContactPackOffer({ enabled: isOpen });
  const offer = data?.data;
  const { data: limitData } = useContactLimit({ enabled: isOpen });
  const limit = limitData?.data.contactLimit;
  const purchase = useContactPacksPurchase();
  const { reset } = purchase;
  const [quantity, setQuantity] = useState(1);
  const [askInvoiceDetails, setAskInvoiceDetails] = useState(false);
  const [checkNote, setCheckNote] = useState("");
  const [isChecking, setIsChecking] = useState(false);

  // Start from one more than now, or the packs being added back (never
  // more than the plan allows).
  const current = offer?.renewing ?? 0;
  const max = offer?.max ?? 0;
  useEffect(() => {
    if (!isOpen) return;
    reset();
    setCheckNote("");
  }, [isOpen, reset]);
  useEffect(() => {
    if (isOpen && max) setQuantity(Math.min(max, current + (add || 1)));
  }, [add, current, isOpen, max]);
  // Paid in the payment window: done.
  useEffect(() => {
    if (purchase.isDone) setOpen(false);
  }, [purchase.isDone, setOpen]);

  const isChange = quantity !== current;
  const quote = useContactPackOffer({
    quantity,
    enabled: isOpen && Boolean(offer?.canBuy) && isChange && quantity > 0
  });
  const summary = quote.data?.data.quote?.summary;
  const warning = offer ? fewerPacksWarning(limit, offer, quantity) : "";
  const finishUrl =
    purchase.paymentUrl || offer?.pendingCheckout?.paymentUrl || null;

  const close = () => setOpen(false);
  const proceed = () => {
    if (offer?.needsBillingProfile) setAskInvoiceDetails(true);
    else purchase.start(quantity);
  };
  const confirmPaid = async () => {
    setCheckNote("");
    setIsChecking(true);
    const isPaid = await purchase.checkPayment();
    setIsChecking(false);
    if (isPaid) {
      toast.success("Your contact packs are updated.");
      close();
    } else {
      setCheckNote(
        "The payment isn't through yet. If you've just paid, try again in a minute."
      );
    }
  };

  const body = (() => {
    if (isLoading || !offer) {
      return (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
          Loading…
        </p>
      );
    }
    if (purchase.paymentUrl) {
      return (
        <div className="space-y-3 text-sm">
          <p>
            Finish on the payment page. It opens in a new tab; come back here
            when you&apos;re done.
          </p>
          <Button asChild>
            <a href={purchase.paymentUrl} target="_blank" rel="noreferrer">
              Open the payment page
              <ExternalLink className="size-4" />
            </a>
          </Button>
          {checkNote && (
            <p className="text-sm text-muted-foreground">{checkNote}</p>
          )}
        </div>
      );
    }
    if (!offer.canBuy) {
      return (
        <p className="text-sm text-muted-foreground">
          {offer.message || "Contact packs can't be added right now."}
        </p>
      );
    }
    return (
      <div className="space-y-4">
        {offer.pendingCheckout && (
          <div className="space-y-1 rounded-md bg-muted/40 p-3 text-sm">
            <p>
              A payment for {packWord(offer.pendingCheckout.quantity)}{" "}
              isn&apos;t finished.{" "}
              <a
                href={offer.pendingCheckout.paymentUrl}
                target="_blank"
                rel="noreferrer"
                className="font-medium text-primary hover:underline"
              >
                Finish payment
              </a>
              {" · "}
              <button
                type="button"
                onClick={() => void confirmPaid()}
                disabled={isChecking}
                className="cursor-pointer font-medium text-primary hover:underline disabled:opacity-60"
              >
                I&apos;ve paid
              </button>
            </p>
            {checkNote && <p className="text-muted-foreground">{checkNote}</p>}
          </div>
        )}
        <div className="space-y-2">
          <p className="text-sm font-medium" id="contact-packs-how-many">
            How many packs?
          </p>
          <div
            role="group"
            aria-labelledby="contact-packs-how-many"
            className="flex flex-wrap gap-2"
          >
            {Array.from({ length: offer.max }, (_, index) => index + 1).map(
              (count) => (
                <button
                  key={count}
                  type="button"
                  aria-pressed={quantity === count}
                  onClick={() => setQuantity(count)}
                  className={cn(
                    "flex size-10 cursor-pointer items-center justify-center rounded-md border text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                    quantity === count
                      ? "border-primary bg-primary/10 text-primary"
                      : "hover:bg-muted"
                  )}
                >
                  {count}
                </button>
              )
            )}
          </div>
          <p className="text-sm">
            <span className="font-medium">{packWord(quantity)}</span>
            <span className="text-muted-foreground">
              {" · "}
              {packsSizeAndPrice(quantity, offer)}
            </span>
          </p>
        </div>
        {!isChange ? (
          <p className="text-sm text-muted-foreground">
            That&apos;s what you have now.
          </p>
        ) : quote.isLoading ? (
          <Skeleton className="h-5 w-full" />
        ) : summary ? (
          <p className="text-sm">{summary}</p>
        ) : quote.data?.data.message ? (
          <p className="text-sm text-muted-foreground">
            {quote.data.data.message}
          </p>
        ) : null}
        {warning && <Warning text={warning} />}
      </div>
    );
  })();

  return (
    <>
      <Dialog open={isOpen} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {current > 0 ? "Change contact packs" : "Add contacts"}
            </DialogTitle>
            <DialogDescription>
              Each contact pack adds {formatCount(offer?.packSize || 5000)}{" "}
              contacts to your sending list for{" "}
              {offer?.priceLabel || "₹499/month incl. GST"}. It renews with your
              plan.
            </DialogDescription>
          </DialogHeader>

          {body}

          {purchase.error && (
            <p role="alert" className="text-sm text-destructive">
              {purchase.error}
            </p>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={close}>
              {finishUrl || !offer?.canBuy ? "Close" : "Cancel"}
            </Button>
            {purchase.paymentUrl ? (
              <Button isLoading={isChecking} onClick={() => void confirmPaid()}>
                I&apos;ve paid
              </Button>
            ) : (
              offer?.canBuy && (
                <Button
                  isLoading={purchase.isStarting}
                  disabled={!isChange || purchase.isBusy}
                  onClick={proceed}
                >
                  Continue
                </Button>
              )
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <InvoiceDetailsDialog
        open={askInvoiceDetails}
        onOpenChange={setAskInvoiceDetails}
        description="These go on your GST invoices. Then you can pay."
        onSaved={() => purchase.start(quantity)}
      />
    </>
  );
}

/**
 * Plan & billing, under the plan: the packs there are (or what one adds),
 * with Add contacts, or Change and Remove. Owners on Basic or Pro.
 */
export function ContactPacksRow({ className }: { className?: string }) {
  const { isOwner } = useCurrentMembership();
  const { data } = useContactPackOffer({ enabled: isOwner });
  const offer = data?.data;
  const { data: limitData } = useContactLimit({
    enabled: Boolean(offer?.renewing)
  });
  const limit = limitData?.data.contactLimit;
  const openPicker = useContactPacksPicker((state) => state.open);
  const purchase = useContactPacksPurchase();
  const [isConfirmingRemove, setIsConfirmingRemove] = useState(false);
  // Shopify billing has no contact packs (the server answers 409).
  const shopifyLinked = useOrganizationStore((state) =>
    isShopifyLinked(state.activeOrganization)
  );

  if (!isOwner || !offer || !offer.max || shopifyLinked) return null;

  const line = contactPacksLine(offer);
  const endText = contactPacksEndText(offer);
  const removeWarning = fewerPacksWarning(limit, offer, 0);

  return (
    <section id="contact-packs" className={cn("scroll-mt-24", className)}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
            <UsersRound className="size-4" />
          </div>
          <div className="min-w-0 space-y-0.5 text-sm">
            <p className="font-medium">Contact packs</p>
            <p className="text-muted-foreground">
              {line || contactPacksIntro(offer)}
            </p>
            {endText && <p className="text-muted-foreground">{endText}</p>}
            {offer.pendingCheckout && (
              <p>
                A payment for {packWord(offer.pendingCheckout.quantity)}{" "}
                isn&apos;t finished.{" "}
                <button
                  type="button"
                  onClick={openPicker}
                  className="cursor-pointer font-medium text-primary hover:underline"
                >
                  Finish it
                </button>
              </p>
            )}
            {!offer.canBuy && offer.message && (
              <p className="text-muted-foreground">{offer.message}</p>
            )}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-3">
          {offer.renewing > 0 && (
            <button
              type="button"
              className="cursor-pointer text-sm font-medium text-muted-foreground hover:text-destructive hover:underline disabled:opacity-60"
              disabled={purchase.isBusy}
              onClick={() => setIsConfirmingRemove(true)}
            >
              Remove
            </button>
          )}
          {offer.canBuy && (
            <Button
              size="sm"
              variant={offer.renewing > 0 ? "outline" : "default"}
              onClick={openPicker}
            >
              {offer.renewing > 0 ? "Change" : "Add contacts"}
            </Button>
          )}
        </div>
      </div>

      {purchase.error && (
        <p role="alert" className="mt-2 text-sm text-destructive">
          {purchase.error}
        </p>
      )}

      <AlertDialog
        open={isConfirmingRemove}
        onOpenChange={setIsConfirmingRemove}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove contact packs?</AlertDialogTitle>
            <AlertDialogDescription>
              They won&apos;t renew with your plan
              {offer.renewsAt
                ? `, and keep working until ${formatDate(offer.renewsAt)}`
                : ""}
              .
            </AlertDialogDescription>
          </AlertDialogHeader>
          {removeWarning && <Warning text={removeWarning} />}
          <AlertDialogFooter>
            <AlertDialogCancel>Keep them</AlertDialogCancel>
            <AlertDialogAction
              onClick={purchase.remove}
              className="bg-destructive text-white hover:bg-destructive/90"
            >
              Remove packs
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
