import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, ImageIcon, Loader2, Plus, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import {
  createInstagramCommentRule,
  updateInstagramCommentRule
} from "@/client-api/functions/instagram";
import type {
  InstagramCommentRule,
  InstagramCommentRulePayload,
  InstagramMedia
} from "@/client-api/types/instagram.type";
import { InstagramMediaThumb } from "@/components/instagram/InstagramMediaThumb";
import { InstagramPostPicker } from "@/components/instagram/InstagramPostPicker";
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
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  answerSamePersonOptions,
  commentRuleProblem,
  mediaShortLabel,
  ONE_REPLY_PER_COMMENT_TEXT,
  WHICH_COMMENTS_NOTE,
  overlappingRules,
  PRIVATE_MESSAGE_TIP
} from "@/lib/instagram";

const PUBLIC_MAX = 2200;
const PRIVATE_MAX = 1000;
const MAX_ALTERNATIVES = 2;

const emptyDraft = (): InstagramCommentRulePayload => ({
  name: "",
  status: "enabled",
  scope: "all_media",
  mediaIds: [],
  keywordMode: "any",
  keywords: [],
  publicReplyText: "",
  publicReplyAlternatives: [],
  privateReplyText: "",
  sendPublicReply: true,
  sendPrivateReply: true,
  cooldownSeconds: 0
});

const draftOf = (rule: InstagramCommentRule): InstagramCommentRulePayload => ({
  name: rule.name,
  status: rule.status,
  scope: rule.scope,
  mediaIds: rule.mediaIds || [],
  keywordMode: rule.keywordMode,
  keywords: rule.keywords || [],
  publicReplyText: rule.publicReplyText || "",
  publicReplyAlternatives: rule.publicReplyAlternatives || [],
  privateReplyText: rule.privateReplyText || "",
  sendPublicReply: rule.sendPublicReply,
  sendPrivateReply: rule.sendPrivateReply,
  cooldownSeconds: rule.cooldownSeconds || 0
});

function Section({
  number,
  title,
  children
}: {
  number: number;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-3 rounded-xl border p-4">
      <h3 className="flex items-center gap-2 text-sm font-semibold">
        <span className="flex size-6 items-center justify-center rounded-full bg-primary/10 text-xs text-primary">
          {number}
        </span>
        {title}
      </h3>
      {children}
    </section>
  );
}

function Choice({
  id,
  value,
  label
}: {
  id: string;
  value: string;
  label: string;
}) {
  return (
    <div className="flex items-center gap-2">
      <RadioGroupItem id={id} value={value} />
      <Label htmlFor={id} className="cursor-pointer text-sm font-normal">
        {label}
      </Label>
    </div>
  );
}

/** How the comment and the replies look on Instagram. */
function ReplyPreview({
  draft,
  username
}: {
  draft: InstagramCommentRulePayload;
  username?: string | null;
}) {
  const sampleComment = draft.keywords?.[0] ? `${draft.keywords[0]}?` : "😍";
  const account = username || "yourbusiness";
  return (
    <div className="space-y-3 rounded-xl border bg-muted/30 p-4 text-sm">
      <p className="text-xs font-medium text-muted-foreground">Preview</p>
      <div className="space-y-2 rounded-lg bg-white p-3">
        <p>
          <span className="font-semibold">emma.brown</span> {sampleComment}
        </p>
        {draft.sendPublicReply && (
          <p className="ml-4 border-l-2 pl-3">
            <span className="font-semibold">{account}</span>{" "}
            {draft.publicReplyText?.trim() || (
              <span className="text-muted-foreground">Your reply</span>
            )}
          </p>
        )}
      </div>
      {draft.sendPrivateReply && (
        <div className="space-y-1">
          <p className="text-xs text-muted-foreground">
            In Emma&apos;s Instagram messages
          </p>
          <p className="ml-auto w-fit max-w-[90%] whitespace-pre-wrap rounded-2xl rounded-br-sm bg-primary px-3 py-2 text-primary-foreground">
            {draft.privateReplyText?.trim() || "Your private message"}
          </p>
        </div>
      )}
    </div>
  );
}

