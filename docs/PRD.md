# PRD: Echo Admin (Internal Super-Admin & Operations Console)

**Product:** Echo Admin  
**Feature:** Dedicated internal staff console for cross-org RBAC & account recovery, plans & minute credits with four-eyes approvals, billing/margin tracking, artifact data expiration & legal holds, timed support sessions with usage-exempt testing, audit logging, and Phase 2 PostHog flags/analytics  
**Status:** Active Spec · 3 Dec 2026  
**Live Prototype:** https://theruka7.github.io/echo_admin_prototype/  
**Repository:** https://github.com/TheRuKa7/echo_admin_prototype  
**Full Engineering Context:** [ECHO_ADMIN_FULL_CONTEXT.md](./ECHO_ADMIN_FULL_CONTEXT.md)

**Scope note:** Echo Admin is a **separate frontend application** sharing **Echo's core backend, database, wallet ledger, RBAC engine, and calling runtime** (`same platform, separate app`). Customer workspaces (`https://theruka7.github.io/echo_prototype/`) remain strictly isolated per org; Cognilix staff manage tenants, billing, compliance, and troubleshooting from Echo Admin and enter customer workspaces strictly via time-boxed, audited **Support Sessions**.

---

## 1. Problem

As Echo expands from internal Moglix workflows to external enterprise customers (starting with PI Industries packaging procurement), internal Cognilix staff (`Super Admin`, `Support`, `Billing Ops`, `Solutions Engineer`, `Read-Only Auditor`) lack a safe, isolated internal control plane:

1. **Co-located admin logic inside customer bundles:** Today, `platform_admin` checks, `Metrics -> Internal` telemetry, workspace switching, and `PATCH /api/admin/users/:user/agent-admin` live inside the customer Angular bundle gated only by route guards (`adminGuard`), expanding customer attack surface.
2. **No self-serve cross-org rescue & user recovery:** If a customer org owner locks out the last active `org_owner`, loses MFA, has a stale onboarding invite, or misconfigures SSO domains, support engineers currently require direct database intervention.
3. **Uncontrolled plan changes & credit adjustments:** Manual minute grants or clawbacks lack mandatory reasons, four-eyes approval (`> 1,000` minutes or any clawback), and an immutable financial ledger separating billed customer usage from Echo's underlying vendor cost (`Telecom + STT + LLM + TTS`).
4. **Staff/debug calls risk burning customer balances:** Without deterministic `billing_exempt` tagging tied to staff identity, internal orgs, and active support sessions, QA test calls and agent tuning deduct customer paid minutes or skew campaign reporting.
5. **No per-org artifact expiration or Legal Hold:** Compliance teams need per-artifact TTLs (audio recordings, transcripts, uploaded sheets, exports, call outputs), immutable Legal Hold locks, dry-run purge counts, and scheduled purge logs.

---

## 2. Solution

### Architectural Decision: Same Platform, Separate App

| Dimension | Decision | Rationale |
| :--- | :--- | :--- |
| **Frontend Application** | **Separate App (`Echo Admin`)** at its own origin/repo (`echo_admin_prototype`) | Eliminates admin routes & JS from customer bundles; enforces Cognilix Google Workspace (`@cognilix.ai`) SSO + 6-digit TOTP MFA + optional corporate IP allowlist + 8h session TTL; keeps staff roles strictly apart from customer roles; enables independent daily staff tooling releases. |
| **Backend & Database** | **Same Echo Platform** exposing `/api/admin/*` routes | Maintains one single source of truth for orgs, users, plans, minute ledgers, retention policies, agents, and call records—preventing ledger sync drift. Pre-dial credit checks and `billing_exempt` tagging run in one authoritative runtime path. |
| **Agent Building & Call Debugging** | **Audited Support Sessions** launching Customer Echo | Reuses Echo's full Agent Canvas, Input Enrichment, Converters, and Call Page rather than rebuilding a duplicate editor inside Echo Admin. Staff start a time-boxed session (`15/30/60m`, reason required), open Echo with a persistent amber warning banner, create draft agents, and run exempt test calls. |

### Fixed decisions (ratified 3 Dec 2026)

