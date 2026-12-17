import { AxiosError } from "axios";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Info,
  Loader2,
  Upload
} from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import * as XLSX from "xlsx";

import { importSubscribers } from "@/client-api/functions/subscribers";
import {
  ImportSubscribersResponse,
  SubscriberPayload
} from "@/client-api/types/subscribers.type";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { CountryCodeSelect } from "@/components/ui/country-code-select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@/components/ui/dialog";
import {
  combineImportResults,
  IMPORT_SAMPLE_CSV,
  importBatches,
  importResultMessage,
  ImportTotals,
  readImportRows,
  importStoppedText,
  skippedByReason
} from "@/lib/contacts";
import { importContactLimitNote } from "@/lib/contactLimit";
import { formatCount } from "@/lib/displayFormat";
import { cn } from "@/lib/utils";

interface ImportSubscribersModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** After a finished import, so the page can refresh its list and counts. */
  onImported?: (totals: ImportTotals) => void;
}

type Step = "file" | "check" | "done";

const PREVIEW_ROWS = 20;

const messageOf = (error: unknown, fallback: string) =>
  (error as AxiosError<{ message?: string }>)?.response?.data?.message ||
  fallback;

/** Sends every batch in turn (the backend takes 10,000 rows at a time). */
const runBatches = async (
  rows: SubscriberPayload[],
  countryIso: string,
  dryRun: boolean,
  onProgress?: (done: number) => void,
  consentConfirmed?: boolean
) => {
  const replies: ImportSubscribersResponse[] = [];
  let done = 0;
  for (const batch of importBatches(rows)) {
    try {
      replies.push(
        await importSubscribers({
          dryRun,
          subscribers: batch,
          countryIso,
          ...(consentConfirmed === undefined ? {} : { consentConfirmed })
        })
      );
    } catch (error) {
      // Earlier batches are already saved: say so instead of "nothing".
      if (dryRun || !replies.length) throw error;
      return { ...combineImportResults(replies), stoppedAfter: done, error };
    }
    done += batch.length;
    onProgress?.(done);
  }
  return { ...combineImportResults(replies), stoppedAfter: null, error: null };
};

function StepDots({ step }: { step: Step }) {
  const steps: Array<{ key: Step; label: string }> = [
    { key: "file", label: "File" },
    { key: "check", label: "Check" },
    { key: "done", label: "Done" }
  ];
  const at = steps.findIndex((item) => item.key === step);
  return (
    <ol className="flex items-center gap-2 text-xs" aria-label="Steps">
      {steps.map((item, index) => (
        <li
          key={item.key}
          aria-current={index === at ? "step" : undefined}
          className={cn(
            "flex items-center gap-1.5 font-medium",
            index <= at ? "text-primary" : "text-muted-foreground"
          )}
        >
          <span
            className={cn(
              "flex size-5 items-center justify-center rounded-full border text-[11px]",
              index < at && "border-primary bg-primary text-primary-foreground",
              index === at && "border-primary"
            )}
          >
            {index + 1}
          </span>
          {item.label}
          {index < steps.length - 1 && (
            <span className="mx-1 h-px w-4 bg-border" aria-hidden />
          )}
        </li>
      ))}
    </ol>
  );
}

/**
 * Import in three steps: choose a file (with a sample and the country for
 * numbers without a code), check what will happen (a dry run), then the
 * result. Only a phone number is needed. Starts over whenever it closes.
 */
