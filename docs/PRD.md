# PRD: Echo Admin (Internal Super-Admin & Operations Console)

**Product:** Echo Admin  
**Feature:** Internal staff super-admin console for cross-org RBAC & user access, plans & minute credits, billing margin tracking, data retention, support sessions, exempt usage, audit, and Phase 2 PostHog flags/analytics  
**Status:** Draft · 3 Dec 2026  
**Live Prototype:** https://theruka7.github.io/echo_admin_prototype/

**Scope note:** Echo Admin is a **separate frontend application** built on **Echo's existing backend, database, and auth system** (not a separate platform). Customer workspaces (`Echo`) remain isolated per org; Cognilix staff manage customers, billing, compliance, and live troubleshooting from Echo Admin and enter customer workspaces strictly via time-boxed, audited **Support Sessions**.

---

## 1. Problem

As Echo scales beyond Moglix to external enterprise customers (starting with PI Industries), internal Cognilix teams (`Support`, `Billing Ops`, `Solutions Engineering`, `Super Admin`) have no safe, dedicated internal control plane:

1. **Risky co-location inside the customer bundle:** Today, `platform_admin` checks, `Metrics -> Internal` telemetry, workspace switching, and `PATCH /api/admin/users/:user/agent-admin` ship inside the customer Angular bundle gated mainly by client route guards.
2. **No cross-org account & last-admin recovery:** Customer admins who lock out the last `org_owner`, misconfigure SSO domains, or lose an invite token have no self-contained staff rescue workflow.
3. **Plans, minutes & financial adjustments lack controls:** Manual minute grants or clawbacks happen ad-hoc in DB/scripts without four-eyes approval (`> 1,000 min` grants or clawbacks), reason capture, or an append-only financial ledger tracking Echo's underlying vendor cost (`telecom + STT + LLM + TTS`) vs. billed revenue.
4. **No visibility or control over non-billable usage:** Calls run by Cognilix staff, internal dogfood orgs, or support debugging sessions risk deducting customer minute balances unless explicitly tagged `billing_exempt` with actor + reason.
5. **No per-org artifact expiration & legal hold:** Compliance requires deterministic retention windows (recordings, transcripts, uploads, exports, call outputs) plus legal-hold overrides and purge job audit trails.

---

## 2. Solution

**Same Platform, Separate App:** Echo Admin shares Echo's core database, wallet ledger, RBAC engine, and calling runtime so rules are enforced in **one place**, while shipping as a separate staff-only Angular frontend on its own origin (`admin.echo...` / `theruka7.github.io/echo_admin_prototype/`) backed by `/api/admin/*`.

| Layer | Choice | Why |
| :--- | :--- | :--- |
| **Frontend App** | **Separate App (`Echo Admin`)** | Shrinks customer attack surface (zero admin routes/JS in customer bundle), enforces `@cognilix.ai` Google Workspace SSO + mandatory 6-digit MFA + IP allowlist + 8h sessions without complicating customer login, keeps staff roles separate from customer roles, and lets internal tooling deploy daily without risking customer releases. |
| **Backend & Data** | **Same Echo Platform + `/api/admin/*` prefix** | Single source of truth for orgs, users, plans, minute ledgers, retention policies, agents, and call records. Syncing two platforms causes billing drift. Exempt calling (`billing_exempt`) becomes a deterministic tag in the core metering path rather than a second billing system. |
| **Agent Debug & Build** | **Time-Boxed Support Sessions into Customer Console** | Staff never rebuild a duplicate Agent Canvas. Starting an audited support session lets staff open Echo in a clearly badged session, build/debug agents, and run test calls whose minutes are exempt from the customer's wallet. |

### Fixed decisions (ratified 3 Dec 2026)

1. **No standing cross-org access for support/engineering:** Staff enter a customer workspace **only** through an explicit Support Session (reason required, `15 / 30 / 60 min` expiry, optional customer notification, persistent amber banner, full audit log).
2. **Exempt usage (`billing_exempt`) is server-derived:** Never a customer toggle. Triggered strictly by `org.type === 'internal'`, staff actor, or active `support_session_id`. Customer minute deduction = `0`; Cognilix internal vendor cost (`INR`) is still recorded on the ledger for margin tracking.
3. **Four-eyes approval on sensitive wallet changes:** Any manual minute grant above `1,000` minutes or any clawback creates a pending approval; the requester cannot self-approve (`approver !== requester`).
4. **Immutable audit trail:** Append-only across every staff action, including explicit `pii_viewed` markers whenever an admin views unmasked phone numbers, transcripts, or exports.
5. **Visual separation:** Deep indigo admin accent (`#3730a3` light / `#818cf8` dark) + persistent `STAFF CONSOLE` top-bar pill so staff never mistake Echo Admin for a customer workspace.

