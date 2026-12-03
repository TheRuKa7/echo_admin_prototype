# Echo Admin — E2E Screen & Logic Audit (2026-12-03)

**Target:** https://theruka7.github.io/echo_admin_prototype/ (live build) + source in `src/app/`.
**Method:** signed in as `rushil@cognilix.ai` (super_admin), walked all 14 routes and read each page's rendered text; read `mock-store.service.ts`, `auth.guard.ts` and the page components for logic and permission rules.
**Not covered:** visuals and dark mode (screenshots timed out in the browser pane), mobile widths, and clicking every modal on every org-detail tab.

Severity: **P0** = the control doesn't work (wrong money or access result) · **P1** = wrong or misleading data · **P2** = UX/consistency.

---

## 1. Summary

| # | Sev | Area | Issue |
|---|---|---|---|
| 1 | P0 | Approvals / RBAC | Anyone can switch to "Act as" another staff member, so one person can request a grant and approve it themselves |
| 2 | P0 | RBAC | Permissions are only checked on buttons; the store's write functions don't check them |
| 3 | P0 | Credits | The org balance (`minutesIncluded - minutesUsed`) isn't tied to its credit lots; clawbacks and expired lots never change the lots |
| 4 | P0 | Exempt billing | `runExemptTestCall` runs with no active session and for any org |
| 5 | P0 | Support sessions | Only one session can be active app-wide; starting one silently ends another staff member's session |
| 6 | P1 | Dates | `daysUntil` is a day too high ("Expires in 4d" for a date 3 days away; "2d left" for tomorrow) |
| 7 | P1 | Seed data | Seed data contradicts itself: Tata Steel shows "Suspended · expired 2026-12-04" (a future date) while the audit log says its access was extended to 2026-12-04 |
| 8 | P1 | Ordering | Recent activity, the audit log and purge jobs aren't sorted by time |
| 9 | P1 | Billing | Orgs with costs but no revenue show margin "—" instead of a loss; suspended Tata Steel shows ₹1,65,000 December revenue |
| 10 | P1 | Retention | Purges are marked `completed` immediately, use a count passed in from the UI, and don't check the TTLs |
| 11 | P1 | Last admin | Unlock doesn't check whether the org actually has no active owner |
| 12 | P1 | Plans | Assigning a plan adds its minutes to the balance and never resets `minutesUsed` |
| 13 | P2 | Login | A non-`@cognilix.ai` email is silently ignored (no error shown) |
| 14 | P2 | Users | Role dropdowns can be edited inline in the table with no confirm or reason; status shows "ActivePending" with no separator |
| 15 | P2 | Org detail | Status badge shown twice ("trial trial"); tab names don't match the docs; Acme has 2 members, though the docs describe it as a single-owner org |
| 16 | P2 | Audit | The only filter is "PII viewed"; you can't filter by actor, org, action or date |
| 17 | P2 | Flags | Engine flags can target customer roles, which doesn't make sense; `auto_overage_slack_alert` is named for Slack but notifies org admins; it's unclear what a disabled flag's targets mean |
| 18 | P2 | Analytics | DAU is shown for only 4 of the 65 orgs; the funnel's last step is "Completed & exported" while the docs say "Dial Completed" |
| 19 | P2 | Audit | Session expiry is logged with `actorRole: super_admin` for "System Timer"; starting a session is flagged `piiViewed=true` before any PII has been viewed |

---

## 2. Findings in detail

### P0-1 · Four-eyes approval can be bypassed with "Act as"
`decideApproval` only checks `requesterStaffId !== activeStaffId`, and the top bar (and `#/staff`) lets anyone switch to any staff member's identity. Rushil can request +1,500m, switch to Meera, and approve it.
**Fix (prod):** take identity only from the SSO token, and make impersonation super_admin-only, read-only and logged. **Fix (prototype):** label the switcher "Demo persona" and log every switch.

### P0-2 · Permissions are only enforced on buttons
39 `store.can(...)` checks, and all of them are in templates (`[disabled]`). None of the write functions — `requestCreditAdjustment`, `assignPlanToOrg`, `unlockLastAdmin`, `schedulePurge`, `updateFlag`, `savePlan`, `decideApproval` — check a permission. The PRD for `/api/admin/*` must state that the server enforces every permission; don't copy the prototype pattern.

### P0-3 · Balance and credit lots are out of sync
- `minutesRemaining = minutesIncluded - minutesUsed`; the lots aren't used.
- An approved clawback lowers `minutesIncluded` but never reduces any lot → the "Plan & credits" lot total ≠ the minutes left.
- Expired lots stay in the balance (nothing removes expired minutes).
- Example: AMNS shows 8,500m on a 10,000m plan, and the lots aren't reconciled with it.

**Fix:** make the balance the sum of active lots' `minutesRemaining`; make a clawback take minutes from lots, earliest expiry first; add an expiry step that zeroes lots and writes `lot.expired` to the ledger.

### P0-4 · Exempt calls without a session
`runExemptTestCall(orgId, …)` creates an `exempt_usage` ledger entry even when `activeSession()` is null, and doesn't check that `orgId` matches the session's org. The rule is "exempt only with an internal org, a staff actor or an active session" (Full Context §5); this function enforces none of those.

