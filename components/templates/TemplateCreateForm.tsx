"use client";

import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronDown,
  Eye,
  ImageIcon,
  MapPin,
  Moon,
  Sun,
  X
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/router";
import { parseAsString, useQueryState } from "nuqs";
import {
  ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState
} from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AxiosError } from "axios";
import { toast } from "sonner";

import {
  createDraftTemplate,
  createTemplate,
  getAllDraftTemplates,
  getAllTemplates,
  submitDraftTemplate,
  updateApprovedTemplate,
  updateDraftTemplate
} from "@/client-api/functions/templates";
import { getMediaById } from "@/client-api/functions/media";
import { MediaAsset } from "@/client-api/types/media.type";
import {
  CreateTemplatePayload,
  MessageTemplate,
  TemplateCategory,
  TemplateComponent,
  TemplateCreationType,
  TemplateUsage
} from "@/client-api/types/templates.type";
import MediaPickerDialog from "@/components/media/MediaPickerDialog";
import { MediaUploadButton } from "@/components/media/MediaUploadButton";
import { mediaKindOf } from "@/lib/mediaUpload";
import { useSidebarCollapsed } from "@/lib/sidebarState";
import { useLeaveWarning } from "@/hooks/useLeaveWarning";
import LocationPickerDialog, {
  PickedLocation
} from "@/components/location/LocationPickerDialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger
} from "@/components/ui/tooltip";
import { StoreUseBadge } from "@/components/templates/StoreUseBadge";
import { TemplateRejectionCallout } from "@/components/templates/TemplateRejection";
import { TemplateUsageList } from "@/components/templates/TemplateUsageList";
import { WhatsAppNumberSwitcher } from "@/components/whatsapp/WhatsAppNumberSwitcher";
import { WhatsAppPreview } from "@/components/whatsapp/WhatsAppPreview";
import { formatFileSize, formatRelative } from "@/lib/displayFormat";
import { STOP_PROMOTIONS_LABEL } from "@/lib/drips";
import { templateCategoryPresentation } from "@/lib/statusPresentation";
import { editTimeText, nextEditAfter } from "@/lib/templateEditLimits";
import { usageSaveText, usageTotal } from "@/lib/templateUsage";
import {
  unnumberedVariables,
  unnumberedVariablesMessage
} from "@/lib/templateVariables";
import { cn } from "@/lib/utils";
import { useOrganizationStore } from "@/stores/organizationStore";
import { useTemplateStore } from "@/stores/templateStore";
import { BodyEditor } from "./editor/BodyEditor";
import { ButtonsEditor } from "./editor/ButtonsEditor";
import {
  CategoryCards,
  ReadOnlyField,
  Segmented
} from "./editor/EditorControls";
import {
  buildChecklist,
  ButtonDraft,
  buttonsFromTemplate,
  CarouselCardDraft,
  composeTemplateComponents,
  EditorSection,
  HeaderChoice,
  inferTemplateType,
  isValidTemplateName,
  MAX_CAROUSEL_CARD_BUTTONS,
  MAX_FOOTER,
  MAX_HEADER_TEXT,
  MEDIA_HEADERS,
  sanitizeTemplateName,
  suitsStopPromotionsButton,
  syncStopPromotionsButton,
  TEMPLATE_NAME_MISSING,
  variableKeys
} from "./editor/templateDraft";
import {
  getBodyComponent,
  getButtonsComponent,
  getFooterComponent,
  getHeaderComponent,
  groupTemplateButtons,
  mapDraftToTemplate
} from "./templateUtils";
import { useCurrentMembership } from "@/hooks/useCurrentMembership";
import { useFormButtonChoices } from "@/hooks/useFormButtonChoices";
import { useTemplateNumber } from "@/hooks/useTemplateNumber";

const DEFAULT_FOOTER_TEXT = "Reply STOP to opt out";

type Format = "standard" | "carousel" | "lto";

// Meta rejects free-text footers for authentication templates and
// limited-time offers, and location/carousel templates have no footer slot.
const templateSupportsFooter = (
  templateType: TemplateCreationType,
  category: string
) =>
  category !== "AUTHENTICATION" &&
  templateType !== "LOCATION" &&
  templateType !== "CAROUSEL" &&
  templateType !== "LIMITED_TIME_OFFER";

const footerHiddenReason = (
  templateType: TemplateCreationType,
  category: string
) =>
  category === "AUTHENTICATION"
    ? "WhatsApp doesn't allow a custom footer on authentication templates."
    : templateType === "LIMITED_TIME_OFFER"
      ? "WhatsApp doesn't allow a custom footer on limited-time offers."
      : templateType === "CAROUSEL"
        ? "Carousel templates have no footer."
        : "Location templates have no footer.";

// These types are distinct Meta template structures, not just a different
// header -- an edit can't move a submitted template into or out of them.
const STRUCTURAL_TEMPLATE_TYPES: TemplateCreationType[] = [
  "CAROUSEL",
  "LIMITED_TIME_OFFER",
  "LOCATION"
];
const isStructuralTemplateType = (type: TemplateCreationType) =>
  STRUCTURAL_TEMPLATE_TYPES.includes(type);

const formatOf = (type: TemplateCreationType): Format =>
  type === "CAROUSEL"
    ? "carousel"
    : type === "LIMITED_TIME_OFFER"
      ? "lto"
      : "standard";

const typeLabels: Record<string, string> = {
  TEXT: "Text",
  IMAGE: "Image",
  VIDEO: "Video",
  DOCUMENT: "Document",
  LOCATION: "Location",
  LIMITED_TIME_OFFER: "Limited-time offer",
  CAROUSEL: "Carousel"
};

const languages = [
  { label: "English (US)", value: "en_US" },
  { label: "English", value: "en" },
  { label: "English (UK)", value: "en_GB" },
  { label: "Hindi", value: "hi" },
  { label: "Bengali", value: "bn" },
  { label: "Gujarati", value: "gu" },
  { label: "Kannada", value: "kn" },
  { label: "Malayalam", value: "ml" },
  { label: "Marathi", value: "mr" },
  { label: "Punjabi", value: "pa" },
  { label: "Tamil", value: "ta" },
  { label: "Telugu", value: "te" },
  { label: "Urdu", value: "ur" },
  { label: "Arabic", value: "ar" },
  { label: "Spanish", value: "es" },
  { label: "French", value: "fr" },
  { label: "German", value: "de" },
  { label: "Indonesian", value: "id" },
  { label: "Portuguese (BR)", value: "pt_BR" }
];
const languageLabel = (value: string) =>
  languages.find((item) => item.value === value)?.label || value;

const SECTIONS: Array<{ id: EditorSection; label: string }> = [
  { id: "basics", label: "Basics" },
  { id: "content", label: "Content" },
  { id: "buttons", label: "Buttons" },
  { id: "review", label: "Review" }
];