1. **No standing cross-org access for support/engineering:** Staff enter a customer workspace **only** via a timed Support Session (mandatory reason, automatic expiry timer, optional email alert to customer org owners/admins, persistent top banner, full audit trail).
2. **Exempt usage (`billing_exempt`) is server-derived only:** Never a customer toggle. Triggered strictly when `org.type === 'internal'`, actor is an authenticated staff user in Console/Playground, or an active `support_session_id` is attached. Deducts `0` customer wallet minutes while still recording actual Cognilix vendor cost (`INR`) for unit economics.
3. **Four-eyes approval rule:** Manual grants `> 1,000` minutes and **all** clawbacks create a pending record in `#/approvals`; the requester cannot approve or reject their own request (`approver_id !== requester_id`).
4. **Immutable audit trail:** Append-only logging across all mutations plus explicit `pii_viewed` tagging whenever unmasked emails, phone numbers, transcripts, or recordings are opened.
5. **Clear visual boundary:** Deep indigo admin accent (`#3730a3` light / `#818cf8` dark) + permanent `STAFF CONSOLE` top-bar badge so operators never confuse Echo Admin with a customer workspace.

### Out of scope for Phase 1

1. Rebuilding Echo's visual Agent Canvas / Prompt Editor natively inside Echo Admin.
2. Customer-facing self-serve credit card checkout or PDF GST tax invoicing (CSV statements ship in Phase 1).
3. Live PostHog SaaS SDK ingestion & server flag evaluation (shipped as interactive Phase 2 Preview screens in the prototype; wired to PostHog backend in Phase 2).

---

## 3. Prod vs. Prototype & Competitor Reference

| Capability | Echo Production Today | Echo Admin Prototype (Live on Pages) | Competitor / Industry Benchmark |
| :--- | :--- | :--- | :--- |
| **Portal Isolation** | `Metrics -> Internal` & `/api/admin/users/:user/agent-admin` inside customer app | Standalone Angular 20 app, `@cognilix.ai` SSO + MFA gate, indigo `STAFF CONSOLE` topbar, `Acting as` RBAC switcher | **Retell / Vapi:** Internal admin tooling isolated from customer dashboards |
| **Cross-Org Users & Rescue** | Direct DB updates / `PEOPLE` lists | Global `#/users` search across orgs, role/scope/`view_pii` controls, MFA reset, forced re-invite, **Unlock last admin** modal | Enterprise CS admin portals |
| **Plans, Credits & Margin** | No wallet ledger or approval queue | Stripe-style immutable ledger, 6 commercial plans, `>1,000` min & clawback Approvals queue, 6-month revenue vs. vendor cost margin table + CSV | **Stripe Ledger / Vapi Credits:** Immutable credit/debit entries + spend caps |
| **Retention & Support Sessions** | Ad-hoc manual cleanup scripts | Per-artifact TTLs (`7–365d`), Legal Hold lock, dry-run Preview Purge, Purge log, Support Sessions with countdown banner & exempt test calls | **SaaS Impersonation Best Practice:** Timed, reason-gated, customer-notified sessions |
| **Flags & Product Analytics** | Hardcoded env flags | Interactive Phase 2 Preview tabs (`#/flags`, `#/analytics`) targeting orgs, roles, `%` rollout with PII masking notes | **PostHog:** Environment feature flags + PII-scrubbed replays & funnels |

---

## 4. Personas

| Persona | Staff Role Key | Daily Workflow |
| :--- | :--- | :--- |
| **Super Admin** | `super_admin` | Creates/suspends/closes orgs, toggles Legal Holds, approves credit requests, manages staff & Phase 2 feature flags |
| **Support Engineer** | `support` | Searches locked users across orgs, resets MFA, forces re-invites, unlocks last admin, runs timed Support Sessions |
| **Billing Ops** | `billing_ops` | Maintains Plan catalog, assigns customer plans, grants/claws back minutes, reviews Approvals queue, exports monthly revenue/margin CSVs |
| **Solutions Engineer** | `solutions_engineer` | Enters workspaces via Support Sessions to scaffold customer vertical agents (`Priya`, `Saaniya`) and run `billing_exempt` QA calls |
| **Read-Only Auditor** | `read_only` | Audits org health, ledger rows, retention jobs, and audit logs with customer PII **automatically masked** (`0` mutations allowed) |

---

## 5. Goals

