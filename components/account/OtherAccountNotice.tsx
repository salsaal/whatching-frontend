import { useRouter } from "next/router";

import { Button } from "@/components/ui/button";
import { useLogout } from "@/hooks/useLogout";

/**
 * A link from the Shopify app names a workspace this account isn't in:
 * nothing opens there (no WhatsApp on the wrong workspace). Sign out, then
 * sign in again and come back to the same link.
 */
export function OtherAccountNotice() {
  const router = useRouter();
  const { logout, isLoggingOut } = useLogout();

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#f7faf8] px-4">
      <section className="w-full max-w-md rounded-lg border bg-white p-6 text-center shadow-xs">
        <h1 className="font-heading text-xl font-semibold">
          A different Whatching account
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          This store uses a different Whatching account. Sign out, then sign in
          with the account you use in Shopify.
        </p>
        <Button
          className="mt-5"
          isLoading={isLoggingOut}
          onClick={() => logout(router.asPath)}
        >
          Sign out
        </Button>
      </section>
    </div>
  );
}
