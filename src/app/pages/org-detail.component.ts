import { Component, HostListener, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { CustomerRole, Org, RetentionPolicy } from '../data/models';
import { MockStoreService } from '../data/mock-store.service';

type OrgTab = 'overview' | 'users' | 'credits' | 'billing' | 'retention' | 'agents' | 'sessions' | 'settings';

@Component({
  selector: 'app-org-detail',
  standalone: true,
  imports: [FormsModule, RouterLink],
  template: `
    @if (org(); as o) {
      <div class="page-head">
        <div>
          <div style="font-size:12px; margin-bottom:4px"><a routerLink="/orgs">← Organizations</a></div>
          <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap">
            <h1>{{ o.name }}</h1>
            <span class="pill" [class.pill-indigo]="o.type === 'internal'">{{ o.type }}</span>
            <span class="pill" [class.pill-green]="o.status === 'active'" [class.pill-amber]="o.status === 'trial'" [class.pill-red]="o.status === 'suspended' || o.status === 'closed'">{{ o.status }}</span>
            <span class="muted mono">{{ o.id }}</span>
          </div>
          <p>{{ o.domains.join(', ') }} · SSO: {{ o.ssoMode }} · Owner: {{ store.staffName(o.accountOwnerStaffId) }} · Created {{ o.createdAt }}</p>
        </div>
        <div class="head-actions">
          <button
            class="btn btn-primary"
            [disabled]="!store.can('sessions.start')"
            [title]="store.can('sessions.start') ? 'Open timed support session' : store.whyDenied('sessions.start')"
            (click)="openSessionModal()"
          >
            Start support session
          </button>
        </div>
      </div>

      <div class="tabs">
        @for (t of tabs; track t.key) {
          <button class="tab-btn" [class.active]="tab() === t.key" (click)="tab.set(t.key)">{{ t.label }}</button>
        }
      </div>

      <!-- TAB 1: OVERVIEW -->
      @if (tab() === 'overview') {
        <div class="kpi-grid">
          <div class="kpi">
            <div class="kpi-label">Current plan</div>
            <div class="kpi-val" style="font-size:18px">{{ store.planName(o.planId) }}</div>
            <div class="kpi-sub">Auto-top-up: {{ o.autoTopUp ? 'Enabled' : 'Disabled' }}</div>
          </div>
          <div class="kpi">
            <div class="kpi-label">Minutes remaining</div>
            <div class="kpi-val">{{ o.type === 'internal' ? 'Exempt' : store.fmtNum(store.minutesRemaining(o)) }}</div>
            <div class="kpi-sub">{{ o.type === 'internal' ? '0 billed to wallet' : store.fmtNum(o.minutesUsed) + ' / ' + store.fmtNum(o.minutesIncluded) + ' used' }}</div>
          </div>
          <div class="kpi">
            <div class="kpi-label">Calls (7d)</div>
            <div class="kpi-val">{{ store.fmtNum(o.calls7d) }}</div>
            <div class="kpi-sub">Failure rate {{ o.failureRate7d }}%</div>
          </div>
          <div class="kpi">
            <div class="kpi-label">Members / Agents</div>
            <div class="kpi-val">{{ orgUsers().length }} / {{ orgAgents().length }}</div>
            <div class="kpi-sub">{{ orgAgents().length }} configured agents</div>
          </div>
        </div>

        <div class="card">
          <div class="card-head"><h3>Recent activity in {{ o.name }}</h3></div>
          <div class="scroll-x">
            <table class="tbl">
              <thead><tr><th>Time</th><th>Actor</th><th>Action</th><th>Target</th><th>Reason</th></tr></thead>
              <tbody>
                @for (a of orgAudit().slice(0, 6); track a.id) {
                  <tr>
                    <td class="mono muted">{{ a.timestamp.slice(0, 16).replace('T', ' ') }}</td>
                    <td>{{ store.maskEmail(a.actor) }}</td>
                    <td class="mono">{{ a.action }}</td>
                    <td>{{ a.target }}</td>
                    <td class="sec">{{ a.reason }}</td>
                  </tr>
                } @empty {
                  <tr><td colspan="5"><div class="empty">No recent events for this workspace.</div></td></tr>
                }
              </tbody>
            </table>
          </div>
        </div>
      }

      <!-- TAB 2: USERS & ACCESS -->
      @if (tab() === 'users') {
        @if (activeOwnersCount() <= 1 && o.type !== 'internal') {
          <div class="callout callout-warn" style="margin-bottom:14px">
            <span>Only <b>{{ activeOwnersCount() }}</b> active Org Owner exists. Customer self-lockout guard blocks self-demotion; staff can recover using <b>Unlock last admin</b>.</span>
            <button
              class="btn btn-sm"
              [disabled]="!store.can('users.write')"
              [title]="store.can('users.write') ? 'Unlock last admin recovery' : store.whyDenied('users.write')"
              (click)="openUnlockAdmin()"
            >
              Unlock last admin
            </button>
          </div>
        }
        <div class="card">
          <div class="card-head">
            <h3>Workspace Members ({{ orgUsers().length }})</h3>
            <span class="muted" style="font-size:12px">Echo customer RBAC presets · PII {{ store.isReadOnlyPiiMasked() ? 'masked for Read Only staff' : 'visible' }}</span>
          </div>
          <div class="scroll-x">
            <table class="tbl">
              <thead><tr><th>Name & Email</th><th>Customer Role</th><th>Scope</th><th>PII</th><th>MFA / Status</th><th class="r">Staff Actions</th></tr></thead>
              <tbody>
                @for (u of orgUsers(); track u.id) {
                  <tr>
                    <td>
                      <b>{{ u.name }}</b>
                      <div class="mono muted">{{ store.maskEmail(u.email) }}</div>
                    </td>
                    <td>
                      <select
                        class="sel"
                        style="width:auto; padding:4px 8px; font-size:12px"
                        [ngModel]="u.role"
                        [disabled]="!store.can('users.write')"
                        (ngModelChange)="changeUserRole(u.id, $event)"
                      >
                        @for (r of customerRoles; track r) {
                          <option [value]="r">{{ r }}</option>
                        }
                      </select>
                    </td>
                    <td class="sec">{{ u.scope }}</td>
                    <td><span class="pill" [class.pill-green]="u.viewPii">{{ u.viewPii ? 'Yes' : 'Masked' }}</span></td>
                    <td>
                      <span class="pill" [class.pill-green]="u.active" [class.pill-red]="!u.active">{{ u.active ? 'Active' : 'Inactive' }}</span>
                      @if (u.invitePending) { <span class="pill pill-amber" style="margin-left:4px">Invite pending</span> }
                      <span class="muted" style="font-size:11.5px; margin-left:6px">MFA: {{ u.mfaEnabled ? 'On' : 'Off' }}</span>
                    </td>
                    <td class="r" style="white-space:nowrap">
                      <button class="btn btn-sm" [disabled]="!store.can('users.write')" (click)="forceReinvite(u.id)">Re-invite</button>
                      <button class="btn btn-sm" style="margin-left:4px" [disabled]="!store.can('users.write')" (click)="resetMfa(u.id)">Reset MFA</button>
                      <button class="btn btn-sm" style="margin-left:4px" [disabled]="!store.can('users.write')" (click)="toggleUser(u.id)">{{ u.active ? 'Deactivate' : 'Reactivate' }}</button>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </div>
      }

      <!-- TAB 3: PLAN & CREDITS -->
      @if (tab() === 'credits') {
        <div class="kpi-grid">
          <div class="kpi">
            <div class="kpi-label">Active plan</div>
            <div class="kpi-val" style="font-size:18px">{{ store.planName(o.planId) }}</div>
            <div class="kpi-sub">Included: {{ store.fmtNum(o.minutesIncluded) }} min · Auto top-up: {{ o.autoTopUp ? 'Yes' : 'No' }}</div>
          </div>
          <div class="kpi">
            <div class="kpi-label">Remaining balance</div>
            <div class="kpi-val">{{ o.type === 'internal' ? 'Unlimited' : store.fmtNum(store.minutesRemaining(o)) + ' min' }}</div>
            <div class="kpi-sub">Per-campaign cap: {{ o.perCampaignCapMin || '—' }} min · Per-team cap: {{ o.perTeamCapMin || '—' }} min</div>
          </div>
          <div class="kpi">
            <div class="kpi-label">Exempt minutes logged</div>
            <div class="kpi-val">{{ store.fmtNum(orgExemptTotal().mins) }} min</div>
            <div class="kpi-sub">0 deducted · Internal cost {{ store.fmtInr(orgExemptTotal().cost) }}</div>
          </div>
        </div>

        <div style="display:flex; gap:8px; margin-bottom:14px; flex-wrap:wrap">
          <button
            class="btn btn-primary"
            [disabled]="!store.can('plans.write')"
            [title]="store.can('plans.write') ? 'Assign or change org plan' : store.whyDenied('plans.write')"
            (click)="openAssignPlan(o)"
          >Assign / Change plan</button>
          <button
            class="btn"
            [disabled]="!store.can('credits.write')"
            [title]="store.can('credits.write') ? 'Grant or claw back minutes' : store.whyDenied('credits.write')"
            (click)="openCreditModal('manual_grant')"
          >+ Grant minutes</button>
          <button
            class="btn btn-danger"
            [disabled]="!store.can('credits.write')"
            [title]="store.can('credits.write') ? 'Claw back minutes (requires approval)' : store.whyDenied('credits.write')"
            (click)="openCreditModal('clawback')"
          >Claw back minutes</button>
        </div>

        <div class="card">
          <div class="card-head">
            <h3>Immutable Credits Ledger</h3>
            <span class="muted" style="font-size:12px">Grants &gt; 1,000 min and all clawbacks require second-person Approval</span>
          </div>
          <div class="scroll-x">
            <table class="tbl">
              <thead><tr><th>Timestamp</th><th>Kind</th><th class="r">Customer Min</th><th class="r">Amount / Cost</th><th>Actor</th><th>Reason</th></tr></thead>
              <tbody>
                @for (l of orgLedger(); track l.id) {
                  <tr>
                    <td class="mono muted">{{ l.timestamp.slice(0, 16).replace('T', ' ') }}</td>
                    <td>
                      <span class="pill" [class.pill-indigo]="l.kind === 'exempt_usage'" [class.pill-green]="l.minutesDelta > 0" [class.pill-red]="l.kind === 'clawback'">
                        {{ l.kind }}
                      </span>
                    </td>
                    <td class="r mono">
                      @if (l.kind === 'exempt_usage') {
                        <span class="muted">0 ({{ l.exemptMinutes }} exempt)</span>
                      } @else {
                        {{ l.minutesDelta > 0 ? '+' : '' }}{{ store.fmtNum(l.minutesDelta) }}
                      }
                    </td>
                    <td class="r mono">
                      @if (l.internalCostInr) {
                        <span class="muted">Cost {{ store.fmtInr(l.internalCostInr) }}</span>
                      } @else {
                        {{ store.fmtInr(l.amountInr) }}
                      }
                    </td>
                    <td>{{ store.maskEmail(l.actor) }}</td>
                    <td class="sec">{{ l.reason }}</td>
                  </tr>
                } @empty {
                  <tr><td colspan="6"><div class="empty">No ledger entries yet.</div></td></tr>
                }
              </tbody>
            </table>
          </div>
        </div>
      }

      <!-- TAB 4: BILLING -->
      @if (tab() === 'billing') {
        <div class="card card-pad" style="margin-bottom:14px">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px">
            <div>
              <h3 style="margin:0; font-size:14px">6-Month Usage, Revenue & Cognilix Margin</h3>
              <div class="muted" style="font-size:12px">Overage blocks used this cycle: <b>{{ o.overageBlocksUsed }}</b></div>
            </div>
            <button class="btn btn-sm" [disabled]="!store.can('billing.export')" (click)="exportOrgBillingCsv(o)">Export invoice CSV</button>
          </div>
          <div class="chart-bars">
            @for (m of orgMonthly(); track m.month) {
              <div class="bar-col">
                <div class="bar-pair">
                  <div class="b-rev" [style.height.%]="barHeight(m.revenueInr)" [title]="'Revenue: ' + store.fmtInr(m.revenueInr)"></div>
                  <div class="b-cost" [style.height.%]="barHeight(totalCost(m) + m.exemptCostInr)" [title]="'Our cost: ' + store.fmtInr(totalCost(m) + m.exemptCostInr)"></div>
                </div>
                <div class="mono muted" style="font-size:11px">{{ m.month }}</div>
              </div>
            }
          </div>
          <div style="display:flex; gap:16px; font-size:11.5px; margin-top:8px" class="muted">
            <span><span class="swatch" style="background:var(--admin-accent)"></span> Revenue (INR)</span>
            <span><span class="swatch" style="background:var(--warn)"></span> Cognilix Vendor + Exempt Cost (INR)</span>
          </div>
        </div>

        <div class="card">
          <div class="scroll-x">
            <table class="tbl">
              <thead><tr><th>Month</th><th class="r">Paid Min</th><th class="r">Exempt Min</th><th class="r">Revenue</th><th class="r">Telecom+STT+LLM+TTS</th><th class="r">Exempt Cost</th><th class="r">Margin</th></tr></thead>
              <tbody>
                @for (m of orgMonthly(); track m.month) {
                  <tr>
                    <td class="mono">{{ m.month }}</td>
                    <td class="r">{{ store.fmtNum(m.paidMinutes) }}</td>
                    <td class="r muted">{{ store.fmtNum(m.exemptMinutes) }}</td>
                    <td class="r">{{ store.fmtInr(m.revenueInr) }}</td>
                    <td class="r">{{ store.fmtInr(totalCost(m)) }}</td>
                    <td class="r muted">{{ store.fmtInr(m.exemptCostInr) }}</td>
                    <td class="r"><b>{{ marginPct(m) }}</b></td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </div>
      }

      <!-- TAB 5: DATA RETENTION -->
      @if (tab() === 'retention' && retDraft()) {
        <div class="card card-pad" style="display:grid; gap:14px">
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px">
            <div>
              <h3 style="margin:0; font-size:15px">Artifact Expiration & Legal Hold</h3>
              <div class="muted" style="font-size:12px">Last updated {{ retDraft()!.updatedAt }} by {{ retDraft()!.updatedBy }}</div>
            </div>
            <label style="display:flex; align-items:center; gap:8px; font-weight:600; cursor:pointer">
              <input type="checkbox" [ngModel]="retDraft()!.legalHold" [disabled]="!store.can('retention.write')" (ngModelChange)="patchRet('legalHold', $event)" />
              <span class="pill" [class.pill-red]="retDraft()!.legalHold">Legal Hold {{ retDraft()!.legalHold ? 'ACTIVE (purges paused)' : 'Off' }}</span>
            </label>
          </div>

          <div class="grid-2">
            @for (art of retentionFields; track art.key) {
              <div class="field">
                <label>{{ art.label }}</label>
                <select class="sel" [ngModel]="$any(retDraft())[art.key]" [disabled]="!store.can('retention.write')" (ngModelChange)="patchRet(art.key, +$event)">
                  <option [value]="7">7 days</option>
                  <option [value]="14">14 days</option>
                  <option [value]="30">30 days</option>
                  <option [value]="90">90 days</option>
                  <option [value]="180">180 days</option>
                  <option [value]="365">365 days</option>
                </select>
              </div>
            }
          </div>

          @if (purgePreview() !== null) {
            <div class="callout callout-warn">
              <span>Purge dry-run: <b>{{ purgePreview() }}</b> artifacts past retention TTL ready for deletion in <b>{{ o.name }}</b>.</span>
              <button class="btn btn-sm btn-danger" [disabled]="!store.can('retention.write')" (click)="runPurge(o.id)">Schedule purge now</button>
            </div>
          }

          <div style="display:flex; gap:8px; justify-content:flex-end">
            <button class="btn" (click)="purgePreview.set(47)">Preview purge</button>
            <button class="btn btn-primary" [disabled]="!store.can('retention.write')" (click)="saveRetention()">Save policy</button>
          </div>
        </div>
      }

      <!-- TAB 6: AGENTS -->
      @if (tab() === 'agents') {
        <div class="callout" style="margin-bottom:14px">
          <span>Staff build and troubleshoot customer agents via an audited <b>Support Session</b> inside the Echo Console — never deducting customer minutes.</span>
          <button class="btn btn-sm btn-primary" [disabled]="!store.can('sessions.start')" (click)="openSessionModal()">Build or debug as support</button>
        </div>
        <div class="card">
          <div class="scroll-x">
            <table class="tbl">
              <thead><tr><th>Agent name</th><th>Template</th><th>Voice Engine</th><th>Status</th><th>Updated</th></tr></thead>
              <tbody>
                @for (ag of orgAgents(); track ag.id) {
                  <tr>
                    <td><b>{{ ag.name }}</b> @if (ag.createdByStaff) { <span class="pill pill-indigo">Staff built</span> }</td>
                    <td>{{ ag.template }}</td>
                    <td class="sec">{{ ag.engine }}</td>
                    <td><span class="pill" [class.pill-green]="ag.status === 'published'">{{ ag.status }}</span></td>
                    <td class="mono muted">{{ ag.updatedAt }}</td>
                  </tr>
                } @empty {
                  <tr><td colspan="5"><div class="empty">No agents provisioned in this org yet.</div></td></tr>
                }
              </tbody>
            </table>
          </div>
        </div>
      }

      <!-- TAB 7: SESSIONS & AUDIT -->
      @if (tab() === 'sessions') {
        <div class="card">
          <div class="card-head"><h3>Support Sessions & Audit Trail ({{ o.name }})</h3></div>
          <div class="scroll-x">
            <table class="tbl">
              <thead><tr><th>Timestamp</th><th>Actor</th><th>Action</th><th>Target</th><th>Reason</th><th>PII</th></tr></thead>
              <tbody>
                @for (a of orgAudit(); track a.id) {
                  <tr>
                    <td class="mono muted">{{ a.timestamp.slice(0, 16).replace('T', ' ') }}</td>
                    <td>{{ store.maskEmail(a.actor) }}</td>
                    <td class="mono">{{ a.action }}</td>
                    <td>{{ a.target }}</td>
                    <td class="sec">{{ a.reason }}</td>
                    <td>@if (a.piiViewed) { <span class="pill pill-amber">PII viewed</span> } @else { — }</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </div>
      }

      <!-- TAB 8: SETTINGS -->
      @if (tab() === 'settings') {
        <div class="card card-pad" style="display:grid; gap:14px; max-width:680px">
          <div class="field">
            <label>Verified domains (comma separated)</label>
            <input class="inp" [(ngModel)]="editDomains" [disabled]="!store.can('orgs.write')" />
          </div>
          <div class="grid-2">
            <div class="field">
              <label>SSO Mode</label>
              <select class="sel" [(ngModel)]="editSso" [disabled]="!store.can('orgs.write')">
                <option value="Google Workspace">Google Workspace</option>
                <option value="Microsoft Entra">Microsoft Entra</option>
                <option value="Email + OTP">Email + OTP</option>
              </select>
            </div>
            <div class="field">
              <label>Account owner (Staff)</label>
              <select class="sel" [(ngModel)]="editOwner" [disabled]="!store.can('orgs.write')">
                @for (s of store.state().staff; track s.id) {
                  <option [value]="s.id">{{ s.name }}</option>
                }
              </select>
            </div>
          </div>
          <div style="display:flex; justify-content:space-between; flex-wrap:wrap; gap:10px; padding-top:8px; border-top:1px solid var(--ds-border)">
            <div style="display:flex; gap:8px">
              @if (o.status !== 'suspended') {
                <button class="btn btn-danger" [disabled]="!store.can('orgs.write')" (click)="openLifecycleConfirm('suspended')">Suspend org</button>
              } @else {
                <button class="btn" [disabled]="!store.can('orgs.write')" (click)="openLifecycleConfirm('active')">Reactivate org</button>
              }
              <button class="btn btn-danger" [disabled]="!store.can('orgs.write')" (click)="openLifecycleConfirm('closed')">Close org</button>
            </div>
            <button class="btn btn-primary" [disabled]="!store.can('orgs.write')" (click)="saveOrgSettings(o)">Save settings</button>
          </div>
        </div>
      }

      <!-- MODALS -->
      @if (modal() === 'assignPlan') {
        <div class="modal-backdrop" (click)="modal.set(null)">
          <div class="modal" (click)="$event.stopPropagation()">
            <div class="modal-head"><h3>Assign Plan · {{ o.name }}</h3><button class="btn btn-sm" (click)="modal.set(null)">×</button></div>
            <div class="modal-body">
              <div class="field"><label>Select plan</label>
                <select class="sel" [(ngModel)]="mPlanId">
                  @for (p of store.state().plans; track p.id) { <option [value]="p.id">{{ p.name }} ({{ store.fmtNum(p.includedMinutes) }} min · {{ store.fmtInr(p.priceInr) }})</option> }
                </select>
              </div>
              <div class="field"><label>Effective timing</label>
                <select class="sel" [(ngModel)]="mEffective">
                  <option value="now">Effective immediately (credits period minutes)</option>
                  <option value="next_period">On next billing cycle</option>
                </select>
              </div>
              <div class="field"><label>Reason (required for audit)</label><input class="inp" [(ngModel)]="mReason" placeholder="e.g. PI signed Phase 1 SoW" /></div>
            </div>
            <div class="modal-foot">
              <button class="btn" (click)="modal.set(null)">Cancel</button>
              <button class="btn btn-primary" [disabled]="!mReason.trim()" (click)="submitAssignPlan(o.id)">Assign plan</button>
            </div>
          </div>
        </div>
      }

      @if (modal() === 'credits') {
        <div class="modal-backdrop" (click)="modal.set(null)">
          <div class="modal" (click)="$event.stopPropagation()">
            <div class="modal-head"><h3>{{ mCreditKind === 'manual_grant' ? 'Grant Minutes' : 'Claw Back Minutes' }} · {{ o.name }}</h3><button class="btn btn-sm" (click)="modal.set(null)">×</button></div>
            <div class="modal-body">
              <div class="callout callout-warn">
                @if (mCreditKind === 'clawback' || mMinutes > 1000) {
                  <span>Requires second-person <b>Approval</b> before hitting the wallet ledger.</span>
                } @else {
                  <span>Grants ≤ 1,000 min apply directly to the immutable wallet ledger.</span>
                }
              </div>
              <div class="field"><label>Minutes</label><input type="number" class="inp" [(ngModel)]="mMinutes" min="1" /></div>
              <div class="field"><label>Reason (required)</label><input class="inp" [(ngModel)]="mReason" placeholder="e.g. UAT extension approved by Deepak" /></div>
            </div>
            <div class="modal-foot">
              <button class="btn" (click)="modal.set(null)">Cancel</button>
              <button class="btn btn-primary" [disabled]="mMinutes <= 0 || !mReason.trim()" (click)="submitCredit(o.id)">Confirm</button>
            </div>
          </div>
        </div>
      }

      @if (modal() === 'unlock') {
        <div class="modal-backdrop" (click)="modal.set(null)">
          <div class="modal" (click)="$event.stopPropagation()">
            <div class="modal-head"><h3>Unlock Last Admin · {{ o.name }}</h3><button class="btn btn-sm" (click)="modal.set(null)">×</button></div>
            <div class="modal-body">
              <div class="field"><label>Owner email</label><input class="inp" [(ngModel)]="mUnlockEmail" /></div>
              <div class="field"><label>Verification reason (required)</label><input class="inp" [(ngModel)]="mReason" placeholder="Confirmed identity with account owner via ticket #4812" /></div>
            </div>
            <div class="modal-foot">
              <button class="btn" (click)="modal.set(null)">Cancel</button>
              <button class="btn btn-primary" [disabled]="!mUnlockEmail.trim() || !mReason.trim()" (click)="submitUnlock(o.id)">Unlock owner</button>
            </div>
          </div>
        </div>
      }

      @if (modal() === 'session') {
        <div class="modal-backdrop" (click)="modal.set(null)">
          <div class="modal" (click)="$event.stopPropagation()">
            <div class="modal-head"><h3>Start Timed Support Session · {{ o.name }}</h3><button class="btn btn-sm" (click)="modal.set(null)">×</button></div>
            <div class="modal-body">
              <div class="field"><label>Reason (required)</label><input class="inp" [(ngModel)]="mReason" placeholder="e.g. Debug multi-row split and test prompt" /></div>
              <div class="field"><label>Duration</label>
                <select class="sel" [(ngModel)]="mDuration">
                  <option [value]="15">15 minutes</option>
                  <option [value]="30">30 minutes</option>
                  <option [value]="60">60 minutes</option>
                </select>
              </div>
              <label style="display:flex; gap:8px; align-items:center"><input type="checkbox" [(ngModel)]="mNotify" /> Notify customer org admins by email</label>
            </div>
            <div class="modal-foot">
              <button class="btn" (click)="modal.set(null)">Cancel</button>
              <button class="btn btn-primary" [disabled]="!mReason.trim()" (click)="submitSession(o.id)">Start session</button>
            </div>
          </div>
        </div>
      }

      @if (modal() === 'lifecycle') {
        <div class="modal-backdrop" (click)="modal.set(null)">
          <div class="modal" (click)="$event.stopPropagation()">
            <div class="modal-head"><h3>Confirm status change -> {{ mTargetStatus }}</h3><button class="btn btn-sm" (click)="modal.set(null)">×</button></div>
            <div class="modal-body">
              <div class="field"><label>Type <b>{{ o.name }}</b> to confirm</label><input class="inp" [(ngModel)]="mConfirmName" /></div>
              <div class="field"><label>Reason (required)</label><input class="inp" [(ngModel)]="mReason" /></div>
            </div>
            <div class="modal-foot">
              <button class="btn" (click)="modal.set(null)">Cancel</button>
              <button class="btn btn-danger" [disabled]="mConfirmName !== o.name || !mReason.trim()" (click)="submitLifecycle(o.id)">Confirm {{ mTargetStatus }}</button>
            </div>
          </div>
        </div>
      }
    } @else {
      <div class="empty">Organization not found. <a routerLink="/orgs">Back to Organizations</a></div>
    }
  `,
  styles: [`
    .chart-bars { display: flex; align-items: flex-end; gap: 16px; height: 120px; padding: 10px 4px 0; border-bottom: 1px solid var(--ds-border); }
    .bar-col { flex: 1; display: grid; gap: 5px; justify-items: center; }
    .bar-pair { display: flex; align-items: flex-end; gap: 4px; height: 92px; width: 100%; justify-content: center; }
    .b-rev { width: 14px; background: var(--admin-accent); border-radius: 3px 3px 0 0; min-height: 3px; }
    .b-cost { width: 14px; background: var(--warn); border-radius: 3px 3px 0 0; min-height: 3px; }
    .swatch { display: inline-block; width: 10px; height: 10px; border-radius: 2px; margin-right: 4px; vertical-align: middle; }
  `],
})
export class OrgDetailComponent {
  readonly store = inject(MockStoreService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly customerRoles: CustomerRole[] = [
    'org_owner', 'ops_admin', 'agent_designer', 'campaign_manager', 'followup_specialist', 'billing_admin', 'viewer',
  ];
  readonly retentionFields = [
    { key: 'recordingsDays', label: 'Audio recordings (days)' },
    { key: 'transcriptsDays', label: 'Call transcripts (days)' },
    { key: 'uploadsDays', label: 'Uploaded spreadsheets (days)' },
    { key: 'exportsDays', label: 'Generated exports (days)' },
    { key: 'callOutputsDays', label: 'Call outputs & variables (days)' },
  ] as const;

  readonly tabs: { key: OrgTab; label: string }[] = [
    { key: 'overview', label: 'Overview' },
    { key: 'users', label: 'Users & access' },
    { key: 'credits', label: 'Plan & credits' },
    { key: 'billing', label: 'Billing' },
    { key: 'retention', label: 'Data retention' },
    { key: 'agents', label: 'Agents' },
    { key: 'sessions', label: 'Sessions & audit' },
    { key: 'settings', label: 'Settings' },
  ];

  orgId = signal('');
  tab = signal<OrgTab>('overview');
  modal = signal<'assignPlan' | 'credits' | 'unlock' | 'session' | 'lifecycle' | null>(null);
  purgePreview = signal<number | null>(null);
  retDraft = signal<RetentionPolicy | null>(null);

  editDomains = '';
  editSso: Org['ssoMode'] = 'Google Workspace';
  editOwner = 'st_rushil';
  mPlanId = '';
  mEffective: 'now' | 'next_period' = 'now';
  mCreditKind: 'manual_grant' | 'clawback' = 'manual_grant';
  mMinutes = 500;
  mReason = '';
  mUnlockEmail = '';
  mDuration: 15 | 30 | 60 = 30;
  mNotify = true;
  mTargetStatus: 'suspended' | 'active' | 'closed' = 'suspended';
  mConfirmName = '';

  readonly org = computed(() => this.store.state().orgs.find((o) => o.id === this.orgId()) || null);
  readonly orgUsers = computed(() => this.store.state().users.filter((u) => u.orgId === this.orgId()));
  readonly activeOwnersCount = computed(() => this.orgUsers().filter((u) => u.active && u.role === 'org_owner').length);
  readonly orgLedger = computed(() => this.store.state().ledger.filter((l) => l.orgId === this.orgId()));
  readonly orgMonthly = computed(() => this.store.state().monthlyUsage.filter((m) => m.orgId === this.orgId()));
  readonly orgAgents = computed(() => this.store.state().agents.filter((a) => a.orgId === this.orgId()));
  readonly orgAudit = computed(() => this.store.state().audit.filter((a) => a.orgId === this.orgId()));
  readonly orgExemptTotal = computed(() =>
    this.orgLedger()
      .filter((l) => l.kind === 'exempt_usage')
      .reduce((acc, l) => ({ mins: acc.mins + (l.exemptMinutes || 0), cost: acc.cost + (l.internalCostInr || 0) }), { mins: 0, cost: 0 })
  );

  constructor() {
    this.route.paramMap.subscribe((pm) => {
      const id = pm.get('id') || '';
      this.orgId.set(id);
      const o = this.store.state().orgs.find((x) => x.id === id);
      if (o) {
        this.editDomains = o.domains.join(', ');
        this.editSso = o.ssoMode;
        this.editOwner = o.accountOwnerStaffId;
      }
      const ret = this.store.state().retentionPolicies.find((r) => r.orgId === id);
      this.retDraft.set(ret ? { ...ret } : null);
      this.purgePreview.set(null);
    });
  }

  @HostListener('document:keydown.escape')
  onEsc(): void { this.modal.set(null); }

  changeUserRole(userId: string, role: CustomerRole): void {
    this.store.updateUserRole(userId, role, 'Role changed by support from Org Detail');
  }
  forceReinvite(userId: string): void { this.store.forceReinvite(userId); }
  resetMfa(userId: string): void { this.store.resetUserMfa(userId, 'MFA reset requested via support'); }
  toggleUser(userId: string): void { this.store.toggleUserActive(userId, 'Toggled via Org Users & access'); }

  openUnlockAdmin(): void {
    const owner = this.orgUsers().find((u) => u.role === 'org_owner') || this.orgUsers()[0];
    this.mUnlockEmail = owner?.email || '';
    this.mReason = '';
    this.modal.set('unlock');
  }
  submitUnlock(orgId: string): void {
    this.store.unlockLastAdmin(orgId, this.mUnlockEmail, this.mReason);
    this.modal.set(null);
  }

  openAssignPlan(o: Org): void {
    this.mPlanId = o.planId;
    this.mEffective = 'now';
    this.mReason = '';
    this.modal.set('assignPlan');
  }
  submitAssignPlan(orgId: string): void {
    this.store.assignPlanToOrg(orgId, this.mPlanId, this.mEffective, this.mReason);
    this.modal.set(null);
  }

  openCreditModal(kind: 'manual_grant' | 'clawback'): void {
    this.mCreditKind = kind;
    this.mMinutes = kind === 'manual_grant' ? 500 : 200;
    this.mReason = '';
    this.modal.set('credits');
  }
  submitCredit(orgId: string): void {
    this.store.requestCreditAdjustment(orgId, this.mCreditKind, this.mMinutes, this.mReason);
    this.modal.set(null);
  }

  totalCost(m: { costTelecomInr: number; costSttInr: number; costLlmInr: number; costTtsInr: number }): number {
    return m.costTelecomInr + m.costSttInr + m.costLlmInr + m.costTtsInr;
  }
  marginPct(m: { revenueInr: number; costTelecomInr: number; costSttInr: number; costLlmInr: number; costTtsInr: number; exemptCostInr: number }): string {
    if (!m.revenueInr) return '—';
    const cost = this.totalCost(m) + m.exemptCostInr;
    return Math.round(((m.revenueInr - cost) / m.revenueInr) * 100) + '%';
  }
  barHeight(val: number): number {
    const max = Math.max(1, ...this.orgMonthly().map((m) => Math.max(m.revenueInr, this.totalCost(m) + m.exemptCostInr)));
    return Math.round((val / max) * 100);
  }
  exportOrgBillingCsv(o: Org): void {
    this.store.downloadCsv(
      `${o.id}_billing_statement.csv`,
      ['Month', 'Paid Minutes', 'Exempt Minutes', 'Revenue INR', 'Vendor Cost INR', 'Exempt Cost INR', 'Overage Blocks'],
      this.orgMonthly().map((m) => [m.month, m.paidMinutes, m.exemptMinutes, m.revenueInr, this.totalCost(m), m.exemptCostInr, m.overageBlocks])
    );
  }

  patchRet(key: keyof RetentionPolicy, val: unknown): void {
    const cur = this.retDraft();
    if (!cur) return;
    this.retDraft.set({ ...cur, [key]: val });
  }
  saveRetention(): void {
    const cur = this.retDraft();
    if (!cur) return;
    this.store.updateRetention(cur, 'Updated artifact retention windows via Org Detail');
  }
  runPurge(orgId: string): void {
    this.store.schedulePurge(orgId, this.purgePreview() || 47);
    this.purgePreview.set(null);
  }

  openSessionModal(): void {
    this.mReason = '';
    this.mDuration = 30;
    this.mNotify = true;
    this.modal.set('session');
  }
  submitSession(orgId: string): void {
    this.store.startSupportSession(orgId, this.mReason, this.mDuration, this.mNotify);
    this.modal.set(null);
    this.router.navigateByUrl('/sessions');
  }

  openLifecycleConfirm(status: 'suspended' | 'active' | 'closed'): void {
    this.mTargetStatus = status;
    this.mConfirmName = '';
    this.mReason = '';
    this.modal.set('lifecycle');
  }
  submitLifecycle(orgId: string): void {
    this.store.updateOrgSettings(orgId, { status: this.mTargetStatus }, this.mReason);
    this.modal.set(null);
  }
  saveOrgSettings(o: Org): void {
    this.store.updateOrgSettings(
      o.id,
      {
        domains: this.editDomains.split(',').map((s) => s.trim()).filter(Boolean),
        ssoMode: this.editSso,
        accountOwnerStaffId: this.editOwner,
      },
      'Updated domains, SSO mode, and account owner'
    );
  }
}
