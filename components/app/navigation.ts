import {
  BarChart3,
  Bot,
  CalendarCheck,
  ClipboardList,
  Contact,
  Droplets,
  FileText,
  Images,
  Instagram,
  LayoutDashboard,
  Megaphone,
  MessageSquareText,
  Settings,
  Store,
  Target,
  type LucideIcon
} from "lucide-react";

export interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  /** Shown only once the store backend answers (see useStore). */
  needsStore?: boolean;
  /** Overrides the default "this path or anything under it". */
  match?: (pathname: string) => boolean;
}

export interface NavGroup {
  key: string;
  /** Small heading over the group; none for Overview and the last group. */
  label: string | null;
  items: NavItem[];
}

const HELP_PATH = "/settings/help";

/** The sidebar, top to bottom, grouped by what people do. */
export const NAV_GROUPS: NavGroup[] = [
  {
    key: "home",
    label: null,
    // Results first: Analytics sits right under Overview.
    items: [
      { label: "Overview", href: "/overview", icon: LayoutDashboard },
      { label: "Analytics", href: "/analytics", icon: BarChart3 }
    ]
  },
  {
    key: "inbox",
    label: "Inbox",
    items: [
      {
        label: "Conversations",
        href: "/conversations",
        icon: MessageSquareText
      },
      { label: "Contacts", href: "/contacts", icon: Contact },
      { label: "Bookings", href: "/bookings", icon: CalendarCheck }
    ]
  },
  {
    key: "messaging",
    label: "Messaging",
    items: [
      { label: "Templates", href: "/templates", icon: FileText },
      { label: "Forms", href: "/forms", icon: ClipboardList },
      { label: "Broadcasts", href: "/broadcasts", icon: Megaphone },
      { label: "Drip campaigns", href: "/drips", icon: Droplets }
    ]
  },
  {
    key: "automation",
    label: "Automation",
    items: [
      { label: "WhatsApp bot", href: "/bot", icon: Bot },
      { label: "Instagram", href: "/instagram", icon: Instagram }
    ]
  },
  {
    key: "growth",
    label: "Growth",
    items: [
      { label: "Meta Ads", href: "/campaigns", icon: Target },
      { label: "Store", href: "/store", icon: Store, needsStore: true }
    ]
  },
  {
    key: "more",
    label: null,
    items: [
      { label: "Media", href: "/media", icon: Images },
      {
        label: "Settings",
        href: "/settings",
        icon: Settings,
        // Help lives under /settings but is reached from the account menu.
        match: (pathname) =>
          (pathname === "/settings" || pathname.startsWith("/settings/")) &&
          pathname !== HELP_PATH
      }
    ]
  }
];

/** This item's page, or a page under it (Bot covers every /bot/* tab). */
export const isNavItemActive = (item: NavItem, pathname: string) =>
  item.match
    ? item.match(pathname)
    : pathname === item.href || pathname.startsWith(`${item.href}/`);

/** The groups with the items this workspace has (Store needs the backend). */
export const visibleNavGroups = (isStoreAvailable: boolean) =>
  NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => !item.needsStore || isStoreAvailable)
  })).filter((group) => group.items.length > 0);

/**
 * Pages that need the whole width: the inbox and the two flow editors
 * (WhatsApp bot and Instagram; a new flow opens in the same editor). The
 * sidebar shows icons there whatever was saved, and opening it lays it
 * over the page for that visit instead of squeezing the page.
 */
export const FULL_WIDTH_ROUTES = [
  "/conversations",
  "/bot/flows/[canvasId]",
  "/instagram/[canvasId]"
];

export const isFullWidthPage = (pathname: string) =>
  FULL_WIDTH_ROUTES.includes(pathname);

// Pages under Settings, and pages outside the sidebar, by their own name.
const PAGE_NAMES: Record<string, string> = {
  "/settings/general": "General",
  "/settings/billing": "Plan & billing",
  "/settings/agents": "Agents",
  "/settings/ai": "AI",
  "/settings/quick-replies": "Quick replies",
  [HELP_PATH]: "Help",
  "/plans": "Plans",
  "/checkout": "Checkout",
  "/congratulations": "Plan"
};

/**
 * Where the person is, for the top bar: ["Messaging", "Broadcasts"],
 * ["Settings", "Plan & billing"], or [] for a page outside the sidebar.
 */
export const breadcrumbFor = (pathname: string): string[] => {
  for (const group of NAV_GROUPS) {
    const item = group.items.find((candidate) =>
      isNavItemActive(candidate, pathname)
    );
    if (!item) continue;
    const sub = PAGE_NAMES[pathname];
    if (sub && item.href === "/settings") return ["Settings", sub];
    return group.label ? [group.label, item.label] : [item.label];
  }
  return PAGE_NAMES[pathname] ? [PAGE_NAMES[pathname]] : [];
};
