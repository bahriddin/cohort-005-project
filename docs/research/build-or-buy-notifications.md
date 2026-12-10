# Build or buy: in-app Notifications for Cadence

- **Checked:** 2026-12-10. All prices, package versions and peer deps are as of that date.
- **Scope:** Facts only, with no recommendation. A **Notification** is "a message in Cadence telling a person about something that happened that concerns them. It waits for them until they have seen it." It is stored and has an unread/read state. It is not a sonner toast. v1 kinds are comments and Refund Request / Refund status changes. Channel is in-app only.
- **Sources:** Vendor docs, vendor pricing pages, official GitHub repos and npm registry metadata. npm data came from `npm view <pkg> version peerDependencies …` on 2026-12-10. Several vendors publish their full docs as `llms-full.txt` on their own docs domain. Those files were downloaded and searched, and each claim below cites the canonical docs page the text came from.

## Summary

- **Building in-house** means a Notification table in the existing SQLite file (Drizzle), read in a React Router loader and written in the same server action that creates the comment or Refund Request. It is shown with Radix Popover or DropdownMenu through shadcn, and needs no new runtime dependency. React Router has no built-in push for an open page. Its docs list three things you wire up yourself: automatic revalidation after actions, `useRevalidator()` (the docs name "window focus or polling on an interval" as uses), and resource routes. The resource-route docs don't mention SSE.
- **Every hosted service checked** (Knock, Novu, MagicBell, SuprSend, Courier) has a React inbox with a bell and unread badge, real-time updates over a WebSocket, and a server SDK for the trigger call. Each needs Cadence to sign or mint a per-user credential on the server. All of them document their React inbox as client-side or browser-only. None documents React Router 8 specifically.
- **Billing units differ:**
  - Knock: messages (per user per channel)
  - Novu: workflow runs (per subscriber)
  - MagicBell: deliveries (per user per channel)
  - SuprSend: notifications (per user per channel)
  - Courier: sends (per template per recipient, all channels count as one)
- **Free tiers:** 10,000 a month for Knock, Novu, SuprSend and Courier, and 1,000 for MagicBell.
- **First paid tier:**
  - Courier: $0.005 per send, pay as you go
  - Novu: $30 a month
  - SuprSend: $100 a month
  - MagicBell: $249 a month
  - Knock: $250 a month
- **Self-hosting:** Only Novu has an open-source self-hostable core (MIT, with a commercial `/enterprise` folder). SuprSend self-hosting needs an Enterprise license. Knock, MagicBell and Courier don't document self-hosting.
- **EU region:** Available on all plans for Knock and Novu, and on paid plans for Courier. For SuprSend it is Enterprise-only, as a custom data-centre region. For MagicBell it isn't documented.

## Comparison

| Option | Small-scale price (billable unit) | React component | React 19 / SSR fit | Trigger from a server action | Residency / self-host | Lock-in / export |
|---|---|---|---|---|---|---|
| **Build in-house** | No vendor fee. Runs on the existing SQLite and server process. | Built from what's installed: `radix-ui` Popover or DropdownMenu (via shadcn), `lucide-react` Bell, Tailwind. Sonner only for transient toasts. | `radix-ui` and `sonner` peers include React 19. Loader data renders on the server like the rest of the app. | A Drizzle insert in the same action, optionally inside `db.transaction`. A unique index plus `onConflictDoNothing` gives idempotency. | Data stays in the Cadence SQLite file wherever the app runs. | None. Data lives in our own table. |
| **Knock** | Free: 10k messages/mo. Starter: $250/mo with 50k included, then $0.005/message. A message is one delivery to one user on one channel. | `@knocklabs/react`: bell button with unread badge, popover feed, mark read / all read / archive (client methods), CSS-variable theming, headless hooks in `@knocklabs/react-core`. | Peer `react ^17 \|\| ^18 \|\| ^19`. Next.js quickstart marks the inbox `"use client"` (client component). | `knock.workflows.trigger(key, { recipients, actor, data })`. `Idempotency-Key` header on trigger only, 24 h window. | US (Ohio) or EU (Frankfurt), chosen at signup, on all plans. No self-host documented. | In-app feed data isn't subject to the 30-day log retention. Messages API and warehouse-export extension exist. Templates and workflows live in Knock. |
| **Novu** | Free: 10k workflow runs/mo. Pro: $30/mo for 30k, then $1.20 per 1k runs. A run covers all channels for one subscriber. Unlimited subscribers. | `@novu/react` `<Inbox/>` (Bell, Notifications, Preferences), tabs, snooze. `useNotifications` with `readAll` / `archiveAll`. `appearance` prop accepts Tailwind classes. | Peer `react ^18 \|\| ^19`. Docs: "The Inbox component is client-side only." | `@novu/api` `novu.trigger({ workflowId, to, payload, transactionId })`. `Idempotency-Key` exists but "not enabled for all organizations". | US (Virginia) and EU (Frankfurt) on all plans. Community Edition self-host (MIT core, needs MongoDB + Redis). | Open-source core, and the API is the same for self-host and cloud. Inbox feed retention: 30 days (Free), 90 days (Pro). |
| **MagicBell** | Free (Builder): 1,000 deliveries/mo. Startup: $249/mo for 50k, then $0.0025/delivery. One delivery per user per channel. | `@magicbell/react`: ContextProvider, FloatingInbox (bell button), Inbox, InlineNotification, toasts on by default. CSS files plus `--magicbell-*` variables. No React hooks documented. | No `peerDependencies` declared. SSR not documented. | `POST https://api.magicbell.com/v2/broadcasts` with a Project JWT. No idempotency key documented. | Hosting region not documented. No self-host. | The `magicbell-js` repo LICENSE is a proprietary, internal-use licence. The v2 API lists notifications per user. |
| **SuprSend** | Free: 10k notifications/mo (SuprSend branding on inbox). Essentials: $100/mo for 50k, then $2 per 1k. A notification is one user on one channel. | `@suprsend/react` `<Inbox/>`: bell, badge, mark all read, optional archive all, tabs, theme object. Headless `useFeedData` / `useFeedClient`. | Peer `react >= 16.8`. No React Router or SSR guidance found. | `@suprsend/node-sdk` `workflows.trigger(new WorkflowTriggerRequest({ workflow, recipients, data }))`. `idempotency_key` in the body. | Custom data-centre region on Enterprise only. Self-host or BYOC on Enterprise license. | S3 export connector and list-messages API. Log retention: 30 days (Free), 90 days (Essentials). |
| **Courier** | Free (Developer): 10k sends/mo. Business: $0.005 for every send, including the first 10k. A send is one template to one recipient, and multi-channel counts as one. | `@trycourier/courier-react`: `CourierInbox`, `CourierInboxPopupMenu`, unread / archived views, mark all read. `useCourier()` hook. Theme objects. Web Components with shadow DOM. | Peer `react >=18`. Docs: Inbox and Toast "render client-side only" (Next.js). | `client.send.message({ message: { to: { user_id }, template, data, routing: { channels: ["inbox"] } } })`. `Idempotency-Key` with 25 h replay. | US, or EU (Ireland) on paid plans. No self-host documented. | Inbox messages kept 1 year. Templates live in Courier. Messages API exists. |

