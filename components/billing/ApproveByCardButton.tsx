import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ExternalLink } from "lucide-react";
import { toast } from "sonner";

import {
  getBillingSummary,
  syncBillingSubscription
} from "@/client-api/functions/organizations";
import { Button } from "@/components/ui/button";
import { useCurrentMembership } from "@/hooks/useCurrentMembership";
import { CARD_ONLY_CHECKOUT } from "@/lib/billingPeriods";
import { loadRazorpayCheckout } from "@/lib/razorpayCheckout";
import type { PlanStatusAction } from "@/lib/planStatus";
import { useAuthStore } from "@/stores/authStore";
import { useOrganizationStore } from "@/stores/organizationStore";

type ApproveAction = Extract<PlanStatusAction, { kind: "approve_card" }>;

/**
 * "Finish approving your yearly plan": the payment window for the plan
 * still waiting, with cards only. The key comes with the billing summary
 * (the same query Plan & billing loads); without it, Razorpay's own page
 * opens instead, which may show net banking too.
 */
export function ApproveByCardButton({
  action,
  className,
  size = "sm"
}: {
  action: ApproveAction;
  className?: string;
  size?: "sm" | "default";
}) {
  const queryClient = useQueryClient();
  const user = useAuthStore((state) => state.user);
  const organizationId = useOrganizationStore(
    (state) => state.activeOrganization?._id
  );
  const upsertOrganization = useOrganizationStore(
    (state) => state.upsertOrganization
  );
  const { isOwner } = useCurrentMembership();
  const summary = useQuery({
    queryKey: ["billing-summary", organizationId],
    queryFn: () => getBillingSummary(),
    enabled: Boolean(organizationId) && isOwner
  });
  const key = summary.data?.data.key;

  // After approving, read the new state (approved, starts at the renewal).
  const { mutate: sync } = useMutation({
    mutationFn: () => syncBillingSubscription(),
    meta: { showToast: false },
    onSuccess: (res) => {
      upsertOrganization(res.data.organization);
      queryClient.invalidateQueries({ queryKey: ["billing-summary"] });
    }
  });

  const open = async () => {
    try {
      await loadRazorpayCheckout();
      if (!window.Razorpay || !key) {
        throw new Error("The payment window couldn't open.");
      }
      new window.Razorpay({
        key,
        subscription_id: action.subscriptionId,
        name: "Whatching",
        description: action.description,
        config: CARD_ONLY_CHECKOUT,
        prefill: {
          name: user?.name,
          email: user?.email || "",
          contact: user?.phoneNumber || ""
        },
        notes: {
          organizationId: organizationId || "",
          billingPeriod: "yearly"
        },
        theme: { color: "#0f8f4f" },
        handler: () => {
          toast.success(
            "Approved. Your yearly plan starts when this period ends."
          );
          sync();
        },
        modal: {
          confirm_close: true,
          ondismiss: () => {
            toast.info(
              "Payment window closed. Nothing changed; you can approve it any time."
            );
          }
        }
      }).open();
    } catch (error) {
      toast.error(
        (error as Error)?.message || "The payment window couldn't open."
      );
    }
  };

  if (!key) {
    if (!action.href) return null;
    return (
      <Button asChild size={size} className={className}>
        <a href={action.href} target="_blank" rel="noreferrer">
          {action.label}
          <ExternalLink className="size-4" />
        </a>
      </Button>
    );
  }
  return (
    <Button size={size} className={className} onClick={open}>
      {action.label}
    </Button>
  );
}
