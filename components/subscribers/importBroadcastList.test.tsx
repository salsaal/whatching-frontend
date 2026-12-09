import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor
} from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;

const importSubscribers = vi.fn();
vi.mock("@/client-api/functions/subscribers", () => ({
  importSubscribers: (payload: unknown) => importSubscribers(payload)
}));

const { default: ImportSubscribersModal } = await import(
  "@/components/subscribers/ImportSubscribersModal"
);

// Ravi has no name: names are optional. The blank Phone row is skipped.
const csv = () =>
  new File(
    [
      "Phone,First name,Tags\n+919800000001,Asha,VIP\n+919800000002,,\n,Nobody,\n"
    ],
    "contacts.csv",
    { type: "text/csv" }
  );

function Harness({ onImported = vi.fn() }: { onImported?: () => void }) {
  const [open, setOpen] = useState(true);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Open import
      </button>
      <ImportSubscribersModal
        open={open}
        onOpenChange={setOpen}
        onImported={onImported}
      />
    </>
  );
}

const renderDialog = (onImported?: () => void) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Harness onImported={onImported} />
    </QueryClientProvider>
  );

const chooseFile = (file = csv()) =>
  fireEvent.change(screen.getByLabelText("Choose a spreadsheet"), {
    target: { files: [file] }
  });

const summary = (extra: Record<string, unknown> = {}) => ({
  data: {
    summary: {
      newSubscribers: 1,
      updatedSubscribers: 1,
      skippedRows: [],
      ...extra
    }
  }
});

const NOTE =
  "This import takes your sending list to 10,001; your plan includes 10,000. You'll have 7 days to set aside 1 or add contacts to your plan before new broadcasts stop.";

beforeEach(() => {
  importSubscribers.mockReset();
});
afterEach(cleanup);

describe("importing contacts", () => {
  it("checks the file, keeps rows without names and notes the broadcast list", async () => {
    importSubscribers.mockResolvedValue(
      summary({ contactsAfterImport: 10001, subscriberLimit: 10000 })
    );
    renderDialog();
    chooseFile();

    // Every new WhatsApp contact counts, ticked or not.
    await waitFor(() => expect(screen.getByText(NOTE)).toBeTruthy());
    expect(
      screen.getByText("Without this, new contacts won't get broadcasts.")
    ).toBeTruthy();
    fireEvent.click(
      screen.getByRole("checkbox", {
        name: "These contacts agreed to get WhatsApp messages from you"
      })
    );
    expect(
      screen.queryByText("Without this, new contacts won't get broadcasts.")
    ).toBeNull();
    expect(screen.getByText(NOTE)).toBeTruthy();
    expect(importSubscribers).toHaveBeenCalledWith({
      dryRun: true,
      countryIso: "IN",
      subscribers: [
        { phoneNumber: "+919800000001", firstName: "Asha", tags: ["VIP"] },
        { phoneNumber: "+919800000002" }
      ]
    });
    // The row without a number is counted as skipped, with the reason.
    expect(screen.getByText("Skipped: No phone number (1)")).toBeTruthy();
    expect(screen.getByText("No name")).toBeTruthy();
    // A note, not a block.
    expect(
      (
        screen.getByRole("button", {
          name: /Import 2 contacts/
        }) as HTMLButtonElement
      ).disabled
    ).toBe(false);
  });

  it("imports, shows the result and starts over next time", async () => {
    importSubscribers.mockResolvedValue(summary());
    const onImported = vi.fn();
    renderDialog(onImported);
    chooseFile();
    fireEvent.click(
      await screen.findByRole("button", { name: /Import 2 contacts/ })
    );
    await screen.findByText("Imported 1 new contact, updated 1, skipped 1.");
    expect(onImported).toHaveBeenCalled();
    // Not ticked: sent as not agreed.
    expect(importSubscribers).toHaveBeenLastCalledWith(
      expect.objectContaining({ dryRun: false, consentConfirmed: false })
    );

    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    fireEvent.click(screen.getByRole("button", { name: "Open import" }));
    // Back at the first step with nothing from the last file.
    expect(screen.getByLabelText("Choose a spreadsheet")).toBeTruthy();
    expect(screen.queryByText("Asha")).toBeNull();
  });

  it("forgets the file when closed before importing", async () => {
    importSubscribers.mockResolvedValue(summary());
    renderDialog();
    chooseFile();
    await screen.findByText("Asha");
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    fireEvent.click(screen.getByRole("button", { name: "Open import" }));
    expect(screen.queryByText("Asha")).toBeNull();
    expect(screen.queryByRole("button", { name: /Import 2/ })).toBeNull();
  });

  it("sends files over 10,000 rows in batches", async () => {
    importSubscribers.mockResolvedValue(summary());
    const lines = Array.from(
      { length: 10_001 },
      (_, index) => `+4477009${String(index).padStart(5, "0")}`
    );
    renderDialog();
    chooseFile(
      new File([`Phone\n${lines.join("\n")}\n`], "big.csv", {
        type: "text/csv"
      })
    );
    await waitFor(() => expect(importSubscribers).toHaveBeenCalledTimes(2));
    expect(importSubscribers.mock.calls[0][0].subscribers).toHaveLength(10_000);
    expect(importSubscribers.mock.calls[1][0].subscribers).toHaveLength(1);
  });

  it("says why the check failed", async () => {
    importSubscribers.mockRejectedValue({
      response: {
        status: 402,
        data: {
          message:
            "Choose a plan to add contacts. Your saved contacts and chats are safe."
        }
      }
    });
    renderDialog();
    chooseFile();
    await screen.findByText(
      "Choose a plan to add contacts. Your saved contacts and chats are safe."
    );
    expect(screen.queryByText(/After this import/)).toBeNull();
  });

  it("sends the tick with the import", async () => {
    importSubscribers.mockResolvedValue(summary());
    renderDialog();
    chooseFile();
    fireEvent.click(
      await screen.findByRole("checkbox", {
        name: "These contacts agreed to get WhatsApp messages from you"
      })
    );
    fireEvent.click(screen.getByRole("button", { name: /Import 2 contacts/ }));
    await waitFor(() =>
      expect(importSubscribers).toHaveBeenLastCalledWith(
        expect.objectContaining({ dryRun: false, consentConfirmed: true })
      )
    );
  });
});
