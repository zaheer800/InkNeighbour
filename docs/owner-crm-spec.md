# Owner CRM: build spec (parked 2026-11-21, resume next week)

Source: shop-owner's uploaded `InkNeighbour CRM Order Management & Delivery PRD v1.1`, re-scoped
after discussion — this is a CRM **for shop owners inside their own dashboard**, not a
platform-wide ops/admin backoffice. There is no Operations Staff role and no centralized order
assignment in this track; every table and screen below is scoped to one `owner_id`, using the RLS
pattern already in place for `jobs`/`availability_schedules`/`service_menu`.

## Goal

Give an owner, inside `/dashboard`, three things they don't have today: who their regular
customers are, where a parcel-service delivery actually is, and a place to track bulk-order leads
before they become a job.

## Schema audit (done 2026-11-21) — why this isn't a straight implementation of the uploaded PRD

- **`customers` already exists** (migration 024) but is the Mobile app's OTP-auth identity table
  (`user_id UUID NOT NULL UNIQUE REFERENCES auth.users`). It cannot be reused for a guest customer
  book without breaking that constraint. Resolution: no new identity table at all — "my customers"
  is a read-only view over the owner's own `jobs`, grouped by `customer_phone`. This sidesteps the
  identity-merge problem the original PRD worried about in its §14 risk table.
- **`jobs.status` is a hard, documented, one-way constraint** (`submitted → accepted → printing →
  delivered → cancelled → feedback_pending → feedback_done`), wired to the file-auto-delete rule
  and the SLA cron. Delivery-method detail (local / pickup / booked service) must not become new
  job statuses. Resolution: a separate `job_deliveries` side table, 1:1 with `jobs`, orthogonal to
  `jobs.status`.
- **A different "CRM" already exists** — a separate repo/Supabase project (account b,
  `khjfvrkkblfcsyiwnoow`) that InkNeighbour's notification outbox already calls (`crm-send`) to
  deliver WhatsApp messages. Unrelated to this track; naming in code/migrations should avoid
  `crm_*` prefixes to not imply a link to that system.
- **No owner-editable price path exists today.** `jobs.total_amount` is set once at order
  creation from `src/lib/pricing.js` and never touched again (checked `Dashboard/*.jsx`,
  `Earnings.jsx`, `OrderConfirm.jsx`). Bulk-order pricing override is net-new, not a relaxation of
  an existing control.
- **`src/pages/OrderConfirm.jsx`** (`/:slug/confirm/:jobId`) is the only customer-facing tracking
  surface today — it already has a step indicator keyed off `job.status` and conditionally shows
  `delivery_pin`. The delivery tracking URL belongs on this page, not a new route.

## Slices

### C1 — Delivery & tracking (do first — the one with real customer-facing payoff)

Owner picks how an order is going out: hand-delivered by them, customer pickup, or a booked
parcel service (Ola, Uber, Rapido, Porter, Shadowfax, or a custom one they type in) — and if it's
a service, the customer needs the tracking link.

- New table `job_deliveries` (1:1 with `jobs`): `job_id`, `method`
  (`local`/`pickup`/`service`), `service_name` (preset chips + free text for "Custom"),
  `tracking_url` (HTTPS-only, validated server-side), `booked_at`, `delivered_at`, `notes`.
  RLS: owner manages rows for their own jobs only, matching the `jobs` policy shape.
- No DB-backed courier directory — the preset list is a hardcoded UI chip set (same pattern as
  the existing service-menu quick-add chips), since this is one owner's shorthand, not a
  platform-managed vendor list.
- Owner sets method/service/tracking URL from the job card in the dashboard.
- `OrderConfirm.jsx` shows the tracking link to the customer the same way it already
  conditionally renders `delivery_pin`.
- Does not touch `jobs.status` — this is detail that fills in before a job reaches `delivered`.

### C2 — Customer book (regulars)

- Postgres view over `jobs`, scoped by `owner_id`, grouped by `customer_phone`: order count,
  last order date, lifetime value (sum `total_amount` where `status = 'delivered'`), their
  feedback rating if any. Zero new tables.
- New "Customers" tab in the owner dashboard, under the existing "More" overflow (matches the
  4-tab + overflow nav from #25).

### C3 — Bulk orders

- Add `jobs.is_bulk BOOLEAN DEFAULT false` and allow the owner to override `total_amount` on a
  job, requiring a short note when they do (e.g. "negotiated bulk rate, 500 pages"). Keep
  `pricing.js`'s formula as the default for every ordinary job — this is an explicit opt-in
  override, not a new pricing engine.
- Filterable in the Jobs list and in the C2 customer view ("bulk orders" filter).

### C4 — Lead management

- New table `leads`: `id`, `owner_id`, `name`, `phone`, `source` (nullable text), `status`
  (`new`/`contacted`/`quoted`/`won`/`lost`), `expected_value` (nullable, paise), `notes`,
  `follow_up_at` (nullable), `created_at`, `updated_at`. RLS: owner manages own rows only.
- Fully separate from `jobs`/`customers` — a lead hasn't ordered yet. No auto-linking to a real
  order in v1; the owner manually marks a lead `won` once it converts. Auto-detection by matching
  phone numbers is a possible v2, not required here.
- New "Leads" tab under "More" — simple list, add/edit, manual pipeline status.

## Out of scope for this track

Platform-wide ops/admin CRM (Operations Staff role, central order assignment across owners) —
the uploaded PRD's admin-facing modules don't apply once this is owner-scoped. Customer login/
account tie-in (still parked per the original PRD). AI features. Automated courier API/webhooks/
live GPS tracking — owners enter the tracking URL manually, same as the original PRD's explicit
exclusion, just owner-scoped instead of admin-scoped. Cross-owner bulk-quote/RFQ bidding — that's
a different, already-deferred item in the printer-management roadmap (P5), not this.

## Stack

Existing only: React 18, Vite, Tailwind, Supabase (Postgres RLS, Edge Functions where needed for
the tracking-URL validation). No new dependencies anticipated for C1–C4.

## Sequencing note

Each slice (C1–C4) is itself roadmap-item-sized like the printer-management P1/P2 track, and may
split further when picked up (e.g. C1 into a migration+table item and a separate dashboard-UI
item) to fit the "one item, ~15 minutes" rule in `docs/ROADMAP.md`.
