"use client";

import { useRouter } from "next/router";
import { useEffect } from "react";

import { DetailLoadingSkeleton } from "@/components/ui/loading-skeletons";
import { useBookingForms } from "@/hooks/useBookingForms";
import AppLayout from "@/layouts/AppLayout";

/**
 * Bookings live inside their form now. Old links (and the bell) land
 * here: one booking form opens straight on its bookings, else Forms.
 */
export default function BookingsRedirect() {
  const router = useRouter();
  const { forms, isSettled } = useBookingForms();
  const open = forms.filter((form) => form.status === "published");
  const target = open.length === 1 ? `/forms/${open[0].id}` : "/forms";

  useEffect(() => {
    if (isSettled) router.replace(target);
  }, [isSettled, router, target]);

  return (
    <AppLayout>
      <DetailLoadingSkeleton />
    </AppLayout>
  );
}
