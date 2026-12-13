import { ChangeEvent, ReactNode, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AxiosError } from "axios";
import {
  Eye,
  FileText,
  HelpCircle,
  Loader2,
  Plus,
  RefreshCcw,
  Trash2,
  UploadCloud,
  X
} from "lucide-react";
import { toast } from "sonner";

import {
  createKnowledgeTextSource,
  deleteKnowledgeSource,
  listKnowledgeChunks,
  listKnowledgeSources,
  reingestKnowledgeSource,
  toggleKnowledgeChunk,
  toggleKnowledgeSource,
  uploadKnowledgeSource
} from "@/client-api/functions/bot";
import { KnowledgeSource } from "@/client-api/types/bot.type";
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
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
import { ListLoadingSkeleton } from "@/components/ui/loading-skeletons";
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
import { useOrganizationStore } from "@/stores/organizationStore";
import { formatWhen } from "@/lib/displayFormat";

type SourceFormType = "text" | "faq" | "file";

export const KNOWLEDGE_POLL_MS = 5000;

export const hasSourceInProgress = (
  sources?: Pick<KnowledgeSource, "status">[]
) =>
  Boolean(
    sources?.some(
      (source) => source.status === "pending" || source.status === "processing"
    )
  );

const emptyFaqEntry = () => ({ question: "", answer: "" });

const formatDate = (value?: string) => formatWhen(value);

const sourceIcon = (type: KnowledgeSource["type"]) =>
  type === "faq" ? HelpCircle : FileText;