// Backend errors land next to the section they're about, as well as on top.
const sectionForError = (message: string): EditorSection | null => {
  if (/header|image|video|document|media|carousel/i.test(message))
    return "content";
  if (/button|url|phone|link/i.test(message)) return "buttons";
  // "…like {{1}} and {{2}}. Change {{agency_name}}." is about the text,
  // not the template's name.
  if (/variable/i.test(message) && /\{\{/.test(message)) return "content";
  if (/name|language|category/i.test(message)) return "basics";
  if (/body|variable|footer/i.test(message)) return "content";
  return null;
};

function Section({
  id,
  number,
  title,
  complete,
  error,
  children
}: {
  id: EditorSection;
  number: number;
  title: string;
  complete: boolean;
  error?: string;
  children: ReactNode;
}) {
  const [isOpen, setIsOpen] = useState(true);
  return (
    <section
      id={`section-${id}`}
      className="scroll-mt-24 rounded-lg bg-white shadow-xs"
    >
      <button
        type="button"
        onClick={() => setIsOpen((current) => !current)}
        className="flex w-full items-center gap-3 p-5 text-left md:pointer-events-none"
        aria-expanded={isOpen}
      >
        <span
          className={cn(
            "flex size-7 shrink-0 items-center justify-center rounded-full text-sm font-semibold",
            complete
              ? "bg-primary text-primary-foreground"
              : "bg-muted text-muted-foreground"
          )}
        >
          {complete ? <Check className="size-4" /> : number}
        </span>
        <h2 className="flex-1 font-heading text-lg font-semibold">{title}</h2>
        <ChevronDown
          className={cn(
            "size-4 text-muted-foreground transition md:hidden",
            isOpen && "rotate-180"
          )}
        />
      </button>
      <div className={cn("space-y-5 px-5 pb-5", !isOpen && "hidden md:block")}>
        {error && (
          <p
            role="alert"
            className="flex gap-2 rounded-md bg-destructive/10 p-3 text-sm text-destructive"
          >
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            {error}
          </p>
        )}
        {children}
      </div>
    </section>
  );
}

function Field({
  label,
  hint,
  children
}: {
  label: string;
  hint?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="space-y-2">
      <Label>{label}</Label>
      {children}
      {hint && <div className="text-xs text-muted-foreground">{hint}</div>}
    </div>
  );
}

interface TemplateCreateFormProps {
  initialTemplate?: MessageTemplate | null;
  editKind?: "draft" | "meta";
  /** Prefill a new template from this one (Duplicate). */
  duplicateOf?: MessageTemplate | null;
  /**
   * The Store messages this template sends. Editing it asks first: WhatsApp
   * reviews it again, and those messages wait until it's approved.
   */
  storeUses?: string[];
  /**
   * Add translation: the same name and category in another language. The
   * languages it already has are left out of the picker.
   */
  translationOf?: MessageTemplate | null;
  usedLanguages?: string[];
  /** What sends it (an existing template): asked before saving an edit. */
  usage?: TemplateUsage | null;
}

/** "13 Dec" */
const dayText = (value: string) =>
  new Date(value).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short"
  });

// On an edit, a media header with no new file goes without its old example:
// that handle is WhatsApp's and has expired, and the server uploads the
// template's saved file again instead.
const withoutSavedHeaderExample = (components: TemplateComponent[]) =>
  components.map((component) => {
    if (
      component.type !== "HEADER" ||
      component.mediaId ||
      !component.example?.header_handle
    )
      return component;
    const rest = { ...component };
    delete rest.example;
    return rest;
  });

