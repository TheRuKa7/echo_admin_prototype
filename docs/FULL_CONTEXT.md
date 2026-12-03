# Echo Admin — Full Context Reference

| Field | Value |
| :--- | :--- |
| **Status** | Canonical Echo Admin Context & Architecture Reference |
| **Version** | 2026-12-03 |
| **Primary Path** | `docs/voice_agent_spec/ECHO_ADMIN_FULL_CONTEXT.md` |
| **Mirror in Repo** | `echo-admin-prototype/docs/FULL_CONTEXT.md` |
| **Paired PRD** | [PRD_ECHO_INTERNAL_ADMIN_CONSOLE.md](./PRD_ECHO_INTERNAL_ADMIN_CONSOLE.md) |
| **Paired Echo Reference** | [ECHO_COMPLETE_REFERENCE.md](./ECHO_COMPLETE_REFERENCE.md) |
| **Live Admin Prototype** | https://theruka7.github.io/echo_admin_prototype/ |
| **Admin Prototype Repo** | https://github.com/TheRuKa7/echo_admin_prototype |
| **Live Customer Echo Prototype** | https://theruka7.github.io/echo_prototype/ |

**Audience:** Backend/frontend engineers building production Echo Admin, PMs grooming `ECH` sprints, Security/Compliance reviewers, and coding agents needing full system context without digging across repositories.

---

