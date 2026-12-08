import { ChevronDown } from "lucide-react";
import { useEffect, useState } from "react";

import {
  CreateTagPayload,
  Tag,
  TagAutomationTrigger,
  TagChannelScope,
  TagMode,
  UpdateTagPayload
} from "@/client-api/types/tags.type";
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
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

interface TagFormDialogProps {
  open: boolean;
  tag?: Tag | null;
  isSaving: boolean;
  onOpenChange: (open: boolean) => void;
  onSave: (payload: CreateTagPayload | UpdateTagPayload) => void;
}

const parseWords = (value: string) =>
  value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);

type WaitUnit = "hours" | "days";
const UNIT_SECONDS: Record<WaitUnit, number> = { hours: 3600, days: 86400 };
// The backend accepts whole seconds up to 30 days.
const MAX_WAIT_SECONDS = 30 * UNIT_SECONDS.days;
const DEFAULT_WAIT_SECONDS = 3600;

// Shown in hours or days. A saved value that isn't whole hours (an older
// setting in seconds) shows rounded up and is only sent if it's changed.
const secondsToWait = (seconds: number): { value: number; unit: WaitUnit } =>
  seconds > 0 && seconds % UNIT_SECONDS.days === 0
    ? { value: seconds / UNIT_SECONDS.days, unit: "days" }
    : { value: Math.ceil(seconds / UNIT_SECONDS.hours), unit: "hours" };

const waitToSeconds = (value: number, unit: WaitUnit) =>
  Math.min(
    MAX_WAIT_SECONDS,
    Math.max(0, Math.round(value * UNIT_SECONDS[unit]))
  );

// "How sure the AI must be", in three steps instead of 0–1.
const AI_LEVELS = [
  { value: "low", label: "A little sure", threshold: 0.5 },
  { value: "medium", label: "Fairly sure", threshold: 0.7 },
  { value: "high", label: "Very sure", threshold: 0.9 }
] as const;
type AiLevel = (typeof AI_LEVELS)[number]["value"];
const levelFor = (threshold: number): AiLevel =>
  threshold >= 0.85 ? "high" : threshold >= 0.6 ? "medium" : "low";

// The API's limit for a tag's note.
const NOTE_MAX = 280;
// The counter shows once the note gets close to the limit.
const NOTE_COUNTER_FROM = 240;
const AI_NOTE_HELP =
  "The AI reads this to decide who gets the tag. Say who should have it.";

const TRIGGERS: Array<{ value: TagAutomationTrigger; label: string }> = [
  { value: "keyword", label: "A message contains certain words" },
  { value: "ai", label: "The AI decides from the chat" },
  { value: "inactivity", label: "They haven't messaged for a while" }
];

/**
 * Add or change a tag. Just a name to start; a note, which channel and
 * adding it automatically are under "Advanced", in plain words. When the
 * AI decides who gets the tag, the note is what it reads, so it moves into
 * the AI box and is required; otherwise only the team sees it.
 */
