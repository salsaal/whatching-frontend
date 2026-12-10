import { describe, expect, it } from "vitest";

import { LOGIN_CODE_TEMPLATE_NAME, loginCodeState } from "@/lib/apiKeys";

const t = (status: string, name = LOGIN_CODE_TEMPLATE_NAME) => ({
  name,
  status
});

describe("the login codes status", () => {
  it("is Not set up without the template", () => {
    expect(loginCodeState([t("APPROVED", "order_update")])).toBe("none");
  });
  it("reads WhatsApp's review", () => {
    expect(loginCodeState([t("PENDING")])).toBe("waiting");
    expect(loginCodeState([t("APPROVED")])).toBe("ready");
    expect(loginCodeState([t("REJECTED")])).toBe("rejected");
    expect(loginCodeState([t("PAUSED")])).toBe("paused");
    expect(loginCodeState([t("IN_REVIEW")])).toBe("waiting");
    expect(loginCodeState([t("SOMETHING_NEW")])).toBe("waiting");
    expect(loginCodeState([t("REINSTATED")])).toBe("ready");
  });
  it("counts the best one when there are several", () => {
    expect(loginCodeState([t("REJECTED"), t("APPROVED")])).toBe("ready");
    expect(loginCodeState([t("REJECTED"), t("PENDING")])).toBe("waiting");
  });
});
