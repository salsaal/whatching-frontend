import { Banknote, type LucideIcon, Plus, Tag, Trash2 } from "lucide-react";
import { type ReactNode, useState } from "react";

import type {
  StoreConnection,
  StoreCustomStatusRule,
  StoreFeatures,
  StoreFixedMessageKind,
  StoreOrderStatus,
  StoreTemplateChoice,
  StoreTemplateVariable
} from "@/client-api/types/stores.type";
import {
  MAX_SHOPIFY_COD_NAMES,
  StoreCodPaymentMethods
} from "@/components/store/StoreCodPaymentMethods";
import {
  ShippedStatusPicker,
  type StoreTemplateLists,
  cleanRule
} from "@/components/store/storeMessageParts";
import { StorePreview } from "@/components/store/StorePreview";
import { StoreTemplatePicker } from "@/components/store/StoreTemplatePicker";
import { storeMessageIcon } from "@/components/store/storeIcons";
import { useStoreSettings } from "@/components/store/useStoreSettings";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { badgeToneClass } from "@/lib/statusPresentation";
import {
  MAX_CUSTOM_STATUS_RULES,
  STORE_MESSAGE_KINDS,
  unavailableCustomStatuses
} from "@/lib/store";
import {
  customRuleLabel,
  orderMessageWhen,
  paymentMethodLabel,
  storePageFixedTitle,
  storePreviewValues,
  storeTemplatePill
} from "@/lib/storePage";
import { cn } from "@/lib/utils";

type Choice = { name: string; language: string } | null;

/**
 * One message: its switch, when it's sent and its template on the left;
 * what a customer reads on the right. Stacks on a phone.
 */
export function StoreMessageCard({
  id,
  icon: Icon,
  title,
  when,
  enabled,
  switchLabel,
  onToggle,
  extra,
  headerAction,
  templateName,
  templateLanguage,
  templates,
  templatesLoaded,
  onTemplateChange,
  preview,
  error,
  disabled,
  templatesBlocked
}: {
  id: string;
  icon?: LucideIcon;
  title: string;
  when?: string;
  enabled: boolean;
  switchLabel: string;
  onToggle: (checked: boolean) => void;
  extra?: ReactNode;
  headerAction?: ReactNode;
  templateName?: string | null;
  templateLanguage?: string | null;
  templates: StoreTemplateLists;
  templatesLoaded: boolean;
  onTemplateChange: (choice: Choice) => void;
  preview: Record<string, string>;
  error?: string | null;
  disabled: boolean;
  /** Why no template can be chosen yet, e.g. "Connect WhatsApp first". */
  templatesBlocked?: string;
}) {
  const pill = templatesLoaded
    ? storeTemplatePill(templateName, templateLanguage, templates.allTemplates)
    : null;
  // Without a template nothing is sent (the server skips it), so the
  // switch only reads "on" once one is chosen.
  const hasTemplate = Boolean(templateName);
  const isOn = enabled && hasTemplate;
  const template =
    templateName && !pill?.missing
      ? templates.allTemplates.find(
          (entry) =>
            entry.name === templateName && entry.language === templateLanguage
        )
      : undefined;

  return (
    <article className="flex flex-col overflow-hidden rounded-lg border bg-white shadow-xs md:flex-row">
      <div className="flex min-w-0 flex-1 flex-col gap-3 p-4 sm:p-5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            {Icon && (
              <span
                className={cn(
                  "flex size-9 shrink-0 items-center justify-center rounded-lg",
                  isOn
                    ? "bg-primary/10 text-primary"
                    : "bg-muted text-muted-foreground"
                )}
                aria-hidden="true"
              >
                <Icon className="size-4" />
              </span>
            )}
            <h3 className="font-heading text-base font-semibold">{title}</h3>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {headerAction}
            <Switch
              checked={isOn}
              disabled={disabled || !hasTemplate}
              aria-label={switchLabel}
              onCheckedChange={onToggle}
            />
          </div>
        </div>
        {when && <p className="text-sm text-muted-foreground">{when}</p>}
        {!hasTemplate && (
          <p className="text-sm text-amber-800">
            {templatesBlocked
              ? `${templatesBlocked}, then choose a template.`
              : "Off until you choose a template."}
          </p>
        )}
        {extra}
        <div className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1.5 pt-1">
          <StoreTemplatePicker
            id={id}
            templateName={templateName}
            templateLanguage={templateLanguage}
            options={templates.options}
            allTemplates={templates.allTemplates}
            disabled={disabled || Boolean(templatesBlocked)}
            placeholder={templatesBlocked}
            compact
            triggerLabel={`Template for ${title}`}
            onChange={onTemplateChange}
          />
          {/* Approved is the normal case; only a problem gets a pill. */}
          {pill && pill.tone !== "green" && (
            <span
              className={cn(
                "inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium",
                badgeToneClass[pill.tone]
              )}
            >
              {pill.label}
            </span>
          )}
        </div>
        {error && (
          <p className="text-sm text-destructive" role="alert">
            {error}
          </p>
        )}
      </div>
      <div className="relative min-h-40 border-t md:w-[46%] md:shrink-0 md:border-t-0 md:border-l">
        <StorePreview
          components={template?.components}
          values={preview}
          className={cn(!isOn && hasTemplate && "opacity-50 grayscale")}
        />
        {/* Without a template the preview already says to choose one. */}
        {hasTemplate && !enabled && (
          <span className="absolute top-3 right-3 rounded-full bg-white/90 px-2.5 py-0.5 text-xs font-medium text-muted-foreground shadow-xs">
            Off: not sent
          </span>
        )}
      </div>
    </article>
  );
}

