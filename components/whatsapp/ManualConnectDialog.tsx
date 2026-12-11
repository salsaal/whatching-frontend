import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

interface ManualConnectDialogProps {
  open: boolean;
  isSaving: boolean;
  onOpenChange: (open: boolean) => void;
  onSave: (payload: {
    wabaId: string;
    phoneNumberId: string;
    accessToken: string;
    coexistenceEnabled: boolean;
  }) => void;
}

export default function ManualConnectDialog({
  open,
  isSaving,
  onOpenChange,
  onSave
}: ManualConnectDialogProps) {
  const [wabaId, setWabaId] = useState("");
  const [phoneNumberId, setPhoneNumberId] = useState("");
  const [accessToken, setAccessToken] = useState("");
  const [coexistenceEnabled, setCoexistenceEnabled] = useState(false);

  // The pasted token isn't kept once the dialog closes (Cancel, or after
  // connecting); the rest is cleared too so the next number starts fresh.
  useEffect(() => {
    if (open) return;
    setAccessToken("");
    setWabaId("");
    setPhoneNumberId("");
    setCoexistenceEnabled(false);
  }, [open]);

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    onSave({
      wabaId: wabaId.trim(),
      phoneNumberId: phoneNumberId.trim(),
      accessToken: accessToken.trim(),
      coexistenceEnabled
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Connect a WhatsApp number manually</DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Use this only if connecting through Meta&apos;s window doesn&apos;t
            work. You&apos;ll need the WhatsApp Business Account ID, phone
            number ID, and a Meta system-user access token with permission for
            this WhatsApp Business Account.
          </p>

          <div>
            <Label>WhatsApp Business Account ID</Label>
            <Input
              value={wabaId}
              onChange={(event) => setWabaId(event.target.value)}
              placeholder="1234567890"
              required
              className="mt-2"
            />
          </div>

          <div>
            <Label>Phone number ID</Label>
            <Input
              value={phoneNumberId}
              onChange={(event) => setPhoneNumberId(event.target.value)}
              placeholder="1234567890"
              required
              className="mt-2"
            />
          </div>

          <div>
            <Label>Access token</Label>
            <Textarea
              value={accessToken}
              onChange={(event) => setAccessToken(event.target.value)}
              placeholder="EAAG..."
              required
              className="mt-2 max-h-32"
            />
          </div>

          <label className="flex items-center gap-2 text-sm">
            <Checkbox
              checked={coexistenceEnabled}
              onCheckedChange={(checked) =>
                setCoexistenceEnabled(Boolean(checked))
              }
            />
            This number is also used in the WhatsApp Business app
          </label>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" isLoading={isSaving}>
              Connect
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
