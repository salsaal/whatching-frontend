import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { toast } from "sonner";

import { getDrip } from "@/client-api/functions/drips";
import { setLeadFormWelcome } from "@/client-api/functions/leadForms";
import { getAllTemplates } from "@/client-api/functions/templates";
import type { LeadForm } from "@/client-api/types/leadForms.type";
import type { MessageTemplate } from "@/client-api/types/templates.type";
import { VariableMappingRows } from "@/components/broadcasts/VariableMappingRows";
import { TemplatePickerList } from "@/components/templates/TemplatePickerList";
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
import { isPaymentBlocked } from "@/components/whatsapp/PaymentBlockedCallout";
import { WhatsAppPreview } from "@/components/whatsapp/WhatsAppPreview";
import {
  isUsableWhatsAppNumber,
  useWhatsAppNumberContext
} from "@/components/whatsapp/WhatsAppNumberSwitcher";
import { humanizeTemplateName } from "@/lib/displayFormat";
import { dripErrorMessage, isDripTemplate } from "@/lib/drips";
import { WELCOME_CONSENT_TEXT, welcomeHelpLine } from "@/lib/leadForms";
import {
  buildBroadcastTemplateComponents,
  getTemplateVariableSlots,
  mappingsForTemplate,
  resolvePreviewValues,
  VariableMapping
} from "@/lib/templateVariables";
import { useOrganizationStore } from "@/stores/organizationStore";

/**
 * Choose or change a lead form's "Welcome message": an approved template
 * and its blanks, as for a drip message. The tick is asked the first time
 * only; the server's error sentences are shown as sent.
 */