export function KnowledgeBaseSection({
  headerActions,
  title = "Knowledge base",
  description
}: {
  /** Extra buttons shown before "Add source" (e.g. the AI tab's Test). */
  headerActions?: ReactNode;
  title?: string;
  description?: string;
} = {}) {
  const activeOrganization = useOrganizationStore(
    (state) => state.activeOrganization
  );
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [sourceType, setSourceType] = useState<SourceFormType>("text");
  const [form, setForm] = useState({ title: "", content: "" });
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [faqEntries, setFaqEntries] = useState([emptyFaqEntry()]);
  const [selectedSource, setSelectedSource] = useState<KnowledgeSource | null>(
    null
  );
  const [sourceToArchive, setSourceToArchive] =
    useState<KnowledgeSource | null>(null);
  const [isAddSourceOpen, setIsAddSourceOpen] = useState(false);

  const { data, refetch, isLoading, isError } = useQuery({
    queryKey: ["bot-knowledge-sources", activeOrganization?._id],
    queryFn: listKnowledgeSources,
    enabled: Boolean(activeOrganization?._id),
    meta: { showToast: false },
    // Keep checking while a source is still being read, so it turns ready
    // (or failed) without a page reload.
    refetchInterval: (query) =>
      hasSourceInProgress(query.state.data?.data?.sources)
        ? KNOWLEDGE_POLL_MS
        : false
  });

  const sources = data?.data?.sources || [];

  const queryClient = useQueryClient();
  const chunksQueryKey = ["knowledge-chunks", selectedSource?._id];
  const { data: chunksData, isLoading: isLoadingChunks } = useQuery({
    queryKey: chunksQueryKey,
    queryFn: () => listKnowledgeChunks(selectedSource!._id),
    enabled: Boolean(selectedSource?._id)
  });
  const chunks = chunksData?.data?.chunks || [];

  const {
    mutate: toggleChunkMutate,
    isPending: isTogglingChunk,
    variables: togglingChunkVariables
  } = useMutation({
    mutationFn: toggleKnowledgeChunk,
    meta: { showToast: false },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: chunksQueryKey });
    },
    onError: () => {
      toast.error("Couldn't update that section. Try again.");
    }
  });

  const { mutate: createText, isPending: isCreating } = useMutation({
    mutationFn: createKnowledgeTextSource,
    meta: { showToast: false },
    onSuccess: () => {
      setForm({ title: "", content: "" });
      setFaqEntries([emptyFaqEntry()]);
      setIsAddSourceOpen(false);
      toast.success("Knowledge source added.");
      refetch();
    },
    onError: (error: AxiosError<{ message?: string }>) => {
      toast.error(
        error.response?.data?.message || "Couldn't add that knowledge source."
      );
    }
  });

  const { mutate: uploadFile, isPending: isUploading } = useMutation({
    mutationFn: uploadKnowledgeSource,
    meta: { showToast: false },
    onSuccess: () => {
      setForm({ title: "", content: "" });
      setSourceFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      setIsAddSourceOpen(false);
      toast.success("File source uploaded.");
      refetch();
    },
    onError: (error: AxiosError<{ message?: string }>) => {
      toast.error(
        error.response?.data?.message || "Couldn't upload that file."
      );
    }
  });

  const { mutate: deleteSource } = useMutation({
    mutationFn: deleteKnowledgeSource,
    meta: { showToast: false },
    onSuccess: () => {
      toast.success("Knowledge source deleted.");
      setSourceToArchive(null);
      refetch();
    },
    onError: (error: AxiosError<{ message?: string }>) => {
      toast.error(
        error.response?.data?.message || "Couldn't delete that source."
      );
    }
  });

  const {
    mutate: toggleSourceMutate,
    isPending: isTogglingSource,
    variables: togglingSourceVariables
  } = useMutation({
    mutationFn: toggleKnowledgeSource,
    meta: { showToast: false },
    onSuccess: (res) => {
      toast.success(res.message || "Knowledge source updated.");
      refetch();
    },
    onError: () => {
      toast.error("Couldn't update that source. Try again.");
    }
  });

  const { mutate: reingestSource } = useMutation({
    mutationFn: reingestKnowledgeSource,
    meta: { showToast: false },
    onSuccess: () => {
      toast.success("Knowledge source queued for re-ingestion.");
      refetch();
    },
    onError: (error: AxiosError<{ message?: string }>) => {
      toast.error(
        error.response?.data?.message ||
          "Couldn't queue that source for re-ingestion."
      );
    }
  });

  const handleFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setSourceFile(file);
  };

  const handleCreateSource = () => {
    const title = form.title.trim();
    if (!title) {
      toast.error("Add a title for this knowledge source.");
      return;
    }

    if (sourceType === "text") {
      const content = form.content.trim();
      if (!content) {
        toast.error("Add content for this text source.");
        return;
      }
      createText({ type: "text", title, content });
      return;
    }

    if (sourceType === "file") {
      if (!sourceFile) {
        toast.error("Choose a TXT, PDF, or DOCX file to upload.");
        return;
      }
      const formData = new FormData();
      formData.append("title", title);
      formData.append("file", sourceFile);
      uploadFile(formData);
      return;
    }

    const cleanedFaqEntries = faqEntries
      .map((entry) => ({
        question: entry.question.trim(),
        answer: entry.answer.trim()
      }))
      .filter((entry) => entry.question || entry.answer);
    const incompleteEntry = cleanedFaqEntries.find(
      (entry) => !entry.question || !entry.answer
    );

    if (!cleanedFaqEntries.length) {
      toast.error("Add at least one FAQ question and answer.");
      return;
    }
    if (incompleteEntry) {
      toast.error("Every FAQ row needs both a question and an answer.");
      return;
    }

    createText({
      type: "faq",
      title,
      faqEntries: cleanedFaqEntries
    });
  };

  return (
    <>
      <div className="mb-3 flex items-center justify-between gap-3">
        <div>
          <h2 className="font-heading text-base font-semibold">{title}</h2>
          <p className="text-sm text-muted-foreground">
            {description ??
              `${sources.length} source${sources.length === 1 ? "" : "s"} for AI fallback answers.`}
          </p>
        </div>
        <div className="flex shrink-0 gap-2">
          {headerActions}
          <Button size="sm" onClick={() => setIsAddSourceOpen(true)}>
            <Plus className="size-4" />
            Add source
          </Button>
        </div>
      </div>

      <div className="min-w-0 space-y-3">
        {isLoading ? (
          <ListLoadingSkeleton rows={5} />
        ) : isError && !sources.length ? (
          <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-6 text-center">
            <p className="font-heading text-base font-semibold">
              We couldn&apos;t load your knowledge sources
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              Check your connection and try again.
            </p>
            <Button
              size="sm"
              variant="outline"
              className="mt-4"
              onClick={() => refetch()}
            >
              Try again
            </Button>
          </div>
        ) : sources.length ? (
          sources.map((source) => {
            const Icon = sourceIcon(source.type);
            const isSourceEnabled = !source.disabledAt;
            return (
              <Card
                key={source._id}
                className={cn(
                  "rounded-lg !p-0",
                  !isSourceEnabled && "opacity-60"
                )}
              >
                <CardContent className="flex items-center gap-3 p-4">
                  <div className="flex size-10 shrink-0 items-center justify-center rounded-sm bg-primary/10 text-primary">
                    <Icon className="size-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate font-medium">{source.title}</p>
                      <Badge variant="secondary" className="capitalize">
                        {source.type}
                      </Badge>
                      <Badge
                        variant={
                          source.status === "failed" ? "destructive" : "default"
                        }
                        className="capitalize"
                      >
                        {source.status}
                      </Badge>
                      {!isSourceEnabled && (
                        <Badge variant="secondary">Disabled</Badge>
                      )}
                    </div>
                    <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
                      <span>{source.chunkCount || 0} sections</span>
                      <span>
                        {source.filename ||
                          `Updated ${formatDate(source.updatedAt)}`}
                      </span>
                      {source.ingestError && (
                        <span className="text-destructive">
                          {source.ingestError}
                        </span>
                      )}
                    </div>
                  </div>
                  <Switch
                    checked={isSourceEnabled}
                    disabled={
                      isTogglingSource &&
                      togglingSourceVariables?.sourceId === source._id
                    }
                    title={
                      isSourceEnabled
                        ? "Disable this source for AI fallback"
                        : "Enable this source for AI fallback"
                    }
                    onCheckedChange={(checked) =>
                      toggleSourceMutate({
                        sourceId: source._id,
                        disabled: !checked
                      })
                    }
                  />
                  <Button
                    size="icon"
                    variant="outline"
                    className="cursor-pointer"
                    tooltip="View source details"
                    onClick={() => setSelectedSource(source)}
                  >
                    <Eye className="size-4" />
                  </Button>
                  <Button
                    size="icon"
                    variant="outline"
                    className="cursor-pointer"
                    tooltip="Re-ingest this knowledge source"
                    onClick={() => reingestSource(source._id)}
                  >
                    <RefreshCcw className="size-4" />
                  </Button>
                  <Button
                    size="icon"
                    variant="outline"
                    className="cursor-pointer text-destructive hover:text-destructive"
                    tooltip="Delete this knowledge source"
                    onClick={() => setSourceToArchive(source)}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </CardContent>
              </Card>
            );
          })
        ) : (
          <div className="rounded-lg border bg-muted/10 p-6 text-center">
            <p className="font-heading text-base font-semibold">
              No knowledge sources yet
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              The AI can only answer from what you add here. Pick a way to
              start:
            </p>
            <div className="mt-4 grid gap-3 text-left sm:grid-cols-3">
              {(
                [
                  {
                    type: "text",
                    icon: FileText,
                    title: "Paste text",
                    description: "Policies, pricing, opening hours."
                  },
                  {
                    type: "faq",
                    icon: HelpCircle,
                    title: "Add FAQs",
                    description: "Questions with their exact answers."
                  },
                  {
                    type: "file",
                    icon: UploadCloud,
                    title: "Upload a document",
                    description: "A PDF or document you already have."
                  }
                ] as const
              ).map((option) => (
                <button
                  key={option.type}
                  type="button"
                  className="cursor-pointer rounded-md border bg-white p-3 transition hover:border-primary/40 hover:shadow-xs"
                  onClick={() => {
                    setSourceType(option.type);
                    setIsAddSourceOpen(true);
                  }}
                >
                  <option.icon className="size-4 text-primary" />
                  <p className="mt-2 text-sm font-medium">{option.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {option.description}
                  </p>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      <Dialog open={isAddSourceOpen} onOpenChange={setIsAddSourceOpen}>
        <DialogContent className="flex max-h-[85vh] flex-col overflow-hidden sm:max-w-lg">
          <DialogHeader className="shrink-0">
            <DialogTitle>Add knowledge source</DialogTitle>
            <DialogDescription>
              Add text, FAQs, or upload a document for AI fallback.
            </DialogDescription>
          </DialogHeader>
          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto pr-1">
            <div className="grid gap-3 sm:grid-cols-[140px_1fr]">
              <div className="space-y-2 w-full">
                <Label>Type</Label>
                <Select
                  value={sourceType}
                  onValueChange={(value) =>
                    setSourceType(value as SourceFormType)
                  }
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="text">Text</SelectItem>
                    <SelectItem value="faq">FAQ</SelectItem>
                    <SelectItem value="file">File</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="knowledge-title">Title</Label>
                <Input
                  id="knowledge-title"
                  maxLength={200}
                  placeholder="Refund policy"
                  value={form.title}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      title: event.target.value
                    }))
                  }
                />
              </div>
            </div>
            {sourceType === "text" ? (
              <Textarea
                placeholder="Paste policy, support script, or product details"
                className="min-h-44 max-h-[400px] overflow-y-auto resize-y"
                maxLength={50000}
                value={form.content}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    content: event.target.value
                  }))
                }
              />
            ) : sourceType === "faq" ? (
              <div className="space-y-3">
                {faqEntries.map((entry, index) => (
                  <div
                    key={index}
                    className="space-y-2 rounded-md border bg-muted/20 p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <Label>FAQ {index + 1}</Label>
                      {faqEntries.length > 1 && (
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="size-8"
                          tooltip="Remove FAQ"
                          onClick={() =>
                            setFaqEntries((current) =>
                              current.filter(
                                (_, itemIndex) => itemIndex !== index
                              )
                            )
                          }
                        >
                          <X className="size-4" />
                        </Button>
                      )}
                    </div>
                    <Input
                      maxLength={2000}
                      placeholder="Question customers ask"
                      value={entry.question}
                      onChange={(event) =>
                        setFaqEntries((current) =>
                          current.map((item, itemIndex) =>
                            itemIndex === index
                              ? { ...item, question: event.target.value }
                              : item
                          )
                        )
                      }
                    />
                    <Textarea
                      maxLength={8000}
                      className="min-h-24 max-h-[400px] overflow-y-auto resize-y"
                      placeholder="Answer the AI should use"
                      value={entry.answer}
                      onChange={(event) =>
                        setFaqEntries((current) =>
                          current.map((item, itemIndex) =>
                            itemIndex === index
                              ? { ...item, answer: event.target.value }
                              : item
                          )
                        )
                      }
                    />
                  </div>
                ))}
                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  disabled={faqEntries.length >= 200}
                  onClick={() =>
                    setFaqEntries((current) => [...current, emptyFaqEntry()])
                  }
                >
                  <Plus className="size-4" />
                  Add FAQ row
                </Button>
              </div>
            ) : (
              <div className="space-y-2 rounded-md border border-dashed bg-muted/20 p-3">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".txt,.pdf,.docx,text/plain,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                  className="hidden"
                  onChange={handleFile}
                />
                <Button
                  type="button"
                  variant="outline"
                  className="w-full cursor-pointer"
                  disabled={isUploading}
                  onClick={() => fileInputRef.current?.click()}
                >
                  <UploadCloud className="size-4" />
                  {sourceFile ? "Replace file" : "Choose file"}
                </Button>
                <p className="truncate text-xs text-muted-foreground">
                  {sourceFile
                    ? sourceFile.name
                    : "TXT, PDF, or DOCX. The title above is saved with the source."}
                </p>
              </div>
            )}
          </div>
          <DialogFooter className="shrink-0">
            <Button
              className="w-full cursor-pointer"
              disabled={
                isCreating ||
                isUploading ||
                !form.title.trim() ||
                (sourceType === "file" && !sourceFile)
              }
              onClick={handleCreateSource}
            >
              {(isCreating || isUploading) && (
                <Loader2 className="mr-2 size-4 animate-spin" />
              )}
              Add {sourceType === "faq" ? "FAQ" : sourceType} source
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(selectedSource)}
        onOpenChange={() => setSelectedSource(null)}
      >
        <DialogContent className="flex max-h-[85vh] flex-col overflow-hidden sm:max-w-2xl">
          <DialogHeader className="shrink-0 pr-8">
            <DialogTitle>{selectedSource?.title}</DialogTitle>
            <DialogDescription>Details of this source.</DialogDescription>
          </DialogHeader>
          {selectedSource && (
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overflow-x-hidden pr-1">
              <div className="grid gap-3 text-sm sm:grid-cols-3">
                <div className="rounded-md bg-muted/40 p-3">
                  <p className="text-xs text-muted-foreground">Type</p>
                  <p className="mt-1 font-medium capitalize">
                    {selectedSource.type}
                  </p>
                </div>
                <div className="rounded-md bg-muted/40 p-3">
                  <p className="text-xs text-muted-foreground">Status</p>
                  <p className="mt-1 font-medium capitalize">
                    {selectedSource.status}
                  </p>
                </div>
                <div className="rounded-md bg-muted/40 p-3">
                  <p className="text-xs text-muted-foreground">Sections</p>
                  <p className="mt-1 font-medium">
                    {selectedSource.chunkCount || 0}
                  </p>
                </div>
              </div>

              {selectedSource.type === "text" && (
                <div className="rounded-md border p-3">
                  <p className="mb-2 text-xs font-medium text-muted-foreground">
                    Content
                  </p>
                  <p className="whitespace-pre-wrap text-sm">
                    {selectedSource.content || "No content stored."}
                  </p>
                </div>
              )}

              {selectedSource.type === "faq" && (
                <div className="space-y-2">
                  {(selectedSource.faqEntries || []).map((entry, index) => (
                    <div key={index} className="rounded-md border p-3">
                      <p className="text-sm font-medium">{entry.question}</p>
                      <p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">
                        {entry.answer}
                      </p>
                    </div>
                  ))}
                  {!selectedSource.faqEntries?.length && (
                    <p className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">
                      No FAQ rows stored.
                    </p>
                  )}
                </div>
              )}

              {selectedSource.type === "file" && (
                <div className="rounded-md border p-3 text-sm">
                  <p className="font-medium">
                    {selectedSource.filename || selectedSource.title}
                  </p>
                  <p className="mt-1 text-muted-foreground">
                    {selectedSource.mimeType || "Uploaded file"}
                  </p>
                  {selectedSource.cloudinaryUrl && (
                    <a
                      href={selectedSource.cloudinaryUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-3 inline-flex text-primary hover:underline"
                    >
                      Open file
                    </a>
                  )}
                </div>
              )}

              {selectedSource.ingestError && (
                <div className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
                  {selectedSource.ingestError}
                </div>
              )}

              <div>
                <p className="mb-2 text-xs font-medium text-muted-foreground">
                  Sections. Turn off any the AI shouldn&apos;t use; they
                  aren&apos;t deleted.
                </p>
                {isLoadingChunks ? (
                  <ListLoadingSkeleton rows={3} />
                ) : chunks.length ? (
                  <div className="space-y-2">
                    {chunks.map((chunk) => {
                      const isEnabled = !chunk.disabledAt;
                      return (
                        <div
                          key={chunk._id}
                          className="flex items-start gap-3 rounded-md border p-3"
                        >
                          <div className="min-w-0 flex-1">
                            <p
                              className={cn(
                                "line-clamp-3 text-sm",
                                !isEnabled &&
                                  "text-muted-foreground line-through"
                              )}
                            >
                              {chunk.content}
                            </p>
                            <p className="mt-1 text-xs text-muted-foreground">
                              Section {chunk.order + 1}
                            </p>
                          </div>
                          <Switch
                            checked={isEnabled}
                            disabled={
                              isTogglingChunk &&
                              togglingChunkVariables?.chunkId === chunk._id
                            }
                            title={
                              isEnabled
                                ? "Disable this section"
                                : "Enable this section"
                            }
                            onCheckedChange={(checked) =>
                              toggleChunkMutate({
                                chunkId: chunk._id,
                                disabled: !checked
                              })
                            }
                          />
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">
                    No sections stored for this source.
                  </p>
                )}
              </div>
            </div>
          )}
          {selectedSource && (
            <div className="grid shrink-0 gap-2 border-t pt-3 text-xs text-muted-foreground sm:grid-cols-2">
              <p>Last ingested: {formatDate(selectedSource.lastIngestedAt)}</p>
              <p>Updated: {formatDate(selectedSource.updatedAt)}</p>
            </div>
          )}
          <DialogFooter className="shrink-0">
            <Button variant="outline" onClick={() => setSelectedSource(null)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={Boolean(sourceToArchive)}
        onOpenChange={(open) => !open && setSourceToArchive(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this knowledge source?</AlertDialogTitle>
            <AlertDialogDescription>
              {sourceToArchive?.title
                ? `"${sourceToArchive.title}"`
                : "This source"}{" "}
              and all of its sections will stop being used by the AI
              immediately, and will be permanently removed in 30 days.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-white hover:bg-destructive/90"
              onClick={() =>
                sourceToArchive && deleteSource(sourceToArchive._id)
              }
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