### Out of scope for Phase 1

1. Building a duplicate drag-and-drop Agent Builder or Call Console inside Echo Admin (handled via Support Session launch into Echo).
2. Automated customer self-serve credit card checkout or PDF GST invoice rendering in-browser (CSV billing exports ship in Phase 1).
3. Automated PostHog SaaS pipeline sync in Phase 1 (shipped as interactive Phase 2 preview screens in prototype; live PostHog + server flag SDK scheduled in Phase 2).

---

## 3. Prod vs. Prototype & Competitor Reference

| Capability | Echo Production Today | Echo Admin Prototype (`theruka7.github.io/echo_admin_prototype/`) | Competitor / Market Benchmark |
| :--- | :--- | :--- | :--- |
| **Admin Separation** | Scattered `platform_admin` checks & `Metrics -> Internal` inside customer bundle | Standalone app, `@cognilix.ai` SSO + 6-digit MFA gate, indigo `STAFF CONSOLE` chrome, top-bar `Acting as` staff RBAC switcher | **Retell / Vapi:** Dedicated internal operator consoles isolated from customer dashboards |
| **Account & User Recovery** | One partial `/api/admin/users/:user/agent-admin` route | Full cross-org org directory, global user search across memberships, MFA reset, forced re-invite, and Unlock Last Admin workflow | Internal customer-success portals in B2B SaaS |
| **Plans, Credits & Margin** | No internal admin billing or exempt tracking | Full Plan catalog, per-org credits + 4-eyes Approvals (`>1,000` min / clawbacks), Stripe-style immutable ledger, 6-month revenue vs. telecom/STT/LLM/TTS margin view | **Stripe Billing Ledger / Vapi Credits:** Immutable credit/debit ledger + approval workflows |
| **Data Expiry & Support Sessions** | Ad-hoc scripts | Per-artifact retention (`7–365` days), Legal Hold toggle, Purge preview & jobs log; timed Support Sessions with exempt test calls & live amber banner | **Enterprise SaaS Support Impersonation:** Reason-gated, time-limited, customer-notified sessions |
| **Feature Flags & Product Analytics** | Env vars / code flags | Phase 2 preview screens: PostHog-backed flag targeting (org / role / `%` rollout) & funnel/DAU analytics with PII masked | **PostHog:** Environment feature flags + PII-scrubbed product funnels & replay |

---

## 4. Personas

| Persona | Role Key | Primary Needs |
| :--- | :--- | :--- |
| **Super Admin** | `super_admin` | Full workspace, org lifecycle (create/suspend/close), staff management, approvals, legal holds, and emergency unlocks |
| **Support** | `support` | Fast customer troubleshooting: read orgs, manage user access/MFA/unlocks, run timed support sessions, inspect retention & audit |
| **Billing Ops** | `billing_ops` | Manage Plan catalog, assign org plans, process/approve minute grants & clawbacks, export monthly billing & margin CSVs |
| **Solutions Engineer** | `solutions_engineer` | Enter workspaces via Support Sessions to configure agents/converters (`Priya`, `Saaniya`) and run `billing_exempt` QA test calls |
| **Read-Only Auditor** | `read_only` | Inspect org health, billing, retention, approvals, and audit trails with **PII masked** (`0` write actions) |

---

## 5. Goals

1. Isolate all staff-only operations cleanly out of customer bundles while keeping one shared backend ledger and RBAC engine.
2. Eliminate billing disputes via an immutable minute ledger separating paid usage, overage blocks, manual grants/clawbacks, and `billing_exempt` internal calls.
3. Enforce four-eyes accountability (`>1,000` min grants & all clawbacks) and mandatory reason capture on every sensitive mutation.
4. Provide fast, auditable onboarding & rescue flows (create org, fix SSO/domains, unlock last org owner, create agents & run exempt test calls in support sessions).
5. Guarantee enterprise data hygiene via configurable artifact TTLs, legal holds, and purged-record reporting.

---

## 6. Architecture

```mermaid
flowchart LR
  subgraph StaffBrowser["Staff Browser (Google SSO @cognilix.ai + MFA + 8h Session)"]
    ADM["Echo Admin App (/echo_admin_prototype/)"]
  end

  subgraph CustomerBrowser["Customer Browser"]
    CON["Echo Console (/echo_prototype/)"]
  end

  ADM -->|"/api/admin/* (Staff RBAC + Audit Interceptor)"| BFF["Shared Echo Backend API"]
  CON -->|"/api/* (Org Tenancy + Customer RBAC)"| BFF

  BFF --> DB[("Shared DB: Orgs, Users, Plans, Wallet Ledger, Policies, Sessions, Audit")]
  BFF --> BRIDGE["Voice Runtime (Meters ceil_sec_60 or tags billing_exempt)"]

  ADM -->|"1. Start Support Session (reason, TTL, notify)"| BFF
  ADM -.->|"2. Launch with ?support_session=tok (Persistent Amber Banner)"| CON
```