## Table of Contents
1. [Executive Summary & Naming](#1-executive-summary--naming)
2. [Architecture Decision: Same Platform, Separate App](#2-architecture-decision-same-platform-separate-app)
3. [Complete Domain & Data Model](#3-complete-domain--data-model)
4. [Dual RBAC Architecture (Staff vs. Customer)](#4-dual-rbac-architecture-staff-vs-customer)
5. [Wallet Ledger, Four-Eyes Approvals & Exempt Usage (`billing_exempt`)](#5-wallet-ledger-four-eyes-approvals--exempt-usage-billing_exempt)
6. [Support Session Protocol & Workspace Debugging](#6-support-session-protocol--workspace-debugging)
7. [Artifact Data Retention & Legal Hold](#7-artifact-data-retention--legal-hold)
8. [Phase 2 Architecture: PostHog Analytics & Server Feature Flags](#8-phase-2-architecture-posthog-analytics--server-feature-flags)
9. [Prototype Implementation File Map](#9-prototype-implementation-file-map)
10. [Integration with Customer Echo & Jira `ECH` Sprint Plan](#10-integration-with-customer-echo--jira-ech-sprint-plan)

---

## 1. Executive Summary & Naming

**Echo Admin** is Cognilix's internal super-admin and customer operations portal. While external enterprise customers (e.g., **PI Industries**) and internal operating divisions (e.g., **Moglix PaaS**) sign into the **Echo Console**, Cognilix engineering, support, and finance teams operate **Echo Admin**.

### Canonical Naming
- **Echo:** Customer-facing voice AI platform (Dashboard, Campaigns, Call Logs, Call Console, Agents, Action Needed, Team, Settings).
- **Echo Admin:** Internal staff-only operations console (`STAFF CONSOLE` chrome, `#3730a3` / `#818cf8` indigo accent).
- **Clarix:** Workflow orchestration & ERP reporting layer above Echo (used by Moglix PaaS).
- **Support Session:** Timed (`15 / 30 / 60m`), reason-gated troubleshooting grant allowing staff to open a customer workspace or run `billing_exempt` QA calls without standing cross-tenant access.
- **Exempt Usage (`billing_exempt`):** Calls tagged non-billable to customer wallets (`0` minutes deducted) while recording internal Cognilix infrastructure cost (`Telecom + STT + LLM + TTS` in INR).

---

## 2. Architecture Decision: Same Platform, Separate App

### Why **Same Platform** (Shared Backend & Database)
1. **Single Source of Truth:** Organizations, user memberships, customer RBAC presets, plans, minute ledgers, agents, and call records reside in one primary datastore. Syncing a separate billing/admin database causes ledger drift and stale dial gates.
2. **One Pre-Dial Enforcement Point:** Whether a dial comes from a customer campaign, a staff QA call, or `org_cognilix`, one voice runtime gate evaluates remaining minutes vs. `billing_exempt`.
3. **Zero Canvas Duplication:** Building or debugging an agent (Prompt blocks, Input Enrichment, Visual/Script Converters, Goals, Voice Engine) reuses the live customer **Echo** UI inside an audited **Support Session** instead of maintaining two Agent Builders.

### Why **Separate App** (Isolated Angular Bundle + `/api/admin/*`)
1. **Minimize Customer Attack Surface:** Customer browsers never download admin routes, internal telemetry schemas, or approval workflows.
2. **Independent Auth Posture:** Staff authenticate strictly via Cognilix Google Workspace (`@cognilix.ai`) + mandatory 6-digit MFA + optional corporate IP allowlist + `8h` session expiry—without adding friction to customer OTP/SSO flows.
3. **Isolated Staff vs. Customer Roles:** A staff role (`billing_ops`, `solutions_engineer`, `super_admin`) can never collide with or leak into a customer role (`org_owner`, `campaign_manager`, `viewer`).
4. **Decoupled Release Cadence:** Staff ops tooling can ship multiple times per day without risking customer campaign stability.

---

## 3. Complete Domain & Data Model

All 14 core collections modeled in `src/app/data/models.ts` and seeded at enterprise scale in `src/app/data/seed.ts` (65 organizations including Moglix, PI Industries, Cognilix Internal, Acme Logistics, Zenith Pharma; 140 user memberships; persisted in demo under `localStorage['echo_admin_v2']`):

| Entity | Key Fields | Purpose / Constraints |
| :--- | :--- | :--- |
| **`Org`** | `id`, `name`, `domains[]`, `type` (`customer`\|`internal`\|`trial`), `status` (`active`\|`trial`\|`suspended`\|`closed`), `ssoMode`, `planId`, `accountOwnerStaffId`, `accessValidUntil` (`YYYY-MM-DD\|null`), `onExpiryAction` (`block_dial`\|`suspend_workspace`\|`auto_renew`), `minutesIncluded`, `minutesUsed`, `autoTopUp`, `calls7d`, `failureRate7d`, `lastAdminUnlocked` | Core tenants (`org_moglix`, `org_pi`, `org_cognilix`, `org_acme` expiring in 3d, `org_zenith` expired & suspended) + 60 realistic customer/trial orgs for scale testing. |
| **`Plan`** | `id`, `name`, `currency`, `period`, `defaultTenureDays`, `creditExpiryRule` (`end_of_period`\|`rollover_30d`\|`never`), `includedMinutes`, `priceInr`, `overagePolicy` (`block`\|`allow`\|`exempt`), `blockSizeMinutes`, `blockPriceInr`, `blockCapPerPeriod`, `warnThresholdPct1`, `warnThresholdPct2` | Commercial packages (`Trial` 7d, `PI UAT` 7d, `PI Phase 1` 28d, `PI Monthly` 30d, `Moglix Enterprise` 30d + rollover, `Internal Unlimited`). |
| **`CreditLot`** | `id`, `orgId`, `source` (`plan`\|`grant`\|`overage`), `label`, `minutesTotal`, `minutesRemaining`, `grantedAt`, `expiresAt`, `status` (`active`\|`expiring_soon`\|`expired`\|`consumed`) | Time-bound minute pools consumed FIFO (earliest expiry first); shown on `Org -> Plan & credits`. |
| **`CustomerUser`** | `id`, `name`, `email`, `orgId`, `role` (7 Echo presets), `scope` (`'all'` or group/agent), `viewPii`, `active`, `mfaEnabled`, `invitePending`, `lastActive` | 20 seeded memberships including multi-org consultant (`aarav.bose@partnerops.in` in Moglix + PI) and single-owner `org_acme` to test Last Admin recovery. |
| **`LedgerEntry`** | `id`, `orgId`, `kind` (`plan_grant`\|`usage`\|`overage_block`\|`manual_grant`\|`clawback`\|`exempt_usage`), `minutesDelta`, `exemptMinutes`, `amountInr`, `internalCostInr`, `actor`, `reason`, `timestamp` | Append-only financial truth. `exempt_usage` always records `minutesDelta = 0`, `exemptMinutes > 0`, and `internalCostInr > 0`. |
| **`MonthlyUsage`** | `orgId`, `month`, `paidMinutes`, `revenueInr`, `costTelecomInr`, `costSttInr`, `costLlmInr`, `costTtsInr`, `exemptMinutes`, `exemptCostInr`, `overageBlocks` | 6-month rollup (2026-07 to 2026-12) powering Org Billing charts and cross-org margin CSV exports. |
| **`RetentionPolicy`** | `orgId`, `recordingsDays`, `transcriptsDays`, `uploadsDays`, `exportsDays`, `callOutputsDays`, `legalHold`, `updatedAt`, `updatedBy` | Artifact-level TTLs (`7`–`365` days) plus Legal Hold lock. |
| **`PurgeJob`** | `id`, `orgId`, `orgName`, `status` (`scheduled`\|`completed`\|`blocked_legal_hold`), `itemsDeleted`, `artifactsSummary`, `scheduledBy`, `runAt` | Immutable record of scheduled/triggered retention purges. |
| **`StaffMember`** | `id`, `name`, `email`, `role` (`super_admin`\|`support`\|`billing_ops`\|`solutions_engineer`\|`read_only`), `active`, `lastLogin` | 6 Cognilix staff accounts used in the top-bar `Acting as` switcher. |
| **`ApprovalItem`** | `id`, `orgId`, `kind` (`manual_grant`\|`clawback`), `minutes`, `reason`, `requesterStaffId`, `requesterName`, `requestedAt`, `status`, `decidedByName`, `decidedAt`, `decisionNote` | Four-eyes approval queue. Enforces `requesterStaffId !== activeStaffId`. |
| **`SupportSession`** | `id`, `orgId`, `staffId`, `staffName`, `reason`, `durationMin` (`15`\|`30`\|`60`), `notifyAdmins`, `startedAt`, `expiresAt`, `endedAt`, `status` (`active`\|`ended`\|`expired`), `testCallsRun` | Auto-expires via 1s timer tick and appends `support_session.expired` audit entry. |
| **`OrgAgent`** | `id`, `orgId`, `name`, `template`, `engine`, `status`, `createdByStaff`, `updatedAt` | Mirrors customer agents (`Saaniya OMT Acceptance`, `Priya Packaging Follow-up`, etc.) + staff-created agents. |
| **`AuditEntry`** | `id`, `actor`, `actorRole`, `action`, `orgId`, `orgName`, `target`, `reason`, `piiViewed`, `timestamp` | Append-only audit stream exported via `echo_admin_audit_log.csv`. |
| **`FeatureFlag`** | `key`, `name`, `description`, `enabled`, `targetOrgIds[]`, `targetRoles[]`, `rolloutPct`, `updatedBy`, `updatedAt` | Phase 2 PostHog-backed flags (`gemini_4_live_sts`, `visual_converter_scripts`, `input_enrichment_fanout`, `auto_overage_slack_alert`, `posthog_session_replay_masked`). |

---

## 4. Dual RBAC Architecture (Staff vs. Customer)

Echo cleanly separates **Internal Staff Permissions** (managed inside Echo Admin `#/staff`) from **Customer Workspace Permissions** (managed inside Customer Echo `Team` + audited/rescued via Echo Admin `#/users` and `Org -> Users & access`):

1. **Internal Staff Roles (5 roles × 21 permissions):**
   - `super_admin`: All 21 permissions (`orgs.*`, `users.*`, `sessions.*`, `agents.*`, `plans.*`, `credits.*`, `approvals.*`, `billing.*`, `retention.*`, `audit.*`, `staff.*`, `flags.*`, `analytics.*`).
   - `support`: `orgs.read`, `users.read/write`, `sessions.start`, `plans.read`, `billing.read`, `retention.read`, `audit.read`, `staff.read`, `flags.read`, `analytics.read`.
   - `billing_ops`: `orgs.read`, `users.read`, `plans.read/write`, `credits.write`, `approvals.decide`, `billing.read/export`, `retention.read`, `audit.read`, `staff.read`, `analytics.read`.
   - `solutions_engineer`: `orgs.read`, `users.read`, `sessions.start`, `agents.build`, `plans.read`, `billing.read`, `audit.read`, `staff.read`, `flags.read`, `analytics.read`.
   - `read_only`: All `.read` permissions except PII — **UI & API automatically mask customer emails/phones (`mock-store.service.ts -> maskEmail()`).**
2. **Customer Workspace Roles (7 presets across 9 entities):**
   - `org_owner`, `ops_admin`, `agent_designer`, `campaign_manager`, `followup_specialist`, `billing_admin`, `viewer` (enforced across `overview`, `metrics`, `call_console`, `call_logs`, `agents`, `campaigns`, `action_needed`, `team`, `settings`, with per-user agent/group `scope` and `viewPii`).
   - **Customer Self-Lockout Guard vs. Staff Rescue:** Inside Echo, the last `org_owner` cannot demote or remove themselves (`409`). Inside Echo Admin, `support` and `super_admin` can invoke **`Unlock last admin`** (requiring a verification reason) to restore owner access and log `org.last_admin.unlocked`.

---

## 5. Wallet Ledger, Four-Eyes Approvals & Exempt Usage (`billing_exempt`)

```mermaid
flowchart LR
  ACT[Action: Plan Assign / Call End / Support Test / Staff Grant] --> CHK{Is Exempt?}
  CHK -->|org.type == internal OR staff actor OR active support_session| EX[Ledger: exempt_usage · customerMin=0 · log internalCostInr]
  CHK -->|No| KIND{Adjustment Type?}
  KIND -->|Call usage / Plan grant / Overage block| LED1[Append Ledger Entry + Update Org Balance]
  KIND -->|Manual Grant <= 1000m| LED1
  KIND -->|Manual Grant > 1000m OR Clawback| APR[Queue in Approvals Status=Pending]
  APR -->|Second Staff != Requester Approves| LED1
```

- **Metering Rule:** Customer calls deduct `ceil(connected_seconds / 60)` minutes (`0` for unanswered, busy, failed).
- **Cost Economics:** Every call records Cognilix vendor spend across 4 components: `Telecom` + `STT` + `LLM` + `TTS` (~₹3.50/min blended benchmark in demo), enabling exact gross margin visibility even on `billing_exempt` internal dogfooding and pre-sales POCs.

---

## 6. Support Session Protocol & Workspace Debugging

1. **No Implicit Access:** Opening an org in Echo Admin shows health/audit/billing metadata only; it never grants live console write tokens by default.
2. **Initiating a Session:** Staff click `Start support session`, supply a mandatory `reason`, pick TTL (`15m`, `30m`, or `60m`), and optionally notify customer org admins.
3. **Runtime Signals:**
   - Persistent top amber banner across every page in Echo Admin (`Active Support Session: <Org> · Expires in MM:SS · billing_exempt`).
   - `Open workspace in Echo ↗` launches `https://theruka7.github.io/echo_prototype/` for live Agent Canvas / Converter / Call Console inspection.
   - `Create agent for customer` scaffolds draft agents directly in the org's `OrgAgent` list (`createdByStaff`).
   - `Run test call` executes/simulates an exempt diagnostic dial (`billing_exempt`), logging `support_session.test_call_exempt` with `piiViewed = true`.
4. **Termination:** Automatic expiry tick marks the session `expired` when `Date.now() >= expiresAt` and writes `support_session.expired` to Audit; staff may click `End session` earlier.

---

## 7. Artifact Data Retention & Legal Hold

- **Configured per org (`RetentionPolicy`):** Recordings, Transcripts, Uploaded Sheets, Generated Exports, and Call Outputs each maintain independent day TTLs (`7` to `365+` days).
- **Execution Safety:**
  - `Preview purge` computes exact eligible record counts without mutating data.
  - `Legal Hold` overrides **both** scheduled nightly cron jobs and manual `Schedule purge now` actions, logging `blocked_legal_hold` (`itemsDeleted = 0`) and alerting admins.

---

## 8. Phase 2 Architecture: PostHog Analytics & Server Feature Flags

1. **Product Analytics (`#/analytics`):** PostHog tracks org-level DAU, session counts, and campaign launch funnels (`Modal Open -> Upload/Convert -> Validation Pass -> Dial Completed`), with a hard pre-ingestion sanitizer scrubbing phone numbers, contact names, Aadhaar/PAN/GSTIN numbers, and raw transcripts.
2. **Feature Flags (`#/flags`):** Managed in Echo Admin and backed by PostHog local flag evaluation inside Echo's backend API & voice bridge (`targetOrgIds`, `targetRoles`, `rolloutPct` slider `0–100%`). Customer clients receive resolved boolean evaluations only; all flag mutations append to Audit Log.

---

## 9. Prototype Implementation File Map

All source code lives in `C:\rushilProcess\PMProcesses\Products\echo-admin-prototype`:

| File | Responsibility |
| :--- | :--- |
| `src/ds-tokens.css` & `src/styles.css` | Shared Cognilix tokens + indigo admin accent, quiet status dots, quick chips, `Actions ▾` dropdown menus, command palette |
| `src/app/shared/command-palette.component.ts` | Global `⌘K` / `Ctrl+K` quick jump across 65+ orgs, 140+ users, plans & pages |
| `src/app/shared/org-picker.component.ts` | Searchable typeahead org selector (`single` & `multi` chip modes) replacing unscalable dropdowns/checkboxes |
| `src/app/shared/pager.component.ts` | Reusable pagination bar (`15 / 25 / 50` rows/page) across Orgs, Users, Billing, Retention, Ledger, Audit |
| `src/app/app.config.ts` & `src/app/app.routes.ts` | Hash routing (`withHashLocation()`) + `authGuard` across all 14 routes |
| `src/app/data/models.ts` & `src/app/data/seed.ts` | Scale-seeded models (`Org`, `Plan`, `CreditLot`, `CustomerUser`, etc.), tenure defaults, 5×21 staff RBAC matrix |
| `src/app/data/mock-store.service.ts` | Angular signals store (`echo_admin_v2`), expiry & FIFO lot helpers (`daysUntil`, `extendOrgAccess`, `orgCreditLots`), RBAC guards |
| `src/app/layout/shell.component.ts` | Grouped left sidebar (`Operate`, `Commercial`, `Governance`, `Phase 2 Preview`), `STAFF CONSOLE` topbar, `Acting as` switcher, dark mode, session banner, toasts |
| `src/app/pages/login.component.ts` | `@cognilix.ai` Google SSO -> 6-digit MFA flow |
| `src/app/pages/overview.component.ts` | Cross-org KPIs, low-balance/failure/suspended/plan alerts, recent audit table |
| `src/app/pages/orgs.component.ts` & `org-detail.component.ts` | Orgs directory + 8-tab Org workspace (`Overview`, `Users & access`, `Plan & credits`, `Billing`, `Data retention`, `Agents`, `Sessions & audit`, `Settings`) |
| `src/app/pages/users.component.ts` | Global cross-org user search & recovery |
| `src/app/pages/support-sessions.component.ts` | Timed support session launcher, active session panel, exempt test calls, agent builder, session history |
| `src/app/pages/plans.component.ts` & `billing.component.ts` & `approvals.component.ts` | Plan CRUD, cross-org margin billing + CSV export, 4-eyes approval queue |
| `src/app/pages/retention.component.ts` & `audit.component.ts` & `staff.component.ts` | Retention policy overview + purge log, immutable filterable Audit Log + CSV, Staff roster + RBAC matrix |
| `src/app/pages/flags.component.ts` & `analytics.component.ts` | Phase 2 PostHog-backed Feature Flags & PII-masked Product Analytics |
| `.github/workflows/pages.yml` | GitHub Actions CI build (`ng build --configuration production --base-href /echo_admin_prototype/`) + `actions/deploy-pages@v4` |

---

## 10. Integration with Customer Echo & Jira `ECH` Sprint Plan

Echo Admin directly complements the customer-facing capabilities planned across `ECH`:

| Echo Customer Feature (`ECH`) | Complementary Echo Admin Control |
| :--- | :--- |
| **`ECH-109`, `ECH-110` (Workspace Access 1/2 & 2/2)** | Echo Admin removes `platform_admin` / internal ops routes from Echo completely and manages org provisioning & SSO domains safely. |
| **`ECH-194` (9-Entity Customer RBAC & Invites)** | Echo Admin provides cross-org support visibility, forced re-invites, MFA resets, and `Unlock last admin` rescue. |
| **`ECH-191`, `ECH-16` (Plan, Minutes & Cost Analytics)** | Echo Admin owns the Plan Catalog (`PI UAT`, `PI Phase 1`, `PI Monthly`, `Moglix Enterprise`), four-eyes Credit Approvals, margin ledger, and `billing_exempt` internal test exclusions. |
| **`ECH-77` (External Access Security & PII)** | `read_only` staff role masks PII; `pii_viewed` flags audit every staff PII view; per-org Artifact Retention + Legal Hold govern recording/transcript expiry. |
| **`ECH-33`, `ECH-192`, `ECH-61`, `ECH-62` (Voice Engine, Gemini 4, Saaniya, Priya)** | Solutions Engineers run pre-launch QA parity tests & build customer agents via timed **Support Sessions** without charging customer minutes. |

---

*End of Full Context Reference.*
