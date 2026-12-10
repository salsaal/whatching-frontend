import { useQuery } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Plus, Trash2, X } from "lucide-react";
import { useId, useState } from "react";

import { getTags } from "@/client-api/functions/subscribers";
import type { FormField, FormFieldType } from "@/client-api/types/forms.type";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList
} from "@/components/ui/command";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Popover,
  PopoverContent,
  PopoverTrigger
} from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  canHaveHint,
  changeFieldType,
  choiceLimit,
  FIELD_TYPES,
  FORM_LIMITS,
  hasChoices,
  labelLimit
} from "@/lib/forms";
import { cn } from "@/lib/utils";

/**
 * A text box with a live "12/30" count that turns red past the limit
 * (counted as saved: without spaces at the ends).
 */
export function CountedInput({
  label,
  value,
  max,
  onChange,
  placeholder,
  hint,
  multiline = false,
  rows = 3,
  disabled
}: {
  label: string;
  value: string;
  max: number;
  onChange: (value: string) => void;
  placeholder?: string;
  hint?: string;
  multiline?: boolean;
  rows?: number;
  disabled?: boolean;
}) {
  const id = useId();
  const length = value.trim().length;
  const isOver = length > max;
  const shared = {
    id,
    value,
    placeholder,
    disabled,
    "aria-invalid": isOver || undefined,
    "aria-describedby": `${id}-count`
  };
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <Label htmlFor={id}>{label}</Label>
        <span
          id={`${id}-count`}
          className={cn(
            "text-xs tabular-nums",
            isOver ? "font-medium text-destructive" : "text-muted-foreground"
          )}
        >
          {length}/{max}
        </span>
      </div>
      {multiline ? (
        <Textarea
          {...shared}
          rows={rows}
          onChange={(event) => onChange(event.target.value)}
        />
      ) : (
        <Input {...shared} onChange={(event) => onChange(event.target.value)} />
      )}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

/** One field of the form: its type, label, whether it's required, and more. */
export function FieldCard({
  field,
  index,
  total,
  canUseType,
  onChange,
  onMove,
  onRemove,
  disabled
}: {
  field: FormField;
  index: number;
  total: number;
  /** Whether another field could be this type (one name, 5 agree boxes). */
  canUseType: (type: FormFieldType) => boolean;
  onChange: (field: FormField) => void;
  onMove: (step: -1 | 1) => void;
  onRemove: () => void;
  disabled?: boolean;
}) {
  const options = field.options || [];
  const maxChoices = choiceLimit(field.type);
  // Hints are rare: a link until one is wanted.
  const [showHint, setShowHint] = useState(false);
  const setOption = (at: number, value: string) =>
    onChange({
      ...field,
      options: options.map((option, i) => (i === at ? value : option))
    });

  return (
    <div className="space-y-3 rounded-lg border bg-white p-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="w-5 text-xs font-medium text-muted-foreground">
          {index + 1}.
        </span>
        <Select
          value={field.type}
          disabled={disabled}
          onValueChange={(type) =>
            onChange(changeFieldType(field, type as FormFieldType))
          }
        >
          <SelectTrigger
            className="h-8 w-40"
            aria-label={`Field ${index + 1} type`}
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {FIELD_TYPES.map((item) => (
              <SelectItem
                key={item.type}
                value={item.type}
                disabled={item.type !== field.type && !canUseType(item.type)}
              >
                {item.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <label className="flex items-center gap-1.5 text-sm">
          <Checkbox
            checked={field.required}
            disabled={disabled}
            onCheckedChange={(checked) =>
              onChange({ ...field, required: checked === true })
            }
          />
          Required
        </label>
        <div className="ml-auto flex items-center">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-8"
            aria-label={`Move field ${index + 1} up`}
            disabled={disabled || index === 0}
            onClick={() => onMove(-1)}
          >
            <ArrowUp className="size-4" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-8"
            aria-label={`Move field ${index + 1} down`}
            disabled={disabled || index === total - 1}
            onClick={() => onMove(1)}
          >
            <ArrowDown className="size-4" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-8 text-muted-foreground hover:text-destructive"
            aria-label={`Remove field ${index + 1}`}
            disabled={disabled || total === 1}
            onClick={onRemove}
          >
            <Trash2 className="size-4" />
          </Button>
        </div>
      </div>

      <CountedInput
        label={field.type === "consent" ? "What they agree to" : "Label"}
        value={field.label}
        max={labelLimit(field)}
        multiline={field.type === "consent"}
        rows={2}
        disabled={disabled}
        onChange={(label) => onChange({ ...field, label })}
      />

      {hasChoices(field.type) && (
        <div className="space-y-2">
          <p className="text-sm font-medium">Choices</p>
          {options.map((option, at) => {
            const isOver = option.trim().length > FORM_LIMITS.option;
            return (
              <div key={at} className="flex items-center gap-2">
                <Input
                  value={option}
                  aria-label={`Choice ${at + 1}`}
                  aria-invalid={isOver || undefined}
                  disabled={disabled}
                  onChange={(event) => setOption(at, event.target.value)}
                />
                <span
                  className={cn(
                    "w-11 shrink-0 text-right text-xs tabular-nums",
                    isOver
                      ? "font-medium text-destructive"
                      : "text-muted-foreground"
                  )}
                >
                  {option.trim().length}/{FORM_LIMITS.option}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-8 shrink-0"
                  aria-label={`Remove choice ${at + 1}`}
                  disabled={disabled || options.length <= 2}
                  onClick={() =>
                    onChange({
                      ...field,
                      options: options.filter((_, i) => i !== at)
                    })
                  }
                >
                  <X className="size-4" />
                </Button>
              </div>
            );
          })}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-8 px-2 text-primary"
            disabled={disabled || options.length >= maxChoices}
            onClick={() =>
              onChange({
                ...field,
                options: [...options, `Option ${options.length + 1}`]
              })
            }
          >
            <Plus className="size-4" />
            Add choice
          </Button>
          {field.type === "choice" &&
            options.length > FORM_LIMITS.choiceOptions && (
              <p className="text-xs text-muted-foreground">
                With more than {FORM_LIMITS.choiceOptions} choices, they pick
                from a list, and the label can be 20 characters.
              </p>
            )}
        </div>
      )}

      {canHaveHint(field.type) &&
        (showHint || field.helperText ? (
          <CountedInput
            label="Hint (optional)"
            value={field.helperText || ""}
            max={FORM_LIMITS.helperText}
            placeholder="Shown under the box"
            disabled={disabled}
            onChange={(helperText) => onChange({ ...field, helperText })}
          />
        ) : (
          !disabled && (
            <button
              type="button"
              className="cursor-pointer text-sm font-medium text-primary hover:underline"
              onClick={() => setShowHint(true)}
            >
              Add a hint
            </button>
          )
        ))}
    </div>
  );
}

/** The tags added to whoever fills it in (up to 10). */
export function FormTagsPicker({
  value,
  onChange,
  disabled
}: {
  value: string[];
  onChange: (tags: string[]) => void;
  disabled?: boolean;
}) {
  const { data } = useQuery({
    queryKey: ["subscriber-tags"],
    queryFn: () => getTags()
  });
  const tags = (data?.data.tags || []).map((tag) => tag.name);
  const left = tags.filter((tag) => !value.includes(tag));

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {value.map((tag) => (
        <span
          key={tag}
          className="inline-flex h-7 items-center gap-1 rounded-full border bg-white pr-1 pl-2.5 text-sm"
        >
          {tag}
          <button
            type="button"
            aria-label={`Remove ${tag}`}
            disabled={disabled}
            className="flex size-5 cursor-pointer items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
            onClick={() => onChange(value.filter((item) => item !== tag))}
          >
            <X className="size-3" />
          </button>
        </span>
      ))}
      {value.length < FORM_LIMITS.tags && (
        <Popover>
          <PopoverTrigger asChild>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-7 rounded-full border-dashed px-2.5 text-muted-foreground"
              disabled={disabled}
            >
              <Plus className="size-3.5" />
              Add tag
            </Button>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-60 p-0">
            <Command aria-label="Tags">
              {left.length > 7 && <CommandInput placeholder="Find a tag" />}
              <CommandList>
                <CommandEmpty>
                  {tags.length ? "No tags left." : "No tags yet."}
                </CommandEmpty>
                {left.map((tag) => (
                  <CommandItem
                    key={tag}
                    value={tag}
                    onSelect={() => onChange([...value, tag])}
                  >
                    {tag}
                  </CommandItem>
                ))}
              </CommandList>
            </Command>
          </PopoverContent>
        </Popover>
      )}
    </div>
  );
}