export default function ImportSubscribersModal({
  open,
  onOpenChange,
  onImported
}: ImportSubscribersModalProps) {
  const [step, setStep] = useState<Step>("file");
  const [fileName, setFileName] = useState("");
  const [rows, setRows] = useState<SubscriberPayload[]>([]);
  const [withoutNumber, setWithoutNumber] = useState(0);
  const [countryCode, setCountryCode] = useState("+91");
  const [countryIso, setCountryIso] = useState("IN");
  const [readError, setReadError] = useState("");
  const [check, setCheck] = useState<ImportTotals | null>(null);
  const [checkError, setCheckError] = useState("");
  const [isChecking, setIsChecking] = useState(false);
  const [result, setResult] = useState<ImportTotals | null>(null);
  // Set when a big import stopped part way (the first part is saved).
  const [stoppedNote, setStoppedNote] = useState("");
  const [isImporting, setIsImporting] = useState(false);
  const [progress, setProgress] = useState(0);
  // Safe sending: unticked, new contacts can chat but get no broadcasts.
  const [consentConfirmed, setConsentConfirmed] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const reset = () => {
    setStep("file");
    setFileName("");
    setRows([]);
    setWithoutNumber(0);
    setReadError("");
    setCheck(null);
    setCheckError("");
    setIsChecking(false);
    setResult(null);
    setStoppedNote("");
    setIsImporting(false);
    setProgress(0);
    setConsentConfirmed(false);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const close = (next: boolean) => {
    if (next) return onOpenChange(true);
    if (isImporting) return; // finishes first
    reset();
    onOpenChange(false);
  };

  const runCheck = async (parsed: SubscriberPayload[], iso: string) => {
    setIsChecking(true);
    setCheck(null);
    setCheckError("");
    try {
      setCheck(await runBatches(parsed, iso, true));
    } catch (error) {
      setCheckError(
        messageOf(error, "The file couldn't be checked. You can still try.")
      );
    } finally {
      setIsChecking(false);
    }
  };

  const handleFile = async (file?: File) => {
    if (!file) return;
    setReadError("");
    try {
      // raw: a CSV's "+91 98765 43210" or "098…" stays text, not a number.
      const workbook = XLSX.read(await file.arrayBuffer(), { raw: true });
      const sheet = workbook.Sheets[workbook.SheetNames[0]];
      const parsed = readImportRows(
        XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet)
      );
      if (!parsed.rows.length) {
        setReadError(
          "No phone numbers found. Put them in a column called Phone."
        );
        return;
      }
      setFileName(file.name);
      setRows(parsed.rows);
      setWithoutNumber(parsed.withoutNumber);
      setStep("check");
      void runCheck(parsed.rows, countryIso);
    } catch {
      setReadError(
        "This file couldn't be read. Use a .csv, .xls or .xlsx file."
      );
    }
  };

  const startImport = async () => {
    setIsImporting(true);
    setProgress(0);
    try {
      const sent = await runBatches(
        rows,
        countryIso,
        false,
        setProgress,
        consentConfirmed
      );
      const { stoppedAfter, error, ...counts } = sent;
      // Rows without a number never went to the server; count them too.
      const totals = {
        ...counts,
        skipped: counts.skipped + (stoppedAfter === null ? withoutNumber : 0)
      };
      setResult(totals);
      setStoppedNote(
        stoppedAfter === null
          ? ""
          : importStoppedText(
              stoppedAfter,
              rows.length,
              messageOf(error, "Something went wrong.")
            )
      );
      setStep("done");
      if (stoppedAfter === null) toast.success(importResultMessage(totals));
      onImported?.(totals);
    } catch (error) {
      toast.error(messageOf(error, "The contacts couldn't be imported."));
    } finally {
      setIsImporting(false);
    }
  };

  const downloadSample = () => {
    const url = URL.createObjectURL(
      new Blob([`﻿${IMPORT_SAMPLE_CSV}`], {
        type: "text/csv;charset=utf-8"
      })
    );
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "contacts-sample.csv";
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const listNote = check
    ? importContactLimitNote({
        contactsAfterImport: check.contactsAfterImport,
        subscriberLimit: check.subscriberLimit ?? undefined
      })
    : null;
  const skipped = check
    ? skippedByReason(check.skippedRows, withoutNumber)
    : [];
  const resultSkipped = result
    ? skippedByReason(result.skippedRows, withoutNumber)
    : [];
  const toImport = check ? check.added + check.updated : rows.length;

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader className="gap-3">
          <DialogTitle>Import contacts</DialogTitle>
          <DialogDescription className="sr-only">
            Add contacts from a spreadsheet in three steps.
          </DialogDescription>
          <StepDots step={step} />
        </DialogHeader>

        {step === "file" && (
          <div className="space-y-4">
            <label className="flex cursor-pointer flex-col items-center gap-2 rounded-lg border border-dashed bg-muted/30 px-4 py-8 text-center hover:bg-muted/60 focus-within:ring-2 focus-within:ring-ring">
              <FileSpreadsheet className="size-8 text-primary" />
              <span className="text-sm font-medium">Choose a spreadsheet</span>
              <span className="text-xs text-muted-foreground">
                .csv, .xls or .xlsx
              </span>
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,.xls,.xlsx"
                aria-label="Choose a spreadsheet"
                className="sr-only"
                onChange={(event) => handleFile(event.target.files?.[0])}
              />
            </label>
            {readError && (
              <p role="alert" className="text-sm text-destructive">
                {readError}
              </p>
            )}
            <div className="space-y-1 text-sm text-muted-foreground">
              <p>
                One row per contact, with a <b>Phone</b> column. First name,
                last name and tags are optional.
              </p>
              <p>
                Contacts already saved keep their tags; the file adds to them.
                Anyone who opted out stays opted out.
              </p>
              <button
                type="button"
                onClick={downloadSample}
                className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-primary hover:underline"
              >
                <Download className="size-4" />
                Download a sample file
              </button>
            </div>
            <div className="flex flex-col gap-2 rounded-md bg-muted/40 p-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm">Numbers without a country code are from</p>
              <CountryCodeSelect
                value={countryCode}
                onValueChange={setCountryCode}
                onCountryIsoChange={setCountryIso}
                className="h-9 w-full sm:w-56"
              />
            </div>
          </div>
        )}

        {step === "check" && (
          <div className="space-y-4">
            <p className="text-sm">
              <span className="font-medium">{fileName}</span>{" "}
              <span className="text-muted-foreground">
                · {formatCount(rows.length + withoutNumber)} rows
              </span>
            </p>

            {isChecking ? (
              <p className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="size-4 animate-spin" />
                Checking the file…
              </p>
            ) : check ? (
              <dl className="grid grid-cols-3 gap-2 text-center">
                {[
                  ["New contacts", check.added],
                  ["Already saved", check.updated],
                  ["Skipped", check.skipped + withoutNumber]
                ].map(([label, value]) => (
                  <div key={label} className="rounded-md bg-muted/50 p-3">
                    <dd className="font-heading text-xl font-semibold">
                      {formatCount(Number(value))}
                    </dd>
                    <dt className="text-xs text-muted-foreground">{label}</dt>
                  </div>
                ))}
              </dl>
            ) : null}

            {checkError && (
              <p
                role="alert"
                className="rounded-md bg-amber-50 p-3 text-sm text-amber-900"
              >
                {checkError}
              </p>
            )}

            {skipped.length > 0 && (
              <ul className="space-y-1 text-sm text-muted-foreground">
                {skipped.map((item) => (
                  <li key={item.reason}>
                    Skipped: {item.text} ({formatCount(item.count)})
                  </li>
                ))}
              </ul>
            )}

            <div className="space-y-1.5">
              <label className="flex cursor-pointer items-start gap-3 rounded-lg border bg-white p-4 text-sm">
                <Checkbox
                  checked={consentConfirmed}
                  onCheckedChange={(value) =>
                    setConsentConfirmed(value === true)
                  }
                  className="mt-0.5"
                />
                <span>
                  These contacts agreed to get WhatsApp messages from you
                </span>
              </label>
              {!consentConfirmed && (
                <p className="text-xs text-muted-foreground">
                  Without this, new contacts won&apos;t get broadcasts.
                </p>
              )}
            </div>

            {/* Every new WhatsApp contact counts toward the plan. */}
            {listNote && (
              <p className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950">
                <Info className="mt-0.5 size-4 shrink-0 text-amber-600" />
                {listNote}
              </p>
            )}

            <div className="overflow-x-auto rounded-lg border">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-muted-foreground">
                    <th className="px-3 py-2 font-medium">Phone</th>
                    <th className="px-3 py-2 font-medium">Name</th>
                    <th className="px-3 py-2 font-medium">Tags</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.slice(0, PREVIEW_ROWS).map((row, index) => (
                    <tr
                      key={`${row.phoneNumber}-${index}`}
                      className="border-t"
                    >
                      <td className="px-3 py-2 whitespace-nowrap">
                        {row.phoneNumber}
                      </td>
                      <td className="px-3 py-2">
                        {[row.firstName, row.lastName]
                          .filter(Boolean)
                          .join(" ") || (
                          <span className="text-muted-foreground">No name</span>
                        )}
                      </td>
                      <td className="px-3 py-2">
                        {row.tags?.join(", ") || (
                          <span className="text-muted-foreground">–</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {rows.length > PREVIEW_ROWS && (
                <p className="border-t px-3 py-2 text-xs text-muted-foreground">
                  And {formatCount(rows.length - PREVIEW_ROWS)} more rows.
                </p>
              )}
            </div>

            {isImporting && rows.length > 10_000 && (
              <p className="text-sm text-muted-foreground">
                Importing {formatCount(progress)} of {formatCount(rows.length)}…
              </p>
            )}
          </div>
        )}

        {step === "done" && result && (
          <div className="space-y-3 text-center">
            {stoppedNote ? (
              <AlertTriangle className="mx-auto size-10 text-amber-600" />
            ) : (
              <CheckCircle2 className="mx-auto size-10 text-primary" />
            )}
            <p className="font-medium">{importResultMessage(result)}</p>
            {stoppedNote && (
              <p className="text-sm text-amber-700">{stoppedNote}</p>
            )}
            {resultSkipped.length > 0 && (
              <ul className="space-y-1 text-sm text-muted-foreground">
                {resultSkipped.map((item) => (
                  <li key={item.reason}>
                    Skipped: {item.text} ({formatCount(item.count)})
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        <DialogFooter>
          {step === "file" && (
            <Button variant="outline" onClick={() => close(false)}>
              Cancel
            </Button>
          )}
          {step === "check" && (
            <>
              <Button variant="outline" disabled={isImporting} onClick={reset}>
                <ArrowLeft className="size-4" />
                Choose another file
              </Button>
              <Button
                disabled={isChecking || isImporting || toImport === 0}
                isLoading={isImporting}
                onClick={startImport}
              >
                <Upload className="size-4" />
                Import {formatCount(toImport)} contact
                {toImport === 1 ? "" : "s"}
              </Button>
            </>
          )}
          {step === "done" && (
            <Button onClick={() => close(false)}>Done</Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
