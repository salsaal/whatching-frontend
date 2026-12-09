import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { AxiosError } from "axios";
import { Plus } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { updateConversationContact } from "@/client-api/functions/chat";
import { getTags } from "@/client-api/functions/subscribers";
import {
  ContactCard,
  TagChip,
  cardActionClass
} from "@/components/contacts/ContactCard";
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

  // The workspace's tags: for the picker, and to mark Whatching's own.
  const { data: tagsData } = useQuery({
    queryKey: ["subscriber-tags"],
    queryFn: () => getTags()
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

  const tagList = tagsData?.data.tags || [];
  const byName = new Map(tagList.map((tag) => [tag.name.toLowerCase(), tag]));

  return (
    <ContactCard
      title="Tags"
      action={
        canEdit ? (
          <TagPicker
            tags={tagList}
            value={current}
            onChange={setTags}
            hint={hint}
            align="end"
            trigger={
              <button
                type="button"
                disabled={isPending}
                className={cardActionClass}
              >
                <Plus aria-hidden className="size-3" />
                Add
              </button>
            }
          />
        ) : null
      }
    >
      {current.length ? (
        <div className="flex flex-wrap gap-1.5">
          {current.map((name) => (
            <TagChip
              key={name}
              name={name}
              isWhatching={Boolean(
                byName.get(name.toLowerCase())?.addedByWhatching
              )}
              about={byName.get(name.toLowerCase())?.about}
              disabled={isPending}
              onRemove={
                canEdit
                  ? () => setTags(current.filter((item) => item !== name))
                  : undefined
              }
            />
          ))}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">No tags yet.</p>
      )}
    </ContactCard>
  );
}
