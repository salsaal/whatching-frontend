import { Instagram } from "lucide-react";

import { PlansLink } from "@/components/billing/PlansLink";
import { Button } from "@/components/ui/button";
import { instagramPlanLine } from "@/lib/instagram";
import { useOrganizationStore } from "@/stores/organizationStore";

/**
 * Instagram is on the plan's features (Pro and up). Without it the backend
 * refuses the flow, comment and activity requests, so this card stands in
 * for them: the plan you're on, in the billing pages' words, and a way to
 * the plans.
 */
export function InstagramPlanCard() {
  const organization = useOrganizationStore(
    (state) => state.activeOrganization
  );
  return (
    <section className="w-full max-w-md space-y-3 rounded-lg border bg-white p-6 text-center shadow-xs">
      <Instagram className="mx-auto size-8 text-pink-600" />
      <h2 className="font-heading text-xl font-semibold">
        Instagram comes with the Pro plan
      </h2>
      <p className="text-sm text-muted-foreground">
        {instagramPlanLine(organization)}
      </p>
      <Button asChild>
        <PlansLink>See plans</PlansLink>
      </Button>
    </section>
  );
}
