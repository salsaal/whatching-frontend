import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Loader2,
  ShoppingCart
} from "lucide-react";
import { useMemo, useState } from "react";

import { createCartTemplate } from "@/client-api/functions/stores";
import type {
  CreateCartTemplateResponse,
  ReadyMadeCartTemplate,
  StoreCartReminderStep,
  StoreConnection,
  StoreTemplateChoice,
  StoreTemplateVariable
} from "@/client-api/types/stores.type";
import { useStoreApi } from "@/components/store/StoreApiContext";
import { StoreMessageCard } from "@/components/store/StoreOrderMessagesTab";
import { StoreTemplateEditor } from "@/components/store/StoreTemplateEditor";
import {
  StorePluginInstallCard,
  StorePluginLinkedCard,
  usePluginCode
} from "@/components/store/StorePluginCard";
import { STORE_TEMPLATE_LANGUAGES } from "@/components/store/storeTemplateText";
import { useStoreSettings } from "@/components/store/useStoreSettings";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { useLeaveWarning } from "@/hooks/useLeaveWarning";
import { formatLanguage } from "@/lib/displayFormat";
import { storeErrorMessage } from "@/lib/store";
import { storePreviewValues } from "@/lib/storePage";
import {
  type DelayDraft,
  type DelayUnit,
  cartDelaysProblem,
  CART_RULES_TEXT,
  cartReminderSteps,
  cartReminderVariables,
  cartTemplateNote,
  delayDraftFromMinutes,
  delayDraftMinutes,
  SHOPIFY_CART_REMINDERS_TEXT
} from "@/lib/storeCarts";

export const CART_CONSENT_TEXT =
  "My store collects customers’ consent to receive WhatsApp marketing messages, such as cart reminders.";

/** First switch-on: the merchant confirms their store collects consent. */
function ConsentDialog({
  open,
  onOpenChange,
  onConfirm
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Resolves to the API's reason when it's refused. */
  onConfirm: () => Promise<string | null>;
}) {
  const [checked, setChecked] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const close = (next: boolean) => {
    if (!next) {
      setChecked(false);
      setError(null);
    }
    onOpenChange(next);
  };

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Turn on cart reminders</DialogTitle>
          <DialogDescription className="sr-only">
            Confirm your store collects consent for marketing messages.
          </DialogDescription>
        </DialogHeader>
        <label className="flex cursor-pointer items-start gap-2 text-sm">
          <Checkbox
            className="mt-0.5"
            checked={checked}
            onCheckedChange={(value) => setChecked(value === true)}
          />
          {CART_CONSENT_TEXT}
        </label>
        {error && (
          <p className="text-sm text-destructive" role="alert">
            {error}
          </p>
        )}
        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => close(false)}
            disabled={isSaving}
          >
            Cancel
          </Button>
          <Button
            disabled={!checked || isSaving}
            onClick={async () => {
              setIsSaving(true);
              const problem = await onConfirm();
              setIsSaving(false);
              if (problem) setError(problem);
              else close(false);
            }}
          >
            {isSaving && <Loader2 className="size-4 animate-spin" />}
            Turn on
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const createdText = (result: CreateCartTemplateResponse["data"]) => {
  const approved = String(result.status || "").toUpperCase() === "APPROVED";
  const start =
    result.outcome === "already_existed"
      ? "It was already in your account, and your reminders now use it."
      : "Created, and your reminders now use it.";
  return approved
    ? start
    : `${start} Waiting for WhatsApp to approve it, which usually takes a few minutes.`;
};

