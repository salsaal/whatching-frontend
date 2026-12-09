import { describe, expect, it } from "vitest";

import type { ContactLimit } from "@/client-api/types/subscribers.type";
import {
  canComeBackText,
  contactLimitBanner,
  contactMeterLine,
  downgradeContactsNote,
  importContactLimitNote,
  isContactLimitError,
  makeRoomChoices,
  sendingListText,
  sendingListTone,
  showsContactLimitNotice
} from "@/lib/contactLimit";

const limit = (overrides: Partial<ContactLimit> = {}): ContactLimit => ({
  limit: 10000,
  counted: 10240,
  roomLeft: 0,
  over: 240,
  setAside: 2400,
  setAsideReady: 1200,
  setAsideWaitDays: 15,
  lists: { make_room: 240, offers_off: 31, not_on_whatsapp: 0, inactive: 1200 },
  state: "over_warning",
  overSince: "2026-12-09T00:00:00.000Z",
  stopsAt: "2026-12-16T00:00:00.000Z",
  ...overrides
});

describe("the contact limit in plain words", () => {
  it("picks the banner for each state", () => {
    expect(contactLimitBanner({ state: "ok" })).toBeNull();
    expect(contactLimitBanner({ state: "none" })).toBeNull();
    expect(contactLimitBanner({ state: "near" })?.text).toBe(
      "Your sending list is almost full. Set aside contacts you no longer message to keep room."
    );
    expect(
      contactLimitBanner({
        state: "over_warning",
        stopsAt: "2026-12-16T06:00:00.000Z"
      })?.text
    ).toBe(
      "Your sending list is over your plan. On 16 Dec, new broadcasts stop and new people stop joining drips. Set aside some contacts or add contacts to your plan."
    );
    expect(contactLimitBanner({ state: "over_stopped" })?.kind).toBe("stopped");
  });

  it("sums up the sending list: plain under 80%, a bar from 80%, amber from 90%, red when over", () => {
    expect(contactMeterLine(limit())).toBe(
      "10,240 of 10,000 in your sending list · 2,400 set aside"
    );
    expect(sendingListText(limit())).toBe(
      "10,240 of 10,000 in your sending list"
    );
    expect(sendingListTone(limit())).toBe("over");
    // The server's state wins when it's over or near.
    expect(
      sendingListTone(limit({ counted: 9999, state: "over_stopped" }))
    ).toBe("over");
    expect(sendingListTone(limit({ counted: 8500, state: "near" }))).toBe(
      "near"
    );
    expect(sendingListTone(limit({ counted: 9000, state: "ok" }))).toBe("near");
    expect(sendingListTone(limit({ counted: 8000, state: "ok" }))).toBe(
      "filling"
    );
    expect(sendingListTone(limit({ counted: 7999, state: "ok" }))).toBe("ok");
    expect(
      contactMeterLine(limit({ limit: null, counted: 1, setAside: 0 }))
    ).toBe("1 in your sending list");
    expect(sendingListTone(limit({ limit: null }))).toBeNull();
    // No plan: the server sends 0. Just the count, no bar.
    expect(sendingListText(limit({ limit: 0, counted: 1 }))).toBe(
      "1 in your sending list"
    );
    expect(sendingListTone(limit({ limit: 0 }))).toBeNull();
  });

  it("says when a set-aside contact can come back", () => {
    expect(
      canComeBackText({
        at: "2026-12-09T00:00:00.000Z",
        reason: "manual",
        canComeBackAt: "2099-12-24T00:00:00.000Z"
      })
    ).toBe("Can come back from 24 Dec");
    expect(
      canComeBackText({ at: null, reason: "manual", canComeBackAt: null })
    ).toBe("Can come back any time");
  });

  it("offers the least active first when over, and hides empty lists", () => {
    const choices = makeRoomChoices(limit());
    expect(choices.map((choice) => choice.list)).toEqual([
      "make_room",
      "offers_off",
      "inactive"
    ]);
    expect(choices[0].label).toBe("Set aside your 240 least active contacts");
    // Not over: no "least active" choice.
    expect(
      makeRoomChoices(limit({ over: 0, state: "near" })).map(
        (choice) => choice.list
      )
    ).toEqual(["offers_off", "inactive"]);
  });

  it("knows a send refused for the limit by its code, or the state", () => {
    const refused = {
      response: {
        status: 409,
        data: {
          code: "CONTACT_LIMIT_STOPPED",
          message:
            "Your sending list has 10,240 contacts and your plan includes 10,000, so new broadcasts are stopped."
        }
      }
    };
    expect(isContactLimitError(refused)).toBe(true);
    expect(
      isContactLimitError({ response: { status: 409, data: { message: "x" } } })
    ).toBe(false);
    expect(isContactLimitError(new Error("Network Error"))).toBe(false);
    expect(showsContactLimitNotice(false, { state: "over_stopped" })).toBe(
      true
    );
    expect(showsContactLimitNotice(true, { state: "ok" })).toBe(true);
    expect(showsContactLimitNotice(false, { state: "over_warning" })).toBe(
      false
    );
  });

  it("warns on an import or a downgrade that goes over", () => {
    expect(
      importContactLimitNote({
        contactsAfterImport: 12400,
        subscriberLimit: 10000
      })
    ).toBe(
      "This import takes your sending list to 12,400; your plan includes 10,000. You'll have 7 days to set aside 2,400 or add contacts to your plan before new broadcasts stop."
    );
    expect(downgradeContactsNote(18000, 10000, "Basic")).toBe(
      "Your sending list has 18,000 contacts and Basic includes 10,000. After the change you'll have 7 days to set aside 8,000 before new broadcasts stop."
    );
    expect(downgradeContactsNote(9000, 10000, "Basic")).toBe("");
    expect(downgradeContactsNote(undefined, 10000, "Basic")).toBe("");
  });
});
