import { Loader2, Search, Send, X, FileText } from "lucide-react";
import { NO_TEMPLATE_ACCESS_TEXT } from "@/lib/templateAccess";
import { useLiveReplyWindow } from "@/hooks/useLiveReplyWindow";
import {
  Ref,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState
} from "react";
import { AxiosError } from "axios";
import { useInfiniteQuery, useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";

import { getBotCanvasTriggers } from "@/client-api/functions/bot";
import { sendTemplateMessage } from "@/client-api/functions/chat";
import { getMediaById } from "@/client-api/functions/media";
import { getAllSubscribers } from "@/client-api/functions/subscribers";
import { getAllTemplates } from "@/client-api/functions/templates";
import type {
  Conversation,
  ConversationSubscriber
} from "@/client-api/types/chat.type";
import type { MediaAsset } from "@/client-api/types/media.type";
import type { Subscriber } from "@/client-api/types/subscribers.type";
import { VariableMappingRows } from "@/components/broadcasts/VariableMappingRows";
import MediaPickerDialog from "@/components/media/MediaPickerDialog";
import { MediaUploadButton } from "@/components/media/MediaUploadButton";
import { TemplatePickerList } from "@/components/templates/TemplatePickerList";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import { Skeleton } from "@/components/ui/skeleton";
import {
  isUsableWhatsAppNumber,
  newChatSenderId,
  useWhatsAppNumberContext,
  WhatsAppNumberSwitcher
} from "@/components/whatsapp/WhatsAppNumberSwitcher";
import { WhatsAppPreview } from "@/components/whatsapp/WhatsAppPreview";
import { useCurrentMembership } from "@/hooks/useCurrentMembership";
import {
  subscriberHandle,
  whatsappContactLine,
  whatsappContactName
} from "@/lib/inbox";
import { mediaKindOf } from "@/lib/mediaUpload";
import { isTemplateForAccount } from "@/lib/templateNumbers";
import {
  buildTemplateComponents,
  getTemplateMediaHeader,
  getTemplateQuickReplyButtons,
  quickReplyRoutesToSend,
  savedButtonPayloads
} from "@/lib/templateSend";
import {
  defaultMappingForSlot,
  getTemplateVariableSlots,
  isMappingComplete,
  resolveSlotValue,
  VariableMapping
} from "@/lib/templateVariables";
import { cn } from "@/lib/utils";
import { useOrganizationStore } from "@/stores/organizationStore";

const CONTACT_SEARCH_PAGE_SIZE = 50;

/** The Select's value for "no bot step" (Select can't hold ""). */
const NO_BOT_STEP = "__none__";

export interface SendTemplateDialogHandle {
  /**
   * "contact" starts a chat with someone picked here (or `contact`, from
   * Contacts); "conversation" sends into the open chat. `fresh` clears the
   * template picked last time.
   */
  open: (options: {
    mode: "conversation" | "contact";
    contact?: { id: string; search: string };
    fresh?: boolean;
  }) => void;
}

/** Sends an approved WhatsApp template to the open chat or a contact. */
export function SendTemplateDialog({
  ref,
  contextConversation,
  contextSubscriber,
  isPaused,
  onSent
}: {
  ref?: Ref<SendTemplateDialogHandle>;
  /** The open chat, if any. */
  contextConversation: Conversation | null;
  contextSubscriber?: ConversationSubscriber | null;
  isPaused: boolean;
  onSent: () => Promise<unknown>;
}) {
  const activeOrganization = useOrganizationStore(
    (state) => state.activeOrganization
  );
  const { numbers, selectedPhoneNumberId } = useWhatsAppNumberContext();
  const { can } = useCurrentMembership();
  const contactLoadMoreRef = useRef<HTMLDivElement | null>(null);
  const [isTemplateModalOpen, setIsTemplateModalOpen] = useState(false);
  const [templateMode, setTemplateMode] = useState<"conversation" | "contact">(
    "conversation"
  );
  const [selectedContactId, setSelectedContactId] = useState("");
  const [contactSearch, setContactSearch] = useState("");
  const [templateMediaPickerOpen, setTemplateMediaPickerOpen] = useState(false);
  const [selectedTemplateId, setSelectedTemplateId] = useState("");
  // One mapping per template variable (body, header text, link and
  // copy-code buttons), resolved against the recipient when sending.
  const [templateMappings, setTemplateMappings] = useState<
    Record<string, VariableMapping>
  >({});
  const [templateButtonPayloads, setTemplateButtonPayloads] = useState<
    Record<string, string>
  >({});
  const [templateHeaderMedia, setTemplateHeaderMedia] =
    useState<MediaAsset | null>(null);
  // A new chat's number: the one picked at the top of the page, else the
  // default. "All numbers" (and phones, where the picker is hidden) used to
  // leave it empty, so the send failed; several numbers get a picker here.
  const [sendFromId, setSendFromId] = useState("");

  useImperativeHandle(
    ref,
    () => ({
      open: ({ mode, contact, fresh }) => {
        setTemplateMode(mode);
        setSendFromId("");
        if (contact) {
          // The picker searches; this makes sure the contact is in its list.
          setContactSearch(contact.search);
          setSelectedContactId(contact.id);
        }
        if (fresh) {
          setSelectedTemplateId("");
          setTemplateMappings({});
          setTemplateButtonPayloads({});
          setTemplateHeaderMedia(null);
        }
        setIsTemplateModalOpen(true);
      }
    }),
    []
  );

  const conversationSenderPhoneNumberId =
    contextConversation?.whatsappSender?.phoneNumberId;
  const replyWindow = useLiveReplyWindow(contextConversation?.replyWindow);

  const { data: templatesData, isLoading: isTemplatesLoading } = useQuery({
    // Same org-scoped key as the Templates page, refetched on open so a
    // just-approved template shows up.
    queryKey: ["templates", activeOrganization?._id],
    queryFn: () => getAllTemplates(),
    enabled:
      Boolean(activeOrganization?._id && isTemplateModalOpen) &&
      can("templates:view"),
    refetchOnMount: "always"
  });
  const {
    data: contactsData,
    isLoading: isContactsLoading,
    isFetchingNextPage: isFetchingMoreContacts,
    hasNextPage: hasMoreContacts,
    fetchNextPage: fetchMoreContacts
  } = useInfiniteQuery({
    queryKey: [
      "conversation-start-contacts",
      activeOrganization?._id,
      contactSearch
    ],
    queryFn: ({ pageParam }) =>
      getAllSubscribers({
        channel: "whatsapp",
        page: pageParam,
        limit: CONTACT_SEARCH_PAGE_SIZE,
        q: contactSearch
      }),
    initialPageParam: 1,
    getNextPageParam: (lastPage) => {
      const currentPage = lastPage.pagination.page;
      return currentPage < lastPage.pagination.totalPages
        ? currentPage + 1
        : undefined;
    },
    enabled:
      Boolean(activeOrganization?._id && isTemplateModalOpen) &&
      can("contacts:view")
  });

  useEffect(() => {
    const sentinel = contactLoadMoreRef.current;
    if (!sentinel || !hasMoreContacts || templateMode !== "contact") return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && !isFetchingMoreContacts) {
          fetchMoreContacts();
        }
      },
      { rootMargin: "120px 0px" }
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [
    fetchMoreContacts,
    hasMoreContacts,
    isFetchingMoreContacts,
    templateMode
  ]);

  const { mutate: sendTemplateMutate, isPending: isSendingTemplate } =
    useMutation({
      mutationFn: sendTemplateMessage,
      meta: { showToast: false },
      onSuccess: async () => {
        setIsTemplateModalOpen(false);
        setSelectedTemplateId("");
        setTemplateMappings({});
        setTemplateButtonPayloads({});
        setTemplateHeaderMedia(null);
        setSelectedContactId("");
        setTemplateMode("conversation");
        toast.success("Template sent.");
        await onSent();
      },
      onError: (error: AxiosError<{ message?: string }>) => {
        toast.error(
          error.response?.data?.message || "Template could not be sent."
        );
      }
    });

  const approvedTemplates = useMemo(
    () =>
      (templatesData?.data.templates || []).filter(
        (template) => template.status?.toUpperCase?.() === "APPROVED"
      ),
    [templatesData]
  );
  const whatsappContacts = useMemo(() => {
    const uniqueContacts = new Map<string, Subscriber>();
    contactsData?.pages
      .flatMap((page) => page.data.subscribers || [])
      .filter(
        (subscriber) =>
          subscriber.phoneNumber ||
          subscriber.waId ||
          subscriber.whatsappUsername
      )
      .forEach((subscriber) => uniqueContacts.set(subscriber._id, subscriber));
    return Array.from(uniqueContacts.values());
  }, [contactsData?.pages]);
  const selectedContact =
    whatsappContacts.find((contact) => contact._id === selectedContactId) ||
    null;
  const selectedTemplate =
    approvedTemplates.find((template) => template._id === selectedTemplateId) ||
    null;
  const selectedTemplateQuickReplies = useMemo(
    () => getTemplateQuickReplyButtons(selectedTemplate),
    [selectedTemplate]
  );
  const selectedTemplateMediaHeader = getTemplateMediaHeader(selectedTemplate);
  const linkedTemplateMediaId =
    selectedTemplate?.defaultMediaId ||
    selectedTemplateMediaHeader?.mediaId ||
    "";
  const {
    data: linkedTemplateMediaData,
    isLoading: isLinkedTemplateMediaLoading
  } = useQuery({
    queryKey: ["template-linked-media", linkedTemplateMediaId],
    queryFn: () => getMediaById(linkedTemplateMediaId),
    enabled:
      Boolean(
        isTemplateModalOpen &&
          selectedTemplateMediaHeader &&
          linkedTemplateMediaId
      ) && can("media:view"),
    staleTime: 60_000
  });
  const effectiveTemplateHeaderMedia =
    templateHeaderMedia || linkedTemplateMediaData?.data.media || null;
  const usableNumbers = numbers.filter(isUsableWhatsAppNumber);
  const pageNumberId = newChatSenderId(numbers, selectedPhoneNumberId);
  const templateSenderPhoneNumberId =
    templateMode === "contact"
      ? sendFromId || pageNumberId || undefined
      : conversationSenderPhoneNumberId;
  // A number sends only its own WhatsApp account's templates.
  const templateSenderWabaId =
    numbers.find(
      (number) => number.phoneNumberId === templateSenderPhoneNumberId
    )?.wabaId ||
    (templateMode === "contact"
      ? undefined
      : contextConversation?.whatsappSender?.wabaId);
  const senderTemplates = useMemo(
    () =>
      approvedTemplates.filter((template) =>
        isTemplateForAccount(template, templateSenderWabaId)
      ),
    [approvedTemplates, templateSenderWabaId]
  );
  const { data: templateTriggersData } = useQuery({
    queryKey: ["bot-canvas-triggers", templateSenderPhoneNumberId],
    queryFn: () => getBotCanvasTriggers(templateSenderPhoneNumberId as string),
    enabled:
      Boolean(
        isTemplateModalOpen &&
          templateSenderPhoneNumberId &&
          selectedTemplateQuickReplies.length
      ) && can("broadcasts:manage"),
    refetchOnMount: "always"
  });
  const templateTriggerKeys = useMemo(
    () => new Set(templateTriggersData?.data?.triggerKeys || []),
    [templateTriggersData?.data?.triggerKeys]
  );
  const templateSlots = useMemo(
    () => getTemplateVariableSlots(selectedTemplate?.components || []),
    [selectedTemplate?.components]
  );
  // Start each variable from its default whenever the template changes.
  useEffect(() => {
    setTemplateMappings(
      Object.fromEntries(
        templateSlots.map((slot) => [slot.id, defaultMappingForSlot(slot)])
      )
    );
  }, [templateSlots]);
  const templateRecipientContact =
    templateMode === "contact"
      ? selectedContact
      : contextSubscriber || contextConversation?.subscriberId || null;
  const templateSlotTexts = Object.fromEntries(
    templateSlots.map((slot) => [
      slot.id,
      resolveSlotValue(
        slot,
        templateMappings[slot.id],
        templateRecipientContact
      ).text
    ])
  );
  const templateRecipientPhone =
    templateMode === "contact"
      ? selectedContact?.phoneNumber || selectedContact?.waId || ""
      : contextConversation?.subscriberId?.phoneNumber ||
        contextConversation?.subscriberId?.waId ||
        "";
  // A customer with only a WhatsApp username has no phone; the template is
  // then addressed by contact and the server finds them.
  const templateRecipientSubscriberId =
    templateMode === "contact"
      ? selectedContact?._id || ""
      : contextConversation?.subscriberId?._id || "";
  const templateRecipientLabel =
    templateMode === "contact"
      ? whatsappContactLine(selectedContact)
      : subscriberHandle(contextConversation);

  const handleTemplateChange = (templateId: string) => {
    setSelectedTemplateId(templateId);
    setTemplateMappings({});
    // Starts from what the template already does when tapped.
    const template = approvedTemplates.find((item) => item._id === templateId);
    setTemplateButtonPayloads(savedButtonPayloads(template));
    setTemplateHeaderMedia(null);
  };

  const submitTemplate = () => {
    if (!selectedTemplate) {
      toast.error("Choose a template first.");
      return;
    }
    if (!isTemplateForAccount(selectedTemplate, templateSenderWabaId)) {
      toast.error("Pick one of this number's templates.");
      return;
    }

    if (templateMode === "contact" && !selectedContact) {
      toast.error("Choose who to send it to first.");
      return;
    }

    if (!templateRecipientPhone && !templateRecipientSubscriberId) {
      toast.error(
        templateMode === "contact"
          ? "This contact has no WhatsApp number."
          : "This chat has no WhatsApp number to send to."
      );
      return;
    }
    if (!templateSenderPhoneNumberId) {
      toast.error(
        templateMode === "contact"
          ? "Connect a WhatsApp number first. Then you can start a chat from it."
          : "This chat isn't linked to one of your WhatsApp numbers, so a template can't be sent from here."
      );
      return;
    }
    const missingSlot = templateSlots.find(
      (slot) => !isMappingComplete(templateMappings[slot.id])
    );
    if (missingSlot) {
      toast.error(`Fill ${missingSlot.label} before sending.`);
      return;
    }

    if (selectedTemplateMediaHeader && isLinkedTemplateMediaLoading) {
      toast.error("The template's picture or file is still loading.");
      return;
    }

    if (selectedTemplateMediaHeader && !effectiveTemplateHeaderMedia) {
      toast.error(
        `Select a ${selectedTemplateMediaHeader.format.toLowerCase()} for this template header.`
      );
      return;
    }
    const routing = quickReplyRoutesToSend({
      buttons: selectedTemplateQuickReplies.map(({ button, index }) => ({
        index,
        label: button.text || `Quick reply ${index + 1}`
      })),
      chosen: templateButtonPayloads,
      saved: savedButtonPayloads(selectedTemplate),
      availableKeys: templateTriggerKeys
    });
    if ("error" in routing) {
      toast.error(routing.error);
      return;
    }
    const quickReplyRoutes = routing.routes;

    sendTemplateMutate({
      ...(templateMode === "contact" && selectedContact
        ? { subscriberId: selectedContact._id }
        : templateRecipientPhone
          ? { phoneNumber: templateRecipientPhone }
          : { subscriberId: templateRecipientSubscriberId }),
      templateName: selectedTemplate.name,
      languageCode: selectedTemplate.language || "en_US",
      phoneNumberId: templateSenderPhoneNumberId,
      components: [
        ...buildTemplateComponents({
          template: selectedTemplate,
          variables: Object.fromEntries(
            templateSlots
              .filter((slot) => slot.scope === "body")
              .map((slot) => [slot.key, templateSlotTexts[slot.id]])
          ),
          buttonPayloads: {},
          headerMedia: effectiveTemplateHeaderMedia
        }),
        ...templateSlots
          .filter((slot) => slot.scope !== "body")
          .map((slot) =>
            slot.scope === "header"
              ? {
                  type: "header",
                  parameters: [
                    { type: "text", text: templateSlotTexts[slot.id] }
                  ]
                }
              : {
                  type: "button",
                  sub_type: slot.buttonSubType,
                  index: String(slot.buttonIndex),
                  parameters:
                    slot.buttonSubType === "copy_code"
                      ? [
                          {
                            type: "coupon_code",
                            coupon_code: templateSlotTexts[slot.id]
                          }
                        ]
                      : [{ type: "text", text: templateSlotTexts[slot.id] }]
                }
          )
      ],
      ...(quickReplyRoutes.length ? { quickReplyRoutes } : {})
    });
  };

  return (
    <>
      <Dialog
        open={isTemplateModalOpen}
        onOpenChange={(open) => {
          setIsTemplateModalOpen(open);
          if (!open) {
            setTemplateMode("conversation");
            setSelectedContactId("");
            setContactSearch("");
          }
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-hidden sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>
              {templateMode === "contact"
                ? "Start a WhatsApp chat"
                : "Send a template"}
            </DialogTitle>
            <DialogDescription>
              Send an approved template to{" "}
              {templateRecipientLabel || "this contact"}.
            </DialogDescription>
          </DialogHeader>

          <div className="max-h-[68vh] space-y-5 overflow-y-auto pr-1">
            {templateMode === "contact" && usableNumbers.length > 1 && (
              <div className="space-y-2">
                <Label>Send from</Label>
                <WhatsAppNumberSwitcher
                  includeAll={false}
                  className="w-full"
                  value={templateSenderPhoneNumberId}
                  onValueChange={(next) => {
                    if (next === templateSenderPhoneNumberId) return;
                    // Each number sends its own account's templates.
                    setSendFromId(next);
                    setSelectedTemplateId("");
                  }}
                />
              </div>
            )}
            {templateMode === "contact" && (
              <div className="space-y-2">
                <Label>Contact</Label>
                <div className="relative">
                  <Search className="absolute left-3 top-3 size-4 text-muted-foreground" />
                  <Input
                    value={contactSearch}
                    onChange={(event) => setContactSearch(event.target.value)}
                    placeholder="Search name or number"
                    className="pl-9"
                  />
                </div>
                <div className="max-h-56 overflow-y-auto rounded-md border bg-background p-1">
                  {isContactsLoading ? (
                    <div className="space-y-2 p-2">
                      {Array.from({ length: 4 }).map((_, index) => (
                        <Skeleton key={index} className="h-11" />
                      ))}
                    </div>
                  ) : whatsappContacts.length ? (
                    whatsappContacts.map((contact) => {
                      const selected = selectedContactId === contact._id;
                      const name = whatsappContactName(contact);
                      const line = whatsappContactLine(contact);
                      return (
                        <button
                          key={contact._id}
                          type="button"
                          disabled={isSendingTemplate}
                          onClick={() => setSelectedContactId(contact._id)}
                          className={cn(
                            "flex w-full cursor-pointer flex-col rounded-sm px-3 py-2 text-left text-sm transition hover:bg-muted",
                            selected && "bg-primary/10 text-primary"
                          )}
                        >
                          <span className="font-medium">{name}</span>
                          {line && line !== name && (
                            <span className="text-xs text-muted-foreground">
                              {line}
                            </span>
                          )}
                        </button>
                      );
                    })
                  ) : null}
                  <div ref={contactLoadMoreRef} className="h-px" />
                  {isFetchingMoreContacts && (
                    <div className="space-y-2 p-2">
                      {Array.from({ length: 3 }).map((_, index) => (
                        <Skeleton key={index} className="h-11" />
                      ))}
                    </div>
                  )}
                  {!hasMoreContacts && whatsappContacts.length > 0 && (
                    <p className="py-2 text-center text-xs text-muted-foreground">
                      That&apos;s everyone who matches.
                    </p>
                  )}
                </div>
                {!isContactsLoading && !whatsappContacts.length && (
                  <p className="text-sm text-muted-foreground">
                    No WhatsApp contacts found. Add or import contacts first.
                  </p>
                )}
              </div>
            )}
            <div className="space-y-2">
              <Label>Template</Label>
              <TemplatePickerList
                templates={senderTemplates}
                selectedId={selectedTemplate?.templateId}
                isLoading={isTemplatesLoading}
                onSelect={(template) => handleTemplateChange(template._id)}
                emptyText={
                  can("templates:view")
                    ? "No approved templates for this number yet."
                    : NO_TEMPLATE_ACCESS_TEXT
                }
              />
            </div>

            {selectedTemplate && (
              <>
                <div className="rounded-xl border bg-muted/30 p-4">
                  <div className="mb-3 flex flex-wrap items-center gap-2">
                    <Badge variant="outline">{selectedTemplate.category}</Badge>
                    <Badge variant="outline">{selectedTemplate.language}</Badge>
                    <Badge className="bg-emerald-100 text-emerald-700">
                      Approved
                    </Badge>
                  </div>
                  {selectedTemplateMediaHeader && (
                    <div className="mb-3 rounded-lg bg-white p-3 text-sm">
                      <div className="mb-2 flex items-center justify-between gap-3">
                        <div>
                          <p className="font-medium">
                            {selectedTemplateMediaHeader.format} header
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {linkedTemplateMediaId
                              ? "The template's own picture or file is used unless you change it."
                              : "Choose a picture or file for this send."}
                          </p>
                        </div>
                        <div className="flex shrink-0 gap-1.5">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={isSendingTemplate}
                            onClick={() => setTemplateMediaPickerOpen(true)}
                          >
                            {effectiveTemplateHeaderMedia
                              ? "Replace media"
                              : "Choose media"}
                          </Button>
                          {mediaKindOf(selectedTemplateMediaHeader.format) && (
                            <MediaUploadButton
                              kind={
                                mediaKindOf(selectedTemplateMediaHeader.format)!
                              }
                              whatsappDocsOnly
                              disabled={isSendingTemplate}
                              onUploaded={setTemplateHeaderMedia}
                            />
                          )}
                        </div>
                      </div>
                      {isLinkedTemplateMediaLoading ? (
                        <div className="flex items-center gap-2 rounded-lg bg-muted p-3 text-xs text-muted-foreground">
                          <Loader2 className="size-4 animate-spin" />
                          Loading linked media...
                        </div>
                      ) : effectiveTemplateHeaderMedia ? (
                        <div className="flex items-center gap-3 rounded-lg bg-muted p-2">
                          {effectiveTemplateHeaderMedia.fileType === "image" ? (
                            <img
                              src={effectiveTemplateHeaderMedia.cloudinaryUrl}
                              alt={effectiveTemplateHeaderMedia.name}
                              className="size-12 rounded-md object-cover"
                            />
                          ) : effectiveTemplateHeaderMedia.fileType ===
                            "video" ? (
                            <video
                              src={effectiveTemplateHeaderMedia.cloudinaryUrl}
                              className="size-12 rounded-md object-cover"
                              muted
                            />
                          ) : (
                            <div className="flex size-12 items-center justify-center rounded-md bg-white">
                              <FileText className="size-5 text-primary" />
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <p
                              className="truncate font-medium"
                              title={effectiveTemplateHeaderMedia.name}
                            >
                              {effectiveTemplateHeaderMedia.name}
                            </p>
                            <p className="text-xs capitalize text-muted-foreground">
                              {effectiveTemplateHeaderMedia.fileType}
                              {!templateHeaderMedia && linkedTemplateMediaId
                                ? " · linked to template"
                                : ""}
                            </p>
                          </div>
                          {templateHeaderMedia && (
                            <button
                              type="button"
                              className="cursor-pointer text-muted-foreground hover:text-foreground"
                              onClick={() => setTemplateHeaderMedia(null)}
                              title={
                                linkedTemplateMediaId
                                  ? "Use linked template media"
                                  : "Remove selected media"
                              }
                            >
                              <X className="size-4" />
                            </button>
                          )}
                        </div>
                      ) : null}
                    </div>
                  )}
                  <WhatsAppPreview
                    components={selectedTemplate.components}
                    variableValues={templateSlotTexts}
                    mediaUrl={effectiveTemplateHeaderMedia?.cloudinaryUrl}
                    mediaName={effectiveTemplateHeaderMedia?.name}
                  />

                  {templateSlots.length ? (
                    <div className="mt-4 space-y-3 border-t pt-4">
                      <div>
                        <Label>Variables</Label>
                        <p className="text-sm text-muted-foreground">
                          Contact fields are filled from{" "}
                          {templateRecipientContact?.firstName ||
                            "this contact"}
                          ; fixed text is sent as typed.
                        </p>
                      </div>
                      <VariableMappingRows
                        slots={templateSlots}
                        mappings={templateMappings}
                        showMissing
                        onChange={(slotId, mapping) =>
                          setTemplateMappings((current) => ({
                            ...current,
                            [slotId]: mapping
                          }))
                        }
                      />
                    </div>
                  ) : null}

                  {selectedTemplateQuickReplies.length ? (
                    <div className="mt-4 space-y-3 border-t pt-4">
                      <div>
                        <Label>What each button does</Label>
                        <p className="text-sm text-muted-foreground">
                          Optional. Choose what the bot does when the customer
                          taps each button, or leave them empty and their
                          replies land in your inbox.
                        </p>
                      </div>
                      <div className="grid gap-3 sm:grid-cols-2">
                        {selectedTemplateQuickReplies.map(
                          ({ button, index }) => (
                            <div
                              key={`${button.text}-${index}`}
                              className="space-y-2"
                            >
                              <Label>{button.text}</Label>
                              <Select
                                value={
                                  templateButtonPayloads[String(index)] ||
                                  NO_BOT_STEP
                                }
                                disabled={isSendingTemplate}
                                onValueChange={(value) =>
                                  setTemplateButtonPayloads((current) => ({
                                    ...current,
                                    [String(index)]:
                                      value === NO_BOT_STEP ? "" : value
                                  }))
                                }
                              >
                                <SelectTrigger className="w-full">
                                  <SelectValue placeholder="Reply lands in the inbox" />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value={NO_BOT_STEP}>
                                    Nothing: reply lands in the inbox
                                  </SelectItem>
                                  {/* A saved choice stays listed even when
                                      the bot list can't be read here. */}
                                  {(() => {
                                    const saved =
                                      templateButtonPayloads[String(index)];
                                    const listed = (
                                      templateTriggersData?.data?.triggers || []
                                    ).some(
                                      (trigger) => trigger.triggerKey === saved
                                    );
                                    return saved && !listed ? (
                                      <SelectItem value={saved}>
                                        As set on the template
                                      </SelectItem>
                                    ) : null;
                                  })()}
                                  {(
                                    templateTriggersData?.data?.triggers || []
                                  ).map((trigger) => (
                                    <SelectItem
                                      key={trigger.triggerKey}
                                      value={trigger.triggerKey}
                                    >
                                      {trigger.name}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>
                          )
                        )}
                      </div>
                    </div>
                  ) : null}
                </div>
              </>
            )}
          </div>

          <DialogFooter className="items-center">
            {(templateMode === "contact" || !replyWindow?.isOpen) && (
              <p className="mr-auto text-xs text-muted-foreground">
                Templates can be sent any time, even after 24 hours.
              </p>
            )}
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsTemplateModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={!selectedTemplate || isSendingTemplate || isPaused}
              onClick={submitTemplate}
            >
              {isSendingTemplate ? (
                <Loader2 className="mr-2 size-4 animate-spin" />
              ) : (
                <Send className="mr-2 size-4" />
              )}
              Send template
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <MediaPickerDialog
        open={templateMediaPickerOpen}
        selectedMediaId={effectiveTemplateHeaderMedia?._id}
        requiredType={selectedTemplateMediaHeader?.format}
        incompatibleHint="Image templates support JPG or PNG"
        whatsappDocsOnly
        onOpenChange={setTemplateMediaPickerOpen}
        onSelect={(media) => {
          setTemplateHeaderMedia(media);
          setTemplateMediaPickerOpen(false);
        }}
      />
    </>
  );
}
