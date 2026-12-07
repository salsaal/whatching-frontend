import { parseAsString, useQueryState } from "nuqs";

import { useWhatsAppNumberContext } from "@/components/whatsapp/WhatsAppNumberSwitcher";
import { templateNumberChoices } from "@/lib/templateNumbers";

/**
 * Which number's templates the Templates pages show, when the workspace's
 * numbers are on two or more WhatsApp Business accounts. It lives in the
 * URL (?number=) so Create template and back keep it, and it starts on the
 * number picked elsewhere in the app (or the default). With one account,
 * `phoneNumberId` is undefined and nothing changes.
 */
export function useTemplateNumber() {
  const { numbers, effectiveNumber, canViewNumbers, isSuccess, isError } =
    useWhatsAppNumberContext();
  const [chosen, setChosen] = useQueryState("number", parseAsString);
  const choices = templateNumberChoices(numbers);
  const number = choices.length
    ? choices.find((item) => item.phoneNumberId === chosen) ||
      choices.find(
        (item) => item.phoneNumberId === effectiveNumber?.phoneNumberId
      ) ||
      choices[0]
    : null;

  return {
    choices,
    number,
    phoneNumberId: number?.phoneNumberId,
    /** False until the numbers are known, so lists don't load twice. */
    ready: !canViewNumbers || isSuccess || isError,
    choose: (phoneNumberId: string) => setChosen(phoneNumberId)
  };
}
