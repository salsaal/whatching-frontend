import { describe, expect, it } from "vitest";

import {
  readWorkspaceSort,
  saveWorkspaceSort,
  sortWorkspaces,
  workspaceNextStep,
  workspaceNumbersLabel,
  workspacesTotalsLine
} from "@/lib/workspaces";
import type { Organization } from "@/stores/organizationStore";

const workspace = (extra: Partial<Organization>): Organization =>
  ({
    _id: extra.name || "w",
    name: "Shop",
    planTier: "pro",
    myRole: "owner",
    metaConfig: { status: "ready" },
    unreadConversationCount: 0,
    ...extra
  }) as Organization;

describe("the Workspaces list", () => {
  it("shows the first number, then how many more", () => {
    expect(
      workspaceNumbersLabel(
        workspace({
          activePhoneNumberCount: 4,
          activePhoneNumbers: [
            { displayPhoneNumber: "+91 98765 43210", verifiedName: "Shop" },
            { displayPhoneNumber: "+91 91234 56789" }
          ]
        })
      )
    ).toBe("+91 98765 43210 +3");
    expect(
      workspaceNumbersLabel(
        workspace({
          activePhoneNumberCount: 1,
          activePhoneNumbers: [{ displayPhoneNumber: "+91 98765 43210" }]
        })
      )
    ).toBe("+91 98765 43210");
    expect(workspaceNumbersLabel(workspace({}))).toBe(null);
  });

  it("gives owners one next step: connect first, then a plan", () => {
    expect(
      workspaceNextStep(
        workspace({
          metaConfig: { status: "pending" } as never,
          planTier: "none"
        })
      )?.label
    ).toBe("Connect a number");
    expect(workspaceNextStep(workspace({ planTier: "none" }))?.label).toBe(
      "Choose a plan"
    );
    expect(workspaceNextStep(workspace({}))).toBe(null);
    expect(
      workspaceNextStep(workspace({ myRole: "admin", planTier: "none" }))
    ).toBe(null);
  });

  it("sorts by latest message, then name; by name; or by unread", () => {
    const list = [
      workspace({ name: "Bravo", lastMessageAt: null }),
      workspace({
        name: "Alpha",
        lastMessageAt: "2026-12-07T10:00:00.000Z",
        unreadConversationCount: 1
      }),
      workspace({
        name: "Charlie",
        lastMessageAt: null,
        unreadConversationCount: 5
      }),
      workspace({ name: "Delta", lastMessageAt: "2026-12-07T12:00:00.000Z" })
    ];
    const names = (sorted: Organization[]) => sorted.map((item) => item.name);
    expect(names(sortWorkspaces(list, "recent"))).toEqual([
      "Delta",
      "Alpha",
      "Bravo",
      "Charlie"
    ]);
    expect(names(sortWorkspaces(list, "name"))).toEqual([
      "Alpha",
      "Bravo",
      "Charlie",
      "Delta"
    ]);
    expect(names(sortWorkspaces(list, "unread"))).toEqual([
      "Charlie",
      "Alpha",
      "Delta",
      "Bravo"
    ]);
  });

  it("adds up unread chats, and leaves them out at zero", () => {
    expect(
      workspacesTotalsLine([
        workspace({ unreadConversationCount: 2 }),
        workspace({ unreadConversationCount: 1 })
      ])
    ).toBe("Across your 2 workspaces: 3 unread chats");
    expect(workspacesTotalsLine([workspace({}), workspace({})])).toBe(
      "2 workspaces"
    );
  });

  it("remembers the chosen sort in this browser", () => {
    window.localStorage.clear();
    expect(readWorkspaceSort()).toBe("recent");
    saveWorkspaceSort("unread");
    expect(readWorkspaceSort()).toBe("unread");
    window.localStorage.setItem("whatching:workspaces-sort", "bogus");
    expect(readWorkspaceSort()).toBe("recent");
  });
});
