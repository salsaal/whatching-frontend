import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { NO_TEMPLATE_ACCESS_TEXT } from "@/lib/templateAccess";
import {
  AlertTriangle,
  ArrowRight,
  ChevronDown,
  ClipboardList,
  Clock,
  FileText,
  Flag,
  Info,
  Megaphone,
  MessageSquareText,
  Plus,
  ShoppingBag,
  Tag,
  Trash2,
  UserPlus
} from "lucide-react";
import Link from "next/link";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { listCampaigns } from "@/client-api/functions/campaigns";
import {
  createDrip,
  listDrips,
  updateDrip
} from "@/client-api/functions/drips";
import { getTags } from "@/client-api/functions/subscribers";
import { getAllTemplates } from "@/client-api/functions/templates";
import {
  Drip,
  DripComponent,
  DripOnReply,
  DripPayload,
  DripTrigger,
  DripTriggerType
} from "@/client-api/types/drips.type";
import { MessageTemplate } from "@/client-api/types/templates.type";
import { BroadcastSenderSelect } from "@/components/broadcasts/BroadcastSenderSelect";
import { VariableMappingRows } from "@/components/broadcasts/VariableMappingRows";
import { rememberDrip } from "@/components/drips/dripCache";
import { TemplatePickerList } from "@/components/templates/TemplatePickerList";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Combobox } from "@/components/ui/combobox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import MultiSelect from "@/components/ui/multi-select";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from "@/components/ui/select";
import { isPaymentBlocked } from "@/components/whatsapp/PaymentBlockedCallout";
import { WhatsAppPreview } from "@/components/whatsapp/WhatsAppPreview";
import {
  isUsableWhatsAppNumber,
  useWhatsAppNumberContext
} from "@/components/whatsapp/WhatsAppNumberSwitcher";
import { useCurrentMembership } from "@/hooks/useCurrentMembership";
import { useLeadFormsOverview } from "@/hooks/useLeadFormsAccess";
import { useStore } from "@/hooks/useStore";
import { humanizeTemplateName } from "@/lib/displayFormat";
import { LEAD_FORMS_HREF, leadDripRule } from "@/lib/leadForms";
import {
  DEFAULT_DRIP_TIMEZONE,
  DEFAULT_SEND_HOURS,
  defaultOnReply,
  describeWait,
  DRIP_MAX_STEPS,
  DRIP_MIN_STEPS,
  DRIP_TRIGGER_TEXT,
  dripErrorMessage,
  dripExitText,
  dripJoinSentence,
  dripTimeline,
  formatDripTime,
  hasStopPromotionsButton,
  hourLabel,
  isDripTemplate,
  ANY_TIME_HOURS,
  isAnyTime,
  isNightTime,
  isOfferCategory,
  MAX_GOAL_TAGS,
  MAX_TRIGGER_ADS,
  MAX_TRIGGER_FORMS,
  ON_REPLY_HELP,
  ON_REPLY_SHORT,
  offerNotes,
  onReplyOptions,
  sendHoursProblem,
  sendHoursWords,
  waitFromMinutes,
  waitProblem,
  waitToMinutes,
  WaitUnit,
  WaitValue
} from "@/lib/drips";
import {
  buildBroadcastTemplateComponents,
  getTemplateVariableSlots,
  isMappingComplete,
  mappingsForTemplate,
  resolvePreviewValues,
  VariableMapping
} from "@/lib/templateVariables";
import { timezoneOptions } from "@/lib/timezones";
import {
  isTemplateHealthWarning,
  templateHealthLine,
  templateHealthTone
} from "@/lib/templateHealth";
import { cn } from "@/lib/utils";
import { useOrganizationStore } from "@/stores/organizationStore";

interface StepDraft {
  key: string;
  templateId: string;
  /** The saved values, applied once the template list arrives. */
  savedComponents?: DripComponent[];
  savedName?: string;
  /** The saved template's category, until the template list arrives. */
  savedCategory?: string | null;
  /** null until the template is known. */
  mappings: Record<string, VariableMapping> | null;
  wait: WaitValue;
}

let keySeed = 0;
const newKey = () => `step-${(keySeed += 1)}`;

const blankStep = (isFirst: boolean): StepDraft => ({
  key: newKey(),
  templateId: "",
  mappings: {},
  wait: isFirst
    ? { immediate: true, amount: "1", unit: "days" }
    : { immediate: false, amount: "1", unit: "days" }
});

const stepsFromDrip = (drip?: Drip | null): StepDraft[] =>
  drip?.steps.length
    ? drip.steps.map((step) => ({
        key: newKey(),
        templateId: step.templateId,
        savedComponents: step.components,
        savedName: step.templateName,
        savedCategory: step.templateCategory,
        mappings: null,
        wait: waitFromMinutes(step.delayMinutes)
      }))
    : [blankStep(true), blankStep(false)];

const mappingsFor = (template: MessageTemplate, saved?: DripComponent[]) =>
  mappingsForTemplate(template.components, saved);

const TRIGGER_ICONS: Record<DripTriggerType, React.ElementType> = {
  manual: UserPlus,
  tag_added: Tag,
  ad_lead: Megaphone,
  first_message: MessageSquareText,
  order_placed: ShoppingBag,
  lead_form: ClipboardList
};
const AUTOMATIC_TRIGGERS: DripTriggerType[] = [
  "tag_added",
  "ad_lead",
  "first_message",
  "order_placed",
  "lead_form"
];
// These start on a message or an order, when a chat may be going on.
const STARTS_IN_A_CHAT: DripTriggerType[] = [
  "ad_lead",
  "first_message",
  "order_placed"
];

const START_HOURS = Array.from({ length: 23 }, (_, hour) => hour);
const END_HOURS = Array.from({ length: 23 }, (_, index) => index + 2);

export type DripSaveIntent = "save" | "next";

/**
 * Create or edit a drip in three parts: who gets it, the messages (each
 * shown as people will read it), and what happens; sending hours, what a
 * reply does and the goal sit under More options. After a drip has
 * started, messages can be changed or added at the end but not removed or
 * moved, and who gets it and the number are fixed. Ended drips are shown
 * read-only. `focusStep` opens it at that message ("Fix message 2").
 */