/** New or edit comment reply: posts, comments, replies, how often. */
export function CommentRuleDialog({
  open,
  onOpenChange,
  rule,
  rules,
  username,
  dmAssistantHref
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The automation being edited; null for a new one. */
  rule: InstagramCommentRule | null;
  /** Every automation, to warn about overlaps. */
  rules: InstagramCommentRule[];
  username?: string | null;
  /** Where "Set it up in DMs" goes. */
  dmAssistantHref: string;
}) {
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<InstagramCommentRulePayload>(emptyDraft);
  const [byWords, setByWords] = useState(false);
  const [keywordInput, setKeywordInput] = useState("");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [knownMedia, setKnownMedia] = useState<Record<string, InstagramMedia>>(
    {}
  );

  useEffect(() => {
    if (!open) return;
    const next = rule ? draftOf(rule) : emptyDraft();
    setDraft(next);
    setByWords(Boolean(next.keywords?.length));
    setKeywordInput("");
    setKnownMedia(
      Object.fromEntries(
        (rule?.media || []).map((item) => [item.mediaId, item])
      )
    );
  }, [open, rule]);

  const update = (patch: Partial<InstagramCommentRulePayload>) =>
    setDraft((current) => ({ ...current, ...patch }));

  const { mutate: save, isPending: isSaving } = useMutation({
    mutationFn: (payload: InstagramCommentRulePayload) =>
      rule
        ? updateInstagramCommentRule({ ruleId: rule._id, payload })
        : createInstagramCommentRule(payload),
    meta: { showToast: false },
    onSuccess: () => {
      toast.success(rule ? "Comment reply saved." : "Comment reply created.");
      queryClient.invalidateQueries({ queryKey: ["instagram-comment-rules"] });
      queryClient.invalidateQueries({ queryKey: ["instagram-overview"] });
      onOpenChange(false);
    },
    onError: (error) =>
      toast.error(
        (error as { response?: { data?: { message?: string } } }).response?.data
          ?.message || "That didn't save. Please try again."
      )
  });

  const keywords = draft.keywords || [];
  const alternatives = draft.publicReplyAlternatives || [];
  const overlaps = overlappingRules(draft, rules, rule?._id);

  const addKeyword = () => {
    const word = keywordInput.trim();
    if (!word) return;
    if (keywords.some((item) => item.toLowerCase() === word.toLowerCase())) {
      toast.error("That word is already added.");
      return;
    }
    update({ keywords: [...keywords, word] });
    setKeywordInput("");
  };

  const submit = () => {
    const payload: InstagramCommentRulePayload = {
      ...draft,
      name: draft.name.trim(),
      keywords: byWords ? keywords : [],
      mediaIds: draft.scope === "specific_media" ? draft.mediaIds || [] : [],
      publicReplyAlternatives: alternatives
        .map((text) => text.trim())
        .filter(Boolean)
    };
    const problem =
      byWords && !keywords.length
        ? "Add at least one word, or choose Any comment."
        : commentRuleProblem(payload);
    if (problem) {
      toast.error(problem);
      return;
    }
    save(payload);
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-4xl">
          <DialogHeader>
            <DialogTitle>
              {rule ? "Edit comment reply" : "New comment reply"}
            </DialogTitle>
            <DialogDescription>
              Reply to comments on your posts, publicly and by private message.
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_260px]">
            <div className="min-w-0 space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="comment-rule-name">Name</Label>
                <Input
                  id="comment-rule-name"
                  value={draft.name}
                  placeholder="Linen Shirt price"
                  onChange={(event) => update({ name: event.target.value })}
                />
                <p className="text-xs text-muted-foreground">
                  Only your team sees this.
                </p>
              </div>

              <Section number={1} title="Which posts?">
                <RadioGroup
                  value={draft.scope || "all_media"}
                  onValueChange={(value) =>
                    update({
                      scope: value as InstagramCommentRulePayload["scope"]
                    })
                  }
                  className="gap-2"
                >
                  <Choice
                    id="scope-all"
                    value="all_media"
                    label="All my posts"
                  />
                  <Choice
                    id="scope-some"
                    value="specific_media"
                    label="Only the posts I choose"
                  />
                </RadioGroup>
                {draft.scope === "specific_media" && (
                  <div className="space-y-2">
                    {!!draft.mediaIds?.length && (
                      <div className="flex flex-wrap gap-2">
                        {draft.mediaIds.map((mediaId) => {
                          const item = knownMedia[mediaId];
                          return (
                            <span
                              key={mediaId}
                              className="flex max-w-60 items-center gap-2 rounded-lg border bg-white p-1 pr-2 text-xs"
                            >
                              <span className="size-8 shrink-0 overflow-hidden rounded bg-muted">
                                {item ? (
                                  <InstagramMediaThumb
                                    item={item}
                                    iconClassName="size-4"
                                  />
                                ) : (
                                  <span className="flex h-full items-center justify-center">
                                    <ImageIcon className="size-4 text-muted-foreground" />
                                  </span>
                                )}
                              </span>
                              <span className="truncate">
                                {mediaShortLabel(item)}
                              </span>
                              <button
                                type="button"
                                className="cursor-pointer text-muted-foreground hover:text-foreground"
                                aria-label="Remove this post"
                                onClick={() =>
                                  update({
                                    mediaIds: (draft.mediaIds || []).filter(
                                      (id) => id !== mediaId
                                    )
                                  })
                                }
                              >
                                <X className="size-3" />
                              </button>
                            </span>
                          );
                        })}
                      </div>
                    )}
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setPickerOpen(true)}
                    >
                      <ImageIcon className="size-4" />
                      {draft.mediaIds?.length ? "Change posts" : "Choose posts"}
                    </Button>
                  </div>
                )}
              </Section>

              <Section number={2} title="Which comments?">
                <RadioGroup
                  value={byWords ? "words" : "any"}
                  onValueChange={(value) => setByWords(value === "words")}
                  className="gap-2"
                >
                  <Choice id="match-any" value="any" label="Any comment" />
                  <Choice
                    id="match-words"
                    value="words"
                    label="Comments with these words"
                  />
                </RadioGroup>
                {byWords && (
                  <div className="space-y-2">
                    {!!keywords.length && (
                      <div className="flex flex-wrap gap-1.5">
                        {keywords.map((word) => (
                          <Badge key={word} className="gap-1.5">
                            {word}
                            <button
                              type="button"
                              className="cursor-pointer"
                              aria-label={`Remove ${word}`}
                              onClick={() =>
                                update({
                                  keywords: keywords.filter(
                                    (item) => item !== word
                                  )
                                })
                              }
                            >
                              <X className="size-3" />
                            </button>
                          </Badge>
                        ))}
                      </div>
                    )}
                    <div className="flex gap-2">
                      <Input
                        value={keywordInput}
                        placeholder="Type a word and press Enter"
                        aria-label="Add a word"
                        onChange={(event) =>
                          setKeywordInput(event.target.value)
                        }
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === ",") {
                            event.preventDefault();
                            addKeyword();
                          }
                        }}
                      />
                      <Button
                        type="button"
                        variant="outline"
                        onClick={addKeyword}
                        disabled={!keywordInput.trim()}
                      >
                        <Plus className="size-4" />
                        Add
                      </Button>
                    </div>
                    {keywords.length > 1 && (
                      <Select
                        value={draft.keywordMode || "any"}
                        onValueChange={(value) =>
                          update({
                            keywordMode:
                              value as InstagramCommentRulePayload["keywordMode"]
                          })
                        }
                      >
                        <SelectTrigger
                          className="w-full sm:w-72"
                          aria-label="Which words"
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="any">
                            Any one of these words
                          </SelectItem>
                          <SelectItem value="all">
                            All of these words
                          </SelectItem>
                        </SelectContent>
                      </Select>
                    )}
                  </div>
                )}
                <p className="text-xs text-muted-foreground">
                  {ONE_REPLY_PER_COMMENT_TEXT}
                </p>
                <p className="text-xs text-muted-foreground">
                  {WHICH_COMMENTS_NOTE}
                </p>
                {overlaps.map((overlap) => (
                  <p
                    key={overlap.rule._id}
                    className="flex items-start gap-2 rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-900"
                  >
                    <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
                    {overlap.text}
                  </p>
                ))}
              </Section>

              <Section number={3} title="Reply under the comment">
                <label className="flex items-center gap-2 text-sm">
                  <Switch
                    checked={Boolean(draft.sendPublicReply)}
                    onCheckedChange={(checked) =>
                      update({ sendPublicReply: checked })
                    }
                    aria-label="Reply under the comment"
                  />
                  {draft.sendPublicReply ? "On" : "Off"}
                </label>
                {draft.sendPublicReply && (
                  <div className="space-y-2">
                    <Textarea
                      value={draft.publicReplyText}
                      maxLength={PUBLIC_MAX}
                      placeholder="Sent you a DM 💚"
                      aria-label="Reply under the comment"
                      className="max-h-40"
                      onChange={(event) =>
                        update({ publicReplyText: event.target.value })
                      }
                    />
                    {alternatives.map((text, index) => (
                      <div key={index} className="flex gap-2">
                        <Textarea
                          value={text}
                          maxLength={PUBLIC_MAX}
                          placeholder="Another way to say it"
                          aria-label={`Other version ${index + 1}`}
                          className="max-h-40"
                          onChange={(event) =>
                            update({
                              publicReplyAlternatives: alternatives.map(
                                (item, at) =>
                                  at === index ? event.target.value : item
                              )
                            })
                          }
                        />
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={`Remove other version ${index + 1}`}
                          onClick={() =>
                            update({
                              publicReplyAlternatives: alternatives.filter(
                                (_, at) => at !== index
                              )
                            })
                          }
                        >
                          <X className="size-4" />
                        </Button>
                      </div>
                    ))}
                    {alternatives.length < MAX_ALTERNATIVES && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-auto whitespace-normal py-1.5 text-left"
                        onClick={() =>
                          update({
                            publicReplyAlternatives: [...alternatives, ""]
                          })
                        }
                      >
                        <Plus className="size-4" />
                        Add another version, so replies don&apos;t look the same
                      </Button>
                    )}
                  </div>
                )}
              </Section>

              <Section number={4} title="Send a private message">
                <label className="flex items-center gap-2 text-sm">
                  <Switch
                    checked={Boolean(draft.sendPrivateReply)}
                    onCheckedChange={(checked) =>
                      update({ sendPrivateReply: checked })
                    }
                    aria-label="Send a private message"
                  />
                  {draft.sendPrivateReply ? "On" : "Off"}
                </label>
                {draft.sendPrivateReply && (
                  <div className="space-y-1.5">
                    <Textarea
                      value={draft.privateReplyText}
                      maxLength={PRIVATE_MAX}
                      placeholder="Hi! The Linen Shirt is ₹2,499. Reply YES for sizes and prices."
                      aria-label="Private message"
                      className="max-h-40"
                      onChange={(event) =>
                        update({ privateReplyText: event.target.value })
                      }
                    />
                    <p className="text-right text-[11px] text-muted-foreground">
                      {(draft.privateReplyText || "").length}/{PRIVATE_MAX}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {PRIVATE_MESSAGE_TIP}{" "}
                      <Link
                        href={dmAssistantHref}
                        className="font-medium text-primary hover:underline"
                      >
                        Set it up in DMs
                      </Link>
                    </p>
                  </div>
                )}
              </Section>

              <Section number={5} title="Answer the same person">
                <Select
                  value={String(draft.cooldownSeconds || 0)}
                  onValueChange={(value) =>
                    update({ cooldownSeconds: Number(value) })
                  }
                >
                  <SelectTrigger
                    className="w-full sm:w-72"
                    aria-label="Answer the same person"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {answerSamePersonOptions(draft.cooldownSeconds || 0).map(
                      (option) => (
                        <SelectItem
                          key={option.seconds}
                          value={String(option.seconds)}
                        >
                          {option.label}
                        </SelectItem>
                      )
                    )}
                  </SelectContent>
                </Select>
              </Section>
            </div>

            <div className="lg:sticky lg:top-0 lg:self-start">
              <ReplyPreview draft={draft} username={username} />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button onClick={submit} disabled={isSaving}>
              {isSaving && <Loader2 className="size-4 animate-spin" />}
              {rule ? "Save changes" : "Create"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <InstagramPostPicker
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        selected={draft.mediaIds || []}
        onDone={(mediaIds, picked) => {
          setKnownMedia((current) => ({
            ...current,
            ...Object.fromEntries(picked.map((item) => [item.mediaId, item]))
          }));
          update({ mediaIds });
          setPickerOpen(false);
        }}
      />
    </>
  );
}
