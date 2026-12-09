import { AlertTriangle } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import {
  CONTACT_LIMIT_STOPPED_TEXT,
  isContactLimitStopped,
  MAKE_ROOM_HREF
} from "@/lib/contactLimit";
import { useOrganizationStore } from "@/stores/organizationStore";

/** Over the contact limit for more than 7 days: new sends are stopped. */
export const useContactLimitStopped = () =>
  useOrganizationStore((state) =>
    isContactLimitStopped(state.activeOrganization?.contactLimitStatus)
  );

/**
 * The contact limit's line above Send, Start or Add, with Make room: the
 * server's own sentence when it refused, else the stopped line.
 */
export function ContactLimitNotice({ message }: { message?: string | null }) {
  return (
    <div
      role="alert"
      className="flex flex-col gap-2 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-900 sm:flex-row sm:items-start"
    >
      <AlertTriangle className="mt-0.5 hidden size-4 shrink-0 sm:block" />
      <p className="flex-1">{message || CONTACT_LIMIT_STOPPED_TEXT}</p>
      <Button asChild size="sm" variant="outline" className="shrink-0">
        <Link href={MAKE_ROOM_HREF}>Make room</Link>
      </Button>
    </div>
  );
}
