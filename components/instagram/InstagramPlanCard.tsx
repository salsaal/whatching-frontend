import { Instagram } from "lucide-react";

import { PlansLink } from "@/components/billing/PlansLink";
import { Button } from "@/components/ui/button";

/**
 * Instagram is on the plan's features (Pro and up). Without it the backend
 * refuses the flow, comment and activity requests, so this card stands in
 * for them: one line and a way to the plans.
 */
export function InstagramPlanCard() {
  return (
    <section className="w-full max-w-md space-y-3 rounded-xl border bg-white p-6 text-center shadow-xs">
      <Instagram className="mx-auto size-8 text-pink-600" />
      <h2 className="font-heading text-xl font-semibold">
        Instagram replies are part of the Pro plan
      </h2>
      <Button asChild>
        <PlansLink>See plans</PlansLink>
      </Button>
    </section>
  );
}
