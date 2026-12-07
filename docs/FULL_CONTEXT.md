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
- **Release Gate (`MVP` vs `Full`):** Controlled by `store.releaseMode()`, `store.isFull()`, and `releaseGuard` (`src/app/release.guard.ts`). In **MVP** ("just enough to onboard a customer and manage basic orgs & users"), navigation exposes only `Overview`, `Organizations`, `Users`, `Plans`, and `Staff & roles`, and Org Detail exposes `Overview`, `Users`, and `Plan & credits`; non-super-admin edits apply directly without `/approvals`. Switching to **Full** unlocks `Approvals`, `Audit log`, `Support sessions`, `Billing & usage`, `Data retention`, `Feature flags`, `Product analytics`, sidebar `★ Pinned`/`Recent`, `Peek` drawers, Bulk Bars, ROI analytics, Enterprise Features/Add-ons, Saved Views, and automation slug/`externalId` API helpers.
- **Support Session:** Timed (`15 / 30 / 60m`), reason-gated portal launch (`"Log in to customer portal ↗"`) allowing staff to troubleshoot Echo or run `billing_exempt` QA calls without standing access.

---

## 2. Architecture Decision: Same Platform, Separate App

1. **Same Platform (Shared Backend & Database):** Organizations, plans, FIFO `credit_lots`, `users`, append-only `ledger`, `retention_policies`, `agents`, and calls live in one authoritative datastore and pre-dial enforcement path—preventing balance drift and reusing Echo's live Agent Canvas during Support Sessions.
2. **Separate App (`echo_admin_prototype` -> `/api/admin/*`):** Strips staff UI from customer bundles, enforces `@cognilix.ai` Google SSO + 6-digit MFA, separates 4 Staff roles from 4 Customer roles, and allows independent daily staff releases.

---

## 3. Hyperscale Architecture, Filters, ROI, Seats & Automation

Designed around `INDEX_STATS = { totalOrgs: 128_450, totalUsers: 2_840_920, auditEvents30d: 18_420_000, queryLatencyMs: 4 }`:

| Concern | Production Backend Contract | Prototype Implementation (`echo_admin_v10`) |
| :--- | :--- | :--- |
| **Directory Listing** | PostgreSQL **keyset cursor pagination** `(sort_key, id) > (:cursor)` — never `OFFSET` on 2.8M rows | `PagerComponent` renders `Showing X–Y of N matches` + `cursor: cur_XXXXXX` + `« First` / `‹ Prev` / `Next ›` (`15/25/50` rows) |
| **Compact Column Filters & Auth Guard** | Parameterized SQL + trigram/OpenSearch tokens + strict email-only vs verified corporate domain auth | `ColumnFilterComponent` header funnel popovers on `#/orgs` & `#/users` + `FilterBarComponent` chips/Views/Sort; `accessPolicy: 'email_only'` default (`isPublicEmailDomain()` guard for `domain_verified`) |
| **Fast Re-entry** | Per-staff persisted pins, recent ring-buffer, direct workspace & profile routes | Sidebar **★ Pinned Orgs** + **Recent**, `#/orgs/:id` header `★ Pinned / ☆ Pin`, `⌘K` (`o:`, `u:`, `>`) |
| **Automation & Standard IDs** | 4-digit `org_id` (`1000`–`9999`), 6-digit `sub_org_id` (`xxxx01`–`xxxx99`), 8-digit `user_id` (`xxxxxx01`–`xxxxxx99`), kebab `slug`, idempotent `externalId`; typed ULIDs for internal logs/lots/approvals | `src/app/data/ids.ts` (`newOrgId()`, `newSubOrgId()`, `newUserId()`, `ulid()`, `newId()`, `slugify()`, `normalizeEmail()`, `normalizeDomain()`) + atomic default sub-org + initial admin creation |
| **ROI & Unit Economics** | Aggregated monthly revenue vs. `(telecom + stt + llm + tts + exempt)` | `orgRoi(id, months)` & `portfolioRoi(months)`: `margin = revenue - cost`, `roiPct = cost ? margin / cost * 100 : null`; shown on `#/overview`, `Org -> Overview`, `#/orgs` sort, and `#/billing` |
| **Seats, Features & Add-ons** | Plan `seatLimit` (`null` = unlimited) + 8 `PlanFeature` flags + org `addonIds` / `seatLimitOverride` | `PlansComponent` editor + `Add-ons Catalog`; `Org -> Plan & credits` Seats/Features card (`setOrgAddons`, `setSeatOverride`, Change Requests) |
| **Add / Remove Users** | Seat-cap enforcement & last active `org_admin` protection | `addUserToOrg()` (`POST /api/admin/orgs/:id/users`: valid email, dedupe, idempotent `externalId`, hard seat check, external-domain warning) & `removeUserFromOrg()` (`DELETE /api/admin/orgs/:id/users/:userId`: last-admin guard) |
| **Flag Targeting & Partitioned Audit** | Bitset segment cache (Redis/PostHog) & monthly partitioned `audit_events` | `FlagsComponent` (`All` / `By segments` / `Specific orgs` + Excludes + Reach) & `AuditComponent` (`Window`, `Category`, `Org`, `PII`) |

---

## 4. Complete Domain & Data Model

All collections live in `src/app/data/models.ts` and are seeded in `src/app/data/seed.ts` (**100 orgs** = 5 core + 95 enterprise orgs; **135 sub-orgs**; **305 user memberships** = 20 core + 285 generated memberships; persisted under `localStorage['echo_admin_v10']`):

