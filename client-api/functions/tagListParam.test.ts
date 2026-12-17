import { describe, expect, it } from "vitest";

import { tagListParam } from "@/client-api/functions/subscribers";

describe("tag filters in the query string", () => {
  it("keeps a tag with a comma in one piece", () => {
    // Sent as repeated keys, so the server gets a list and doesn't split.
    expect(tagListParam(["Red, large"])).toEqual(["Red, large", "Red, large"]);
    expect(tagListParam(["VIP", "Red, large"])).toEqual(["VIP", "Red, large"]);
  });
});
