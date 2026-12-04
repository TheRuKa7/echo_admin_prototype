# Echo Admin — Full Context Reference

| Field | Value |
| :--- | :--- |
| **Status** | Canonical Echo Admin Context & Architecture Reference |
| **Version** | 2026-12-04 (Hyperscale UX + MVP/Full Release Governance) |
| **Primary Path** | `docs/voice_agent_spec/ECHO_ADMIN_FULL_CONTEXT.md` |
| **Mirror in Repo** | `echo-admin-prototype/docs/FULL_CONTEXT.md` |
| **Paired PRD** | [PRD_ECHO_INTERNAL_ADMIN_CONSOLE.md](./PRD_ECHO_INTERNAL_ADMIN_CONSOLE.md) |
| **Paired Echo Reference** | [ECHO_COMPLETE_REFERENCE.md](./ECHO_COMPLETE_REFERENCE.md) |
| **Live Admin Prototype** | https://theruka7.github.io/echo_admin_prototype/ |
| **Admin Prototype Repo** | https://github.com/TheRuKa7/echo_admin_prototype |
| **Live Customer Echo Prototype** | https://theruka7.github.io/echo_prototype/ |

**Audience:** Backend/frontend engineers building production Echo Admin, PMs grooming `ECH` sprints, Security/Compliance reviewers, and coding agents needing complete, accurate architecture context.

---

