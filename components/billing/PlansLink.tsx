import Link from "next/link";
import type { ComponentProps } from "react";

import { usePlanPrompt } from "@/hooks/usePlanPrompt";

/**
 * A link to the Plans page; for a workspace Shopify bills, "Manage in
 * Shopify" to the Whatching app in its Shopify admin instead. Works inside
 * <Button asChild> (the extra props are passed on).
 */
export function PlansLink({
  children,
  ...props
}: Omit<ComponentProps<"a">, "href">) {
  const prompt = usePlanPrompt();
  if (prompt.isShopifyBilled) {
    return (
      <a {...props} href={prompt.href} target="_blank" rel="noreferrer">
        {prompt.label("")}
      </a>
    );
  }
  return (
    <Link {...props} href="/plans">
      {children}
    </Link>
  );
}