type PreviewContext = { storeName: string; currency?: string };

function FixedMessageCard({
  connection,
  kind,
  variables,
  templates,
  templatesLoaded,
  canManage,
  previewContext,
  statusPicker,
  templatesBlocked
}: {
  connection: StoreConnection;
  kind: StoreFixedMessageKind;
  variables?: StoreTemplateVariable[];
  templates: StoreTemplateLists;
  templatesLoaded: boolean;
  canManage: boolean;
  previewContext: PreviewContext;
  statusPicker?: ReactNode;
  templatesBlocked?: string;
}) {
  const { save } = useStoreSettings(connection.id);
  const setting = connection.settings?.messages?.[kind] || {};
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const title = storePageFixedTitle(kind, connection.platform);

  const run = async (
    payload: Parameters<typeof save>[0],
    clearError = true
  ) => {
    setIsSaving(true);
    const problem = await save(payload);
    setIsSaving(false);
    if (problem) setError(problem);
    else if (clearError) setError(null);
  };

  return (
    <StoreMessageCard
      id={`store-template-${kind}`}
      icon={storeMessageIcon(kind)}
      title={title}
      when={orderMessageWhen(kind, connection.platform)}
      enabled={setting.enabled !== false}
      switchLabel={`Send “${title}”`}
      onToggle={(checked) =>
        run({ messages: { [kind]: { enabled: checked } } }, false)
      }
      extra={statusPicker}
      templateName={setting.templateName}
      templateLanguage={setting.templateLanguage}
      templates={templates}
      templatesLoaded={templatesLoaded}
      onTemplateChange={(choice) =>
        run({
          messages: {
            [kind]: {
              templateName: choice?.name || null,
              templateLanguage: choice?.language || null,
              // Choosing the first template turns the message on.
              ...(choice && !setting.templateName ? { enabled: true } : {})
            }
          }
        })
      }
      preview={storePreviewValues(kind, variables, previewContext)}
      error={error}
      disabled={!canManage || isSaving}
      templatesBlocked={templatesBlocked}
    />
  );
}

