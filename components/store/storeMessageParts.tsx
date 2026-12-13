import { useState } from "react";

import type {
  StoreConnection,
  StoreCustomStatusRule,
  StoreOrderStatus,
  StoreTemplateChoice
} from "@/client-api/types/stores.type";
import { useStoreSettings } from "@/components/store/useStoreSettings";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from "@/components/ui/select";
import { humanizeStatus, unavailableCustomStatuses } from "@/lib/store";

/** Shared by the order message cards (StoreOrderMessagesTab). */
export type StoreTemplateLists = {
  options: StoreTemplateChoice[];
  allTemplates: StoreTemplateChoice[];
};

// The API takes exactly these fields per rule (anything else is refused).
export const cleanRule = (
  rule: StoreCustomStatusRule
): StoreCustomStatusRule => ({
  status: rule.status,
  statusLabel: rule.statusLabel || undefined,
  enabled: rule.enabled !== false,
  templateName: rule.templateName || null,
  templateLanguage: rule.templateName ? rule.templateLanguage || null : null
});

/** Which order status counts as shipped; it triggers "Order shipped". */
export function ShippedStatusPicker({
  connection,
  statuses,
  statusesError,
  canManage
}: {
  connection: StoreConnection;
  statuses: StoreOrderStatus[];
  statusesError?: string | null;
  canManage: boolean;
}) {
  const { save } = useStoreSettings(connection.id);
  const [error, setError] = useState<string | null>(null);
  const current = connection.settings?.shippedStatuses?.[0] || "completed";
  const reserved = unavailableCustomStatuses();
  const options = statuses.filter((status) => !reserved.has(status.slug));
  if (!options.some((status) => status.slug === current)) {
    options.unshift({ slug: current, name: humanizeStatus(current) });
  }
  return (
    <div className="space-y-1.5">
      <Label htmlFor="store-shipped-status" className="text-xs">
        Send when an order is marked
      </Label>
      <Select
        value={current}
        disabled={!canManage}
        onValueChange={async (slug) => {
          const problem = await save({ shippedStatuses: [slug] });
          setError(problem);
        }}
      >
        <SelectTrigger id="store-shipped-status" className="w-full bg-white">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((status) => (
            <SelectItem key={status.slug} value={status.slug}>
              {status.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {(error || statusesError) && (
        <p className="text-xs text-muted-foreground">
          {error || statusesError}
        </p>
      )}
    </div>
  );
}
