# Features

This file lists functionality visible in the current frontend and contracts present in the sibling backend. It does not describe planned features unless explicitly marked "Needs verification".

## Authentication

- Login, signup, forgot password, reset password, email verification, and token link routes.
- Auth state persists in Zustand/localStorage.
- Backend emails use frontend token routes according to backend code history; verify current deployment env before testing production email links.

## Navigation (`layouts/AppLayout.tsx`)

Rebuilt 7 Dec 2026. The app's word for an organisation is "Workspace" in every piece of UI text. The workspace list is at `/workspaces` (`/organisations` redirects there permanently); API paths and code names stay `/api/organizations` / `organization`.

- **Sidebar** (`components/app/AppSidebar.tsx`, groups in `components/app/navigation.ts`): the logo (to Overview, with "Collapse sidebar" beside it), the workspace switcher, then the links: Overview and Analytics (no label; results first); Inbox (Conversations with the live unread badge, Contacts); Messaging (Templates, Broadcasts, Drip campaigns); Automation (WhatsApp bot, Instagram); Growth (Meta Ads, Store when the workspace has one); then, after a line, Media and Settings. Help isn't in the sidebar: it's in the account menu (`/settings/help`; nothing is marked there). Group labels are 11px uppercase slate-500 with 16px above each group. The current page gets `aria-current="page"` and a green tint (no separate bar). Rows are 32px; in windows under 800px tall they're 28px with 12px between groups, so every link fits at 1280×720. Below that the links scroll on their own; the account menu stays pinned at the bottom.
- **Labels or icons** (`lib/sidebarState.ts`): from 1280px wide the sidebar shows labels unless the person collapsed it (remembered in this browser, `whatching:sidebar`); below 1280px it starts as icons (with tooltips on the right) and expanding it lasts for the visit. Either way it pushes the page rather than covering it. Phones use a drawer instead.
- **Full-width pages** (`FULL_WIDTH_ROUTES`: `/conversations`, `/bot/flows/[canvasId]` (the WhatsApp bot flow editor, new flows included) and `/instagram/[canvasId]` (the Instagram flow editor)): the sidebar is icons there whatever was saved, and the saved choice isn't changed. "Show labels" lays the sidebar over the page with a light shade (the page keeps its width) and moves focus to the current page's link. It closes on a click on the page, Escape (after any open menu inside it) or the collapse button, with focus back on "Show labels". Leaving the page resets it.
- **Workspace switcher** (`WorkspaceSwitcher`): the workspace's initial, name and plan; the list (same request as the Workspaces page) shows each workspace's plan and either its unread chats or a red dot when setup isn't finished (not connected or no plan, `lib/workspaces.ts`); search from 7 workspaces; "All workspaces" goes to `/workspaces`. A dot on the button when another workspace has unread chats. Switching goes to that workspace's Overview.
- **Top bar**: one slim line (56px): on phones the menu button; the breadcrumb ("Messaging / Broadcasts", `breadcrumbFor`); the inbox shortcut with the unread count; on phones the account avatar. No number picker, plan box or API pill.
- **Account menu** (`UserMenu`): name and email, Profile, Change password, then inside a workspace one item "Plan & billing" with the plan under it (`planMenuLabel` in `lib/planStatus.ts`: "Basic (trial, 4 days left)", "Pro (payment failed)", "Pro (ends 17 Dec 2026)", "Pro (free)"), Help, and Log out.
- **Banners** (`lib/appBanner.ts`): one at a time, most urgent first: WhatsApp not connected (not on Overview, which has its own connect card; owners get "Connect now"), payment failed, plan cancelled ("Keep my plan" to Plan & billing; not on Plans or Plan & billing, which say it themselves), the trial's last 3 days ("Your Basic trial ends on 12 Dec. Nothing is charged unless you subscribe." with Subscribe to Basic; not once a subscription is taken, not for Shopify; `getTrialEndingNotice`), free access ending (linked to Shopify: choose a plan in Shopify; otherwise Contact us), no plan. The paused-workspace notice stands alone and also shows on full-screen pages.
- **Phone menu**: the sidebar in a left drawer (a Radix Dialog with a hidden "Menu" title), without the collapse button.
- After login, someone with exactly one workspace goes straight to its Overview (`/workspaces?from=login`); two or more see the Workspaces page.
- **Workspaces page** (`pages/workspaces.tsx`, helpers in `lib/workspaces.ts`): a slim bar (logo, account menu), "← Back to {workspace}" when one was open, the title with "Add workspace", then one list. Its top line totals unread chats ("Across your N workspaces: X unread chats", just "N workspaces" at none). From 4 workspaces it adds search, sort (Recent = latest message, then name; Name; Unread; the choice is remembered in this browser, `whatching:workspaces-sort`) and a "Needs setup (N)" filter when N > 0. Each row: initial and name, "Last opened" on the workspace they came from, role · first number (+N more) · plan, "Last message 2 h ago" / "No messages yet", the unread count, and for owners at most one next step ("Connect a number", else "Choose a plan"). The whole row opens the workspace's Overview; the unread count opens its Conversations. "Add workspace" creates it and opens it straight on Overview's connect-a-number step (`?connectMeta=1`). Phones stack each row. With no workspaces it shows one line and the Add button. `activePhoneNumbers` and `lastMessageAt` come from backend 61f768d: without them the row falls back to the number count and leaves out the last message.
- While the access check can't reach the server (it keeps retrying every 15 s), after 5 s the page says "Can't reach Whatching. Retrying…" with Try now (`PermissionGate`, `CantReachWhatching`).
- `next.config.ts` turns off Next's development indicator (the "N" bubble); it never shows in production.

## Organizations

- Users can create/select organizations.
- Authenticated pages require an active organization.
- Organization state includes plan tier, subscription status, wallet balance, usage, and Meta integration state.
- Team management exists under settings and backend membership routes.
- Paused workspace: when `GET /organizations` returns `organization.pausedAt` (set by a Whatching admin), every page shows a red, non-dismissible banner, "Your workspace is paused. Nothing is being sent to your customers. Please contact support.", with a Contact support button to `/settings/help` (`WorkspacePausedNotice`, `lib/workspacePause.ts`). Send buttons are off while paused: inbox reply and templates (including Start conversation), the broadcast wizard's draft/send, Start, and the limit-retry Retry; the automatic retry consent waits until the unpause. A send that still goes through gets the API's 403 message as-is. Drips show "Waiting: this workspace is paused."

## Overview And WhatsApp Connection

- `/overview` is the main workspace landing page after auth.
- Supports WhatsApp Embedded Signup using Meta app/config env variables.
- Connecting (since 8 Dec 2026): "Connect WhatsApp", "Add WhatsApp number" and `?connectMeta=1` open a chooser first (`ConnectNumberChooser`): "Use the number on my WhatsApp Business app" (with "What changes on your phone", Meta's facts only) or "Use a new number". The choice sets Meta's window (`lib/embeddedSignup.ts`: v4 sends `featureType: whatsapp_business_app_onboarding` only for the app card; v5 turns the app option off with `features` for the new-number card). Connecting a business app number says "Connected your WhatsApp Business app number. You can keep replying from your phone. We're bringing in the contacts saved on it." The card reads "WhatsApp / Connect your WhatsApp number / Connect WhatsApp"; "Connect manually" sits under "Advanced".
- Connect flow extracts WABA ID and phone number ID from embedded signup callback shapes.
- Includes `WhatsAppNumbersPanel` for:
  - listing connected WhatsApp numbers;
  - syncing from backend/Meta;
  - adding another number through signup;
  - setting a default number;
  - activating/deactivating where the backend/plan allows it;
  - showing connection, quality, active alerts, plan limit, and active count.
  - on numbers linked to the WhatsApp Business app (`coexistenceEnabled`, and only when the backend sends `phoneContactsImport`): an "Import contacts saved on your phone" switch (`PhoneContactsImportSwitch`, `PATCH …/phone-numbers/:id/phone-contacts-import { enabled }`). Turning it off asks first ("Stop importing phone contacts?" / Stop importing); turning it on doesn't. It needs both `whatsapp_numbers:manage` and `contacts:manage`, and is locked with a "You need … access" tooltip otherwise. Messages sent from the phone still reach the inbox.
  - WhatsApp Business app numbers also get a "WhatsApp Business app" badge (tooltip "Also used in the WhatsApp Business app on your phone."), a small tip about Meta unlinking after about 14 days, and the import line from `phoneContactsImportState` (`PhoneAppImportLine`: bringing in / brought in N on 8 Dec / retrying until … with "Try now" (`POST /integration/contact-sync`) / missed (how to start again) / off).
  - Unlinked (`coexistenceStatus: "disconnected"`): an amber "Unlinked" badge (no Active badge), Connection "Unlinked", the alert's plain reason, "Connect again" (opens Meta's window for the app), and no import switch. "limited" shows its alert like any other.
  - Cards no longer grow wider than a phone screen with a long number name; badges wrap under the number.

## WhatsApp Number Switcher

- In the headers of the pages it changes: Conversations and Broadcasts (shown there with 2 or more usable numbers). Not in the top bar.
- "All numbers" first, then each usable number with its name and number on two lines (cut short, the full text on hover), a status dot (green sending, amber medium quality, red payment-blocked or low quality) and "default"; "Manage numbers" at the bottom.
- Create/send contexts use a concrete usable number.
- Selection is remembered per organization.
- Usable numbers are active and ready.

## WhatsApp Templates

