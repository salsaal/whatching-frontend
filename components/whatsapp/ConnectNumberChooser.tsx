import { ChevronDown, Loader2, Smartphone, SquarePlus } from "lucide-react";
import { useState } from "react";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

// Meta's facts (official docs, checked 8 Dec 2026), and nothing more.
export const PHONE_APP_CHANGES = [
  "Contacts saved on your phone can be brought in only in the first 24 hours after connecting, and only once. Whatching starts this by itself. New and changed contacts on your phone keep coming in after that.",
  "Earlier chats stay on your phone. They aren't brought in.",
  "Messages you send from the phone app or linked devices show in your Whatching inbox. WhatsApp for Windows isn't supported as a linked device.",
  "Linked devices are unlinked when you connect. Link them again afterwards.",
  "On the phone, disappearing messages, view once and live location are turned off.",
  "Broadcast lists in the app become read-only, and group chats aren't brought in.",
  "Messages you send from the WhatsApp Business app stay free.",
  "Meta unlinks the number if the app on your phone isn't opened for about 14 days, or a linked device isn't used for about 30 days.",
  "To disconnect from your phone: Settings > Account > Business Platform > Disconnect."
];

function ChoiceCard({
  icon: Icon,
  title,
  lines,
  onChoose,
  disabled,
  busy
}: {
  icon: typeof Smartphone;
  title: string;
  lines: string[];
  onChoose: () => void;
  disabled?: boolean;
  busy?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onChoose}
      disabled={disabled}
      className="flex w-full cursor-pointer gap-3 rounded-lg border p-4 text-left transition hover:border-primary/50 hover:bg-primary/5 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60"
    >
      <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
        {busy ? (
          <Loader2 className="size-5 animate-spin" />
        ) : (
          <Icon className="size-5" />
        )}
      </span>
      <span className="min-w-0">
        <span className="block font-semibold">{title}</span>
        {lines.map((line) => (
          <span
            key={line}
            className="mt-0.5 block text-sm text-muted-foreground"
          >
            {line}
          </span>
        ))}
      </span>
    </button>
  );
}

/**
 * Before Meta's window: the number already on the WhatsApp Business app,
 * or a new number. The choice decides which window Meta shows.
 */
export function ConnectNumberChooser({
  open,
  onOpenChange,
  onChoose,
  isStarting = false,
  error
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onChoose: (withBusinessApp: boolean) => void;
  isStarting?: boolean;
  error?: string;
}) {
  const [showChanges, setShowChanges] = useState(false);
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next);
        if (!next) setShowChanges(false);
      }}
    >
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Connect a WhatsApp number</DialogTitle>
          <DialogDescription>
            Which number do you want to use? Meta&apos;s window opens next.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="rounded-lg">
            <ChoiceCard
              icon={Smartphone}
              title="Use the number on my WhatsApp Business app"
              lines={[
                "Keep replying from your phone too.",
                "Contacts on your phone come in by themselves.",
                "Earlier chats stay on your phone."
              ]}
              onChoose={() => onChoose(true)}
              disabled={isStarting}
            />
            <button
              type="button"
              aria-expanded={showChanges}
              onClick={() => setShowChanges((value) => !value)}
              className="mt-1.5 inline-flex cursor-pointer items-center gap-1 px-1 text-sm font-medium text-primary hover:underline"
            >
              What changes on your phone
              <ChevronDown
                className={cn("size-4 transition", showChanges && "rotate-180")}
              />
            </button>
            {showChanges && (
              <ul className="mt-2 max-h-60 list-disc space-y-1.5 overflow-y-auto rounded-md bg-muted/40 py-3 pr-3 pl-7 text-sm text-muted-foreground">
                {PHONE_APP_CHANGES.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            )}
          </div>

          <ChoiceCard
            icon={SquarePlus}
            title="Use a new number"
            lines={["A number not used in WhatsApp yet."]}
            onChoose={() => onChoose(false)}
            disabled={isStarting}
          />
        </div>

        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}
