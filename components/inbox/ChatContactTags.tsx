import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { AxiosError } from "axios";
import { Plus, X } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { updateConversationContact } from "@/client-api/functions/chat";
import { getTags } from "@/client-api/functions/subscribers";
import { TagPicker } from "@/components/contacts/TagPicker";
import { useTagEffectHint } from "@/hooks/useTagEffects";
import { dripChangeLines } from "@/lib/tagEffects";

/**
 * The contact's tags in the chat details. Anyone who can reply in the
 * chat adds and removes them (owner, 9 Dec); the picker says which drips a
 * tag starts, and saving says which drips they joined or left.
 */
export function ChatContactTags({
  conversationId,
  tags,
  canEdit
}: {
  conversationId: string;
  tags: string[];
  canEdit: boolean;
}) {
  const queryClient = useQueryClient();
  const [current, setCurrent] = useState<string[]>(tags);
  const tagsKey = tags.join("\u0000");
  useEffect(() => {
    setCurrent(tagsKey ? tagsKey.split("\u0000") : []);
  }, [tagsKey]);

  const { data: tagsData } = useQuery({
    queryKey: ["subscriber-tags"],
    queryFn: () => getTags(),
    enabled: canEdit
  });
  const hint = useTagEffectHint(canEdit);

  const { mutate: changeTags, isPending } = useMutation({
    mutationFn: ({
      addTags,
      removeTags
    }: {
      addTags: string[];
      removeTags: string[];
    }) =>
      updateConversationContact({
        conversationId,
        payload: {
          ...(addTags.length ? { addTags } : {}),
          ...(removeTags.length ? { removeTags } : {})
        }
      }),
    meta: { showToast: false },
    onSuccess: (response) => {
      const saved = response?.data.conversation?.subscriberId?.tags;
      if (saved) setCurrent(saved);
      const lines = dripChangeLines(
        response?.data.startsDrips,
        response?.data.endsDrips
      );
      if (lines.length) toast.success(lines.join(". "));
      void Promise.all([
        queryClient.invalidateQueries({ queryKey: ["conversation-context"] }),
        queryClient.invalidateQueries({ queryKey: ["subscriber"] }),
        queryClient.invalidateQueries({ queryKey: ["contact-drips"] })
      ]);
    },
    onError: (error: AxiosError<{ message?: string }>) => {
      setCurrent(tags);
      toast.error(
        error.response?.data?.message ||
          "The tags couldn't be saved. Please try again."
      );
    }
  });

  const setTags = (next: string[]) => {
    const lower = (list: string[]) => list.map((tag) => tag.toLowerCase());
    const addTags = next.filter(
      (tag) => !lower(current).includes(tag.toLowerCase())
    );
    const removeTags = current.filter(
      (tag) => !lower(next).includes(tag.toLowerCase())
    );
    if (!addTags.length && !removeTags.length) return;
    setCurrent(next);
    changeTags({ addTags, removeTags });
  };

  return (
    <div className="flex flex-wrap items-center gap-1">
      {current.map((name) => (
        <span
          key={name}
          className="inline-flex items-center gap-1 rounded-sm bg-muted py-0.5 pl-2 text-xs"
        >
          {name}
          {canEdit ? (
            <button
              type="button"
              aria-label={`Remove ${name}`}
              disabled={isPending}
              onClick={() => setTags(current.filter((item) => item !== name))}
              className="flex size-5 cursor-pointer items-center justify-center rounded-sm text-muted-foreground hover:bg-white hover:text-foreground"
            >
              <X className="size-3" />
            </button>
          ) : (
            <span className="pr-2" />
          )}
        </span>
      ))}
      {!current.length && !canEdit && (
        <span className="text-xs text-muted-foreground">No tags</span>
      )}
      {canEdit && (
        <TagPicker
          tags={tagsData?.data.tags || []}
          value={current}
          onChange={setTags}
          hint={hint}
          trigger={
            <button
              type="button"
              disabled={isPending}
              className="inline-flex h-6 cursor-pointer items-center gap-1 rounded-sm border border-dashed px-2 text-xs text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <Plus className="size-3" />
              Add tag
            </button>
          }
        />
      )}
    </div>
  );
}
