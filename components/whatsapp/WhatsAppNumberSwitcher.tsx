import { useQuery } from "@tanstack/react-query";
import { MessageSquareText, Settings2 } from "lucide-react";
import { useEffect, useMemo } from "react";
import { useRouter } from "next/router";

import { getWhatsAppPhoneNumbers } from "@/client-api/functions/organizations";
import { WhatsAppPhoneNumber } from "@/client-api/types/organizations.type";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectSeparator,
  SelectTrigger,
  SelectValue
} from "@/components/ui/select";
import { isPaymentBlocked } from "@/components/whatsapp/PaymentBlockedCallout";
import { useCurrentMembership } from "@/hooks/useCurrentMembership";
import { cn } from "@/lib/utils";
import { useOrganizationStore } from "@/stores/organizationStore";

export const ALL_WHATSAPP_NUMBERS = "all";
/** The "Manage numbers" item: opens the numbers list, never a selection. */
export const MANAGE_WHATSAPP_NUMBERS = "__manage__";

export const isUsableWhatsAppNumber = (number: WhatsAppPhoneNumber) =>
  number.status === "active" && number.connectionStatus === "ready";

export const getDefaultUsableWhatsAppNumber = (
  numbers: WhatsAppPhoneNumber[]
) =>
  numbers.find(
    (number) => number.isDefault && isUsableWhatsAppNumber(number)
  ) ||
  numbers.find(isUsableWhatsAppNumber) ||
  null;

/**
 * The number a new chat is sent from: the one picked at the top of the page
 * when it can send, else the default (also for "All numbers").
 */
export const newChatSenderId = (
  numbers: WhatsAppPhoneNumber[],
  selectedPhoneNumberId: string
) =>
  (selectedPhoneNumberId !== ALL_WHATSAPP_NUMBERS &&
  numbers.some(
    (number) =>
      number.phoneNumberId === selectedPhoneNumberId &&
      isUsableWhatsAppNumber(number)
  )
    ? selectedPhoneNumberId
    : getDefaultUsableWhatsAppNumber(numbers)?.phoneNumberId) || undefined;

export function useWhatsAppNumberContext() {
  const activeOrganization = useOrganizationStore(
    (state) => state.activeOrganization
  );
  const selectedByOrg = useOrganizationStore(
    (state) => state.selectedWhatsAppPhoneNumberByOrg
  );
  const setSelected = useOrganizationStore(
    (state) => state.setSelectedWhatsAppPhoneNumber
  );
  const organizationId = activeOrganization?._id || "";
  // Used by the layout on every page, so the request must respect the
  // permission (and wait for membership to load, when can() is false).
  const { can } = useCurrentMembership();
  const canViewNumbers = can("whatsapp_numbers:view");
  const query = useQuery({
    queryKey: ["whatsapp-phone-numbers", organizationId],
    queryFn: getWhatsAppPhoneNumbers,
    enabled: Boolean(organizationId) && canViewNumbers,
    refetchOnMount: "always",
    refetchOnWindowFocus: true
  });
  const numbers = useMemo(
    () => query.data?.data.phoneNumbers || [],
    [query.data?.data.phoneNumbers]
  );
  // Without the permission there's no list to pick from, so everything
  // falls back to "all numbers" rather than a stale saved selection.
  const selectedPhoneNumberId = canViewNumbers
    ? selectedByOrg[organizationId] || ALL_WHATSAPP_NUMBERS
    : ALL_WHATSAPP_NUMBERS;
  const selectedNumber =
    numbers.find((number) => number.phoneNumberId === selectedPhoneNumberId) ||
    null;
  const defaultNumber = getDefaultUsableWhatsAppNumber(numbers);

  useEffect(() => {
    if (!organizationId || !query.isSuccess) return;
    if (
      selectedPhoneNumberId !== ALL_WHATSAPP_NUMBERS &&
      !numbers.some(
        (number) =>
          number.phoneNumberId === selectedPhoneNumberId &&
          isUsableWhatsAppNumber(number)
      )
    ) {
      setSelected(
        organizationId,
        defaultNumber?.phoneNumberId || ALL_WHATSAPP_NUMBERS
      );
    }
  }, [
    defaultNumber?.phoneNumberId,
    numbers,
    organizationId,
    query.isSuccess,
    selectedPhoneNumberId,
    setSelected
  ]);

  return {
    ...query,
    canViewNumbers,
    summary: query.data?.data,
    numbers,
    selectedPhoneNumberId,
    selectedNumber,
    defaultNumber,
    effectiveNumber: selectedNumber || defaultNumber,
    setSelectedPhoneNumberId: (phoneNumberId: string) =>
      organizationId && setSelected(organizationId, phoneNumberId)
  };
}

