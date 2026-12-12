import { useRouter } from "next/router";
import { useCallback, useState } from "react";

import { logoutUser } from "@/client-api/functions/auth";
import { useAuthStore } from "@/stores/authStore";
import { useOrganizationStore } from "@/stores/organizationStore";

export function useLogout() {
  const router = useRouter();
  const clearAuth = useAuthStore((state) => state.logout);
  const clearOrganizations = useOrganizationStore(
    (state) => state.clearOrganizations
  );
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  /** `next`: where to go after signing in again (e.g. back to an invite). */
  const logout = useCallback(
    async (next?: string) => {
      setIsLoggingOut(true);
      try {
        // Best effort: a network failure here must never trap the user in a
        // logged-in UI, so local state is cleared regardless.
        await logoutUser();
      } catch {
        // Ignore -- the refresh token simply expires on its own schedule.
      } finally {
        clearAuth();
        clearOrganizations();
        setIsLoggingOut(false);
        router.push(
          next ? { pathname: "/auth/login", query: { next } } : "/auth/login"
        );
      }
    },
    [clearAuth, clearOrganizations, router]
  );

  return { logout, isLoggingOut };
}