1. Remove all staff-only screens and admin APIs from the customer Echo frontend bundle while reusing one backend database and ledger.
2. Enforce strict server-side staff RBAC across 5 roles and 21 discrete permissions with explicit `pii_viewed` auditing.
3. Guarantee zero billing drift via an append-only minute ledger (`plan_grant`, `usage`, `overage_block`, `manual_grant`, `clawback`, `exempt_usage`) and four-eyes approvals.
4. Provide sub-minute customer rescue workflows (unlock last admin, MFA reset, re-invite, timed support sessions) without leaving standing backdoors open.
5. Enforce configurable per-org data retention and Legal Hold locks with purge previews and audit reports.

---

## 6. Architecture

```mermaid
flowchart TB
  subgraph StaffClient["Echo Admin SPA (theruka7.github.io/echo_admin_prototype/)"]
    SSO["Google Workspace SSO + 6-digit MFA (8h TTL)"]
    ACT["Staff UI + RBAC Gate + Persistent Session Banner"]
  end

  subgraph CustomerClient["Echo Console SPA (theruka7.github.io/echo_prototype/)"]
    CON["Dashboard / Campaigns / Call Logs / Agents / Billing"]
  end

  subgraph SharedBackend["Shared Echo Backend API + Worker"]
    AAPI["/api/admin/* (Staff JWT + MFA + IP Allowlist + Audit Interceptor)"]
    CAPI["/api/* (Customer Tenant Check + 9-Entity RBAC)"]
    METER["Metering & Wallet Engine (ceil_sec_60 vs billing_exempt)"]
    PURGE["Retention & Purge Worker (Legal Hold Guard)"]
  end

  DB[("Shared DB: orgs, plans, users, ledger, monthly_usage, retention, sessions, audit, flags")]

  SSO --> ACT
  ACT -->|HTTPS + Staff Token| AAPI
  CON -->|HTTPS + Customer Session| CAPI
  AAPI --> DB
  CAPI --> DB
  AAPI -->|Timed Support Session Token| CON
  METER --> DB
  PURGE --> DB
```

### Sequence: Support Session -> Exempt Test Call & Four-Eyes Credit Approval

```mermaid
sequenceDiagram
  participant SE as Solutions Engineer
  participant ADM as Echo Admin
  participant API as /api/admin/*
  participant CON as Customer Echo Console
  participant LED as Immutable Ledger

  SE->>ADM: Start Support Session (org=PI, 30m, reason)
  ADM->>API: POST /api/admin/sessions (notifyAdmins=true)
  API-->>ADM: session_id + expiry + audit(support_session.started)
  SE->>CON: Open workspace in Echo (amber countdown banner active)
  SE->>API: Run test call on Priya agent
  API->>LED: Append exempt_usage (customer_min=0, internal_cost=10.5 INR)
  SE->>ADM: End session (or auto-expire at timer=0)

  Note over SE,LED: Four-Eyes Credit Adjustment (>1,000 min or Clawback)
  SE->>ADM: Billing Ops requests +1,500 min for PI Industries
  API-->>ADM: Queued in Approvals (requesterStaffId = billing_ops)
  SE->>API: Different staff (Super Admin) clicks Approve
  API->>LED: Append manual_grant (+1,500 min) + audit(credits.approval.approved)
```

---

## 7. Feature Areas & Field Specifications

### 7.1 Organizations, Scale Navigation & Lifecycle (`#/orgs`, `#/orgs/:id`)
- **Enterprise Scale Search & Navigation:** Global `⌘K` / `Ctrl+K` Command Palette (`CommandPaletteComponent`) searches organizations, user emails, plans, and pages in one keystroke. Directory supports quick-filter chips (`All`, `Expiring ≤ 7d`, `Low balance`, `Trials`, `Suspended`, `Internal`), sort controls (`Name`, `Expiry`, `Balance %`, `Calls 7d`), and configurable server-style pagination (`15 / 25 / 50` per page).
- **Provisioning Fields (`+ New organization`):** `name`, `domains[]`, `type`, `planId`, `accessValidUntil`, `accountOwnerStaffId` (auto-provisions default retention policy, initial `CreditLot`, and initial `plan_grant` ledger row).
- **Access Tenure & On-Expiry Enforcement:** Every non-internal org tracks `accessValidUntil` (`YYYY-MM-DD | null`) and `onExpiryAction` (`block_dial` | `suspend_workspace` | `auto_renew`). Staff can adjust tenure anytime via **Extend access**.
- **Org Settings & Lifecycle:** Editable `domains[]`, `ssoMode` (`Google Workspace`, `Microsoft Entra`, `Email + OTP`), `accountOwnerStaffId`. `Suspend`, `Reactivate`, and `Close` require **typed exact org name confirmation** + mandatory reason.

