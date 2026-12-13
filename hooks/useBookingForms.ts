import { useQuery } from "@tanstack/react-query";
import { AxiosError } from "axios";
import { useEffect, useMemo, useState } from "react";

import { listBookings } from "@/client-api/functions/bookings";
import { BOOKING_ZONE, dateKeyOf } from "@/lib/bookings";
import { useOrganizationStore } from "@/stores/organizationStore";

/**
 * The workspace's booking forms and today's bookings, from one call that
 * Contacts access is enough for: the Forms grid for front-desk people,
 * the counts on booking-form cards and the Overview. "Today" is the
 * server's time zone once it answers (India time until then).
 */
export function useBookingForms({ enabled = true } = {}) {
  const organizationId = useOrganizationStore(
    (state) => state.activeOrganization?._id
  );
  const [zone, setZone] = useState(BOOKING_ZONE);
  const today = dateKeyOf(new Date(), zone);
  const { data, isLoading, isError, error, isFetched } = useQuery({
    queryKey: ["bookings", organizationId, today, today, "today"],
    queryFn: () => listBookings({ from: today, to: today }),
    enabled: Boolean(organizationId) && enabled,
    refetchOnMount: "always",
    refetchInterval: 60_000,
    retry: false
  });
  const serverZone = data?.data.timezone;
  useEffect(() => {
    if (serverZone && serverZone !== zone) setZone(serverZone);
  }, [serverZone, zone]);

  const forms = useMemo(() => data?.data.forms || [], [data]);
  const bookings = useMemo(() => data?.data.bookings || [], [data]);
  const status = (error as AxiosError | null)?.response?.status;
  return {
    forms,
    bookings,
    zone,
    today,
    isLoading: isLoading && enabled,
    isError,
    /** An answer (or an error) has come back. */
    isSettled: isFetched || isError,
    // Basic plan (403) or a backend without bookings (404): nothing to show.
    isUnavailable: status === 403 || status === 404
  };
}
