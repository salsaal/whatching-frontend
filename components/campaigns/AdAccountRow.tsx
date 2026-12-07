import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AxiosError } from "axios";
import { BadgeCheck, Megaphone, RefreshCw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { refreshCampaigns } from "@/client-api/functions/campaigns";
import AdAccountConnection from "@/components/whatsapp/AdAccountConnection";
import { Button } from "@/components/ui/button";
import { formatRelative } from "@/lib/displayFormat";

// Meta's check takes about a minute; look again then.
const CHECK_WAIT_MS = 60_000;

/**
 * The ad account in one line: connected (with when we last checked Meta,
 * and "Check for new ads"), or why to connect one.
 */
export function AdAccountRow({
  connected,
  accountName,
  lastCheckedAt,
  canManage
}: {
  connected: boolean;
  accountName?: string | null;
  lastCheckedAt?: string | null;
  /** Owners and admins connect accounts and ask Meta for new ads. */
  canManage: boolean;
}) {
  const queryClient = useQueryClient();
  const [isChecking, setIsChecking] = useState(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const { mutate: checkNow, isPending } = useMutation({
    mutationFn: refreshCampaigns,
    meta: { showToast: false },
    onSuccess: (response) => {
      toast.success(
        response.message ||
          "Checking your ads with Meta. New ads appear here in a minute or so."
      );
      setIsChecking(true);
      timers.current.push(
        setTimeout(
          () => queryClient.invalidateQueries({ queryKey: ["campaigns"] }),
          CHECK_WAIT_MS / 2
        ),
        setTimeout(() => {
          queryClient.invalidateQueries({ queryKey: ["campaigns"] });
          setIsChecking(false);
        }, CHECK_WAIT_MS)
      );
    },
    onError: (error: AxiosError<{ message?: string }>) =>
      toast.error(
        error.response?.data?.message ||
          "Couldn't check with Meta right now. Try again in a minute."
      )
  });

  const checked = lastCheckedAt ? formatRelative(lastCheckedAt) : null;

  return (
    <section className="flex flex-col gap-3 rounded-lg bg-white px-4 py-3 text-sm shadow-xs md:flex-row md:items-center md:justify-between">
      {connected ? (
        <p className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          <BadgeCheck className="size-4 shrink-0 text-primary" />
          <span>
            Connected:{" "}
            <span className="font-medium">
              {accountName || "your Meta ad account"}
            </span>
          </span>
          <span className="text-muted-foreground">
            <span className="hidden sm:inline">· </span>
            {isChecking
              ? "Checking with Meta…"
              : checked
                ? `Checked with Meta ${checked === "Just now" ? "just now" : checked}`
                : "Not checked with Meta yet"}
          </span>
        </p>
      ) : (
        <p className="flex min-w-0 items-start gap-2 text-muted-foreground">
          <Megaphone className="mt-0.5 size-4 shrink-0 text-primary" />
          <span>
            Connect your ad account to set replies for new ads before anyone
            messages, and see what each ad cost.
          </span>
        </p>
      )}
      {canManage && (
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {connected && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={isPending || isChecking}
              isLoading={isPending}
              onClick={() => checkNow()}
            >
              {!isPending && <RefreshCw className="size-3.5" />}
              Check for new ads
            </Button>
          )}
          <AdAccountConnection />
        </div>
      )}
    </section>
  );
}
