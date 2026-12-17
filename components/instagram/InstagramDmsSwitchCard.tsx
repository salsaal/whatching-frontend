import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { MessageSquareText } from "lucide-react";
import { toast } from "sonner";

import { getApiErrorMessage } from "@/client-api/functions/bot";
import {
  getInstagramAutomationSettings,
  getInstagramCanvases,
  updateInstagramAutomationSettings,
  updateInstagramCanvasStatus
} from "@/client-api/functions/instagram";
import type { InstagramCanvasRecord } from "@/client-api/types/instagram.type";
import { SwitchCard } from "@/components/bot/BotSwitches";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle
} from "@/components/ui/alert-dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { flowDisplayName } from "@/lib/flowBuilder";
import {
  answeringInstagramFlow,
  DM_SWITCH_TEXT,
  FLOW_OFF_TEXT,
  isInstagramFlowApplied
} from "@/lib/instagram";
import { useOrganizationStore } from "@/stores/organizationStore";

const NONE = "none";

type Confirm =
  | { kind: "switchOff" }
  | { kind: "flowOff"; flow: InstagramCanvasRecord }
  | {
      kind: "flowChange";
      flow: InstagramCanvasRecord;
      current: InstagramCanvasRecord;
    };

/**
 * "Instagram DMs": the workspace's DM switch, like the WhatsApp bot's, with
 * the flow answering DMs picked in the same box. Only one flow is on at a
 * time (switching one on switches the others off on the server). Turning
 * the switch off, or changing or removing the flow, asks first.
 */
export function InstagramDmsSwitchCard({
  username,
  showFlowPicker = true
}: {
  username?: string | null;
  /** Settings shows the switch only; DMs shows the flow too. */
  showFlowPicker?: boolean;
}) {
  const orgId = useOrganizationStore((state) => state.activeOrganization?._id);
  const queryClient = useQueryClient();
  const settingsKey = ["instagram-automation-settings", orgId];
  const [confirm, setConfirm] = useState<Confirm | null>(null);

  const { data: settingsData } = useQuery({
    queryKey: settingsKey,
    queryFn: getInstagramAutomationSettings,
    enabled: Boolean(orgId)
  });
  const { data: canvasesData, isLoading: isCanvasesLoading } = useQuery({
    queryKey: ["instagram-canvases", orgId],
    queryFn: getInstagramCanvases,
    enabled: Boolean(orgId)
  });
  const settings = settingsData?.data.settings;
  const isOn = Boolean(settings?.isAutomationEnabled);
  const canvases = canvasesData?.data.canvases || [];
  const readyFlows = canvases.filter(isInstagramFlowApplied);
  const answering = answeringInstagramFlow(canvases);

  const refreshAll = () => {
    void queryClient.invalidateQueries({ queryKey: ["instagram-canvases"] });
    void queryClient.invalidateQueries({ queryKey: ["instagram-canvas"] });
    void queryClient.invalidateQueries({ queryKey: ["instagram-overview"] });
  };

  const { mutate: updateSettings, isPending: isSaving } = useMutation({
    mutationFn: updateInstagramAutomationSettings,
    meta: { showToast: false },
    onSuccess: (response) => {
      queryClient.setQueryData(settingsKey, response);
      refreshAll();
    },
    onError: (error) =>
      toast.error(getApiErrorMessage(error, "Couldn't change that. Try again."))
  });
  const { mutate: setFlowStatus, isPending: isSwitching } = useMutation({
    mutationFn: updateInstagramCanvasStatus,
    meta: { showToast: false },
    onSuccess: (_response, variables) => {
      toast.success(
        variables.status === "active"
          ? "This flow answers DMs now."
          : "No flow answers DMs now."
      );
      refreshAll();
    },
    onError: (error) =>
      toast.error(getApiErrorMessage(error, "Couldn't change that. Try again."))
  });

  const chooseFlow = (value: string) => {
    if (value === NONE) {
      if (answering) setConfirm({ kind: "flowOff", flow: answering });
      return;
    }
    const flow = readyFlows.find((canvas) => canvas._id === value);
    if (!flow || flow._id === answering?._id) return;
    if (answering) setConfirm({ kind: "flowChange", flow, current: answering });
    else setFlowStatus({ canvasId: flow._id, status: "active" });
  };

  const confirmAction = () => {
    if (!confirm) return;
    if (confirm.kind === "switchOff")
      updateSettings({ isAutomationEnabled: false });
    if (confirm.kind === "flowOff")
      setFlowStatus({ canvasId: confirm.flow._id, status: "inactive" });
    if (confirm.kind === "flowChange")
      setFlowStatus({ canvasId: confirm.flow._id, status: "active" });
    setConfirm(null);
  };

  const accountName = username ? `@${username}` : "your Instagram DMs";

  return (
    <>
      <SwitchCard
        icon={MessageSquareText}
        title={DM_SWITCH_TEXT.title}
        isActive={isOn && Boolean(answering)}
        line={
          <p className="text-sm text-muted-foreground">
            {!settings
              ? "Checking…"
              : isOn
                ? DM_SWITCH_TEXT.on
                : DM_SWITCH_TEXT.off}
          </p>
        }
        control={
          <Switch
            checked={isOn}
            disabled={!settings || isSaving}
            aria-label={DM_SWITCH_TEXT.title}
            className="h-7 w-12 [&>span]:size-6"
            onCheckedChange={(checked) => {
              if (checked) updateSettings({ isAutomationEnabled: true });
              else setConfirm({ kind: "switchOff" });
            }}
          />
        }
      >
        {showFlowPicker && !isCanvasesLoading ? (
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="text-sm font-medium">Answering now</p>
              <p className="text-xs text-muted-foreground">
                {readyFlows.length
                  ? "One flow answers DMs at a time."
                  : "Build a flow below and click Activate, then choose it here."}
              </p>
            </div>
            <Select
              value={answering?._id || NONE}
              disabled={isSwitching || !readyFlows.length}
              onValueChange={chooseFlow}
            >
              <SelectTrigger
                className="h-10 w-full bg-white sm:w-64"
                aria-label="Flow answering DMs"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NONE}>No flow</SelectItem>
                {readyFlows.map((flow) => (
                  <SelectItem key={flow._id} value={flow._id}>
                    {flowDisplayName(flow.name)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        ) : null}
      </SwitchCard>

      <AlertDialog
        open={Boolean(confirm)}
        onOpenChange={(open) => !open && setConfirm(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirm?.kind === "switchOff"
                ? DM_SWITCH_TEXT.confirmTitle(username)
                : confirm?.kind === "flowOff"
                  ? FLOW_OFF_TEXT.title(username)
                  : `“${flowDisplayName(
                      confirm?.kind === "flowChange" ? confirm.current.name : ""
                    )}” is answering ${accountName} now. Use “${flowDisplayName(
                      confirm?.kind === "flowChange" ? confirm.flow.name : ""
                    )}” instead?`}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirm?.kind === "switchOff"
                ? DM_SWITCH_TEXT.confirmDescription
                : confirm?.kind === "flowOff"
                  ? FLOW_OFF_TEXT.description
                  : "Only one flow answers your Instagram DMs at a time."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className={
                confirm?.kind === "flowChange"
                  ? undefined
                  : "bg-destructive text-white hover:bg-destructive/90"
              }
              onClick={confirmAction}
            >
              {confirm?.kind === "flowChange"
                ? "Use this flow"
                : confirm?.kind === "flowOff"
                  ? "Switch off"
                  : "Turn off"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