---

## 7. Feature Areas

### 7.1 Organizations & Health (`#/orgs`, `#/orgs/:id`)
- Filterable directory (`customer`, `internal`, `active`, `trial`, `suspended`), low-balance & failure-rate indicators, quick create (`name`, `domain`, `type`, `plan`, `account_owner`).
- Lifecycle controls in Org Settings: update domains, SSO mode (`Google` / `Entra` / `Email+OTP`), account owner, and `Suspend` / `Reactivate` / `Close` with typed-org-name confirmation and mandatory reason.

### 7.2 Cross-Org User & Access Management (`#/users`, `Org -> Users & access`)
- Global search across all org memberships; inspect role (`org_owner`, `ops_admin`, `agent_designer`, `campaign_manager`, `followup_specialist`, `billing_admin`, `viewer`), scope, and `view_pii` flag.
- Support actions: change role, deactivate/reactivate, force re-invite, reset MFA, and **Unlock Last Admin** (explicit bypass of customer self-lockout guard with mandatory reason & audit entry).

### 7.3 Plans, Credits & Four-Eyes Approvals (`#/plans`, `#/approvals`, `Org -> Plan & credits`)
- Plan catalog defining currency (`INR`/`USD`), billing period, included minutes, base price, overage policy (`block` vs. `allow` auto-blocks with cap), and `80%`/`95%` warning thresholds.
- Assign/change org plan (`effective now` or `next billing cycle`); Grant or Claw Back minutes with required reason. Grants `> 1,000` min and **all** clawbacks route to `#/approvals`, where a **different** staff member must approve before applying the ledger row.

### 7.4 Billing & Margin Tracking (`#/billing`, `Org -> Billing`)
- 6-month org & cross-org rollups showing Paid Minutes, Revenue (`₹`), Cognilix Cost (`Telecom + STT + LLM + TTS`), Gross Margin (`%`), Overage Blocks consumed, Exempt Minutes (tracked purely as internal cost), and real CSV invoice/usage export.

### 7.5 Artifact Data Retention & Purge (`#/retention`, `Org -> Data retention`)
- Configurable retention (`7 / 30 / 90 / 180 / 365` days or custom) per artifact class: **Recordings**, **Transcripts**, **Uploaded Sheets**, **Exports**, and **Call Outputs**.
- Per-org **Legal Hold** switch blocking all automated/scheduled purges, **Preview Purge** dry-run item counts, and scheduled Purge Jobs log.

### 7.6 Support Sessions & Usage-Exempt Calling (`#/sessions`)
- Modal requiring target Org, Reason, Duration (`15 / 30 / 60 min`), and `Notify customer admins` toggle.
- Active session renders a global persistent amber countdown banner across the console, lets staff open Echo in a new tab (`https://theruka7.github.io/echo_prototype/`), scaffold an agent directly for the customer (`Create agent for customer`), or execute a simulated test call recorded as `exempt_usage` (`0` customer minutes deducted; internal cost logged).

### 7.7 Immutable Audit Log (`#/audit`)
- Append-only event stream filterable by Actor, Org, Action, Date, and PII-viewed indicator, with CSV export and zero edit/delete actions.

---

## 8. Staff RBAC Matrix

| Permission | `super_admin` | `support` | `billing_ops` | `solutions_engineer` | `read_only` |
| :--- | :---: | :---: | :---: | :---: | :---: |
| Read orgs, billing, audit, plans | Yes | Yes | Yes | Orgs / Sessions / Agents | Yes (PII masked) |
| Create / suspend / close orgs | Yes | No | No | No | No |
| Manage customer users / MFA / unlock admin | Yes | Yes | No | No | No |
| Start support session & run exempt test call | Yes | Yes | No | Yes | No |
| Build/seed customer agents in session | Yes | Yes | No | Yes | No |
| Create/edit Plans & assign org plans | Yes | No | Yes | No | No |
| Grant / clawback minutes & approve queue | Yes | No | Yes | No | No |
| Edit data retention & legal hold | Yes | Read only | No | No | No |
| Manage Staff, Roles & Feature Flags | Yes | No | No | No | No |

---

## 9. Backend Requirements