/** Extra status messages: cards like the fixed ones, plus Remove. */
function ExtraStatusCards({
  connection,
  variables,
  templates,
  templatesLoaded,
  canManage,
  previewContext
}: {
  connection: StoreConnection;
  variables?: StoreTemplateVariable[];
  templates: StoreTemplateLists;
  templatesLoaded: boolean;
  canManage: boolean;
  previewContext: PreviewContext;
}) {
  const { save } = useStoreSettings(connection.id);
  const rules = connection.settings?.customStatusRules || [];
  const [errors, setErrors] = useState<Record<string, string | null>>({});
  const [isSaving, setIsSaving] = useState(false);

  const saveRules = async (next: StoreCustomStatusRule[], status: string) => {
    setIsSaving(true);
    const problem = await save({ customStatusRules: next.map(cleanRule) });
    setIsSaving(false);
    setErrors((current) => ({ ...current, [status]: problem }));
  };

  const change = (
    rule: StoreCustomStatusRule,
    patch: Partial<StoreCustomStatusRule>
  ) =>
    saveRules(
      rules.map((entry) =>
        entry.status === rule.status ? { ...entry, ...patch } : entry
      ),
      rule.status
    );

  return (
    <>
      {rules.map((rule) => {
        const label = customRuleLabel(rule);
        return (
          <StoreMessageCard
            key={rule.status}
            id={`store-template-status-${rule.status}`}
            icon={Tag}
            title={label}
            when={`Sent when the order moves to ${label}.`}
            enabled={rule.enabled !== false}
            switchLabel={`Send a message for ${label}`}
            onToggle={(checked) => change(rule, { enabled: checked })}
            headerAction={
              canManage ? (
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Remove the message for ${label}`}
                  title="Remove"
                  disabled={isSaving}
                  onClick={() =>
                    saveRules(
                      rules.filter((entry) => entry.status !== rule.status),
                      rule.status
                    )
                  }
                >
                  <Trash2 className="size-4" />
                </Button>
              ) : undefined
            }
            templateName={rule.templateName}
            templateLanguage={rule.templateLanguage}
            templates={templates}
            templatesLoaded={templatesLoaded}
            onTemplateChange={(choice) =>
              change(rule, {
                templateName: choice?.name || null,
                templateLanguage: choice?.language || null,
                ...(choice && !rule.templateName ? { enabled: true } : {})
              })
            }
            preview={storePreviewValues(`status_${rule.status}`, variables, {
              ...previewContext,
              statusLabel: label
            })}
            error={errors[rule.status]}
            disabled={!canManage || isSaving}
          />
        );
      })}
    </>
  );
}

/** "Message for other order statuses": pick a status to add a card for. */
function AddStatusCard({
  connection,
  statuses,
  statusesError,
  onRetryStatuses,
  canManage
}: {
  connection: StoreConnection;
  statuses: StoreOrderStatus[];
  statusesError?: string | null;
  onRetryStatuses?: () => void;
  canManage: boolean;
}) {
  const { save } = useStoreSettings(connection.id);
  const rules = connection.settings?.customStatusRules || [];
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const unavailable = unavailableCustomStatuses(
    connection.settings?.shippedStatuses || ["completed"]
  );
  const used = new Set(rules.map((rule) => rule.status));
  const addable = statuses.filter(
    (status) => !unavailable.has(status.slug) && !used.has(status.slug)
  );
  const full = rules.length >= MAX_CUSTOM_STATUS_RULES;

  return (
    <div className="rounded-lg border border-dashed bg-white/60 p-4 sm:p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex gap-3">
          <span
            className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground"
            aria-hidden="true"
          >
            <Plus className="size-4" />
          </span>
          <div>
            <h3 className="font-heading text-base font-semibold">
              Message for other order statuses
            </h3>
            <p className="mt-0.5 text-sm text-muted-foreground">
              Send a message when an order moves to another status in your
              store, like Refunded, or one added by a shipping plugin. Up to{" "}
              {MAX_CUSTOM_STATUS_RULES}.
            </p>
          </div>
        </div>
        {canManage && !full && (
          <Select
            value=""
            disabled={isSaving || !addable.length}
            onValueChange={async (slug) => {
              const status = addable.find((entry) => entry.slug === slug);
              if (!status) return;
              setIsSaving(true);
              setError(
                await save({
                  customStatusRules: [
                    ...rules,
                    {
                      status: status.slug,
                      statusLabel: status.name,
                      enabled: true
                    }
                  ].map(cleanRule)
                })
              );
              setIsSaving(false);
            }}
          >
            <SelectTrigger
              className="min-h-11 shrink-0 bg-white font-medium sm:min-h-9"
              aria-label="Add a message for an order status"
            >
              <Plus className="size-4" />
              <SelectValue
                placeholder={
                  statusesError
                    ? "Can't load statuses"
                    : addable.length
                      ? "Add status message"
                      : "No other statuses to add"
                }
              />
            </SelectTrigger>
            <SelectContent>
              {addable.map((status) => (
                <SelectItem key={status.slug} value={status.slug}>
                  {status.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </div>
      {error && (
        <p className="mt-2 text-sm text-destructive" role="alert">
          {error}
        </p>
      )}
      {/* The one place a failed status list shows (not under "Order
          completed" too). */}
      {!error && statusesError && (
        <p
          className="mt-2 flex flex-wrap items-center gap-x-2 text-sm text-amber-800"
          role="alert"
        >
          {onRetryStatuses
            ? statusesError.replace(/\s*Please try again\.?$/, "")
            : statusesError}
          {onRetryStatuses && (
            <button
              type="button"
              className="cursor-pointer font-medium text-primary hover:underline"
              onClick={onRetryStatuses}
            >
              Try again
            </button>
          )}
        </p>
      )}
    </div>
  );
}

/** Cash on delivery: cancel on the customer's word, and which payment methods count. */
function CodCard({
  connection,
  features,
  canManage
}: {
  connection: StoreConnection;
  features: StoreFeatures;
  canManage: boolean;
}) {
  const { save } = useStoreSettings(connection.id);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isEditingMethods, setIsEditingMethods] = useState(false);
  const isShopify = connection.platform === "shopify";
  const autoCancelLabel = isShopify
    ? "Cancel the order in Shopify when the customer taps Cancel"
    : "Cancel the order when the customer taps Cancel";
  const autoCancel = connection.settings?.cod?.autoCancel === true;
  const methods = connection.settings?.cod?.paymentMethods?.length
    ? connection.settings.cod.paymentMethods
    : ["cod"];
  const hasCodes = methods.some((method) => method !== "cod");
  const otherNames = methods.filter((method) => method !== "cod");

  const run = async (payload: Parameters<typeof save>[0]) => {
    setIsSaving(true);
    const problem = await save(payload);
    setIsSaving(false);
    setError(problem);
    return problem;
  };

  return (
    <section className="rounded-lg border bg-white p-4 shadow-xs sm:p-5">
      <div className="flex items-center gap-3">
        <span
          className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"
          aria-hidden="true"
        >
          <Banknote className="size-4" />
        </span>
        <h3 className="font-heading text-base font-semibold">
          Cash on delivery
        </h3>
      </div>
      {features.codAutoCancel && (
        <div className="mt-3 flex items-start justify-between gap-4">
          <div className="min-w-0 text-sm">
            <p className="font-medium">{autoCancelLabel}</p>
            <p className="mt-1 text-muted-foreground">
              {isShopify
                ? "Only orders that haven't been fulfilled are cancelled. Stock is put back. A cancelled order can't be restored."
                : autoCancel
                  ? "On: the order is cancelled in your store. Completed orders are never cancelled."
                  : "Off: the order stays as it is. We tag the customer “COD cancel requested” and add a note to the order, so you decide."}
            </p>
          </div>
          <Switch
            checked={autoCancel}
            disabled={!canManage || isSaving}
            aria-label={autoCancelLabel}
            onCheckedChange={(checked) => run({ cod: { autoCancel: checked } })}
          />
        </div>
      )}

      {/* Shopify knows its own cash on delivery; other names (checkout
          apps, custom methods) can be added. */}
      {isShopify ? (
        <div className="mt-4 border-t pt-3 text-sm">
          <p className="text-muted-foreground">
            Answers are tagged on the order in Shopify as &ldquo;COD
            Confirmed&rdquo;, &ldquo;COD Cancel Requested&rdquo;, &ldquo;COD
            Cancelled&rdquo;, &ldquo;COD No Reply&rdquo; or &ldquo;COD Not
            Reached&rdquo;. An order has one of these at a time.
          </p>
          {features.codPaymentNames && (
            <>
              <p className="mt-3 text-muted-foreground">
                Other cash-on-delivery payment names:{" "}
                <span className="font-medium text-foreground">
                  {otherNames.length ? otherNames.join(", ") : "none"}
                </span>
                {canManage && (
                  <>
                    {" · "}
                    <button
                      type="button"
                      className="cursor-pointer font-medium text-primary hover:underline"
                      aria-expanded={isEditingMethods}
                      onClick={() => setIsEditingMethods((value) => !value)}
                    >
                      {isEditingMethods
                        ? "Done"
                        : otherNames.length
                          ? "Change"
                          : "Add"}
                    </button>
                  </>
                )}
              </p>
              {isEditingMethods && (
                <div className="mt-1">
                  <p className="text-xs text-muted-foreground">
                    Shopify&apos;s own cash on delivery always counts. Add the
                    name a checkout app or custom payment method shows on the
                    order, so those orders get the cash-on-delivery check too.
                    Up to {MAX_SHOPIFY_COD_NAMES}.
                  </p>
                  <StoreCodPaymentMethods
                    kind="names"
                    methods={methods}
                    canManage={canManage}
                    isSaving={isSaving}
                    onSave={(paymentMethods) =>
                      run({ cod: { paymentMethods } })
                    }
                    onError={setError}
                  />
                </div>
              )}
            </>
          )}
        </div>
      ) : !features.codPaymentNames ? null : (
        <div className="mt-4 border-t pt-3 text-sm">
          <p className="text-muted-foreground">
            Cash-on-delivery payment methods:{" "}
            <span className="font-medium text-foreground">
              {methods.map(paymentMethodLabel).join(", ")}
            </span>
            {canManage && (
              <>
                {" · "}
                <button
                  type="button"
                  className="cursor-pointer font-medium text-primary hover:underline"
                  aria-expanded={isEditingMethods}
                  onClick={() => setIsEditingMethods((value) => !value)}
                >
                  {isEditingMethods ? "Done" : "Change"}
                </button>
              </>
            )}
          </p>
          {(hasCodes || isEditingMethods) && (
            <p className="mt-0.5 text-xs text-muted-foreground">
              The code shown in WooCommerce › Settings › Payments
            </p>
          )}
          {isEditingMethods && (
            <div className="mt-1">
              <p className="text-xs text-muted-foreground">
                Orders paid with these get the cash-on-delivery check instead of
                &ldquo;Order confirmed&rdquo;.
              </p>
              <StoreCodPaymentMethods
                methods={methods}
                canManage={canManage}
                isSaving={isSaving}
                onSave={(paymentMethods) => run({ cod: { paymentMethods } })}
                onError={setError}
              />
            </div>
          )}
        </div>
      )}
      <p className="mt-3 text-xs text-muted-foreground">
        Customers get tags you can use in broadcasts: &ldquo;Store
        customer&rdquo;, plus one for their cash on delivery (COD) answer:
        &ldquo;COD confirmed&rdquo;, &ldquo;COD cancel requested&rdquo;,
        &ldquo;COD cancelled&rdquo; or &ldquo;COD no reply&rdquo;.
      </p>
      {error && (
        <p className="mt-3 text-sm text-destructive" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}

/** Order messages: a card per message with what customers read. */
export function StoreOrderMessagesTab({
  connection,
  templateVariables,
  templates,
  templatesLoaded,
  statuses,
  statusesError,
  onRetryStatuses,
  currency,
  canManage,
  features,
  onOpenTemplates,
  templatesBlocked
}: {
  connection: StoreConnection;
  /** What the platform can do: parts it can't are hidden. */
  features: StoreFeatures;
  templateVariables: Record<string, StoreTemplateVariable[]>;
  templates: {
    options: StoreTemplateChoice[];
    allTemplates: StoreTemplateChoice[];
  };
  templatesLoaded: boolean;
  statuses: StoreOrderStatus[];
  statusesError?: string | null;
  onRetryStatuses?: () => void;
  currency?: string;
  canManage: boolean;
  onOpenTemplates: () => void;
  /** Set (e.g. "Connect WhatsApp first") while no template can be made. */
  templatesBlocked?: string;
}) {
  const previewContext = { storeName: connection.storeName, currency };
  // Shopify has no order statuses: fulfilling the order sends "Order
  // shipped", and there are no extra status messages.
  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted-foreground">
          Turn messages on or off. Each preview shows what a customer reads.
        </p>
        {canManage && (
          <div className="flex shrink-0 flex-col gap-1 sm:items-end">
            <Button
              variant="outline"
              className="min-h-11 sm:min-h-9"
              disabled={Boolean(templatesBlocked)}
              onClick={onOpenTemplates}
            >
              Ready-made templates
            </Button>
            {templatesBlocked && (
              <p className="text-xs text-muted-foreground">
                {templatesBlocked}
              </p>
            )}
          </div>
        )}
      </div>

      {STORE_MESSAGE_KINDS.map((kind) => (
        <FixedMessageCard
          key={kind}
          connection={connection}
          kind={kind}
          variables={templateVariables[kind]}
          templates={templates}
          templatesLoaded={templatesLoaded}
          canManage={canManage}
          previewContext={previewContext}
          templatesBlocked={templatesBlocked}
          statusPicker={
            kind === "order_shipped" && features.shippedStatusChoice ? (
              <div className="max-w-xs">
                <ShippedStatusPicker
                  connection={connection}
                  statuses={statuses}
                  canManage={canManage}
                />
              </div>
            ) : kind === "cod_confirmation" ? (
              <p className="text-xs text-muted-foreground">
                When this is off, cash-on-delivery buyers get the &lsquo;Order
                confirmed&rsquo; message instead.
              </p>
            ) : undefined
          }
        />
      ))}

      {features.customStatuses && (
        <>
          <ExtraStatusCards
            connection={connection}
            variables={templateVariables.custom_status}
            templates={templates}
            templatesLoaded={templatesLoaded}
            canManage={canManage}
            previewContext={previewContext}
          />

          <AddStatusCard
            connection={connection}
            statuses={statuses}
            statusesError={statusesError}
            onRetryStatuses={onRetryStatuses}
            canManage={canManage}
          />
        </>
      )}

      <CodCard
        connection={connection}
        features={features}
        canManage={canManage}
      />
    </div>
  );
}
