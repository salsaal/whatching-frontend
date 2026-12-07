import {
  ChevronDown,
  CreditCard,
  KeyRound,
  LifeBuoy,
  LogOut,
  Sparkles,
  UserRound
} from "lucide-react";
import Link from "next/link";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from "@/components/ui/dropdown-menu";
import { useLogout } from "@/hooks/useLogout";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/stores/authStore";

export function UserAvatar({
  name,
  className
}: {
  name?: string;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-semibold text-primary",
        className
      )}
    >
      {name?.charAt(0)?.toUpperCase() || "W"}
    </span>
  );
}

// The one account menu: in the Workspaces and Account top bars and the app
// sidebar. Inside a workspace it also shows the plan ("Plan: Pro · Change"),
// Plan & billing and Help; switching workspace lives in the sidebar.
export function UserMenu({
  plan,
  side = "bottom",
  align = "end",
  trigger,
  triggerLabel
}: {
  /** The workspace's plan, inside a workspace. */
  plan?: { label: string; changeLabel: string; onChange: () => void };
  side?: "top" | "bottom" | "right";
  align?: "start" | "end";
  /** Custom trigger content; defaults to avatar + name + chevron. */
  trigger?: React.ReactNode;
  /** Accessible name for a custom trigger that shows only the avatar. */
  triggerLabel?: string;
}) {
  const user = useAuthStore((state) => state.user);
  const { logout, isLoggingOut } = useLogout();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        {trigger ? (
          <button
            type="button"
            aria-label={triggerLabel}
            className="w-full cursor-pointer rounded-md text-left focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            {trigger}
          </button>
        ) : (
          <button
            type="button"
            className="flex cursor-pointer items-center gap-2 rounded-full p-1 pr-2 transition hover:bg-muted"
          >
            <UserAvatar name={user?.name} />
            <span className="hidden max-w-40 truncate text-sm font-medium sm:block">
              {user?.name}
            </span>
            <ChevronDown className="size-4 text-muted-foreground" />
          </button>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent side={side} align={align} className="w-60">
        <DropdownMenuLabel className="font-normal">
          <p className="truncate text-sm font-medium">{user?.name}</p>
          <p className="truncate text-xs text-muted-foreground">
            {user?.email}
          </p>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/account">
            <UserRound className="size-4" />
            Profile
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/account/security">
            <KeyRound className="size-4" />
            Change password
          </Link>
        </DropdownMenuItem>
        {plan && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={plan.onChange}>
              <Sparkles className="size-4" />
              <span className="min-w-0 flex-1 truncate">
                Plan: <span className="font-medium">{plan.label}</span>
              </span>
              <span className="shrink-0 text-xs font-medium text-primary">
                {plan.changeLabel}
              </span>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link href="/settings/billing">
                <CreditCard className="size-4" />
                Plan &amp; billing
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link href="/settings/help">
                <LifeBuoy className="size-4" />
                Help
              </Link>
            </DropdownMenuItem>
          </>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          disabled={isLoggingOut}
          onSelect={() => void logout()}
        >
          <LogOut className="size-4" />
          Log out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