- Expose isolated `/api/admin/*` routes authenticated via Cognilix Google Workspace SSO + TOTP MFA + optional corporate IP allowlist + `8h` sliding expiry.
- Enforce staff RBAC server-side with `approver_id !== requester_id` check on `POST /api/admin/approvals/:id/decide`.
- Tag calls automatically as `billing_exempt = true` (skipping customer minute deduction while recording `internal_cost_inr`) whenever `org.type === 'internal'`, actor is staff, or an active `support_session_id` is present.
- Provide transactional wallet ledger writes, retention dry-run & purge workers (respecting `legal_hold`), append-only audit persistence, and server-side Feature Flag evaluation (`Phase 2`).

---

## 10. Frontend Requirements

- Ship standalone Angular 20 app (`hash routing`) sharing Cognilix `--ds-*` tokens with `#3730a3` / `#818cf8` admin accent and `STAFF CONSOLE` pill.
- Provide `Acting as` staff RBAC switcher (for prototype verification) disabling unauthorized actions cleanly with explanatory tooltips.
- Enforce confirmation modals + mandatory reason fields on destructive/financial mutations, `Intl.NumberFormat('en-IN')` currency formatting, accessible `Escape` modal dismissal, and toast feedback.

---

## 11. User Flows

1. **Staff Sign-In:** Staff visits Echo Admin -> signs in via `@cognilix.ai` Google Workspace -> enters 6-digit MFA -> lands on `Overview` showing alerts & pending approvals.
2. **Rescue Locked Customer Owner:** `Support` opens `Org Detail -> Users & access` (or global `#/users`) -> clicks `Unlock last admin` -> enters reason -> confirms -> customer owner recovers access; audit log captures actor + reason.
3. **Four-Eyes Credit Grant:** `Billing Ops` opens `PI Industries -> Plan & credits` -> grants `1,500` minutes with reason `"Q1 pilot extension"` -> queued in `#/approvals` -> second staff (`Super Admin`) opens `Approvals` and clicks `Approve` -> ledger updates PI wallet immediately.
4. **Exempt Agent Debugging:** `Solutions Engineer` starts a `30 min` Support Session for `Moglix` (reason `"Tune Saaniya OMT retry prompt"`) -> amber session banner pins across top -> creates test agent & runs exempt test call -> `0` Moglix minutes deducted, Cognilix vendor cost logged (`₹14.50`), audit entry appended -> ends session.

---

## 12. Phased Delivery

### Phase 1 (Core Admin & Operations — In Live Prototype)
- Isolated Admin UI shell, Staff SSO+MFA login flow, 5-role Staff RBAC, Orgs & Settings lifecycle, Global & Per-Org User Management, Plans & Credit Approvals Ledger, Margin & CSV Billing Exports, Retention TTLs & Legal Hold, Timed Support Sessions + Exempt Calling, Immutable Audit Log.

### Phase 2 (PostHog Analytics, Feature Flags & Proactive Alerts — Previewed in Prototype)
- Live **PostHog** integration with server-side PII masking on replays & events (`#/analytics`: Org DAU, Campaign Launch Funnel).
- Server-evaluated **Feature Flags** backed by PostHog (`#/flags`: target by org list, customer role, and `%` rollout slider).
- Automated customer health scores and Slack/PagerDuty alerting on failure spikes or `<20%` remaining minutes.

---

## 13. Risks & Mitigations

| Risk | Mitigation |
| :--- | :--- |
| **Exempt-usage abuse bypassing billing** | Exemption derived strictly on server from staff claim, `internal` org type, or active `support_session_id` (never a customer UI setting); internal vendor cost logged for margin review. |
| **Support sessions used as standing backdoor** | Auto-expiring timers (`15/30/60m`), mandatory reason, optional customer admin email notification, visible amber session banner, and `pii_viewed` audit flags. |
| **Wallet ledger drift** | No direct balance overwrites in DB; all plan grants, usage, overage blocks, manual grants, clawbacks, and exemptions append signed ledger entries inside DB transactions. |
| **PII leakage to read-only or analytics tools** | `read_only` staff role enforces server PII masking; PostHog SDK strips phone/name/transcript text before event ingestion. |

---

## 14. Acceptance Criteria

- Staff can sign in through `@cognilix.ai` + MFA, switch/view any org safely without leaking Echo Admin routes into customer Echo bundles.
- Grants `> 1,000` minutes or any clawbacks require second-person approval before updating the org ledger.
- Test calls executed inside Support Sessions or internal orgs record `0` customer minute deduction and log exact Cognilix internal vendor cost (`billing_exempt`).
- Every destructive action, role change, unlock, purge, and support session records an immutable audit row exportable to CSV.
- All Phase 1 & Phase 2 screens operate cleanly at `https://theruka7.github.io/echo_admin_prototype/`.

---

*End of PRD.*