## Option: Build in-house

### Storage: Drizzle on the existing SQLite file

- **Table definition:** Drizzle's SQLite docs define indexes and unique indexes in the third `sqliteTable` argument, e.g. `(table) => [index("name_idx").on(table.name), uniqueIndex("email_idx").on(table.email)]` ([Drizzle SQLite indexes & constraints](https://orm.drizzle.team/docs/sqlite/indexes-constraints)).
- **Idempotent writes:** Drizzle's SQLite insert docs show `.onConflictDoNothing()` / `.onConflictDoNothing({ target: … })` ("will cancel the insert if there's a conflict") and `.returning()` ([Drizzle SQLite insert](https://orm.drizzle.team/docs/sqlite/insert)). With a unique index, for example on (recipient, kind, source id), a repeated write becomes a no-op.
- **Writing with the domain change:** Drizzle documents `db.transaction(async (tx) => …)`, with rollback and nested savepoints, for SQLite ([Drizzle SQLite transactions](https://orm.drizzle.team/docs/sqlite/transactions)). A Notification row can be written in the same transaction as the comment or Refund Request it describes.
- **Sync API:** For synchronous SQLite drivers, Drizzle mirrors the `all` / `get` / `values` / `run` methods: `db.select().from(users).all()` / `.get()` / `.run()` ([Drizzle bun:sqlite](https://orm.drizzle.team/docs/sqlite/connect-bun-sqlite), [Drizzle node:sqlite](https://orm.drizzle.team/docs/sqlite/connect-node-sqlite)). Cadence already uses `.get()` synchronously, e.g. in `app/routes/api.video-tracking.ts`.
- **Version caveat:** The current Drizzle SQLite docs install `drizzle-orm@rc`. Cadence pins `drizzle-orm ^0.45.2`. See "Couldn't verify".

### Reading and mutating: React Router 8 loaders, actions and fetchers

React Router docs are for 8.5.4, the current version. Cadence pins 8.3.0.

- **Server actions:** "Route actions defined with `action` are only called on the server." Also: "When the action completes, all loader data on the page is revalidated to keep your UI in sync with the data without writing any code to do it" ([RR Actions](https://reactrouter.com/start/framework/actions)). A Notification written in, say, the comment action shows up in the commenter's own page loaders automatically. Other users' open pages aren't affected.
- **Fetchers for mark-read:** Fetchers "submit data to actions (and loaders) without causing a navigation". The docs show `<fetcher.Form method="post" action=…>` and `fetcher.submit(…)` ([RR Actions](https://reactrouter.com/start/framework/actions), [useFetcher](https://reactrouter.com/api/hooks/useFetcher)). This fits "mark read" / "mark all read" from inside a popover. `useFetcher({ key })` shares one fetcher's state across components ([useFetcher](https://reactrouter.com/api/hooks/useFetcher)).
- **Optimistic UI:** The state-management explainer shows reading `fetcher.formData` to show the pending value before the action finishes ([RR State Management](https://reactrouter.com/explanation/state-management)). This fits an unread badge.
- **Default revalidation:** In Framework Mode with SSR, "active loaders are revalidated on navigations and successful submissions." Also: "`fetcher.load` only revalidates by default after action submissions and explicit `useRevalidator` calls." And: "A plain `fetch()` to a resource route does not go through the router, so it does not revalidate loaders." `shouldRevalidate` can opt a route out ([RR Revalidation Optimization](https://reactrouter.com/how-to/optimize-revalidation)).

### How Notifications reach an already-open page (facts only; the decision belongs to another ticket)

- **Revalidation on focus:** Not built in. `useRevalidator()` is described as a way to "Revalidate the data on the page for reasons outside of normal data mutations like Window focus or polling on an interval." The docs example uses a placeholder `useFakeWindowFocus(() => revalidator.revalidate())`, so you wire up the focus or interval trigger yourself ([useRevalidator](https://reactrouter.com/api/hooks/useRevalidator)).
- **Polling:** No dedicated API. The only documented hooks are `useRevalidator()` from your own interval, or `fetcher.load(url)` ([useRevalidator](https://reactrouter.com/api/hooks/useRevalidator), [useFetcher](https://reactrouter.com/api/hooks/useFetcher)). Neither the state-management nor the revalidation docs mention polling or real-time.
- **SSE through resource routes:** Resource routes are modules with a `loader` or `action` and no default component, and they can return any `Response` ([RR Resource Routes](https://reactrouter.com/how-to/resource-routes)). The page does **not** mention SSE, `EventSource`, `text/event-stream` or websockets. SSE itself is a `text/event-stream` response that "is a one-way connection". The browser reconnects automatically. Over HTTP/1.1 the limit is 6 open connections per browser per domain ([MDN: Using server-sent events](https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events/Using_server-sent_events)).
- **Optional `remix-utils` helpers:** `remix-utils` (v10.0.1, peer `react-router ^8.0.0`, optional) provides `eventStream` (`remix-utils/sse/server`, used in a resource route) and `useEventSource` (`remix-utils/sse/react`). Its docs warn that "your server must support HTTP streaming" and that SSE counts toward the per-domain connection limit. The hook shares one connection per URL ([remix-utils docs](https://sergiodxa.github.io/remix-utils/)). Cadence runs a single server process (ADR 0006), so any in-memory fan-out would live in that process.
- **Browser-only code:** React Router supports `*.client.ts` modules. "values exported from this module will all be `undefined` on the server, so the only places to use them are in `useEffect` and user events like click handlers" ([RR client modules](https://reactrouter.com/api/framework-conventions/client-modules)). This is also the documented way to keep a vendor's browser-only inbox out of the server render.

### UI built from what's in the app

- **Radix Popover:** "Displays rich content in a portal, triggered by a button." Parts: Root / Trigger / Anchor / Portal / Content / Close / Arrow. Controlled with `open` / `onOpenChange`. It follows the Dialog WAI-ARIA pattern and manages focus. Esc closes and returns focus to the trigger ([Radix Popover](https://www.radix-ui.com/primitives/docs/components/popover)). Arbitrary content such as a list plus a "mark all read" button is allowed.
- **Radix DropdownMenu:** "Displays a menu to the user—such as a set of actions or functions." It follows the Menu Button WAI-ARIA pattern with roving tabindex, typeahead, and Item / CheckboxItem / RadioItem parts ([Radix DropdownMenu](https://www.radix-ui.com/primitives/docs/components/dropdown-menu)). The page doesn't say whether non-menu-item content is allowed.
- **shadcn:** The docs offer a Radix UI variant of Popover (`/docs/components/radix/popover`). The default variant is now Base UI ([shadcn Popover](https://ui.shadcn.com/docs/components/popover)). Cadence's `components.json` uses style `new-york`, and existing `app/components/ui/*` import from `radix-ui`. Popover, DropdownMenu and Badge aren't in `app/components/ui/` yet.
- **sonner:** `toast()` "Use it to render a toast", with Success / Error / Action / Promise / Loading / Custom / Headless variants. Options include `duration` (default 4000), `id`, `dismissible`, `onDismiss` and `onAutoClose` ([sonner toast](https://sonner.emilkowal.ski/toast)).
  - The `<Toaster>` default `visibleToasts` is 3 ([sonner Toaster](https://sonner.emilkowal.ski/toaster)).
  - The installed `sonner@2.0.8` typings expose `toast.dismiss(id?)`, `toast.getHistory()` and `toast.getToasts()` (from `node_modules/sonner/dist/index.d.ts`).
  - The docs say nothing about persisting toasts across reloads or to a server. Sonner state is in-memory, so it can announce a Notification but not store one.

### What we would build ourselves (in-house)

- Schema and migration for the Notification table.
- Writes in the comment and Refund actions, with recipient resolution.
- A loader for the unread count and list, typically in `layout.app.tsx`.
- Mark-read and mark-all-read actions.
- The bell, popover and list UI.
- The "reach an open page" mechanism (another ticket).
- Any retention or cleanup.

## Option: Knock

- **Pricing** ([knock.app/pricing](https://knock.app/pricing)):
  - Free: $0 for 10,000 messages/mo. No hard cap; Knock contacts you to add billing.
  - Starter: $250/mo with 50,000 messages, then $0.005/message.
  - Message definition: "a single message delivered to a single user on a single channel." Workflow triggers aren't billed. Messages with zero sends, or that bounce or fail, aren't charged.
  - The pricing page doesn't separately state that in-app feed messages count. The plans doc says a message "is counted each time a notification is successfully delivered to a single user on a single channel" ([Knock plans](https://docs.knock.app/manage-your-account/knock-plans)).
- **React component:** `@knocklabs/react` 0.15.1, MIT ([Knock React feed docs](https://docs.knock.app/in-app-ui/react/feed)).
  - Components: `NotificationIconButton` (bell; `badgeCountType="unread"`), `NotificationFeedPopover`, `NotificationFeed` and `NotificationCell`. By default all items are marked seen when the popover opens.
  - Client feed methods: `markAsRead`, `markAsUnread`, `markAllAsRead`, `markAsArchived` and `markAllAsArchived`. The "all" operations are "deferred and may take some time to process" (Knock JS client reference, via [docs.knock.app/llms-full.txt](https://docs.knock.app/llms-full.txt)).
  - **Real-time:** WebSocket, with optional BroadcastChannel cross-tab sync and auto disconnect for inactive tabs ([feed docs](https://docs.knock.app/in-app-ui/react/feed)). `@knocklabs/client` depends on `phoenix` (npm).
  - **Styling:** Import `@knocklabs/react/dist/index.css`, override `--rnf-` CSS variables, or replace the CSS (classes prefixed `rnf-`). Dark mode via `colorMode`. Tailwind isn't mentioned ([feed docs](https://docs.knock.app/in-app-ui/react/feed)).
  - **Headless:** `useKnockClient`, `useNotifications(knockClient, channelId)` and `useNotificationStore(feedClient)`. "you're responsible for marking items as seen" ([custom UI](https://docs.knock.app/in-app-ui/react/custom-notifications-ui)).
- **React 19 / SSR:**
  - npm peers: `react` / `react-dom` `^17 || ^18 || ^19`. Optional peers `next` and `@tanstack/react-router`.
  - Dependencies include `lucide-react ^0.544.0`, `@radix-ui/react-dialog` and `@radix-ui/react-hover-card`, plus several `@telegraph/*` packages. Under semver, `^0.544.0` means `>=0.544.0 <0.545.0`, so it won't dedupe with Cadence's `lucide-react ^0.563.0`.
  - Knock's Next.js quickstart says the inbox file "uses client-side React APIs, it will need to be a client component" and adds `"use client"` ([llms-full](https://docs.knock.app/llms-full.txt), Next.js quickstart). No React Router guidance was found.
- **Trigger from server:**
  - Call shape: `await knock.workflows.trigger("comment-created", { actor: "user_0", recipients: ["user_1", …], data: {…} })`. One workflow run is created per recipient ([Knock workflows overview](https://docs.knock.app/designing-workflows/overview), via llms-full).
  - Recipients can be identified inline by passing a full recipient object ([trigger API](https://docs.knock.app/send-notifications/triggering-workflows/api)).
  - Idempotency: an `Idempotency-Key` header. A retry within 24 h returns the original response, and differing params cause an error ([trigger API](https://docs.knock.app/send-notifications/triggering-workflows/api)). "only `POST /workflows/:key/trigger` accepts the `Idempotency-Key` header" ([API reference](https://docs.knock.app/reference)).
- **Client auth:** By default the public key alone works, and "a request with your public key can act as any user". Enhanced security mode needs a signed user token ([Knock security & auth](https://docs.knock.app/in-app-ui/security-and-authentication)).
  - Token: an RS256 JWT with `sub` = user id, signed with the dashboard signing key.
  - `signUserToken` from `@knocklabs/node/lib/tokenSigner` signs it without a network call. The default expiry is 3600 s, with an `onUserTokenExpiring` callback for refresh. The token is passed as `userToken`.
  - Cadence would add: a signing-key env var, token minting in a loader, and string user ids from its integer ids.
- **Residency / self-host:** US (Ohio) or EU (Frankfurt). The region is chosen at signup, can't be moved, and is available "on every Knock plan" ([Knock data residency](https://docs.knock.app/manage-your-account/data-residency)).
  - Some data is held in the US for every account: billing usage with hashed recipient IDs, AI request logs, and MCP/CLI sign-in.
  - No self-hosting is documented.
- **Lock-in / export:** Message logs are retained 30 days (90 on Enterprise). "In-app message data and the Feeds API are not" subject to that retention ([Knock data retention](https://docs.knock.app/manage-your-account/data-retention)). A warehouse-export extension exists ([llms-full](https://docs.knock.app/llms-full.txt), "warehouse-export"). Workflows and templates are defined in Knock.
- **Still to build:** Token minting, user identify or inline recipients, trigger calls in actions (a network call inside the action, since Cadence has no job queue), workflow and template setup in Knock, and the bell placement and styling.

## Option: Novu

- **Pricing** ([novu.co/pricing](https://novu.co/pricing)):
  - Free: $0 for 10,000 workflow runs/mo, 5 workflows, 3 team members.
  - Pro: $30/mo for 30,000 runs. Team: $250/mo for 250,000 runs. Pro and Team overage is $1.20 per 1,000 runs.
  - "Billing is per workflow run, not per message or per user." A topic with 100 subscribers counts as 100 runs. Subscribers are unlimited.
  - Free inbox feed retention is 30 days, snooze is limited to 24 h, and "Remove Novu branding" isn't included (Pro: 90 days, included).
- **React component:** `@novu/react` 3.21.1, ISC.
  - Components: `<Inbox/>`, composed of `Bell`, `Notifications`, `InboxContent` and `Preferences`, with tabs, snooze and localization ([Novu Inbox](https://docs.novu.co/platform/inbox)).
  - `useNotifications` has `readAll`, `seenAll`, `archiveAll` and `archiveAllRead`. Each notification has `read` / `unread` / `seen` / `archive` / `unarchive` / `snooze` ([useNotifications](https://docs.novu.co/platform/sdks/react/hooks/use-notifications)). A `useCounts` hook also exists.
  - **Real-time:** WebSocket (`wss://ws.novu.co`; EU `wss://eu.socket.novu.co`). It can be disabled per hook with `realtime: false`.
  - **Styling:** The `appearance` prop takes variables, plus `elements` with class names, including Tailwind ([Novu styling](https://docs.novu.co/platform/inbox/configuration/styling)). Styles are auto-injected into `<head>`.
  - `routerPush` takes a React Router `navigate` ([llms-full](https://docs.novu.co/llms-full.txt)).
  - `@novu/react` depends on `@novu/js`, which bundles `solid-js`, `@kobalte/core`, `socket.io-client` and `partysocket` (npm).
- **React 19 / SSR:** Peer `react ^18.0.0 || ^19.0.0` ([Novu React SDK](https://docs.novu.co/platform/sdks/react)). "The Inbox component is client-side only. Create a client component wrapper" ([Novu Next.js inbox examples](https://docs.novu.co/.mintlify/skills/inbox-integration/references/nextjs-inbox-examples)).
- **Trigger from server:** `@novu/api` (3.21.0): `novu.trigger({ workflowId, to: "subscriber-id" | { subscriberId, … }, payload, transactionId })`. `@novu/node` is deprecated per its npm metadata: "March 20, 2025 marks the end of support".
  - An `Idempotency-Key` header is supported on `POST /v1/events/trigger`, but "Idempotency feature is currently not enabled for all organizations. Please contact us". `transactionId` "does not provide the same deduplication or billing protection" ([Novu idempotency](https://docs.novu.co/api-reference/idempotency)).
- **Client auth:** `applicationIdentifier` (public) plus `subscriberId`. Without HMAC, "a malicious actor could potentially guess another subscriber's `subscriberId`". Enable HMAC in the Novu In-App integration, then compute `subscriberHash = HMAC-SHA256(secretKey, subscriberId)` as lowercase hex on the server ([Novu prepare for production](https://docs.novu.co/platform/inbox/prepare-for-production)). New subscribers are created on their first Inbox session ([Novu Inbox](https://docs.novu.co/platform/inbox)).
- **Residency / self-host:**
  - Cloud: US (Virginia) and EU (Frankfurt) on all plans. UK, Singapore, Australia, Japan and South Korea on Enterprise. Region is bound to the account and keys ([Novu security / data residency](https://docs.novu.co/platform/additional-resources/security)).
  - Licence: "core technology is fully open source, licensed under MIT", with "the enterprise code … covered under a commercial license" in the `/enterprise` folder ([novuhq/novu README](https://github.com/novuhq/novu)).
  - Community self-hosted vs Cloud ([comparison](https://docs.novu.co/community/self-hosted-and-novu-cloud)):
    - Same in both: Bell, Inbox and Preferences components and the in-app channel.
    - Self-hosted lacks: Snooze, removing Novu branding, custom environments and RBAC. Max 1 team member.
  - Self-host needs MongoDB, Redis (AOF on the queue cluster) and S3. The single-VM minimum is 4 vCPU and 8 GB RAM for Novu services ([self-hosting overview](https://docs.novu.co/community/self-hosting-novu/overview)).
  - Self-hosted Enterprise Edition is only on the Enterprise plan ([pricing](https://novu.co/pricing)).
- **Lock-in / export:** The API reference "is the same across both editions" ([self-hosting overview](https://docs.novu.co/community/self-hosting-novu/overview)). A list-messages endpoint exists ([API: list all messages](https://docs.novu.co/api-reference/messages/list-all-messages)). Cloud inbox messages are retained 30 days (Free) or 90 days (Pro/Team) ([security](https://docs.novu.co/platform/additional-resources/security)).
- **Still to build:** HMAC hash in a loader, subscriber id mapping, trigger calls in actions, workflows in Novu (dashboard or code-first `@novu/framework`), and a client-only wrapper.

## Option: MagicBell

- **Pricing** ([magicbell.com/pricing](https://www.magicbell.com/pricing)):
  - Builder: $0 for 1,000 deliveries/mo, 1 project, unlimited users.
  - Startup: $249/mo for 50,000 deliveries, $0.0025 per extra delivery, 5 projects.
  - Each channel a user receives on counts separately; the page's example is 100 in-app plus 50 email = 150 deliveries.
  - The page doesn't mention MAU, branding, retention or region.
- **React component:** `@magicbell/react` 1.14.0 ([MagicBell React docs](https://www.magicbell.com/docs/libraries/magicbell-react), npm README).
  - Components: `ContextProvider` (`token` = user JWT; `toasts` defaults to `true`), `FloatingInbox` (trigger `InboxButton`, "typically a bell icon"), `Inbox` ("pagination, read/unread states"), `InlineNotification` and `UserPreferences`.
  - Styling: CSS files such as `@magicbell/react/styles/inbox.css`, `--magicbell-*` custom properties, and an `unstyled` prop. Tailwind isn't mentioned. No React hooks are documented.
  - Mark-all-read and archive aren't documented on the component page. The v2 API lists them: count unread, mark read, mark all read, archive, unarchive, archive all ([API reference](https://www.magicbell.com/docs/api/reference)).
  - **Real-time:** The `magicbell-js` README says its Realtime client uses "WebSocket connections". `@magicbell/react` depends on `magicbell-js ^1.8.0` and `reconnecting-websocket` (npm).
  - The older `@magicbell/magicbell-react` (v11) and `@magicbell/react-headless` are marked "deprecated" in their npm READMEs.
- **React 19 / SSR:** `@magicbell/react` declares **no** `peerDependencies` and no `license` field on npm. SSR isn't documented.
- **Trigger from server:** `POST https://api.magicbell.com/v2/broadcasts` with a Project JWT. Body fields: `title` (required), `content`, `category`, `topic`, `action_url`, `custom_attributes`, and `recipients` (1–1,000, e.g. `{ external_id, email }`) ([broadcast primitive](https://www.magicbell.com/docs/primitive/broadcast), [API reference](https://www.magicbell.com/docs/api/reference)). `magicbell-js/project-client` wraps the API. No idempotency key is documented.
- **Client auth:** A user JWT "signed with your project's Secret Key using the HS256 algorithm". Claims are `user_email` and/or `user_external_id`, plus `api_key`. It must be generated on the backend ([user JWT](https://www.magicbell.com/docs/api/authentication/user)). The Project JWT for server calls must never be exposed in the browser ([project JWT](https://www.magicbell.com/docs/api/authentication/project)).
- **Residency / self-host:** The security page says "Our infrastructure is built on secure cloud platforms" but names no region ([MagicBell security](https://www.magicbell.com/security)). No EU region or self-host was found.
- **Lock-in / licence:** The `magicbell-js` repo LICENSE is a proprietary MagicBell licence: internal use only, no commercial use or competing products, and modifications assigned to MagicBell ([LICENSE](https://raw.githubusercontent.com/magicbell/magicbell-js/main/LICENSE)). The npm metadata for `@magicbell/magicbell-react` / `@magicbell/react-headless` says "SEE LICENSE IN LICENSE".
- **Still to build:** JWT signing in a loader, broadcast calls in actions, and turning off or reconciling its built-in toasts with sonner.

## Option: SuprSend

- **Pricing** ([suprsend.com/pricing](https://www.suprsend.com/pricing)):
  - Free: $0 for 10,000 notifications/mo, with SuprSend branding on the in-app feed and 30-day log retention.
  - Essentials: $100/mo ($1,200/yr) for 50,000, then $2 per 1,000, branding removed, 90-day retention.
  - Business: $250/mo for 50,000, then $5 per 1,000.
  - A notification is a message to one user or object on one channel. In-app is listed as a channel. Batched or digested messages count once. Failures before send don't count.
- **React component:** `@suprsend/react` 1.6.0, MIT ([React in-app feed](https://docs.suprsend.com/docs/react-in-app-feed)).
  - `<SuprSendProvider publicApiKey distinctId userToken refreshUserToken>` plus `<Inbox>`.
  - Inbox includes: bell, unread badge, "Mark all as read", `showArchiveAll` ("Archiving can't be undone"), tabs (`stores`), and custom bell, badge and card components. Full-screen and side-sheet variants exist.
  - Styling via `theme` / `themeType` (the package depends on `@emotion/react` per npm).
  - **Real-time:** A socket connection, closed after the tab is hidden for 1 minute (from 1.5.0). A connection-status dot is on by default (from 1.3.0).
  - **Headless:** `SuprSendFeedProvider`, `useFeedClient`, `useFeedData` and `useFeed`; `feedInstance.markAsRead(id)` ([headless feed](https://docs.suprsend.com/docs/react-sdk-headless-feed)).
  - `@suprsend/react-inbox` is deprecated on npm ("Package no longer supported") and in the docs.
- **React 19 / SSR:** Peer `react >= 16.8.0`. No React Router or SSR guidance was found. The JS SDK treats "no `window` (for example, during server-side rendering)" as online for reachability (llms-full, JS in-app feed).
- **Trigger from server:** `@suprsend/node-sdk` 1.15.1: `const w1 = new WorkflowTriggerRequest({ workflow: "…", recipients: [{ distinct_id: "…" }], data: {…} }); await supr_client.workflows.trigger(w1);` ([llms-full](https://docs.suprsend.com/llms-full.txt)). Idempotency: pass `idempotency_key` (up to 255 chars) in the workflow body ([idempotent requests](https://docs.suprsend.com/reference/idempotent-requests)).
- **Client auth:** The public API key alone "isn't enough as they are insecure". Enhanced security mode requires a signed user token ([client authentication](https://docs.suprsend.com/docs/client-authentication)).
  - Token: an **ES256** JWT signed on the backend with a dashboard signing key (PEM).
  - Payload: `{ entity_type: "subscriber", entity_id: <distinct_id>, exp, iat, scope? }`.
  - `refreshUserToken` handles expiry.
- **Residency / self-host:** "Custom Data Center Region" and "Multi-region data center" are Enterprise-only on the pricing page. Each workspace has a "data region" ([workspaces](https://docs.suprsend.com/docs/workspaces)).
  - Self-hosted "is supported under the Enterprise plan and is enabled via an enterprise license". BYOC is listed as beta ([self-hosted intro](https://docs.suprsend.com/docs/self-hosted/introduction)).
  - Self-host dependencies include Postgres, Redis, ClickHouse, OpenSearch, Temporal and a blob store (docs nav, llms-full).
- **Lock-in / export:** An S3 connector exports notification data, and a list-messages API exists (`GET /v1/message/`) (llms-full).
- **Still to build:** ES256 token minting, trigger calls, workflows and templates in SuprSend, and a toast if wanted (toasts are no longer bundled in `@suprsend/react`).

## Option: Courier (Courier Inbox)

- **Pricing** ([courier.com/pricing](https://www.courier.com/pricing), [Courier billing](https://www.courier.com/docs/workspaces/billing)):
  - Developer: free for 10,000 sends/mo.
  - Business: "$0.005 for every send, including the first 10,000".
  - "One send is one template sent to one recipient … A multi-channel template counts as one send." Courier Inbox "has no fee of its own".
  - Sends count "whether or not the provider delivers it", including messages blocked by preferences, and in every environment.
- **React component:** `@trycourier/courier-react` 9.3.7, MIT. It provides `<CourierInbox/>`, `<CourierInboxPopupMenu/>`, toasts, preferences, and `useCourier()`. `inbox.totalUnreadCount` can drive your own badge ([Courier React SDK](https://www.courier.com/docs/sdk-libraries/courier-react-web)).
  - Features: unread counts, Unread and Archived views, mark all as read, in-message actions and pagination ([Courier Inbox](https://www.courier.com/docs/in-app/inbox)).
  - Styling via `CourierInboxTheme` objects, or by replacing the header and list items with your own components. Tailwind isn't mentioned.
  - Built on `@trycourier/courier-ui-inbox` Web Components, whose events "bubble out of the element's shadow DOM" (Courier web components docs, llms-full).
  - **Real-time:** WebSocket (`wss://realtime.courier.io`). Custom UIs must call `inbox.listenForUpdates()` ([React SDK](https://www.courier.com/docs/sdk-libraries/courier-react-web), [how the inbox behaves](https://www.courier.com/docs/in-app/how-the-inbox-behaves)).
  - Old `@trycourier/react-inbox` / `react-provider` are deprecated. They needed a `styled-components` peer (npm).
- **React 19 / SSR:** Peer `react >=18.0.0`. "Courier Inbox and Toast support Next.js but render client-side only" ([React SDK](https://www.courier.com/docs/sdk-libraries/courier-react-web)).
- **Trigger from server:** `@trycourier/courier` 10.5.2: `client.send.message({ message: { to: { user_id }, template, data, routing: { method: "single", channels: ["inbox"] } } })` ([send to the inbox](https://www.courier.com/docs/in-app/send-to-the-inbox)). An `Idempotency-Key` header makes "Courier replay the original response for 25 hours" ([API overview](https://www.courier.com/docs/reference/api-overview)).
- **Client auth:** The backend calls `client.auth.issueToken({ scope: "user_id:<id> inbox:read:messages inbox:write:events", expires_in })`. This is a network call to `POST /auth/issue-token`. The client then calls `signIn({ userId, jwt })`. The docs say to "Read the user ID from your backend's own authenticated session, never from the request body" ([authenticate users](https://www.courier.com/docs/in-app/authenticate-users)).
- **Residency / self-host:** US, and EU (Ireland) datacenters that share no data. EU is "available on every paid plan: Business and Enterprise". EU uses `api.eu.courier.com` and `wss://realtime.eu.courier.io` ([Courier data residency](https://www.courier.com/docs/security/data-residency)). No self-hosting is documented.
- **Lock-in / export:** "Courier keeps inbox messages for 1 year, including archived ones" ([how the inbox behaves](https://www.courier.com/docs/in-app/how-the-inbox-behaves)). Messages API endpoints exist (get, history, archive) (llms-full API reference). Templates live in Courier.
- **Still to build:** A token route or loader, sends from actions, an In-App template in Courier, and a client-only wrapper.

## Other contenders considered

- **Liveblocks Notifications.** It is a real contender but wasn't given a full section, because notifications are one part of a multiplayer and collaboration platform.
  - "Any custom notification can be sent" ([Liveblocks notifications](https://liveblocks.io/docs/ready-made-features/notifications)).
  - Pricing: all plans include Notifications. Custom notifications are 200 free events on Free, then $0.005/event on Pro ($30/mo).
  - EU/US data residency is Enterprise-only ([Liveblocks pricing](https://liveblocks.io/pricing)).
  - Whether custom notifications need a Liveblocks "room" wasn't verified.
- **Pingram (formerly NotificationAPI).** `notificationapi.com/pricing` 301-redirects to `pingram.io/pricing`. That page lists email, SMS and voice budgets and doesn't mention an in-app inbox ([Pingram pricing](https://www.pingram.io/pricing)). Excluded because an inbox couldn't be confirmed.
- **Engagespot.** Its docs describe a React in-app inbox with headless libraries and real-time delivery ([Engagespot in-app inbox](https://docs.engagespot.co/docs/features/in-app-inbox/introduction/)). `engagespot.co/pricing` returned 404 on 2026-12-10. Excluded because pricing couldn't be verified.
- **Not evaluated:** Stream (Activity Feeds), OneSignal, Customer.io and Firebase weren't researched. No claim is made about them.

## UI packages per path

| Path | npm packages to add (version on 2026-12-10, licence) | Already in Cadence |
|---|---|---|
| Build in-house | None required. `npx shadcn add popover` / `dropdown-menu` / `badge` (Radix variant) generates files that use the installed `radix-ui`. Optional: `remix-utils` 10.0.1 (MIT) for SSE helpers. | `radix-ui ^1.4.3` (latest 1.8.4; peer `react ^16.8…^19`), `sonner ^2.0.3` (2.0.8 installed; peer `react ^18 \|\| ^19`), `lucide-react`, Tailwind 4, `drizzle-orm`, `better-sqlite3` |
| Knock | `@knocklabs/react` 0.15.1 (MIT). Pulls in `@knocklabs/client`, `@knocklabs/react-core`, `@telegraph/*`, `@radix-ui/react-dialog`, `@radix-ui/react-hover-card` and `lucide-react ^0.544.0`. Server: `@knocklabs/node` 1.43.0 (Apache-2.0). | — |
| Novu | `@novu/react` 3.21.1 (ISC). Pulls in `@novu/js` (`solid-js`, `@kobalte/core`, `socket.io-client`, `partysocket`, `tailwind-merge`). Server: `@novu/api` 3.21.0. `@novu/node` is deprecated. | — |
| MagicBell | `@magicbell/react` 1.14.0 (no licence field; no peers). Pulls in `magicbell-js`, `@floating-ui/dom` and `reconnecting-websocket`. Server: `magicbell-js` (project client) or plain `fetch`. | — |
| SuprSend | `@suprsend/react` 1.6.0 (MIT). Pulls in `@suprsend/react-core`, `@emotion/react` / `@emotion/styled`, `react-markdown` and `react-popper`. Server: `@suprsend/node-sdk` 1.15.1 (MIT). | — |
| Courier | `@trycourier/courier-react` 9.3.7 (MIT). Pulls in `@trycourier/courier-js` and `courier-ui-inbox` / `-toast` / `-preferences` (Web Components). Server: `@trycourier/courier` 10.5.2 (Apache-2.0). | — |

## Couldn't verify

- **Knock:**
  - The pricing page doesn't explicitly say in-app feed deliveries count as billable messages. It is only implied by the general definition.
  - Whether `@knocklabs/react` components render safely during React Router SSR. Docs only cover Next.js `"use client"`.
  - The plan gating of the warehouse-export extension.
  - The Node SDK option name for passing `Idempotency-Key`.
- **Novu:**
  - Whether the Idempotency-Key feature would be enabled for a new small account.
  - Whether "Remove Novu branding" on Pro covers the Inbox specifically. The pricing row is generic; the self-hosted table lists it under Inbox.
- **MagicBell:**
  - Hosting region or EU option.
  - Real-time transport for `@magicbell/react`. The WebSocket claim comes from the `magicbell-js` README and npm dependencies, not the React docs.
  - Whether broadcasts support idempotency.
  - The licence of `@magicbell/react`, which has no licence field on npm.
  - React 19 compatibility, since no peer range is declared.
  - SSR behaviour.
- **SuprSend:**
  - The default data-centre region for non-Enterprise workspaces.
  - The pricing page doesn't explicitly confirm in-app counts as a billable notification. It is implied by the channel definition.
- **Courier:** Whether Tailwind utility classes can style inside the shadow-DOM Web Components. Docs only describe theme objects and custom render components.
- **Liveblocks:** Whether custom notifications need a room.
- **Engagespot:** Pricing; the page returned 404.
- **Pingram:** Inbox availability.
- **Drizzle:** The current SQLite docs target `drizzle-orm@rc`. The `onConflictDoNothing` / `.returning()` / sync `.get()` behaviour wasn't re-checked against the 0.45.x docs. Cadence's existing code uses `.get()`.
- **React Router / `@react-router/serve`:** Whether Cadence's server streams `text/event-stream` responses without buffering wasn't tested.
- **No vendor-specific React Router SSR issues found:** GitHub searches for Knock or Novu plus React Router / Remix "window is not defined" found only generic React Router threads ([RR #12934](https://github.com/remix-run/react-router/issues/12934), [RR #13228](https://github.com/remix-run/react-router/issues/13228)).

## Sources

All accessed 2026-12-10.

**React Router, UI and database**
- React Router: [Actions](https://reactrouter.com/start/framework/actions) · [useFetcher](https://reactrouter.com/api/hooks/useFetcher) · [useRevalidator](https://reactrouter.com/api/hooks/useRevalidator) · [Revalidation Optimization](https://reactrouter.com/how-to/optimize-revalidation) · [Resource Routes](https://reactrouter.com/how-to/resource-routes) · [State Management](https://reactrouter.com/explanation/state-management) · [Client modules](https://reactrouter.com/api/framework-conventions/client-modules)
- MDN: [Using server-sent events](https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events/Using_server-sent_events)
- remix-utils: [docs](https://sergiodxa.github.io/remix-utils/)
- Radix: [Popover](https://www.radix-ui.com/primitives/docs/components/popover) · [DropdownMenu](https://www.radix-ui.com/primitives/docs/components/dropdown-menu)
- shadcn: [Popover](https://ui.shadcn.com/docs/components/popover)
- sonner: [toast](https://sonner.emilkowal.ski/toast) · [Toaster](https://sonner.emilkowal.ski/toaster)
- Drizzle: [SQLite get started](https://orm.drizzle.team/docs/sqlite/get-started-sqlite) · [SQLite insert](https://orm.drizzle.team/docs/sqlite/insert) · [SQLite indexes](https://orm.drizzle.team/docs/sqlite/indexes-constraints) · [SQLite transactions](https://orm.drizzle.team/docs/sqlite/transactions) · [bun:sqlite sync API](https://orm.drizzle.team/docs/sqlite/connect-bun-sqlite) · [llms-full.txt](https://orm.drizzle.team/llms-full.txt)

**Vendors**
- Knock: [pricing](https://knock.app/pricing) · [plans](https://docs.knock.app/manage-your-account/knock-plans) · [React feed](https://docs.knock.app/in-app-ui/react/feed) · [custom UI](https://docs.knock.app/in-app-ui/react/custom-notifications-ui) · [security & auth](https://docs.knock.app/in-app-ui/security-and-authentication) · [trigger API](https://docs.knock.app/send-notifications/triggering-workflows/api) · [API reference](https://docs.knock.app/reference) · [data residency](https://docs.knock.app/manage-your-account/data-residency) · [data retention](https://docs.knock.app/manage-your-account/data-retention) · [llms-full.txt](https://docs.knock.app/llms-full.txt)
- Novu: [pricing](https://novu.co/pricing) · [Inbox](https://docs.novu.co/platform/inbox) · [React SDK](https://docs.novu.co/platform/sdks/react) · [useNotifications](https://docs.novu.co/platform/sdks/react/hooks/use-notifications) · [styling](https://docs.novu.co/platform/inbox/configuration/styling) · [prepare for production (HMAC)](https://docs.novu.co/platform/inbox/prepare-for-production) · [idempotency](https://docs.novu.co/api-reference/idempotency) · [security / residency](https://docs.novu.co/platform/additional-resources/security) · [self-hosted vs cloud](https://docs.novu.co/community/self-hosted-and-novu-cloud) · [self-hosting overview](https://docs.novu.co/community/self-hosting-novu/overview) · [Next.js inbox examples](https://docs.novu.co/.mintlify/skills/inbox-integration/references/nextjs-inbox-examples) · [GitHub novuhq/novu](https://github.com/novuhq/novu) · [llms-full.txt](https://docs.novu.co/llms-full.txt)
- MagicBell: [pricing](https://www.magicbell.com/pricing) · [React library](https://www.magicbell.com/docs/libraries/magicbell-react) · [user JWT](https://www.magicbell.com/docs/api/authentication/user) · [project JWT](https://www.magicbell.com/docs/api/authentication/project) · [broadcast](https://www.magicbell.com/docs/primitive/broadcast) · [API reference](https://www.magicbell.com/docs/api/reference) · [security](https://www.magicbell.com/security) · [magicbell-js LICENSE](https://raw.githubusercontent.com/magicbell/magicbell-js/main/LICENSE)
- SuprSend: [pricing](https://www.suprsend.com/pricing) · [React in-app feed](https://docs.suprsend.com/docs/react-in-app-feed) · [React SDK](https://docs.suprsend.com/docs/react-sdk) · [headless feed](https://docs.suprsend.com/docs/react-sdk-headless-feed) · [client authentication](https://docs.suprsend.com/docs/client-authentication) · [idempotent requests](https://docs.suprsend.com/reference/idempotent-requests) · [workspaces](https://docs.suprsend.com/docs/workspaces) · [self-hosted intro](https://docs.suprsend.com/docs/self-hosted/introduction) · [llms-full.txt](https://docs.suprsend.com/llms-full.txt)
- Courier: [pricing](https://www.courier.com/pricing) · [billing](https://www.courier.com/docs/workspaces/billing) · [Inbox](https://www.courier.com/docs/in-app/inbox) · [React SDK](https://www.courier.com/docs/sdk-libraries/courier-react-web) · [authenticate users](https://www.courier.com/docs/in-app/authenticate-users) · [send to the inbox](https://www.courier.com/docs/in-app/send-to-the-inbox) · [how the inbox behaves](https://www.courier.com/docs/in-app/how-the-inbox-behaves) · [data residency](https://www.courier.com/docs/security/data-residency) · [API overview](https://www.courier.com/docs/reference/api-overview) · [llms-full.txt](https://www.courier.com/docs/llms-full.txt)
- Others: [Liveblocks notifications](https://liveblocks.io/docs/ready-made-features/notifications) · [Liveblocks pricing](https://liveblocks.io/pricing) · [Pingram pricing](https://www.pingram.io/pricing) · [Engagespot in-app inbox](https://docs.engagespot.co/docs/features/in-app-inbox/introduction/)

**npm registry**
- `npm view` (version, peerDependencies, peerDependenciesMeta, dependencies, deprecated, license) for: `@knocklabs/react`, `@knocklabs/react-core`, `@knocklabs/client`, `@knocklabs/node`, `@novu/react`, `@novu/js`, `@novu/api`, `@novu/node`, `@magicbell/react`, `@magicbell/magicbell-react`, `@magicbell/react-headless`, `magicbell-js`, `@suprsend/react`, `@suprsend/react-inbox`, `@suprsend/node-sdk`, `@trycourier/courier-react`, `@trycourier/react-inbox`, `@trycourier/courier`, `sonner`, `radix-ui`, `react-router`, `remix-utils`.
