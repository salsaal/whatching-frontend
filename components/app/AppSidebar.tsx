import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/router";
import type { ComponentProps } from "react";

import { UserAvatar, UserMenu } from "@/components/account/UserMenu";
import {
  isNavItemActive,
  NavItem,
  visibleNavGroups
} from "@/components/app/navigation";
import { WorkspaceSwitcher } from "@/components/app/WorkspaceSwitcher";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger
} from "@/components/ui/tooltip";
import assets from "@/json/assets";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/stores/authStore";

function NavLink({
  item,
  active,
  collapsed,
  badge,
  onNavigate
}: {
  item: NavItem;
  active: boolean;
  collapsed: boolean;
  badge?: string;
  onNavigate?: () => void;
}) {
  const Icon = item.icon;
  const badgeLabel = badge
    ? `${badge} unread ${badge === "1" ? "chat" : "chats"}`
    : undefined;
  const link = (
    <Link
      href={item.href}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      aria-label={collapsed ? item.label : undefined}
      className={cn(
        // Shorter rows in windows under 800px tall, so every link fits.
        "relative flex h-8 items-center gap-2.5 rounded-md text-sm transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none [@media(max-height:799px)]:h-7",
        collapsed ? "justify-center" : "px-2.5",
        active
          ? "bg-primary/10 font-semibold text-primary"
          : "font-medium text-slate-600 hover:bg-muted hover:text-foreground"
      )}
    >
      <span className="relative shrink-0">
        <Icon className="size-[18px]" />
        {badge && collapsed && (
          <span
            className="absolute -top-2 -right-2.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] leading-none font-semibold text-primary-foreground ring-2 ring-white"
            aria-label={badgeLabel}
          >
            {badge}
          </span>
        )}
      </span>
      {!collapsed && (
        <span className="min-w-0 flex-1 truncate">{item.label}</span>
      )}
      {badge && !collapsed && (
        <span
          className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-primary px-1.5 text-[11px] font-semibold text-primary-foreground"
          aria-label={badgeLabel}
        >
          {badge}
        </span>
      )}
    </Link>
  );
  if (!collapsed) return link;
  return (
    <Tooltip>
      <TooltipTrigger asChild>{link}</TooltipTrigger>
      <TooltipContent side="right">
        {item.label}
        {badge ? ` · ${badgeLabel}` : ""}
      </TooltipContent>
    </Tooltip>
  );
}

/**
 * The app's sidebar, on wide screens and in the phone menu: the logo (to
 * Overview), the workspace switcher, the grouped links (they scroll on
 * their own when the window is short) and, pinned at the bottom, the
 * collapse button and the account menu.
 */
export function AppSidebar({
  collapsed = false,
  onToggle,
  onNavigate,
  unreadBadge,
  isStoreAvailable,
  plan
}: {
  collapsed?: boolean;
  /** Collapse / expand; not offered in the phone menu. */
  onToggle?: () => void;
  /** Called after a link is followed (closes the phone menu). */
  onNavigate?: () => void;
  unreadBadge?: string;
  isStoreAvailable: boolean;
  plan?: ComponentProps<typeof UserMenu>["plan"];
}) {
  const router = useRouter();
  const user = useAuthStore((state) => state.user);
  const groups = visibleNavGroups(isStoreAvailable);

  return (
    <div className="flex h-full flex-col bg-white">
      <div
        className={cn(
          "flex h-14 shrink-0 items-center border-b",
          collapsed ? "justify-center" : "justify-between pr-2 pl-4"
        )}
      >
        <Link
          href="/overview"
          onClick={onNavigate}
          aria-label="Whatching: go to Overview"
          className="rounded-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          {collapsed ? (
            <span className="flex size-9 items-center justify-center overflow-hidden rounded-md bg-primary/10">
              <Image
                src={assets.whatchingIcon}
                alt=""
                width={200}
                height={200}
                className="h-[90px] w-[90px] object-cover"
              />
            </span>
          ) : (
            <Image src={assets.whatchingLogo} alt="" width={132} height={37} />
          )}
        </Link>
        {onToggle && !collapsed && (
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={onToggle}
                aria-label="Collapse sidebar"
                aria-expanded
                className="flex size-8 cursor-pointer items-center justify-center rounded-md text-slate-500 hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                <PanelLeftClose className="size-[18px]" />
              </button>
            </TooltipTrigger>
            <TooltipContent side="right">Collapse sidebar</TooltipContent>
          </Tooltip>
        )}
      </div>

      <div
        className={cn("shrink-0 border-b", collapsed ? "p-2" : "px-2.5 py-2")}
      >
        <WorkspaceSwitcher collapsed={collapsed} />
      </div>

      <nav
        aria-label="Main"
        className={cn(
          "min-h-0 flex-1 overflow-y-auto py-2 [@media(max-height:799px)]:py-1.5",
          collapsed ? "px-3" : "px-2.5"
        )}
      >
        {groups.map((group, index) => (
          <div
            key={group.key}
            className={cn(
              index > 0 &&
                (collapsed
                  ? "mt-2 border-t pt-2"
                  : "mt-4 [@media(max-height:799px)]:mt-3"),
              index > 0 && !group.label && !collapsed && "border-t pt-2"
            )}
          >
            {group.label && !collapsed && (
              <p className="px-2.5 pb-1 text-[11px] leading-4 font-semibold tracking-wide text-slate-500 uppercase">
                {group.label}
              </p>
            )}
            <ul className="space-y-0.5">
              {group.items.map((item) => (
                <li key={item.href}>
                  <NavLink
                    item={item}
                    active={isNavItemActive(item, router.pathname)}
                    collapsed={collapsed}
                    badge={
                      item.href === "/conversations" ? unreadBadge : undefined
                    }
                    onNavigate={onNavigate}
                  />
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>

      <div className={cn("shrink-0 space-y-1 border-t p-2")}>
        {onToggle && collapsed && (
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={onToggle}
                aria-label="Show labels"
                aria-expanded={false}
                className="flex h-8 w-full cursor-pointer items-center justify-center rounded-md text-slate-500 hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                <PanelLeftOpen className="size-[18px]" />
              </button>
            </TooltipTrigger>
            <TooltipContent side="right">Show labels</TooltipContent>
          </Tooltip>
        )}
        <UserMenu
          plan={plan}
          side={collapsed ? "right" : "top"}
          align={collapsed ? "end" : "start"}
          triggerLabel={`Account: ${user?.name || "you"}`}
          trigger={
            <span
              className={cn(
                "flex h-10 items-center gap-2.5 rounded-md transition-colors hover:bg-muted",
                collapsed ? "justify-center" : "px-2"
              )}
            >
              <UserAvatar name={user?.name} className="size-8" />
              {!collapsed && (
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">
                    {user?.name}
                  </span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {user?.email}
                  </span>
                </span>
              )}
            </span>
          }
        />
      </div>
    </div>
  );
}
