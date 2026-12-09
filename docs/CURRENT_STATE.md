# Current State

This document reflects the frontend and verified sibling-backend contracts on 2026-08-27.

## 2026-12-09 — Contact limit

- For backend 3209dcc + 5c40565 + 776f6fe (committed, not deployed when written). The owner's wording is "sending list" (776f6fe replaced "active contacts"); the stopped 409 has `code: "CONTACT_LIMIT_STOPPED"`. From `docs/CONTACT_LIMIT_FRONTEND_SPEC.md` on the backend. Not pushed when written; it goes live with the backend, on the owner's yes.
- What changed:
  - The banner in three states.
  - Contacts: meter, Set aside tab, Set aside / Bring back (panel, Edit, bulk), Make room with ready-made lists.
  - Sends: refused or disabled when stopped, with Make room.
  - Plans' two lines, import, downgrade and phone notes, and the Plan & billing row.
- Checked in the preview against the dev backend, read-only. The meter reads real data. Banner states and Make room used preview samples. Nothing was set aside on the dev backend.

## 2026-12-08 — Safe sending, steps 3–4

- For backend 61e6b81 + 131ac8e (live 8 Dec ~18:07 UTC). Pushed as 88b77a3 on 8 Dec.
- What changed:
  - Cold waves line.
  - The wizard sends `templateId` with the count and shows the safety lines on Audience and above Send.
  - The CSV import consent tick.
  - The builder's Stop promotions pre-fill was already there (English marketing only).
- No "without getting banned" wording was found in the app.

## 2026-12-08 — Safe sending, step 2: the brake

- For backend 81b1193 (live 8 Dec ~17:54 UTC). Pushed as e30947b on 8 Dec.
- What it shows:
  - Template-paused broadcasts: chip, reason, Resume, Send with another template, Cancel.
  - Wave sending: the line and reason, plus "Waiting for the next wave".
  - Template alerts in Analytics, linking to Templates.
  - The drip reason, through the existing "Fix message N".
- The re-send note in the wizard couldn't be seen in the preview, because the dev workspace can't create broadcasts.

## 2026-12-08 — Safe sending, step 1: template health

- For backend 658d4b0 (live 8 Dec ~17:14 UTC). From `docs/SAFE_SENDING_PLAN.md` on backend main. Pushed as 1e105de on 8 Dec.
- What's shown:
  - Templates list: a dot from `health.state` and the plain line under the name.
  - Broadcast Review & send: the line above Send, without blocking.
  - Drips: the line on a low or very low message, and the pause line instead of "can't be used any more" for a paused template.
- `lib/templateHealth.ts` has the helpers.

## 2026-12-08 — Instagram Home, comment replies and new flow starts

- For backend d9af40f + bd9fbb7 + 6cad4af (live 8 Dec ~14:22 UTC). Built to the review's structure: Home · Comments · DMs · Settings. Pushed as eddbcef on 8 Dec.
- **Home:**
  - health, with Reconnect / Check again
  - last activity
  - Comment replies / DM assistant / AI replies cards with this week's numbers
  - Recent activity with filters and Show more
- **Comments:** per-rule numbers, and a guided form (posts, words, reply and other versions, private message with the carry-on tip, "Answer the same person", live preview, overlap warning).
- **Picker:** "Get older posts".
- **DM editor:** Story mention and Answer to a comment message starts.
- **Inbox:** "About their comment" on comment-reply messages.
- **Profile and Posts** are no longer tabs. The connection card and the picker cover them, and old links still open the right tab.
- **Open chat** opens the contact's chats (`person.subscriberId`, backend 647f616; pushed as f648889); items without it search by username.

## 2026-12-08 — Instagram: app-only fixes from the review

- From the Instagram UX review (`instagram-review.md`, shared with the backend session) and the owner's 8 Dec decisions. Pushed as 0c21578 on 8 Dec.
- Fixed:
  - Reel tiles showed blank (thumbnail picture inside a `<video>`).
  - A reply switched on with no text could be saved.
  - The post picker used the Posts tab's hidden filters and showed raw ids.
  - Refresh profile said "refreshed" when it failed.
  - Developer and Meta texts showed in toasts.
  - Raw post types.
  - A hidden view's `/flows` request ran on every visit.
  - The phone header ran off the screen.
  - Search sent a request on every keystroke.
  - One saving switch disabled every rule's switch.