- `/templates` lists templates and drafts.
- Two or more WhatsApp Business accounts (`lib/templateNumbers.ts`, `hooks/useTemplateNumber.ts`): templates belong to an account and a number sends only its own account's. When the workspace's usable numbers are on 2+ accounts, Templates shows "Templates for: {number} ▾" under its title (`?number=`, starting on the number picked elsewhere or the default). List, drafts, the once-per-visit sync and Sync from Meta pass that number's `phoneNumberId`. Create template and Duplicate carry it to `/templates/create`, which shows a "For:" picker and sends it with a new template or draft (edits stay on the template's own account). With one account nothing shows and requests are unchanged. The broadcast wizard lists only the sender's account's templates (a template opened via "Use in broadcast" switches the starting sender to a number that has it); the drip builder already did; the inbox's Send template lists the sending number's templates.
- `/templates/create` creates new templates.
- `/templates/[templateId]` edits/view templates.
- Supported template formats include text, image, video, document, location, limited time offer, and carousel.
- Supported button types include URL, phone number, quick reply, copy code, and catalog.
- Template preview exists for headers, body, footer, buttons, media, and carousel cards.
- New English marketing templates (not carousel or limited-time offer) start with a "Stop promotions" quick reply, which can be removed and isn't re-added (`syncStopPromotionsButton`). Its label is fixed because the server matches it by text.
- Quick reply buttons can be mapped to active WhatsApp canvas trigger keys.
- Templates with missing/stale quick reply routes are surfaced as Action Required in the UI.
- A local-only quick reply route update endpoint exists so routing can be changed without resubmitting the Meta template.
- Why Meta rejected a template (backend 0093e94, `lib/templateRejection.ts`): templates and drafts carry `rejectionReason` (Meta's code, or on a draft the sentence from a failed submit) and `rejectionInfo { reason, recommendation }` (Meta's own sentences).
  - A rejected row (and a draft with a failed submit) shows the reason in place of "Meta rejected this — edit and resubmit", clamped to 2 lines with the full text on hover. Meta's reason comes first; otherwise the code in words: INVALID_FORMAT "The format isn't accepted, often the variables. Write them as {{1}}, {{2}}.", INCORRECT_CATEGORY "Meta thinks this template belongs in another category, usually Marketing.", any other "Meta's reason: tag content mismatch". With neither, the generic line stays.
  - The edit page shows a box above the form: "Why Meta rejected it" (or "Why it wasn't submitted" for a draft), the reason, and "What to change: …". Web addresses in them are links (new tab).
  - Variables written as words (`{{agency_name}}`) get an amber line under the header text and the body before submitting: "Write each variable as a number in double curly brackets, like {{1}} and {{2}}. Change {{agency_name}}." The backend refuses them with the same 400, shown like other errors (in the Content section).

## Broadcasts

