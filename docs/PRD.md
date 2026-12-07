# PRD: Echo Admin (Internal Super-Admin & Operations Console)

**Product:** Echo Admin  
**Feature:** Hyperscale internal staff control plane (`100k+ orgs`, `2.8M+ users`) for cross-org RBAC & recovery, plans & expiring credit lots, Change Request approvals, billing/margin tracking, data retention & legal holds, timed support sessions (`billing_exempt`), immutable audit log, and Phase 2 PostHog flags/analytics  
**Status:** Active Spec · 4 Dec 2026  
**Live Prototype:** https://theruka7.github.io/echo_admin_prototype/  
**Repository:** https://github.com/TheRuKa7/echo_admin_prototype  
**Full Engineering Context:** [ECHO_ADMIN_FULL_CONTEXT.md](./ECHO_ADMIN_FULL_CONTEXT.md)

**Scope note:** Echo Admin is a **separate frontend application** sharing **Echo's core backend, database, wallet ledger, RBAC engine, and calling runtime** (`same platform, separate app`). Customer workspaces (`https://theruka7.github.io/echo_prototype/`) remain strictly isolated per org; Cognilix staff manage tenants, billing, compliance, and troubleshooting from Echo Admin and enter customer workspaces strictly via time-boxed, audited **Support Sessions**.

---

## 1. Problem

As Echo scales from internal Moglix workflows to external enterprise customers (starting with PI Industries packaging procurement) and prepares for **100,000+ organizations and millions of end-user memberships**, internal Cognilix staff (`Super Admin`, `Admin`, `Account Manager`, `Developer`) face five operational bottlenecks:

1. **Co-located admin logic inside customer bundles:** `platform_admin` checks and internal telemetry inside the customer Angular app expand customer attack surface and couple staff ops cadence to customer releases.
2. **Broken discoverability at multi-million scale:** Flat dropdowns, offset-only tables, and single-org views break past ~100 orgs. Operators need sub-5ms structured search (`tier:`, `mfa:`, `domain:`, `role:`), Pinned/Recent workspaces, Saved Views, non-destructive Slide-over Peek Drawers, and Safe Bulk Operations.
3. **Uncontrolled plan, tenure & credit mutations:** Org suspensions, tenure extensions, plan assignments, and role edits need mandatory audit reasons and structured Change Requests (where non-Super-Admins queue changes with field-level diffs for Super Admin sign-off).
4. **Staff/debug calls risk burning customer balances:** Without deterministic `billing_exempt` tagging tied to staff identity, internal orgs, and active support sessions, QA test calls and agent tuning deduct customer paid minutes or skew campaign reporting.
5. **No per-org artifact expiration or Legal Hold:** Compliance teams need per-artifact TTLs (audio recordings, transcripts, uploaded sheets, exports, call outputs), immutable Legal Hold locks, dry-run purge counts, and scheduled purge logs.

---

## 2. Solution

### Architectural Decision: Same Platform, Separate App

| Dimension | Decision | Rationale |
| :--- | :--- | :--- |
| **Frontend Application** | **Separate App (`Echo Admin`)** at its own origin/repo (`echo_admin_prototype`) | Eliminates admin routes & JS from customer bundles; enforces `@cognilix.ai` Google SSO + 6-digit TOTP MFA; uses Echo's own emerald/Geist design system (`#047857` / `#34d399`) with a clean `STAFF` topbar badge and `MVP` / `Full` release toggle. |
| **Backend & Database** | **Same Echo Platform** exposing `/api/admin/*` routes | Single source of truth for orgs, users, plans, minute lots, retention policies, agents, and call records—preventing ledger sync drift. Backed by PostgreSQL keyset cursors (`cur_XXXX`), trigram/OpenSearch indexes, and monthly partitioned audit tables. |
| **Agent Building & Call Debugging** | **Audited Support Sessions** launching Customer Echo | Reuses Echo's full Agent Canvas, Input Enrichment, Converters, and Call Page via `"Log in to customer portal ↗"`. Staff start a time-boxed session (`15/30/60m`, reason required), see a persistent amber banner, create draft agents, and run exempt test calls (`0` customer min). |

### Fixed Decisions (Ratified 3–4 Dec 2026)