### P0-5 · Only one support session at a time
`startSupportSession` ends **every** active session, and `activeSession` reads the first one it finds, without filtering by staff. If two engineers work on two customers, the second one cuts off the first. The session should belong to one staff member, and the banner should show only your own session.

### P1-6 · Days-left is a day too high
`daysUntil` = `ceil((Date.parse(d+'T23:59:59Z') - now)/day)`. In IST, "until 2026-12-04" seen on 12-03 shows **2d**; Acme (12-06) shows **4d** where the docs say 3d. Use local end-of-day and `floor`, or count calendar days.

### P1-7 · Seed data contradicts itself
- Tata Steel: "Suspended · expired 2026-12-04" — that date hasn't arrived — while the audit log says `org.access.extended → 2026-12-04` by Ananya, and billing shows ₹1,65,000 and 8,800 paid min this month.
- Seed timestamps mix fixed dates (audit 11-28/11-30) with dates relative to today (`addDaysIso`), so they drift further apart each day.

### P1-8 · Lists not sorted by time
Overview recent activity and `#/audit` put 11-30 and 11-28 entries among 12-03 ones. Purge jobs run 12-02, 12-01, 12-02. Sort by `timestamp` descending.

### P1-9 · Billing margin
- Trial and other orgs with costs and ₹0 revenue (e.g. Acme ₹301 cost) show "—"; they should show a negative margin, or "POC cost", so pre-sales spend shows up.
- Billing is static seed data: an exempt test call adds to the ledger, but the `MonthlyUsage` exempt cost doesn't change.

### P1-10 · Purge
`schedulePurge(orgId, previewCount)` deletes whatever count the UI passes in, splits it 40/35/25 into uploads/exports/recordings, and marks it `completed` at once. It never checks the TTL or the artifact age. The UI calls it "schedule", but it's actually instant.

### P1-11 · Unlocking the last admin
It sets the chosen email to `org_owner` and active without checking that no active owner remains (it can be used to escalate any user). `lastAdminUnlocked` is never cleared.

### P1-12 · Plan reassignment
`assignPlanToOrg('now')` adds the plan's minutes to the existing `minutesIncluded` and leaves `minutesUsed` alone, so old-period usage carries over. The ledger records `amountInr = plan.priceInr` every time, even for a mid-cycle reassignment (double billing).

### P2 items
- **Login:** an invalid domain does nothing; show "Only @cognilix.ai accounts". The 6-digit code accepts any value.
- **Users table:** all 140 rows show a live role `<select>`; a change saves immediately with no reason and no confirm. That's risky for cross-tenant edits — use Actions ▾ → "Change role" with a required reason.
- **Org detail:** `trial` badge shown twice (type and status); tabs are labelled Access/Activity while the docs say "Users & access"/"Sessions & audit"; Acme's overview "Recent audit" is empty despite seeded activity.
- **Audit:** add filters for actor, org, action prefix and date range — 29 entries is fine, production won't be.
- **Flags:** roles target *customer UI* roles, but `gemini_4_live_sts` is a server/engine flag → target org/agent only. Rename `auto_overage_slack_alert`. Grey out targets when a flag is disabled.
- **Analytics:** only 4 orgs; the funnel step name doesn't match Full Context §8.
- **Audit details:** the system timer is logged with `actorRole: super_admin` → use `system`; `support_session.started` is marked PII-viewed before anything was viewed.

---

## 3. Screen-by-screen notes

| Route | Renders | Notes |
|---|---|---|
| `#/login` | Email → MFA | P2-13 |
| `#/overview` | 6 KPIs, 8 alerts, recent activity | P1-6, 7, 8 |
| `#/orgs` | 65 orgs, filters, sort, pager | P1-6 (days left) |
| `#/orgs/:id` | 8 tabs | P2-15, P0-3 (Plan & credits) |
| `#/users` | 140 memberships, inline roles | P2-14 |
| `#/sessions` | History (1 row), start | P0-4, P0-5 |
| `#/plans` | 6 plans, plan counts add up to 65 | OK; P1-12 on assign |
| `#/billing` | Dec revenue ₹31.45L, 93% margin, CSV | P1-9 |
| `#/approvals` | 1 pending, 1 approved | P0-1 |
| `#/retention` | 65 policies, 3 purge jobs | P1-8, P1-10 |
| `#/audit` | 29 entries, CSV | P1-8, P2-16 |
| `#/staff` | 6 staff, 21×5 matrix matches the docs | "Act as" → P0-1 |
| `#/flags` | 5 flags | P2-17 |
| `#/analytics` | DAU ×4, 4-step funnel | P2-18 |

## 4. Suggested order
1. P0-1, P0-2 → put into the production PRD now (auth/RBAC design); in the prototype, add a "Demo persona" label.
2. P0-3, P1-12 → base the balance on the lots (one change in `mock-store.service.ts`).
3. P0-4, P0-5 → sessions per staff member + an active-session check before exempt calls.
4. P1-6, 7, 8 → date maths, seed fixes and sorting (quick).
5. P2 batch.