export default function TemplateCreateForm({
  initialTemplate,
  editKind,
  duplicateOf,
  storeUses = [],
  translationOf,
  usedLanguages = [],
  usage
}: TemplateCreateFormProps) {
  const { can } = useCurrentMembership();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { addTemplate, upsertTemplate, removeTemplate } = useTemplateStore();
  const activeOrgId = useOrganizationStore(
    (state) => state.activeOrganization?._id
  );
  const [category, setCategory] = useQueryState(
    "category",
    parseAsString.withDefault("MARKETING")
  );
  const [language, setLanguage] = useQueryState(
    "language",
    parseAsString.withDefault("en_US")
  );
  const [name, setName] = useState("");
  const [templateType, setTemplateType] =
    useState<TemplateCreationType>("TEXT");
  const [headerFormat, setHeaderFormat] = useState<HeaderChoice>("NONE");
  const [headerText, setHeaderText] = useState("");
  const [headerSample, setHeaderSample] = useState("");
  const [headerExampleUrl, setHeaderExampleUrl] = useState("");
  const [isLocationPickerOpen, setIsLocationPickerOpen] = useState(false);
  const [pickedLocation, setPickedLocation] = useState<PickedLocation | null>(
    null
  );
  const [selectedMediaId, setSelectedMediaId] = useState("");
  const [selectedMediaName, setSelectedMediaName] = useState("");
  const [selectedMediaUrl, setSelectedMediaUrl] = useState("");
  const [isMediaPickerOpen, setIsMediaPickerOpen] = useState(false);
  const [carouselMediaIndex, setCarouselMediaIndex] = useState<number | null>(
    null
  );
  const [offerText, setOfferText] = useState("Limited-time offer");
  const [carouselCardCount, setCarouselCardCount] = useState(2);
  const [carouselCards, setCarouselCards] = useState<CarouselCardDraft[]>([
    { mediaId: "", mediaName: "", mediaUrl: "" },
    { mediaId: "", mediaName: "", mediaUrl: "" }
  ]);
  const [bodyText, setBodyText] = useState(
    "Hi {{1}}, thanks for connecting with us. We have an update for you."
  );
  const [bodyExamples, setBodyExamples] = useState<Record<string, string>>({
    "1": "Priya"
  });
  const [footerText, setFooterText] = useState(DEFAULT_FOOTER_TEXT);
  const [buttons, setButtons] = useState<ButtonDraft[]>([]);
  const [isTypeChangeConfirmOpen, setIsTypeChangeConfirmOpen] = useState(false);
  // Asked before saving an edit to a template in use (broadcasts, drips,
  // the Store); remembers whether a type change was already confirmed.
  const [usageConfirm, setUsageConfirm] = useState<{
    typeChangeConfirmed: boolean;
  } | null>(null);
  // WhatsApp's edit limit on an approved template: known in advance from
  // approvedEditTimes, or from the server's 429.
  const [canEditAfter, setCanEditAfter] = useState<Date | null>(() =>
    editKind === "meta" ? nextEditAfter(initialTemplate || null) : null
  );
  const [submittedMessage, setSubmittedMessage] = useState("");
  const isTranslation = Boolean(translationOf && !initialTemplate);
  // A translation's language starts unchosen, with the picker open.
  const [languageChosen, setLanguageChosen] = useState(!isTranslation);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [wallpaper, setWallpaper] = useState<"light" | "dark">("light");
  const [formError, setFormError] = useState<{
    message: string;
    section: EditorSection | null;
  } | null>(null);
  const [submitted, setSubmitted] = useState<null | "review" | "edit">(null);
  const [draftSavedAt, setDraftSavedAt] = useState<string | null>(
    editKind === "draft" ? initialTemplate?.updatedAt || null : null
  );

  const { data: selectedMediaData } = useQuery({
    queryKey: ["media", selectedMediaId],
    queryFn: () => getMediaById(selectedMediaId),
    enabled: Boolean(selectedMediaId) && can("media:view")
  });

  const supportsFooter = templateSupportsFooter(templateType, category);
  const format = formatOf(templateType);
  const isEditing = Boolean(initialTemplate);
  // What the template was when the page opened, to catch accidental type
  // changes (and keep its stored header when no new file is picked).
  const loadedTemplateType = initialTemplate
    ? inferTemplateType(initialTemplate)
    : null;
  // Only reusable while the type is unchanged: an image handle can't serve
  // as a video example.
  // A submitted template with no saved file (synced from WhatsApp Manager):
  // the server has nothing to send again, so an edit needs the file chosen
  // again. Its old handle doesn't count.
  const needsHeaderFileAgain = Boolean(
    initialTemplate && editKind !== "draft" && !initialTemplate.defaultMediaId
  );
  const existingHeaderHandle =
    !needsHeaderFileAgain &&
    loadedTemplateType &&
    loadedTemplateType === templateType &&
    MEDIA_HEADERS.includes(loadedTemplateType as HeaderChoice)
      ? headerExampleUrl.trim()
      : "";
  const isDraftEdit = editKind === "draft";
  // A draft was never submitted to Meta, so it's still freely editable in
  // every way. Only an already-submitted template is subject to Meta's
  // edit restrictions (name, language, category, structure).
  const isMetaTemplateEdit = isEditing && !isDraftEdit;
  const sidebarCollapsed = useSidebarCollapsed();
  // Meta only lets a submitted template change category once it's been
  // rejected or paused -- never while approved.
  const isCategoryEditableStatus = ["REJECTED", "PAUSED"].includes(
    (initialTemplate?.status || "").toUpperCase()
  );
  const isCategoryLocked = isMetaTemplateEdit && !isCategoryEditableStatus;
  const isPendingEdit =
    initialTemplate?.status?.toUpperCase() === "PENDING" ||
    initialTemplate?.status?.toLowerCase() === "pending_review";
  const canEditFields = !isPendingEdit;
  const templatesQueryKey = useMemo(
    () => ["templates", activeOrgId] as const,
    [activeOrgId]
  );
  const templateDraftsQueryKey = useMemo(
    () => ["template-drafts", activeOrgId] as const,
    [activeOrgId]
  );
  // Numbers on two or more WhatsApp Business accounts: a new template goes
  // to the chosen number's account. Edits stay on the template's own.
  const templateNumber = useTemplateNumber();
  // "Fill in a form": forms published on this template's number.
  const formButtons = useFormButtonChoices(templateNumber.number);
  const newTemplateNumber = isEditing
    ? {}
    : templateNumber.phoneNumberId
      ? { phoneNumberId: templateNumber.phoneNumberId }
      : {};
  const refreshTemplateListCaches = useCallback(async () => {
    if (!activeOrgId) return;
    // The Templates page's per-number lists load fresh when it opens.
    queryClient.removeQueries({
      predicate: (query) =>
        (query.queryKey[0] === "templates" ||
          query.queryKey[0] === "template-drafts") &&
        query.queryKey[1] === activeOrgId &&
        query.queryKey.length > 2
    });
    await Promise.all([
      queryClient.fetchQuery({
        queryKey: templatesQueryKey,
        queryFn: () => getAllTemplates()
      }),
      queryClient.fetchQuery({
        queryKey: templateDraftsQueryKey,
        queryFn: () => getAllDraftTemplates()
      })
    ]);
  }, [activeOrgId, queryClient, templateDraftsQueryKey, templatesQueryKey]);

  // Load an existing template (edit) or a source to copy (duplicate).
  const source = initialTemplate || duplicateOf || translationOf || null;
  useEffect(() => {
    if (!source) return;
    const header = getHeaderComponent(source.components);
    const body = getBodyComponent(source.components);
    const footer = getFooterComponent(source.components);
    const carousel = source.components.find(
      (component) => component.type === "CAROUSEL"
    );
    const offer = source.components.find(
      (component) => component.type === "LIMITED_TIME_OFFER"
    );
    const inferredType = inferTemplateType(source);
    const bodyTextValue = body?.text || "";
    // Carousel buttons live on each card; take them from the first.
    const sourceButtons = carousel?.cards?.[0]
      ? getButtonsComponent(carousel.cards[0].components)?.buttons
      : getButtonsComponent(source.components)?.buttons;

    setName(
      duplicateOf && !initialTemplate ? `${source.name}_copy` : source.name
    );
    setCategory(source.category);
    if (!isTranslation) setLanguage(source.language);
    setTemplateType(inferredType);
    setHeaderFormat(header?.format || "NONE");
    setHeaderText(header?.text || "");
    const headerTextSample = (
      header?.example as { header_text?: unknown } | undefined
    )?.header_text;
    setHeaderSample(
      Array.isArray(headerTextSample) ? String(headerTextSample[0] ?? "") : ""
    );
    setHeaderExampleUrl(header?.example?.header_handle?.[0] || "");
    setSelectedMediaId(header?.mediaId || source.defaultMediaId || "");
    setSelectedMediaName(
      header?.mediaId || source.defaultMediaId ? "Linked media" : ""
    );
    const headerHandle = header?.example?.header_handle?.[0] || "";
    setSelectedMediaUrl(/^https?:\/\//i.test(headerHandle) ? headerHandle : "");
    setBodyText(bodyTextValue);
    // Prefill the default footer when the type allows one, the same as a new
    // template. The user can still clear it before saving.
    setFooterText(
      footer?.text ||
        (templateSupportsFooter(inferredType, source.category)
          ? DEFAULT_FOOTER_TEXT
          : "")
    );
    setButtons(groupTemplateButtons(buttonsFromTemplate(sourceButtons || [])));
    if (offer?.limited_time_offer?.text)
      setOfferText(offer.limited_time_offer.text);
    if (carousel?.cards?.length) {
      setCarouselCardCount(carousel.cards.length);
      setCarouselCards(
        carousel.cards.map((card) => {
          const cardHeader = getHeaderComponent(card.components);
          return {
            mediaId: cardHeader?.mediaId || "",
            mediaName: cardHeader?.mediaId ? "Linked image" : "",
            mediaUrl: cardHeader?.example?.header_handle?.[0] || ""
          };
        })
      );
    }
    const examples = body?.example?.body_text;
    const sampleValues = Array.isArray(examples?.[0])
      ? examples?.[0]
      : examples;
    const nextExamples: Record<string, string> = {};
    variableKeys(bodyTextValue).forEach((variable, index) => {
      nextExamples[variable] = String(
        (sampleValues as unknown[] | undefined)?.[Number(variable) - 1] ??
          (sampleValues as unknown[] | undefined)?.[index] ??
          ""
      );
    });
    setBodyExamples(nextExamples);
    // eslint-disable-next-line react-hooks/exhaustive-deps
    markClean();
  }, [source]);

  useEffect(() => {
    const media = selectedMediaData?.data.media;
    if (!media || media._id !== selectedMediaId) return;
    setSelectedMediaName(media.name);
    setSelectedMediaUrl(media.cloudinaryUrl);
  }, [selectedMediaData?.data.media, selectedMediaId]);

  useEffect(() => {
    setCarouselCards((current) =>
      Array.from({ length: carouselCardCount }).map(
        (_item, index) =>
          current[index] || { mediaId: "", mediaName: "", mediaUrl: "" }
      )
    );
  }, [carouselCardCount]);

  const handleMutationError = (
    error: AxiosError<{ message?: string }>,
    fallback: string
  ) => {
    const message = error.response?.data?.message || fallback;
    setFormError({ message, section: sectionForError(message) });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const { mutate, isPending } = useMutation({
    mutationFn: createTemplate,
    meta: { showToast: false },
    onSuccess: async (data) => {
      addTemplate(data.data.template);
      setSubmitted("review");
      await refreshTemplateListCaches();
    },
    onError: (error: AxiosError<{ message?: string }>) =>
      handleMutationError(error, "Template could not be submitted.")
  });

  const { mutate: saveDraft, isPending: isSavingDraft } = useMutation({
    mutationFn: createDraftTemplate,
    meta: { showToast: false },
    onSuccess: async (data) => {
      upsertTemplate(mapDraftToTemplate(data.data.draft));
      toast.success("Draft saved.");
      await refreshTemplateListCaches();
      // Continue on the saved draft so later saves update it.
      allowLeaveRef.current = true;
      router.replace({
        pathname: `/templates/${data.data.draft._id}`,
        query: { source: "draft" }
      });
    },
    onError: (error: AxiosError<{ message?: string }>) =>
      handleMutationError(error, "Draft could not be saved.")
  });

  const { mutate: patchDraft, isPending: isPatchingDraft } = useMutation({
    mutationFn: updateDraftTemplate,
    meta: { showToast: false },
    onSuccess: (data) => {
      upsertTemplate(mapDraftToTemplate(data.data.draft));
      setDraftSavedAt(new Date().toISOString());
      markClean();
    },
    onError: (error: AxiosError<{ message?: string }>) =>
      handleMutationError(error, "Draft could not be saved.")
  });

  const { mutate: submitDraft, isPending: isSubmittingDraft } = useMutation({
    mutationFn: submitDraftTemplate,
    meta: { showToast: false },
    onSuccess: async (data) => {
      if (data.data.template) {
        removeTemplate(data.data.draft._id);
        upsertTemplate({ ...data.data.template, source: "meta" as const });
      } else {
        upsertTemplate(mapDraftToTemplate(data.data.draft));
      }
      setSubmitted("review");
      await refreshTemplateListCaches();
    },
    onError: (error: AxiosError<{ message?: string }>) =>
      handleMutationError(error, "Draft could not be submitted for review.")
  });

  const { mutate: patchApproved, isPending: isPatchingApproved } = useMutation({
    mutationFn: updateApprovedTemplate,
    meta: { showToast: false },
    onSuccess: async (data) => {
      upsertTemplate(data.data.template);
      setSubmittedMessage(data.message || "");
      setSubmitted("edit");
      await refreshTemplateListCaches();
    },
    onError: (
      error: AxiosError<{
        message?: string;
        details?: { canEditAfter?: string } | null;
      }>
    ) => {
      // 429: WhatsApp's edit limit. Save stays off until then.
      const after = error.response?.data?.details?.canEditAfter;
      if (error.response?.status === 429 && after) {
        setCanEditAfter(new Date(after));
      }
      handleMutationError(error, "Template edit could not be submitted.");
    }
  });

  const editorState = {
    name: sanitizeTemplateName(name),
    templateType,
    headerFormat,
    headerText,
    headerSample,
    headerExampleUrl,
    selectedMediaId,
    existingHeaderHandle,
    offerText,
    carouselCards,
    bodyText,
    bodyExamples,
    footerText,
    supportsFooter,
    buttons
  };
  // Unsaved changes: what would be saved, against what was loaded or last
  // saved. Loading sets fields over a few renders, so the starting point
  // follows them for a moment before it holds.
  const snapshot = JSON.stringify({
    name: editorState.name,
    language,
    category,
    components: composeTemplateComponents(editorState)
  });
  const [baseline, setBaseline] = useState<string | null>(null);
  const settleUntilRef = useRef(0);
  const allowLeaveRef = useRef(false);
  const markClean = useCallback(() => {
    settleUntilRef.current = Date.now() + 500;
    setBaseline(null);
  }, []);
  useEffect(() => {
    if (!settleUntilRef.current) settleUntilRef.current = Date.now() + 500;
    if (baseline === null || Date.now() < settleUntilRef.current) {
      setBaseline(snapshot);
    }
  }, [baseline, snapshot]);
  const isDirty = baseline !== null && snapshot !== baseline;
  useLeaveWarning(isDirty && !submitted, undefined, allowLeaveRef);

  const checklist = buildChecklist(editorState);
  const missing = checklist.filter((item) => !item.ok);
  const sectionComplete = (section: EditorSection) =>
    section === "review"
      ? missing.length === 0
      : checklist
          .filter((item) => item.section === section)
          .every((item) => item.ok);
  const previewComponents = composeTemplateComponents(editorState, {
    forPreview: true
  });
  const previewValues: Record<string, string> = headerSample
    ? { "header:1": headerSample }
    : {};

  const languageMissing = () => {
    if (languageChosen) return false;
    setFormError({
      message: "Choose the language of the translation.",
      section: "basics"
    });
    return true;
  };

  const buildPayload = (): CreateTemplatePayload | null => {
    if (languageMissing()) return null;
    if (missing.length) {
      setFormError({
        message: missing[0].problem || missing[0].label,
        section: missing[0].section
      });
      return null;
    }
    return {
      name: sanitizeTemplateName(name),
      language,
      category: category as TemplateCategory,
      allowCategoryChange: true,
      components: composeTemplateComponents(editorState),
      ...newTemplateNumber
    };
  };

  const handleSaveDraft = () => {
    setFormError(null);
    const payload = {
      name: sanitizeTemplateName(name),
      language,
      category: category as TemplateCategory,
      allowCategoryChange: true,
      components: composeTemplateComponents(editorState),
      ...newTemplateNumber
    };
    if (!payload.name) {
      setFormError({ message: TEMPLATE_NAME_MISSING, section: "basics" });
      return;
    }
    if (languageMissing()) return;
    if (isDraftEdit && initialTemplate?.draftId) {
      patchDraft({
        draftId: initialTemplate.draftId,
        // Category and language too: a draft can change them.
        payload: {
          name: payload.name,
          language: payload.language,
          category: payload.category,
          allowCategoryChange: true,
          components: payload.components
        }
      });
      return;
    }
    saveDraft(payload);
  };

  // Usage known: ask on an approved template something sends. Not loaded:
  // ask when the Store uses it, as before.
  const isApprovedTemplate =
    (initialTemplate?.status || "").toUpperCase() === "APPROVED";
  const needsUsageConfirm = usage
    ? isApprovedTemplate && usageTotal(usage) > 0
    : storeUses.length > 0;
  const isEditLimited =
    isMetaTemplateEdit &&
    Boolean(canEditAfter && canEditAfter.getTime() > Date.now());

  const handleSubmitForReview = (
    confirmedTypeChange = false,
    confirmedUsage = false
  ) => {
    setFormError(null);
    const payload = buildPayload();
    if (!payload) return;

    if (
      isEditing &&
      !confirmedTypeChange &&
      loadedTemplateType &&
      loadedTemplateType !== templateType
    ) {
      setIsTypeChangeConfirmOpen(true);
      return;
    }

    if (isMetaTemplateEdit && needsUsageConfirm && !confirmedUsage) {
      setUsageConfirm({ typeChangeConfirmed: confirmedTypeChange });
      return;
    }

    if (isEditing && !isDraftEdit && initialTemplate?.templateId) {
      patchApproved({
        templateId: initialTemplate.templateId,
        payload: {
          components: withoutSavedHeaderExample(payload.components),
          ...(category.toUpperCase() !==
          (initialTemplate.category || "").toUpperCase()
            ? { category: category as TemplateCategory }
            : {})
        }
      });
      return;
    }

    if (isDraftEdit && initialTemplate?.draftId) {
      patchDraft(
        {
          draftId: initialTemplate.draftId,
          payload: {
            name: payload.name,
            language: payload.language,
            category: payload.category,
            allowCategoryChange: true,
            components: payload.components
          }
        },
        {
          onSuccess: () =>
            submitDraft({ draftId: initialTemplate.draftId as string })
        }
      );
      return;
    }

    mutate(payload);
  };

  // ---------- "Stop promotions" button ----------
  // New templates only: see syncStopPromotionsButton.
  const [isStopButtonDismissed, setIsStopButtonDismissed] = useState(false);
  const suitsStopButton =
    !source && suitsStopPromotionsButton({ category, language, templateType });
  useEffect(() => {
    if (source) return;
    setButtons((current) =>
      syncStopPromotionsButton(current, {
        suits: suitsStopButton,
        dismissed: isStopButtonDismissed
      })
    );
  }, [isStopButtonDismissed, source, suitsStopButton]);
  const changeButtons = (next: ButtonDraft[]) => {
    const hadStop = buttons.some(
      (button) => button.text === STOP_PROMOTIONS_LABEL
    );
    if (
      hadStop &&
      !next.some((button) => button.text === STOP_PROMOTIONS_LABEL)
    ) {
      setIsStopButtonDismissed(true);
    }
    setButtons(next);
  };

  // ---------- header / format changes ----------
  // A file picked in the library or uploaded from a slot: a carousel card
  // (by index) or the header (null).
  const applyPickedMedia = (media: MediaAsset, cardIndex: number | null) => {
    if (cardIndex !== null) {
      setCarouselCards((current) =>
        current.map((card, index) =>
          index === cardIndex
            ? {
                mediaId: media._id,
                mediaName: media.name,
                mediaUrl: media.cloudinaryUrl
              }
            : card
        )
      );
    } else {
      setSelectedMediaId(media._id);
      setSelectedMediaName(media.name);
      setSelectedMediaUrl(media.cloudinaryUrl);
    }
  };

  const clearMedia = () => {
    setSelectedMediaId("");
    setSelectedMediaName("");
    setSelectedMediaUrl("");
  };
  const restoreFooterIfAllowed = (nextType: TemplateCreationType) => {
    // Switching back to a type that allows a footer restores the default
    // for new templates rather than leaving a blank footer behind.
    if (
      !isEditing &&
      templateSupportsFooter(nextType, category) &&
      !footerText.trim()
    ) {
      setFooterText(DEFAULT_FOOTER_TEXT);
    }
  };
  const changeFormat = (next: Format) => {
    if (isMetaTemplateEdit) return;
    if (next === "carousel") {
      setTemplateType("CAROUSEL");
      setHeaderFormat("NONE");
      clearMedia();
      if (buttons.length > MAX_CAROUSEL_CARD_BUTTONS) {
        setButtons((current) => current.slice(0, MAX_CAROUSEL_CARD_BUTTONS));
        toast.info(
          "Carousel cards support up to 2 buttons, so the extra buttons were removed."
        );
      }
      setButtons((current) =>
        current.filter((button) => button.type !== "COPY_CODE")
      );
    } else if (next === "lto") {
      setTemplateType("LIMITED_TIME_OFFER");
      if (headerFormat === "LOCATION") setHeaderFormat("NONE");
    } else {
      const nextType: TemplateCreationType = [
        "IMAGE",
        "VIDEO",
        "DOCUMENT"
      ].includes(headerFormat)
        ? (headerFormat as TemplateCreationType)
        : "TEXT";
      setTemplateType(nextType);
      restoreFooterIfAllowed(nextType);
    }
  };
  const changeHeader = (next: HeaderChoice) => {
    if (format === "standard") {
      const nextType: TemplateCreationType =
        next === "NONE" || next === "TEXT"
          ? "TEXT"
          : (next as TemplateCreationType);
      // A submitted template can switch between Text/Image/Video/Document
      // headers, never into or out of Location.
      if (
        isMetaTemplateEdit &&
        (isStructuralTemplateType(templateType) ||
          isStructuralTemplateType(nextType))
      ) {
        return;
      }
      setTemplateType(nextType);
      restoreFooterIfAllowed(nextType);
    }
    setHeaderFormat(next);
    if (!MEDIA_HEADERS.includes(next)) clearMedia();
  };

  const baseHeaderOptions: Array<{
    value: HeaderChoice;
    label: string;
    disabled?: boolean;
  }> = [
    { value: "NONE", label: "None" },
    { value: "TEXT", label: "Text" },
    { value: "IMAGE", label: "Image" },
    { value: "VIDEO", label: "Video" },
    { value: "DOCUMENT", label: "Document" },
    // Location templates can't be sent from the app yet: offered only to
    // keep editing one that already is.
    ...(format === "standard" && templateType === "LOCATION"
      ? [
          {
            value: "LOCATION" as HeaderChoice,
            label: "Location",
            disabled: isMetaTemplateEdit && templateType !== "LOCATION"
          }
        ]
      : [])
  ];
  const headerOptions = baseHeaderOptions.map((option) =>
    isMetaTemplateEdit &&
    templateType === "LOCATION" &&
    option.value !== "LOCATION"
      ? { ...option, disabled: true }
      : option
  );

  const categoryOptions =
    category.toUpperCase() === "AUTHENTICATION"
      ? ["MARKETING", "UTILITY", "AUTHENTICATION"]
      : ["MARKETING", "UTILITY"];
  const normalizedName = sanitizeTemplateName(name);
  const nameIsValid = isValidTemplateName(normalizedName);
  const isBusy =
    isPending || isSubmittingDraft || isPatchingDraft || isPatchingApproved;
  const sectionError = (section: EditorSection) =>
    formError?.section === section ? formError.message : undefined;
  // Meta takes {{1}}, {{2}} only; say so before submitting.
  const headerVariableHint =
    headerFormat === "TEXT"
      ? unnumberedVariablesMessage(unnumberedVariables(headerText))
      : null;
  const bodyVariableHint = unnumberedVariablesMessage(
    unnumberedVariables(bodyText)
  );

  const preview = (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <p className="text-xs font-medium text-muted-foreground">Preview</p>
        <Segmented
          ariaLabel="Preview wallpaper"
          value={wallpaper}
          onChange={setWallpaper}
          options={[
            { value: "light", label: "", icon: Sun },
            { value: "dark", label: "", icon: Moon }
          ]}
          className="p-0.5 [&_button]:px-2 [&_button]:py-1"
        />
      </div>
      <WhatsAppPreview
        components={previewComponents}
        variableValues={previewValues}
        mediaUrl={selectedMediaUrl}
        mediaName={selectedMediaName}
        cardMediaUrls={carouselCards.map((card) => card.mediaUrl)}
        wallpaper={wallpaper}
        formNameFor={formButtons.formNameFor}
      />
    </div>
  );

  const checklistCard = (
    <div className="rounded-lg bg-white p-4 shadow-xs">
      <p className="text-sm font-semibold">Before you send</p>
      <ul className="mt-2 space-y-1.5">
        {checklist.map((item) => (
          <li key={item.id}>
            <a
              href={`#section-${item.section}`}
              className="flex items-start gap-2 text-sm hover:underline"
            >
              {item.ok ? (
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" />
              ) : (
                <X className="mt-0.5 size-4 shrink-0 text-red-500" />
              )}
              <span className={cn(!item.ok && "text-foreground")}>
                {item.label}
              </span>
            </a>
          </li>
        ))}
      </ul>
    </div>
  );

  const usageCard =
    isMetaTemplateEdit && usage && usageTotal(usage) > 0 ? (
      <div className="rounded-lg bg-white p-4 shadow-xs">
        <p className="text-sm font-semibold">Used in</p>
        <TemplateUsageList usage={usage} className="mt-2" />
      </div>
    ) : null;

  if (submitted) {
    return (
      <div className="mx-auto max-w-xl rounded-lg bg-white p-8 text-center shadow-xs">
        <span className="mx-auto flex size-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
          <CheckCircle2 className="size-8" />
        </span>
        <h1 className="mt-4 font-heading text-2xl font-semibold">
          {submitted === "edit"
            ? "Changes sent to WhatsApp"
            : "Sent to WhatsApp for review"}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {submitted === "edit" && submittedMessage
            ? submittedMessage
            : "Usually minutes to a few hours. It shows as In review on your templates list until WhatsApp decides."}
        </p>
        <div className="mt-6 flex flex-col justify-center gap-2 sm:flex-row">
          <Button asChild variant="outline">
            <Link href="/templates">Back to templates</Link>
          </Button>
          <Button
            onClick={() =>
              router.push({
                pathname: "/templates/create",
                query: {
                  fresh: Date.now(),
                  ...(templateNumber.phoneNumberId
                    ? { number: templateNumber.phoneNumberId }
                    : {})
                }
              })
            }
          >
            Create another
          </Button>
        </div>
      </div>
    );
  }

  const submitLabel = isMetaTemplateEdit ? "Save changes" : "Send for review";
  const submitButton = (
    <Button
      type="submit"
      isLoading={isBusy}
      // An unchanged edit would still go back to review (and use the day's
      // one edit), so Save waits for a change.
      disabled={
        !canEditFields ||
        missing.length > 0 ||
        isEditLimited ||
        (isMetaTemplateEdit && !isDirty)
      }
      tooltip={
        isEditLimited && canEditAfter
          ? `WhatsApp allows the next change after ${editTimeText(canEditAfter)}`
          : isMetaTemplateEdit && !isDirty
            ? "Change something to save"
            : undefined
      }
    >
      {submitLabel}
    </Button>
  );

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        handleSubmitForReview();
      }}
      className="pb-24"
    >
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Link
            href="/templates"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="size-4" />
            Templates
          </Link>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <h1 className="font-heading text-2xl font-semibold">
              {isEditing
                ? "Edit template"
                : duplicateOf
                  ? "Duplicate template"
                  : isTranslation
                    ? "Add translation"
                    : "Create template"}
            </h1>
            {isMetaTemplateEdit && <StoreUseBadge uses={storeUses} />}
          </div>
          {!isEditing && templateNumber.choices.length > 0 && (
            <WhatsAppNumberSwitcher
              className="mt-2"
              includeAll={false}
              prefix="For:"
              value={templateNumber.phoneNumberId}
              onValueChange={templateNumber.choose}
            />
          )}
        </div>
        <ol className="flex gap-1.5 overflow-x-auto">
          {SECTIONS.map((section, index) => (
            <li key={section.id}>
              <a
                href={`#section-${section.id}`}
                className={cn(
                  "flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium whitespace-nowrap",
                  sectionComplete(section.id)
                    ? "bg-primary/10 text-primary"
                    : "bg-muted text-muted-foreground"
                )}
              >
                {sectionComplete(section.id) ? (
                  <Check className="size-3" />
                ) : (
                  `${index + 1}`
                )}
                {section.label}
              </a>
            </li>
          ))}
        </ol>
      </div>

      {formError && (
        <div
          role="alert"
          className="mb-4 flex gap-2 rounded-lg border border-destructive/20 bg-destructive/5 p-3 text-sm text-destructive"
        >
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <p className="flex-1">{formError.message}</p>
          <button
            type="button"
            aria-label="Dismiss"
            onClick={() => setFormError(null)}
          >
            <X className="size-4" />
          </button>
        </div>
      )}

      {isEditing && initialTemplate && (
        <TemplateRejectionCallout template={initialTemplate} />
      )}

      {isPendingEdit && (
        <div className="mb-4 rounded-lg bg-amber-50 p-4 text-sm text-amber-800 shadow-xs">
          Templates can&apos;t be edited while WhatsApp is reviewing them.
        </div>
      )}
      {isMetaTemplateEdit && !isPendingEdit && (
        <div className="mb-4 rounded-lg bg-muted/60 p-4 text-sm text-muted-foreground shadow-xs">
          {isCategoryEditableStatus
            ? "Name and language can't change after submission. Category, buttons, header, body and footer can be edited."
            : "Name, language and category can't change after submission. Buttons, header, body and footer can be edited."}{" "}
          WhatsApp reviews every edit again. Approved templates can be edited
          once every 24 hours.
        </div>
      )}
      {isMetaTemplateEdit &&
        initialTemplate?.categoryChange?.to &&
        initialTemplate.categoryChange.at && (
          <div className="mb-4 rounded-lg bg-muted/60 p-4 text-sm text-muted-foreground shadow-xs">
            WhatsApp moved this to{" "}
            {
              templateCategoryPresentation(initialTemplate.categoryChange.to)
                .label
            }{" "}
            on {dayText(initialTemplate.categoryChange.at)}.
          </div>
        )}
      {isEditLimited && canEditAfter && !isPendingEdit && (
        <div className="mb-4 flex gap-2 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" />
          <p>
            Next edit possible after {editTimeText(canEditAfter)}. WhatsApp
            allows one change a day, and 10 in 30 days, to an approved template.
          </p>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,720px)_360px] lg:justify-center">
        <div className="min-w-0 space-y-4">
          <Section
            id="basics"
            number={1}
            title="Basics"
            complete={sectionComplete("basics")}
            error={sectionError("basics")}
          >
            {isCategoryLocked ? (
              <ReadOnlyField
                label="Category"
                value={templateCategoryPresentation(category).label}
              />
            ) : (
              <Field
                label="Category"
                hint="WhatsApp may change the category during review."
              >
                <CategoryCards
                  value={category}
                  options={categoryOptions}
                  onChange={(value) => setCategory(value)}
                  disabled={!canEditFields}
                />
              </Field>
            )}

            {isMetaTemplateEdit || isTranslation ? (
              <div className="grid gap-4 sm:grid-cols-2">
                <ReadOnlyField
                  label="Template name"
                  value={<span className="font-mono">{name}</span>}
                />
                {isTranslation ? (
                  <Field
                    label="Language"
                    hint="A translation shares the name; pick its language."
                  >
                    <Combobox
                      value={languageChosen ? language : ""}
                      onChange={(value) => {
                        if (!value) return;
                        setLanguage(value);
                        setLanguageChosen(true);
                      }}
                      options={languages
                        .filter((item) => !usedLanguages.includes(item.value))
                        .map((item) => ({
                          ...item,
                          searchText: `${item.label} ${item.value}`
                        }))}
                      placeholder="Choose a language"
                      defaultOpen
                      className="h-10"
                    />
                  </Field>
                ) : (
                  <ReadOnlyField
                    label="Language"
                    value={languageLabel(language)}
                  />
                )}
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2">
                <Field
                  label="Template name"
                  hint={
                    name.trim() && !normalizedName ? (
                      <span className="text-destructive">
                        {TEMPLATE_NAME_MISSING}
                      </span>
                    ) : normalizedName && normalizedName !== name ? (
                      <span>
                        Sent to WhatsApp as{" "}
                        <span className="font-mono text-foreground">
                          {normalizedName}
                        </span>
                      </span>
                    ) : (
                      <span className="flex items-center gap-1">
                        {nameIsValid && (
                          <Check className="size-3.5 text-emerald-600" />
                        )}
                        Lowercase letters, numbers and underscores.
                      </span>
                    )
                  }
                >
                  <Input
                    value={name}
                    // Typed as words; shown below in WhatsApp's format.
                    onChange={(event) => setName(event.target.value)}
                    disabled={!canEditFields}
                    placeholder="summer_sale_2026"
                    aria-label="Template name"
                  />
                </Field>
                <Field label="Language">
                  <Combobox
                    value={language}
                    onChange={(value) => value && setLanguage(value)}
                    options={languages.map((item) => ({
                      ...item,
                      searchText: `${item.label} ${item.value}`
                    }))}
                    placeholder="Choose a language"
                    disabled={!canEditFields}
                    className="h-10"
                  />
                </Field>
              </div>
            )}

            {/* Carousel and limited-time offer templates can't be sent from
                the app yet, so the choice only shows on one that already is. */}
            {format !== "standard" && (
              <Field
                label="Format"
                hint={
                  isMetaTemplateEdit
                    ? "The format can't change after submission."
                    : format === "carousel"
                      ? "Carousel templates can't be sent from the app yet. Choose Standard to send this one."
                      : "Limited-time offers can't be sent from the app yet. Choose Standard to send this one."
                }
              >
                <Segmented
                  ariaLabel="Format"
                  value={format}
                  onChange={changeFormat}
                  disabled={!canEditFields || isMetaTemplateEdit}
                  options={[
                    { value: "standard", label: "Standard" },
                    { value: "carousel", label: "Carousel" },
                    { value: "lto", label: "Limited-time offer" }
                  ]}
                />
              </Field>
            )}
          </Section>

          <Section
            id="content"
            number={2}
            title="Content"
            complete={sectionComplete("content")}
            error={sectionError("content")}
          >
            {format === "lto" && (
              <Field label="Offer title">
                <Input
                  value={offerText}
                  onChange={(event) => setOfferText(event.target.value)}
                  disabled={!canEditFields}
                  maxLength={16}
                  placeholder="Limited-time offer"
                />
              </Field>
            )}

            {format === "carousel" ? (
              <Field
                label="Cards"
                hint="Every card uses the body below and the same buttons."
              >
                <div className="flex items-center gap-2">
                  <Input
                    type="number"
                    min={2}
                    max={10}
                    value={carouselCardCount}
                    onChange={(event) =>
                      setCarouselCardCount(
                        Math.max(
                          2,
                          Math.min(10, Number(event.target.value) || 2)
                        )
                      )
                    }
                    className="w-24"
                    aria-label="Number of cards"
                  />
                  <span className="text-sm text-muted-foreground">cards</span>
                </div>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  {carouselCards.map((card, index) => (
                    <div
                      key={index}
                      className="flex items-center gap-3 rounded-lg border p-2"
                    >
                      <div className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded bg-muted">
                        {card.mediaUrl ? (
                          <img
                            src={card.mediaUrl}
                            alt=""
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <ImageIcon className="size-5 text-muted-foreground" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium">Card {index + 1}</p>
                        <p className="truncate text-xs text-muted-foreground">
                          {card.mediaName || "No image yet"}
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-col gap-1.5 sm:flex-row">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={!canEditFields}
                          onClick={() => {
                            setCarouselMediaIndex(index);
                            setIsMediaPickerOpen(true);
                          }}
                        >
                          {card.mediaId ? "Change" : "Choose"}
                        </Button>
                        <MediaUploadButton
                          kind="image"
                          disabled={!canEditFields}
                          onUploaded={(media) => applyPickedMedia(media, index)}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </Field>
            ) : (
              <Field label="Header">
                <Segmented
                  ariaLabel="Header"
                  value={headerFormat}
                  onChange={changeHeader}
                  options={headerOptions}
                  disabled={!canEditFields}
                />
                {headerFormat === "TEXT" && (
                  <div className="space-y-2">
                    <div className="relative">
                      <Input
                        value={headerText}
                        onChange={(event) => setHeaderText(event.target.value)}
                        disabled={!canEditFields}
                        maxLength={MAX_HEADER_TEXT}
                        placeholder="Your order is on its way"
                        aria-label="Header text"
                        className="pr-28"
                      />
                      <span className="pointer-events-none absolute top-1/2 right-20 -translate-y-1/2 text-[11px] text-muted-foreground">
                        {headerText.length}/{MAX_HEADER_TEXT}
                      </span>
                      {!/{{\s*1\s*}}/.test(headerText) && (
                        <button
                          type="button"
                          className="absolute top-1/2 right-2 -translate-y-1/2 cursor-pointer rounded px-1.5 py-0.5 text-xs font-medium text-primary hover:bg-primary/10"
                          onClick={() =>
                            setHeaderText((current) =>
                              `${current}{{1}}`.slice(0, MAX_HEADER_TEXT)
                            )
                          }
                          disabled={!canEditFields}
                        >
                          + {"{{1}}"}
                        </button>
                      )}
                    </div>
                    {headerVariableHint && (
                      <p className="text-xs text-amber-700">
                        {headerVariableHint}
                      </p>
                    )}
                    {/{{\s*1\s*}}/.test(headerText) && (
                      <Input
                        value={headerSample}
                        onChange={(event) =>
                          setHeaderSample(event.target.value)
                        }
                        disabled={!canEditFields}
                        placeholder="Sample for {{1}}: Priya"
                        aria-label="Header sample"
                      />
                    )}
                  </div>
                )}
                {MEDIA_HEADERS.includes(headerFormat) && (
                  <div className="flex items-center gap-3 rounded-lg border p-3">
                    <div className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded bg-muted">
                      {selectedMediaUrl && headerFormat === "IMAGE" ? (
                        <img
                          src={selectedMediaUrl}
                          alt=""
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <ImageIcon className="size-6 text-muted-foreground" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">
                        {selectedMediaName ||
                          (existingHeaderHandle
                            ? "Current header"
                            : "Nothing chosen yet")}
                      </p>
                      {needsHeaderFileAgain && !selectedMediaId && (
                        <p className="text-xs text-amber-700">
                          Choose the{" "}
                          {headerFormat === "IMAGE"
                            ? "picture"
                            : headerFormat === "VIDEO"
                              ? "video"
                              : "document"}{" "}
                          again. WhatsApp needs it with every change.
                        </p>
                      )}
                      <p className="text-xs text-muted-foreground">
                        {selectedMediaData?.data.media?.fileSize
                          ? formatFileSize(
                              selectedMediaData.data.media.fileSize
                            )
                          : headerFormat === "IMAGE"
                            ? "JPG or PNG"
                            : headerFormat === "VIDEO"
                              ? "MP4"
                              : "PDF"}
                      </p>
                    </div>
                    <div className="flex gap-1.5">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={!canEditFields}
                        onClick={() => {
                          setCarouselMediaIndex(null);
                          setIsMediaPickerOpen(true);
                        }}
                      >
                        {selectedMediaId ? "Change" : "Choose"}
                      </Button>
                      {mediaKindOf(headerFormat) && (
                        <MediaUploadButton
                          kind={mediaKindOf(headerFormat)!}
                          whatsappDocsOnly
                          disabled={!canEditFields}
                          onUploaded={(media) => applyPickedMedia(media, null)}
                        />
                      )}
                      {selectedMediaId && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={!canEditFields}
                          onClick={clearMedia}
                        >
                          Remove
                        </Button>
                      )}
                    </div>
                  </div>
                )}
                {headerFormat === "LOCATION" && (
                  <div className="flex items-center gap-3 rounded-lg border p-3">
                    <MapPin className="size-5 shrink-0 text-primary" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">
                        {pickedLocation?.name ||
                          (headerExampleUrl
                            ? "Sample location set"
                            : "No location yet")}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {pickedLocation?.address ||
                          "The sample location WhatsApp sees during review."}
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={!canEditFields}
                      onClick={() => setIsLocationPickerOpen(true)}
                    >
                      Choose on map
                    </Button>
                  </div>
                )}
              </Field>
            )}

            <Field label="Body">
              <BodyEditor
                value={bodyText}
                onChange={setBodyText}
                examples={bodyExamples}
                onExamplesChange={setBodyExamples}
                disabled={!canEditFields}
              />
              {bodyVariableHint && (
                <p className="text-xs text-amber-700">{bodyVariableHint}</p>
              )}
            </Field>

            {supportsFooter ? (
              <Field label="Footer">
                <div className="relative">
                  <Input
                    value={footerText}
                    onChange={(event) => setFooterText(event.target.value)}
                    disabled={!canEditFields}
                    maxLength={MAX_FOOTER}
                    placeholder="Reply STOP to opt out"
                    aria-label="Footer"
                    className="pr-14"
                  />
                  <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-[11px] text-muted-foreground">
                    {footerText.length}/{MAX_FOOTER}
                  </span>
                </div>
              </Field>
            ) : (
              <Field label="Footer">
                <p className="text-sm text-muted-foreground">
                  {footerHiddenReason(templateType, category)}
                </p>
              </Field>
            )}
          </Section>

          <Section
            id="buttons"
            number={3}
            title="Buttons"
            complete={sectionComplete("buttons")}
            error={sectionError("buttons")}
          >
            <ButtonsEditor
              buttons={buttons}
              onChange={changeButtons}
              isCarousel={format === "carousel"}
              disabled={!canEditFields}
              formChoices={formButtons.choices}
            />
          </Section>

          <div className="space-y-4 lg:hidden" id="section-review">
            <h2 className="flex items-center gap-2 font-heading text-lg font-semibold">
              <span
                className={cn(
                  "flex size-7 items-center justify-center rounded-full text-sm",
                  sectionComplete("review")
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted text-muted-foreground"
                )}
              >
                {sectionComplete("review") ? <Check className="size-4" /> : 4}
              </span>
              Review
            </h2>
            {usageCard}
            {checklistCard}
          </div>
        </div>

        <aside className="hidden lg:block">
          <div className="sticky top-24 space-y-4">
            <div className="rounded-lg bg-white p-3 shadow-xs">{preview}</div>
            {usageCard}
            {checklistCard}
          </div>
        </aside>
      </div>

      {/* Mobile: preview in a bottom sheet. */}
      <Button
        type="button"
        variant="outline"
        className="fixed right-4 bottom-20 z-30 rounded-full shadow-lg lg:hidden"
        onClick={() => setIsPreviewOpen(true)}
      >
        <Eye className="size-4" />
        Preview
      </Button>
      <Dialog open={isPreviewOpen} onOpenChange={setIsPreviewOpen}>
        <DialogContent className="max-sm:top-auto max-sm:bottom-0 max-sm:translate-y-0 max-sm:rounded-b-none sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Preview</DialogTitle>
          </DialogHeader>
          {preview}
        </DialogContent>
      </Dialog>

      {/* One sticky action bar for the whole form. */}
      <div
        className={cn(
          "fixed inset-x-0 bottom-0 z-20 border-t bg-white/95 backdrop-blur",
          // Beside the sidebar, as wide as the page's own padding.
          sidebarCollapsed ? "lg:left-[72px]" : "lg:left-60"
        )}
      >
        <div className="mx-auto flex max-w-[1100px] items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            {(!isEditing || isDraftEdit) && (
              <Button
                type="button"
                variant="outline"
                isLoading={isSavingDraft || isPatchingDraft}
                disabled={!canEditFields}
                onClick={handleSaveDraft}
              >
                Save draft
              </Button>
            )}
            {draftSavedAt && (
              <span className="hidden text-xs text-muted-foreground sm:block">
                Saved draft{" "}
                {formatRelative(draftSavedAt) === "Just now"
                  ? "just now"
                  : formatRelative(draftSavedAt)}
              </span>
            )}
          </div>
          {missing.length > 0 && canEditFields ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <span tabIndex={0} className="inline-flex">
                  {submitButton}
                </span>
              </TooltipTrigger>
              <TooltipContent>
                <ul className="space-y-0.5">
                  {missing.map((item) => (
                    <li key={item.id}>• {item.problem || item.label}</li>
                  ))}
                </ul>
              </TooltipContent>
            </Tooltip>
          ) : (
            submitButton
          )}
        </div>
      </div>

      <AlertDialog
        open={Boolean(usageConfirm)}
        onOpenChange={(open) => !open && setUsageConfirm(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Save and send for review?</AlertDialogTitle>
            <AlertDialogDescription>
              {usage
                ? usageSaveText(usage)
                : `This template is used by your Store (${storeUses.join(", ")}). After you save, WhatsApp reviews the change, usually within minutes to a day. Those messages wait until it's approved again.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {usage && <TemplateUsageList usage={usage} />}
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                const typeChangeConfirmed =
                  usageConfirm?.typeChangeConfirmed || false;
                setUsageConfirm(null);
                handleSubmitForReview(typeChangeConfirmed, true);
              }}
            >
              Save and send for review
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={isTypeChangeConfirmOpen}
        onOpenChange={setIsTypeChangeConfirmOpen}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Change the template type?</AlertDialogTitle>
            <AlertDialogDescription>
              This changes the template from{" "}
              {typeLabels[loadedTemplateType || ""] || loadedTemplateType} to{" "}
              {typeLabels[templateType] || templateType}. WhatsApp will review
              it again
              {loadedTemplateType &&
              MEDIA_HEADERS.includes(loadedTemplateType as HeaderChoice)
                ? ` and the ${(typeLabels[loadedTemplateType] || "").toLowerCase()} will be removed`
                : ""}
              .
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>
              Keep {typeLabels[loadedTemplateType || ""] || loadedTemplateType}
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setIsTypeChangeConfirmOpen(false);
                handleSubmitForReview(true);
              }}
            >
              Change and submit
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <MediaPickerDialog
        open={isMediaPickerOpen}
        selectedMediaId={
          carouselMediaIndex === null
            ? selectedMediaId
            : carouselCards[carouselMediaIndex]?.mediaId
        }
        requiredType={carouselMediaIndex === null ? headerFormat : "IMAGE"}
        incompatibleHint="Use a JPG or PNG image here"
        onOpenChange={(open) => {
          setIsMediaPickerOpen(open);
          if (!open) setCarouselMediaIndex(null);
        }}
        whatsappDocsOnly
        onSelect={(media: MediaAsset) => {
          applyPickedMedia(media, carouselMediaIndex);
          setIsMediaPickerOpen(false);
          setCarouselMediaIndex(null);
        }}
      />
      <LocationPickerDialog
        open={isLocationPickerOpen}
        onOpenChange={setIsLocationPickerOpen}
        value={pickedLocation || undefined}
        onSelect={(location) => {
          setPickedLocation(location);
          setHeaderExampleUrl(
            `https://www.google.com/maps/search/?api=1&query=${location.latitude},${location.longitude}`
          );
        }}
      />
    </form>
  );
}