1. **No standing cross-org access for support/engineering:** Staff enter a customer workspace **only** via a timed Support Session (mandatory reason, automatic expiry timer, optional admin notification, persistent banner, full audit trail).
2. **Exempt usage (`billing_exempt`) is server-derived only:** Never a customer toggle. Triggered strictly when `org.type === 'internal'`, actor is an authenticated staff user in Console/Playground, or an active `support_session_id` is attached. Deducts `0` customer wallet minutes while still recording actual Cognilix vendor cost (`INR`).
3. **Change Request & Final Sign-Off Governance:** Super Admins apply operational mutations immediately (`and permitted staff apply directly when running in MVP mode where #/approvals is hidden`). In **Full** release mode, `Admin`, `Account Manager`, and `Developer` mutations (`org_status`, `org_settings`, `org_access`, `org_addons`, `bulk_org_access`, `plan_assign`, `plan_save`, `user_role`, `user_status`, `user_add`, `user_remove`) queue as Change Requests in `#/approvals` with before/after diffs.
4. **Immutable audit trail + PII masking:** Append-only logging across all mutations plus explicit `pii_viewed` tagging; `Developer` staff role automatically masks customer emails/phones (`maskEmail()`).
5. **Strict Dual Release Boundary (`MVP` vs `Full`):** Super Admins can toggle between **MVP** ("just enough to onboard a customer and manage basic orgs, users, plans, and staff") and **Full** (ROI, add-ons, bulk actions, approvals, audit, support sessions, billing, retention, flags, analytics), enforced via `releaseGuard`, `store.routeEnabled()`, `store.orgTabEnabled()`, and `store.isFull()`:

| Surface | Shipped in **MVP** (Core Onboarding & Basic Ops) | Deferred to **Full** (Advanced & Hyperscale) |
| :--- | :--- | :--- |
| **Top-Level Routes** | `Overview`, `Organizations`, `Users`, `Plans`, `Staff & roles` | `Approvals`, `Audit log`, `Support sessions`, `Billing & usage`, `Data retention`, `Feature flags`, `Product analytics` |
| **Org Detail Tabs** | `Overview`, `Users`, `Plan & credits` | `Billing`, `Retention`, `Agents`, `Activity` + Header `★ Pin` & `Log in to customer portal ↗` |
| **Overview** | `Active orgs`, `Paid usage (30d)`, `Expiring ≤ 7d`, `Priority alerts`, `Recent activity` | `MRR (Dec)`, `Portfolio ROI`, `Exempt / Internal cost`, `Waiting on you`, `ROI by Organization (Top 5 / Bottom 5)` |
| **Organizations & Users** | Search + Filters popover, Create Org (name, domain, type, plan, expiry, owner), Open Org/User, basic Pager | `Indexed:` badges, Saved Views, Export CSV, Checkboxes + Bulk Action bars, `★` Pin stars, `Peek` slide-over drawers, `cursor: cur_...` pill, Sort by ROI, Slug/External ID/Copy API request |
| **Org Users, Plans & Credits** | `Seats: x / y` bar/KPI, `+ Add user`, `Remove from org`, MFA reset/re-invite/role, `Assign / change plan`, `Extend access`, `Credit Lots`, Plan `seatLimit` | `Workspace ROI` + Cost Breakdown, `Exempt usage cost` KPI, `Add-ons Catalog` + `Seats & Enterprise Features` card, Plan enterprise feature checkboxes, `Credits Ledger`, `External ID` input |
| **Shell & `⌘K` Palette** | Core 5 nav items, basic `Jump to org or user…` search | `★ Pinned Orgs` & `Recent` sidebar sections, `>` Quick Actions, `o:` / `u:` prefix hints & scale telemetry footer |

---

## 3. Prod vs. Prototype & Competitor Reference

