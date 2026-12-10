import { useQuery } from "@tanstack/react-query";

import { listForms } from "@/client-api/functions/forms";
import type { WhatsAppForm } from "@/client-api/types/forms.type";
import type { TemplateButton } from "@/client-api/types/templates.type";
import type { FormButtonChoices } from "@/components/templates/editor/ButtonsEditor";
import { useWhatsAppNumberContext } from "@/components/whatsapp/WhatsAppNumberSwitcher";
import { useCurrentMembership } from "@/hooks/useCurrentMembership";
import { isReadyOn } from "@/lib/forms";
import { useOrganizationStore } from "@/stores/organizationStore";

/** The form a "Fill in a form" button opens: by formId, or Meta's flow_id. */
export const formForButton = (
  forms: WhatsAppForm[],
  button: Pick<TemplateButton, "type" | "formId" | "flow_id">
) => {
  if (button.type !== "FLOW") return undefined;
  if (button.formId) return forms.find((form) => form.id === button.formId);
  if (button.flow_id === undefined || button.flow_id === null) return undefined;
  const metaId = String(button.flow_id);
  return forms.find((form) => (form.metaFlowIds || []).includes(metaId));
};

/**
 * Forms for a template's "Fill in a form" button: the published ones ready
 * on the template's number (`account`, or the workspace's number when it
 * has one account), and each button's form by name for the preview.
 */
export function useFormButtonChoices(
  account?: { wabaId?: string; displayPhoneNumber?: string } | null
) {
  const organizationId = useOrganizationStore(
    (state) => state.activeOrganization?._id
  );
  const { can } = useCurrentMembership();
  const { effectiveNumber } = useWhatsAppNumberContext();
  const number = account || effectiveNumber;
  const { data } = useQuery({
    queryKey: ["forms", organizationId],
    queryFn: () => listForms(),
    enabled: Boolean(organizationId) && can("templates:view"),
    staleTime: 60_000
  });
  const forms = data?.data.forms || [];

  const choices: FormButtonChoices = {
    enabled: Boolean(data?.data.enabledForPlan),
    forms: forms
      .filter((form) => isReadyOn(form, account?.wabaId))
      .map((form) => ({ id: form.id, name: form.name })),
    numberLabel: number?.displayPhoneNumber,
    formIdFor: (button) => formForButton(forms, button)?.id
  };
  return {
    choices,
    formNameFor: (button: TemplateButton) =>
      formForButton(forms, button)?.name ?? null
  };
}
