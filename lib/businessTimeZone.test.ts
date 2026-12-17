import { describe, expect, it } from "vitest";

import { businessTimeZone } from "@/lib/timezones";

describe("the business's time zone", () => {
  it("is the workspace's zone, or India time on the default UTC", () => {
    expect(businessTimeZone("Europe/London")).toBe("Europe/London");
    expect(businessTimeZone("UTC")).toBe("Asia/Kolkata");
    expect(businessTimeZone(undefined)).toBe("Asia/Kolkata");
  });
});