| Capability | Echo Production Today | Echo Admin Prototype (Live on Pages) | Competitor / Industry Benchmark |
| :--- | :--- | :--- | :--- |
| **Portal Isolation & Identity** | `Metrics -> Internal` inside customer app | Standalone Angular 20 app, `@cognilix.ai` SSO + 6-digit MFA, Echo emerald UI + `STAFF` pill, `MVP`/`Full` toggle | **Retell / Vapi:** Internal admin tooling isolated from customer dashboards |
| **Hyperscale Directory & Search** | Flat workspace selector / DB lookup | **128k-org / 2.84M-user index UX:** `⌘K` palette (`o:`, `u:`, `>`, `★`), Sidebar Pinned/Recent orgs, Saved Views, structured query tokens, column filters, Slide-over `Peek` drawers, `cur_XXXX` cursor pager | **Stripe / Auth0 / Supabase Admin:** Command palette, saved queries, slide-over inspectors & keyset cursors |
| **Cross-Org Users & Recovery** | Direct DB updates / per-org `PEOPLE` | Global `#/users` (`2.84M` indexed · 320 seeded rows) + `/users/:id` profile, MFA reset, forced re-invite, **Unlock last admin**, multi-select Bulk Bar | Enterprise CS admin portals |
| **Plans, Expiring Credits & Governance** | No wallet ledger or approval queue | FIFO `CreditLot` expiry pools, Plan catalog (`Monthly` vs `Subscription`), Change Requests `#/approvals`, Bulk Extend Access, 6-month Margin table + CSV | **Stripe Ledger / Vapi Credits:** Expiring lots + immutable ledger + dual-control approvals |
| **Retention, Sessions & Flags** | Manual cleanup scripts & env flags | Per-artifact TTLs (`7–365d`), Legal Hold, Preview Purge, Support Sessions (`billing_exempt`), Segment Flag Targeting (`All` / `By segments` / `Specific orgs` + Excludes + Live Reach) | **LaunchDarkly / PostHog:** Rule-segment targeting & exclude safeguards instead of manual org checkboxes |

---

## 4. Personas & Staff RBAC

| Persona | Staff Role Key | Daily Workflow & Governance Rule |
| :--- | :--- | :--- |
| **Super Admin** | `super_admin` | Full access (`22` permissions). Changes apply directly; toggles `MVP`/`Full` release mode, gives final approval on Change Requests, toggles Legal Holds, manages Staff & Feature Flags |
| **Admin** | `admin` | Manages orgs, users, plans, support sessions, billing & staff views; changes queue in `#/approvals`; can add first-level review (`priorApprovals`) on peer requests |
| **Account Manager** | `account_manager` | Creates/extends orgs, manages customer users & plan views, initiates Change Requests for customer renewals & role upgrades (`queued` for Super Admin confirmation) |
| **Developer** | `developer` | Starts timed Support Sessions, builds/debugs customer agents (`agents.build`), runs `billing_exempt` QA calls; **customer emails & PII automatically masked** |

**Customer Workspace Roles Managed (4 canonical roles):** `org_admin`, `org_agent_admin`, `campaign_manager`, `viewer`.

---

## 5. Goals

1. Remove all staff-only screens and admin APIs from the customer Echo frontend bundle while reusing one backend database and wallet ledger.
2. Keep every single operator flow fast at **100k+ orgs / millions of users** using keyset cursor pagination, Pinned/Recent shortcuts, Saved Views, Slide-over Peek Drawers, and safe Bulk Actions.
3. Enforce dual RBAC (`4` staff roles across `22` permissions; `4` customer roles), automatic PII masking for developers, and Change Request audit diffs.
4. Guarantee zero billing drift via FIFO expiring `CreditLot` pools, an immutable minute ledger, and server-derived `billing_exempt` tagging on support sessions.
5. Enforce configurable per-org data retention and Legal Hold locks with dry-run purge previews and CSV exports.

---

## 6. Architecture

```mermaid
flowchart TB
  subgraph StaffClient["Echo Admin SPA (theruka7.github.io/echo_admin_prototype/)"]
    SSO["@cognilix.ai Google SSO + 6-digit MFA"]
    NAV["⌘K Palette + Pinned/Recent Sidebar + MVP/Full Gate"]
    UI["Directory Views (Saved Views, Structured Tokens, Peek Drawers, Bulk Bar)"]
  end

  subgraph CustomerClient["Echo Console SPA (theruka7.github.io/echo_prototype/)"]
    CON["Dashboard / Campaigns / Call Logs / Agents / Billing"]
  end

  subgraph SharedBackend["Shared Echo Backend API + Search Index"]
    AAPI["/api/admin/* (Keyset Cursors, RBAC Guard, Change Request Queue)"]
    IDX["GIN Trigram / OpenSearch Index (~4ms query latency across 2.84M users)"]
    METER["Metering & Wallet Engine (FIFO CreditLots vs billing_exempt)"]
    PURGE["Retention & Purge Worker (Legal Hold Guard)"]
  end

  DB[("Shared DB: orgs, plans, credit_lots, users, ledger, approvals, retention, partitioned audit, flags")]

  SSO --> NAV --> UI
  UI -->|HTTPS + Staff Token| AAPI
  AAPI --> IDX
  AAPI --> DB
  AAPI -->|Timed Support Session Token| CON
  CON -->|HTTPS| METER --> DB
  PURGE --> DB
```