/** "Create ready-made reminder template": language, text, then the result. */
function CartTemplateDialog({
  open,
  onOpenChange,
  connectionId,
  readyMade,
  variables,
  storeName,
  currency
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  connectionId: string;
  readyMade: ReadyMadeCartTemplate;
  variables: StoreTemplateVariable[];
  storeName: string;
  currency?: string;
}) {
  const queryClient = useQueryClient();
  const api = useStoreApi();
  const [language, setLanguage] = useState("en");
  const [text, setText] = useState(readyMade.body);
  const [result, setResult] = useState<
    CreateCartTemplateResponse["data"] | null
  >(null);
  const [error, setError] = useState("");

  const { mutate: create, isPending } = useMutation({
    mutationFn: createCartTemplate,
    meta: { showToast: false },
    onSuccess: (response) => {
      setResult(response.data);
      // The backend put the template on the reminders that had none.
      queryClient.invalidateQueries({ queryKey: api.storeKey });
      if (api.templatesKey) {
        queryClient.invalidateQueries({ queryKey: api.templatesKey });
      }
    },
    onError: (createError) =>
      setError(
        storeErrorMessage(
          createError,
          "The template couldn't be created. Please try again."
        )
      )
  });

  const close = () => {
    onOpenChange(false);
    setResult(null);
    setError("");
    setText(readyMade.body);
    setLanguage("en");
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && close()}>
      <DialogContent className="flex max-h-[92vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-3xl">
        <DialogHeader className="border-b bg-white px-5 py-4 text-left sm:px-6">
          <DialogTitle className="font-heading text-lg">
            Create ready-made reminder template
          </DialogTitle>
          <DialogDescription>
            We&apos;ll add this cart reminder template to your WhatsApp account
            and use it for your reminders.
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto bg-muted/30 px-5 py-5 sm:px-6">
          {result ? (
            <p className="flex gap-3 rounded-lg border bg-white p-4 text-sm">
              <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-primary" />
              {createdText(result)}
            </p>
          ) : (
            <>
              <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-3">
                <Label htmlFor="cart-template-language" className="shrink-0">
                  Language
                </Label>
                <Select value={language} onValueChange={setLanguage}>
                  <SelectTrigger
                    id="cart-template-language"
                    className="w-full bg-white sm:w-56"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {STORE_TEMPLATE_LANGUAGES.map((code) => (
                      <SelectItem key={code} value={code}>
                        {formatLanguage(code)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">
                  Write the message in this language.
                </p>
              </div>
              <div className="rounded-lg border bg-white p-4">
                <StoreTemplateEditor
                  id="cart-template-text"
                  label="Cart reminder message"
                  value={text}
                  onChange={setText}
                  variables={variables}
                  previewValues={storePreviewValues(
                    "cart_reminder",
                    variables,
                    {
                      storeName,
                      currency
                    }
                  )}
                  buttons={[
                    {
                      type: "URL",
                      text: readyMade.linkButton,
                      url: "https://example.com/{{1}}"
                    },
                    ...(readyMade.stopButton
                      ? [
                          {
                            type: "QUICK_REPLY" as const,
                            text: readyMade.stopButton
                          }
                        ]
                      : [])
                  ]}
                />
                <p className="mt-3 text-xs text-muted-foreground">
                  The &ldquo;{readyMade.linkButton}&rdquo; button brings the
                  shopper back to their cart.
                  {readyMade.stopButton &&
                    ` “${readyMade.stopButton}” stops offers to that shopper.`}
                </p>
              </div>
              {error && (
                <p className="text-sm text-destructive" role="alert">
                  {error}
                </p>
              )}
            </>
          )}
        </div>

        <div className="flex flex-col-reverse gap-3 border-t bg-white px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p className="text-xs text-muted-foreground">
            {result
              ? ""
              : "WhatsApp reviews it before it can be sent, usually within a few minutes."}
          </p>
          <div className="flex flex-col-reverse gap-2 sm:flex-row">
            {result ? (
              <Button onClick={close}>Done</Button>
            ) : (
              <>
                <Button variant="outline" onClick={close} disabled={isPending}>
                  Cancel
                </Button>
                <Button
                  disabled={isPending || text.trim().length < 10}
                  onClick={() => {
                    setError("");
                    const body = text.trim();
                    create({
                      connectionId,
                      payload: {
                        language,
                        ...(body !== readyMade.body ? { body } : {})
                      }
                    });
                  }}
                >
                  {isPending && <Loader2 className="size-4 animate-spin" />}
                  Create template
                </Button>
              </>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

type StepDraft = {
  enabled: boolean;
  delay: DelayDraft;
  templateName: string | null;
  templateLanguage: string | null;
};

const toDraft = (step: StoreCartReminderStep): StepDraft => ({
  enabled: step.enabled !== false,
  delay: delayDraftFromMinutes(step.delayMinutes),
  templateName: step.templateName || null,
  templateLanguage: step.templateName ? step.templateLanguage || null : null
});

type TemplateLists = {
  options: StoreTemplateChoice[];
  allTemplates: StoreTemplateChoice[];
};

/**
 * The three reminders as cards, edited together and saved with one button
 * (the delays depend on each other). Mounted afresh whenever the saved
 * reminders change. Leaving the page with changes asks first.
 */
function ReminderSteps({
  connectionId,
  steps,
  templates,
  templatesLoaded,
  preview,
  canManage
}: {
  connectionId: string;
  steps: StoreCartReminderStep[];
  templates: TemplateLists;
  templatesLoaded: boolean;
  preview: Record<string, string>;
  canManage: boolean;
}) {
  const { save } = useStoreSettings(connectionId);
  const initial = useMemo(() => steps.map(toDraft), [steps]);
  const [drafts, setDrafts] = useState<StepDraft[]>(initial);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const problem = cartDelaysProblem(drafts.map((draft) => draft.delay));
  const isDirty = JSON.stringify(drafts) !== JSON.stringify(initial);
  const disabled = !canManage || isSaving;
  useLeaveWarning(isDirty);

  const update = (index: number, change: Partial<StepDraft>) => {
    setSaveError(null);
    setDrafts((current) =>
      current.map((draft, at) =>
        at === index ? { ...draft, ...change } : draft
      )
    );
  };

  const submit = async () => {
    setIsSaving(true);
    const refused = await save({
      cartReminders: {
        steps: drafts.map((draft) => ({
          enabled: draft.enabled,
          delayMinutes: delayDraftMinutes(draft.delay) as number,
          templateName: draft.templateName,
          templateLanguage: draft.templateName ? draft.templateLanguage : null
        }))
      }
    });
    setIsSaving(false);
    setSaveError(refused);
  };

  return (
    <div className="space-y-4">
      {drafts.map((draft, index) => {
        const label = `Reminder ${index + 1}`;
        return (
          <StoreMessageCard
            key={label}
            id={`cart-template-${index}`}
            icon={ShoppingCart}
            title={label}
            enabled={draft.enabled}
            switchLabel={`Send ${label.toLowerCase()}`}
            onToggle={(checked) => update(index, { enabled: checked })}
            extra={
              <div className="space-y-1.5">
                <Label htmlFor={`cart-delay-${index}`} className="text-sm">
                  Send after the shopper leaves
                </Label>
                <div className="flex gap-2">
                  <Input
                    id={`cart-delay-${index}`}
                    type="number"
                    inputMode="decimal"
                    min={1}
                    className="min-h-11 w-24 bg-white sm:min-h-9"
                    value={draft.delay.value}
                    disabled={disabled}
                    aria-invalid={problem?.index === index}
                    onChange={(event) =>
                      update(index, {
                        delay: { ...draft.delay, value: event.target.value }
                      })
                    }
                  />
                  <Select
                    value={draft.delay.unit}
                    disabled={disabled}
                    onValueChange={(unit) =>
                      update(index, {
                        delay: { ...draft.delay, unit: unit as DelayUnit }
                      })
                    }
                  >
                    <SelectTrigger
                      className="min-h-11 w-28 bg-white sm:min-h-9"
                      aria-label={`${label} unit`}
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="minutes">minutes</SelectItem>
                      <SelectItem value="hours">hours</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            }
            templateName={draft.templateName}
            templateLanguage={draft.templateLanguage}
            templates={templates}
            templatesLoaded={templatesLoaded}
            onTemplateChange={(choice) =>
              update(index, {
                templateName: choice?.name || null,
                templateLanguage: choice?.language || null
              })
            }
            preview={preview}
            error={problem?.index === index ? problem.message : null}
            disabled={disabled}
          />
        );
      })}
      {canManage && (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-end">
          {saveError ? (
            <p className="text-sm text-destructive sm:mr-auto" role="alert">
              {saveError}
            </p>
          ) : (
            isDirty && (
              <p className="text-sm font-medium text-amber-700 sm:mr-auto">
                You have unsaved changes
              </p>
            )
          )}
          {isDirty && (
            <Button
              variant="outline"
              className="min-h-11 sm:min-h-9"
              disabled={isSaving}
              onClick={() => {
                setDrafts(initial);
                setSaveError(null);
              }}
            >
              Discard
            </Button>
          )}
          <Button
            className="min-h-11 sm:min-h-9"
            disabled={!isDirty || Boolean(problem) || isSaving}
            onClick={submit}
          >
            {isSaving && <Loader2 className="size-4 animate-spin" />}
            Save reminders
          </Button>
        </div>
      )}
    </div>
  );
}

/**
 * The Cart reminders tab. WooCommerce: install and link the plugin, or, once
 * linked, the switch, up to three reminders and their templates. Shopify has
 * no plugin: a line on how it works, then the switch and reminders.
 */
export function StoreCartRemindersTab({
  connection,
  readyMadeCartTemplate,
  variables: variablesFromApi,
  templates,
  templatesLoaded,
  currency,
  canManage,
  usesPlugin = true
}: {
  connection: StoreConnection;
  readyMadeCartTemplate?: ReadyMadeCartTemplate;
  variables?: StoreTemplateVariable[];
  templates: TemplateLists;
  templatesLoaded: boolean;
  currency?: string;
  canManage: boolean;
  /** WooCommerce's WordPress plugin; false for Shopify, which needs none. */
  usesPlugin?: boolean;
}) {
  const { save } = useStoreSettings(connection.id);
  const plugin = connection.plugin || { connected: false };
  // Lives here so a code outlasts the switch from "not linked" to "linked".
  const flow = usePluginCode(connection.id, plugin);
  const settings = connection.settings?.cartReminders;
  const enabled = settings?.enabled === true;
  const steps = useMemo(
    () => cartReminderSteps(settings?.steps),
    [settings?.steps]
  );
  const [isConsentOpen, setIsConsentOpen] = useState(false);
  const [isTemplateOpen, setIsTemplateOpen] = useState(false);
  const [switchError, setSwitchError] = useState<string | null>(null);
  const [isSwitching, setIsSwitching] = useState(false);
  const variables = cartReminderVariables(variablesFromApi);
  const noTemplates = steps.every((step) => !step.templateName);
  const templateNote = cartTemplateNote(steps, templates.allTemplates);
  const preview = storePreviewValues("cart_reminder", variables, {
    storeName: connection.storeName,
    currency
  });

  if (usesPlugin && !plugin.connected) {
    return (
      <StorePluginInstallCard
        flow={flow}
        canManage={canManage}
        unlinkedNote={plugin.unlinkedNote}
      />
    );
  }

  const turn = async (checked: boolean) => {
    if (checked && !settings?.consentConfirmedAt) {
      setIsConsentOpen(true);
      return;
    }
    setIsSwitching(true);
    setSwitchError(await save({ cartReminders: { enabled: checked } }));
    setIsSwitching(false);
  };

  const reminderSwitch = (
    <div className="shrink-0 sm:max-w-56 sm:text-right">
      <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-medium sm:min-h-0 sm:justify-end">
        Cart reminders on
        <Switch
          checked={enabled}
          disabled={!canManage || isSwitching}
          aria-label="Send cart reminders"
          onCheckedChange={turn}
        />
      </label>
      <p className="mt-1 text-xs text-muted-foreground">
        Shopper details are collected only once WhatsApp approves your reminder
        message.
      </p>
    </div>
  );

  return (
    <div className="space-y-4">
      {usesPlugin ? (
        <StorePluginLinkedCard
          connection={connection}
          flow={flow}
          canManage={canManage}
          reminderSwitch={reminderSwitch}
        />
      ) : (
        // No plugin card: the switch on its own row, its note at full width.
        <label className="flex cursor-pointer items-start gap-3 rounded-md border p-4">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
            <ShoppingCart className="size-4" />
          </div>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-medium">Cart reminders on</span>
            <span className="mt-0.5 block text-sm text-muted-foreground">
              Shopper details are collected only once WhatsApp approves your
              reminder message.
            </span>
          </span>
          <Switch
            checked={enabled}
            disabled={!canManage || isSwitching}
            aria-label="Send cart reminders"
            onCheckedChange={turn}
            className="mt-1"
          />
        </label>
      )}
      {switchError && (
        <p className="text-sm text-destructive" role="alert">
          {switchError}
        </p>
      )}

      <p className="text-sm text-muted-foreground">
        Shoppers who type their phone number at checkout and leave without
        ordering get up to 3 WhatsApp reminders, each with a button that brings
        back their cart. Reminders stop when they order, reply, or opt out. Cart
        reminders are marketing messages: Meta, which runs WhatsApp, charges its
        own marketing rate for each one delivered. Meta bills it to your
        WhatsApp Business account; Whatching doesn&apos;t charge or collect it.
        {!usesPlugin && ` ${SHOPIFY_CART_REMINDERS_TEXT}`}
      </p>
      <p className="text-sm text-muted-foreground">{CART_RULES_TEXT}</p>

      {usesPlugin && plugin.phoneFieldNote && (
        <div className="flex flex-col gap-3 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 sm:flex-row sm:items-center sm:justify-between">
          <p className="flex gap-2">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" />
            {plugin.phoneFieldNote}
          </p>
          {plugin.settingsUrl && (
            <Button
              asChild
              variant="outline"
              size="sm"
              className="shrink-0 bg-white"
            >
              <a href={plugin.settingsUrl} target="_blank" rel="noreferrer">
                Open WordPress
                <ExternalLink className="size-4" />
              </a>
            </Button>
          )}
        </div>
      )}

      {canManage && noTemplates && readyMadeCartTemplate && (
        <Button
          variant="outline"
          className="min-h-11 sm:min-h-9"
          onClick={() => setIsTemplateOpen(true)}
        >
          Create ready-made reminder template
        </Button>
      )}
      {templateNote && <p className="text-sm text-amber-800">{templateNote}</p>}

      <ReminderSteps
        key={JSON.stringify(steps)}
        connectionId={connection.id}
        steps={steps}
        templates={templates}
        templatesLoaded={templatesLoaded}
        preview={preview}
        canManage={canManage}
      />

      <ConsentDialog
        open={isConsentOpen}
        onOpenChange={setIsConsentOpen}
        onConfirm={() =>
          save({ cartReminders: { enabled: true, consentConfirmed: true } })
        }
      />
      {readyMadeCartTemplate && (
        <CartTemplateDialog
          open={isTemplateOpen}
          onOpenChange={setIsTemplateOpen}
          connectionId={connection.id}
          readyMade={readyMadeCartTemplate}
          variables={variables}
          storeName={connection.storeName}
          currency={currency}
        />
      )}
    </div>
  );
}