export function DripBuilder({
  drip,
  onSaved,
  focusStep,
  startWith
}: {
  drip?: Drip | null;
  onSaved: (drip: Drip, intent: DripSaveIntent) => void;
  focusStep?: number | null;
  /** A new drip opened from elsewhere: this "Who gets it" chosen. */
  startWith?: DripTrigger | null;
}) {
  const { can } = useCurrentMembership();
  const queryClient = useQueryClient();
  const orgId = useOrganizationStore((state) => state.activeOrganization?._id);
  const { numbers, effectiveNumber } = useWhatsAppNumberContext();

  const isDraft = !drip || drip.status === "draft";
  const isEnded = drip?.status === "archived";
  const hasStarted = Boolean(drip?.activatedAt) || !isDraft;
  const lockedCount = hasStarted ? drip?.steps.length || 0 : 0;

  const [name, setName] = useState(drip?.name || "");
  const [senderId, setSenderId] = useState(drip?.phoneNumberId || "");
  const [steps, setSteps] = useState<StepDraft[]>(() => stepsFromDrip(drip));
  const [stepsChanged, setStepsChanged] = useState(!drip);
  // Sending hours are optional: off means any time (0–24 on the server).
  // A new drip starts off unless the server's defaults have hours.
  const savedHasHours = Boolean(drip) && !isAnyTime(drip?.sendWindow);
  const [hoursOn, setHoursOn] = useState(savedHasHours);
  const [startHour, setStartHour] = useState(
    savedHasHours
      ? (drip?.sendWindow?.startHour ?? DEFAULT_SEND_HOURS.startHour)
      : DEFAULT_SEND_HOURS.startHour
  );
  const [endHour, setEndHour] = useState(
    savedHasHours
      ? (drip?.sendWindow?.endHour ?? DEFAULT_SEND_HOURS.endHour)
      : DEFAULT_SEND_HOURS.endHour
  );
  const [timezone, setTimezone] = useState(
    drip?.sendWindow?.timezone || DEFAULT_DRIP_TIMEZONE
  );
  // A new drip takes the server's defaults until the hours are touched.
  const [hoursTouched, setHoursTouched] = useState(Boolean(drip));
  const savedTrigger = drip?.trigger || startWith || null;
  const savedTriggerType = savedTrigger?.type || "manual";
  const [triggerType, setTriggerType] =
    useState<DripTrigger["type"]>(savedTriggerType);
  const [triggerTag, setTriggerTag] = useState(drip?.trigger?.tag || "");
  const [stopTags, setStopTags] = useState<string[]>(drip?.stopTags || []);
  const [onReply, setOnReply] = useState<DripOnReply>(
    drip?.onReply || defaultOnReply(savedTriggerType)
  );
  const savedForms = savedTrigger?.leadFormIds || [];
  const [formChoice, setFormChoice] = useState<"any" | "these">(
    savedForms.length ? "these" : "any"
  );
  const [leadFormIds, setLeadFormIds] = useState<string[]>(savedForms);
  const savedAds = drip?.trigger?.adSourceIds || [];
  const [adChoice, setAdChoice] = useState<"any" | "these">(
    savedAds.length ? "these" : "any"
  );
  const [adSourceIds, setAdSourceIds] = useState<string[]>(savedAds);
  const [stopOnOrder, setStopOnOrder] = useState(Boolean(drip?.stopOnOrder));
  // "When they reply" follows "Who gets it" until someone picks it.
  const [onReplyPicked, setOnReplyPicked] = useState(
    Boolean(drip?.onReply) && drip?.onReply !== defaultOnReply(savedTriggerType)
  );
  const [showMore, setShowMore] = useState(false);
  const [pickingKey, setPickingKey] = useState<string | null>(null);
  // The button last pressed, so its problems show.
  const [attempted, setAttempted] = useState<DripSaveIntent | null>(null);
  const showProblems = attempted !== null;
  const [error, setError] = useState("");
  const stepRefs = useRef(new Map<string, HTMLDivElement>());
  const [highlightKey, setHighlightKey] = useState<string | null>(null);

  // ---------- defaults for a new drip ----------
  const { data: listData } = useQuery({
    queryKey: ["drips", orgId, "all"],
    queryFn: () => listDrips(),
    enabled: !drip && Boolean(orgId)
  });
  const defaults = listData?.defaults;
  useEffect(() => {
    if (hoursTouched || !defaults?.sendWindow) return;
    const hasHours = !isAnyTime(defaults.sendWindow);
    setHoursOn(hasHours);
    if (hasHours) {
      setStartHour(defaults.sendWindow.startHour);
      setEndHour(defaults.sendWindow.endHour);
    }
    setTimezone(defaults.sendWindow.timezone || DEFAULT_DRIP_TIMEZONE);
  }, [defaults, hoursTouched]);
  const touchHours =
    <T,>(set: (value: T) => void) =>
    (value: T) => {
      set(value);
      setHoursTouched(true);
    };

  // ---------- sender ----------
  const senders = useMemo(
    () => numbers.filter(isUsableWhatsAppNumber),
    [numbers]
  );
  const sender = numbers.find((number) => number.phoneNumberId === senderId);
  useEffect(() => {
    if (senderId) return;
    const preferred =
      effectiveNumber && !isPaymentBlocked(effectiveNumber)
        ? effectiveNumber
        : senders.find((number) => !isPaymentBlocked(number));
    if (preferred?.phoneNumberId) setSenderId(preferred.phoneNumberId);
  }, [effectiveNumber, senderId, senders]);

  // ---------- templates ----------
  const { data: templatesData, isLoading: isTemplatesLoading } = useQuery({
    queryKey: ["templates", orgId],
    queryFn: () => getAllTemplates(),
    enabled: Boolean(orgId) && can("templates:view"),
    refetchOnMount: "always"
  });
  const templates = useMemo(
    () =>
      (templatesData?.data.templates || []).filter((template) =>
        isDripTemplate(template, sender?.wabaId)
      ),
    [sender?.wabaId, templatesData?.data.templates]
  );
  const templateById = useMemo(
    () => new Map(templates.map((template) => [template.templateId, template])),
    [templates]
  );
  // Every template, approved or not: a paused one says it's paused rather
  // than "can't be used any more" (safe sending 1).
  const anyTemplateById = useMemo(
    () =>
      new Map(
        (templatesData?.data.templates || []).map((template) => [
          template.templateId,
          template
        ])
      ),
    [templatesData?.data.templates]
  );
  const templatesReady = Boolean(templatesData) || !can("templates:view");

  // ---------- tags (starting tag and goal) ----------
  const { data: tagsData } = useQuery({
    queryKey: ["subscriber-tags"],
    queryFn: () => getTags()
  });
  // Whatching's own tags are marked wherever a tag is picked.
  const whatchingTags = useMemo(
    () =>
      new Set(
        (tagsData?.data.tags || [])
          .filter((tag) => tag.addedByWhatching)
          .map((tag) => tag.name)
      ),
    [tagsData?.data.tags]
  );
  const tagLabel = (tag: string) =>
    whatchingTags.has(tag) ? `${tag} · Added by Whatching` : tag;
  const tagNames = useMemo(() => {
    const names = (tagsData?.data.tags || []).map((tag) => tag.name);
    // A saved tag stays selectable even if the list no longer has it.
    const saved = [triggerTag, ...stopTags].filter(
      (tag) => tag && !names.includes(tag)
    );
    return [...saved, ...names];
  }, [stopTags, tagsData?.data.tags, triggerTag]);
  const changeTrigger = (type: DripTrigger["type"]) => {
    setTriggerType(type);
    if (!onReplyPicked) setOnReply(defaultOnReply(type));
  };
  const changeTriggerTag = (tag: string) => {
    setTriggerTag(tag);
    setStopTags((current) => current.filter((item) => item !== tag));
  };
  const isTagTrigger = triggerType === "tag_added";
  const TriggerIcon = TRIGGER_ICONS[triggerType];

  // ---------- store and ads ----------
  const { data: storeData } = useStore();
  const storeStatus = storeData?.data.connection?.status;
  const hasStore =
    storeStatus === "connected" || storeStatus === "needs_attention";
  const showOrderGoal = hasStore && triggerType !== "order_placed";
  // Lead forms show only where the server says they're available (a saved
  // one still shows).
  const {
    data: leadFormsData,
    isLoading: isFormsLoading,
    available: leadFormsAvailable
  } = useLeadFormsOverview();
  const leadFormsOn = leadFormsAvailable || triggerType === "lead_form";
  const automaticChoices = AUTOMATIC_TRIGGERS.filter(
    (type) =>
      (type !== "order_placed" || hasStore || triggerType === "order_placed") &&
      (type !== "lead_form" || leadFormsOn)
  );
  const leadForms = (leadFormsData?.data.forms || []).filter(
    (form) => !form.missing || leadFormIds.includes(form.formId)
  );
  const ruleDays = leadFormsData?.data.rules.autoMessageMaxAgeDays;
  const formLabel = (formId: string) =>
    leadFormsData?.data.forms.find((form) => form.formId === formId)?.name ||
    "A lead form";
  const { data: adsData, isLoading: isAdsLoading } = useQuery({
    queryKey: ["campaigns", "broadcast-audience"],
    queryFn: () => listCampaigns({ sort: "recent", limit: 100 }),
    enabled: triggerType === "ad_lead" && can("contacts:view")
  });
  const ads = adsData?.data.campaigns || [];
  const adLabel = (sourceId: string) =>
    ads.find((ad) => ad.sourceId === sourceId)?.label || "An ad";

  // Saved steps get their values once their templates are known.
  useEffect(() => {
    if (!templates.length) return;
    setSteps((current) =>
      current.some((step) => step.mappings === null)
        ? current.map((step) => {
            if (step.mappings !== null) return step;
            const template = templateById.get(step.templateId);
            return template
              ? {
                  ...step,
                  mappings: mappingsFor(template, step.savedComponents)
                }
              : step;
          })
        : current
    );
  }, [templateById, templates.length]);

  // "Fix message 2": open at that message once the page has drawn it.
  useEffect(() => {
    if (!focusStep || !templatesReady) return;
    const step = steps[focusStep - 1];
    const node = step && stepRefs.current.get(step.key);
    if (!node) return;
    node.scrollIntoView({ block: "center", behavior: "smooth" });
    setHighlightKey(step.key);
    // Only on arrival; editing shouldn't scroll again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusStep, templatesReady]);

  const timezones = useMemo(
    () => timezoneOptions(timezone, timezone),
    [timezone]
  );

  // ---------- step edits ----------
  const changeStep = (key: string, patch: Partial<StepDraft>) => {
    setSteps((current) =>
      current.map((step) => (step.key === key ? { ...step, ...patch } : step))
    );
    setStepsChanged(true);
  };
  const pickTemplate = (key: string, template: MessageTemplate) =>
    changeStep(key, {
      templateId: template.templateId,
      savedComponents: undefined,
      savedName: undefined,
      savedCategory: undefined,
      mappings: mappingsFor(template)
    });
  const addStep = () => {
    setSteps((current) => [...current, blankStep(false)]);
    setStepsChanged(true);
  };
  const removeStep = (key: string) => {
    setSteps((current) => current.filter((step) => step.key !== key));
    setStepsChanged(true);
  };

  // ---------- problems ----------
  const stepIssues = steps.map((step, index) => {
    const template = templateById.get(step.templateId);
    const isUnavailable =
      Boolean(step.templateId) && !template && templatesReady;
    const slots = template ? getTemplateVariableSlots(template.components) : [];
    const missingValues = template
      ? slots.some((slot) => !isMappingComplete(step.mappings?.[slot.id]))
      : false;
    return {
      template: !step.templateId
        ? "Choose a template."
        : isUnavailable
          ? "This template can't be used any more. Choose another one."
          : "",
      wait: waitProblem(step.wait, index === 0),
      values: missingValues ? "Fill in every blank." : ""
    };
  });
  const filledSteps = steps.filter((step) => step.templateId);
  const hoursProblem = hoursOn ? sendHoursProblem(startHour, endHour) : "";

  const problemFor = (intent: DripSaveIntent) => {
    if (!name.trim()) return "Give the drip a name.";
    if (!hasStarted && isTagTrigger && !triggerTag)
      return "Choose the tag that starts the drip.";
    if (
      !hasStarted &&
      triggerType === "ad_lead" &&
      adChoice === "these" &&
      !adSourceIds.length
    )
      return "Choose at least one ad.";
    if (
      !hasStarted &&
      triggerType === "lead_form" &&
      formChoice === "these" &&
      !leadFormIds.length
    )
      return "Choose at least one lead form.";
    if (!hasStarted && (!senderId || (sender && isPaymentBlocked(sender))))
      return "Choose a WhatsApp number.";
    if (stepsChanged) {
      for (const [index, issue] of stepIssues.entries()) {
        const isEmpty = !steps[index].templateId;
        if (isEmpty && intent === "save") continue;
        const text = issue.template || issue.wait || issue.values;
        if (text) return `Message ${index + 1}: ${text}`;
      }
    }
    // A lead form's welcome message is the one drip that may have one.
    if (
      intent === "next" &&
      filledSteps.length < (drip?.welcomeFormId ? 1 : DRIP_MIN_STEPS)
    )
      return "A drip needs at least 2 messages.";
    if (hoursProblem) return hoursProblem;
    return "";
  };

  // ---------- save ----------
  const buildSteps = () =>
    filledSteps.map((step) => {
      const template = templateById.get(step.templateId);
      const built = template
        ? buildBroadcastTemplateComponents(
            getTemplateVariableSlots(template.components),
            step.mappings || {}
          )
        : null;
      return {
        templateId: step.templateId,
        components: built?.ok
          ? built.components
          : (step.savedComponents as DripComponent[]) || [],
        delayMinutes: waitToMinutes(step.wait) ?? 0
      };
    });

  const { mutate: save, isPending: isSaving } = useMutation({
    mutationFn: async (intent: DripSaveIntent) => {
      const payload: DripPayload = {
        name: name.trim(),
        ...(hasStarted ? {} : { phoneNumberId: senderId }),
        ...(stepsChanged ? { steps: buildSteps() } : {}),
        sendWindow,
        // Who gets it can't change once the drip has started.
        ...(hasStarted
          ? {}
          : {
              trigger: isTagTrigger
                ? { type: triggerType, tag: triggerTag }
                : triggerType === "ad_lead"
                  ? {
                      type: triggerType,
                      adSourceIds: adChoice === "these" ? adSourceIds : []
                    }
                  : triggerType === "lead_form"
                    ? {
                        type: triggerType,
                        leadFormIds: formChoice === "these" ? leadFormIds : []
                      }
                    : { type: triggerType }
            }),
        stopTags,
        // Only while the choice is on screen (a store is connected).
        ...(showOrderGoal ? { stopOnOrder } : {}),
        onReply
      };
      const saved = drip
        ? await updateDrip({ dripId: drip.id, payload })
        : await createDrip(payload);
      return { saved, intent };
    },
    meta: { showToast: false },
    onSuccess: ({ saved, intent }) => {
      rememberDrip(queryClient, saved);
      setStepsChanged(false);
      setAttempted(null);
      setError("");
      if (intent === "save") {
        toast.success(isDraft ? "Draft saved." : "Changes saved.");
      }
      onSaved(saved, intent);
    },
    onError: (failure) =>
      setError(
        dripErrorMessage(
          failure,
          "The drip couldn't be saved. Please try again."
        )
      )
  });

  const attempt = (intent: DripSaveIntent) => {
    setAttempted(intent);
    setError("");
    const problem = problemFor(intent);
    if (problem === hoursProblem && hoursProblem) setShowMore(true);
    if (problem) return;
    save(intent);
  };
  const footerProblem = attempted ? problemFor(attempted) : "";

  // ---------- what happens ----------
  const categoryOf = (step: StepDraft) =>
    templateById.get(step.templateId)?.category ?? step.savedCategory;
  const timelineInput = steps.map((step) => ({
    delayMinutes: waitToMinutes(step.wait) ?? 0,
    isOffer: Boolean(step.templateId) && isOfferCategory(categoryOf(step))
  }));
  const sendWindow = hoursOn
    ? { startHour, endHour, timezone }
    : { ...ANY_TIME_HOURS, timezone };
  const notes = offerNotes(timelineInput);
  const [joinAt] = useState(() => new Date());
  const timeline = steps.every(
    (step, index) => !waitProblem(step.wait, index === 0)
  )
    ? dripTimeline(timelineInput, sendWindow, joinAt)
    : null;
  const hasOffer = timelineInput.some((step) => step.isOffer);
  const exitLines = dripExitText({
    onReply,
    stopTags,
    stopOnOrder: showOrderGoal && stopOnOrder,
    hasOffer
  });
  const firstWaitsForQuiet =
    onReply === "pause" && STARTS_IN_A_CHAT.includes(triggerType);

  const goalWords = [
    stopTags.length === 1 && `when they get “${stopTags[0]}”`,
    stopTags.length > 1 && `when they get one of ${stopTags.length} tags`,
    showOrderGoal && stopOnOrder && "when they buy"
  ].filter(Boolean) as string[];
  const moreSummary = [
    sendHoursWords(sendWindow),
    ON_REPLY_SHORT[onReply],
    goalWords.length ? `done early ${goalWords.join(" or ")}` : "no goal"
  ].join(" · ");

  const pickingIndex = steps.findIndex((step) => step.key === pickingKey);
  const senderLabel =
    sender?.displayPhoneNumber || sender?.phoneNumberId || senderId;

  const previewFor = (step: StepDraft) => {
    const template = templateById.get(step.templateId);
    if (!template) return null;
    const slots = getTemplateVariableSlots(template.components);
    return (
      <div className="rounded-lg bg-[#efeae2] p-3">
        <WhatsAppPreview
          components={template.components}
          variableValues={resolvePreviewValues(slots, step.mappings || {})}
        />
      </div>
    );
  };

  return (
    <div className="space-y-5 pb-4">
      <fieldset
        disabled={isEnded}
        className="mx-auto min-w-0 max-w-3xl space-y-5"
      >
        {/* ---------- 1. who gets it ---------- */}
        <section className="space-y-4 rounded-lg bg-white p-5 shadow-xs">
          <h2 className="font-heading text-lg font-semibold">Who gets it</h2>
          {hasStarted ? (
            <div className="space-y-1">
              <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
                <TriggerIcon className="size-4 text-primary" />
                {dripJoinSentence(
                  {
                    type: triggerType,
                    tag: triggerTag,
                    adSourceIds,
                    leadFormIds
                  },
                  drip?.welcomeFormId
                )}
              </p>
              {triggerType === "lead_form" && leadFormIds.length > 0 && (
                <p className="flex flex-wrap gap-1.5 text-xs">
                  {leadFormIds.map((formId) => (
                    <span
                      key={formId}
                      className="rounded-full bg-muted px-2.5 py-0.5"
                    >
                      {formLabel(formId)}
                    </span>
                  ))}
                </p>
              )}
              {triggerType === "ad_lead" && adSourceIds.length > 0 && (
                <p className="flex flex-wrap gap-1.5 text-xs">
                  {adSourceIds.map((sourceId) => (
                    <span
                      key={sourceId}
                      className="rounded-full bg-muted px-2.5 py-0.5"
                    >
                      {adLabel(sourceId)}
                    </span>
                  ))}
                </p>
              )}
              <p className="text-xs text-muted-foreground">
                This can&apos;t change after the drip has started.
              </p>
            </div>
          ) : (
            <div
              role="radiogroup"
              aria-label="Who gets it"
              className="space-y-3"
            >
              <TriggerChoice
                type="manual"
                label={DRIP_TRIGGER_TEXT.manual.label}
                help={DRIP_TRIGGER_TEXT.manual.help}
                selected={triggerType === "manual"}
                onSelect={changeTrigger}
              />
              <p className="pt-1 text-sm font-medium text-muted-foreground">
                Automatically, when someone…
              </p>
              <div className="grid gap-2 sm:grid-cols-2">
                {automaticChoices.map((type) => (
                  <TriggerChoice
                    key={type}
                    type={type}
                    label={DRIP_TRIGGER_TEXT[type].short}
                    help={DRIP_TRIGGER_TEXT[type].help}
                    selected={triggerType === type}
                    onSelect={changeTrigger}
                  />
                ))}
              </div>
              {isTagTrigger && (
                <div className="space-y-2 sm:max-w-sm">
                  <Label>Tag</Label>
                  <Combobox
                    value={triggerTag}
                    onChange={(value) => value && changeTriggerTag(value)}
                    options={tagNames.map((tag) => ({
                      label: tagLabel(tag),
                      value: tag
                    }))}
                    placeholder="Choose a tag"
                  />
                  {!tagNames.length && (
                    <p className="text-xs text-muted-foreground">
                      No tags yet. Create one in{" "}
                      <Link
                        href="/contacts"
                        className="font-medium text-primary hover:underline"
                      >
                        Contacts
                      </Link>
                      .
                    </p>
                  )}
                  {showProblems && !triggerTag && (
                    <p className="text-xs text-destructive">
                      Choose the tag that starts the drip.
                    </p>
                  )}
                </div>
              )}
              {triggerType === "lead_form" && (
                <div className="space-y-2">
                  <div
                    role="radiogroup"
                    aria-label="Which forms"
                    className="inline-grid grid-cols-2 gap-1 rounded-md bg-muted p-1"
                  >
                    {(
                      [
                        ["any", "Any form"],
                        ["these", "These forms"]
                      ] as const
                    ).map(([value, label]) => (
                      <button
                        key={value}
                        type="button"
                        role="radio"
                        aria-checked={formChoice === value}
                        disabled={value === "these" && !leadForms.length}
                        onClick={() => setFormChoice(value)}
                        className={cn(
                          "cursor-pointer rounded-sm px-3 py-1.5 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-50",
                          formChoice === value
                            ? "bg-white text-foreground shadow-xs"
                            : "text-muted-foreground hover:text-foreground"
                        )}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  {formChoice === "these" && leadForms.length > 0 && (
                    <div className="sm:max-w-md">
                      <MultiSelect
                        options={leadForms.map((form) => ({
                          label: form.name,
                          value: form.formId
                        }))}
                        value={leadFormIds}
                        onChange={(next) =>
                          setLeadFormIds(next.slice(0, MAX_TRIGGER_FORMS))
                        }
                        placeholder="Choose forms"
                      />
                    </div>
                  )}
                  <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
                    <Info className="mt-px size-3.5 shrink-0" />
                    {leadDripRule(ruleDays)}
                  </p>
                  {!isFormsLoading && !leadForms.length && (
                    <p className="text-xs text-muted-foreground">
                      No lead forms yet.{" "}
                      <Link
                        href={LEAD_FORMS_HREF}
                        className="font-medium text-primary hover:underline"
                      >
                        Connect your Facebook Page
                      </Link>{" "}
                      to see its forms here.
                    </p>
                  )}
                  {showProblems &&
                    formChoice === "these" &&
                    !leadFormIds.length && (
                      <p className="text-xs text-destructive">
                        Choose at least one lead form.
                      </p>
                    )}
                </div>
              )}
              {triggerType === "ad_lead" && (
                <div className="space-y-2">
                  <div
                    role="radiogroup"
                    aria-label="Which ads"
                    className="inline-grid grid-cols-2 gap-1 rounded-md bg-muted p-1"
                  >
                    {(
                      [
                        ["any", "Any ad"],
                        ["these", "These ads"]
                      ] as const
                    ).map(([value, label]) => (
                      <button
                        key={value}
                        type="button"
                        role="radio"
                        aria-checked={adChoice === value}
                        disabled={value === "these" && !ads.length}
                        onClick={() => setAdChoice(value)}
                        className={cn(
                          "cursor-pointer rounded-sm px-3 py-1.5 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-50",
                          adChoice === value
                            ? "bg-white text-foreground shadow-xs"
                            : "text-muted-foreground hover:text-foreground"
                        )}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  {adChoice === "these" && ads.length > 0 && (
                    <div className="sm:max-w-md">
                      <MultiSelect
                        options={ads.map((ad) => ({
                          label: ad.label,
                          value: ad.sourceId
                        }))}
                        value={adSourceIds}
                        onChange={(next) =>
                          setAdSourceIds(next.slice(0, MAX_TRIGGER_ADS))
                        }
                        placeholder="Choose ads"
                      />
                    </div>
                  )}
                  {!isAdsLoading && !ads.length && (
                    <p className="text-xs text-muted-foreground">
                      No ads yet. People who message you from a Meta ad will
                      appear here.
                    </p>
                  )}
                  {showProblems &&
                    adChoice === "these" &&
                    !adSourceIds.length && (
                      <p className="text-xs text-destructive">
                        Choose at least one ad.
                      </p>
                    )}
                </div>
              )}
            </div>
          )}

          <div className="grid gap-4 border-t pt-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="drip-name">Name</Label>
              <Input
                id="drip-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Welcome series"
                maxLength={120}
                aria-invalid={showProblems && !name.trim()}
              />
              <p className="text-xs text-muted-foreground">
                Only your team sees this.
              </p>
            </div>
            <div className="space-y-2">
              <Label>Send from</Label>
              {hasStarted ? (
                <>
                  <p className="flex h-11 items-center rounded-sm border bg-muted/40 px-3 text-sm">
                    {senderLabel || "Your WhatsApp number"}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    The number can&apos;t change after the drip has started.
                  </p>
                </>
              ) : (
                <BroadcastSenderSelect
                  numbers={senders}
                  value={senderId}
                  onValueChange={(value) => {
                    setSenderId(value);
                    setStepsChanged(true);
                  }}
                />
              )}
            </div>
          </div>
        </section>

        {/* ---------- 2. messages ---------- */}
        <section className="space-y-4 rounded-lg bg-white p-5 shadow-xs">
          <div>
            <h2 className="font-heading text-lg font-semibold">Messages</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Each person gets these in order. Use 2 to 5 approved templates.
            </p>
          </div>
          {notes.length > 0 && (
            <div className="space-y-1 rounded-lg border border-sky-200 bg-sky-50 p-3 text-sm text-sky-900">
              {notes.map((note) => (
                <p key={note} className="flex gap-2">
                  <Info className="mt-0.5 size-4 shrink-0 text-sky-600" />
                  {note}
                </p>
              ))}
            </div>
          )}

          <ol aria-label="Messages in this drip">
            <li className="flex items-center gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                <TriggerIcon className="size-4" />
              </span>
              <span className="text-sm font-medium">
                {isTagTrigger && triggerTag
                  ? `Someone gets the tag “${triggerTag}”`
                  : isTagTrigger
                    ? DRIP_TRIGGER_TEXT.manual.joins
                    : DRIP_TRIGGER_TEXT[triggerType].joins}
              </span>
            </li>
            {steps.map((step, index) => {
              const template = templateById.get(step.templateId);
              const health = (template || anyTemplateById.get(step.templateId))
                ?.health;
              const issue = stepIssues[index];
              const slots = template
                ? getTemplateVariableSlots(template.components)
                : [];
              const canRemove =
                !isEnded && index >= lockedCount && steps.length > 1;
              const isNew = hasStarted && index >= lockedCount;
              const showIssue = showProblems && stepsChanged;
              const isOffer = isOfferCategory(categoryOf(step));
              const offerWithoutStop =
                template &&
                isOfferCategory(template.category) &&
                !hasStopPromotionsButton(template.components);
              return (
                <Fragment key={step.key}>
                  <li className="ml-[17px] border-l-2 border-dashed border-primary/25 py-4 pl-6">
                    <WaitEditor
                      wait={step.wait}
                      isFirst={index === 0}
                      onChange={(wait) => changeStep(step.key, { wait })}
                      problem={showIssue ? issue.wait : ""}
                    />
                  </li>
                  <li>
                    <div
                      ref={(node) => {
                        if (node) stepRefs.current.set(step.key, node);
                        else stepRefs.current.delete(step.key);
                      }}
                      id={`drip-message-${index + 1}`}
                      className={cn(
                        "scroll-mt-24 rounded-lg border bg-white p-4 transition",
                        highlightKey === step.key &&
                          "border-primary ring-2 ring-primary/30"
                      )}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-3">
                          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground">
                            {index + 1}
                          </span>
                          <div className="min-w-0">
                            <p className="font-medium">Message {index + 1}</p>
                            {(template || step.savedName) && (
                              <p className="flex min-w-0 flex-wrap items-center gap-1.5 text-xs break-words text-muted-foreground">
                                {humanizeTemplateName(
                                  template?.name || step.savedName
                                )}
                                {isOffer && (
                                  <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                                    Offer
                                  </span>
                                )}
                              </p>
                            )}
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          {template && !isEnded && (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => setPickingKey(step.key)}
                            >
                              Change
                            </Button>
                          )}
                          {canRemove && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="size-8 text-muted-foreground hover:text-destructive"
                              aria-label={`Remove message ${index + 1}`}
                              onClick={() => removeStep(step.key)}
                            >
                              <Trash2 className="size-4" />
                            </Button>
                          )}
                        </div>
                      </div>

                      <div className="mt-4 space-y-4">
                        {!step.templateId ? (
                          <button
                            type="button"
                            onClick={() => setPickingKey(step.key)}
                            className={cn(
                              "flex w-full cursor-pointer flex-col items-center gap-1.5 rounded-lg border-2 border-dashed p-6 text-sm text-muted-foreground transition hover:border-primary/40 hover:text-foreground",
                              showProblems && "border-destructive/50"
                            )}
                          >
                            <FileText className="size-5" />
                            <span className="font-medium text-foreground">
                              Choose a template
                            </span>
                            <span className="text-xs">
                              The message this person gets.
                            </span>
                          </button>
                        ) : !template && templatesReady ? (
                          <div className="flex flex-col gap-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 sm:flex-row sm:items-center">
                            <AlertTriangle className="size-4 shrink-0" />
                            <p className="flex-1">
                              {health?.state === "paused"
                                ? templateHealthLine(health)
                                : "This template can't be used any more. It may no longer be approved by WhatsApp. Choose another one."}
                            </p>
                            {!isEnded && (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => setPickingKey(step.key)}
                              >
                                Choose
                              </Button>
                            )}
                          </div>
                        ) : (
                          previewFor(step)
                        )}

                        {template && slots.length > 0 && step.mappings && (
                          <div className="space-y-2">
                            <div>
                              <p className="text-sm font-medium">
                                Fill in the blanks
                              </p>
                              <p className="text-xs text-muted-foreground">
                                Use each person&apos;s details, or type the same
                                text for everyone.
                              </p>
                            </div>
                            <VariableMappingRows
                              slots={slots}
                              mappings={step.mappings}
                              showMissing={showIssue}
                              plainLabels
                              onChange={(slotId, mapping) =>
                                changeStep(step.key, {
                                  mappings: {
                                    ...(step.mappings || {}),
                                    [slotId]: mapping
                                  }
                                })
                              }
                            />
                          </div>
                        )}

                        {template && isTemplateHealthWarning(health) && (
                          <p
                            className={cn(
                              "flex gap-2 rounded-lg border p-3 text-sm",
                              templateHealthTone(health)
                            )}
                          >
                            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                            {templateHealthLine(health)}
                          </p>
                        )}

                        {offerWithoutStop && (
                          <p className="flex gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                            This offer has no Stop promotions button. People who
                            don&apos;t want offers may block or report you
                            instead, which can hurt your number&apos;s quality.
                          </p>
                        )}

                        {isNew && (
                          <p className="flex gap-2 text-xs text-muted-foreground">
                            <Info className="mt-0.5 size-3.5 shrink-0" />
                            Goes to people still in this drip.
                          </p>
                        )}

                        {showIssue && issue.template && step.templateId && (
                          <p className="text-xs text-destructive">
                            {issue.template}
                          </p>
                        )}
                      </div>
                    </div>
                  </li>
                </Fragment>
              );
            })}
            {!isEnded && steps.length < DRIP_MAX_STEPS ? (
              <li className="ml-[17px] flex flex-wrap items-center gap-3 border-l-2 border-dashed border-primary/25 py-4 pl-6">
                <Button type="button" variant="outline" onClick={addStep}>
                  <Plus className="size-4" />
                  Add another message
                </Button>
                <span className="text-xs text-muted-foreground">
                  {steps.length} of {DRIP_MAX_STEPS}
                </span>
              </li>
            ) : (
              <li
                aria-hidden
                className="ml-[17px] h-6 border-l-2 border-dashed border-primary/25"
              />
            )}
            <li className="flex items-center gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
                <Flag className="size-4" />
              </span>
              <span className="text-sm text-muted-foreground">
                Done. They get nothing more from this drip.
              </span>
            </li>
          </ol>
        </section>

        {/* ---------- 3. what happens ---------- */}
        <section
          aria-label="What happens"
          className="space-y-3 rounded-lg bg-white p-5 shadow-xs"
        >
          <h2 className="font-heading text-lg font-semibold">What happens</h2>
          {timeline ? (
            <>
              <p className="text-sm text-muted-foreground">
                If someone joins now ({formatDripTime(joinAt, timezone)}):
              </p>
              <ol className="space-y-2">
                {timeline.map((entry) => (
                  <li
                    key={entry.step}
                    className="flex flex-col gap-0.5 text-sm sm:flex-row sm:gap-3"
                  >
                    <span className="w-24 shrink-0 font-medium">
                      Message {entry.step}
                    </span>
                    <span>
                      {formatDripTime(entry.at, timezone)}
                      <span className="text-muted-foreground">
                        {" · "}
                        {entry.step === 1 && entry.delayMinutes <= 0
                          ? "right away"
                          : `${describeWait(entry.delayMinutes)} ${entry.step === 1 ? "after they join" : "later"}`}
                        {entry.heldForOffer && ", a day after the last offer"}
                        {entry.heldForHours && ", held for sending hours"}
                      </span>
                    </span>
                  </li>
                ))}
              </ol>
              {firstWaitsForQuiet && (
                <p className="text-xs text-muted-foreground">
                  Message 1 waits until their chat has been quiet for a day, so
                  these times can be later.
                </p>
              )}
            </>
          ) : (
            <p className="text-sm text-muted-foreground">
              Fix the waits above to see when each message goes out.
            </p>
          )}
          {exitLines.map((line) => (
            <p key={line} className="text-sm text-muted-foreground">
              {line}
            </p>
          ))}
        </section>

        {/* ---------- more options ---------- */}
        <section className="rounded-lg bg-white shadow-xs">
          <button
            type="button"
            aria-expanded={showMore}
            onClick={() => setShowMore((open) => !open)}
            className="flex w-full cursor-pointer items-start justify-between gap-3 p-5 text-left"
          >
            <span className="min-w-0">
              <span className="block font-heading text-lg font-semibold">
                More options
              </span>
              <span className="mt-0.5 block text-sm text-muted-foreground">
                {moreSummary}
              </span>
            </span>
            <ChevronDown
              className={cn(
                "mt-1 size-5 shrink-0 text-muted-foreground transition",
                showMore && "rotate-180"
              )}
            />
          </button>
          {showMore && (
            <div className="space-y-6 border-t p-5">
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h3 className="font-medium">Sending hours</h3>
                    <p className="mt-0.5 text-sm text-muted-foreground">
                      {hoursOn
                        ? "Messages only go out between these hours. Anything due outside them waits for the next start."
                        : "Messages go out as soon as they're due, any time of day."}
                    </p>
                  </div>
                  <label className="flex shrink-0 cursor-pointer items-center gap-2 text-sm">
                    Only send during these hours
                    <Switch
                      checked={hoursOn}
                      aria-label="Only send during these hours"
                      onCheckedChange={(on) => {
                        setHoursOn(on);
                        setHoursTouched(true);
                      }}
                    />
                  </label>
                </div>
                {hoursOn && (
                  <>
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      <span>From</span>
                      <Select
                        value={String(startHour)}
                        onValueChange={(value) =>
                          touchHours(setStartHour)(Number(value))
                        }
                      >
                        <SelectTrigger
                          className="h-10 w-28 bg-white"
                          aria-label="Start of sending hours"
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent className="max-h-72">
                          {START_HOURS.map((hour) => (
                            <SelectItem key={hour} value={String(hour)}>
                              {hourLabel(hour)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <span>to</span>
                      <Select
                        value={String(endHour)}
                        onValueChange={(value) =>
                          touchHours(setEndHour)(Number(value))
                        }
                      >
                        <SelectTrigger
                          className="h-10 w-28 bg-white"
                          aria-label="End of sending hours"
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent className="max-h-72">
                          {END_HOURS.map((hour) => (
                            <SelectItem key={hour} value={String(hour)}>
                              {hourLabel(hour)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    {hoursProblem ? (
                      <p className="text-xs text-destructive">{hoursProblem}</p>
                    ) : (
                      <p className="text-sm font-medium">
                        {sendHoursWords(sendWindow)}
                      </p>
                    )}
                    {!hoursProblem && isNightTime(startHour, endHour) && (
                      <p className="flex gap-1.5 text-xs text-amber-800">
                        <Clock className="mt-0.5 size-3.5 shrink-0" />
                        Messages could arrive at night (
                        {sendHoursWords(sendWindow)}
                        ).
                      </p>
                    )}
                    <div className="space-y-2 sm:max-w-sm">
                      <Label>Time zone</Label>
                      <Combobox
                        value={timezone}
                        onChange={(value) =>
                          value && touchHours(setTimezone)(value)
                        }
                        options={timezones}
                        placeholder="Choose a time zone"
                        disabled={isEnded}
                      />
                    </div>
                  </>
                )}
              </div>

              <div className="space-y-2 border-t pt-5 sm:max-w-md">
                <Label>When they reply</Label>
                <Select
                  value={onReply}
                  onValueChange={(value) => {
                    setOnReply(value as DripOnReply);
                    setOnReplyPicked(true);
                  }}
                >
                  <SelectTrigger
                    className="w-full bg-white"
                    aria-label="When they reply"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {onReplyOptions(triggerType).map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">
                  {ON_REPLY_HELP[onReply]}
                </p>
                {firstWaitsForQuiet && (
                  <p className="text-xs text-muted-foreground">
                    Your first message goes once the chat has been quiet for a
                    day.
                  </p>
                )}
              </div>

              <div className="space-y-2 border-t pt-5 sm:max-w-md">
                <Label>Done early when they get a tag</Label>
                <MultiSelect
                  options={tagNames
                    .filter((tag) => tag !== (isTagTrigger ? triggerTag : ""))
                    .map((tag) => ({ label: tagLabel(tag), value: tag }))}
                  value={stopTags}
                  onChange={(next) => setStopTags(next.slice(0, MAX_GOAL_TAGS))}
                  placeholder="No tag (optional)"
                  disabled={isEnded}
                />
                <p className="text-xs text-muted-foreground">
                  Someone who gets one of these tags has reached the goal and
                  gets nothing more. For example “Customer”.
                </p>
                {showOrderGoal && (
                  <label className="flex cursor-pointer items-start gap-2 pt-1 text-sm">
                    <Checkbox
                      checked={stopOnOrder}
                      onCheckedChange={(value) =>
                        setStopOnOrder(value === true)
                      }
                      className="mt-0.5"
                    />
                    <span>
                      <span className="block font-medium">
                        Done early when they place an order
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        People who buy get nothing more, and it counts as
                        reaching the goal.
                      </span>
                    </span>
                  </label>
                )}
              </div>
            </div>
          )}
        </section>
      </fieldset>

      {!isEnded && (
        <div className="sticky bottom-0 z-20 mx-auto max-w-3xl rounded-lg border bg-white/95 p-3 shadow-xs backdrop-blur">
          {error && (
            <p
              role="alert"
              className="mb-3 rounded-md bg-destructive/10 p-3 text-sm text-destructive"
            >
              {error}
            </p>
          )}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
            <p
              className={cn(
                "text-xs",
                footerProblem ? "text-destructive" : "text-muted-foreground"
              )}
            >
              {footerProblem ||
                (isDraft
                  ? "Nothing is sent until you start the drip."
                  : "Changes apply to the next messages people get.")}
            </p>
            <div className="flex flex-col-reverse gap-2 sm:flex-row">
              {isDraft ? (
                <>
                  <Button
                    variant="outline"
                    disabled={isSaving}
                    onClick={() => attempt("save")}
                  >
                    Save draft
                  </Button>
                  <Button isLoading={isSaving} onClick={() => attempt("next")}>
                    Next: review and start
                    <ArrowRight className="size-4" />
                  </Button>
                </>
              ) : (
                <Button isLoading={isSaving} onClick={() => attempt("save")}>
                  Save changes
                </Button>
              )}
            </div>
          </div>
        </div>
      )}

      <Dialog
        open={Boolean(pickingKey)}
        onOpenChange={(open) => !open && setPickingKey(null)}
      >
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              Choose a template for message {pickingIndex + 1}
            </DialogTitle>
            <DialogDescription>
              Templates WhatsApp has approved for this number. Login code
              templates can&apos;t be used in a drip.
            </DialogDescription>
          </DialogHeader>
          <TemplatePickerList
            templates={templates}
            selectedId={steps[pickingIndex]?.templateId}
            isLoading={isTemplatesLoading}
            onSelect={(template) => {
              if (pickingKey) pickTemplate(pickingKey, template);
              setPickingKey(null);
            }}
            emptyText={
              can("templates:view")
                ? "No approved templates for this number yet."
                : NO_TEMPLATE_ACCESS_TEXT
            }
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
        </DialogContent>
      </Dialog>
    </div>
  );
}

function TriggerChoice({
  type,
  label,
  help,
  selected,
  onSelect
}: {
  type: DripTriggerType;
  label: string;
  help: string;
  selected: boolean;
  onSelect: (type: DripTriggerType) => void;
}) {
  const Icon = TRIGGER_ICONS[type];
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={() => onSelect(type)}
      className={cn(
        "flex w-full cursor-pointer items-start gap-3 rounded-lg border p-3 text-left transition",
        selected
          ? "border-primary bg-primary/5 ring-1 ring-primary"
          : "hover:border-primary/40"
      )}
    >
      <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
        <Icon className="size-4" />
      </span>
      <span>
        <span className="block text-sm font-medium">{label}</span>
        <span className="block text-xs text-muted-foreground">{help}</span>
      </span>
    </button>
  );
}

function WaitEditor({
  wait,
  isFirst,
  onChange,
  problem
}: {
  wait: WaitValue;
  isFirst: boolean;
  onChange: (wait: WaitValue) => void;
  problem?: string;
}) {
  const one = wait.amount === "1";
  const amountFields = (
    <>
      <Input
        type="number"
        inputMode="numeric"
        min={1}
        value={wait.amount}
        onChange={(event) => onChange({ ...wait, amount: event.target.value })}
        className="h-9 w-20 bg-white"
        aria-label="How long to wait"
        aria-invalid={Boolean(problem)}
      />
      <Select
        value={wait.unit}
        onValueChange={(unit) => onChange({ ...wait, unit: unit as WaitUnit })}
      >
        <SelectTrigger className="h-9 w-28 bg-white" aria-label="Hours or days">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="hours">{one ? "hour" : "hours"}</SelectItem>
          <SelectItem value="days">{one ? "day" : "days"}</SelectItem>
        </SelectContent>
      </Select>
    </>
  );

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Clock className="size-4 shrink-0 text-muted-foreground" />
        {isFirst ? (
          <>
            <Select
              value={wait.immediate ? "now" : "wait"}
              onValueChange={(value) =>
                onChange({ ...wait, immediate: value === "now" })
              }
            >
              <SelectTrigger
                className="h-9 w-auto bg-white"
                aria-label="When to send the first message"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="now">Send right away</SelectItem>
                <SelectItem value="wait">Wait first</SelectItem>
              </SelectContent>
            </Select>
            {!wait.immediate && amountFields}
            <span className="text-muted-foreground">
              {wait.immediate ? "when they join" : "after they join"}
            </span>
          </>
        ) : (
          <>
            <span>Wait</span>
            {amountFields}
            <span className="text-muted-foreground">
              after the previous message
            </span>
          </>
        )}
      </div>
      {problem && <p className="text-xs text-destructive">{problem}</p>}
    </div>
  );
}
