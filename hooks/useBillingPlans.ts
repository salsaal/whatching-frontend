import { useQuery } from "@tanstack/react-query";

import { getBillingPlans } from "@/client-api/functions/organizations";
import type { BillingPlan } from "@/client-api/types/organizations.type";

/**
 * Basic, Pro and Enterprise with their prices and limits, from the backend
 * (GET /billing/plans), so the app never shows a price that differs from
 * the charge. Any member can read it.
 */
export function useBillingPlans({
  enabled = true
}: { enabled?: boolean } = {}) {
  const query = useQuery({
    queryKey: ["billing-plans"],
    queryFn: () => getBillingPlans(),
    enabled,
    staleTime: 10 * 60 * 1000
  });
  const plans = query.data?.data.plans || [];
  return {
    ...query,
    plans,
    storeAddon: query.data?.data.storeAddon || null,
    planFor: (tier?: string | null): BillingPlan | undefined =>
      plans.find((plan) => plan.tier === tier)
  };
}
