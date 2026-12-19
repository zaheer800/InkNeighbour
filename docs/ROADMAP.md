# InkNeighbour roadmap

Written 2026-09-23 for autonomous runs (`run InkNeighbour: Do roadmap item N in docs/ROADMAP.md ...`).

## Context every run must know

- InkNeighbour connects home-printer Owners in apartment complexes with neighbour Customers for
  on-demand printing. Live at https://inkneighbour.zakapedia.in. Phase 1 MVP is in real use -- this
  roadmap closes gaps found in the actual code, it does not add Phase 2/3 features (WATI,
  Razorpay subscriptions, Stripe, Supabase Realtime, multi-language UI, Capacitor) without
  explicit instruction.
- Read first: `CLAUDE.md` (repo), `docs/order-alerts-design.md`, `supabase/migrations/README.md`,
  `supabase/functions/README.md`, and the VM's `~/projects/CLAUDE.md` (the autonomous build loop
  you must follow).
- The elder-friendly UI rules and core business rules in `CLAUDE.md` are hard constraints -- one
  owner per society, one-way job status flow, file auto-delete on `delivered`/`cancelled`,
  feedback immutability, 48px tap targets, no jargon. Never relax these for convenience.
- Live Supabase project: `xgjaagaqtzknvsinbklr` (account a). Pushing to `main` deploys
  `inkneighbour.zakapedia.in` via Vercel.
- Owner order alerts and the 15-minute SLA now run through a WhatsApp outbox
  (`025_notification_outbox.sql`, `docs/order-alerts-design.md`) that posts to a shared CRM app
  in the separate CRM repo (account b) -- not through WATI. Browser push (VAPID) is a second, older
  channel that owners are still prompted to enable but that currently does nothing (Wave 1).
- Tools on this VM: `npm run lint` (zero warnings enforced), `npm test -- --run` (289 tests as of
  2026-09-23), `npm run build` -- exactly what `.github/workflows/ci.yml` runs on every push/PR to
  main. There is no local Supabase/Deno test harness in this repo -- migrations and edge functions
  cannot be unit-tested locally, unlike some sibling repos on this VM.
- ContextForge (MCP `contextforge`) holds project history; check it for project `inkneighbour`
  before starting.

## Rules for every item

1. Do exactly one item per run. Keep it small enough to finish in about 15 minutes; if it will not
   fit, finish a coherent first slice, commit it, and say what is left.
2. **Frontend/JS changes:** `npm run lint`, `npm test -- --run`, and `npm run build` must all pass
   -- this is exactly what CI enforces. Do not introduce new lint warnings (0 is the baseline).
3. **Database changes:** add the next numbered migration in `supabase/migrations/` (continue from
   `025_...`; see `supabase/migrations/README.md` for the two-naming-scheme history -- never
   rename, merge or delete existing files). Prefer idempotent statements (`if not exists`,
   `create or replace`) matching the existing style. Inspect the live schema first with the
   read-only `supabase` MCP; apply with `supabase-write` only after reviewing the SQL; verify
   afterward with read-only SELECTs/advisors. Never rewrite or delete existing rows.
