import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";

import { useRealtimeSocket } from "@/components/app/RealtimeProvider";

const WAIT_MS = 1000;

/**
 * Keeps bookings fresh while the app is open: the server says
 * "booking.changed" when one is made, changed or cancelled (from WhatsApp,
 * a reminder or the team), and every bookings list here refetches about a
 * second later (several changes at once refetch once). After a reconnect
 * it refetches too, as changes may have been missed.
 */
export function useBookingLiveUpdates() {
  const socket = useRealtimeSocket();
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!socket) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const refresh = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        timer = null;
        queryClient.invalidateQueries({ queryKey: ["bookings"] });
      }, WAIT_MS);
    };
    socket.on("booking.changed", refresh);
    socket.io.on("reconnect", refresh);
    return () => {
      if (timer) clearTimeout(timer);
      socket.off("booking.changed", refresh);
      socket.io.off("reconnect", refresh);
    };
  }, [socket, queryClient]);
}