### 7.2 Cross-Org User & Access Recovery (`#/users`, `Org -> Users & access`)
- Global search across all org memberships (including multi-org consultants/users).
- **Customer Roles Managed:** `org_owner`, `ops_admin`, `agent_designer`, `campaign_manager`, `followup_specialist`, `billing_admin`, `viewer` (plus `scope` and `viewPii`).
- **Staff Recovery Actions:** Change customer role (reason required), Deactivate / Reactivate, Force re-invite (`invitePending = true`), Reset MFA (`mfaEnabled = false`), and **Unlock Last Admin** (explicit bypass of customer self-lockout protection when `activeOwnersCount <= 1`).

### 7.3 Plans, Expiring Credit Lots & Four-Eyes Approvals (`#/plans`, `#/approvals`, `Org -> Plan & credits`)
- **Plan Schema:** `name`, `currency` (`INR` / `USD`), `period` (`1_week` / `4_weeks` / `monthly` / `unlimited`), `defaultTenureDays`, `creditExpiryRule` (`end_of_period` / `rollover_30d` / `never`), `includedMinutes`, `priceInr`, `overagePolicy` (`block` / `allow` / `exempt`), `blockSizeMinutes`, `blockPriceInr`, `blockCapPerPeriod`, `warnThresholdPct1`, `warnThresholdPct2`.
- **FIFO Credit Lots:** Plan allocations and manual grants create distinct `CreditLot` records (`source`, `minutesTotal`, `minutesRemaining`, `grantedAt`, `expiresAt`, `status`: `active` | `expiring_soon` | `expired` | `consumed`). Call usage consumes **earliest-expiring lots first (FIFO)** so promotional/trial pools expire predictably without silently burning customer-bought pools first.
- **Credit & Approval Rules:**
  - Grants `<= 1,000` min (with optional explicit expiry date) apply immediately to org `minutesIncluded`, append a `manual_grant` ledger entry, and create an expiring `CreditLot`.
  - Grants `> 1,000` min and **all** `clawback` requests enter `approvals` with `status = 'pending'`.
  - Approver **must differ from requester** (`approverStaffId !== requesterStaffId`); rejection preserves balance and logs reason.

### 7.4 Billing, Margin & Exports (`#/billing`, `Org -> Billing`)
- Tracks per-org and monthly rollups: `paidMinutes`, `revenueInr`, `costTelecomInr`, `costSttInr`, `costLlmInr`, `costTtsInr`, `exemptMinutes`, `exemptCostInr`, `overageBlocks`.
- Net Margin formula: `(revenueInr - (vendorCost + exemptCostInr)) / revenueInr`.
- Real client-side/server-generated CSV export (`echo_billing_YYYY-MM.csv` and `<org>_billing_statement.csv`).

### 7.5 Data Retention & Artifact Expiry (`#/retention`, `Org -> Data retention`)
- **5 Artifact Classes (Configurable 7 / 14 / 30 / 90 / 180 / 365 days):** Recordings, Transcripts, Uploaded Sheets, Generated Exports, Call Outputs.
- **Legal Hold:** Boolean lock blocking both scheduled nightly purges and manual `Schedule purge now` runs (`status = 'blocked_legal_hold'`).
- **Preview Purge:** Dry-run artifact count prior to scheduling deletion job.

### 7.6 Support Sessions & Usage-Exempt Calling (`#/sessions`, `Org -> Agents`)
- **Session Fields:** Target `orgId`, `reason` (mandatory), `durationMin` (`15`, `30`, or `60`), `notifyAdmins` boolean.
- **Active UX:** Persistent global amber banner with live `MM:SS` countdown, `Open workspace in Echo ↗` launch link, `End session` button, `Create agent for customer` builder shortcut, and `Run test call` simulator logging `exempt_usage`.

### 7.7 Staff Roster, RBAC & Immutable Audit Log (`#/staff`, `#/audit`)
- Live top-bar `Acting as` switcher across 6 seeded Cognilix accounts spanning all 5 staff roles.
- Append-only audit log filterable by text, org, and `Only PII viewed events`, with CSV export and zero edit/delete operations.

