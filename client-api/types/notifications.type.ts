/** Where a bell entry leads. */
export type NotificationPage =
  | "conversations"
  | "plans"
  | "billing"
  | "contacts"
  | "templates"
  | "store"
  | "overview"
  | "analytics"
  | "help";

/** One entry in the bell on Overview. */
export interface AppNotification {
  id: string;
  /** e.g. new_chat, needs_reply, or a billing/template/store/number alert. */
  kind: string;
  /** "owner": owners and admins only. "team": anyone who can see chats. */
  audience: "owner" | "team";
  title: string;
  body: string | null;
  link: {
    page: NotificationPage | string;
    conversationId: string | null;
  } | null;
  createdAt: string;
  read: boolean;
}

export interface NotificationsResponse {
  status: string;
  data: { notifications: AppNotification[]; unreadCount: number };
}

export interface ReadNotificationsResponse {
  status: string;
  data: { unreadCount: number };
}
