import { useQuery } from "@tanstack/react-query";
import Link from "next/link";

import { listForms } from "@/client-api/functions/forms";
import type { BotCanvasNodeContent } from "@/client-api/types/bot.type";
import type { WhatsAppForm } from "@/client-api/types/forms.type";
import { PlansLink } from "@/components/billing/PlansLink";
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
import { Textarea } from "@/components/ui/textarea";
import {
  countChars,
  FORM_BUTTON_TEXT_MAX,
  INTERACTIVE_BODY_MAX
} from "@/lib/flowBuilder";
import { cn } from "@/lib/utils";
import { useOrganizationStore } from "@/stores/organizationStore";

function Counter({ value, max }: { value: unknown; max: number }) {
  const count = countChars(value);
  return (
    <p
      className={cn(
        "text-[11px]",
        count > max ? "text-destructive" : "text-muted-foreground"
      )}
    >
      {count}/{max} characters
    </p>
  );
}

function Field({
  label,
  htmlFor,
  children
}: {
  label: string;
  htmlFor?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <Label
        htmlFor={htmlFor}
        className="text-xs font-medium text-muted-foreground"
      >
        {label}
      </Label>
      {children}
    </div>
  );
}

/**
 * The new form's message and button, unless the block has its own words:
 * what's empty, or still the old form's own, follows the new form.
 */
export const contentForForm = (
  content: BotCanvasNodeContent,
  next: Pick<WhatsAppForm, "id" | "name" | "messageText" | "buttonText">,
  previous?: Pick<WhatsAppForm, "messageText" | "buttonText"> | null
): BotCanvasNodeContent => {
  const bodyText = String(content.bodyText || "");
  const buttonText = String(content.buttonText || "");
  const keepBody =
    bodyText.trim() !== "" && bodyText !== (previous?.messageText ?? "");
  const keepButton =
    buttonText.trim() !== "" && buttonText !== (previous?.buttonText ?? "");
  return {
    formId: next.id,
    formName: next.name,
    bodyText: keepBody ? bodyText : next.messageText,
    buttonText: keepButton ? buttonText : next.buttonText
  };
};

/**
 * A Send form block's message tab: which form (published ones only), the
 * message it's sent with and its button. Both start as the form's own and
 * can be changed for this block alone.
 */
export function FormBlockFields({
  content,
  readOnly,
  onChange
}: {
  content: BotCanvasNodeContent;
  readOnly: boolean;
  onChange: (patch: BotCanvasNodeContent) => void;
}) {
  const organizationId = useOrganizationStore(
    (state) => state.activeOrganization?._id
  );
  const { data, isLoading, isError } = useQuery({
    queryKey: ["forms", organizationId],
    queryFn: () => listForms(),
    enabled: Boolean(organizationId),
    staleTime: 60_000
  });
  const forms = data?.data.forms || [];
  const published = forms.filter((form) => form.status === "published");
  const formId = String(content.formId || "");
  const formName = String(content.formName || "");
  const chosen = forms.find((form) => form.id === formId);
  const isUsable = chosen?.status === "published";

  if (data && !data.data.enabledForPlan) {
    return (
      <div className="space-y-3 rounded-lg border bg-muted/30 p-3 text-sm">
        <p>Forms are on the Pro plan.</p>
        <Button asChild size="sm">
          <PlansLink>Upgrade to Pro</PlansLink>
        </Button>
      </div>
    );
  }

  // Why the block's form can't be sent, in the check's words.
  const formProblem = !formId
    ? null
    : !data
      ? null
      : !chosen
        ? `The form “${formName || "it used"}” was deleted. Choose another.`
        : chosen.status === "retired"
          ? `The form “${chosen.name}” is retired. Choose another.`
          : chosen.status !== "published"
            ? `Publish the form “${chosen.name}” first, or choose another.`
            : null;

  return (
    <div className="grid gap-3">
      <Field label="Form" htmlFor="send-form-pick">
        <Select
          value={isUsable ? formId : ""}
          disabled={readOnly || isLoading || !published.length}
          onValueChange={(id) => {
            const next = published.find((form) => form.id === id);
            if (next) onChange(contentForForm(content, next, chosen));
          }}
        >
          <SelectTrigger
            id="send-form-pick"
            className="w-full"
            data-issue-field="content.formId"
          >
            <SelectValue
              placeholder={
                isLoading
                  ? "Loading forms…"
                  : published.length
                    ? "Choose a form"
                    : "No published forms yet"
              }
            />
          </SelectTrigger>
          <SelectContent>
            {published.map((form) => (
              <SelectItem key={form.id} value={form.id}>
                {form.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {formProblem && (
          <p className="text-xs text-destructive">{formProblem}</p>
        )}
        <p className="text-xs text-muted-foreground">
          {isError
            ? "Forms couldn't be loaded. "
            : published.length
              ? "Only published forms show here. "
              : "Publish a form first, then pick it here. "}
          <Link href="/forms" className="font-medium text-primary underline">
            Create a form
          </Link>
        </p>
      </Field>

      <Field label="Message" htmlFor="send-form-message">
        <Textarea
          id="send-form-message"
          className="min-h-24"
          value={String(content.bodyText || "")}
          disabled={readOnly}
          maxLength={INTERACTIVE_BODY_MAX}
          data-issue-field="content.bodyText"
          onChange={(event) => onChange({ bodyText: event.target.value })}
        />
        <Counter value={content.bodyText} max={INTERACTIVE_BODY_MAX} />
        <p className="text-xs text-muted-foreground">
          Starts as the form&apos;s own message.
        </p>
      </Field>

      <Field label="Button" htmlFor="send-form-button">
        <Input
          id="send-form-button"
          value={String(content.buttonText || "")}
          disabled={readOnly}
          maxLength={FORM_BUTTON_TEXT_MAX}
          data-issue-field="content.buttonText"
          onChange={(event) => onChange({ buttonText: event.target.value })}
        />
        <Counter value={content.buttonText} max={FORM_BUTTON_TEXT_MAX} />
        <p className="text-xs text-muted-foreground">
          Opens the form. No emoji.
        </p>
      </Field>
    </div>
  );
}
