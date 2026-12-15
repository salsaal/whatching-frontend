"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/router";

import { PermissionGate } from "@/components/common/NoAccess";
import { DripBuilder } from "@/components/drips/DripBuilder";
import { DripPlanNotice } from "@/components/drips/DripIntro";
import AppLayout from "@/layouts/AppLayout";
import { useLeadFormsAvailable } from "@/hooks/useLeadFormsAccess";
import { useOrganizationStore } from "@/stores/organizationStore";

function NewDripContent() {
  const router = useRouter();
  // From Lead forms' "No drip yet": that form already chosen.
  const formId = typeof router.query.form === "string" ? router.query.form : "";
  const wantsLeadForm = router.query.trigger === "lead_form";
  const { available: leadFormsAvailable, isChecking } = useLeadFormsAvailable();
  const startWith =
    wantsLeadForm && leadFormsAvailable
      ? { type: "lead_form" as const, leadFormIds: formId ? [formId] : [] }
      : null;
  const hasPlan = useOrganizationStore(
    (state) => (state.activeOrganization?.planTier || "none") !== "none"
  );

  return (
    <AppLayout>
      <div className="mx-auto max-w-7xl space-y-5">
        <Link
          href="/drips"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" />
          Drip campaigns
        </Link>
        <section className="rounded-lg bg-white p-5 shadow-xs">
          <h1 className="font-heading text-2xl font-semibold">New drip</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            Choose who gets it, then the messages and the wait before each one.
            Nothing is sent until you start it.
          </p>
        </section>
        {hasPlan ? (
          <DripBuilder
            // Re-read once the address is known (a link from Lead forms).
            key={
              router.isReady && !(wantsLeadForm && isChecking)
                ? "ready"
                : "loading"
            }
            startWith={startWith}
            onSaved={(drip, intent) =>
              router.replace(
                `/drips/${drip.id}${intent === "next" ? "?start=1" : ""}`
              )
            }
          />
        ) : (
          <DripPlanNotice />
        )}
      </div>
    </AppLayout>
  );
}

export default function NewDripPage() {
  return (
    <PermissionGate permission="broadcasts:manage" feature="Drip campaigns">
      <NewDripContent />
    </PermissionGate>
  );
}