/** A number's name (Meta's verified name), else the number itself. */
const numberName = (number: WhatsAppPhoneNumber) =>
  number.verifiedName || number.displayPhoneNumber || "WhatsApp number";

/** Green when it can send, amber at medium quality, red when blocked. */
const numberDot = (number: WhatsAppPhoneNumber) => {
  const quality = (number.qualityRating || "").toUpperCase();
  if (isPaymentBlocked(number) || quality === "RED") {
    return { className: "bg-red-500", label: "Can't send right now" };
  }
  if (quality === "YELLOW") {
    return { className: "bg-amber-500", label: "Medium quality" };
  }
  return { className: "bg-emerald-500", label: "Sending normally" };
};

/**
 * Which WhatsApp number a page shows: "All numbers" first, then each
 * usable number with its name and number on two lines (cut short, the full
 * text on hover) and a status dot. Pages that filter by number put it in
 * their own header (Conversations, Broadcasts).
 */
export function WhatsAppNumberSwitcher({
  className,
  includeAll = true,
  value,
  onValueChange,
  showManage = false,
  prefix
}: {
  className?: string;
  includeAll?: boolean;
  value?: string;
  onValueChange?: (value: string) => void;
  showManage?: boolean;
  /** Words before the number, e.g. "Templates for:". */
  prefix?: string;
}) {
  const router = useRouter();
  const {
    numbers,
    selectedPhoneNumberId,
    setSelectedPhoneNumberId,
    isLoading,
    canViewNumbers
  } = useWhatsAppNumberContext();
  const currentValue = value ?? selectedPhoneNumberId;
  const usableNumbers = numbers.filter(isUsableWhatsAppNumber);
  const current = usableNumbers.find(
    (number) => number.phoneNumberId === currentValue
  );

  if (!canViewNumbers) return null;

  return (
    <Select
      value={currentValue}
      onValueChange={(nextValue) => {
        // Radix Select items have no onSelect: "Manage numbers" arrives
        // here and goes to the numbers list without changing the value.
        if (nextValue === MANAGE_WHATSAPP_NUMBERS) {
          void router.push("/overview#whatsapp-numbers");
          return;
        }
        if (onValueChange) onValueChange(nextValue);
        else setSelectedPhoneNumberId(nextValue);
      }}
      disabled={isLoading || (!includeAll && usableNumbers.length === 0)}
    >
      <SelectTrigger
        className={cn("w-auto max-w-72 min-w-44 bg-white", className)}
        aria-label={prefix ? `${prefix} WhatsApp number` : "WhatsApp number"}
        title={
          current
            ? `${numberName(current)} · ${current.displayPhoneNumber || ""}`
            : undefined
        }
      >
        <MessageSquareText className="size-4 shrink-0 text-emerald-600" />
        {prefix && (
          <span className="shrink-0 text-muted-foreground">{prefix}</span>
        )}
        <SelectValue
          placeholder={isLoading ? "Loading numbers..." : "Choose a number"}
        >
          <span className="truncate">
            {currentValue === ALL_WHATSAPP_NUMBERS
              ? "All numbers"
              : current
                ? numberName(current)
                : undefined}
          </span>
        </SelectValue>
      </SelectTrigger>
      <SelectContent className="max-w-80">
        {includeAll && (
          <SelectItem value={ALL_WHATSAPP_NUMBERS}>All numbers</SelectItem>
        )}
        {includeAll && usableNumbers.length > 0 && <SelectSeparator />}
        {usableNumbers.map((number) => {
          const dot = numberDot(number);
          const name = numberName(number);
          return (
            <SelectItem
              key={number.id}
              value={number.phoneNumberId}
              title={`${name}${number.verifiedName && number.displayPhoneNumber ? ` · ${number.displayPhoneNumber}` : ""}`}
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <span
                  className={cn("size-2 shrink-0 rounded-full", dot.className)}
                  aria-label={dot.label}
                />
                <span className="min-w-0">
                  <span className="block max-w-60 truncate">{name}</span>
                  {number.verifiedName && number.displayPhoneNumber && (
                    <span className="block max-w-60 truncate text-xs text-muted-foreground">
                      {number.displayPhoneNumber}
                      {number.isDefault ? " · default" : ""}
                    </span>
                  )}
                </span>
              </span>
            </SelectItem>
          );
        })}
        {showManage && (
          <>
            <SelectSeparator />
            <SelectItem value={MANAGE_WHATSAPP_NUMBERS}>
              <Settings2 className="size-4" />
              Manage numbers
            </SelectItem>
          </>
        )}
      </SelectContent>
    </Select>
  );
}
