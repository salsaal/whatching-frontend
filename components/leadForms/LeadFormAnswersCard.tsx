import { useQuery } from "@tanstack/react-query";

import { getContactLeads } from "@/client-api/functions/leadForms";
import { CardRow, ContactCard } from "@/components/contacts/ContactCard";
import { LeadAnswers } from "@/components/leadForms/LeadsList";
import { useCurrentMembership } from "@/hooks/useCurrentMembership";
import { formatDateTime, formatWhen } from "@/lib/displayFormat";
import { useLeadFormsAvailable } from "@/hooks/useLeadFormsAccess";

/**
 * "Lead form answers" in the contact panels (inbox and Contacts): the
 * forms this person filled, newest first. Hidden when there are none, and
 * when lead forms aren't available to this workspace.
 */
export function LeadFormAnswersCard({
  subscriberId
}: {
  subscriberId: string;
}) {
  const { can } = useCurrentMembership();
  const { available } = useLeadFormsAvailable();
  const enabled = available && Boolean(subscriberId) && can("contacts:view");
  const { data } = useQuery({
    queryKey: ["lead-forms", "contact", subscriberId],
    queryFn: () => getContactLeads(subscriberId),
    enabled,
    retry: false,
    meta: { showToast: false }
  });
  const leads = data?.data.leads || [];
  if (!enabled || !leads.length) return null;
  return (
    <ContactCard title="Lead form answers" rows>
      {leads.map((lead) => (
        <CardRow key={lead.id}>
          <p className="flex items-baseline justify-between gap-2 text-sm">
            <span className="min-w-0 truncate font-medium">
              {lead.formName || "Lead form"}
            </span>
            <span
              className="shrink-0 text-xs text-muted-foreground"
              title={formatDateTime(lead.createdAt)}
            >
              {formatWhen(lead.createdAt)}
            </span>
          </p>
          {lead.adName && (
            <p className="truncate text-xs text-muted-foreground">
              From {lead.adName}
            </p>
          )}
          {lead.answers.length > 0 && (
            <LeadAnswers
              lead={lead}
              className="mt-2 grid-cols-1 sm:grid-cols-1"
            />
          )}
          {lead.messagingText && (
            <p className="mt-1.5 text-xs text-muted-foreground">
              {lead.messagingText}
            </p>
          )}
        </CardRow>
      ))}
    </ContactCard>
  );
}