---

## 7. Key Hyperscale Feature Specifications

### 7.1 Organizations & Sub-Organizations (`#/orgs`, `#/orgs/:id`)
- **Scale & Indexing:** Displays `Indexed: 128,450 orgs · ~4ms` with `100` seeded interactive enterprise workspaces (`1001`–`1100`) and hierarchical `SubOrg` units (`xxxx01`+).
- **Find in <= 2 Keystrokes:** `★` Pin buttons pin key accounts (`Moglix`, `PI Industries`, `Cognilix Internal`) directly into the sidebar and `⌘K` palette; **Recent** tracks recently inspected orgs automatically.
- **Saved Views & Structured Tokens:** One-click Saved Views (`Expiring <= 7d`, `Low balance`, `Paid Enterprise`) plus `+ Save view` custom presets and clickable query tokens (`tier:paid`, `tier:trial`, `status:suspended`, `domain:moglix`).
- **Workspace Bulk Bar:** Checking multiple rows activates the sticky floating **Bulk Action Bar** (`Extend access date`, `Export selected CSV`) respecting Change Request governance.

### 7.2 Cross-Org Users & Profile Detail (`#/users`, `#/users/:id`)
- **Scale & Search:** Displays `Indexed: 2,840,920 users · ~4ms` across `305` seeded memberships with 8-digit user IDs (`<6-digit subOrgId><2-digit seq>`, e.g., `10010101`–`11000103`).
- **Unified Search & Column Filter Icons:** Combines Saved Views (`MFA Disabled`, `Org Admins`, `Invite Pending`), structured query bar (`mfa:off`, `role:org_admin`, `status:pending`, `tier:paid`, `domain:`) and compact per-column funnel filter icons (`<app-col-filter>`) directly on the `Email`, `Org ID`, `Sub-Org ID`, `Org type`, `Plan status`, `Role`, and `Status` table headers.
- **Multi-Org Membership & Bulk Actions:** Clicking a user opens `/users/:id` showing parent `Org ID`, `Sub-Org ID`, and cross-org memberships sharing that email (e.g., `aarav.bose@partnerops.in` across `1001` / `100103` + `1002` / `100202`). Multi-select Bulk Bar supports `Reset MFA`, `Send re-invite`, `Deactivate`, `Remove from org`, and `Export CSV`.

### 7.3 Cursor Pagination, Command Palette, Flags, Audit & Responsive Filter Bar
- **Keyset Cursor Pager (`PagerComponent`):** Replaces naive offset numbering with keyset token display (`cursor: cur_XXXXXX`), `« First`, `‹ Prev`, `Next ›`, and `15 / 25 / 50` row selector.
- **Power `⌘K` Palette:** Supports `★ Pinned Workspaces`, `>` Quick Actions, `o:` Org search, `u:` User search (displaying ID, full name, email, and org), and live index telemetry.
- **Compact `FilterBarComponent` & `ColumnFilterComponent` Icons:** Keeps `#/orgs` and `#/users` top bars lightweight (`Views ▾`, `Search`, `Sort`, active removable chips) while placing compact SVG funnel filter icons (`<app-col-filter>`) directly in table column headers with viewport-clamped popovers (`#` Audit keeps `FilterBarComponent`).
- **Email-Only Default Auth & Domain Verification Guard:** New organizations default to `accessPolicy: 'email_only'` (`Email + OTP`, `domains: []`) so invited user emails work without granting risky domain-wide access. Opting into `domain_verified` (Google Workspace / Microsoft Entra) validates corporate domains and blocks consumer/public domains (`gmail.com`, `outlook.com`, etc. via `isPublicEmailDomain()`).
- **Responsive Breakpoints (`1280px` -> `390px`):** Off-canvas hamburger sidebar below `1024px`; `2-col` KPI grids, stacked headers, sticky first table columns, and full-width drawers/modals below `768px`; `1-col` KPI grids at `<= 420px`.
- **Segment-Based Feature Flags (`#/flags`):** Supports `All orgs`, `By segments` (`Paid`, `Trial`, `Free`, `Internal`, `Expiring <= 7d`, `Low balance`), or `Specific orgs` include/exclude lists with a real-time **Estimated Reach** counter (`~N orgs (X%)`).
- **Partitioned Audit Log (`#/audit`):** Filters via compact popover across time windows (`24h`, `7d`, `30d`, `All`), Categories, Org picker, `PII viewed only`, and CSV export.

