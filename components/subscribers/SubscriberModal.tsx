import { Fragment, useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Plus, X } from "lucide-react";

import { getSubscriberCampaignTouches } from "@/client-api/functions/campaigns";
import {
  Subscriber,
  SubscriberPayload
} from "@/client-api/types/subscribers.type";
import type { Tag } from "@/client-api/types/tags.type";
import { TagPicker, WhatchingTagLabel } from "@/components/contacts/TagPicker";
import { BroadcastsControl } from "@/components/subscribers/BroadcastsControl";
import { OffersStoppedControl } from "@/components/subscribers/OffersStoppedControl";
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
import PhoneNumberInput, {
  buildInternationalPhoneNumber
} from "@/components/ui/phone-number-input";
import { customFieldRows, storeOptInText } from "@/lib/contactText";
import { formatDate } from "@/lib/displayFormat";
import { formatPhoneNumber, formatWhatsAppUsername } from "@/lib/inbox";

interface SubscriberModalProps {
  open: boolean;
  subscriber?: Subscriber | null;
  isSaving: boolean;
  /** The workspace's tags (names, or full tags with Whatching's marked). */
  availableTags?: Array<string | Tag>;
  onOpenChange: (open: boolean) => void;
  onSave: (payload: SubscriberPayload) => void;
  /** Creates a tag from the picker. */
  onCreateTag?: (name: string) => Promise<unknown>;
  isCreatingTag?: boolean;
}

const asTag = (tag: string | Tag): Tag =>
  typeof tag === "string" ? ({ id: tag, _id: tag, name: tag } as Tag) : tag;