- `/broadcasts` lists broadcasts and supports status/search/WhatsApp-number filtering.
- Broadcast creation uses a template, audience definition, payload components, and sender phone number.
- Audiences can be all subscribers, tag-based, or specific subscribers.
- Tag match can be any/all; opted-in-only is represented in payload types.
- Broadcast detail route shows broadcast metadata, stats, warnings, and recipients.
- Broadcast detail recipients load incrementally and use an infinite-query cache key distinct from the single-response preview query.
- Broadcast statuses include draft, scheduled, processing/in progress, completed, failed, and canceled.
- Quick reply route validation is applied before creating/sending broadcasts.
- The specific-subscriber picker scrolls inside the create form while the create/cancel actions remain fixed.
- The audience picker is `components/broadcasts/AudiencePicker.tsx` (data in `useAudienceSources`), shared with drips.
- A template's "Stop promotions" quick reply is never routed to a flow (wizard and inbox): a tap stops offers by itself.
- "Retry after a Meta messaging-limit pause" (wizard, on by default; a duplicate keeps the original's choice) is sent as `retryOnMessagingLimit` on create (backend 65db571). The server approves each limit pause at once for the end of Meta's 24-hour window, and the detail page says "Paused at Meta's daily limit. Resumes automatically on {date}." Broadcasts without it wait in `awaiting_consent` for the Retry button (`useRetryConsent`, held while the workspace is paused). The old per-browser preference and the app's automatic approval are gone.

## Drip Campaigns

Rebuilt 8 Dec 2026 from the owner-approved drips spec (backend 56770f4). Chips and the header follow the server's `drip.state` (`getDripState` in `lib/drips.ts` falls back to `status` for older answers).

- `/drips` lists drips (All, Drafts, Running, Paused, Ended) with Joined, In progress and Finished. Each row says how people join ("Tag “New Lead”", "People you choose"), the number of messages, and when it started or starts. The state chip reads Draft, Scheduled, Running, Waiting for people, Done, Paused, Needs a fix or Ended. The filters hide until there's a drip; the empty state explains a drip in three steps. Drips need a paid plan.
- The builder (`components/drips/DripBuilder.tsx`, new and draft drips, and Messages & settings) has three parts plus More options:
  - **Who gets it:** "People I choose", or "Automatically, when someone…" gets a tag / messages you from an ad / messages you for the first time / places an order (with a store). Then name and number.
  - **Messages:** a timeline of 2 to 5 approved templates with the wait before each. Each card shows the message as people read it, "Offer" on marketing templates, and blanks as "Blank 1" with the fallback in words (`plainLabels` on `VariableMappingRows`). Notes when an offer comes less than a day after another (worked out like the server's `notes`).
  - **What happens:** when each message would go out for someone who joins now (waits, a day after the last offer, then sending hours, in the drip's time zone), and what ends it early.
  - **More options** (collapsed, its settings in one line): sending hours, optional since 18 Dec: one switch "Only send during these hours", off for a new drip (`defaults.sendWindow` from `GET /drips` is 0–24) and for a saved drip with 0–24; off sends `{startHour: 0, endHour: 24}` and reads "Any time" everywhere hours are shown; on shows From/To (10 am – 8 pm suggested), the 2-hour minimum, the night note and the time zone, and reads "10 am – 8 pm, India time"; "When they reply" (the default for the kind of drip is "(recommended)"), and "Done early when they get a tag / place an order".
  - After the start, messages can be changed or added at the end ("Goes to people still in this drip"), not removed or moved; who gets it and the number are fixed. "Fix message N" opens it at that message.
- "Next: review and start" opens Review and start (`DripAudienceDialog`): who gets it (audience picker, live count, "N left out, why?"), what they get, the consent tick ("These people agreed to get WhatsApp messages from {business}"), and Start now or Schedule (times in the drip's zone). Automatic drips: what starts it, optionally the people who already have the tag, the summary and "People who join this drip have agreed…". Add people uses the same picker and tick, and sends `consentConfirmed`.
- A started drip's header says who gets it, how many messages over how long, the sending hours and what a reply does. One banner per state:
  - Scheduled: "Starts Sat 12 Dec, 10 am", with Cancel start (`POST /:id/cancel-start`, confirmed).
  - Waiting for people: how the first person joins ("Add the tag … to a contact to test it").
  - Done: "everyone got every message".
  - Paused: one Resume.
  - Needs a fix: the server's sentence and "Fix message N" (or Open Store page / Choose a plan / Check the number, for `whatsapp_not_connected` and `whatsapp_disconnected`), with Resume second. Resume's 409 reason shows as is.
  - Ended: read-only. "End drip" (confirmed) is in the "…" menu.
- Results: Joined, In progress, Finished, Reached the goal (with goals) and Store sales (with a store), two across on a phone. "Where people are now" shows `waitingByStep` and the reasons people are held. Per message: Sent, Read %, Replied % and "Didn't arrive" (tap for not delivered, failed, skipped, still trying, turned off offers). "Stopped early" leaves out the goal reasons (`isGoal`).
- People: In progress, Finished, Reached the goal (once the drip has a goal or someone reached one) and Stopped early, each with its count (`counts`, backend ecc33e7), plus a name-or-number search (`q`, backend 742265e). Reached the goal uses `status=goal` and Stopped early `status=stopped_early`; the reason choice lists only that tab's reasons and shows once there are two, or when one is picked. Results' goal tile and its "Stopped early" reasons open the matching tab. Each row says "Got 1 of 3 · Next: message 2, Thu 10 Dec, 10 am", or "Paused before message 2", plus the server's reason chip and "Message 2 goes out once the drip is fixed". The name opens the chat, "2nd time" explains the 30-day rejoin, and Remove is in a menu: "They won't get more messages from this drip, and won't join it again."
- The inbox contact panel's Drips block: "{drip} · message 2 of 3, {time}" in the drip's zone (`drip.timezone`; the viewer's zone for very old drips) or "paused", the reason, then the last finished or stopped ones ("stopped early (replied on WhatsApp)"), with the same remove text.
- The template picker offers approved, non-login-code templates from the number's account; text-header values are filled in like a broadcast's (see `docs/DECISIONS.md`). An offer step without a Stop promotions button shows a warning.

## WhatsApp Flow Builder

- `/flows` lists WhatsApp canvases and their active/inactive/archive state.
- `/flows/[canvasId]` is the visual builder powered by `@xyflow/react`.
- Flow blocks can be previewed from the side panel.
- Builder nodes keep explicit route rows and visible connection handles, including button and list blocks.
- Full-flow preview dialog renders preview-style nodes connected by the same routing relationships.
- WhatsApp and Instagram builders and full-flow previews render orthogonal step connections.
- Canvas state has nodes, edges, viewport, version, and `defaultTriggerKey`.
- Published state is compiled on the backend into trigger/reply/keyword indexes.

Supported WhatsApp blocks:

- Text message
- Buttons
- List menu
- Image
- Video
- Document
- Location
- Location request
- Address request
- Contacts
- Product carousel
- Generic carousel

Supported WhatsApp action types:

- Go to trigger
- Escalate to agent
- End conversation
- Open URL

## Conversations

- `/conversations` lists inbox conversations with filters and details.
- Supports WhatsApp and Instagram channels.
- Tracks status, priority, mode, unread count, reply window, assignment, manual takeover, and automation handoff state.
- WhatsApp sender information is displayed where available.
- WhatsApp conversations can be filtered by selected number.
- Replies and template sends use the conversation sender number.
- Older history loads seven messages at a time, preserves the viewport, and removes duplicate message IDs across cursor pages.
- Template sends use linked template media by default and let the agent replace it from the media library.
- Conversations with legacy/unassigned WhatsApp sender state may require backend backfill before template sends work reliably.
- Team quick replies (saved answers, not template quick-reply buttons): typing `/` in the reply box opens a filtered list from `/quick-replies`; choosing one inserts its text for the agent to edit, never sends it.
- Messages the inbox can't show use `payload.unsupported` (Meta's original kind and error code) for a specific explanation (`describeUnsupportedMessage` in `lib/inbox.ts`). Stickers (`displayType: "sticker"`) render without a bubble; reactions (`displayType: "reaction"`) show as an emoji on the message they react to, or as a small line when that message isn't loaded.
- WhatsApp customers with a WhatsApp username may have no phone number. Their name falls back to `@username` and then "WhatsApp customer"; the line under the name shows the phone, else `@username`, else nothing (`whatsappContactName` / `whatsappContactLine` in `lib/inbox.ts`, used by the inbox, contacts, broadcasts and Overview). Inbox template sends address them by `subscriberId`. The contacts WhatsApp filter includes them. Broadcast recipients carry `subscriberId.whatsappUsername`, so the recipient list shows `@username` when there's no phone. Broadcast audiences still leave them out (a backend gap); a recipient skipped for having no phone reads "Not sent: this customer hasn't shared their phone number." (`lib/recipientOutcome.ts`). Never display `whatsappUserIds`.
- An Instagram contact picture that fails to load asks `/subscribers/:id/instagram-picture/refresh` for a fresh link, once per contact per page load.
- Unread badge (spec: the backend's `docs/INBOX_UNREAD_AND_UPLOAD_FRONTEND_SPEC.md`): "Conversations" in the nav shows how many chats have unread messages (green, "99+" above 99, hidden at 0) on every page. `RealtimeProvider` (`components/app/`, mounted once in `_app`) holds the app's one socket for the active workspace (needs `conversations:view`). On connect, and after every reconnect, it loads `GET /conversations?unreadOnly=true&limit=100` and keeps the IDs in `stores/inboxUnreadStore.ts`; unread chats past that page are only counted. `conversation.updated` adds or removes a chat by its `unreadCount`, and `conversation.read` removes it. The inbox listens on the same socket (and removes only its own listeners on the way out).
- Marking read (`hooks/useChatReadMarker.ts`): only a chat the agent picked, and only while the tab is showing and the window has focus. It runs on opening the chat and again for each customer message that arrives in it, at most once a second per chat. Away, it waits for `visibilitychange`/`focus`. The row and the nav badge clear straight away. Unread rows show a bold name and a green count on the right.
- WhatsApp Business app numbers (since 8 Dec 2026): messages sent from the phone (`payload.sentFromWhatsAppBusinessApp`) show a phone icon and "From your phone"; after a reply from the phone (takeover source `whatsapp_business_app`, 1-hour pause) a line says "You replied from your phone. The bot is paused until 4:30 pm." with "Turn the bot back on"; the top of a chat's history says "Earlier messages stay in the WhatsApp Business app." The 131060 "open the app on your phone" text shows only for linked numbers.
- Edits and deletions (customers and the phone app): `payload.edited` shows the new text with "Edited"; `payload.revoked` shows "This message was deleted" with no content.
- From Contacts: `?contact={subscriberId}` shows that contact's chats (any number or status) with "Chats with {name} · Show all chats", opens the newest, and adds "On: {number}" in the chat header when they have chats on two numbers. `?startWith={subscriberId}` opens "Start conversation" with them picked.
- Chat files removed after 15 days (spec: `docs/CHAT_FILES_REMOVED_FRONTEND_SPEC.md`): when `attachment.expired` is true the bubble shows a muted note with the file's type icon, "This file was removed after 15 days." and the file name, with no preview or download (`removedFileKind` in `lib/inbox.ts`). "Shared in this chat" only counts, so nothing else changes.

## Contacts

Rebuilt 8 Dec 2026 (backend a0760df + 43e7479). `pages/contacts.tsx`, pieces in `components/contacts/`, rules in `lib/contacts.ts`.

- Header: "Contacts", then "1,234 contacts · 1,100 get broadcasts" (the summary counts every contact). Add contact is the main button; "More" holds Import contacts, Export N contacts and Import help. Without a paid plan an amber line says "Choose a plan to add contacts. Your saved contacts and chats are safe." (owners get Choose a plan) and Add/Import are locked. Workspaces with a WhatsApp Business app number see "Contacts from your WhatsApp Business app come in by themselves. See the number on Overview."
- Search ("Search name, number or tag") goes to the server only (`q` also matches tags); the page never filters the results again. Channel (All / WhatsApp / Instagram with formatted counts), Broadcasts (All / Included / Left out) and Sort (Recent / Name / Date added → `sort=recent|name|added`).
- Tag chips filter on the server with `tags=A,B` (every tag) and show `contactCount` (`GET /tags?withCounts=true`). The person's own tags come first with a "⋯" menu (Edit, Delete) that works on touch; Whatching's own tags (`addedByWhatching`: General, Not on WhatsApp, Imported from WhatsApp app, Instagram, Store customer) follow with an info button showing `about`, no menu. They can still be filtered on and put on or taken off contacts. The same "Added by Whatching" label shows in tag pickers (contact, bulk, drips, broadcast audience).
- List: a table from medium screens (Name with number/@username/Instagram under it, Tags, Broadcasts, Last message as "2 h ago"), a card per contact on phones. The Broadcasts column replaces Opt-in: Included / List full / Opted out / Excluded by you / No WhatsApp number / Not on WhatsApp / Offers stopped (`contactBroadcastStatus`). A row opens the contact panel.
- Contact panel (side panel, full screen on phones): last message (from `GET /conversations?subscriberId=`), tags added and removed in place, broadcasts with the reason, offers, where they came from, custom fields, added date; Open chat (`/conversations?contact=`), or Send a template when there's no chat (`/conversations?startWith=`); Edit; Delete.
- Edit contact: the number read-only and formatted (no country picker), first and last name, tags (the picker creates tags), "Broadcasts and drips" and "Offers (marketing messages)" switches that save straight away and move at once (`BroadcastsControl`, `OffersStoppedControl`), custom fields read-only, "Came from (ads)". Add contact needs only a number.
- Selecting: ticks clear whenever search, tags, channel or the Broadcasts filter change. A bar at the bottom: "N selected · Add tag · Remove tag · Delete · Clear", plus "Select all N matching" when every row shown is ticked. Actions go to `POST /subscribers/bulk-actions` with the ticked IDs or `{filter, expectedCount}`; the toast is the server's `message`; a 409 (the list changed) refreshes the list. Delete asks "Delete 3,066 contacts? Their chats go too. They're removed for good after 30 days."
- Import (`ImportSubscribersModal`) in three steps: File (sample download, the country for numbers without a code), Check (dry run: new / already saved / skipped with reasons, the broadcast-list note, the first 20 rows), Done (the result line, e.g. "Imported 4 new contacts, updated 2, skipped 1."). Only a phone number is needed; files over 10,000 rows go in batches with one combined result; it starts over whenever it closes.
- Export: `GET /subscribers/export` with the list's filters and sort, downloaded as a CSV made on the server.
- Tag dialog: just a name to start; "Advanced" holds a note, which channels, and "Add automatically" in plain words (when a message contains words / the AI decides (A little / Fairly / Very sure) / after days without a message; wait in hours or days). The note is "Note (only your team sees it)", optional, except when the AI decides: the AI reads it word for word, so it moves into the AI box under When as "What this tag means", is required (Save is off while it's empty) with "The AI reads this to decide who gets the tag. Say who should have it." It's the same value either way, capped at 280 characters with a counter from 240; clearing it on edit sends "" so it clears. Rule errors are the backend's plain messages (bb8b4e8), toasted as they are. Delete says "It comes off N contacts." and refreshes again a few seconds later; refusals (a drip uses it, or it's a Whatching tag) show the server's message.
- Empty states: a new workspace shows one line with Add contact and Import; no matches shows "No contacts match" with Clear filters.
- Stored lists are keyed by workspace, so switching never shows the previous workspace's contacts; counts and chips refresh after every change.
- Broadcast list: the plan number (Basic 10,000, Pro 25,000) is the size of the broadcast list, not a contact cap (unchanged; no "places used" bar). Reasons a contact is left out read as the broadcast list (`lib/contactText.ts`).

## Media

- `/media` manages uploaded media.
- API supports listing, upload, detail, and bulk delete.
- Media is used by templates and flow previews.
- Backend uses Cloudinary configuration for storage. Chat files are deleted 15 days after they were sent and chat messages after 180 days (clean-up on since 27 Nov 2026); the Media library, templates, flows and AI knowledge are never touched. The page says so under its description.
- Upload from any media slot: `MediaUploadButton` sits next to "Choose"/"Select media" on template headers and carousel cards, bot flow media blocks, header media and carousel cards, Instagram image/video blocks and carousel cards, and the inbox's template media; the media picker has one too. It uploads one file (`POST /media/upload`, with progress) and uses `data.media[0]` exactly like a picked file. Checks first (`lib/mediaUpload.ts`): 15 MB, no WebP or SVG ("Use a JPG or PNG image."), and only the slot's type (template documents: PDF only). Hidden without `media:manage`.

## Ads Page (`/campaigns`)

Redesigned 7 Dec 2026 with backend 97508d5. "Meta Ads" in the sidebar, the page title, the browser tab and the Overview tile; plain words throughout ("ad", "reply", "people who messaged from this ad").

- **Ad account row** (`AdAccountRow`): connected shows "Connected: {name} · Checked with Meta {x} ago" and, for owners and admins, "Check for new ads" (`POST /analytics/campaigns/refresh`, 202, once a minute; the list refetches after about 30 and 60 seconds) and "Change" (`AdAccountConnection`'s picker and Meta login). Not connected: "Connect your ad account to set replies for new ads before anyone messages, and see what each ad cost." with Connect. Connecting or disconnecting refetches the list. The disconnect confirm states the 15-day rule.
- **Getting started** (`AdsChecklist`), until the reply for all ads is saved and at least one ad is here (from a message or listed from Meta): choose the reply; connect the ad account (optional, listed only while not connected, never keeps the checklist up); run an ad that opens WhatsApp (link to Meta Ads Manager). "Hide" dismisses it early, remembered per workspace in this browser (localStorage `whatching:ads-checklist-hidden:{orgId}`).
- **Reply for all ads** (`AdReplyCard`, flows:manage and a WhatsApp account; spec: the backend's `docs/AD_REPLIES_FRONTEND_SPEC.md`): "When someone messages you from an ad", choosing Let the bot answer, Send a message (up to 1,024 characters) or Start a flow, with a WhatsApp chat preview beside the choices (below them on phones) and "Not saved yet". The preview (`AdReplyPreview`, shared with the per-ad box): the workspace's name and initial in a slim header, the person's first message as a white "From your ad · sample" bubble ("Hi! Can I get more info on this?"), and the reply as a green bubble with time and ✓✓, keeping line breaks and WhatsApp's _bold_, _italic_ and ~strike~ (marks at word edges only); "Your bot's usual reply" in grey italics for Let the bot answer; `Your bot starts the flow "{name}".` for a flow; a dashed "Your message shows here" while the message is empty. `PATCH /bot/settings` `adReply`. Since 97508d5 a typed message goes out even with the bot off; the amber "Your bot is off, so this reply won't be sent…" shows only when the chosen reply is a flow or Let the bot answer and the bot is off (`adReplyBlockedByBotOff`).
- **Your ads** (`AdsList`, `GET /analytics/campaigns` with `range`, `sort`, `page`, `limit` 50, and `waiting=true` / `needsReview=true` for the chips): Newest / Most people, 7/30/90 days; chips "All ads", "No messages yet ({waitingCount})", "Guessed names ({n})", plus one line offering to fix guessed names. Each ad: name (campaign underneath when the name doesn't include it), Meta's status in plain words (`metaStatusPresentation`: Running, Paused, In review, Rejected by Meta, Needs attention in Ads Manager, Ended), "Post" and "Renamed by you" tags; people in the period with "{n} all time" (or "No messages yet"); last message; the reply ("Same as all ads (now: …)", "Message: Hi! Our…", "Flow: {name}", "Let the bot answer") with "Sent to {replySentCount}"; and a ⋯ menu (See results, Rename, Use Meta's name). An ad nobody has messaged from yet gets a "Set a reply for this ad" button. Without flows:manage the reply shows read-only. Cards on phones; Previous/Next past 50 ads.
- **One ad's reply** (`AdReplyDialog`): the ad's name as the title, "This replaces the reply for all ads, for this ad only", "Same as all ads (now: …)" first, the same chat preview beside the choices (what would really be sent), and the bot-off warning for what would really be sent. `PATCH /analytics/campaigns/:id` `reply` (`mode: "default"` clears it). Works on ads with no messages yet, so the first person gets it.
- **Rename** (`RenameAdDialog`): starts from the current name; after a rename, and when Meta's name is known, "Meta calls it "…". Use Meta's name" (`PATCH … { resetName: true }`).
- **Results** (`AdResultsDialog`): 7/30/90 days; "This ad" (scope `ad`, the ad's own numbers) or "Whole campaign: {name} ({n} ads)" (scope `campaign`, with a note that Meta hasn't sent this ad's own numbers yet); Spent, People who messaged, Cost per person ("–" without spend or people), Times shown, People reached, Taps; "People from this ad, all time". Without spend: the backend's "Connect your Meta ad account to see what you spent on this ad."
- The Overview "Meta Ads" tile counts ads that brought in chats (total minus `waitingCount`).

### Lead forms (`/campaigns?tab=lead-forms`, built 15 Dec 2026, open to every workspace since 31 Dec 2026)

Meta instant forms (lead ads): people who fill one become WhatsApp contacts tagged "Lead: <form name>", with their answers as contact fields. The Facebook login setup is the server's `loginConfigId` (live), else `NEXT_PUBLIC_META_LEAD_FORMS_CONFIG_ID` (dev); hidden everywhere with neither (`leadFormsLoginId` in `lib/leadForms.ts`). Also hidden everywhere (the tab, the drip start option, the contact card, Form leads on Ads; no upgrade prompt) while `GET /organizations/lead-forms` says `available: false`, the server's launch switch (`hooks/useLeadFormsAccess.ts`); `allowed: false` (the plan) shows the paid-plan card only when it's available. The owner email "Leads stopped coming in" links to the tab.

- **Tab** (`components/leadForms/LeadFormsTab.tsx`): locked "Lead forms are part of every paid plan." without one. Facebook Pages (Connect / Connect again with the server's problem text, Check for new forms, Disconnect), waiting leads with "Add waiting leads now", Forms (leads, last lead, the tag, drips that start on it or "No drip yet. Make one" → `/drips/new?trigger=lead_form&form=<id>`, Import past leads), and the Leads list (status and form filters, Load more; the server's `statusText` / `messagingText` as given, the ad's name, answers on request).
- **Less text** (31 Dec): one intro line on Facebook Pages; Forms header is just "7 leads" plus amber chips only for "n need(s) a phone check" / "n couldn't be read"; a form row is name + "7 leads · last 18 Dec" and one line "Welcome: {template} · + n follow-ups · Drip: … / Add follow-up" (no welcome: "Add welcome message" for owners and admins); the tag, Change / Turn off welcome message, New drip from this form and Import past leads live in the ⋯ menu. A lead is one row (dot, name, phone, short status from `LEAD_STATUS_SHORT`, date) with a chevron that opens the server's sentences, "From {form} · {ad}" (form only with more than one form) and the answers.
- **Connect** (`ConnectLeadPages.tsx`): `FB.login(callback, { config_id })` with the lead forms config (a user-token configuration, so no `response_type: "code"`); the popup's `authResponse.accessToken` goes to `POST /connect` as `{ accessToken }`, which the server checks with Meta. Then the Page chooser when the server asks (Pages connected elsewhere, or whose leads the person can't see, greyed out with the reason).
- **Drips**: start option "Someone fills a lead form" (any form or chosen ones, up to 20), with the rule from `rules.autoMessageMaxAgeDays` (only leads from the last N days; imported leads never join). Starting uses the same consent tick as every other automatic drip; nothing asks about the form's own tick-boxes.
- **Welcome message** (store pass 2 Batch 5, `LeadFormWelcomeDialog.tsx`): each form row has "Welcome message: none / {template}" above the drips line, shown only when the server sends the `welcome` key (backend 9d5c5b3). Owners and admins get "Choose a template", "Change" and "Turn off" (confirm, then DELETE); members see the line only. A "Paused" chip when the business paused it, the amber `pausedReasonText` when `needsFix`, and "+ n follow-ups" → `/drips/{dripId}`. The dialog reuses the drip builder's `TemplatePickerList` (approved, no login codes, the welcome drip's number or the one in use) and fill-in-the-blanks editor, with one help line ("Every new lead from this form gets this message right away."; welcome messages go out any time since 18 Dec, so hours are named only if a welcome still has some); the tick "People who fill this form agreed to get WhatsApp messages from us." is asked the first time only, and `PUT …/forms/:formId/welcome` errors show as sent. With a welcome set, "No drip yet" reads "No follow-up drip yet". Drips with `welcomeFormId` read "Welcome message for a lead form" on the Drips list, the drip header ("1 message") and the builder, which accepts one message for them.
- **Contact panels**: "Lead form answers" (newest 10) after Broadcasts and drips, only when they filled one.
- **Ads table**: "Form leads" (in the period, all time under it) once an ad has brought a lead.

## Instagram

- Four pages, each with its own address and link tabs (`components/instagram/InstagramPage.tsx`, like the WhatsApp bot): **Home** `/instagram` · **Comments** `/instagram/comments` · **DMs** `/instagram/dms` · **Settings** `/instagram/settings`. Title row: "Instagram", "Comment replies, DM flows and AI for @username". Old `?tab=` links (`comments|rules|media`, `dms|canvas`, `settings`) move to the new address (`oldInstagramTabHref`). Instagram's login still comes back to `/instagram`.
- **Instagram DMs switch box** (`InstagramDmsSwitchCard`, the bot's `SwitchCard`): "Instagram DMs", "On. Your flow answers new DMs." / "Off. Every DM goes to your team.", the switch and, on DMs, "Answering now" with a flow picker (No flow + the applied flows). Turning it off asks "Stop answering @x?"; changing the flow asks "“A” is answering @x now. Use “B” instead?"; No flow asks with "Nothing replies to DMs until a flow is switched on." It replaces the per-card Switch on / Switch off buttons. Settings shows the same box without the picker.
- **Where to start** (`InstagramStartSteps`, the bot's `StartSteps`, 4 across on wide screens) on Home and DMs: Build a DM flow → Switch it on → Add a comment reply (optional) → Turn on AI replies (optional). Hidden once a flow is answering and a comment reply is on.
- Until an account is connected, the page shows only "Connect Instagram first".
- **Home** (`GET /instagram/overview`, `/instagram/activity`):
  - The connection card: photo, name, @username, followers and posts.
  - Health from `health`/`healthText`: Working, Needs attention, Reconnect needed, Not connected. `healthText` is shown as is.
  - "Last activity …" comes from `lastEventAt`.
  - Reconnect needed: "Reconnect Instagram" (the same sign-in) and "Check again" (`/sync`, which also re-subscribes and clears alerts).
  - Three cards with this week's numbers: Comment replies, DM flows and AI replies. A chosen flow with the DMs off says "{flow} is chosen, but Instagram DMs are off."
  - Connect warnings show on Home in an amber list with "Got it" (not toasts), and "Check connection" sits on the connection card.
  - Recent activity: the server's sentence, what they commented, when, the rule, and Didn't go out / Skipped / Sending / Waiting to try again (`waiting`: it will be tried again; `failed` is final). Filters are All, Comments and DMs. "Open chat" goes to the contact's chats (`/conversations?contact=<person.subscriberId>`, backend 647f616), or to `/conversations?search=<username>` when an item has no contact id. "Show more" passes `before=nextBefore`.
- **Other pages:** a health notice linking to Home when the connection isn't working.
- **Connecting:** Instagram Login with `NEXT_PUBLIC_INSTAGRAM_APP_ID` and three permissions (basic, manage messages, manage comments). `instagram_business_content_publish` was dropped on 8 Dec. The account the person signs in with is the one connected.
- **Plain messages** (`lib/instagram.ts`):
  - Sign-in cancelled, expired or unavailable.
  - Connect errors show the server's sentence only for 404/409.
  - Warnings are matched by `code`: `instagram_webhook_subscription_failed`, `instagram_missing_permissions`.
  - "Check connection" says when the profile couldn't be read (`profileSyncError`).
- **Settings** (`InstagramSettingsTab`, laid out like Bot → Settings):
  - The Instagram DMs switch box (no picker) and an "AI replies" switch box with one status line (`getInstagramAiStatus`): Off / "Paused while Instagram DMs are off." with Turn on Instagram DMs / "On, but no flow is switched on." with Go to DMs (the AI only answers inside a switched-on flow) / "Add something for the AI to read first." / "On. Answers from N sources…".
  - "What the AI knows": the ready knowledge sources, "shared with WhatsApp" (knowledge is per workspace), Try a question (the bot's test dialog) and Manage/Add (`/bot/ai#knowledge`). Uses `/bot/knowledge-sources`; hidden without `flows:manage` or on a 403.
  - One card of short rows: When a chat goes to your team (Edit), Words that open the menu (Edit; warns when a word is also STOP/START), Spam protection (On · preset, Change, switch), and "STOP and START already work." (read-only: no opt-out list on Instagram, owner 8 Dec). Rows say "Paused while Instagram DMs are off" while the DMs are off.
  - Disconnect Instagram as a plain row; the confirm says "Nothing replies on Instagram until you connect again…".
- **Plan card** (no Instagram on the plan): "Instagram comes with the Pro plan" and the plan you're on, with "free from Whatching until …" for given plans (`instagramPlanLine`, `getFreePlan`).
- **Inbox:**
  - An Instagram chat past 24 hours says "Instagram only lets you reply within 24 hours of their last message. You can reply again when they message you."
  - A comment reply's private message (`payload.commentReply`) is marked "About their comment", with the rule's name on hover.
- **Phone:** the header keeps the title, badge and icon buttons; the tabs wrap; the comment form fits at 390px.
- Reviewer/product wording should keep Instagram Login separate from WhatsApp Embedded Signup.

## Instagram Message Flows

The DMs page (`/instagram/dms`): the Instagram DMs switch box, Where to start, then "DM flows" with Add flow: every flow (`flowDisplayName`) with its status and block count, the one answering listed first, and "Open it and click Activate to start using it." under a flow never applied (the bot's line too). Add flow opens the bot's `NewFlowDialog` with Instagram's starters (`GET /instagram/canvases/starters`, `POST /instagram/canvases {name, starter}`); the starter's placeholder text can't be applied until replaced (the server's sentence names the block). Deleting the flow answering DMs says why in the dialog instead of deleting. Only one flow is switched on per account. The editor (`/instagram/[canvasId]`) works like the WhatsApp editor: Outline/Add rail, canvas, and a Content / Next steps / Start inspector with a floating preview. It autosaves with `baseRevision`, shows a blocking banner on a 409 conflict, checks the on-screen draft after each save, and lists every issue in the header.

Statuses, first match wins: Paused · Instagram DMs are off (links to DMs), Draft (never applied), Ready · switched off, Active · N pending changes, Answering DMs. The header's main button is Activate (never applied: apply, then switch on), Apply changes, or Up to date; Apply changes on a flow that isn't on says "Changes applied. Switch this flow on under DMs to use it." with Open DMs. Switching on and off lives on DMs only; Version history is in the ⋯ menu, as on WhatsApp. The editor says "start block" (never "main menu"), and leaving after a failed save asks "Your last edits to the flow couldn't be saved. Leave anyway?"

Starts (one per block):

- Only from other blocks.
- Main menu: exactly one; the greeting words come from Settings.
- Welcome message: at most one.
- Keyword: 1–20 whole-word keywords.
- Story reply: optional keywords.
- Story mention (`story_mention`): at most one.
- Answer to a comment message (`comment_private_reply_opened`): at most one. It runs when they answer the private message a comment reply sent them, and buttons and quick replies work from there.

Picking a one-per-flow start on a block takes it from the block that had it. Legacy `manual_start` is read as "only from other blocks".

Blocks: Message, Image, Video, Quick replies (up to 13), Buttons (up to 3; answer or website), Carousel (up to 10 image-only cards), Check if they follow you, Add tag, Hand to a person, Pause automation (1 minute to 7 days), End conversation.

Message, Image, Video and Add tag have a "Then" output (handle `next`): the next block is sent straight away. Check if they follow you has Follows you / Doesn't follow you / Couldn't check (optional; unwired it takes the "Doesn't follow you" path).

Preview is intentionally not shown for control blocks such as the follower check, tag, hand-off, pause and end.

## Instagram Comment Replies

- The Comments page lists the backend's `comment-rules` under a plain header row (like DM flows). Each card, like a flow card, shows:
  - the name, its switch, this week's line and a Replying / Off pill
  - its sentence and words
  - switching off asks "Stop replying to comments for “X”?"; a refused on/off or delete shows the server's reason in a dialog
  - this week's numbers from `stats` ("124 replies this week · 2 didn't go out · last reply 6 min ago")
  - Edit and a delete icon (the backend archives it)
- **The form** (`CommentRuleDialog`), with a live preview of the comment, the reply under it and the private message:
  1. Name.
  2. Which posts? All my posts, or only the posts I choose (thumbnails, Choose/Change posts).
  3. Which comments? Any comment, or comments with these words. With two or more words: any one of them, or all of them. It says that words match whole words in any case, and which automation answers when two match. It warns when another switched-on automation shares a word on the same posts (`overlappingRules`). One line says thread answers only reach comment replies with words, live video comments are skipped, and each person gets one answer per post.
  4. Reply under the comment: on/off, the text, and up to two more versions (`publicReplyAlternatives`; empty ones aren't sent).
  5. Send a private message: on/off, the text (1000 characters), and a tip to end with a question so the DM assistant can carry on, with "Set it up in DMs" (the live flow's editor).
  6. Answer the same person: every time / once a day / only once (`cooldownSeconds` 0 / 86400 / 315360000). An older rule's own wait shows as "At most once every …".
- Saving needs a name, at least one reply, text in every reply that's on, words when "Comments with these words" is picked, and a post when "Only the posts I choose" is picked.
- **The post picker** (`InstagramPostPicker`): its own search, the post type (Photo, Reel, Video, Carousel), "Get latest posts", and "Get older posts" when the sync says `hasMore` (it passes Meta's `after` cursor). "Done" also works with nothing chosen.

## Template health (safe sending, step 1)

- Each template from the API carries `health` (backend 658d4b0): `state` good / low / very_low / paused / disabled / unknown, Meta's `score`, a plain `text` and `pausedUntil`. Helpers are in `lib/templateHealth.ts`. This step only shows health; sending doesn't change.
- Templates list: the dot beside the status is green (good), amber (low) or red (very low, paused, off), with "Meta's rating: …" on hover. It falls back to the older `qualityScore`. The `text` shows under the name, with "Paused until about 6:40 pm" (or "tomorrow, …") when Meta should lift a pause. When it does, the older status hint isn't repeated.
- Broadcast wizard: on Review & send, a low, very low or paused template's line shows above Send. It doesn't block.
- Drips: a message whose template is low or very low shows the line under it. A paused template says it's paused, with the time, instead of "can't be used any more".

## Safe sending, step 2 (the brake)

- Backend 81b1193: a flagged template pauses or slows only what uses it. Helpers are in `lib/broadcastSafety.ts`.
- **Template paused** (`paused_template`): the chip "Paused: template flagged", and `safety.templatePause.reason` shown as is, with "Nobody else gets it until you resume. Your other broadcasts keep sending."
  - Actions: **Resume** (`POST /broadcasts/:id/resume`; the server's message on 202, and its 409 text with "until about 13:00 UTC" shown in the viewer's time), **Send with another template** (`/broadcasts?duplicate=<id>&otherTemplate=1`: a copy with no template chosen, saying how many people already got the first one), and Cancel.
  - It shows under the Sending filter, and counts as in use on Templates.
- **Waves** (`safety.slow.since` set while sending): "Sending in waves to protect your number · next wave at 6:40 pm" (no time after the last wave) plus `safety.slow.reason`.
  - The list shows a "Sending in waves" pill instead of "Retrying".
- **Waiting contacts:** `deferredRecipients` are labelled "Waiting for the next wave" (waves), "Waiting until you resume" (paused), or "Waiting to retry" (otherwise), on the card and the recipient filter.
- **Analytics, Needs attention:** `TEMPLATE_PAUSED_BY_META` and `TEMPLATE_QUALITY_LOW` link to Templates, and a template-paused broadcast gets its own line with "Open broadcast". Overview doesn't load the workspace's Meta alerts.
- **Drips:** `template_low_quality` pauses name the message, and "Fix message N" opens it, like the other template reasons.

## Safe sending, steps 3–4

- Backend 61e6b81 + 131ac8e.
- **Cold waves:** when `safety.waves.since` is set (more than 300 people who never messaged), the broadcast page says "Sending in waves to protect your number · 32 of 320 new contacts sent · next wave at 3:55 pm". The time is dropped once `nextWaveAt` clears. A yellow template's `safety.slow` takes over, with its reason. Held people are "Waiting for the next wave".
- **Wizard:** the audience count sends `templateId` once a template is chosen. Offers leave out people who turned offers off; every count leaves out numbers not on WhatsApp, and the line under the count says so. The server's `warnings[]` (`TEMPLATE_HEALTH`, `NO_STOP_BUTTON`, `SENT_IN_WAVES`, `PHONE_APP_RISK`, and the messaging limit) show in amber on Audience. On Review & send they show above Send, without `TEMPLATE_HEALTH`, which the health line already says.
- **Template builder:** a new English MARKETING template (not carousel or limited-time offer) already starts with a removable "Stop promotions" quick reply (`suitsStopPromotionsButton`).
- **CSV import:** the check step has the tick "These contacts agreed to get WhatsApp messages from you", unticked at first, with "Without this, new contacts won't get broadcasts." The import sends `consentConfirmed`. The broadcast-list note shows only when ticked.

## Contact limit

Backend 3209dcc + 5c40565 + 776f6fe; owner's wording 9 Dec. The plan's number is the **sending list**: WhatsApp contacts that aren't deleted or set aside. Helpers are in `lib/contactLimit.ts`.

- **Banner** (`organization.contactLimitStatus.state`):
  - near: amber, can be dismissed for the day, with "Open contacts".
  - over_warning: amber, with the stop date, Make room and See plans.
  - over_stopped: red, with the same buttons.
  - Stopped and over come right after a payment problem; near comes last.
- **Contacts:**
  - The meter (`GET /subscribers/contact-limit`) reads "10,240 of 10,000 in your sending list · 2,400 set aside", with an amber bar from 90% and red when over. No limit (null) or no plan (0) shows just the count. Make room shows only when near or over.
  - The **Contacts / Set aside (N)** tabs send `broadcastEligibilityMode=auto|excluded`, to the list, the export and "all matching".
  - Set-aside rows show "Set aside" and "Can come back from 24 Dec" (or any time).
- **Set aside / Bring back:**
  - In the contact panel and in Edit (`PATCH …/broadcast-eligibility`), with the server's message. This replaces the "Broadcasts and drips" switch.
  - In bulk (`bulk-actions` with `set_aside` or `bring_back`), after a confirm.
- **Make room** (also opened from `/contacts?makeRoom=1`):
  - Choices: the least active (when over, no expectedCount), offers off, not on WhatsApp, and no messages in 6 months. Lists with 0 are hidden.
  - It confirms the count first. A 409 refreshes the counts.
- **Sends:**
  - Broadcast Send/Schedule (the start dialog and the wizard) and drip Start/Add show the server's 409 with Make room. When stopped, they show the stopped line and Send/Start/Add are disabled.
  - The 409 is recognised by `code: "CONTACT_LIMIT_STOPPED"` (backend 776f6fe), or the stopped state.
- **Other screens:**
  - Import preview: "This import takes your sending list to 12,400; your plan includes 10,000…". It shows ticked or not.
  - Checkout downgrade: "Your sending list has 18,000 contacts and Basic includes 10,000…".
  - The phone-contacts switch says contacts from the phone count toward the plan.
  - Plan & billing shows "Sending list" (`contacts.used`, plus `setAside`).
  - Plans: "Save unlimited contacts" with "10,000 in your sending list" (Pro 25,000; Enterprise "A bigger sending list"), and the hint "Your sending list gets your broadcasts and drips. Set aside contacts you no longer message: they keep their chats and don't count."
- **Older reasons:**
  - The older list-full reasons now read "Can't get broadcasts or drips right now." (pill "Left out").
  - `set_aside` and `manual_exclusion` read "Set aside: not in your sending list, so it gets no broadcasts or drips and doesn't count toward your plan."
  - Drip stop reasons come from the server.

## Store (WooCommerce order messages)

- `/store` and `/store/woocommerce/return`, backed by `/organizations/stores` (`client-api/functions/stores.ts`). Spec: the backend's `docs/STORE_FRONTEND_SPEC.md`.
- Hidden until the backend answers: `useStore` (`hooks/useStore.ts`) calls `GET /organizations/stores` once; the Store menu item shows only on a 200, and the routes (`StoreGate`) go to Overview on a 404 or without `integrations:view`, with no error message. Editing needs `integrations:manage`.
- Store add-on (₹499/month incl. GST, from `organization.storeAccess`; "+ GST" only if `priceIncludesGst` is false): the store works when `storeAccess.available` (GET /stores' `enabledForPlan` is the same). Since 8 Dec 2026 it renews with the plan: bought mid-plan, today pays only the days until the plan renews (backend 57f31b0).
  - Without it and no live store, the Store page explains it (`StorePlanNotice`): what it does (order updates, cash on delivery, cart reminders), "Which store do you have?" with WooCommerce and Shopify as two cards (Shopify is picked first when the workspace already knows a Shopify store). Shopify shows "Install from the Shopify App Store" (opens the listing in a new tab; `NEXT_PUBLIC_SHOPIFY_LISTING_URL`, default https://apps.shopify.com/whatching-1) and hides the add-on price and buy button, because Shopify bills it. Installing opens Whatching inside Shopify admin, which links the store. A sample order message sits beside it. WooCommerce shows "Store add-on: ₹499/month incl. GST" and one next step (`StoreAddonButton`): no plan → three steps and Choose a plan; owner with a plan → Add Store add-on right here with the offer's line from `GET /billing/store-addon/offer` ("₹299.40 today for the days until your plan renews on 26 Dec 2026, then ₹499 a month with your plan."), asking for invoice details first when `needsBillingProfile`; `canBuy: false` shows the offer's `message` (with Plan & billing when it says to resume); linked to Shopify → Shopify; anyone else → "Ask your workspace owner to add the Store add-on." Buying opens the payment window, then `POST /billing/store-addon/sync` (`hooks/useStoreAddonPurchase.ts`).
  - Free in the trial or from Whatching: a line above the store screens ("Included in your free trial. After 12 Dec: ₹499 a month incl. GST if you keep it." with Keep it after the trial; `StoreFreeAccessLine`).
  - A live store without the add-on: "Store messages are paused: the Store add-on is off." with the same button. The page subtitle says "your online store".
- Screens (`components/store/`): plan notice, connect form (opt-in checkbox, access explanation, same-tab redirect to WooCommerce), the return page (polls every 2 s for up to 60 s; only `success` is read, `user_id` is dropped from the address bar), and the connected store (layout below).
- Layout (spec: the backend's `docs/STORE_REDESIGN_FRONTEND_SPEC.md`; helpers in `lib/storePage.ts`), under the header "WhatsApp for your online store":
  - Store card (`ConnectedStore`): name and status, address · WooCommerce (or Shopify, from the connection's `platform`) · checked {time}, Check connection (hidden while `connecting`) and a "···" menu with Reconnect and Disconnect store; the setting-up note, the needs-attention banner and the check result sit under it.
  - A Shopify store on this page: cart reminders when the backend sends `features.cartReminders` (see below; no plugin), "Order shipped" sent when the order is fulfilled in Shopify (no status picker, no extra status messages, no statuses request), Shopify's cash-on-delivery wording (as in the app inside Shopify, no payment-method codes), no Reconnect (needs attention offers "Open in Shopify"; it reconnects from the app inside Shopify admin), and after Disconnect a note that the Whatching app stays in Shopify admin (Settings › Apps to uninstall it).
  - This month's numbers (`StoreSummaryRow`, `GET /:id/summary`, this calendar month) sit at the bottom of the store card as one strip with icons and dividers, like Overview's account strip: Orders messaged, Cash on delivery, Carts recovered, Messages not sent (amber with "See Activity for why" when there are any; it opens Activity › Orders › Not sent, or Carts when only reminders failed). Skeleton while loading; hidden on an error.
  - Tabs, kept in the URL (`/store?tab=messages|carts|activity`, plus `view=carts` and `show=not_sent|cod_waiting` for Activity; `hooks/useStoreView.ts`): Overview · Order messages · Cart reminders (only with the plugin field) · Activity.
  - Overview (`StoreOverviewTab`): "What your customers receive", one list with an icon per message (`storeIcons.ts`), On/Off and a chevron (a row opens Order messages), and a Setup card with "{n} of {m} done" and a progress bar: store connected, templates approved ("{n} of {m}", counting turned-on messages), sending number (several numbers only; Choose a number / Change opens a picker), cart reminders. A step that needs action has an amber mark and its button right under it. The Meta charges note sits under the card.
  - Order messages (`StoreOrderMessagesTab`): a card per message with its icon and switch, when it's sent, the template's status pill, language and Change template (the existing picker, opened from a text button, each option led by the template's text), and a WhatsApp preview (`WhatsAppPreview`) filled with sample values (Zaki, order 1042, the store's name, ₹499.00 in the store's currency, the status label). Then extra status messages as cards (with Remove), "Message for other order statuses", and the cash-on-delivery card (payment methods line with Change for the codes editor, and the tags note). A message that's off has its preview faded and marked "Off: not sent". Ready-made templates (`StoreReadyMadeDialog`) is always available: every message with its status (Already set up / In review / No approved template), only those without a template ticked, the text with Insert buttons for each detail and a live WhatsApp preview beside it (`StoreTemplateEditor`), a fixed header and footer, and "Create {n} templates". The screens inside Shopify admin keep `StoreTemplatesForm`.
  - Activity (`StoreActivityTab`): Orders | Carts; Orders has All · Not sent (count from the summary) · Waiting for customer (`GET /:id/orders?show=`), with coloured cash-on-delivery pills and "{message} · {status}" lines (`StoreOrdersTable`); Carts (`StoreCartsTable`) needs the plugin linked.
- Cash-on-delivery states (Store pass 2, Batch 2): `not_reached` reads "Couldn't reach on WhatsApp" (amber; the check never arrived), `no_reply` means the buyer got it and didn't answer. The summary's COD line adds "{n} couldn't reach" with a note to call before cancelling when `cod.notReached` is set. The COD check card says that with it off, COD buyers get "Order confirmed"; a COD template with Cancel first is refused by the server and its message shows under the picker. A message still in progress reads "Sending…". Shopify's tag list includes "COD Not Reached" (one COD tag per order).
- Connect screen (Store add-on on, no live store): "Which store do you have?" first. WooCommerce shows the connect form below; Shopify (picked first when the last store was Shopify) shows "Install from the Shopify App Store" and says Whatching opens inside Shopify admin, where they choose "I already use Whatching", sign in and pick this workspace to link the store. A workspace paying for the Store add-on on the website is told that once linked, Shopify bills it and the website one stops renewing, with the paid days kept. There is no manual Shopify connect.
- WooCommerce plugin and cart reminders (Store pass 2, Batch 3): the connect form starts with "Before you start" (https, Permalinks not "Plain", a WordPress admin login) and a one-line access notice. The plugin card shows all three steps (install, get a code, paste it in WooCommerce › Whatching), the server's `unlinkedNote` when the plugin was disconnected or deleted in WordPress, and "Check again" with the 15-minute check-in cause when it's been quiet. The Cart reminders tab shows `phoneFieldNote` (amber, with Open WordPress to `settingsUrl`), the fixed rules (one series a week, nothing between 9 pm and 9 am), and under the switch "Shopper details are collected only once WhatsApp approves your reminder message." Turning reminders on needs no template (the server makes the ready-made one; its warnings show as toasts, and the template list is refreshed). Template status words follow WhatsApp's status (Waiting for approval, Paused by WhatsApp, Rejected, Turned off by WhatsApp) on every Store page template pill and the cart reminders note. The ready-made reminder preview shows its second button (`stopButton`). The log shows `carts[].note` and `reminders[].error`. Disconnecting a store with a linked plugin says reconnecting the same store within 30 days keeps the plugin linked.
- A disconnected store (within 30 days of `disconnectedAt`): under the connect form, "Past orders from {store}" with its orders (and carts, if any) read-only, kept until the date shown (`StorePastOrders`). If the owner disconnected it, the form says when. The shared pieces the screens inside Shopify admin use (`StoreMessagesSection`, `StoreCodSection`, `StoreOrderLog`, the picker without options) are unchanged for Shopify.
- While the store is `connecting`, the Store page shows the managed screen with a "Setting up" note and asks `GET /organizations/stores` again every 5 s until the status changes (`useStore({ pollWhileSettingUp })`, passed by `pages/store/index.tsx` only).
- An order with no `customerName` shows "Customer"; with no `subscriberId` there's no link to the chat. One "shipped" status picker (the API accepts up to 5; one is intended). Message statuses `claimed`, `queued` and `sending` all show as "Sending".
- Settings save per change, sending only that field (`useStoreSettings`); the API's reason a template can't be used shows under its picker, and `warnings` show as toasts.
- Inbox: order messages (`payload.storeOrder`) carry a "Store · Order #1201" label above the bubble; cart reminders (`payload.storeCart`) "Store · Cart reminder 2".
- Templates tab: "Used by Store" on a template that turned-on Store messages send (the backend's rule; `storeTemplateUses`), in the list and on the edit page, with the messages in a tooltip. Saving an edit to one asks first ("Edit anyway"). A delete the backend refuses (409 with `details.storeMessages`) shows its message with "Open Store page".
- Contacts: the contact dialog says "Added from your store (order)" or "(checkout)" for `optInSource` `store_checkout` / `store_cart`; a restricted contact's reason shows as a plain sentence in place of the old "Auto-restricted: {code}" (every code the backend sets; anything else, including `recent_engagement`, reads "Currently restricted from broadcasts."; `lib/contactText.ts`).

### Cart reminders (WooCommerce through the WordPress plugin, Shopify without one)

- Which: `cartRemindersMode(features, connection)` in `lib/storeCarts.ts`. "plugin" for WooCommerce (`features.plugin` and `connection.plugin`), "direct" for Shopify (`features.cartReminders` true, `features.plugin` false); none otherwise. `cartRemindersReady` (plugin linked, or Shopify) drives the Overview step, the Carts recovered tile and Activity's carts. A Shopify store's Cart reminders tab skips the plugin cards and the phone-field note: the switch on its own full-width row with its note, and the explanation ends "No plugin needed: it works with your Shopify checkout."; then the same consent question, explanation and three reminders. Disconnecting a Shopify store with reminders on says they stop too. The page subtitle mentions cart reminders when the store has them. The app inside Shopify admin has no cart reminders screen.

- Spec: the backend's `docs/STORE_CART_FRONTEND_SPEC.md` (live on backend main since f86e54d). Shown only when `connection.platform === "woocommerce"` and `GET /organizations/stores` sends `connection.plugin` (`hasStorePlugin` in `lib/storeCarts.ts`). Helpers and wording live in `lib/storeCarts.ts`.
- Cart reminders tab (`StoreCartRemindersTab` in `StoreCartReminders.tsx`, with `StorePluginInstallCard` / `StorePluginLinkedCard`): not linked, an illustrated header (`StoreIllustrations.tsx`) and two install steps as a timeline (Install the plugin: search for "Whatching Cart Recovery" in Plugins › Add New, with View on WordPress.org and a small "Or download the .zip" link to WordPress.org's latest-stable zip, so new versions need no change here; then Get code). The old `/downloads/whatching-cart-recovery.zip` redirects to the WordPress.org listing (`next.config.ts`); linked, a top card with the "Linked" badge, version and last check-in, a warning after 24 h without a check-in, Get a new code ("Use this if you reinstalled the plugin or moved your store.") and the "Cart reminders on" switch. A code (`POST /:id/plugin-code`) shows with Copy; while it's valid the store is asked for again every 5 s, and a new `plugin.connectedAt` clears it with "Plugin linked."; once it expires it becomes Get a new code.
- Then the explanation, three reminder cards like the order message cards (switch, "Send after the shopper leaves", template, preview with the link button), edited together and saved with Save reminders / Discard ("You have unsaved changes" while there are; leaving the page asks first, `hooks/useLeaveWarning.ts`; the tab stays mounted so other tabs keep the changes). The first switch-on asks for the marketing-consent checkbox and sends `consentConfirmed: true`; delays are checked on the client with the backend's wording (30 minutes to 72 hours, each later than the one before). Create ready-made reminder template (`POST /:id/cart-template`, the same editor and live preview with the link button) shows when no reminder has a template, then the approval wait note. Empty lists in Activity show an icon and the explanation (`StoreEmptyState`).
- Reminder template pickers list approved or in-review Marketing templates of the sending number's account with exactly one link button ending in `{{1}}` (`isCartReminderTemplate`), the same rule the backend enforces; its 400 message is shown as is under the reminders.
- With the plugin field present, the Disconnect dialog reads "Order messages and cart reminders will stop. Your order history here is kept for 30 days."; without it, the order-messages-only wording.
- Activity › Carts (`StoreCartsTable` in `StoreCartLog.tsx`, once the plugin is linked): "Recovered this month" from the summary, then `GET /:id/carts`, 25 a page: shopper (opens the chat when there's a contact), cart, last activity, status and one chip per reminder (the order log's status words; the reason under it when there is one, so a failed reminder without a reason is the chip alone).

## Shopify (screens inside Shopify admin)

- `/shopify`, opened by Shopify admin in an iframe when a merchant clicks the Whatching app; backed by `/api/v1/shopify` (`client-api/functions/shopify.ts`). Spec: the backend's `docs/SHOPIFY_EMBEDDED_FRONTEND_SPEC.md`. Not live yet: production answers 503 until the App Store submission.
- No Whatching login: every request carries a fresh Shopify ID token (see `docs/ARCHITECTURE.md`, Shopify section). No pop-ups for essential steps: unlink confirmation and ready-made templates are inline.
- Each open calls `POST /shopify/session`. With no link, two choices (spec: the backend's `docs/SHOPIFY_BILLING_FRONTEND_SPEC.md`; Store pass 2 changes: `docs/APP_SPECS_STORE_PASS_2.md`, Batch 1). It opens on "I'm new to Whatching" (name, email, phone starting on the store's country from `shop.country`, India when that's null, business name pre-filled with the store's name, password twice, the same opt-in; "You'll need a phone number for WhatsApp Business."; `POST /shopify/signup`; a 409 "account … already exists" switches to sign-in with the email filled in). "I already use Whatching": email, password with an inline "Forgot password?" (`POST /users/forgot-password` with `from: "shopify"`, so the emailed reset page keeps sign-up hidden, then "If that email has a Whatching account, we've sent a link…"), the checkout opt-in checkbox, Connect; a workspace picker when the account has several. Nothing on these screens links to the Whatching website, except the sign-up's "By creating an account you agree to our Terms and Privacy Policy." (www.whatching.com/terms and /privacy-policy, in new tabs so the admin frame stays; Shopify's protected customer data review asks for it). Linked: `GET /shopify/store`, polled every 5 s while `connecting`, and four tabs; Billing opens first when the store can't send yet (no plan) or the merchant comes back from buying AI tokens (`?billing=tokens`); back from approving a plan (`?billing=return`) opens Home:
  - Home: status and Check connection (hidden while connecting), cost note, the setup checklist in order: account linked with Unlink (which also cancels an ACTIVE Shopify subscription: the confirm says so, and afterwards "Your Shopify subscription is cancelled. Everything keeps working until {date}."; a 502 keeps the store linked), Plan chosen (or "Order messages are paused until you choose a plan." with Choose a plan to Billing), WhatsApp connected or "Connect WhatsApp on Whatching" to `/overview?connectMeta=1&workspace={id}&from=shopify` ("You'll sign in with the same email and password."), templates ready or "Create ready-made templates" (greyed out with "Connect WhatsApp first" until `whatsappConnected`, as are Order messages' Ready-made templates and pickers), and the checkout contact note with a Shopify Help Center link. Under it "Your Whatching account" from `account`: confirmed → the website line and Open Whatching (`/overview?from=shopify&workspace={id}`); not confirmed → "Confirm your email…" with Send it again (`POST /users/resend-verification` with `from: "shopify"`); no account → hidden.
- Shopify polish (Store pass 2, Batch 4; needs backend 84ba341 + cdf3630 live, since older servers require `passwordConfirm`):
  - Connect screen: a 3-step "How it works" strip; sign-up fills name and email from `signupPrefill` (the email also fills sign-in) and the business name from `shop.name`, all editable; one password field with show/hide, no Confirm password; the checkout opt-in line has an example under it; "Whatching account", not "workspace".
  - Home: the header shows the shop's name only; the account step reads "Linked to your Whatching account ({name})."; a last step "Place a test order to yourself" (muted with "Do this once the steps above are done." until plan, WhatsApp and templates are done; "Didn't get it? See Orders." opens Orders; done from `orderMessageSent`); with everything done, "All set. Order messages now go out by themselves." with the steps folded under "Show setup steps"; "Unlink this store" is a small link at the bottom with the same inline confirm.
  - Every screen inside Shopify ends with "Need help? Write to us at hello@whatching.com" (mailto).
  - Plan cards list fixed lines per bundle (`shopifyProductFeatures`), never cart reminders.
  - On the website: Plan & billing for a Shopify-billed plan shows Shopify's dates ("First charge on …" in the trial) and under the server's headline only "Your invoices are in Shopify."; no contact packs row for a Shopify-linked workspace; a Shopify store's card on the Store page says "This store's plan and setup are in the Whatching app inside your Shopify admin." with Open in Shopify (not while it needs attention: the banner's Open in Shopify says it).
- On the website, `from=shopify` (on the page, or inside `next`) hides every sign-up link on sign-in, forgot-password, reset-password and confirm-email, and is passed on between them (`isFromShopify`, `authCarryQuery` in `lib/shopify.ts`). The confirm page says "Back to login" for everyone; confirmed from Shopify, Continue goes to the WhatsApp step through Workspaces (which follows `next` when there's one workspace). A link with `?workspace=` switches to that workspace and drops it from the address before Overview opens the WhatsApp step (`hooks/useWorkspaceFromLink.ts`); signed in to an account that isn't in it, AppLayout shows only "This store uses a different Whatching account…" with Sign out (back to the same link after signing in).
  - Billing (`ShopifyBilling.tsx`, helpers in `lib/shopifyBilling.ts`): loaded with `POST /shopify/billing/sync` on each app open (`GET /shopify/billing` if that fails). `bundle`: Basic + Store and Pro + Store cards with price, "No charge for the first {trialDays} days" when `trialDays > 0`, the plan features (led by "Store included: order updates and cash-on-delivery checks"; cart reminders are WooCommerce-only, App Store rule 1.1.4), the current one marked ("Renews …" / "Free trial until …") and Switch on the other; `addon`: one Store add-on card ("Your plan stays billed by Whatching.", Add); `none`: "Your plan already includes your store." (or the current Shopify subscription, active or frozen, with Cancel while it's active). After Cancel the path stays `bundle` / `addon` while the paid time runs: the cancelled card says "Cancelled, works until {date}", with Choose on both plan cards or Add again on the add-on. Under the prices: "Shopify adds any applicable taxes to its bill." (never "incl. GST" here). Cancel's "keeps working until" date is the trial's end during the free trial. Choose / Switch / Add and the AI token packs open Shopify's approval page top-level (`window.open(url, "_top")`); Cancel asks inline first and shows only for an ACTIVE subscription (Shopify cancels only those; the backend answers 409 otherwise); FROZEN shows the unpaid warning; API errors show as-is. Under the `bundle` cards: "Your plan also covers chats, broadcasts and bots on app.whatching.com." AI tokens shows only when `aiTokenPacks` has a pack (the backend lists only packs a click can buy).
  - Messages: the Store page's four cards; "Order shipped" is sent on fulfilment, so there's no status picker and no extra status messages.
  - Cash on delivery: one toggle ("Cancel the order in Shopify when the customer taps Cancel"), its help text and the order tags line; no payment methods.
  - Orders: the Store page's order log, without chat links.
- A 409 `not_linked` on any store call goes back to the Link screen.

## Settings

- Main settings page exists.
- General: owners and admins change the business name (shown inside Whatching only) and timezone through `PATCH /settings`.
- Quick replies (`/settings/quick-replies`): owners and admins add, edit and delete; anyone who can view conversations sees the list.
- **Plan & billing** (`/settings/billing`, owners; the same name in the menu, Settings and the breadcrumb), rebuilt 8 Dec 2026 from the Store + billing review, top to bottom:
  - **Your plan**: the plan's name and tag (Free trial / Free from Whatching / Billed by Shopify), the next payment from `GET /billing/summary` ("₹4,718.82 on 26 Dec 2026 (₹3,999 + ₹719.82 GST)"), one plain sentence and at most one button per state (`getPlanStatus` in `lib/planStatus.ts`): no plan, trial (days left, nothing charged, Subscribe), active (Change plan), cancelled (Keep Pro → resume), payment failed (we'll try again, Pay now), ended, upgrade waiting for approval (Approve payment), upgrade paid, downgrade scheduled (Keep Pro → change-plan with the current tier, which cancels the scheduled change), free from Whatching (Contact us in its last 3 days: the backend sends a free plan to support to switch), Shopify-billed, Shopify unpaid, free from Whatching while linked to Shopify ("Free until 10 Sept 2027… Nothing is billed"), Enterprise.
  - **What you pay each month**: the summary's payments (plan and Store add-on on the same date come as one payment with a total); a paid add-on has Cancel on its line, otherwise the add-on row (`StoreAddonCard`, states in `lib/storeAddon.ts`): Off/trial/free → to the Store page; Finish payment, Pay now, Turn back on and Cancel work here; bought mid-plan it reads "₹499 · renews with your plan on {date}".
  - **What's included** (from the dashboard's `planUsage`): broadcast list, team members, WhatsApp numbers, AI tokens (with Buy more), Instagram.
  - **Payments and invoices**: one list (`mergePayments` in `lib/billingPayments.ts`: every invoice with its PDF, plus payments that failed, are processing or never had an invoice; no column runs off a phone), "Email again" for an invoice email that failed, and "Invoice details: {name, state, GSTIN} · Edit" (a dialog; `components/billing/InvoiceDetails.tsx`).
  - The Meta charges line, then a quiet "Cancel plan" / "End trial" / "Cancel the plan change" link. The status is checked when the page opens (no Refresh button). No Razorpay in customer text.
- **Rules**: plan-change fields whose date has passed are ignored (`getPendingReplacement`, `getScheduledPlanChange`); prices and limits come from `GET /billing/plans` (`useBillingPlans`), never from `lib/billing.ts`.
- **Plans** (`/plans`): a short compare view (prices "+ GST" from the API, broadcast list, numbers, team, AI tokens, Instagram, Store) with one button per plan, "Everything in both plans" folded, and the Store add-on row; Basic | Pro tabs on a phone. Linked to Shopify: the status card and the Shopify button only.
- **Checkout** (`/checkout`): summary first ("Today" and "Then/From {date}"), the invoice details as one line (the form only when they're missing), one button ("Pay ₹2,948.82", "Start free trial", "Upgrade to Pro", "Move to Basic on {date}").
- `/congratulations` shows the post-checkout confirmation state, syncs backend subscription status, and links back to Overview and Billing.
- **Shopify**: `isShopifyLinked` (billingProvider shopify) hides every checkout here and points plan prompts to Shopify admin (`usePlanPrompt`: "Manage in Shopify" when Shopify bills it, "Choose a plan in Shopify" otherwise); `isShopifyBilled` (linked, a live Shopify subscription, and no free plan from Whatching running) is the only case that says "billed through Shopify". "Manage in Shopify" opens `admin.shopify.com/store/<store>/apps/<Client ID>` (`NEXT_PUBLIC_SHOPIFY_API_KEY`). Disconnecting a Shopify store warns that it also cancels an ACTIVE Shopify subscription, and Delete organisation adds "Your Shopify subscription will be cancelled." when it's ACTIVE or FROZEN.
- Under the plan details, a note that WhatsApp (Meta) charges for messages separately from the Whatching plan, with each number's 1,000 free customer replies a month and a link to Analytics.
- Agents page uses team/membership endpoints.
- Knowledge page creates text and FAQ sources and uploads titled TXT/PDF/DOCX file sources. Sources can be viewed, re-ingested, or deleted; editing is not exposed because the backend has no update route.

## Analytics

`/analytics` (`pages/analytics.tsx`), backed by `/api/v1/organizations/analytics`. Redesigned 7 Dec 2026 (backend 3df6aaa, 2153bd7, 949ebe1, 087d4bb) to lead with results, keeping the earlier top section the owner likes. Every new field is optional, so the page also works against an older backend. Top to bottom:

- **Top section** (owners and admins; agents get 403 from the costs endpoint and don't see it), as before the redesign: `SpendHeroCard` ("Messages in this period" with "From Meta · checked 12 min ago" from `lastCheckedAt` via `metaSourceText`, the comparison chip, "The {n} days before: {m} messages", "Charged share", the daily bar chart with hover/tap tooltips, and "Daily average {x} / day" (one decimal below 10) and "Peak day") beside `VolumeSummaryCard` ("vs. the {n} days before"; Total contacts, Charged messages, Messages sent, Delivery rate with comparison chips and sparklines whose tooltips open leftwards; days with nothing sent are left out of the delivery-rate sparkline; Unread in inbox). Everything follows the 7/30/90-day switch; nothing is fixed to 7 or 30 days. If Meta's numbers fail to load, a Try again line; before Meta has any figures, the amber "haven't arrived yet" note.
- **Free customer replies this month** (`FreeRepliesCard`; Meta's monthly allowance, so it stays monthly whatever the period) beside **Message volume by category**; free replies are left out when there are no numbers. One entry per number, two side by side, more wrap; long names are cut short with the full name on hover.
- **All numbers note**: when the header's number picker is set to one number, the heading says "All numbers": the dashboard can't filter by number yet.
- **Needs attention** (`components/analytics/AnalyticsStatus.tsx`, `attentionItems` in `lib/analyticsResults.ts`): only when something needs acting on — Meta's warnings (`integrationHealth.alerts`, wording from `describeHealthAlert`), a broadcast paused at Meta's daily limit (resume time or "waits for you"), and, for owners and admins, numbers whose free replies are nearly or all used. Then one status line (one line on wide screens): numbers, quality ("Quality High", or "Quality: High on 1, Medium on 1" when numbers differ), daily limit, Instagram, and "Chats now: open · pending · resolved" with Open inbox.
- **Last {n} days**: four tiles (`periodTiles`) — Conversations, Messages sent ("{delivered} delivered · {failed} failed · {held} waiting for a retry"), People who messaged you (`contactsReplied`), Read rate (of delivered). Older servers get Messages received and Delivery rate in the last two. With nothing delivered, Read rate shows "–". Trends use `describeTrend` (a small or huge base shows "86 vs 5"; no movement says "No change").
- **Broadcasts in this period** (`BroadcastResultsCard`): rows with bars for Sent, Delivered, Read, Failed and Waiting for a retry (`held`), as shares of everyone. **Latest broadcasts** (`LatestBroadcastsList`, `broadcastsInPeriod`): of the 5 most recent, those sent in the chosen period, each linking to its report, with the sending number when there are 2 or more; cards on phones.
- **Templates** (`TemplateResultsCard`, `dashboard.templateResults`, backend 087d4bb): up to 10 templates used in the period, from our own messages. Sent (with failed and held under it), Delivered, Read and Replied as shares of sent ("–" while nothing was sent); Replied hides when the backend sends null (over 50,000 messages); Clicks appears only when some row has Meta's clicks. Cards on phones. Hidden entirely when the server doesn't send the field. Owners and admins see "Want link clicks per template? Turn on click tracking" under it while Meta's template insights are off and no number is linked to the WhatsApp Business app; the confirm keeps the permanent-opt-in warning. The prompt is nowhere else on the page.
- **Messages each day** (daily bars, sent and received) beside **Who sent messages** (bot, agents, broadcasts), then **New contacts** (daily bars, "{n} new · {total} in all"). Empty periods say so instead of drawing flat lines.
- The dashboard refetches on every visit and when the tab regains focus, and every minute while a broadcast is sending or paused at a limit (`shouldAutoRefresh`).
- Free customer replies (owners and admins; spec: the backend's `docs/FREE_REPLIES_FRONTEND_SPEC.md`): `FreeRepliesCard` (`id="free-replies"`, the Needs attention link) under the top section. `GET /analytics/free-replies` gives each number's count of WhatsApp's 1,000 free replies a month; one row per number with a bar (grey, amber from 800, red when used up or once a reply was charged), "{n} free replies left" or "All free replies used · {n} charged replies so far", and the small print with when we last checked with Meta (`lib/freeReplies.ts`). Before the first check (`lastUpdatedAt` null) the rows are replaced by "We'll show your free replies here within a few hours."; with no numbers, or on an error, the card is hidden.
- Meta charges per message, so the cost wording says messages, not conversations: "Charged messages", "Messages in this period", "Charged share", "{x}% charged", "{n} charged · {m} free", "Daily message volume". Inbox wording ("Conversations", "Conversation status") is unchanged. The Ads page figure reads "Cost per person": the ad's (or its campaign's) spend divided by the people who messaged from it over the same dates, not a Meta message charge. API field names are unchanged.