---

## 8. Staff RBAC Matrix

| Permission Key | `super_admin` | `support` | `billing_ops` | `solutions_engineer` | `read_only` |
| :--- | :---: | :---: | :---: | :---: | :---: |
| `orgs.read` / `users.read` / `plans.read` / `billing.read` / `audit.read` / `staff.read` | Yes | Yes | Yes | Orgs/Users/Plans/Billing/Audit/Staff | Yes (PII masked) |
| `orgs.write` (create/suspend/close/settings) | Yes | No | No | No | No |
| `users.write` (role, MFA reset, re-invite, unlock last admin) | Yes | Yes | No | No | No |
| `sessions.start` (timed session + exempt test call) | Yes | Yes | No | Yes | No |
| `agents.build` (create/seed customer agents in session) | Yes | No | No | Yes | No |
| `plans.write` (create/edit catalog & assign org plans) | Yes | No | Yes | No | No |
| `credits.write` & `approvals.decide` (grant/clawback/approve) | Yes | No | Yes | No | No |
| `billing.export` & `audit.export` | Yes | No | Billing CSV | No | No |
| `retention.read` | Yes | Yes | Yes | No | Yes |
| `retention.write` (TTLs, legal hold, schedule purge) | Yes | No | No | No | No |
| `flags.read` / `analytics.read` | Yes | Yes | Analytics | Yes | Yes |
| `flags.write` / `staff.write` | Yes | No | No | No | No |

---

## 9. Backend Requirements & `/api/admin/*` Contract

All endpoints live under `/api/admin/*`, require a valid Cognilix staff Google SSO + TOTP MFA token (`max_age <= 8h`), check the Permission Key below server-side, and write an immutable Audit record on completion:

| Method & Endpoint | Permission Required | Purpose |
| :--- | :--- | :--- |
| `GET/POST /api/admin/orgs`, `PATCH /api/admin/orgs/:id` | `orgs.read` / `orgs.write` | List, provision, suspend/reactivate/close orgs |
| `GET /api/admin/users`, `PATCH .../role`, `.../active`, `.../mfa-reset`, `.../reinvite` | `users.read` / `users.write` | Cross-org user management |
| `POST /api/admin/orgs/:id/unlock-last-admin` | `users.write` | Recover locked single-owner org with mandatory reason |
| `GET/POST/PUT /api/admin/plans`, `POST /api/admin/orgs/:id/plan` | `plans.read` / `plans.write` | Plan CRUD & assignment (`now` / `next_period`) |
| `POST /api/admin/orgs/:id/credits` | `credits.write` | Direct ledger grant (`<=1000m`) or queue Approval (`>1000m` / clawback) |
| `GET /api/admin/approvals`, `POST /api/admin/approvals/:id/decide` | `approvals.decide` | Second-person review (`approver_id !== requester_id` enforced) |
| `GET /api/admin/billing`, `GET /api/admin/billing/export` | `billing.read` / `billing.export` | Org/monthly margin rollups + CSV export |
| `GET/PUT /api/admin/orgs/:id/retention`, `POST .../purge-preview`, `.../purge` | `retention.read` / `retention.write` | Artifact TTLs, Legal Hold lock, dry-run & purge trigger |
| `POST /api/admin/sessions`, `POST /api/admin/sessions/:id/end`, `POST .../test-call` | `sessions.start` | Timed support session lifecycle + `billing_exempt` call metering |
| `POST /api/admin/orgs/:id/agents` | `agents.build` | Provision customer agent draft inside active session |
| `GET /api/admin/audit`, `GET /api/admin/audit/export` | `audit.read` / `audit.export` | Immutable audit query & CSV export |
| `GET /api/admin/flags`, `PATCH /api/admin/flags/:key` | `flags.read` / `flags.write` | Phase 2 PostHog-synced feature flag targeting |

---

## 10. Frontend Requirements

- Standalone Angular 20 SPA using `@angular/router` with `withHashLocation()` and `--base-href /echo_admin_prototype/` so deep links work cleanly on static GitHub Pages hosting.
- Shared Cognilix design tokens (`ds-tokens.css`) with indigo admin accent (`#3730a3` / `#818cf8`), light/dark switch, `Intl.NumberFormat('en-IN')` currency formatting, accessible `Escape` modal dismissal, and toast feedback.
- Every disabled write button due to staff RBAC must show an explanatory hover tooltip (`Action blocked: <Role> lacks "<perm>" permission.`).
- Read-only staff (`role === 'read_only'`) must see masked emails/PII on screen.