export default function TagFormDialog({
  open,
  tag,
  isSaving,
  onOpenChange,
  onSave
}: TagFormDialogProps) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [mode, setMode] = useState<TagMode>("manual");
  const [channelScope, setChannelScope] = useState<TagChannelScope>("all");
  const [waitValue, setWaitValue] = useState(1);
  const [waitUnit, setWaitUnit] = useState<WaitUnit>("hours");
  const [initialWaitSeconds, setInitialWaitSeconds] =
    useState(DEFAULT_WAIT_SECONDS);
  const [trigger, setTrigger] = useState<TagAutomationTrigger>("keyword");
  const [addWords, setAddWords] = useState("");
  const [removeWords, setRemoveWords] = useState("");
  const [aiLevel, setAiLevel] = useState<AiLevel>("medium");
  const [initialThreshold, setInitialThreshold] = useState(0.7);
  const [inactiveAfterDays, setInactiveAfterDays] = useState(30);
  const [reactivateOnReply, setReactivateOnReply] = useState(true);
  const [isAdvancedOpen, setIsAdvancedOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    setName(tag?.name || "");
    setDescription(tag?.description || "");
    setMode(tag?.mode || "manual");
    setChannelScope(tag?.channelScope || "all");
    const saved = tag?.cooldownSeconds ?? DEFAULT_WAIT_SECONDS;
    const wait = secondsToWait(saved);
    setInitialWaitSeconds(saved);
    setWaitValue(wait.value);
    setWaitUnit(wait.unit);
    setTrigger(tag?.automation?.trigger || "keyword");
    setAddWords((tag?.automation?.addKeywords || []).join(", "));
    setRemoveWords((tag?.automation?.removeKeywords || []).join(", "));
    const threshold = tag?.automation?.confidenceThreshold ?? 0.7;
    setInitialThreshold(threshold);
    setAiLevel(levelFor(threshold));
    setInactiveAfterDays(tag?.automation?.inactiveAfterDays ?? 30);
    setReactivateOnReply(tag?.automation?.reactivateOnReply ?? true);
    setIsAdvancedOpen(
      Boolean(
        tag &&
          (tag.mode === "bot_decides" ||
            tag.description ||
            (tag.channelScope && tag.channelScope !== "all"))
      )
    );
  }, [tag, open]);

  const isAiTag = mode === "bot_decides" && trigger === "ai";
  const isNoteMissing = isAiTag && !description.trim();

  // One note field, shown in one place at a time: in the AI box when the
  // AI decides, else under Advanced. Switching keeps what was typed.
  const noteField = (
    <div>
      <Label htmlFor="tag-note">
        {isAiTag ? "What this tag means" : "Note (only your team sees it)"}
      </Label>
      <Textarea
        id="tag-note"
        value={description}
        onChange={(event) => setDescription(event.target.value)}
        maxLength={NOTE_MAX}
        required={isAiTag}
        aria-describedby={isAiTag ? "tag-note-help" : undefined}
        placeholder={
          isAiTag
            ? "Asked about the price or delivery of the Linen Shirt"
            : "Customers who bought the Linen Shirt"
        }
        className={cn("mt-2 max-h-32", isAiTag && "bg-white")}
      />
      {(isAiTag || description.length >= NOTE_COUNTER_FROM) && (
        <div className="mt-1 flex items-start justify-between gap-3 text-xs text-muted-foreground">
          {isAiTag && <p id="tag-note-help">{AI_NOTE_HELP}</p>}
          {description.length >= NOTE_COUNTER_FROM && (
            <span className="ml-auto shrink-0 tabular-nums">
              {description.length}/{NOTE_MAX}
            </span>
          )}
        </div>
      )}
    </div>
  );

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isNoteMissing) return;
    const waitSeconds = waitToSeconds(waitValue, waitUnit);
    // Only for automatic tags, and only when changed, so editing a note
    // never rewrites a saved wait.
    const sendWait =
      mode === "bot_decides" && (!tag || waitSeconds !== initialWaitSeconds);
    const level = AI_LEVELS.find((item) => item.value === aiLevel)!;
    const threshold =
      levelFor(initialThreshold) === aiLevel
        ? initialThreshold
        : level.threshold;

    onSave({
      ...(tag ? {} : { name: name.trim() }),
      // On edit an empty note is sent as "" so clearing it clears it.
      description: tag ? description.trim() : description.trim() || undefined,
      mode,
      channelScope,
      ...(sendWait ? { cooldownSeconds: waitSeconds } : {}),
      automation:
        mode === "bot_decides"
          ? {
              trigger,
              ...(trigger === "keyword"
                ? {
                    addKeywords: parseWords(addWords),
                    removeKeywords: parseWords(removeWords)
                  }
                : {}),
              ...(trigger === "ai" ? { confidenceThreshold: threshold } : {}),
              ...(trigger === "inactivity"
                ? { inactiveAfterDays, reactivateOnReply }
                : {})
            }
          : undefined
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{tag ? `Edit "${tag.name}"` : "Add tag"}</DialogTitle>
          <DialogDescription className="sr-only">
            Name the tag. Adding it automatically is under Advanced.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="min-w-0 space-y-4">
          {!tag && (
            <div>
              <Label htmlFor="tag-name">Name</Label>
              <Input
                id="tag-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="VIP"
                required
                autoFocus
                className="mt-2"
              />
            </div>
          )}

          <div className="rounded-md border">
            <button
              type="button"
              aria-expanded={isAdvancedOpen}
              onClick={() => setIsAdvancedOpen((value) => !value)}
              className="flex w-full cursor-pointer items-center justify-between px-3 py-2.5 text-sm font-medium"
            >
              Advanced
              <ChevronDown
                className={cn(
                  "size-4 text-muted-foreground transition",
                  isAdvancedOpen && "rotate-180"
                )}
              />
            </button>

            {isAdvancedOpen && (
              <div className="space-y-4 border-t p-3">
                {!isAiTag && noteField}

                <div>
                  <Label>For</Label>
                  <Select
                    value={channelScope}
                    onValueChange={(value) =>
                      setChannelScope(value as TagChannelScope)
                    }
                  >
                    <SelectTrigger className="mt-2 w-full" aria-label="For">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">
                        WhatsApp and Instagram
                      </SelectItem>
                      <SelectItem value="whatsapp">WhatsApp only</SelectItem>
                      <SelectItem value="instagram">Instagram only</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium">Add automatically</p>
                    <p className="text-xs text-muted-foreground">
                      The bot adds and removes this tag by itself.
                    </p>
                  </div>
                  <Switch
                    aria-label="Add automatically"
                    checked={mode === "bot_decides"}
                    onCheckedChange={(checked) =>
                      setMode(checked ? "bot_decides" : "manual")
                    }
                  />
                </div>

                {mode === "bot_decides" && (
                  <div className="space-y-4 rounded-md bg-muted/40 p-3">
                    <div>
                      <Label>When</Label>
                      <Select
                        value={trigger}
                        onValueChange={(value) =>
                          setTrigger(value as TagAutomationTrigger)
                        }
                      >
                        <SelectTrigger
                          className="mt-2 w-full bg-white *:data-[slot=select-value]:block *:data-[slot=select-value]:truncate"
                          aria-label="When"
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {TRIGGERS.map((item) => (
                            <SelectItem key={item.value} value={item.value}>
                              {item.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    {isAiTag && noteField}

                    {trigger === "keyword" && (
                      <div className="grid gap-4 sm:grid-cols-2">
                        <div>
                          <Label htmlFor="tag-add-words">
                            Add when a message contains
                          </Label>
                          <Input
                            id="tag-add-words"
                            value={addWords}
                            onChange={(event) =>
                              setAddWords(event.target.value)
                            }
                            placeholder="price, linen shirt"
                            className="mt-2 bg-white"
                          />
                        </div>
                        <div>
                          <Label htmlFor="tag-remove-words">
                            Remove when a message contains
                          </Label>
                          <Input
                            id="tag-remove-words"
                            value={removeWords}
                            onChange={(event) =>
                              setRemoveWords(event.target.value)
                            }
                            placeholder="stop"
                            className="mt-2 bg-white"
                          />
                        </div>
                        <p className="text-xs text-muted-foreground sm:col-span-2">
                          Separate words with commas.
                        </p>
                      </div>
                    )}

                    {trigger === "ai" && (
                      <div>
                        <Label>How sure the AI must be</Label>
                        <Select
                          value={aiLevel}
                          onValueChange={(value) =>
                            setAiLevel(value as AiLevel)
                          }
                        >
                          <SelectTrigger
                            className="mt-2 w-full bg-white"
                            aria-label="How sure the AI must be"
                          >
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {AI_LEVELS.map((item) => (
                              <SelectItem key={item.value} value={item.value}>
                                {item.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    )}

                    {trigger === "inactivity" && (
                      <div className="space-y-3">
                        <div>
                          <Label htmlFor="tag-inactive-days">
                            Add after this many days without a message
                          </Label>
                          <Input
                            id="tag-inactive-days"
                            type="number"
                            min={1}
                            max={3650}
                            value={inactiveAfterDays}
                            onChange={(event) =>
                              setInactiveAfterDays(
                                Number(event.target.value) || 1
                              )
                            }
                            className="mt-2 w-28 bg-white"
                          />
                        </div>
                        <label className="flex items-center justify-between gap-3 text-sm">
                          Take it off when they message again
                          <Switch
                            aria-label="Take it off when they message again"
                            checked={reactivateOnReply}
                            onCheckedChange={setReactivateOnReply}
                          />
                        </label>
                      </div>
                    )}

                    <div>
                      <Label htmlFor="tag-wait">
                        After it changes, leave the same contact alone for
                      </Label>
                      <div className="mt-2 flex gap-2">
                        <Input
                          id="tag-wait"
                          type="number"
                          min={0}
                          max={MAX_WAIT_SECONDS / UNIT_SECONDS[waitUnit]}
                          value={waitValue}
                          onChange={(event) => {
                            const next = Number(event.target.value);
                            const max =
                              MAX_WAIT_SECONDS / UNIT_SECONDS[waitUnit];
                            setWaitValue(
                              Number.isFinite(next)
                                ? Math.min(max, Math.max(0, next))
                                : 0
                            );
                          }}
                          className="w-24 bg-white"
                        />
                        <Select
                          value={waitUnit}
                          onValueChange={(value) => {
                            const unit = value as WaitUnit;
                            setWaitUnit(unit);
                            setWaitValue((current) =>
                              Math.min(
                                MAX_WAIT_SECONDS / UNIT_SECONDS[unit],
                                current
                              )
                            );
                          }}
                        >
                          <SelectTrigger
                            className="w-full bg-white"
                            aria-label="Hours or days"
                          >
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="hours">Hours</SelectItem>
                            <SelectItem value="days">Days</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">
                        0 means it can change again any time. Up to 30 days.
                      </p>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {isNoteMissing && !isAdvancedOpen && (
            <p className="text-xs text-muted-foreground">
              Open Advanced and write what this tag means. The AI reads it to
              decide who gets the tag.
            </p>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" isLoading={isSaving} disabled={isNoteMissing}>
              {tag ? "Save" : "Add tag"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
