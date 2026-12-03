# Echo Admin Prototype

Standalone internal super-admin & operations console prototype for **Echo** (`Cognilix`), sharing Echo's conceptual backend, ledger, and RBAC model while keeping all staff operations isolated in a dedicated app.

- **Live Demo:** https://theruka7.github.io/echo_admin_prototype/
- **Customer Console Prototype:** https://theruka7.github.io/echo_prototype/
- **Product Requirements Document:** [docs/PRD.md](docs/PRD.md)
- **Full System Context & Architecture Reference:** [docs/FULL_CONTEXT.md](docs/FULL_CONTEXT.md)

## Features Included
- **Staff Auth & RBAC:** Google Workspace (`@cognilix.ai`) SSO + 6-digit MFA gate, live `Acting as` switcher across 5 staff roles (`super_admin`, `support`, `billing_ops`, `solutions_engineer`, `read_only`).
- **Organizations & Health:** Directory with create/suspend/reactivate/close workflows, SSO & domain settings, alerts, and 7-day call/failure health metrics.
- **Cross-Org Users & Recovery:** Global search across memberships, role/scope/`view_pii` updates, MFA reset, forced re-invite, and **Unlock Last Admin**.
- **Plans, Credits & Four-Eyes Approvals:** Plan catalog, Stripe-style immutable ledger, minute grants (`>1,000` min -> approval queue) & clawbacks (second-person approval required).
- **Billing & Margin Tracking:** 6-month org & cross-org revenue vs. vendor cost (`Telecom + STT + LLM + TTS`), overage blocks, exempt-usage cost visibility, and CSV export.
- **Data Retention & Purge:** Per-artifact retention TTLs (recordings, transcripts, uploads, exports, call outputs), legal holds, purge previews, and purge jobs log.
- **Support Sessions & Exempt Calling:** Timed support sessions (`15 / 30 / 60 min`) with persistent amber banner, agent creation, "Open workspace in Echo" launch, and `billing_exempt` test calls (`0` customer minutes deducted, internal cost logged).
- **Immutable Audit Log & Phase 2 Preview:** Exportable append-only audit log + PostHog-backed Feature Flags (org/role/% targeting) and PII-masked Product Analytics.

## Run Locally
```bash
npm install
npx ng serve
```

## Production Build (GitHub Pages base-href)
```bash
npx ng build --configuration production --base-href /echo_admin_prototype/
```
