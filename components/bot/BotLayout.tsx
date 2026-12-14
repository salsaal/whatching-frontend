import { Bot } from "lucide-react";
import Link from "next/link";
import { ReactNode } from "react";

import { PermissionGate } from "@/components/common/NoAccess";
import AppLayout from "@/layouts/AppLayout";
import { cn } from "@/lib/utils";

export type BotTab = "settings" | "flows" | "ai";

const tabs: Array<{ value: BotTab; label: string; href: string }> = [
  { value: "flows", label: "Flows", href: "/bot/flows" },
  { value: "ai", label: "AI Assistant", href: "/bot/ai" },
  { value: "settings", label: "Settings", href: "/bot/settings" }
];

// Shell for every /bot tab. Each tab is a real link with its own URL, so
// back/refresh keep the user on the same tab. The whole section sits behind
// flows:manage, matching the backend's /bot/* routes.
export default function BotLayout({
  activeTab,
  children
}: {
  activeTab: BotTab;
  children: ReactNode;
}) {
  return (
    <PermissionGate permission="flows:manage" feature="the Bot">
      <AppLayout>
        <div className="mx-auto max-w-7xl space-y-4">
          {/* A plain title and tab bar, like a form's page: no card. */}
          <div className="flex items-center gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
              <Bot className="size-5" />
            </div>
            <div className="min-w-0">
              <h1 className="font-heading text-2xl font-semibold">Bot</h1>
              <p className="text-sm text-muted-foreground">
                Flows, AI replies and automation settings for WhatsApp
              </p>
            </div>
          </div>
          {/* Real links, so back and refresh keep the tab. Scrolls sideways
            on narrow screens rather than wrapping. */}
          <nav
            aria-label="Bot"
            className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0"
          >
            <div className="flex min-w-max gap-1 border-b text-sm font-medium">
              {tabs.map((tab) => (
                <Link
                  key={tab.value}
                  href={tab.href}
                  aria-current={tab.value === activeTab ? "page" : undefined}
                  className={cn(
                    "-mb-px border-b-2 px-3 py-2",
                    tab.value === activeTab
                      ? "border-primary text-foreground"
                      : "border-transparent text-muted-foreground hover:text-foreground"
                  )}
                >
                  {tab.label}
                </Link>
              ))}
            </div>
          </nav>
          {children}
        </div>
      </AppLayout>
    </PermissionGate>
  );
}