---

## 11. User Flows

1. **Staff Sign-In & Role Enforcement:** Visit `#/login` -> Sign in with `@cognilix.ai` -> verify 6-digit MFA -> switch top-bar `Acting as` role between `Super Admin`, `Support`, `Billing Ops`, `Solutions Engineer`, and `Read Only` and verify instant button/tooltip gating & PII masking.
2. **Last-Admin Lockout Recovery:** Open `Acme Logistics` -> `Users & access` (seeded with 1 active owner) -> click `Unlock last admin` -> enter ticket verification reason -> unlock succeeds and logs audit event.
3. **Four-Eyes Credit Approval:** Switch `Acting as` to `Billing Ops` -> open `PI Industries -> Plan & credits` -> Grant `1,500` min (or Claw back `200` min) -> request routes to `#/approvals` (Approve disabled for requester) -> switch to `Super Admin` -> click `Approve` -> ledger appends entry & increases org balance.
4. **Timed Support Session & Exempt Test Call:** Open `#/sessions` -> Start `30m` session for `Moglix` -> confirm amber countdown banner stays pinned across pages -> run exempt test call -> verify `Org -> Plan & credits` ledger shows `0 (3 exempt)` customer minutes + internal cost in INR.

---

## 12. Phased Delivery

### Phase 1 — Core Admin Control Plane (Implemented in Prototype)
- Isolated Admin SPA + Staff SSO/MFA gate + 5-role Staff RBAC + Read-Only PII masking.
- Org provisioning/lifecycle, cross-org user management & Last Admin Unlock.
- Plan catalog, immutable Credits Ledger, Four-Eyes Approvals, Margin Billing & CSV exports.
- Per-artifact Data Retention, Legal Hold, Purge Preview/Jobs, Support Sessions (`billing_exempt`), and Immutable Audit Log.

### Phase 2 — PostHog Analytics, Server Feature Flags & Proactive Alerting
- **Proposed Epic & Stories (`ECH`):**
  - Integrate **PostHog** server-side & client-masked analytics SDK (`#/analytics` live embed: Org DAU, Campaign launch funnel, scrubbed transcripts/phones).
  - Server-evaluated **Feature Flags** (`#/flags`: PostHog local evaluation synced to Echo API & audio bridge with org/role/`%` targeting).
  - Customer Health Score engine + Slack/PagerDuty threshold alerts for `<20%` minute wallet or `>=10%` 7-day failure rate spikes.

---

## 13. Risks & Mitigations

| Risk | Severity | Mitigation |
| :--- | :--- | :--- |
| **Exempt-usage abuse bypassing billing** | High | Derived strictly server-side from staff identity, `org.type === 'internal'`, or verified `support_session_id`; never exposed to customer UI; exempt vendor cost tracked prominently in Margin tables. |
| **Standing backdoor via Support Sessions** | High | Strict `15/30/60m` expiry enforced server-side + client countdown; mandatory reason; optional customer email notice; `pii_viewed` audit flags. |
| **Ledger vs. Wallet drift** | High | Org balance derived/updated strictly inside transactional ledger appends (`plan_grant`, `usage`, `overage_block`, `manual_grant`, `clawback`), never ad-hoc field edits. |
| **Purge destroying litigation-bound call audio** | High | `legalHold = true` overrides both nightly cron & manual purge triggers and logs `blocked_legal_hold`. |

---

## 14. Acceptance Criteria

- Separate Angular bundle deployed cleanly at `https://theruka7.github.io/echo_admin_prototype/` with zero customer bundle admin leakage.
- All 5 staff roles enforce permission boundaries (`super_admin`, `support`, `billing_ops`, `solutions_engineer`, `read_only` with PII masking).
- Manual grants `>1,000` min and clawbacks cannot execute without a second reviewer's approval in `#/approvals`.
- Active Support Sessions show a global countdown banner, allow creating customer agents & opening Echo, and log test calls as `billing_exempt` (`0` customer min deducted, internal cost recorded).
- Retention policies block purges whenever Legal Hold is enabled and exportable CSVs work across Billing and Audit views.

---

*End of PRD.*