### 7.4 ROI Analytics, Seats, Enterprise Features, Add-Ons & User Lifecycle
- **Per-Org & Portfolio ROI Model:** Derived from `MonthlyUsage`: `vendorCost = telecom + stt + llm + tts`, `totalCost = vendorCost + exemptCost`, `margin = revenue - totalCost`, `roiPct = totalCost > 0 ? margin / totalCost * 100 : null` (`—` when cost is zero). `Overview` shows **Portfolio ROI** (separating customer org margin from internal R&D cost) + period-selectable **Top 5 / Bottom 5 ROI by Org**; `Org -> Overview` displays full unit-economics cost breakdown; `#/billing` includes per-org ROI `%`.
- **Plans: Seat Limits, Enterprise Features & Add-Ons:** Plans configure `seatLimit` (`null` = unlimited) and 8 `PlanFeature` flags (`pii_redaction`, `sso_enforced`, `audit_export`, `custom_retention`, `api_access`, `data_residency_in`, `priority_support`, `sandbox_env`). Workspaces can attach monthly **Add-ons** (`+10 User Seats`, `PII Redaction Pack`, `Enforced SSO`, etc.) or `seatLimitOverride` via `Org -> Plan & credits` (governed by `submitChange('org_addons', ...)` Change Requests).
- **Add & Remove Users (`Org -> Users`, `#/users`, `/users/:id`):** Adding a user enforces valid normalized email, uniqueness per org, idempotent `externalId` dedupe, domain warning for external emails, and hard **Seat Limit** blocking (`orgSeatsUsed >= orgSeatLimit`). Removing a user blocks removing the last active `org_admin` (`"Assign another Org Admin first"`) and routes through Change Requests.
- **Automation & Standard Identifiers (`src/app/data/ids.ts`):** Newly provisioned organizations generate **4-digit numeric IDs** (`1000`–`9999` via CSPRNG `newOrgId()`, seeded as `1001`–`1100`), sub-organizations generate **6-digit numeric IDs** (`<4-digit orgId><2-digit seq>`, e.g. `100101`, `100102` via `newSubOrgId()`), and customer users generate **8-digit numeric IDs** (`<6-digit subOrgId><2-digit seq>`, e.g. `10010101`, `10040103` via `newUserId()`). Creating a new organization requires and provisions at least one default sub-org (`xxxx01`) and one initial admin user (`xxxx0101`). Internal operational entities (`lot_01...`, `led_01...`, `apr_01...`, `aud_01...`, `job_01...`, `sv_01...`, `pln_01...`) continue using typed lowercase ULIDs, alongside normalized kebab `slug`, optional `externalId` idempotency keys, and `"Copy API request"` in `+ New organization`.

---

## 8. Acceptance Criteria

- Standalone Angular bundle builds cleanly with zero errors and deploys to `https://theruka7.github.io/echo_admin_prototype/`.
- `Overview`, `Org -> Overview`, and `#/billing` accurately compute and render per-org and Portfolio ROI (`%` and INR margin).
- Plans edit `seatLimit` + enterprise features; `Org -> Plan & credits` manages seat bars, add-ons, and overrides via Change Requests.
- `Org -> Users` supports `+ Add user` (blocked at seat limit) and `Remove from org` (blocked on last active `org_admin`).
- `+ New organization` defaults to `Invited emails only` (`email_only`) with no domain required, blocks public domains when `Verified org domain` is chosen, generates a 4-digit numeric org ID (`1000`–`9999`), creates a default 6-digit sub-org (`xxxx01`) and an initial 8-digit admin user (`xxxx0101`), validates domain/slug/`externalId`, and copies valid `POST /api/admin/orgs` JSON.
- `Orgs` and `Users` filter directly via compact funnel icons on table column headers (with removable chips), `Audit` shares `FilterBarComponent`, and the full app adapts cleanly at `1280x720`, `768x1024`, and `390x844` with zero horizontal page overflow.

---

*End of PRD.*
