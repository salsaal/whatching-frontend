import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import {
  enableTemplateInsights,
  getTemplateInsightsStatus
} from "@/client-api/functions/analytics";
import { getWhatsAppPhoneNumbers } from "@/client-api/functions/organizations";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger
} from "@/components/ui/alert-dialog";
import { Checkbox } from "@/components/ui/checkbox";
import { useOrganizationStore } from "@/stores/organizationStore";

/**
 * Owners and admins, under the template results: the one-time, permanent
 * Meta opt-in that adds link clicks. Hidden once it's on, and for numbers
 * linked to the WhatsApp Business app, where Meta always refuses it.
 */
export function TemplateInsightsPrompt() {
  const orgId = useOrganizationStore((state) => state.activeOrganization?._id);
  const queryClient = useQueryClient();
  const [acknowledged, setAcknowledged] = useState(false);

  const { data: statusData } = useQuery({
    queryKey: ["template-insights-status"],
    queryFn: () => getTemplateInsightsStatus()
  });
  const { data: numbersData } = useQuery({
    queryKey: ["whatsapp-phone-numbers", orgId],
    queryFn: getWhatsAppPhoneNumbers,
    enabled: Boolean(orgId)
  });
  const { mutate: enable, isPending } = useMutation({
    mutationFn: () => enableTemplateInsights(),
    meta: { showToast: false },
    onSuccess: () => {
      setAcknowledged(false);
      queryClient.invalidateQueries({ queryKey: ["template-insights-status"] });
    }
  });

  // Meta only offers template insights to fully Business-verified accounts.
  // A number linked to the WhatsApp Business app puts the account on the
  // small-business tier, and Meta permanently refuses the opt-in there.
  const hasBusinessAppNumber = (numbersData?.data.phoneNumbers || []).some(
    (number) => number.coexistenceEnabled
  );
  // Wait for the numbers too, so the line doesn't flash for app-linked ones.
  if (!numbersData || hasBusinessAppNumber) return null;
  if (statusData?.data.templateInsightsEnabled !== false) return null;

  return (
    <div className="mt-4 border-t pt-3 text-sm text-muted-foreground">
      Want link clicks per template?{" "}
      <AlertDialog onOpenChange={(open) => !open && setAcknowledged(false)}>
        <AlertDialogTrigger asChild>
          <button
            type="button"
            className="font-medium text-primary hover:underline"
          >
            Turn on click tracking
          </button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Turn on click tracking?</AlertDialogTitle>
            <AlertDialogDescription>
              This turns on Meta&apos;s template insights. It is a{" "}
              <strong>permanent, one-time opt-in on Meta&apos;s side</strong> —
              there is no API to disable it once enabled. Meta will collect and
              anonymize chat data for link tracking on this WhatsApp Business
              Account.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <label className="flex items-start gap-2 rounded-sm bg-muted/60 p-3 text-sm">
            <Checkbox
              checked={acknowledged}
              onCheckedChange={(checked) => setAcknowledged(Boolean(checked))}
            />
            I understand this cannot be undone.
          </label>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={!acknowledged || isPending}
              onClick={() => enable()}
            >
              Turn on permanently
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