## Table of Contents
1. [Executive Summary & Naming](#1-executive-summary--naming)
2. [Architecture Decision: Same Platform, Separate App](#2-architecture-decision-same-platform-separate-app)
3. [Hyperscale Architecture (100k+ Orgs / Millions of Users)](#3-hyperscale-architecture-100k-orgs--millions-of-users)
4. [Complete Domain & Data Model](#4-complete-domain--data-model)
5. [Dual RBAC & Change Request Governance](#5-dual-rbac--change-request-governance)
6. [Wallet Ledger, Expiring Credit Lots & Exempt Usage (`billing_exempt`)](#6-wallet-ledger-expiring-credit-lots--exempt-usage-billing_exempt)
7. [Support Session Protocol, Retention & Feature Flags](#7-support-session-protocol-retention--feature-flags)
8. [Prototype Implementation File Map](#8-prototype-implementation-file-map)
9. [Integration with Customer Echo & Jira `ECH` Sprint Plan](#9-integration-with-customer-echo--jira-ech-sprint-plan)

---

## 1. Executive Summary & Naming

**Echo Admin** is Cognilix's internal super-admin and customer operations portal. External enterprise customers (e.g., **PI Industries**) and internal operating divisions (e.g., **Moglix PaaS**) sign into **Echo Console**, while Cognilix staff operate **Echo Admin**.

- **Visual System:** Shares Echo's design system tokens (`src/ds-tokens.css`), emerald accent (`#047857` light / `#34d399` dark), Geist fonts, dark/light mode, and clean `STAFF` header badge so UI stays unified while URL/chrome keep staff actions distinct.
- **Release Gate (`MVP` vs `Full`):** Controlled by `store.releaseMode()` and `releaseGuard` (`src/app/release.guard.ts`). In **MVP**, sidebar & Org Detail expose `Overview`, `Organizations`, `Users`, `Plans`, `Approvals`, `Audit log`, and `Staff & roles`. Switching to **Full** unlocks `Support sessions`, `Billing & usage`, `Data retention`, `Feature flags`, and `Product analytics`.
- **Support Session:** Timed (`15 / 30 / 60m`), reason-gated portal launch (`"Log in to customer portal ↗"`) allowing staff to troubleshoot Echo or run `billing_exempt` QA calls without standing access.

---

## 2. Architecture Decision: Same Platform, Separate App

1. **Same Platform (Shared Backend & Database):** Organizations, plans, FIFO `credit_lots`, `users`, append-only `ledger`, `retention_policies`, `agents`, and calls live in one authoritative datastore and pre-dial enforcement path—preventing balance drift and reusing Echo's live Agent Canvas during Support Sessions.
2. **Separate App (`echo_admin_prototype` -> `/api/admin/*`):** Strips staff UI from customer bundles, enforces `@cognilix.ai` Google SSO + 6-digit MFA, separates 4 Staff roles from 4 Customer roles, and allows independent daily staff releases.

---

## 3. Hyperscale Architecture (100k+ Orgs / Millions of Users)

Designed explicitly around `INDEX_STATS = { totalOrgs: 128_450, totalUsers: 2_840_920, auditEvents30d: 18_420_000, queryLatencyMs: 4 }`:

| Concern | Production Backend Contract | Prototype Implementation (`echo_admin_v5`) |
| :--- | :--- | :--- |
| **Directory Listing** | PostgreSQL **keyset cursor pagination** `(sort_key, id) > (:cursor)` — never `OFFSET` on 2.8M rows | `PagerComponent` renders `Showing X–Y of N matches` + `cursor: cur_XXXXXX` + `« First` / `‹ Prev` / `Next ›` (`15/25/50` rows) |
| **Sub-5ms Search** | Composite **GIN trigram (`pg_trgm`)** indexes on `users.email`, `orgs.domains`, `orgs.name` + OpenSearch synced via CDC | `store.parseQuery()` parses structured tokens (`tier:`, `status:`, `type:`, `domain:`, `plan:`, `role:`, `mfa:`, `org:`) + 7 column filters on `#/users` |
| **Fast Re-entry & Triage** | Per-staff persisted pins, recent entity ring-buffer, and saved team views | Sidebar **★ Pinned Orgs** + **Recent**, `#/orgs/:id` header `★ Pinned / ☆ Pin`, **Saved Views** (`+ Save view`), and `⌘K` (`o:`, `u:`, `>`) |
| **Zero-Context-Loss Inspection** | Single-entity GraphQL/REST hydration endpoint without tearing down cursor state | Slide-over **Quick-Peek Drawers** (`Peek`) on `#/orgs` (tenure, live lots, calls/fail rate) and `#/users` (all cross-org memberships for email + quick MFA/re-invite) |
| **Safe Bulk Operations** | Async Temporal/BullMQ bulk job runner + pre-flight RBAC & Approval queue wrapping | Multi-select checkboxes + sticky **Bulk Action Bar** (`bulkExtendOrgs`, `bulkUserAction`, CSV export) recording `BulkJob` audit rows & Change Requests |
| **Flag Targeting at 128k Orgs** | Bitset segment cache evaluated in Redis + PostHog local edge SDK | `FlagsComponent` (`All orgs` | `By segments` (`paid`, `trial`, `free`, `internal`, `expiring_7d`, `low_balance`) | `Specific orgs` + `Exclude` picker + `estimateFlagReach()`) |
| **Partitioned Audit Log** | Monthly range partitions on `audit_events (timestamp)` mandatory time-window pruning | `AuditComponent` filters by `Window` (`24h`/`7d`/`30d`/`all`), `Action Category`, `Org`, `PII viewed`, + CSV export |

---

## 4. Complete Domain & Data Model

All collections live in `src/app/data/models.ts` and are seeded in `src/app/data/seed.ts` (**105 orgs** = 5 core + 100 generated B2B companies; **320 user memberships** = 20 core `usr_0001..usr_0020` + 300 scale memberships `usr_0100..usr_0399`; persisted under `localStorage['echo_admin_v5']`):

| Entity | Key Fields | Purpose / Constraints |
| :--- | :--- | :--- |
| **`Org`** | `id`, `name`, `domains[]`, `type`, `status`, `ssoMode`, `planId`, `accountOwnerStaffId`, `accessValidUntil`, `onExpiryAction`, `minutesIncluded`, `minutesUsed`, `autoTopUp`, `calls7d`, `failureRate7d`, `lastAdminUnlocked` | Core orgs (`org_moglix`, `org_pi`, `org_cognilix`, `org_acme`, `org_zenith`) + 100 enterprise orgs across `Paid`, `Trial`, `Suspended`, `Low balance`, `Expiring <= 7d`. |
| **`Plan`** | `id`, `billing` (`monthly`\|`subscription`), `termMonths`, `name`, `currency`, `period`, `defaultTenureDays`, `creditExpiryRule`, `includedMinutes`, `priceInr`, `overagePolicy`, `blockSizeMinutes`, `blockPriceInr`, `blockCapPerPeriod`, `warnThresholdPct1`, `warnThresholdPct2` | Supports Monthly renewals & Multi-month Subscriptions (`Trial`, `PI UAT`, `PI Phase 1`, `PI Monthly`, `Moglix Enterprise`, `Internal Unlimited`). |
| **`CreditLot`** | `id`, `orgId`, `source`, `label`, `minutesTotal`, `minutesRemaining`, `grantedAt`, `expiresAt`, `status` | Live FIFO credit pools sorted earliest-expiry first; `store.minutesRemaining(o)` derives directly from live lots. |
| **`CustomerUser`** | `id` (`usr_XXXX`), `name`, `email`, `orgId`, `role`, `scope`, `viewPii`, `active`, `mfaEnabled`, `invitePending`, `lastActive` | Multi-org support (`aarav.bose@partnerops.in` across `org_moglix` + `org_pi`) + dedicated detail page at `/users/:id`. |
| **`ApprovalItem`** | `id`, `orgId`, `kind`, `summary`, `diff[]`, `payload`, `reason`, `requesterStaffId`, `requesterEmail`, `priorApprovals[]`, `status`, `decidedByEmail` | Change Requests generated by non-super-admin staff mutations (`org_status`, `org_settings`, `org_access`, `bulk_org_access`, `plan_assign`, `plan_save`, `user_role`, `user_status`). |
| **`SavedView` & `BulkJob`** | `id`, `scope` (`orgs`\|`users`), `name`, `query`, `chip` / `kind`, `targetCount`, `processedCount`, `status` | Hyperscale operator productivity views & asynchronous bulk action tracking. |
| **`FeatureFlag`** | `key`, `enabled`, `targetMode` (`all`\|`segments`\|`orgs`), `targetSegments[]`, `targetOrgIds[]`, `excludeOrgIds[]`, `targetRoles[]`, `rolloutPct` | Dynamic segment rule evaluation + exclude allowlist + `estimateFlagReach()`. |
| **`LedgerEntry` / `MonthlyUsage` / `RetentionPolicy` / `PurgeJob` / `SupportSession` / `OrgAgent` / `AuditEntry` / `StaffMember`** | Complete financial, compliance, session, and staff RBAC state | Immutable billing, Legal Hold enforcement, timed session countdowns, and `piiViewed` compliance telemetry. |

---

## 5. Dual RBAC & Change Request Governance

1. **Internal Staff Roles (`4` roles × `22` permissions, `#/staff`, `#/login`):**
   - `super_admin`: All `22` permissions; mutations apply immediately without queueing; toggles `MVP` / `Full` release mode; final confirmer on Approvals.
   - `admin`: `orgs.*`, `users.*`, `sessions.start`, `agents.build`, `plans.*`, `approvals.read/decide` (first-level review), `billing.read`, `audit.read`, `staff.read`. Mutations queue for Super Admin confirmation.
   - `account_manager`: `orgs.*`, `users.*`, `plans.read`, `approvals.read`, `audit.read`. Mutations queue for Super Admin confirmation.
   - `developer`: `orgs.read`, `users.read`, `sessions.start`, `agents.build`, `audit.read`. **Customer PII/emails automatically masked** (`isReadOnlyPiiMasked()`).
2. **Customer Workspace Roles (`4` canonical roles):**
   - `org_admin`, `org_agent_admin`, `campaign_manager`, `viewer` (defined in `CUSTOMER_ROLE_LABELS` & `CUSTOMER_ROLE_ACCESS`).
   - Inside `/users/:id` and `Org -> Users`, single-owner lockouts trigger `unlockLastAdmin()` recovery when `activeOwnersCount <= 1`.

---

## 6. Wallet Ledger, Expiring Credit Lots & Exempt Usage (`billing_exempt`)

- Every active organization's balance (`store.minutesRemaining(o)`) equals the sum of non-expired `CreditLot` pools consumed **earliest-expiry first (FIFO)**.
- Any call originating from `org.type === 'internal'`, an authenticated staff member, or an active `support_session_id` records an `exempt_usage` row (`minutesDelta = 0`, `exemptMinutes > 0`, `internalCostInr > 0`) so customer balances are never deducted while unit economics stay transparent.

---

## 7. Support Session Protocol, Retention & Feature Flags

- **Support Sessions:** Initiated from `#/orgs/:id` (`"Log in to customer portal ↗"`) or `#/sessions`, enforcing mandatory reason, `15/30/60m` TTL countdown banner across all views, `billing_exempt` QA calls, and automatic expiration audit entries.
- **Data Retention & Legal Hold:** Per-org TTLs (`Recordings`, `Transcripts`, `Uploads`, `Exports`, `Call Outputs`), dry-run `previewPurge()`, and immutable `legalHold` blocking nightly and manual purges (`blocked_legal_hold`).
- **Phase 2 Preview Modules (`Full` release mode):** `#/flags` (segment/org targeting + exclusions + rollout slider) and `#/analytics` (PostHog PII-scrubbed funnel preview).

---

## 8. Prototype Implementation File Map

All source code lives in `C:\rushilProcess\PMProcesses\Products\echo-admin-prototype`:

| File | Responsibility |
| :--- | :--- |
| `src/ds-tokens.css` & `src/styles.css` | Echo design tokens, emerald `#047857` / `#34d399` accent, Geist typography, `.drawer`, `.bulk-bar`, `.star-btn`, `.saved-bar`, `.seg-bar`, `.scale-badge` |
| `src/app/release.guard.ts` & `src/app/app.routes.ts` | Hash routing (`withHashLocation()`) + `authGuard` + `releaseGuard` + `/users/:id` detail route (`UserDetailComponent`) |
| `src/app/data/models.ts` & `src/app/data/seed.ts` | `INDEX_STATS` (`128,450` orgs / `2.84M` users / `18.42M` audit), `105` orgs, `320` users, `SavedView`, `BulkJob`, 4/4 RBAC tables |
| `src/app/data/mock-store.service.ts` | Signal store (`echo_admin_v5`), FIFO lot consumption, `submitChange`/`decideApproval`, Pinned/Recent state, `parseQuery`, `bulkExtendOrgs`, `bulkUserAction`, `estimateFlagReach` |
| `src/app/shared/command-palette.component.ts` | Global `⌘K` quick jump with `★ Pinned Workspaces`, `>` Quick Actions, `o:` / `u:` prefixes, `/users/:id` navigation, and scale footer |
| `src/app/shared/pager.component.ts` & `org-picker.component.ts` | Keyset cursor pager (`cur_XXXX`, `« First`, `‹ Prev`, `Next ›`, `15/25/50`) & typeahead `OrgPickerComponent` |
| `src/app/layout/shell.component.ts` | Sidebar nav (`visibleGroups` + `★ Pinned Orgs` + `Recent`), `STAFF` badge, `MVP`/`Full` release dropdown, signed-in staff pill, session banner, toasts |
| `src/app/pages/login.component.ts` | Staff account selector (`@cognilix.ai`) + 6-digit MFA flow |
| `src/app/pages/orgs.component.ts` & `org-detail.component.ts` | Hyperscale Orgs directory (Saved Views, tokens, `Peek` drawer, `★` pin, checkboxes + Bulk Extend Bar) & tabbed Org workspace (`★ Pin` + Portal launch) |
| `src/app/pages/users.component.ts` & `user-detail.component.ts` | Global Users directory (`2.84M` indexed, Saved Views, tokens + 7 column filters, `Peek` multi-org drawer, Bulk Bar) & `/users/:id` profile |
| `src/app/pages/plans.component.ts`, `billing.component.ts`, `approvals.component.ts` | Plan CRUD (`Monthly` vs `Subscription`), cross-org billing + CSV export, field-diff Change Requests queue |
| `src/app/pages/retention.component.ts`, `audit.component.ts`, `staff.component.ts`, `sessions...` | Retention + Legal Hold, Time-window & Category Audit Log (`18.42M` indexed) + CSV, Staff Roster, Timed Support Sessions |
| `src/app/pages/flags.component.ts` & `analytics.component.ts` | Segment + Org/Exclude Feature Flags with live Reach estimation & PostHog PII-masked analytics preview |

---

## 9. Integration with Customer Echo & Jira `ECH` Sprint Plan

| Echo Customer Feature (`ECH`) | Complementary Echo Admin Control |
| :--- | :--- |
| **`ECH-109`, `ECH-110` (Workspace Access 1/2 & 2/2)** | Echo Admin removes `platform_admin` ops from Echo completely and governs org provisioning, SSO domains & access expiry dates safely. |
| **`ECH-194` (Customer RBAC & Invites)** | Echo Admin manages cross-org visibility across 2.84M+ users, MFA resets, forced re-invites, bulk user ops, and `Unlock last admin` rescue. |
| **`ECH-191`, `ECH-16` (Plan, Minutes & Cost Analytics)** | Echo Admin owns Plans (`Monthly`/`Subscription`), FIFO expiring `CreditLot`s, Change Requests, margin ledger, and `billing_exempt` QA tracking. |
| **`ECH-77` (External Access Security & PII)** | `Developer` staff role masks PII; `pii_viewed` audit flags log every PII view; per-org Artifact Retention + Legal Hold govern expiry. |
| **`ECH-33`, `ECH-192`, `ECH-61`, `ECH-62` (Voice Engine, Gemini 4, Saaniya, Priya)** | Support Sessions open customer workspaces via Echo Portal with timed `billing_exempt` QA testing; Flags roll out `gemini_4_live_sts` safely by segment. |

---

*End of Full Context Reference.*
