import Link from "next/link";

import type { TemplateUsage } from "@/client-api/types/templates.type";
import { usageLinks } from "@/lib/templateUsage";
import { cn } from "@/lib/utils";

/** What sends this template, each a link to it. */
export function TemplateUsageList({
  usage,
  className
}: {
  usage: TemplateUsage | null | undefined;
  className?: string;
}) {
  const links = usageLinks(usage);
  if (!links.length) return null;
  return (
    <ul className={cn("space-y-1.5 text-sm", className)}>
      {links.map((link) => (
        <li key={link.key} className="flex min-w-0 items-baseline gap-2">
          <span className="w-16 shrink-0 text-xs text-muted-foreground">
            {link.kind}
          </span>
          <Link
            href={link.href}
            className="min-w-0 truncate font-medium text-primary hover:underline"
          >
            {link.label}
          </Link>
          {link.note && (
            <span className="shrink-0 text-xs text-muted-foreground capitalize">
              {link.note}
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}