export function LeadFormWelcomeDialog({
  form,
  onClose
}: {
  form: LeadForm | null;
  onClose: () => void;
}) {
  return (
    <Dialog open={Boolean(form)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        {form && (
          <WelcomeEditor key={form.formId} form={form} onDone={onClose} />
        )}
      </DialogContent>
    </Dialog>
  );
}

function WelcomeEditor({
  form,
  onDone
}: {
  form: LeadForm;
  onDone: () => void;
}) {
  const queryClient = useQueryClient();
  const orgId = useOrganizationStore((state) => state.activeOrganization?._id);
  const { numbers, effectiveNumber } = useWhatsAppNumberContext();
  const welcome = form.welcome || null;
  const isFirst = !welcome;

  // The number it sends from: the welcome drip's own, else the one in use.
  const { data: drip } = useQuery({
    queryKey: ["drip", welcome?.dripId],
    queryFn: () => getDrip(welcome?.dripId || ""),
    enabled: Boolean(welcome?.dripId)
  });
  const sender = useMemo(() => {
    if (drip?.phoneNumberId)
      return numbers.find(
        (number) => number.phoneNumberId === drip.phoneNumberId
      );
    if (effectiveNumber && !isPaymentBlocked(effectiveNumber))
      return effectiveNumber;
    return numbers.find(
      (number) => isUsableWhatsAppNumber(number) && !isPaymentBlocked(number)
    );
  }, [drip?.phoneNumberId, effectiveNumber, numbers]);

  const { data: templatesData, isLoading: isTemplatesLoading } = useQuery({
    queryKey: ["templates", orgId],
    queryFn: () => getAllTemplates(),
    enabled: Boolean(orgId),
    refetchOnMount: "always"
  });
  const templates = useMemo(
    () =>
      (templatesData?.data.templates || []).filter((template) =>
        isDripTemplate(template, sender?.wabaId)
      ),
    [sender?.wabaId, templatesData?.data.templates]
  );

  const [templateId, setTemplateId] = useState(welcome?.templateId || "");
  const [picking, setPicking] = useState(!welcome?.templateId);
  const [mappings, setMappings] = useState<Record<
    string,
    VariableMapping
  > | null>(null);
  const [consent, setConsent] = useState(false);
  const [showMissing, setShowMissing] = useState(false);
  const [error, setError] = useState("");

  const template = templates.find((item) => item.templateId === templateId);
  const slots = template ? getTemplateVariableSlots(template.components) : [];

  // The saved values, once the saved template is known.
  useEffect(() => {
    if (mappings || !template) return;
    setMappings(
      mappingsForTemplate(
        template.components,
        template.templateId === welcome?.templateId
          ? welcome.components
          : undefined
      )
    );
  }, [mappings, template, welcome]);

  const choose = (picked: MessageTemplate) => {
    setTemplateId(picked.templateId);
    setMappings(
      mappingsForTemplate(
        picked.components,
        picked.templateId === welcome?.templateId
          ? welcome.components
          : undefined
      )
    );
    setPicking(false);
    setShowMissing(false);
    setError("");
  };

  const { mutate: save, isPending } = useMutation({
    mutationFn: (components: Record<string, unknown>[]) =>
      setLeadFormWelcome(form.formId, {
        templateId,
        components,
        ...(isFirst
          ? {
              consentConfirmed: consent,
              ...(sender?.phoneNumberId
                ? { phoneNumberId: sender.phoneNumberId }
                : {})
            }
          : {})
      }),
    meta: { showToast: false },
    onSuccess: () => {
      toast.success(
        isFirst ? "Welcome message is on." : "Welcome message changed."
      );
      queryClient.invalidateQueries({ queryKey: ["lead-forms"] });
      queryClient.invalidateQueries({ queryKey: ["drips"] });
      if (welcome?.dripId)
        queryClient.invalidateQueries({ queryKey: ["drip", welcome.dripId] });
      onDone();
    },
    onError: (failure) =>
      setError(dripErrorMessage(failure, "That didn't work. Please try again."))
  });

  const submit = () => {
    setError("");
    if (!template) {
      setError("Choose a template for the welcome message.");
      return;
    }
    const built = buildBroadcastTemplateComponents(slots, mappings || {});
    if (!built.ok) {
      setShowMissing(true);
      setError("Fill in every blank.");
      return;
    }
    if (isFirst && !consent) {
      setError(
        "Confirm that people who fill this form agreed to get WhatsApp messages from you."
      );
      return;
    }
    save(built.components as Record<string, unknown>[]);
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>Welcome message for {form.name}</DialogTitle>
        <DialogDescription>
          {welcomeHelpLine(welcome?.sendWindow || drip?.sendWindow)}
        </DialogDescription>
      </DialogHeader>

      {picking || !templateId ? (
        <div className="space-y-2">
          <TemplatePickerList
            templates={templates}
            selectedId={templateId}
            isLoading={isTemplatesLoading}
            onSelect={choose}
            emptyText="No approved templates for this number yet."
          />
          <p className="text-xs text-muted-foreground">
            Need a new one?{" "}
            <Link
              href="/templates/create"
              target="_blank"
              className="font-medium text-primary hover:underline"
            >
              Create a template
            </Link>
            . WhatsApp reviews it before it can be used.
          </p>
          {templateId && template && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setPicking(false)}
            >
              Back
            </Button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <p className="min-w-0 text-sm font-medium break-words">
              {humanizeTemplateName(
                template?.name || welcome?.templateName || ""
              )}
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setPicking(true)}
            >
              Change
            </Button>
          </div>
          {template ? (
            <div className="rounded-lg bg-[#efeae2] p-3">
              <WhatsAppPreview
                components={template.components}
                variableValues={resolvePreviewValues(slots, mappings || {})}
              />
            </div>
          ) : (
            !isTemplatesLoading && (
              <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                This template can&apos;t be used any more. Choose another one.
              </p>
            )
          )}
          {template && slots.length > 0 && mappings && (
            <div className="space-y-2">
              <div>
                <p className="text-sm font-medium">Fill in the blanks</p>
                <p className="text-xs text-muted-foreground">
                  Use each person&apos;s details, or type the same text for
                  everyone.
                </p>
              </div>
              <VariableMappingRows
                slots={slots}
                mappings={mappings}
                showMissing={showMissing}
                plainLabels
                onChange={(slotId, mapping) =>
                  setMappings((current) => ({
                    ...(current || {}),
                    [slotId]: mapping
                  }))
                }
              />
            </div>
          )}
        </div>
      )}

      {isFirst && (
        <label className="flex cursor-pointer items-start gap-3 rounded-lg border bg-white p-4 text-sm">
          <Checkbox
            checked={consent}
            onCheckedChange={(value) => setConsent(value === true)}
            className="mt-0.5"
          />
          <span>{WELCOME_CONSENT_TEXT}</span>
        </label>
      )}

      {error && (
        <p
          role="alert"
          className="rounded-md bg-destructive/10 p-3 text-sm text-destructive"
        >
          {error}
        </p>
      )}

      <DialogFooter>
        <Button variant="outline" onClick={onDone} disabled={isPending}>
          Cancel
        </Button>
        <Button
          onClick={submit}
          isLoading={isPending}
          disabled={!templateId || picking}
        >
          Save
        </Button>
      </DialogFooter>
    </>
  );
}
