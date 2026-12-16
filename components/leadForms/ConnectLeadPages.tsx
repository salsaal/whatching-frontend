import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import {
  connectLeadForms,
  connectLeadPages
} from "@/client-api/functions/leadForms";
import type {
  LeadPageChoice,
  LeadPageResult
} from "@/client-api/types/leadForms.type";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@/components/ui/dialog";
import { useLeadFormsOverview } from "@/hooks/useLeadFormsAccess";
import { dripErrorMessage } from "@/lib/drips";
import { pageChoiceProblem, pageResultsText } from "@/lib/leadForms";
import { cn } from "@/lib/utils";

const errorText = (error: unknown) =>
  dripErrorMessage(error, "That didn't work. Please try again.");

/**
 * Connect (and connect again): Facebook's login popup, then, when there's
 * a choice, the Pages to connect. The Meta Ads page loads Facebook's script.
 */
export function useConnectLeadPages() {
  const queryClient = useQueryClient();
  const [choices, setChoices] = useState<LeadPageChoice[] | null>(null);
  const [isOpeningFacebook, setIsOpeningFacebook] = useState(false);
  // The server's login setup (live), else the app's (dev).
  const { loginId } = useLeadFormsOverview();

  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: ["lead-forms"] });

  const { mutate: sendToken, isPending: isSendingToken } = useMutation({
    mutationFn: connectLeadForms,
    meta: { showToast: false },
    onSuccess: ({ data }) => {
      if (data.needsChoice) {
        setChoices(data.pages);
        return;
      }
      toast.success("Your Facebook Page is connected.");
      refresh();
    },
    onError: (error) => toast.error(errorText(error))
  });

  const connect = () => {
    const configId = loginId;
    if (!window.FB || !configId) {
      toast.error("Facebook isn't ready yet. Try again in a moment.");
      return;
    }
    setIsOpeningFacebook(true);
    window.FB.login(
      (response) => {
        setIsOpeningFacebook(false);
        // A user-token login (Facebook Login for Business): the popup
        // answers with the person's token, which the server checks.
        const accessToken = (
          response as { authResponse?: { accessToken?: string } }
        ).authResponse?.accessToken?.trim();
        // Closed without finishing: nothing to say.
        if (accessToken) sendToken(accessToken);
      },
      { config_id: configId }
    );
  };

  return {
    connect,
    isConnecting: isOpeningFacebook || isSendingToken,
    choices,
    closeChoices: () => setChoices(null),
    onConnected: refresh
  };
}

/** Which Pages to connect, after the Facebook login. */
export function ChooseLeadPagesDialog({
  pages,
  onClose,
  onConnected
}: {
  pages: LeadPageChoice[] | null;
  onClose: () => void;
  onConnected: () => void;
}) {
  const [picked, setPicked] = useState<string[]>([]);
  const [results, setResults] = useState<LeadPageResult[] | null>(null);
  const open = Boolean(pages);

  const { mutate: save, isPending } = useMutation({
    mutationFn: () => connectLeadPages(picked),
    meta: { showToast: false },
    onSuccess: ({ data }) => {
      onConnected();
      const failed = data.results.filter((result) => !result.connected);
      if (!failed.length) {
        const count = data.results.length;
        toast.success(
          count === 1
            ? "Your Facebook Page is connected."
            : `${count} Facebook Pages are connected.`
        );
        close();
        return;
      }
      setResults(data.results);
    },
    onError: (error) => toast.error(errorText(error))
  });

  const close = () => {
    setPicked([]);
    setResults(null);
    onClose();
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && close()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {results ? pageResultsText(results).title : "Choose your Pages"}
          </DialogTitle>
          <DialogDescription>
            {results
              ? pageResultsText(results).description
              : "Leads from the Pages you choose become contacts here."}
          </DialogDescription>
        </DialogHeader>

        {results ? (
          <ul className="divide-y rounded-lg border text-sm">
            {results.map((result) => (
              <li key={result.pageId} className="px-3 py-2.5">
                <p className="font-medium">{result.name}</p>
                <p
                  className={cn(
                    "text-xs",
                    result.connected
                      ? "text-muted-foreground"
                      : "text-destructive"
                  )}
                >
                  {result.connected
                    ? "Connected"
                    : result.reasonText || "Couldn't be connected."}
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <ul className="max-h-80 divide-y overflow-y-auto rounded-lg border text-sm">
            {(pages || []).map((page) => {
              const problem = pageChoiceProblem(page);
              const checked = picked.includes(page.pageId);
              return (
                <li key={page.pageId}>
                  <label
                    className={cn(
                      "flex items-start gap-3 px-3 py-2.5",
                      problem
                        ? "cursor-not-allowed opacity-60"
                        : "cursor-pointer hover:bg-muted/40"
                    )}
                  >
                    <Checkbox
                      checked={checked || page.connected}
                      disabled={Boolean(problem)}
                      onCheckedChange={(value) =>
                        setPicked((current) =>
                          value === true
                            ? [...current, page.pageId]
                            : current.filter((id) => id !== page.pageId)
                        )
                      }
                      className="mt-0.5"
                    />
                    <span className="min-w-0">
                      <span className="block font-medium">{page.name}</span>
                      {problem && (
                        <span className="block text-xs text-muted-foreground">
                          {problem}
                        </span>
                      )}
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        )}

        <DialogFooter>
          {results ? (
            <Button onClick={close}>Done</Button>
          ) : (
            <>
              <Button variant="ghost" onClick={close} disabled={isPending}>
                Cancel
              </Button>
              <Button
                onClick={() => save()}
                disabled={!picked.length}
                isLoading={isPending}
              >
                {picked.length > 1
                  ? `Connect ${picked.length} Pages`
                  : "Connect"}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