4. **Edge function changes:** there is no local test harness for these -- verify by deploying with
   `supabase-write` (`deploy_edge_function`, preserving each function's current `verify_jwt`) and
   checking function logs (`query_logs`) or a manual authenticated request. A clean `npm test`
   does not cover `supabase/functions/` -- do not treat it as verification for these.
5. Update `supabase/functions/README.md` and `supabase/migrations/README.md` whenever an item
   changes deployment or schedule state -- both are already known to go stale (`functions/README.md`
   is dated 2026-09-20 and is out of date the moment this roadmap is read).
6. Out of scope for every item: WATI/Twilio/Stripe/Razorpay activation, Supabase Realtime, a
   language switcher or completing `hi.json` (i18n scaffolding is intentionally inert until
   Phase 2 per README -- no switcher exists yet, so this is not user-facing today), new paid
   services or API keys, anything requiring the owner's action outside this repo (see Parked).
7. When finished, tick the item below (`[x]`, date, one-line result) and commit that with the work.

## Items

### Wave 1: make the order-alert system do what it claims

- [ ] **1. Establish ground truth on what's actually deployed and scheduled.**
  `supabase/functions/README.md` (2026-09-20) says `notify` and `check-sla` were "written but
  never deployed." `check-sla`'s own header says it's "called every minute by pg_cron," but
  `025_notification_outbox.sql` (landed 2026-09-21/22) leaves `cron.schedule('check-sla', ...)`
  as a trailing comment, never actually run in a migration. Since the whole SLA/reminder/outbox
  system depends on this, use the read-only `supabase` MCP (`list_edge_functions`, `query_logs`)
  to find out whether `check-sla` is deployed and whether a cron job exists, and update
  `supabase/functions/README.md` with the true state and today's date. Do not deploy or schedule
  anything in this item -- just find out and document it accurately; the finding decides what
  items 2 and 9 actually need to do.
- [ ] **2. If the cron isn't scheduled, add it as a migration, not a one-off dashboard action.**
  Once item 1 confirms `check-sla` is deployed but unscheduled, add
  `026_schedule_check_sla.sql` with the `cron.schedule(...)` call from migration 025's comment,
  using the `sla_secret` already read from Vault in `queue_new_order_alert()`. Apply via
  `supabase-write`, then verify with a read-only SELECT on `cron.job` and one `query_logs` check
  that a tick ran.
- [ ] **3. Stop the browser push notification from lying.** `supabase/functions/notify/index.ts`
  never sends a push -- it `console.log`s `"Would push to: ..."` and returns `{ sent: N }` as if
  it worked. Meanwhile `Dashboard/index.jsx:286` calls `setupOwnerPush()`, owners grant permission
  and get rows in `push_subscriptions`, and the README describes push as a live Phase 1 channel.
  Now that owner alerts run through the WhatsApp outbox (once items 1-2 confirm it's live), either
  (a) wire real VAPID signing in `notify/index.ts` so it actually fires, or (b) if WhatsApp is now
  the sole owner-alert channel, remove the push permission prompt from `Dashboard/index.jsx` and
  correct the README/CLAUDE.md claims. Prefer (b) unless there's a real reason to keep two
  channels -- it's the smaller, honest fix. Either way, an owner should never be asked to enable a
  channel that silently does nothing.
- [ ] **4. Add the missing outbox notification kinds.** `docs/order-alerts-design.md` designed
  `order_cancelled_owner`, `order_accepted_customer` and `order_ready_customer`, but
  `025_notification_outbox.sql`'s CHECK constraint only allows `order_new`, `order_reminder_10`,
  `order_reminder_5`, `order_cancelled_customer`. A customer who ticks "send my order updates on
  WhatsApp" currently never hears their order was accepted or is ready -- the opt-in promises more
  than the system delivers. Add a migration extending the CHECK constraint plus a trigger (or a
  `check-sla` tick addition) that queues these on the relevant `jobs.status` transitions. If new
  WhatsApp templates are needed, add them to the "What only the owner can do" list in
  `docs/order-alerts-design.md` rather than trying to get them approved yourself (see Parked).
- [ ] **5. Give the admin page visibility into notification failures.** The design doc promises
  failed outbox sends "stay `failed` and are visible in the admin page," but nothing reads
  `notification_outbox` anywhere in `src/pages/Admin*.jsx`. Add a read-only panel (existing
  `AdminJobs.jsx` or a new `/admin/notifications`) listing recent outbox rows -- kind, job, status,
  attempts, error -- filterable to `failed`. Read-only in this item; a manual "retry" action is a
  separate decision.

### Wave 2: small, verified gaps

- [ ] **6. Real UPI QR code.** `src/components/UPIQRCode.jsx` is named for a QR but only renders
  a deep-link button and a copyable UPI ID -- its own comment says "Full QR code generation
  requires a library... add in Phase 2 if needed." Confirm customers actually need to scan (vs.
  the deep link working fine on the phone already looking at the shop page); if yes, add a small
  dependency-free canvas QR renderer, keeping the copy fallback for scan failures.
- [ ] **7. Refresh the stale docs.** `README.md` lists only 3 migrations and 171 tests (actual:
  25 migration files, 289 tests) and does not mention `Dashboard/Availability.jsx`,
  `Dashboard/Feedback.jsx`, `AdminDirectory.jsx`, `AdminJobs.jsx`, print-shop `provider_type`, or
  the notification outbox; its route table and Phase Roadmap table are behind `App.jsx` and
  `supabase/migrations/`. Bring it current -- read the actual routes/migrations/test output before
  writing, do not guess. Pure docs, no lint/test/build risk.
- [ ] **8. Verify the "busy" and closed-shop states end to end.** CLAUDE.md and the README
  describe a "busy" screen at the active job limit and closed-shop messaging driven by
  `src/lib/availability.js`. Click through `ShopPage.jsx` and `Find.jsx` in the dev server for a
  shop that is paused, one outside its schedule, and one at its `active_job_limit`; fix anything
  that shows the wrong state or an ungated order form. Report findings even if nothing is broken --
  this is a verification item, not an assumed-broken one.

## Parked (needs the owner)

- WhatsApp templates (`owner_new_order`, `owner_order_reminder`, `customer_order_cancelled`,
  `customer_order_update`, and any added by item 4) need to be created and approved in Meta
  Business Manager -- category Utility, language en. Listed in `docs/order-alerts-design.md`.
- Registering InkNeighbour as an app in the CRM project (needs `CRM_ADMIN_TOKEN`, which lives
  outside this repo) and storing the returned key as `CRM_API_KEY` in InkNeighbour's Supabase
  function secrets. Without this, `check-sla`'s `drainOutbox()` has nowhere to send.
- Any Phase 2/3 decision (Razorpay subscriptions/commission, Stripe, WATI, multi-language UI,
  Capacitor app) -- explicitly out of scope per `CLAUDE.md` until asked for.


## Printer management (separate track, added 2026-11-16)

Spec: `docs/printer-management-spec.md`. PRD: `docs/PRD_V1.2-printer-management.md`.
Not part of the Wave 1/2 items above.

- [x] P1. Cloud foundation: migration 027, `printer-agent` function, My Printers page, fake agent.
- [x] P2. Windows agent read-only monitoring: built in `agent/` (.NET 10 Worker Service, WMI + SNMP). Windows-only paths still need a pilot check on a real PC and printer.
- [x] P2a. Read-only print queue count (migration 029, `queued_jobs` in telemetry, shown on My Printers).
- [x] P2b. The agent exe is its own installer (double-click guided pairing, `install` / `uninstall` / `pair` / `run` commands; no PowerShell scripts). Login-gated download via private bucket `agent-releases` and `agent-download` function; the zip is uploaded manually in the Supabase dashboard.
- [x] P2c. Removing a computer also deletes its printers (migration 030). Installed PWA opens on the dashboard when signed in.
- Decision (2026-11-16): the agent ships **unsigned** (code-signing cost is prohibitive for now). Windows SmartScreen will warn; the Add computer steps tell owners to click More info, then Run anyway.
- Pending: pilot shop (printer make/model, digital vs offset, Windows PC) not yet known, so the Windows paths (installer, service, WMI discovery, DPAPI, queue accuracy) remain untested on real hardware. CI now builds and tests the agent on Linux (`agent` job).
- Not built: remote management (pause, resume, cancel jobs). Needs a secure command channel and a separately reviewed design; overlaps P3.
- [ ] P3. Print execution (off by default, owner-triggered test job). Broken into slices below
  (added 2026-11-17, informed by reverse-engineering a competitor Windows print agent during
  software research -- see ContextForge zakapedia for the full writeup):
  - [ ] P3a. Local print dispatch: bundle SumatraPDF with the agent; silent-print via
    `-print-to <printer> -silent -print-settings "Nx,[monochrome|color],<extra>"`; on failure,
    retry once against the system default printer; if SumatraPDF itself is missing, fall back to
    the OS print-verb (`ShellExecute`) as a last resort. Printer enumeration (already built in P2
    via WMI) stays a separate layer from this dispatch step.
  - [ ] P3b. Approval gating -- fail-closed, remote-first. Cash-mode jobs needing confirmation
    hold server-side and notify the owner via the existing WhatsApp outbox; approve from the
    phone, not a desktop popup. If the owner can't be reached, the job stays held -- never
    print-anyway. (Deliberately the opposite of the competitor's fail-open default.)
  - [ ] P3c. Printer-role mapping: let the owner assign which discovered printer handles which
    job type (e.g. B&W vs Color) on the My Printers page, feeding into P3a's dispatch target. Add
    a manual test-print action to verify a mapping before relying on it.
  - [ ] P3d. Fallback visibility: when a job falls back to the default printer or the OS
    print-verb path, record that on the job row so it's visible in the dashboard instead of only
    in a local agent log.
  - [ ] P3e. Page selection: let a customer pick specific pages from a multi-page upload to
    print, instead of always printing every page.
- [ ] P4. Marketplace integration.
- [ ] P5. (Deferred) Bulk quote requests / bidding.

### Owner-facing feature backlog (from competitor analysis, 2026-11-17)

Not scheduled against P1-P5 above; ranked by value-for-effort. Pull an item into the numbered
list once prioritized for a run.

- [ ] Daily business summary (orders today, total earned, cash vs online split) on the owner
  dashboard.
- [ ] One-tap WhatsApp/PDF end-of-day report, built on the existing notification outbox.
- [ ] Supply status flag (owner marks low ink / no paper; shown to customers before they order).
- [ ] Shop Open/Closed toggle with a scheduled reopen time and a literal preview of what the
  customer sees when closed.
- [ ] QR code + downloadable poster for counter onboarding.
- [ ] Agent self-update mechanism, so shops don't need a manual reinstall walk-through.
- [ ] One-agent-per-shop device lock with a self-service "disconnect old computer" recovery
  message.
- Parked: document-photo perspective-crop (customer marks the 4 corners of a photographed paper
  document; app straightens/crops before printing). Real feature in the competitor product, but
  conflicts with the elder-friendly/minimal-interaction UI constraint and isn't a confirmed
  InkNeighbour use case (most customers likely upload files, not photos of paper) -- revisit only
  if usage data shows otherwise.

## Owner CRM (separate track, planned 2026-11-21, parked for next week)

Spec: `docs/owner-crm-spec.md`, adapted from the owner's uploaded CRM/Order Management/Delivery
PRD v1.1 after scoping it down to an owner-facing feature (not a platform ops/admin backoffice --
there is no Operations Staff role here). Schema audit already done; see the spec for why this
isn't a literal implementation of the uploaded PRD (identity-table collision with the Mobile app's
`customers`, the protected one-way `jobs.status` enum, the unrelated existing "CRM" repo used for
WhatsApp sending, and the lack of any owner-editable price path today).

- [ ] C1. Delivery & tracking: owner records hand-delivery / customer pickup / booked parcel
  service (Ola, Uber, Rapido, Porter, Shadowfax, or custom) per job; a booked-service tracking URL
  is shown to the customer on the existing `OrderConfirm.jsx` tracking page. New `job_deliveries`
  side table, 1:1 with `jobs`; does not touch `jobs.status`.
- [ ] C2. Customer book: a view over the owner's own `jobs` grouped by phone (order count, last
  order, lifetime value, rating) -- no new identity table. New "Customers" tab under "More."
- [ ] C3. Bulk orders: `jobs.is_bulk` flag plus an owner-initiated, note-required override of
  `total_amount` for negotiated bulk pricing (the default `pricing.js` formula still applies to
  every ordinary job).
- [ ] C4. Lead management: new `leads` table (name, phone, source, pipeline status, expected
  value, follow-up date), fully separate from `jobs`/`customers` since a lead hasn't ordered yet.
  Manual pipeline in v1; no auto-conversion.

Do C1 first -- it is the only slice with no open scoping questions and the clearest customer-facing
payoff. Each of C1-C4 may split further into migration/UI sub-items when picked up, per the
one-item-per-run rule above.