export default function SubscriberModal({
  open,
  subscriber,
  isSaving,
  availableTags = [],
  onOpenChange,
  onSave,
  onCreateTag,
  isCreatingTag
}: SubscriberModalProps) {
  const [phoneNumber, setPhoneNumber] = useState("");
  const [countryCode, setCountryCode] = useState("+91");
  const [countryIso, setCountryIso] = useState("IN");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [selectedTags, setSelectedTags] = useState<string[]>([]);

  useEffect(() => {
    if (!open) return;
    setPhoneNumber("");
    setCountryCode("+91");
    setCountryIso("IN");
    setFirstName(subscriber?.firstName || "");
    setLastName(subscriber?.lastName || "");
    setSelectedTags(subscriber?.tags || []);
  }, [subscriber, open]);

  const { data: campaignTouchesData } = useQuery({
    queryKey: ["subscriber-campaign-touches", subscriber?._id],
    queryFn: () => getSubscriberCampaignTouches(subscriber!._id),
    enabled: open && Boolean(subscriber?._id)
  });
  const campaignSources = campaignTouchesData?.data.campaignSources || [];
  const campaignTouches = campaignTouchesData?.data.touches || [];

  const tags = availableTags.map(asTag);
  const tagByName = new Map(tags.map((tag) => [tag.name.toLowerCase(), tag]));

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    onSave({
      phoneNumber: subscriber
        ? subscriber.phoneNumber || ""
        : buildInternationalPhoneNumber(countryCode, phoneNumber),
      countryIso: subscriber ? undefined : countryIso,
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      tags: selectedTags
    });
  };

  // Shown only: saving this form leaves custom fields as they are.
  const customFields = subscriber ? customFieldRows(subscriber.metadata) : [];
  const whatsapp =
    formatPhoneNumber(subscriber?.phoneNumber) ||
    formatWhatsAppUsername(subscriber?.whatsappUsername);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>
            {subscriber ? "Edit contact" : "Add contact"}
          </DialogTitle>
          {storeOptInText(subscriber?.optInSource) ? (
            <DialogDescription>
              {storeOptInText(subscriber?.optInSource)}
            </DialogDescription>
          ) : (
            <DialogDescription className="sr-only">
              {subscriber
                ? "Change the contact's name and tags."
                : "Add someone by their WhatsApp number."}
            </DialogDescription>
          )}
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          {subscriber ? (
            whatsapp && (
              <div>
                <p className="text-sm font-medium">
                  {subscriber.phoneNumber
                    ? "WhatsApp number"
                    : "WhatsApp username"}
                </p>
                <p className="mt-1 text-sm">{whatsapp}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {subscriber.phoneNumber
                    ? "This is how WhatsApp knows them, so it can't be changed."
                    : "This customer hasn't shared their phone number."}
                </p>
              </div>
            )
          ) : (
            <div>
              <Label htmlFor="contact-phone">WhatsApp number</Label>
              <div className="mt-2">
                <PhoneNumberInput
                  id="contact-phone"
                  countryCode={countryCode}
                  countryIso={countryIso}
                  phoneNumber={phoneNumber}
                  onCountryCodeChange={setCountryCode}
                  onCountryIsoChange={setCountryIso}
                  onPhoneNumberChange={setPhoneNumber}
                  placeholder="98765 43210"
                />
              </div>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="contact-first-name">First name</Label>
              <Input
                id="contact-first-name"
                value={firstName}
                onChange={(event) => setFirstName(event.target.value)}
                placeholder="Emma"
                className="mt-2"
              />
            </div>
            <div>
              <Label htmlFor="contact-last-name">Last name</Label>
              <Input
                id="contact-last-name"
                value={lastName}
                onChange={(event) => setLastName(event.target.value)}
                placeholder="Brown"
                className="mt-2"
              />
            </div>
          </div>

          <div>
            <p className="text-sm font-medium">Tags</p>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              {selectedTags.map((name) => (
                <span
                  key={name}
                  className="inline-flex items-center gap-1 rounded-sm bg-muted py-0.5 pr-0.5 pl-2 text-xs"
                >
                  {name}
                  {tagByName.get(name.toLowerCase())?.addedByWhatching && (
                    <WhatchingTagLabel className="bg-white" />
                  )}
                  <button
                    type="button"
                    aria-label={`Remove ${name}`}
                    onClick={() =>
                      setSelectedTags((current) =>
                        current.filter((item) => item !== name)
                      )
                    }
                    className="flex size-5 cursor-pointer items-center justify-center rounded-sm text-muted-foreground hover:bg-white hover:text-foreground"
                  >
                    <X className="size-3" />
                  </button>
                </span>
              ))}
              <TagPicker
                tags={tags}
                value={selectedTags}
                onChange={setSelectedTags}
                onCreate={onCreateTag}
                isCreating={isCreatingTag}
                trigger={
                  <Button type="button" variant="outline" size="sm">
                    <Plus className="size-3.5" />
                    {selectedTags.length ? "Add or remove" : "Add tags"}
                  </Button>
                }
              />
            </div>
          </div>

          {subscriber && subscriber.phoneNumber && (
            <div className="space-y-2">
              <BroadcastsControl
                subscriberId={subscriber._id}
                initial={{
                  broadcastEligibility: subscriber.broadcastEligibility,
                  broadcastEligibilityReason:
                    subscriber.broadcastEligibilityReason,
                  broadcastEligibilityMode: subscriber.broadcastEligibilityMode
                }}
              />
              <OffersStoppedControl
                subscriberId={subscriber._id}
                initial={{
                  offersStopped: subscriber.offersStopped,
                  offersStoppedReason: subscriber.offersStoppedReason
                }}
              />
            </div>
          )}

          {customFields.length > 0 && (
            <div className="space-y-2 rounded-sm border p-3">
              <p className="text-sm font-medium">Custom fields</p>
              <dl className="grid grid-cols-[minmax(0,auto)_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-sm">
                {customFields.map(([key, value]) => (
                  <Fragment key={key}>
                    <dt className="truncate text-muted-foreground" title={key}>
                      {key}
                    </dt>
                    <dd className="break-words">{value}</dd>
                  </Fragment>
                ))}
              </dl>
            </div>
          )}

          {subscriber &&
            (campaignSources.length > 0 || campaignTouches.length > 0) && (
              <div className="space-y-2 rounded-sm border p-3">
                <p className="text-sm font-medium">Came from (ads)</p>
                {campaignSources.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {campaignSources.map((source) => (
                      <span
                        key={source.sourceId}
                        className="inline-flex items-center rounded-sm bg-muted px-2 py-1 text-xs"
                      >
                        {source.label} ({source.touchCount})
                      </span>
                    ))}
                  </div>
                )}
                {campaignTouches.length > 0 && (
                  <ul className="max-h-32 space-y-1 overflow-y-auto text-xs text-muted-foreground">
                    {campaignTouches.map((touch) => (
                      <li key={touch._id}>
                        {formatDate(touch.occurredAt)} —{" "}
                        {touch.headline || touch.sourceId}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              isLoading={isSaving}
              disabled={!subscriber && !phoneNumber.trim()}
            >
              {subscriber ? "Save" : "Add contact"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
