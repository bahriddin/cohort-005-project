# Getting a new Notification onto an already-open page

Research for [#3](https://github.com/bahriddin/cohort-005-project/issues/3), part of the map [#1](https://github.com/bahriddin/cohort-005-project/issues/1). **Facts only.** The decision belongs to [#5](https://github.com/bahriddin/cohort-005-project/issues/5) ("Build or buy, and how do Notifications reach an open page?").

**The question.** Cadence runs as one Node process (`react-router-serve`) on one SQLite file (ADR 0006). If someone has a page open when a Notification is created for them, how can it reach their screen, and what does each way cost?

**Versions this applies to.** `react-router`, `@react-router/node`, `@react-router/serve` and `@react-router/dev` are all **8.3.0** (`package.json`). The live reactrouter.com docs are now **8.5.x**. Where the two disagree, the **8.3.0 docs shipped in `node_modules/react-router/docs/`** win and are cited as `rr-docs@8.3.0:<path>`. Local runtime: Node **v22.22.1**.

**Evidence tags.**
- **[doc]**: quoted from a primary doc or spec.
- **[src]**: read in the installed package source.
- **[ran]**: checked by running code (spike described in the appendix).
- **[inference]**: reasoned from the above, not checked.
- **[unverified]**: from a secondary or community source, or not confirmed.

---

## Summary table

| | 1. Revalidate on navigation only | 2. Polling (`useRevalidator` on a timer, or `fetcher.load` on a small resource route) | 3. Server-Sent Events from a resource route | 4. WebSockets |
|---|---|---|---|---|
| **How it works in RR 8.3** | Built in. In framework mode with SSR, every matched route loader re-runs after every navigation and form submission, so a badge loaded by `layout.app.tsx` refreshes on each click. [doc] | `useRevalidator().revalidate()` re-runs the loaders on the page. `fetcher.load(url)` calls one route's loader. [doc] | A loader with no default export returns `new Response(stream, {"Content-Type": "text/event-stream"})`. The browser reads it with `EventSource`. [doc] [ran] | Not possible inside a route module. You need your own server entry (`@react-router/express` plus `ws` or similar) that handles the HTTP `upgrade` event. [doc] [src] |
| **Delay before the person sees it** | Until their next navigation or submission. Never, if they sit on one page. | Up to one polling interval. Browsers throttle timers in hidden tabs (Chrome: about once a minute after 5 minutes hidden). [doc] | About the time of the write. Measured at under 5 ms on localhost. [ran] | About the time of the write. [inference] |
| **Server needs** | Nothing new. | Nothing new. Each poll is an ordinary request. | One long-lived response per open tab, plus an in-process event bus (e.g. a Node `EventEmitter` in a `.server.ts` module) that actions emit to. Works with `react-router-serve` as it is today. [ran] | Swap `react-router-serve` for a custom Express server, add a WebSocket library, and keep a connection registry and an in-process bus. [doc] |
| **Proxies and hosting** | No issues. | No issues. | Proxies must not buffer the response and must not time out an idle stream. nginx buffers by default and closes after 60 s of silence (`X-Accel-Buffering: no` plus a heartbeat comment fix both). Over HTTP/1.1 the browser allows 6 connections per domain across all tabs. [doc] | The proxy must forward `Upgrade`/`Connection` explicitly (nginx). Same 60 s idle rule, solved with ping frames. Connections drop on every deploy or restart. [doc] |
| **Load at small scale** | No extra load. | `tabs ÷ interval` requests per second. Each poll re-runs the loaders on the page, and `layout.app` runs several synchronous SQLite queries. Lighter with `fetcher.load` on a small route. [inference] | One open socket per tab and near-zero CPU while idle. Work happens only when an event fires. [inference] | Same as SSE, plus frame overhead. [inference] |
| **Testing** | Already covered by existing patterns. | A loader is a plain function you can unit test. Timer logic needs fake timers. | The loader can be called directly with a `Request` and its stream read. Disconnects can be tested with an `AbortController`. The bus can be tested in isolation. The spike did all of this with `fetch` outside a browser. [ran] | Needs a real server and a WS client in tests. Also changes how `dev`/`start` run. [inference] |
| **Hosted services (#2)** | – | – | – | Knock and Novu both push to their in-app feeds over **WebSockets**, from their own servers, through their SDK. [doc] |

---

## 1. Revalidating loaders on navigation only

- **Framework mode with SSR revalidates every loader on every navigation.** "In framework mode with SSR, route loaders are automatically revalidated after all navigations and form submissions (this is different from Data Mode)." [doc: `rr-docs@8.3.0:start/framework/route-module.md` §shouldRevalidate; the same wording appears on [reactrouter.com 8.5](https://reactrouter.com/start/framework/route-module)]
  - `react-router.config.ts` sets `ssr: true`, so this applies to Cadence. [src]
  - So an unread count loaded in `app/routes/layout.app.tsx` would refresh on every in-app link click and every `<Form>`/fetcher submission, with no new code. [inference]
- **A route can opt out** by exporting `shouldRevalidate`. Opting out a child does not stop its parents from revalidating. [doc: [reactrouter.com route-module](https://reactrouter.com/start/framework/route-module)]
- **There is no time-based or focus-based revalidation by default.** The `useRevalidator` docs call window focus and polling "reasons outside of normal data mutations", meaning things you must wire up yourself. [doc: [useRevalidator](https://reactrouter.com/api/hooks/useRevalidator)]
- **Cost:** nothing new on the server. The person sees a new Notification only after they next navigate or submit.

## 2. Periodic polling

### 2a. `useRevalidator` on an interval

- "Revalidate the data on the page for reasons outside of normal data mutations like Window focus or polling on an interval." It returns `{ revalidate(): Promise<void>, state }`, where `RevalidationState = "idle" | "loading"`. [doc: [useRevalidator](https://reactrouter.com/api/hooks/useRevalidator); [src] `node_modules/react-router/dist/production/index-react-server.d.ts`]
  - It is exported by the installed 8.3.0. [src]
  - The docs show only a focus example, not an interval one. [doc]
- **It re-runs the loaders for the whole page**, not just one. In framework mode a revalidation makes a single `.data` request, and the server runs the matched route loaders. [doc: `rr-docs@8.3.0:upgrading/v7.md` describes the `.data` URLs; that this is all matched loaders is [inference] from the shouldRevalidate wording]
  - For Cadence that means `layout.app.tsx`'s loader on every tick. It runs `getAllUsers()`, `getRecentlyProgressedCourses()` and several per-course progress queries, all synchronous `better-sqlite3` calls, plus the child route's loader. [src: `app/routes/layout.app.tsx`]

### 2b. `fetcher.load` on a small resource route

- A **resource route** is "a route [whose] module exports a loader or action but does not export a default component". It can return a `Response` or `data()`. [doc: [resource-routes](https://reactrouter.com/how-to/resource-routes)]
- "`fetcher.load` calls also revalidate, but because they load a specific URL, they don't have to worry about route param or URL search param revalidations. `fetcher.load`'s only revalidate by default after action submissions and explicit revalidation requests via `useRevalidator`." [doc: `rr-docs@8.3.0:how-to/optimize-revalidation.md`]
  - So polling a tiny `/api/notifications/unread-count` with `fetcher.load` on a timer runs one cheap loader per tick, not the whole page. [inference]

### Facts that apply to all polling

- **Background tabs throttle timers.** "Chrome … Intensive throttling … Page has been invisible for more than 5 minutes … Timers in this state are checked once per minute." Firefox desktop enforces at least 1 s, and Firefox for Android at least 15 minutes. [doc: [MDN setTimeout §Timeouts in inactive tabs](https://developer.mozilla.org/en-US/docs/Web/API/Window/setTimeout)]
- **Load:** requests per second ≈ open tabs ÷ interval in seconds.
  - Example: 100 open tabs polling every 30 s gives about 3.3 req/s. [inference, arithmetic]
  - Not measured against Cadence. How long `layout.app`'s loader takes on real data was **not measured**.
- **Proxies:** ordinary short requests, so none of the long-lived connection issues below apply. [inference]

## 3. Server-Sent Events from a React Router resource route

### How it works

- **Wire format:** the response must be `text/event-stream`. "Messages in the event stream are separated by a pair of newline characters. A colon as the first character of a line is in essence a comment, and is ignored." Fields are `event`, `data`, `id` and `retry`. [doc: [MDN Using SSE](https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events/Using_server-sent_events)]
- **Reconnects are automatic.** The browser reconnects by itself and sends `Last-Event-ID` (the last `id:` it saw), so the server can replay anything missed. [doc: [WHATWG HTML §9.2](https://html.spec.whatwg.org/multipage/server-sent-events.html)]
  - A non-200 status or wrong `Content-Type` "fail[s] the connection", and the browser then "does not attempt to reconnect". A 204 is the documented way to tell a client to stop. [doc: WHATWG]
- **Cookies:** a same-origin `EventSource` uses the "Anonymous" CORS state by default, and `withCredentials: true` makes it "include". [doc: WHATWG]
  - That Anonymous means same-origin cookies **are** sent (so the existing session cookie identifies the person) comes from the Fetch spec's credentials-mode mapping. [inference, not re-quoted]
  - The person is fixed when the stream opens. If the DevUI switches user, the open stream keeps serving the old person until it reconnects. [inference]
- **React Router docs don't cover SSE.** The resource-routes docs don't mention SSE or streaming bodies. React Router's own streaming (`<Await>`/Suspense) is for one-off deferred loader data: promises are rejected after `streamTimeout` (default 4950 ms). It is not an ongoing channel. [doc: [resource-routes](https://reactrouter.com/how-to/resource-routes), [suspense](https://reactrouter.com/how-to/suspense)]

### What the installed server stack does with an event stream (read in source)

- **`@react-router/express` 8.3.0** (`node_modules/@react-router/express/dist/index.js`) [src]:
  - If the response `Content-Type` matches `text/event-stream`, it calls `res.flushHeaders()`.
  - It aborts the loader's `request.signal` when the socket closes: `res.on("close", () => controller?.abort())`.
- **`@react-router/node` `writeReadableStreamToWritable`** calls `writable.flush()` after **every chunk** when one exists. [src]
  - `compression`'s `res.flush()` is such a method.
- **`react-router-serve` 8.3.0** (`node_modules/@react-router/serve/dist/cli.js`) is Express 5 with `compression()`, `express.static` and `morgan`, listening on plain `http` (HTTP/1.1). [src]
  - `compression` treats `text/event-stream` as compressible (`compressible` regex `^text\/`; `mime-db` 1.54 has no entry for it). [src]
  - It skips compression for `Cache-Control: no-transform`. [src: `node_modules/compression/index.js`]
- **Result [ran]:** through the real `react-router-serve` build, an SSE resource route was served `Content-Encoding: br`, and each event still arrived immediately (because of the per-chunk flush).
  - Two tabs each got a POSTed event within about 3 ms.
  - Aborting the client fired `request.signal`, and the listener count went back to 0.
  - It also works under `react-router dev`. The first request after start was delayed about 2.6 s while Vite compiled the route.
- **Gotcha [ran]:** importing `node:events` at the top of a *route module* breaks `react-router build`: `"EventEmitter" is not exported by "__vite-browser-external"`.
  - The bus has to live in a `*.server.ts` module.
  - `app/db/index.ts` already documents the same client-bundle leak problem.

### What the server needs

- **An in-process bus.** Actions that create a Notification (comment posted, Refund Request status changed) emit an event, and each open SSE stream filters for its own person. [inference]
  - This only works because there is **one process** (ADR 0006: "the app cannot run on more than one machine against the same data").
  - Writes made by another process are not seen. `npm run db:seed` runs as its own `tsx` process. [src: `package.json`]
  - A SQLite `update_hook` is registered per connection. Its docs don't say it fires for other connections' writes. [doc: [sqlite update_hook](https://www.sqlite.org/c3ref/update_hook.html); cross-connection behaviour **unverified**]
- **Keeping the bus across module reloads.** When `react-router-serve` runs with `NODE_ENV=development`, it purges the require cache on every request: "module-scope values reset". In production "the server boots up, and that's the end of it." [doc: [react-router-serve](https://reactrouter.com/api/other-api/serve)]
  - Cadence's `npm run dev` uses `react-router dev` (Vite), not `react-router-serve`. `npm start` runs `react-router-serve` in production mode. [src: `package.json`]
  - The spike kept the bus on `globalThis` to survive reloads.
  - Whether a plain module-scope emitter splits in two under Vite HMR was **not tested**.
- **Node's own timeouts don't cut a long response.**
  - `server.timeout` defaults to `0` (no timeout).
  - `requestTimeout` (300 s) covers "receiving the entire request from the client", not sending the response.
  - `keepAliveTimeout` (5 s) starts "after it has finished writing the last response". [doc: [Node http](https://nodejs.org/api/http.html), v26 docs; these defaults date from v13/v18]

### Proxies and hosting

- **Connections per browser:** "When **not used over HTTP/2**, SSE suffers from a limitation to the maximum number of open connections … per browser … (6) … per browser + domain." Over HTTP/2 the limit is negotiated (default 100). [doc: MDN]
  - `react-router-serve` speaks HTTP/1.1 only, so served directly, 6 SSE tabs would use every connection the browser allows to that domain. [src + inference]
  - An HTTP/2-terminating proxy in front (Cloudflare, nginx `http2`, most PaaS edges) removes this on the browser side. [inference]
  - The WHATWG spec suggests a SharedWorker to share one stream across tabs. [doc]
- **nginx (and similar proxies):**
  - `proxy_buffering on` by default, which can be turned off per response with header `X-Accel-Buffering: no`.
  - `proxy_read_timeout 60s` "between two successive read operations", so a heartbeat comment every under 60 s keeps the stream alive.
  - [doc: [ngx_http_proxy_module](https://nginx.org/en/docs/http/ngx_http_proxy_module.html)]
  - The WHATWG spec: "Legacy proxy servers are known to … drop HTTP connections after a short timeout", and it suggests a comment line about every 15 s. [doc]
- **Cloudflare (if in front):** Proxy Read Timeout 125 s (HTTP 524), and HTTP/1.1 and HTTP/2 client idle 400 s. The page doesn't mention SSE. [doc: [Cloudflare connection limits](https://developers.cloudflare.com/fundamentals/reference/connection-limits/)]
  - Whether the read timeout resets on each streamed byte is **unverified**.
- **Fly.io / Render:**
  - Render's WebSocket docs say there's no maximum duration, and connections end when an instance is replaced (deploys, maintenance). Render's docs don't cover SSE limits. [doc: [Render WebSockets](https://render.com/docs/websocket)]
  - Fly.io: community and staff posts describe a 60 s idle cut on proxied connections, and a newer article says idle WebSockets aren't closed. **Unverified / conflicting.**
  - **Cadence has no chosen host in the repo**, so which of these applies is open.
- **Every deploy or restart drops every stream**, and `EventSource` reconnects on its own. [doc + inference]

### Load at small scale

- Each open tab holds one socket and a few closures. An idle stream costs only the heartbeat write (e.g. every 15–30 s). [inference]
- Fan-out is one in-memory loop per event, so nothing is polled. [inference]
- Not load-tested beyond 2 clients.

## 4. WebSockets

- **What they are:** "a two-way interactive communication session between the user's browser and a server." [doc: [MDN WebSockets API](https://developer.mozilla.org/en-US/docs/Web/API/WebSockets_API); protocol RFC 6455]
  - "The `WebSocket` interface doesn't support backpressure."
  - "If a page has an open WebSocket connection, the browser may not add it to the bfcache." [doc: MDN]
- **Node:** an HTTP upgrade is only accepted if something listens for the server's `upgrade` event. "By default all HTTP upgrade requests are ignored … unless you listen to this event." [doc: [Node http 'upgrade'](https://nodejs.org/api/http.html)]
- **`react-router-serve` gives you no way to attach one.**
  - The `server` returned by `app.listen` is a local variable in `run()`, and nothing is exported. [src]
  - The docs: "By design, we do not provide options to customize the React Router App Server … If you find you want to customize it, you can migrate to the `@react-router/express` adapter." [doc: [react-router-serve](https://reactrouter.com/api/other-api/serve)]
- **Migrating** (per [adapter docs, 8.3.1](https://reactrouter.com/8.3.1/api/other-api/adapter.md)):
  - Uninstall `@react-router/serve`.
  - Add `server/app.ts` and `server.js` (the [node-custom-server template](https://github.com/remix-run/react-router-templates/blob/main/node-custom-server/server.js)).
  - Change `vite.config.ts` so the SSR build's input is `./server/app.ts`.
  - Change `dev`/`start` to `node server.js`.
  - Then attach a WebSocket server (e.g. `ws`) to the `http.Server`. [doc; the `ws` wiring itself is [inference], no official React Router WebSocket guide was found]
- **Proxies:** "hop-by-hop headers including 'Upgrade' and 'Connection' are not passed from a client to proxied server", so nginx needs `proxy_set_header Upgrade $http_upgrade; proxy_set_header Connection "upgrade";`. [doc: [nginx WebSocket proxying](https://nginx.org/en/docs/http/websocket.html)]
  - "By default, the connection will be closed if the proxied server does not transmit any data within 60 seconds." Fix with `proxy_read_timeout` or ping frames. [doc]
  - Render: no maximum duration, connections close on instance replacement, and both sides should exchange ping/pong and reconnect with backoff. [doc: [Render](https://render.com/docs/websocket)]
- **Compared with SSE (facts, not a verdict):**
  - The browser does not reconnect a WebSocket on its own, so app code (or a library) has to. [inference from the MDN API surface; not quoted]
  - It goes server→client *and* client→server. Cadence's Notifications only need server→client: marking read can be an ordinary action. [inference]

## Hosted services (from the build-or-buy ticket #2)

Ticket #2 was still open when this was written, so these are only the delivery facts for the two most-documented vendors:

- **Knock:** "provides a websocket connection to your application … Knock automatically pushes these updates to your application through the websocket connection." It also offers auto-disconnect for inactive tabs. [doc: [Knock socket behavior](https://docs.knock.app/in-app-ui/feeds/socket-behavior)]
  - That it uses Phoenix Channels comes from a third-party AsyncAPI spec. **Unverified.**
- **Novu:** "The `useNotifications` and `useCounts` hooks automatically listen for real-time events", with "the websocket event `notifications.notification_received`". [doc: [Novu headless Inbox](https://docs.novu.co/platform/inbox/react/headless)]
  - That it uses Socket.IO at `wss://ws.novu.co` comes from a third-party mirror. **Unverified.**
- **MagicBell:** the transport is not stated in its docs or in the `react-headless` source read. **Unverified.**
- **What this means for hosting (inference):** with a hosted service the long-lived connection is between the browser and the vendor. Cadence's server only calls the vendor's API to create a Notification, so none of the proxy, connection-limit or custom-server facts above apply to Cadence's own process.

## Testing notes

- **Today's tests are lib-level:** Vitest with `createTestDb()` (an in-memory SQLite with migrations applied) in `app/test/setup.ts`. No route or component tests were found: no `createRoutesStub` usage, and no DOM environment is configured in `vitest.config.ts`. [src]
- **Navigation-only and polling:** loaders are plain async functions, so they can be tested the same way.
  - The polling hook itself would need a DOM environment and fake timers. [inference]
- **SSE:** an SSE loader can be called directly with `new Request(url, { signal })`. You can read `response.body`, emit on the bus, assert on the chunks, then `abort()` and assert the listener count drops. [ran: the spike client did exactly this over HTTP]
- **WebSockets:** need a running `http.Server` with the WS server attached, and a WS client in the test. [inference]

## Not verified

- How long `layout.app.tsx`'s loader takes on real data, so the real cost of `useRevalidator` polling.
- Whether a module-scope `EventEmitter` (without `globalThis`) splits into two under `react-router dev` HMR.
- Whether Cloudflare's 125 s Proxy Read Timeout resets on each streamed byte. Fly.io's current idle-timeout rules.
- Whether SQLite's `update_hook` fires for writes from other connections or processes.
- MagicBell's transport, and the Knock/Novu protocol details beyond "WebSocket".
- The live reactrouter.com docs are 8.5.x. Statements were checked against the 8.3.0 docs in `node_modules` where both exist, but the `useRevalidator`, resource-routes and suspense pages were read at 8.5.x.

## Appendix: the spike (not committed)

A throwaway resource route checked option 3 end to end, against both `react-router build` + `react-router-serve` and `react-router dev`. Then it was deleted.

```ts
// app/lib/spike-bus.server.ts
import { EventEmitter } from "node:events";
const g = globalThis as unknown as { __spikeBus?: EventEmitter };
export const bus = (g.__spikeBus ??= new EventEmitter());

// app/routes/spike.sse.ts  (route("spike/sse", ...), no default export)
export async function loader({ request }: Route.LoaderArgs) {
  const enc = new TextEncoder();
  let cleanup = () => {};
  const body = new ReadableStream({
    start(c) {
      const on = (m: string) => c.enqueue(enc.encode(`data: ${m}\n\n`));
      bus.on("notification", on);
      const ping = setInterval(() => c.enqueue(enc.encode(`: ping\n\n`)), 15000);
      on("hello");
      cleanup = () => { clearInterval(ping); bus.off("notification", on); };
      request.signal.addEventListener("abort", () => { cleanup(); c.close(); });
    },
    cancel() { cleanup(); },
  });
  return new Response(body, {
    headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-cache" },
  });
}
export async function action({ request }: Route.ActionArgs) {
  bus.emit("notification", await request.text());
  return new Response(`listeners=${bus.listenerCount("notification")}\n`);
}
```

Output under `react-router-serve` (two `fetch` clients with `accept-encoding: gzip, br`, a POST at 1 s, abort at 2 s):

```
166ms A status 200 type text/event-stream; charset=utf-8 enc br
177ms A "data: hello\n\n"
1095ms A "data: new-notification-1\n\n"
1095ms B "data: new-notification-1\n\n"
1092ms POST 200 listeners=2
2101ms A ended: AbortError
2610ms POST after abort 200 listeners=0
```
