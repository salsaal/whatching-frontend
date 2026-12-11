import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AxiosError } from "axios";
import { toast } from "sonner";

import {
  getBillingProfile,
  updateBillingProfile
} from "@/client-api/functions/organizations";
import type { BillingProfile } from "@/client-api/types/organizations.type";
import { Button } from "@/components/ui/button";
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
import { Textarea } from "@/components/ui/textarea";
import {
  emptyBillingProfile,
  humanizeBillingMessage,
  indiaStates,
  validateBillingProfile
} from "@/lib/billing";

type FieldKey = keyof ReturnType<typeof validateBillingProfile>;

const normalizeBillingProfile = (profile: BillingProfile): BillingProfile => ({
  legalName: profile.legalName.trim(),
  billingEmail: profile.billingEmail.trim(),
  address: profile.address.trim(),
  state: profile.state.trim(),
  pinCode: profile.pinCode.trim(),
  gstin: profile.gstin?.trim().toUpperCase() || ""
});

/**
 * The invoice details (GST billing profile). Saves itself; `onSaved` runs
 * after a save (the dialog closes, a checkout carries on).
 */
export default function BillingProfileForm({
  onSaved,
  saveLabel = "Save invoice details"
}: {
  onSaved?: () => void;
  saveLabel?: string;
} = {}) {
  const queryClient = useQueryClient();
  const [profile, setProfile] = useState<BillingProfile>(emptyBillingProfile);
  const [touched, setTouched] = useState(false);
  // A field's error shows once that field was left, or after a save try.
  const [visited, setVisited] = useState<Partial<Record<FieldKey, boolean>>>(
    {}
  );
  const [triedSave, setTriedSave] = useState(false);
  const [result, setResult] = useState<
    { kind: "saved" } | { kind: "error"; message: string } | null
  >(null);

  const { data, isLoading } = useQuery({
    queryKey: ["billing-profile"],
    queryFn: getBillingProfile
  });

  useEffect(() => {
    const backendProfile = data?.data.billingProfile;
    if (backendProfile && !touched) {
      setProfile({
        legalName: backendProfile.legalName || "",
        billingEmail: backendProfile.billingEmail || "",
        address: backendProfile.address || "",
        state: backendProfile.state || "",
        pinCode: backendProfile.pinCode || "",
        gstin: backendProfile.gstin || ""
      });
    }
  }, [data, touched]);

  const validation = validateBillingProfile(profile);
  const hasErrors = Object.values(validation).some(Boolean);
  const errorFor = (key: FieldKey) =>
    triedSave || visited[key] ? validation[key] : undefined;
  const visit = (key: FieldKey) =>
    setVisited((current) => ({ ...current, [key]: true }));

  const { mutate: saveProfile, isPending: isSaving } = useMutation({
    mutationFn: (payload: BillingProfile) => updateBillingProfile(payload),
    meta: { showToast: false },
    onSuccess: () => {
      toast.success("Invoice details saved.");
      setResult({ kind: "saved" });
      setTouched(false);
      queryClient.invalidateQueries({ queryKey: ["billing-profile"] });
      queryClient.invalidateQueries({ queryKey: ["store-addon-offer"] });
      onSaved?.();
    },
    onError: (error) => {
      const message = humanizeBillingMessage(
        (error as AxiosError<{ message?: string }>).response?.data?.message ||
          "Your invoice details couldn't be saved. Please try again."
      );
      setResult({ kind: "error", message });
      toast.error(message);
    }
  });

  const save = () => {
    setTriedSave(true);
    if (hasErrors) return;
    setResult(null);
    saveProfile(normalizeBillingProfile(profile));
  };

  const updateField = (key: keyof BillingProfile, value: string) => {
    setTouched(true);
    setResult(null);
    setProfile((current) => ({ ...current, [key]: value }));
  };

  if (isLoading) {
    return (
      <div className="grid gap-4 md:grid-cols-2">
        {Array.from({ length: 4 }).map((_, index) => (
          <Skeleton key={index} className="h-16" />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="billing-legal-name">Legal name *</Label>
          <Input
            id="billing-legal-name"
            placeholder="Acme Private Limited"
            value={profile.legalName}
            onChange={(event) => updateField("legalName", event.target.value)}
            onBlur={() => visit("legalName")}
            aria-invalid={Boolean(errorFor("legalName"))}
          />
          {errorFor("legalName") && (
            <p className="text-xs text-destructive">{errorFor("legalName")}</p>
          )}
        </div>

        <div className="space-y-2">
          <Label htmlFor="billing-email">Billing email *</Label>
          <Input
            id="billing-email"
            type="email"
            placeholder="billing@example.com"
            value={profile.billingEmail}
            onChange={(event) =>
              updateField("billingEmail", event.target.value)
            }
            onBlur={() => visit("billingEmail")}
            aria-invalid={Boolean(errorFor("billingEmail"))}
          />
          {errorFor("billingEmail") && (
            <p className="text-xs text-destructive">
              {errorFor("billingEmail")}
            </p>
          )}
        </div>

        <div className="space-y-2">
          <Label htmlFor="billing-state">State *</Label>
          <Select
            value={profile.state}
            onValueChange={(value) => {
              visit("state");
              updateField("state", value);
            }}
          >
            <SelectTrigger
              id="billing-state"
              className="h-11 w-full"
              onBlur={() => visit("state")}
              aria-invalid={Boolean(errorFor("state"))}
            >
              <SelectValue placeholder="Select state" />
            </SelectTrigger>
            <SelectContent className="max-h-72">
              {indiaStates.map((state) => (
                <SelectItem key={state} value={state}>
                  {state}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {errorFor("state") && (
            <p className="text-xs text-destructive">{errorFor("state")}</p>
          )}
        </div>

        <div className="space-y-2">
          <Label htmlFor="billing-pincode">PIN code *</Label>
          <Input
            id="billing-pincode"
            inputMode="numeric"
            maxLength={6}
            placeholder="560001"
            value={profile.pinCode}
            onChange={(event) => updateField("pinCode", event.target.value)}
            onBlur={() => visit("pinCode")}
            aria-invalid={Boolean(errorFor("pinCode"))}
          />
          {errorFor("pinCode") && (
            <p className="text-xs text-destructive">{errorFor("pinCode")}</p>
          )}
        </div>

        <div className="space-y-2 md:col-span-2">
          <Label htmlFor="billing-address">Billing address *</Label>
          <Textarea
            id="billing-address"
            placeholder="12 MG Road, Bengaluru"
            className="max-h-[180px] min-h-24 resize-y overflow-y-auto"
            value={profile.address}
            onChange={(event) => updateField("address", event.target.value)}
            onBlur={() => visit("address")}
            aria-invalid={Boolean(errorFor("address"))}
          />
          {errorFor("address") && (
            <p className="text-xs text-destructive">{errorFor("address")}</p>
          )}
        </div>

        <div className="space-y-2 md:col-span-2">
          <Label htmlFor="billing-gstin">GSTIN (optional)</Label>
          <Input
            id="billing-gstin"
            placeholder="29ABCDE1234F1Z5"
            value={profile.gstin || ""}
            onChange={(event) => updateField("gstin", event.target.value)}
            onBlur={() => visit("gstin")}
            aria-invalid={Boolean(errorFor("gstin"))}
          />
          {errorFor("gstin") && (
            <p className="text-xs text-destructive">{errorFor("gstin")}</p>
          )}
        </div>
      </div>

      {result?.kind === "error" && (
        <p role="alert" className="text-sm text-destructive">
          {result.message}
        </p>
      )}
      {triedSave && hasErrors && (
        <p className="text-sm text-destructive">
          Please fix the details marked above.
        </p>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="button"
          isLoading={isSaving}
          disabled={isSaving}
          onClick={save}
        >
          {saveLabel}
        </Button>
        {result?.kind === "saved" && (
          <p role="status" className="text-sm text-primary">
            Saved.
          </p>
        )}
      </div>
    </div>
  );
}