| Entity | Key Fields | Purpose / Constraints |
| :--- | :--- | :--- |
| **`Org`** | `id`, `name`, `slug`, `externalId`, `accessPolicy`, `domains[]`, `type`, `status`, `ssoMode`, `planId`, `addonIds[]`, `seatLimitOverride`, `accountOwnerStaffId`, `accessValidUntil`, `onExpiryAction`, `calls7d`, `failureRate7d` | Core orgs (`1001` Moglix `domain_verified`, `1002` PI Industries `email_only` with `addon_pii_redaction`, `1003` Cognilix Internal `domain_verified`, `1004` Acme Logistics `email_only`, `1005` Zenith Pharma `email_only`) + 95 enterprise orgs (`1006`–`1100`); new orgs default to `email_only`, use CSPRNG 4-digit numeric IDs (`newOrgId()`), and create a default sub-org (`xxxx01`) + initial admin user (`xxxx0101`). |
| **`SubOrg`** | `id`, `orgId`, `name`, `isDefault`, `status`, `createdAt` | 6-digit numeric IDs (`<4-digit orgId><2-digit seq>`, e.g., `100101` Moglix HQ, `100102` Moglix PaaS East); managed in `Org -> Overview`. |
| **`Plan` & `Addon`** | `id`, `billing`, `termMonths`, `defaultTenureDays`, `includedMinutes`, `priceInr`, `seatLimit`, `features[]` / `Addon`: `id`, `feature?`, `extraSeats?`, `priceInrMonthly` | Supports Monthly renewals, Fixed Subscriptions, `seatLimit`, 8 enterprise features (`pii_redaction`, `sso_enforced`, `audit_export`, `custom_retention`, `api_access`, `data_residency_in`, `priority_support`, `sandbox_env`), and attachable add-ons. |
| **`CreditLot`** | `id`, `orgId`, `source`, `label`, `minutesTotal`, `minutesRemaining`, `grantedAt`, `expiresAt`, `status` | Live FIFO credit pools sorted earliest-expiry first; `store.minutesRemaining(o)` derives directly from live lots. |
| **`CustomerUser`** | `id`, `externalId`, `name`, `email`, `orgId`, `subOrgId`, `role`, `scope`, `viewPii`, `active`, `mfaEnabled`, `invitePending`, `lastActive` | 8-digit numeric IDs (`<6-digit subOrgId><2-digit seq>`, e.g., `10010101`, `10040102`); multi-org support (`aarav.bose@partnerops.in` across `1001` / `100103` + `1002` / `100202`), seat tracking, `/users/:id` detail page, and add/remove membership CRUD. |
| **`ApprovalItem`** | `id`, `orgId`, `kind`, `summary`, `diff[]`, `payload`, `reason`, `requesterStaffId`, `requesterEmail`, `priorApprovals[]`, `status`, `decidedByEmail` | Change Requests generated by non-super-admin staff mutations (`org_status`, `org_settings`, `org_access`, `org_addons`, `bulk_org_access`, `plan_assign`, `plan_save`, `user_role`, `user_status`, `user_add`, `user_remove`). |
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
| `src/ds-tokens.css` & `src/styles.css` | Echo design tokens, emerald `#047857` / `#34d399` accent, Geist typography, `.bulk-bar`, `.star-btn`, `.saved-bar`, `.seg-bar`, `.scale-badge` |
| `src/app/release.guard.ts` & `src/app/app.routes.ts` | Hash routing (`withHashLocation()`) + `authGuard` + `releaseGuard` + `/users/:id` detail route (`UserDetailComponent`) |
| `src/app/data/models.ts`, `ids.ts` & `seed.ts` | 4-digit Org IDs (`newOrgId`), 6-digit Sub-Org IDs (`newSubOrgId`), 8-digit User IDs (`newUserId`), `OrgAccessPolicy`, `isPublicEmailDomain()`, typed ULIDs, `SubOrg`, `100` orgs, `135` sub-orgs, `305` users |
| `src/app/data/mock-store.service.ts` | Signal store (`echo_admin_v10`), `email_only` default + public-domain guard, atomic org + default sub-org + initial admin creation, FIFO lots, ROI calculators |
| `src/app/shared/column-filter.component.ts`, `filter-bar.component.ts` & `pager.component.ts` | Header funnel icon `<app-col-filter>` popovers on Orgs/Users, `FilterBar` chips/Views/Sort, & keyset cursor pager (`cur_XXXXXX`) |
| `src/app/shared/command-palette.component.ts` & `org-picker.component.ts` | Global `⌘K` quick jump (`★ Pinned`, `>` Actions, `o:`, `u:`, `/users/:id`) & typeahead `OrgPickerComponent` |
| `src/app/layout/shell.component.ts` | Off-canvas hamburger sidebar (`<= 1024px`), `★ Pinned`/`Recent` nav, `STAFF` badge, `MVP`/`Full` toggle, signed-in pill, toasts |
| `src/app/pages/login.component.ts` & `overview.component.ts` | `@cognilix.ai` Google SSO + MFA flow; Portfolio ROI + Top/Bottom ROI by Org + alerts & activity |
| `src/app/pages/orgs.component.ts` & `org-detail.component.ts` | Column filter icons, email-only/domain-verified `+ New organization` modal, tabbed workspace (Sub-Orgs, Org settings `accessPolicy`, ROI, Add/Remove users, Seats & Add-ons) |
| `src/app/pages/users.component.ts` & `user-detail.component.ts` | Column filter icons (`Email`, `Org ID`, `Sub-Org ID`, `Org type`, `Plan status`, `Role`, `Status`) + Bulk Remove/MFA/Reinvite + `/users/:id` profile |
| `src/app/pages/plans.component.ts`, `billing.component.ts`, `approvals.component.ts` | Plan CRUD (`seatLimit` + `features` + `Add-ons Catalog`), Billing + ROI %, Change Requests queue (`user_add`, `user_remove`, `org_addons`) |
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
