import { X } from "lucide-react";
import { type FormEvent, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export const MAX_PAYMENT_METHODS = 5;
/** Shopify: names besides its own cash on delivery, up to 10 of 60 characters. */
export const MAX_SHOPIFY_COD_NAMES = 10;
const MAX_SHOPIFY_COD_NAME_LENGTH = 60;
// The same shape the API accepts for a payment method's code.
const METHOD_PATTERN = /^[a-z0-9][a-z0-9_-]{0,39}$/;

/**
 * The payment methods that count as cash on delivery: chips to remove, and
 * a field to add one. WooCommerce (`codes`): its payment method codes, at
 * least one. Shopify (`names`): payment names besides Shopify's own cash on
 * delivery, which always counts and isn't shown. `onSave` resolves to the
 * API's reason when a change is refused.
 */
export function StoreCodPaymentMethods({
  methods,
  kind = "codes",
  canManage,
  isSaving,
  onSave,
  onError
}: {
  methods: string[];
  kind?: "codes" | "names";
  canManage: boolean;
  isSaving: boolean;
  onSave: (methods: string[]) => Promise<string | null>;
  onError: (message: string) => void;
}) {
  const [newMethod, setNewMethod] = useState("");
  const isNames = kind === "names";
  // Shopify's own cash on delivery is always on; only the extra names show.
  const shown = isNames
    ? methods.filter((method) => method !== "cod")
    : methods;
  const saveShown = (next: string[]) =>
    onSave(isNames ? ["cod", ...next] : next);
  const max = isNames ? MAX_SHOPIFY_COD_NAMES : MAX_PAYMENT_METHODS;

  const addMethod = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const method = newMethod.trim().replace(/\s+/g, " ").toLowerCase();
    if (!method || shown.includes(method) || (isNames && method === "cod")) {
      setNewMethod("");
      return;
    }
    if (!isNames && !METHOD_PATTERN.test(method)) {
      onError(
        "Use the payment method's code from WooCommerce, like cod: letters, numbers, - or _."
      );
      return;
    }
    const problem = await saveShown([...shown, method]);
    if (!problem) setNewMethod("");
  };

  return (
    <>
      {shown.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {shown.map((method) => (
            <span
              key={method}
              className="inline-flex items-center gap-1 rounded-full border bg-muted/40 py-1 pr-1 pl-3 text-sm"
            >
              {method}
              {canManage && (isNames || shown.length > 1) && (
                <button
                  type="button"
                  className="flex size-5 cursor-pointer items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
                  aria-label={`Remove ${method}`}
                  disabled={isSaving}
                  onClick={() =>
                    saveShown(shown.filter((entry) => entry !== method))
                  }
                >
                  <X className="size-3.5" />
                </button>
              )}
            </span>
          ))}
        </div>
      )}
      {canManage && shown.length < max && (
        <form onSubmit={addMethod} className="mt-3 flex max-w-sm gap-2">
          <Input
            value={newMethod}
            onChange={(event) => setNewMethod(event.target.value)}
            placeholder={
              isNames
                ? "Payment name, like Pay on delivery"
                : "Add a payment method code"
            }
            maxLength={isNames ? MAX_SHOPIFY_COD_NAME_LENGTH : 40}
            disabled={isSaving}
            aria-label={isNames ? "Payment name" : "Payment method code"}
          />
          <Button
            type="submit"
            variant="outline"
            disabled={isSaving || !newMethod.trim()}
          >
            Add
          </Button>
        </form>
      )}
    </>
  );
}