- Owner decisions built: the Settings switch is for DMs only and says so (comment replies have their own switches), the plain inbox 24-hour note, and `instagram_business_content_publish` dropped from the login permissions.
- Also: the app's green instead of pink buttons; formatted counts; "Delete" instead of "Archive"; one "Ready" and one "Last checked".
- Removed dead code:
  - the unused account-choice step (the backend never asks)
  - the old single-canvas and `/flows` client functions and endpoints
  - `CANVASES_DEACTIVATE`, which had no backend route
- Waiting for the backend spec:
  - Home and Activity, counts, and a health state (`activeAlerts` is now typed as the objects the server sends, but isn't shown yet)
  - the guided comment form and comment → flow
  - story mentions

## 2026-12-08 — Drip campaigns rebuilt

- From the combined drips spec (the UX review plus the owner's four decisions), for backend 56770f4. Pushed as b0581e2 + 8769e41 on 8 Dec after the backend deployed.
- What changed:
  - Header and chips from `drip.state`, with one banner per state: scheduled with Cancel start, waiting for people, done, paused with one Resume, needs a fix with "Fix message N", ended.
  - The builder in three parts plus More options, with a "What happens" timeline.
  - Review and start, and the consent tick on Add people (tell the backend when this ships, so it can require the tick).
  - Simpler Results with "Where people are now".
  - People rows with next times in the drip's zone.
  - Plain labels.
- People search (`q`) and the drip time zone in the contact panel came with backend 742265e; the backend also fixed the `whatsapp_not_connected` and delete-draft texts.
- People tabs for backend ecc33e7 (local when written; the backend deploys first, because an older server ignores the new statuses and would list everyone): In progress · Finished · Reached the goal (once the drip has a goal or someone reached one) · Stopped early, each with its count from `counts`. Reached the goal asks for `status=goal`, Stopped early for `status=stopped_early`; the reason choice lists only that tab's reasons and shows once there are two, or when one is picked. The Results "Reached the goal" tile opens the goal tab (with both goals it used to open everyone who stopped), and each "Stopped early" reason opens Stopped early with that reason. Tabs wrap on a phone so the chosen one stays in view. The new `whatsapp_disconnected` pause gets "Check the number" → /overview, like `whatsapp_not_connected`.

## 2026-12-08 — Plan & billing and the Store page rebuilt

- Owner-approved combined spec (the Store + billing review with the owner's four answers), for backend 57f31b0 + 72c1abf (local when written; the backend deploys first). Not pushed when written.
- One "Plan & billing" page (your plan, what you pay, what's included, payments and invoices), Plans as a short compare view, Checkout summary-first with one Pay button, the Store page explaining and selling the add-on in place, the trial banner (last 3 days) and the menu line. Prices, payments and the add-on offer come from the new endpoints; no Razorpay in customer text.
- Free from Whatching wins over Shopify wording while it runs; stale plan-change dates are ignored. "Free from Whatching" comes from the backend's `organization.freePlan` (fba6353: the billing emails' rule, so older grants with an empty `complimentaryPlan` count too, e.g. Whatching Official), through `getFreePlan` in `lib/billing.ts`; `complimentaryPlan` is only the fallback for older API answers. A plan Shopify really pays for (an active, frozen or still-running cancelled plan subscription) is never shown as free.
- Flagged to the backend: an upgrade waiting for approval sets `scheduledPlanTier`, so `GET /billing/summary` charges the new plan's price at the renewal (the spec says the current plan's).
- Checked in the preview with sample states (the dev workspace has no plan) at 1280×780 and 390px.

## 2026-12-08 — Tag note the AI reads

- Owner's fix after 97b7300 went live, for backend bb8b4e8 (only AI tags need a note). When "The AI decides from the chat" is picked, the note sits in the AI box as "What this tag means", required, with the reason; otherwise it stays the optional team note. 280-character cap with a counter, an emptied note now clears on edit, and the dialog no longer runs off the side on phones. Pushed as ebe8b90 on 8 Dec.

## 2026-12-08 — Contacts rebuilt; Whatching tags; WhatsApp Business app

- Owner-approved combined spec, for backend a0760df + 43e7479 (local when written; the backend deploys first). Pushed as 97b7300 on 8 Dec after the backend deployed.
- Contacts: all 13 bugs from the review fixed (server search, hidden-selection deletes, the broadcasts switch, import names/reset/batches, +91 on every number, stale counts, workspace flash, hover-only tag buttons, the old import box). New header, phone cards, contact panel with Open chat, bulk bar with "all matching", Broadcasts column, server tag filter with counts, sort, three-step import, server export, plain tag dialog. No new limit bar (paused by the owner).
- Whatching's own tags are labelled and can't be edited or deleted here.
- WhatsApp Business app: a chooser before Meta's window, the number card's badge / Unlinked / import line / Try now / 14-day tip, the Contacts import box replaced by a quiet line, and in the inbox "From your phone", the bot-pause line, "Earlier messages stay in the WhatsApp Business app", and edited/deleted messages.
- Checked in the preview with sample data (the dev workspaces have no linked number or contacts) at 1440×800 and 375px.

## 2026-12-07 — Workspaces page: owner's picks

- Approved ideas 1, 3 and 4: the unread count on a row opens that workspace's Conversations (the rest of the row still opens Overview); the sort is remembered in this browser; a new workspace opens straight on its connect-a-number step. Meta's signup window opens by itself there, as with "Connect now"; if the browser blocks it, Overview's Connect button is right there.
- A follow-up commit on top of 3fdf696; not pushed when written.

## 2026-12-07 — Navigation: owner feedback, Workspaces page

- Not pushed when written; ships with the navigation rebuild below (both need the owner's yes).
- Sidebar: Messaging is Templates, Broadcasts, Drip campaigns; Analytics moved under Overview; the Insights group and Help are gone (Help stays in the account menu); more space above groups and less under labels; no separate active bar. In windows under 800px tall, rows are 28px so all links fit at 1280×720; at 1440×800 they fit at full size.
- The inbox and the two flow editors keep the sidebar as icons, and expanding it there lays it over the page. Other pages and the saved choice are unchanged.
- Two numbers: Analytics shows "All numbers" again (2+ numbers). Templates gets a "Templates for" picker when numbers are on 2+ WhatsApp Business accounts; before this, the list mixed all accounts and sync/create always used the default number's. The broadcast wizard and the inbox's Send template now list only the sender's account's templates. The wizard used to offer every account's templates, so a broadcast could fail with "Template not found".
- Workspaces page redesigned and moved to `/workspaces` (`/organisations` redirects): one list with numbers, last message, unread count and at most one next step, plus search/sort/"Needs setup" from 4 workspaces. Uses backend 61f768d (`activePhoneNumbers`, `lastMessageAt`), which was local only when written; the page works without it.
- Checked locally with sample data (two numbers on two accounts, 12 workspaces, an unread count) at 1440×800, 1280×720 and 375px.

## 2026-12-07 — Navigation rebuilt

- Owner-approved plan (items 1–27, no bottom tabs): a labelled, grouped sidebar with the workspace switcher at the top and the account menu pinned at the bottom; icons only below 1280px or when collapsed (remembered); a slim top bar (breadcrumb, inbox shortcut); the number picker moved into the Broadcasts header (Conversations already had its own); the plan moved into the account menu; one banner at a time, including a new "WhatsApp isn't connected" one; Help in the sidebar; the logo goes to Overview; one-workspace users skip the Workspaces page after login; a "Can't reach Whatching" message on the access check; Next's dev indicator off.
- "Workspace" replaces "organisation" in UI text; the backend is changing its messages in parallel.
- Analytics no longer shows the "All numbers" note: the picker isn't on that page any more.
- To fit with labels at 1280px: the Contacts header wraps its buttons, and the Broadcasts table keeps the sender and date on one line with tighter columns.
- Instagram and escalation badges are for later.
- Checked locally at 1440×900, 1280×720 (expanded and collapsed), 1024×768 and 375px.

## 2026-12-07 — Ads page redesign

- For backend 97508d5 (pushed, deploys with this page): with an ad account connected, ads are listed before anyone messages from them ("No messages yet", Meta's status, "Set a reply for this ad"), so the first person gets the chosen reply. "Check for new ads" asks Meta now. Counts follow 7/30/90 days, replies show "Sent to N", results show the ad's own spend when Meta has sent it, and "Use Meta's name" undoes a rename.
- The page is "Meta Ads" everywhere (sidebar, title, browser tab, Overview tile), with an ad account row, a getting-started checklist (gone once a reply is saved and an ad is here, or hidden), the all-ads reply with a WhatsApp chat preview, and one list (cards on phones) with a ⋯ menu. `components/analytics/CampaignsTab.tsx` is replaced by `components/campaigns/*`.
- A typed ad reply goes out with the bot off since 97508d5, so the bot-off warning only shows for a flow or "Let the bot answer".
- Checked locally on desktop and at 375px, with sample data (with and without an ad account, and a new workspace) and the dev backend; not yet clicked through in production.

## 2026-12-07 — Analytics redesign: results first

- The owner kept the earlier top section: Meta's "Messages in this period" with its daily chart and the Volume summary with sparklines, now with "From Meta · checked … ago" and hover/tap tooltips. Free customer replies and Message volume by category sit right under it, then Needs attention (only when something's wrong), a status line, the period's numbers, broadcast results, latest broadcasts, results per template, daily messages and new contacts. Everything follows the 7/30/90-day switch (the hero footer is now "Daily average" and "Peak day"; "7-day run rate" and "Projected 30-day" are gone); only free replies stay monthly. A latest-broadcast card was built and then removed at the owner's request; `latestBroadcast` is unused. The "More breakdowns" fold and the duplicate connection-health panel are gone (`HealthStrip.tsx` removed).
- Two or more numbers: quality per number in the status line, long names cut short with the full name on hover, the sender on each latest broadcast, and an "All numbers" note when the header picker is set to one number.
- Backend fields from 3df6aaa, 2153bd7, 949ebe1 (live) and 087d4bb (`templateResults`, not deployed when written) are optional; against an older backend the page falls back to the earlier numbers.
- The template insights opt-in moved under the Templates table as "Turn on click tracking"; it had nothing to show since the template table was removed on 16 Sep.
- Checked locally on desktop and at 375px, against the dev backend and with sample data; not yet clicked through in production.

## 2026-12-07 — Messaging-limit retry approved by the server

- For backend 65db571: the broadcast wizard sends `retryOnMessagingLimit`, and the server approves each Meta messaging-limit pause for those broadcasts, so nobody needs to open the app. The browser-storage preference (`lib/broadcastRetryPreference.ts`) and the app's automatic approval are removed; Retry stays for broadcasts waiting for it.
- Broadcasts created before the backend deploy (or before this change) don't carry the flag, so a limit pause on them waits for Retry, even where this browser used to approve it.
- The detail page says when a paused broadcast resumes. Duplicate keeps the retry choice.

## 2026-12-07 — Why Meta rejected a template

- For backend 0093e94 (the owner's request): rejected templates show Meta's reason on the Templates list, and the edit page explains why and what to change, with links. Drafts whose submit failed show that reason too. Older rejections with only a code get it in words; with nothing, the old line stays.
- The form warns about `{{word}}` variables before submitting; the backend now refuses them (400), and that error is shown in the Content section rather than Basics.
- Not clicked through against a real rejected template yet.

## 2026-12-07 — Deleted contacts go for good after 30 days

- Backend 64c441a removes contacts deleted in the app 30 days later, with their chats (the first removals are on 6 Jan 2027). Until then, a deleted contact who messages again or is in an import comes back with their history. Both Contacts delete confirmations now say so; no API change.

## 2026-12-07 — Stop importing phone contacts, per number

- Built for backend ae061dc (the owner's request): each WhatsApp number linked to the WhatsApp Business app gets an "Import contacts saved on your phone" switch on its card. Off means contacts saved, edited or removed on the phone are ignored; contacts already imported stay, and messages sent from the phone still come into the inbox. Turning it back on picks up later changes only.
- Off asks first; on doesn't. Locked without both WhatsApp numbers and Contacts manage access. Hidden when the backend doesn't send `phoneContactsImport` (before ae061dc is deployed).
- Contacts hides "Sync WhatsApp Business contacts" for a number with the import turned off.

## 2026-12-06 — Shopify App Store self-review fixes

- From the backend session's self-review against Shopify's App Store rules (no backend change):
  - The Basic + Store and Pro + Store cards say "Store included: order updates and cash-on-delivery checks". Cart reminders are WooCommerce-only and the listing leaves them out (rule 1.1.4, factual information).
  - "Manage in Shopify" (Billing card, AI tokens, plan prompts, payment-failed notice, Store add-on card) opens `admin.shopify.com/store/<store>/apps/<Client ID>` from `NEXT_PUBLIC_SHOPIFY_API_KEY`. The old hard-coded handle `whatching` is the dev app's; the production app's handle differs, and Shopify admin takes the Client ID in its place (it redirects to the app and keeps the query). Without the shop or the key, the link is `admin.shopify.com`.
  - Cancel shows only for an ACTIVE Shopify subscription. Shopify cancels only active ones and the backend answers 409 otherwise; a FROZEN one still shows its card and the unpaid warning.
- Production's `/shopify` carries the Client ID since the owner set it in Vercel and redeployed (6 Dec).

## 2026-12-05 — Shopify billing after real test charges

- Built from section D of the backend's `docs/SHOPIFY_BILLING_FRONTEND_SPEC.md` (backend main 127cc4e), after the backend ran real Shopify test charges on the dev store:
  - The plan cards say "No charge for the first {trialDays} days" (a new merchant's trial, the trial days left when switching, or the paid days left when subscribing again after a cancel), and a small line under the prices: "Shopify adds any applicable taxes to its bill." (no "incl. GST" there).
  - A cancelled subscription still running shows "Cancelled, works until {date}" on its card, with Choose on both plan cards, or Add again for the Store add-on.
  - Cancel and Unlink use the trial's end as the "keeps working until" date during the free trial (Shopify's period end is then the first paid month's end).
  - Unlink inside Shopify admin, and Disconnect / Reconnect for a Shopify store on the Store page, warn "This also cancels your Shopify subscription…" when it's ACTIVE, and say "Your Shopify subscription is cancelled. Everything keeps working until {date}." afterwards; a 502 shows the API's message and the store stays linked.
  - Deleting a workspace whose Shopify subscription is ACTIVE or FROZEN adds "Your Shopify subscription will be cancelled." to the confirm.
- Clicked through inside Shopify admin on the dev store by the backend session (5 Dec); live since then.
- The "I'm new to Whatching" sign-up now ends with "By creating an account you agree to our Terms and Privacy Policy." (links open in new tabs), for Shopify's protected customer data question on privacy and data terms.

## 2026-12-03 — Cart plugin installs from WordPress.org

- The Store page's install step now sends merchants to the "Whatching Cart Recovery" listing on WordPress.org (1.0.4), with a small link to its latest-stable zip. The app's own zip (1.0.2) is gone, and its old address redirects to the listing.

## 2026-11-29 — Store add-on at ₹499/month incl. GST

- The owner's final price (backend main 4ecb031): the add-on is ₹499/month with GST included (the charge is ₹499.00), unlike Basic and Pro. The backend sends `storeAccess.priceMonthly: 499` and `priceIncludesGst: true`; the Billing card, Store page and Plans box show "₹499/month incl. GST" from them ("+ GST" only if `priceIncludesGst` is false; ₹499 incl. GST is only the fallback before the organization loads). The add-on text says WooCommerce only, since the Shopify app isn't live yet.
- Shopify's prices are now Basic + Store ₹2,998, Pro + Store ₹4,498 and the Store add-on ₹499 a month. The screens inside Shopify admin show them from `GET /shopify/billing` (nothing hard-coded). A workspace Shopify bills sees no Razorpay price on the Store page.

## 2026-11-29 — Shopify sign-up and billing

- Built from the backend's `docs/SHOPIFY_BILLING_FRONTEND_SPEC.md` (backend main 17a33f2): inside Shopify admin, "I'm new to Whatching" sign-up and the Billing tab; in the web app, Shopify-billed workspaces never see a Razorpay button (see `docs/FEATURES.md`).
- Not clicked through inside Shopify admin yet (that needs the tunnel setup); production's Shopify routes answer 503 until the App Store submission. Covered by tests, and the web-app side was checked locally with a Shopify-billed dev workspace.

## 2026-11-29 — Store add-on

- Built from the "Customer app" section of the backend's `docs/STORE_ADDON_FRONTEND_SPEC.md` (backend main 17a33f2): the Billing card, the Store page card and banner, and the Plans page box (see `docs/FEATURES.md`). The spec's admin panel and website sections belong to other repos.
- Shopify-billed workspaces (`billingProvider === "shopify"`) and an add-on billed through Shopify come with the Shopify billing work (`docs/SHOPIFY_BILLING_FRONTEND_SPEC.md`).

## 2026-11-28 — The plan number is the broadcast list size

- Built from the backend's `docs/BROADCAST_LIST_LIMIT_NOTES.md` (backend main 2cdb2f7), customer app only: the import dry-run note, the contacts line and Broadcasts filter, the broadcast-list wording, and the plans page features (see `docs/FEATURES.md`). The notes' website section (Whatching-Website pricing and comparison posts) is a separate repo and wasn't part of this.
- The Enterprise card still says "High Volume Contacts"; the notes only change Basic and Pro in this app.

## 2026-11-27 — Paused workspaces, chat clean-up on, undelivered-file note

- Built from the backend's `docs/WORKSPACE_PAUSE_AND_CLEANUP_FRONTEND_NOTES.md` (backend main ed8e5cb): the paused banner on every page, send buttons off while paused, "Waiting: workspace paused" for drips, and the clean-up help text on the Media library page (see `docs/FEATURES.md`). Store log skip reasons already show the API's text.
- The new "file couldn't arrive" chat note (`customer_file_undelivered`) already shows like other system notes; checked locally with a signed status webhook.

## 2026-11-26 — Ad replies, unread badge, upload anywhere, chat file clean-up, contacts and ads fixes

- Built from the backend's 26 Nov specs (backend main 878d658): ad replies on the Ads page, the corrected spend numbers and "Campaign · Ad" names, the nav unread badge with mark-read only while the chat is on screen, Upload next to every media picker, the removed-file note in chat bubbles, read-only custom fields and the import note (see `docs/FEATURES.md`). The 401 from a failed refresh already ends the session and goes to login, so nothing changed there.
- Not done: editing custom fields waits for the owner's contacts page changes. (The "files are kept for 15 days" help text was added on 27 Nov, once the clean-up was switched on.)

## 2026-11-25 — Drips phase 2: ads, first messages, store orders

- Built from section (k) of the backend's `docs/DRIP_FRONTEND_SPEC.md` (backend main 94bd3a4), as small as the spec asks: three more "Starts when" choices with an ads picker, the order goal, the consent-only start dialog, the report's automatic joins, "by ordering" and Store sales, and People labels (see `docs/FEATURES.md`).
- Choices: the quiet-chat line under "When they reply" shows only with Pause (see `docs/DECISIONS.md`); with both goals, Goal reached opens everyone who left early, otherwise the one goal reason (replaced 8 Dec: the goal has its own People tab); the "how they joined" label on People shows only for automatic drips.

## 2026-11-24 — Automatic drips (start from a tag)

- Built from section (j) of the backend's `docs/DRIP_FRONTEND_SPEC.md` (backend main e5a7001), kept as small as the spec asks: three builder controls, the tag start dialog, the Joined and Goal reached lines, "Joined again", the inbox Drips block, and the tag delete refusal (see `docs/FEATURES.md`). `drip_joined` and `drip_left` inbox notes already show like other system notes.
- Choices: the "Joined" breakdown shows only for tag drips (or when someone joined by tag), so drips you fill keep one plain number; "When they reply" has a one-line explanation of the chosen option.
- Backend detail, handled here: `GET /drips/contact/:id` orders ended rows by status name, so the Drips block re-sorts them by end date.

## 2026-11-23 — Drip campaigns and offer preferences

- Built from the backend's `docs/DRIP_FRONTEND_SPEC.md` (backend main d414f4e): the Drip campaigns pages, the Stop offers switch on contacts, the ready-made "Stop promotions" button for marketing templates, and the drip link when a template can't be deleted (see `docs/FEATURES.md`). The inbox already shows the `subscriber_stopped_offers` note like other system notes.
- The backend is live on production. A header gap found while building (drips dropped text-header values) was fixed in backend 0939576, so templates with a header variable are offered for drips (see `docs/DECISIONS.md`).
- Choices: the menu item reads "Drip campaigns"; the once-a-day offer note shows only when a step is an offer; Add people has no consent tick (the endpoint takes none).

## 2026-11-22 — Store redesign

- Built from the backend's `docs/STORE_REDESIGN_FRONTEND_SPEC.md` (backend main 970b47e): the tabbed Store page, summary row, previews, lasting setup checklist, Activity filters, a disconnected store's past orders, and the Store in the Templates tab, inbox and Contacts (see `docs/FEATURES.md`). It replaces the earlier Store UX spec. Shopify screens are unchanged.
- Spec differences, handled on our side: the store card's "checked" time uses `lastSyncAt` (the connection has no `lastHealthCheckAt`), and "disconnected by the owner" is a disconnected store without `setupFailure` (`disconnectReason` isn't sent).
- Choices: the eyebrow reads "Store" like other pages' eyebrows; "Choose a number" opens a small picker (the spec doesn't place it), and the sending number has Change once chosen; Get a new code's help text shows on the linked card; the Setup templates step says "Waiting for WhatsApp…" only when templates are in review, and points to Order messages when an extra status message has no usable template.

## 2026-11-22 — Free customer replies and per-message wording

- Built from the backend's `docs/FREE_REPLIES_FRONTEND_SPEC.md` (backend live on production, main dbedcaa): the Analytics free replies card, the Meta-charge wording from conversations to messages, and the Billing note (see `docs/FEATURES.md`).
- The spec listed the campaign "Cost per conversation" as "Cost per message", but it is ad spend divided by the contacts the ad brought in, not a Meta message charge; with the user's agreement it reads "Cost per contact".
- Beyond the spec's table, the same rule changed "Billable share" to "Charged share", the category card's empty text to "No message data for this range.", and the "figures haven't arrived" note to messages and "every few hours" (the backend now refreshes Meta's figures every 6 hours).

## 2026-11-21 — Cart reminders and the WordPress plugin

- Built on the Store page for WooCommerce (see `docs/FEATURES.md`), shown when the backend sends `connection.plugin`. Live: the backend is on production (main f86e54d) and the plugin "Whatching Cart Recovery" is on WordPress.org (1.0.4 on 3 Dec 2026). The install step points there; the app no longer serves its own zip.
- The plugin checks in every 15 minutes on its own (1.0.1), so the 24-hour quiet warning means the plugin is off or the site can't reach Whatching.
- Add the "Or install it from WordPress.org" link once the plugin is listed there.
- Shopify work is paused (waiting on Shopify's billing answer); `/shopify` stays as it is.

## 2026-11-20 — Store page and WhatsApp usernames

- The Store page (WooCommerce order messages) is built and stays hidden until `GET /organizations/stores` answers 200. The store backend isn't on production yet (it answers 404), so the page hasn't been tried against a real store. Do that once the backend says it's live.
- Backend gap, known and accepted: broadcast audiences leave out contacts without a phone number (WhatsApp username only). The "Not sent: this customer hasn't shared their phone number." reason is built and will appear once broadcasts include them.
- The Shopify screens inside Shopify admin (`/shopify`) are built and tested in jsdom, and a production build checked the header, App Bridge placement and the outside-Shopify message. They haven't run inside Shopify admin yet: that needs `NEXT_PUBLIC_SHOPIFY_API_KEY` locally, a frontend tunnel (its host added to `allowedDevOrigins`, development only) and the backend's dev tunnel as the API address. Production answers 503 until the App Store submission.
- Still to do on the Whatching Store page for a Shopify store (`connection.platform === "shopify"`): word Disconnect as "This stops Whatching messages for this store. To remove the Whatching app from Shopify, uninstall it in your Shopify admin." The shared message cards and cash on delivery section already follow the platform.

## 2026-08-27 — Backend feature-parity pass

A full audit compared this frontend against `../Whatching_backend`'s current routes/models and closed the gaps found:

- Backend: fixed the production 15-minute logout bug — `authController.ts` refresh-cookie `sameSite` is now `'none'` in production, `'lax'` otherwise (previously hardcoded `'lax'`, breaking cross-site refresh). Deploy this and confirm `CORS_ORIGINS` matches the exact frontend origin.
- Fixed a real (previously unknown) bug: the org tags list endpoint returns full `Tag` objects, but the frontend's `TagsResponse` type still declared `tags: string[]` — this only failed at runtime, not at typecheck. New `client-api/types/tags.type.ts` carries the correct `Tag`/`TagAutomation` shape.
- Automatic subscriber tagging: `TagFormDialog` supports `mode` (manual/bot_decides), `channelScope`, and keyword/AI/inactivity automation triggers. `TagAssignmentLog` audit trail is still backend-gap (no GET route exists) — raised as a backend follow-up, not built.
- Billing: added Invoices (list/PDF download/retry) and AI token top-up (packages, usage, Razorpay payment-link top-up) to `/settings/billing`. `topup-wallet` intentionally left out of scope — confirmed legacy/unused by the backend team.
- Campaign attribution: `/analytics` now has Campaigns and Costs tabs (Costs gated to owner/admin via new `useCurrentMembership()` hook). Broadcast audience now supports a `campaign` mode alongside all/tags/specific. Subscriber detail shows campaign touch history.
- Meta cost & template-click analytics live under the Costs tab, including the permanent, one-way template-insights opt-in consent flow.
- Manual WhatsApp number connect (fallback to Embedded Signup) added to Overview. Org timezone editing added at `/settings/general`. Subscriber broadcast-eligibility toggle added to the subscriber detail dialog.
- Removed unused `next-auth`/`nookies` dependencies and their dead call sites.
- Added a shared `QueryErrorState` component and wired `isError` handling into contacts, media, conversations, and settings/agents (remaining ~29 pages still rely on toast-only mutation error feedback — not covered in this pass).
- Instagram Comment Automation tab remains behind its `COMMENT_AUTOMATION_ENABLED` flag in `pages/instagram.tsx` — a product decision, not an engineering gap.

## Completed

- Conversation history now requests seven older messages per upward scroll, preserves the viewport after prepending, and deduplicates messages by ID across cursor pages and realtime updates.
- Realtime message creation updates the current infinite-query cache without immediately refetching every loaded history page.
- Conversation template sending resolves linked template media before asking for a replacement upload.
- Broadcast preview and paginated detail queries use distinct TanStack Query keys, preventing the detail-page `pages.length` crash after navigation from the list.
- Paginated broadcast, recipient, subscriber/contact, support-ticket, and Instagram lists are deduplicated by record ID.
- The broadcast create modal keeps its footer fixed and scrolls only the form body; the specific audience list remains bounded inside it.
- WhatsApp list/button blocks use normal editor nodes with visible route handles again.
- WhatsApp and Instagram builders and full-flow previews use dashed orthogonal step edges.
- WhatsApp list blocks show section dividers, section names, row titles, and row descriptions inside the standard editor node.
- The Instagram Connect action is hidden once the account is ready, and the Comment Automation tab is temporarily disabled with a "Coming soon" tooltip.
- Login automatically resends a verification link and redirects to the verification screen when the backend returns `Please verify your email to log in.`.
- Template draft submission replaces the draft store entry with the submitted template and de-duplicates draft/meta records on the listing page.
- Dialog and alert-dialog primitives cap content at `90vh`; knowledge details cap at `85vh` with fixed header, timestamps, close action, and a scrollable body.
- Knowledge creation supports text, FAQ, and explicitly titled TXT/PDF/DOCX file sources. The text areas cap at 400px and scroll internally.
- Plan selection moved out of the app-shell modal and into `/plans`; paid plan checkout now uses `/checkout` with required India billing profile fields, base price, 18% GST, and total amount. Trial checkout remains billing-free.
- Paid checkout opens Razorpay Checkout.js with the backend-returned `key` and subscription ID; `/congratulations` shows the post-checkout state, runs backend billing sync, and links back to Overview and Billing.
- Billing settings now show current plan status, next deduction amount/date for active subscriptions, remaining access for cancelled subscriptions, scheduled plan changes, pending Razorpay links, manual billing sync, and billing history.
- AppLayout shows a cancelled-plan banner when backend subscription fields indicate access continues until the period end.
- `npx tsc --noEmit` and `npm run build` pass for this worktree. The build reports existing `no-img-element` warnings.

## Remaining Work

- The production 15-minute logout requires a backend cookie change in `src/controllers/authController.ts`. Both refresh-cookie option blocks must use `sameSite: config.env === 'production' ? 'none' : 'lax'` while retaining `secure: config.env === 'production'`. The requested backend edit was not authorized, so it was not applied.
- Run focused browser checks for conversation history anchoring, linked media sends, direct broadcast-detail navigation, both flow canvases, knowledge file upload, route-based plan checkout, Razorpay return, and billing sync against a running backend.
- Deploy the backend cookie correction with an exact credentialed CORS allowlist for the frontend origin, then verify refresh in the deployed browser environment after more than 15 minutes.
- If a server-side Razorpay callback flow is needed later, add a backend callback-verification route and redirect from that route to `/congratulations`.

## Known Issues And Risks

- Production users will still be logged out when the 15-minute access token expires if frontend and API are cross-site: the backend currently marks the refresh cookie `SameSite=Lax`, so browsers omit it from the refresh XHR.
- Razorpay subscriptions are created by the backend without a callback URL field, and subscribe/change validation rejects extra frontend fields. Checkout.js handles the frontend payment modal; webhooks plus `/billing/sync` remain the source of truth after the client redirects.
- Knowledge sources cannot be edited because the backend exposes no GET-by-ID or PATCH update route. View, re-ingest, and delete remain available.
- Orthogonal step edges make routes predictable but cannot guarantee zero overlap when users place several nodes on the same coordinates; manual node spacing still matters.
- The frontend worktree contained pre-existing changes in `TemplateCreateForm.tsx`, `AppLayout.tsx`, `pages/flows/[canvasId].tsx`, and `public/sitemap-0.xml`; this work preserves them.

## Recommended Next Step

1. Apply and deploy the backend refresh-cookie policy correction.
2. Validate the production `Set-Cookie` response contains `HttpOnly; Secure; SameSite=None` and that the refresh request includes the cookie.
3. Complete the focused browser checks listed above before release, including Razorpay Checkout.js success, dismiss, and webhook/sync timing.

Do not place secrets or actual environment values in this file.
