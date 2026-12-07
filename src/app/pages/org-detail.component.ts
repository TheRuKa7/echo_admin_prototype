import { Component, HostListener, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { CustomerRole, CustomerUser, MonthlyUsage, OnExpiryAction, Org, OrgAccessPolicy, RetentionPolicy } from '../data/models';
import { MockStoreService } from '../data/mock-store.service';
import { ANALYSIS_INR_PER_CALL, CUSTOMER_ROLE_LABELS, ENGINE_PRESET_LABELS, ENGINE_RATE_INR_PER_MIN, TELCO_RATE_INR_PER_MIN, addDaysIso } from '../data/seed';
import { PagerComponent } from '../shared/pager.component';

type OrgTab = 'overview' | 'users' | 'credits' | 'billing' | 'retention' | 'agents' | 'sessions';

@Component({
  selector: 'app-org-detail',
  standalone: true,
  imports: [FormsModule, RouterLink, PagerComponent],
  template: `
    @if (org(); as o) {
      <div class="page-head">
        <div>
          <div style="font-size:12px; margin-bottom:3px"><a routerLink="/orgs">← Organizations</a></div>
          <div style="display:flex; align-items:center; gap:9px; flex-wrap:wrap">
            <h1 class="mono">{{ o.id }}</h1>
            <span class="st"><span class="dot" [class.dot-green]="o.status === 'active'" [class.dot-amber]="o.status === 'trial'" [class.dot-red]="o.status === 'suspended' || o.status === 'closed'"></span>{{ o.status }}</span>
            <span class="pill" [class.pill-indigo]="o.type === 'internal'">{{ o.type }}</span>
            <span class="pill">{{ store.orgTier(o) }}</span>
            <span class="pill">{{ o.accessPolicy === 'domain_verified' ? 'Domain SSO' : 'Email-only' }}</span>
          </div>
          <p>{{ o.name }} · {{ o.accessPolicy === 'domain_verified' && o.domains.length ? o.domains.join(', ') : 'Invited emails only' }}</p>
          <p class="muted" style="font-size:12px; margin-top:2px">
            Created <span class="mono">{{ o.createdAt.slice(0, 10) }}</span> by <span class="mono">{{ o.createdBy || '—' }}</span>
            · Customer since <span class="mono">{{ store.customerSince(o.id) || 'not yet paid' }}</span>
            · Last activity <span class="mono">{{ o.lastActivity.slice(0, 10) }}</span>
          </p>
        </div>
        @if (store.isFull()) {
          <div class="head-actions">
            <button
              type="button"
              class="btn btn-sm"
              (click)="store.togglePinOrg(o.id)"
              [title]="store.isPinnedOrg(o.id) ? 'Unpin from sidebar & palette' : 'Pin to sidebar & palette'"
            >{{ store.isPinnedOrg(o.id) ? '★ Pinned' : '☆ Pin' }}</button>
            @if (store.can('sessions.start') && o.status !== 'closed') {
              <button class="btn btn-primary" title="Opens this org's Echo portal in a timed, audited support session" (click)="openSessionModal()">Log in to customer portal ↗</button>
            }
          </div>
        }
      </div>

      <div class="tabs">
        @for (t of visibleTabs(); track t.key) {
          <button class="tab-btn" [class.active]="tab() === t.key" (click)="tab.set(t.key)">{{ t.label }}</button>
        }
      </div>

      <!-- TAB 1: OVERVIEW -->
      @if (tab() === 'overview') {
        <div class="kpi-grid">
          <div class="kpi">
            <div class="kpi-label">Plan & tenure</div>
            <div class="kpi-val" style="font-size:17px">{{ store.planName(o.planId) }}</div>
            <div class="kpi-sub">{{ o.accessValidUntil ? 'Valid until ' + o.accessValidUntil : 'Perpetual access' }}</div>
          </div>
          <div class="kpi">
            <div class="kpi-label">Minutes left</div>
            <div class="kpi-val">{{ o.type === 'internal' ? 'Exempt' : store.fmtNum(store.minutesRemaining(o)) + 'm' }}</div>
            <div class="kpi-sub">{{ orgCreditLots().length }} credit lot(s)</div>
          </div>
          <div class="kpi">
            <div class="kpi-label">Calls (7d)</div>
            <div class="kpi-val">{{ store.fmtNum(o.calls7d) }}</div>
            <div class="kpi-sub">{{ o.failureRate7d }}% failure rate</div>
          </div>
          <div class="kpi">
            <div class="kpi-label">Seats / Agents</div>
            <div class="kpi-val">{{ store.orgSeatsUsed(o) }} / {{ store.orgSeatLimit(o) ?? '∞' }}</div>
            <div class="kpi-sub">{{ orgAgents().length }} agents · SSO: {{ o.ssoMode }}</div>
          </div>
          @if (store.isFull()) {
            @let roi = store.orgRoi(o.id);
            <div class="kpi">
              <div class="kpi-label">Workspace ROI</div>
              <div class="kpi-val" [style.color]="roi.roiPct !== null && roi.roiPct < 0 ? 'var(--red)' : 'var(--green)'">
                {{ roi.roiPct === null ? '—' : (roi.roiPct >= 0 ? '+' : '') + roi.roiPct + '%' }}
              </div>
              <div class="kpi-sub">Margin {{ store.fmtInr(roi.margin) }} ({{ roi.marginPct === null ? '—' : roi.marginPct + '%' }})</div>
            </div>
          }
        </div>

        @if (store.isFull()) {
          @let roi2 = store.orgRoi(o.id);
          <div class="card card-pad" style="margin-bottom:14px">
            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:8px">
              <h3 style="margin:0; font-size:14px">Unit Economics & Cost Breakdown</h3>
              <span class="muted" style="font-size:12px">Rev {{ store.fmtInr(roi2.revenue) }} − Total Cost {{ store.fmtInr(roi2.cost) }} = <b>{{ store.fmtInr(roi2.margin) }}</b></span>
            </div>
            <div style="display:flex; gap:14px; flex-wrap:wrap; font-size:12px">
              <span>Telecom: <b class="mono">{{ store.fmtInr(roi2.telecom) }}</b></span>
              <span>STS (live): <b class="mono">{{ store.fmtInr(roi2.sts) }}</b></span>
              <span>STT: <b class="mono">{{ store.fmtInr(roi2.stt) }}</b></span>
              <span>LLM: <b class="mono">{{ store.fmtInr(roi2.llm) }}</b></span>
              <span>TTS: <b class="mono">{{ store.fmtInr(roi2.tts) }}</b></span>
              <span>Post-call analysis: <b class="mono">{{ store.fmtInr(roi2.analysis) }}</b></span>
              <span>Exempt QA/Internal: <b class="mono">{{ store.fmtInr(roi2.exemptCost) }}</b></span>
            </div>
          </div>
        }

        @if (orgAgents().length) {
          <div class="card" style="margin-bottom:14px">
            <div class="card-head">
              <h3>Agent cost (estimated, this month)</h3>
              <span class="muted" style="font-size:12px">{{ store.fmtInr(agentTotals().cost) }} · {{ store.fmtNum(agentTotals().minutes) }} min</span>
            </div>
            <div class="scroll-x">
              <table class="tbl">
                <thead><tr><th>Agent ID</th><th>Name</th><th>Engine preset</th><th class="r">Calls</th><th class="r">Minutes</th><th class="r">Telco</th><th class="r">Engine</th><th class="r">Analysis</th><th class="r">Est. cost</th><th class="r">₹/min</th></tr></thead>
                <tbody>
                  @for (ag of orgAgents(); track ag.id) {
                    @let c = store.agentCost(ag);
                    <tr>
                      <td class="mono">{{ ag.id }}</td>
                      <td><b>{{ ag.name }}</b><div class="sec" style="font-size:11.5px">{{ ag.engine }}</div></td>
                      <td><span class="pill">{{ presetLabels[ag.preset] }}</span></td>
                      <td class="r">{{ store.fmtNum(ag.callsMtd) }}</td>
                      <td class="r">{{ store.fmtNum(ag.minutesMtd) }}</td>
                      <td class="r muted">{{ store.fmtInr(c.telco) }}</td>
                      <td class="r muted">{{ store.fmtInr(c.engine) }}</td>
                      <td class="r muted">{{ store.fmtInr(c.analysis) }}</td>
                      <td class="r"><b>{{ store.fmtInr(c.total) }}</b></td>
                      <td class="r mono">{{ c.perMin ? '₹' + c.perMin.toFixed(2) : '—' }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
            <div class="muted" style="font-size:11.5px; padding:8px 16px">Estimated from minutes × (telco + the agent's current preset rate) + post-call analysis per call. Echo does not yet store the engine or token usage per call.</div>
          </div>
        }

        <div class="card" style="margin-bottom:14px">
          <div class="card-head">
            <h3>Sub-Organizations ({{ orgSubOrgs().length }})</h3>
            @if (store.can('orgs.write')) {
              <button class="btn btn-sm" (click)="openAddSubOrg()">+ Add sub-org</button>
            }
          </div>
          <div class="scroll-x">
            <table class="tbl">
              <thead><tr><th>Sub-Org ID</th><th>Name</th><th class="r">Users</th><th>Status</th><th>Created</th><th>Created by</th><th class="r"></th></tr></thead>
              <tbody>
                @for (s of orgSubOrgs(); track s.id) {
                  <tr [class.row-sel]="selSubOrg() === s.id">
                    <td class="mono">{{ s.id }}</td>
                    <td>{{ s.name }} @if (s.isDefault) { <span class="pill" style="margin-left:5px; font-size:10.5px">Default</span> }</td>
                    <td class="r num">{{ subOrgUserCount(s.id) }}</td>
                    <td><span class="st"><span class="dot" [class.dot-green]="s.status === 'active'" [class.dot-red]="s.status !== 'active'"></span>{{ s.status }}</span></td>
                    <td class="mono muted">{{ s.createdAt.slice(0, 10) }}</td>
                    <td class="mono muted">{{ s.createdBy || '—' }}</td>
                    <td class="r"><button class="btn btn-sm" (click)="openSubOrg(s.id, s.name)">{{ selSubOrg() === s.id ? 'Close' : 'Manage' }}</button></td>
                  </tr>
                } @empty {
                  <tr><td colspan="7"><div class="empty">No sub-organizations yet.</div></td></tr>
                }
              </tbody>
            </table>
          </div>
          @if (selSubOrgObj(); as so) {
            <div class="sub-panel">
              <div style="display:flex; gap:8px; align-items:end; flex-wrap:wrap">
                <b class="mono">{{ so.id }}</b>
                @if (store.can('orgs.write')) {
                  <div class="field" style="margin:0"><label>Name</label><input class="inp" style="width:200px" [(ngModel)]="subName" /></div>
                  <button class="btn btn-sm" [disabled]="!subName.trim() || subName.trim() === so.name" (click)="store.renameSubOrg(so.id, subName)">Rename</button>
                  @if (!so.isDefault || so.status !== 'active') {
                    <button class="btn btn-sm" [class.btn-danger]="so.status === 'active'" (click)="store.toggleSubOrgStatus(so.id, 'From sub-org panel')">{{ so.status === 'active' ? 'Deactivate' : 'Reactivate' }}</button>
                  }
                }
                @if (store.can('users.write') && so.status === 'active') {
                  <button class="btn btn-sm btn-primary" style="margin-left:auto" (click)="openAddUser(o); uSubOrgId = so.id">+ Add user here</button>
                }
              </div>
              <table class="tbl" style="margin-top:10px">
                <thead><tr><th>User ID</th><th>Email</th><th>Role</th><th>Status</th><th>Added</th>@if (store.can('users.write')) {<th>Move to</th>}</tr></thead>
                <tbody>
                  @for (u of subOrgMembers(); track u.id) {
                    <tr>
                      <td><a class="mono" [routerLink]="['/users', u.id]">{{ u.id }}</a></td>
                      <td class="mono">{{ u.email }}</td>
                      <td>{{ store.customerRoleLabel(u.role) }}</td>
                      <td>{{ !u.active ? 'Inactive' : u.invitePending ? 'Invite pending' : 'Active' }}</td>
                      <td class="mono muted">{{ (u.createdAt || '—').slice(0, 10) }}</td>
                      @if (store.can('users.write')) {
                        <td>
                          <select class="sel" style="width:auto" [ngModel]="u.subOrgId" (ngModelChange)="store.moveUserToSubOrg(u.id, $event, 'Moved from sub-org panel')">
                            @for (t of orgSubOrgs(); track t.id) { <option [value]="t.id" [disabled]="t.status !== 'active'">{{ t.id }} · {{ t.name }}</option> }
                          </select>
                        </td>
                      }
                    </tr>
                  } @empty {
                    <tr><td colspan="6"><div class="empty">No users in this sub-org.</div></td></tr>
                  }
                </tbody>
              </table>
            </div>
          }
        </div>

        <div class="card card-pad" style="margin-bottom:14px; display:grid; gap:12px">
          <div style="display:flex; justify-content:space-between; align-items:center">
            <h3 style="margin:0; font-size:14px">Org settings</h3>
            @if (store.can('orgs.write') && !editing()) {
              <button class="btn btn-sm icon-btn" title="Edit settings" aria-label="Edit settings" (click)="startEdit(o)">✎ Edit</button>
            }
          </div>
          @if (!editing()) {
            <div class="kv"><span>Access policy</span><b>{{ o.accessPolicy === 'domain_verified' ? 'Verified org domains' : 'Invited emails only' }}</b></div>
            <div class="kv"><span>Login mode</span><b>{{ o.ssoMode }}</b></div>
            <div class="kv"><span>Account owner</span><span class="mono">{{ store.staffEmail(o.accountOwnerStaffId) }}</span></div>
            <div class="kv"><span>Domains</span><span class="mono">{{ o.accessPolicy === 'domain_verified' && o.domains.length ? o.domains.join(', ') : 'None — email-only access' }}</span></div>
            <div class="kv"><span>Status</span><span>{{ o.status }}</span></div>
          } @else {
            <div class="grid-2" style="gap:10px">
              <div class="field"><label>Access policy</label>
                <select class="sel" [ngModel]="editAccessPolicy" (ngModelChange)="onEditPolicyChange($event)">
                  <option value="email_only">Invited emails only (safer default)</option>
                  <option value="domain_verified">Verified org domains (domain-wide)</option>
                </select>
              </div>
              <div class="field"><label>Login mode</label>
                <select class="sel" [(ngModel)]="editSso">
                  <option value="Email + OTP">Email + OTP</option>
                  <option value="Google Workspace">Google Workspace</option>
                  <option value="Microsoft Entra">Microsoft Entra</option>
                </select>
              </div>
              <div class="field"><label>Account owner</label>
                <select class="sel" [(ngModel)]="editOwner">
                  @for (s of store.state().staff; track s.id) { <option [value]="s.id">{{ s.email }}</option> }
                </select>
              </div>
            </div>
            @if (editAccessPolicy === 'domain_verified') {
              <div class="field">
                <label>Verified corporate domains (comma separated)</label>
                <input class="inp" [(ngModel)]="editDomains" placeholder="e.g. moglix.com" />
                <small>Public email domains (gmail.com, outlook.com) are blocked.</small>
              </div>
            }
            <div class="field"><label>Reason</label><input class="inp" [(ngModel)]="editReason" placeholder="Why this change" /></div>
            @if (store.isFull() && !store.isSuperAdmin()) { <div class="callout"><span>Saving sends this change to a super admin for confirmation.</span></div> }
            <div style="display:flex; gap:8px; justify-content:flex-end">
              <button class="btn" (click)="editing.set(false)">Cancel</button>
              <button class="btn btn-primary" [disabled]="!editReason.trim()" (click)="saveOrgSettings(o)">Save</button>
            </div>
          }
          @if (store.can('orgs.write')) {
            <div style="display:flex; gap:8px; flex-wrap:wrap; padding-top:10px; border-top:1px solid var(--ds-border)">
              @if (o.status === 'suspended' || o.status === 'closed') {
                <button class="btn" (click)="openLifecycleConfirm('active')">Reactivate</button>
              } @else {
                <button class="btn btn-danger" (click)="openLifecycleConfirm('suspended')">Suspend org</button>
              }
              @if (o.status !== 'closed') {
                <button class="btn btn-danger" (click)="openLifecycleConfirm('closed')">Close org</button>
              }
            </div>
          }
        </div>

        <div class="card">
          <div class="card-head">
            <h3>History ({{ historyRows().length }})</h3>
            <div style="display:flex; gap:6px; align-items:center">
              <select class="sel" style="width:auto" [ngModel]="histKind()" (ngModelChange)="histKind.set($event)">
                <option value="">All changes</option>
                <option value="org.">Org</option>
                <option value="user.">Users</option>
                <option value="suborg.">Sub-orgs</option>
                <option value="plan">Plan & credits</option>
                <option value="support_session">Support sessions</option>
              </select>
              <button class="btn btn-sm" (click)="histAll.set(!histAll())">{{ histAll() ? 'Show recent' : 'Show all' }}</button>
            </div>
          </div>
          <div class="scroll-x">
            <table class="tbl">
              <thead><tr><th>When</th><th>Actor</th><th>Action</th><th>Target</th><th>Reason</th></tr></thead>
              <tbody>
                @for (a of histAll() ? historyRows() : historyRows().slice(0, 8); track a.id) {
                  <tr>
                    <td class="mono muted">{{ a.timestamp.slice(5, 16).replace('T', ' ') }}</td>
                    <td>{{ store.maskEmail(a.actor) }}</td>
                    <td class="mono">{{ a.action }}</td>
                    <td>{{ a.target }}</td>
                    <td class="sec">{{ a.reason }}</td>
                  </tr>
                } @empty {
                  <tr><td colspan="5"><div class="empty">No events yet.</div></td></tr>
                }
              </tbody>
            </table>
          </div>
          <div class="muted" style="font-size:11.5px; padding:8px 16px">Org created {{ o.createdAt.slice(0, 10) }} by {{ o.createdBy || '—' }}.</div>
        </div>
      }

      <!-- TAB 2: USERS & ACCESS -->
      @if (tab() === 'users') {
        @if (activeOwnersCount() <= 1 && o.type !== 'internal') {
          <div class="callout callout-warn" style="margin-bottom:12px">
            <span>Only <b>{{ activeOwnersCount() }}</b> active Org Admin.</span>
            @if (store.can('users.write') && activeOwnersCount() === 0) {
              <button class="btn btn-sm" (click)="openUnlockAdmin()">Unlock last admin</button>
            }
          </div>
        }
        <div class="toolbar" style="justify-content:space-between">
          <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap">
            <input class="inp" [ngModel]="userQ()" (ngModelChange)="userQ.set($event); userMenuId.set(null)" placeholder="Filter org members…" />
            <span class="pill" [class.pill-red]="store.orgSeatLimit(o) !== null && store.orgSeatsUsed(o) >= store.orgSeatLimit(o)!">
              Seats: {{ store.orgSeatsUsed(o) }} / {{ store.orgSeatLimit(o) ?? '∞' }}
            </span>
          </div>
          @if (store.can('users.write')) {
            <button class="btn btn-primary" (click)="openAddUser(o)">+ Add user</button>
          }
        </div>
        <div class="card">
          <div class="scroll-x">
            <table class="tbl">
              <thead><tr><th>User ID</th><th>Sub-Org ID</th><th>Email</th><th>Role</th><th>Scope</th><th>Status</th><th>Added</th><th class="r"></th></tr></thead>
              <tbody>
                @for (u of filteredOrgUsers(); track u.id) {
                  <tr>
                    <td><a class="mono" [routerLink]="['/users', u.id]">{{ u.id }}</a></td>
                    <td>
                      <span class="mono">{{ u.subOrgId }}</span>
                      <div class="muted" style="font-size:11px">{{ store.subOrgName(u.subOrgId) }}</div>
                    </td>
                    <td class="mono">{{ store.maskEmail(u.email) }}</td>
                    <td>{{ store.customerRoleLabel(u.role) }}</td>
                    <td class="sec">{{ u.scope }}</td>
                    <td>
                      <span class="st"><span class="dot" [class.dot-green]="u.active" [class.dot-red]="!u.active"></span>{{ u.active ? 'Active' : 'Inactive' }}</span>
                      @if (u.invitePending) { <span class="pill pill-amber" style="margin-left:5px">Pending</span> }
                    </td>
                    <td class="mono muted" [title]="'by ' + (u.createdBy || '—')">{{ (u.createdAt || '—').slice(0, 10) }}</td>
                    <td class="r">
                      @if (store.can('users.write')) {
                        <button class="btn btn-sm" (click)="toggleMenu($event, u.id)">Actions ▾</button>
                      }
                      @if (userMenuId() === u.id) {
                        <div class="menu-pop" [style.top.px]="menuY" [style.left.px]="menuX" (click)="$event.stopPropagation()">
                          <button class="menu-item" (click)="userMenuId.set(null); forceReinvite(u.id)">Force re-invite</button>
                          <button class="menu-item" (click)="userMenuId.set(null); resetMfa(u.id)">Reset MFA</button>
                          <button class="menu-item" [class.danger]="u.active" (click)="userMenuId.set(null); toggleUser(u.id)">
                            {{ u.active ? 'Deactivate member' : 'Reactivate member' }}
                          </button>
                          <button class="menu-item danger" (click)="userMenuId.set(null); openRemoveUser(u)">Remove from org</button>
                        </div>
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </div>
      }

      <!-- TAB 3: PLAN, ACCESS TENURE & EXPIRING CREDITS -->
      @if (tab() === 'credits') {
        <div class="kpi-grid">
          <div class="kpi">
            <div class="kpi-label">Access tenure</div>
            <div class="kpi-val" style="font-size:17px" [style.color]="store.isAccessExpired(o) ? 'var(--red)' : store.isExpiringSoon(o) ? 'var(--warn)' : ''">
              {{ o.accessValidUntil ? o.accessValidUntil : 'Perpetual' }}
            </div>
            <div class="kpi-sub">
              @if (o.accessValidUntil) {
                On expiry: <b>{{ expiryActionLabel(o.onExpiryAction) }}</b>
              } @else {
                Internal exempt org
              }
            </div>
          </div>
          <div class="kpi">
            <div class="kpi-label">Available balance</div>
            <div class="kpi-val">{{ o.type === 'internal' ? 'Unlimited' : store.fmtNum(store.minutesRemaining(o)) + 'm' }}</div>
            <div class="kpi-sub">{{ store.planName(o.planId) }} · Auto top-up: {{ o.autoTopUp ? 'On' : 'Off' }}</div>
          </div>
          <div class="kpi">
            <div class="kpi-label">Seats</div>
            <div class="kpi-val">{{ store.orgSeatsUsed(o) }} / {{ store.orgSeatLimit(o) ?? '∞' }}</div>
            <div class="kpi-sub">Active &amp; pending members</div>
          </div>
          @if (store.isFull()) {
          <div class="kpi">
            <div class="kpi-label">Exempt usage cost</div>
            <div class="kpi-val">{{ store.fmtNum(orgExemptTotal().mins) }}m</div>
            <div class="kpi-sub">0 billed · Cost {{ store.fmtInr(orgExemptTotal().cost) }}</div>
          </div>
          }
        </div>

        @if (store.can('orgs.write')) {
          <div style="display:flex; gap:8px; margin-bottom:14px; flex-wrap:wrap">
            <button class="btn btn-primary" (click)="openAssignPlan(o)">Assign / change plan</button>
            <button class="btn" (click)="openExtendAccess(o)">Extend access</button>
          </div>
        }

        <!-- Seats, Enterprise Features & Add-ons (Full release) -->
        @if (store.isFull()) {
        <div class="card" style="margin-bottom:14px">
          <div class="card-head">
            <h3>Sub-Organizations ({{ orgSubOrgs().length }})</h3>
            @if (store.can('orgs.write')) {
              <button class="btn btn-sm" (click)="openAddSubOrg()">+ Add sub-org</button>
            }
          </div>
          <div class="scroll-x">
            <table class="tbl">
              <thead><tr><th>Sub-Org ID</th><th>Name</th><th class="r">Users</th><th>Status</th></tr></thead>
              <tbody>
                @for (s of orgSubOrgs(); track s.id) {
                  <tr>
                    <td class="mono">{{ s.id }}</td>
                    <td>{{ s.name }} @if (s.isDefault) { <span class="pill" style="margin-left:5px; font-size:10.5px">Default</span> }</td>
                    <td class="r num">{{ subOrgUserCount(s.id) }}</td>
                    <td><span class="st"><span class="dot" [class.dot-green]="s.status === 'active'" [class.dot-red]="s.status !== 'active'"></span>{{ s.status }}</span></td>
                  </tr>
                } @empty {
                  <tr><td colspan="4"><div class="empty">No sub-organizations yet.</div></td></tr>
                }
              </tbody>
            </table>
          </div>
        </div>

        <div class="card card-pad" style="margin-bottom:14px; display:grid; gap:12px">
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px">
            <div>
              <h3 style="margin:0; font-size:14px">Seats & Enterprise Features</h3>
              <div class="muted" style="font-size:12px">
                @let seatLim = store.orgSeatLimit(o);
                @let seatsUsed = store.orgSeatsUsed(o);
                Seats: <b>{{ seatsUsed }} / {{ seatLim ?? '∞' }}</b>
                @if (store.addonMrr(o)) { · Add-on MRR: <b>{{ store.fmtInr(store.addonMrr(o)) }}/mo</b> }
              </div>
            </div>
            @if (seatLim !== null) {
              <div class="bar" [class.low]="seatsUsed >= seatLim" style="min-width:160px">
                <span [style.width.%]="seatLim ? MathMin(100, (seatsUsed / seatLim) * 100) : 0"></span>
              </div>
            }
          </div>

          <div style="display:flex; gap:6px; flex-wrap:wrap">
            @for (feat of store.orgFeatures(o); track feat.feature) {
              <span class="pill" [class.pill-indigo]="feat.source === 'plan'" [class.pill-green]="feat.source === 'addon'">
                {{ feat.label }} ({{ feat.source }})
              </span>
            } @empty {
              <span class="muted" style="font-size:12px">No enterprise add-on features enabled on this plan yet.</span>
            }
          </div>

          <div style="border-top:1px solid var(--ds-border); padding-top:10px; display:grid; gap:10px">
            <div class="muted" style="font-size:12px; font-weight:600">Toggle Enterprise Add-ons</div>
            <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(220px, 1fr)); gap:8px">
              @for (a of store.addonsCatalog(); track a.id) {
                <label style="display:flex; align-items:flex-start; gap:7px; font-size:12.5px; cursor:pointer">
                  <input type="checkbox" [checked]="hasDraftAddon(a.id)" [disabled]="!canEditAddons()" (change)="toggleDraftAddon(a.id)" />
                  <div>
                    <div><b>{{ a.name }}</b> <span class="muted">({{ store.fmtInr(a.priceInrMonthly) }}/mo)</span></div>
                    <div class="muted" style="font-size:11px">{{ a.description }}</div>
                  </div>
                </label>
              }
            </div>
            <div class="grid-2" style="gap:10px">
              <div class="field">
                <label>Seat limit override (blank = plan + add-ons default)</label>
                <input type="number" class="inp" [(ngModel)]="draftSeatOverride" [disabled]="!canEditAddons()" placeholder="Plan default" />
              </div>
              <div class="field">
                <label>Reason for seat / add-on change</label>
                <input class="inp" [(ngModel)]="addonReason" [disabled]="!canEditAddons()" placeholder="e.g. Enabled PII Redaction add-on" />
              </div>
            </div>
            <div style="display:flex; justify-content:flex-end">
              <button
                class="btn btn-primary"
                [disabled]="!canEditAddons() || !addonReason.trim()"
                [title]="canEditAddons() ? 'Save add-ons & seat limit' : store.whyDenied('plans.write')"
                (click)="saveAddonsAndSeats(o)"
              >{{ store.isSuperAdmin() ? 'Save add-ons & seats' : 'Send to Approvals' }}</button>
            </div>
          </div>
        </div>
        }

        <!-- Credit Lots (FIFO Expiring Pools) -->
        <div class="card" style="margin-bottom:14px">
          <div class="card-head"><h3>Plan history</h3><span class="muted" style="font-size:12px">Customer since {{ store.customerSince(o.id) || 'not yet paid' }}</span></div>
          <div class="scroll-x">
            <table class="tbl">
              <thead><tr><th>Plan</th><th>From</th><th>To</th><th>Changed by</th><th>Reason</th></tr></thead>
              <tbody>
                @for (h of store.orgPlanHistory(o.id); track h.id) {
                  <tr>
                    <td><b>{{ h.planName }}</b> @if (!h.to) { <span class="pill pill-indigo" style="margin-left:5px; font-size:10.5px">Current</span> }</td>
                    <td class="mono">{{ h.from }}</td>
                    <td class="mono muted">{{ h.to || '—' }}</td>
                    <td class="mono">{{ h.by }}</td>
                    <td class="sec">{{ h.reason }}</td>
                  </tr>
                } @empty {
                  <tr><td colspan="5"><div class="empty">No plan history.</div></td></tr>
                }
              </tbody>
            </table>
          </div>
        </div>

        <div class="card" style="margin-bottom:14px">
          <div class="card-head">
            <h3>Credit Lots (FIFO consumption · expires earliest first)</h3>
            <span class="muted" style="font-size:12px">{{ orgCreditLots().length }} lots</span>
          </div>
          <div class="scroll-x">
            <table class="tbl">
              <thead><tr><th>Lot</th><th>Source</th><th>Remaining</th><th>Granted</th><th>Expires</th><th>Status</th></tr></thead>
              <tbody>
                @for (lot of orgCreditLots(); track lot.id) {
                  <tr>
                    <td><b>{{ lot.label }}</b></td>
                    <td><span class="pill">{{ lot.source }}</span></td>
                    <td>
                      <div style="display:flex; align-items:center; gap:8px">
                        <div class="bar"><span [style.width.%]="lot.minutesTotal ? (lot.minutesRemaining / lot.minutesTotal) * 100 : 0"></span></div>
                        <span class="mono">{{ store.fmtNum(lot.minutesRemaining) }} / {{ store.fmtNum(lot.minutesTotal) }}m</span>
                      </div>
                    </td>
                    <td class="mono muted">{{ lot.grantedAt }}</td>
                    <td class="mono">{{ lot.expiresAt || 'Never' }}</td>
                    <td>
                      <span class="pill" [class.pill-green]="lot.status === 'active'" [class.pill-amber]="lot.status === 'expiring_soon'" [class.pill-red]="lot.status === 'expired'">
                        {{ lot.status.replace('_', ' ') }}
                      </span>
                    </td>
                  </tr>
                } @empty {
                  <tr><td colspan="6"><div class="empty">No credit lots recorded.</div></td></tr>
                }
              </tbody>
            </table>
          </div>
        </div>

        <!-- Ledger (Full release) -->
        @if (store.isFull()) {
        <div class="card">
          <div class="card-head">
            <h3>Credits Ledger</h3>
            <span class="muted" style="font-size:12px">Manual credit grants are handled offline for now</span>
          </div>
          <div class="scroll-x">
            <table class="tbl">
              <thead><tr><th>When</th><th>Kind</th><th class="r">Minutes</th><th class="r">Amount / Cost</th><th>Expires</th><th>Reason</th></tr></thead>
              <tbody>
                @for (l of pagedLedger(); track l.id) {
                  <tr>
                    <td class="mono muted">{{ l.timestamp.slice(5, 16).replace('T', ' ') }}</td>
                    <td><span class="pill" [class.pill-indigo]="l.kind === 'exempt_usage'" [class.pill-red]="l.kind === 'clawback'">{{ l.kind }}</span></td>
                    <td class="r mono">{{ l.kind === 'exempt_usage' ? '0 (' + l.exemptMinutes + 'm exempt)' : (l.minutesDelta > 0 ? '+' : '') + store.fmtNum(l.minutesDelta) }}</td>
                    <td class="r mono">{{ l.internalCostInr ? store.fmtInr(l.internalCostInr) + ' cost' : store.fmtInr(l.amountInr) }}</td>
                    <td class="mono muted">{{ l.expiresAt || '—' }}</td>
                    <td class="sec">{{ l.reason }}</td>
                  </tr>
                } @empty {
                  <tr><td colspan="6"><div class="empty">No ledger entries.</div></td></tr>
                }
              </tbody>
            </table>
          </div>
          <app-pager [total]="orgLedger().length" [page]="ledPage()" [pageSize]="15" (pageChange)="ledPage.set($event)" />
        </div>
        }
      }

      <!-- TAB 4: BILLING -->
      @if (tab() === 'billing') {
        <div class="card card-pad" style="margin-bottom:14px">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px">
            <div>
              <h3 style="margin:0; font-size:14px">Usage, Revenue & Cost</h3>
              <div class="muted" style="font-size:12px">Overage blocks used: <b>{{ o.overageBlocksUsed }}</b></div>
            </div>
            @if (store.can('billing.export')) { <button class="btn btn-sm" (click)="exportOrgBillingCsv(o)">Export CSV</button> }
          </div>
          <div class="chart-bars">
            @for (m of orgMonthly(); track m.month) {
              <div class="bar-col">
                <div class="bar-pair">
                  <div class="b-rev" [style.height.%]="barHeight(m.revenueInr)"></div>
                  <div class="b-cost" [style.height.%]="barHeight(totalCost(m) + m.exemptCostInr)"></div>
                </div>
                <div class="mono muted" style="font-size:11px">{{ m.month }}</div>
              </div>
            }
          </div>
        </div>

        <div class="card">
          <div class="scroll-x">
            <table class="tbl">
              <thead><tr><th>Month</th><th class="r">Paid Min</th><th class="r">Exempt Min</th><th class="r">Revenue</th><th class="r">Vendor Cost</th><th class="r">Exempt Cost</th><th class="r">Margin</th></tr></thead>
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

      <!-- TAB 5: RETENTION -->
      @if (tab() === 'retention' && retDraft()) {
        <div class="card card-pad" style="display:grid; gap:14px">
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px">
            <div>
              <h3 style="margin:0; font-size:14.5px">Retention TTLs & Legal Hold</h3>
              <div class="muted" style="font-size:12px">Updated {{ retDraft()!.updatedAt }} by {{ retDraft()!.updatedBy }}</div>
            </div>
            <label style="display:flex; align-items:center; gap:8px; font-weight:600; cursor:pointer">
              <input type="checkbox" [ngModel]="retDraft()!.legalHold" [disabled]="!store.can('retention.write')" (ngModelChange)="patchRet('legalHold', $event)" />
              <span class="pill" [class.pill-red]="retDraft()!.legalHold">Legal Hold {{ retDraft()!.legalHold ? 'ON' : 'Off' }}</span>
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
              <span>Dry-run: <b>{{ purgePreview() }}</b> expired artifacts ready for deletion.</span>
              @if (store.can('retention.write')) { <button class="btn btn-sm btn-danger" (click)="runPurge(o.id)">Schedule purge</button> }
            </div>
          }
          <div style="display:flex; gap:8px; justify-content:flex-end">
            <button class="btn" (click)="purgePreview.set(store.previewPurge(o.id).total)">Preview purge</button>
            @if (store.can('retention.write')) { <button class="btn btn-primary" (click)="saveRetention()">Save policy</button> }
          </div>
        </div>
      }

      <!-- TAB 6: AGENTS -->
      @if (tab() === 'agents') {
        @if (store.can('sessions.start')) {
          <div class="callout" style="margin-bottom:12px">
            <span>Edit agents in the customer's Echo portal through a timed, audited support session.</span>
            <button class="btn btn-sm btn-primary" (click)="openSessionModal()">Log in to customer portal ↗</button>
          </div>
        }
        <div class="card">
          <div class="scroll-x">
            <table class="tbl">
              <thead><tr><th>Agent ID</th><th>Name</th><th>Engine</th><th class="r">Calls (MTD)</th><th class="r">Minutes</th><th class="r">Est. cost</th><th class="r">₹/min</th><th>Status</th><th>Updated</th><th class="r"></th></tr></thead>
              <tbody>
                @for (ag of orgAgents(); track ag.id) {
                  <tr>
                    <td class="mono">{{ ag.id }}</td>
                    <td><b>{{ ag.name }}</b> @if (ag.createdByStaff) { <span class="pill pill-indigo">Staff</span> }</td>
                    <td><span class="pill">{{ presetLabels[ag.preset] }}</span><div class="sec" style="font-size:11.5px">{{ ag.engine }}</div></td>
                    @let c = store.agentCost(ag);
                    <td class="r">{{ store.fmtNum(ag.callsMtd) }}</td>
                    <td class="r">{{ store.fmtNum(ag.minutesMtd) }}</td>
                    <td class="r" [title]="'Telco ' + store.fmtInr(c.telco) + ' · Engine ' + store.fmtInr(c.engine) + ' · Analysis ' + store.fmtInr(c.analysis)"><b>{{ store.fmtInr(c.total) }}</b></td>
                    <td class="r mono">{{ c.perMin ? '₹' + c.perMin.toFixed(2) : '—' }}</td>
                    <td><span class="st"><span class="dot" [class.dot-green]="ag.status === 'published'"></span>{{ ag.status }}</span></td>
                    <td class="mono muted">{{ ag.updatedAt }}</td>
                    <td class="r">
                      @if (store.can('agents.build')) {
                        <button class="btn btn-sm" (click)="editAgent()">Edit in Echo ↗</button>
                      }
                    </td>
                  </tr>
                } @empty {
                  <tr><td colspan="10"><div class="empty">No agents yet.</div></td></tr>
                }
              </tbody>
              @if (orgAgents().length) {
                <tfoot><tr>
                  <td colspan="3"><b>Total</b></td>
                  <td class="r"><b>{{ store.fmtNum(agentTotals().calls) }}</b></td>
                  <td class="r"><b>{{ store.fmtNum(agentTotals().minutes) }}</b></td>
                  <td class="r"><b>{{ store.fmtInr(agentTotals().cost) }}</b></td>
                  <td class="r mono">{{ agentTotals().minutes ? '₹' + (agentTotals().cost / agentTotals().minutes).toFixed(2) : '—' }}</td>
                  <td colspan="3"></td>
                </tr></tfoot>
              }
            </table>
          </div>
        </div>
        <div class="muted" style="font-size:11.5px; margin-top:8px">
          Estimated: minutes × (telco ₹{{ telcoRate }} + engine rate for the agent's current preset) + ₹{{ analysisRate }} post-call analysis per call.
          Engine rates: Balanced ₹{{ engineRates.balanced }} · High intelligence ₹{{ engineRates.high_intelligence }} · Cost saver ₹{{ engineRates.cost_saver }} · Custom ₹{{ engineRates.custom }} per min.
          Echo does not yet store the engine or token usage per call, so a preset change re-prices past calls.
        </div>
      }

      <!-- TAB 7: ACTIVITY -->
      @if (tab() === 'sessions') {
        <div class="card">
          <div class="card-head"><h3>Org Audit Trail ({{ orgAudit().length }})</h3></div>
          <div class="scroll-x">
            <table class="tbl">
              <thead><tr><th>When</th><th>Actor</th><th>Action</th><th>Target</th><th>Reason</th><th>PII</th></tr></thead>
              <tbody>
                @for (a of orgAudit(); track a.id) {
                  <tr>
                    <td class="mono muted">{{ a.timestamp.slice(5, 16).replace('T', ' ') }}</td>
                    <td>{{ store.maskEmail(a.actor) }}</td>
                    <td class="mono">{{ a.action }}</td>
                    <td>{{ a.target }}</td>
                    <td class="sec">{{ a.reason }}</td>
                    <td>@if (a.piiViewed) { <span class="pill pill-amber">PII</span> } @else { — }</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </div>
      }

      <!-- MODALS -->
      @if (modal() === 'assignPlan') {
        <div class="modal-backdrop" (click)="modal.set(null)">
          <div class="modal" (click)="$event.stopPropagation()">
            <div class="modal-head"><h3>Assign Plan · {{ o.name }}</h3><button class="btn btn-sm" (click)="modal.set(null)">×</button></div>
            <div class="modal-body">
              <div class="field"><label>Plan</label>
                <select class="sel" [(ngModel)]="mPlanId">
                  @for (p of store.state().plans; track p.id) { <option [value]="p.id">{{ p.name }} ({{ store.fmtNum(p.includedMinutes) }}m · {{ store.fmtInr(p.priceInr) }})</option> }
                </select>
              </div>
              <div class="grid-2" style="gap:10px">
                <div class="field"><label>Effective</label>
                  <select class="sel" [(ngModel)]="mEffective">
                    <option value="now">Immediately</option>
                    <option value="next_period">Next cycle</option>
                  </select>
                </div>
                <div class="field"><label>Access valid until</label><input type="date" class="inp" [(ngModel)]="mValidUntil" /></div>
              </div>
              <div class="field"><label>Reason</label><input class="inp" [(ngModel)]="mReason" placeholder="e.g. Phase 1 renewal" /></div>
            </div>
            <div class="modal-foot">
              <button class="btn" (click)="modal.set(null)">Cancel</button>
              <button class="btn btn-primary" [disabled]="!mReason.trim()" (click)="submitAssignPlan(o.id)">Assign plan</button>
            </div>
          </div>
        </div>
      }

      @if (modal() === 'extendAccess') {
        <div class="modal-backdrop" (click)="modal.set(null)">
          <div class="modal" (click)="$event.stopPropagation()">
            <div class="modal-head"><h3>Extend Access Tenure · {{ o.name }}</h3><button class="btn btn-sm" (click)="modal.set(null)">×</button></div>
            <div class="modal-body">
              <div class="field"><label>New access valid until date</label><input type="date" class="inp" [(ngModel)]="mValidUntil" /></div>
              <div class="field"><label>Behavior on expiry</label>
                <select class="sel" [(ngModel)]="mOnExpiry">
                  <option value="block_dial">Block new dials (read access stays open)</option>
                  <option value="suspend_workspace">Suspend workspace completely</option>
                  <option value="auto_renew">Auto-renew &amp; bill next cycle</option>
                </select>
              </div>
              <div class="field"><label>Reason</label><input class="inp" [(ngModel)]="mReason" placeholder="e.g. Approved 14-day pilot extension" /></div>
            </div>
            <div class="modal-foot">
              <button class="btn" (click)="modal.set(null)">Cancel</button>
              <button class="btn btn-primary" [disabled]="!mValidUntil || !mReason.trim()" (click)="submitExtendAccess(o.id)">Save tenure</button>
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
              <div class="field"><label>Reason</label><input class="inp" [(ngModel)]="mReason" placeholder="Ticket verification notes" /></div>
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
            <div class="modal-head"><h3>Log in to customer portal · {{ o.id }}</h3><button class="btn btn-sm" (click)="modal.set(null)">×</button></div>
            <div class="modal-body">
              <p class="sec" style="margin:0">Opens Echo for this org in a new tab. Access is timed, audited and test calls are not billed.</p>
              <div class="field"><label>Reason</label><input class="inp" [(ngModel)]="mReason" placeholder="e.g. Tune multi-row prompt" /></div>
              <div class="field"><label>Expiry</label>
                <select class="sel" [(ngModel)]="mDuration"><option [value]="15">15 min</option><option [value]="30">30 min</option><option [value]="60">60 min</option></select>
              </div>
              <label style="display:flex; gap:8px; align-items:center"><input type="checkbox" [(ngModel)]="mNotify" /> Notify org admins</label>
            </div>
            <div class="modal-foot">
              <button class="btn" (click)="modal.set(null)">Cancel</button>
              <button class="btn btn-primary" [disabled]="!mReason.trim()" (click)="submitSession(o.id)">Open portal ↗</button>
            </div>
          </div>
        </div>
      }

      @if (modal() === 'lifecycle') {
        <div class="modal-backdrop" (click)="modal.set(null)">
          <div class="modal" (click)="$event.stopPropagation()">
            <div class="modal-head"><h3>{{ lifecycleLabel() }} {{ o.id }}</h3><button class="btn btn-sm" (click)="modal.set(null)">×</button></div>
            <div class="modal-body">
              @if (store.isFull() && !store.isSuperAdmin()) { <div class="callout"><span>This goes to a super admin for final confirmation.</span></div> }
              <div class="field"><label>Reason</label><input class="inp" [(ngModel)]="mReason" /></div>
            </div>
            <div class="modal-foot">
              <button class="btn" (click)="modal.set(null)">Cancel</button>
              <button class="btn" [class.btn-danger]="mTargetStatus !== 'active'" [class.btn-primary]="mTargetStatus === 'active'" [disabled]="!mReason.trim()" (click)="submitLifecycle(o.id)">{{ (store.isSuperAdmin() || !store.isFull()) ? lifecycleLabel() : 'Send for approval' }}</button>
            </div>
          </div>
        </div>
      }

      @if (modal() === 'addUser') {
        <div class="modal-backdrop" (click)="modal.set(null)">
          <div class="modal" (click)="$event.stopPropagation()">
            <div class="modal-head"><h3>Add User · {{ o.name }}</h3><button class="btn btn-sm" (click)="modal.set(null)">×</button></div>
            <div class="modal-body">
              @let sLimit = store.orgSeatLimit(o);
              @let sUsed = store.orgSeatsUsed(o);
              <div class="callout" [class.callout-warn]="sLimit !== null && sUsed >= sLimit">
                <span>Seats: <b>{{ sUsed }} / {{ sLimit ?? '∞' }}</b></span>
                @if (sLimit !== null && sUsed >= sLimit) {
                  <span>Limit reached · Add Extra seats or raise plan limit</span>
                }
              </div>
              <div class="field"><label>Sub-organization</label>
                <select class="sel" [(ngModel)]="uSubOrgId">
                  @for (s of orgSubOrgs(); track s.id) { <option [value]="s.id">{{ s.id }} — {{ s.name }}</option> }
                </select>
              </div>
              <div class="field"><label>Work email</label><input class="inp" [(ngModel)]="uEmail" placeholder="e.g. anita@company.in" /></div>
              <div class="field"><label>Full name</label><input class="inp" [(ngModel)]="uName" placeholder="e.g. Anita Deshmukh" /></div>
              <div class="grid-2" style="gap:10px">
                <div class="field"><label>Workspace role</label>
                  <select class="sel" [(ngModel)]="uRole">
                    @for (r of customerRoles; track r) { <option [value]="r">{{ customerRoleLabels[r] }}</option> }
                  </select>
                </div>
                @if (store.isFull()) {
                  <div class="field"><label>External ID (optional)</label><input class="inp mono" [(ngModel)]="uExternalId" placeholder="crm_usr_901" /></div>
                }
              </div>
              <div class="field"><label>Reason</label><input class="inp" [(ngModel)]="mReason" placeholder="e.g. Onboarding logistics ops lead" /></div>
            </div>
            <div class="modal-foot">
              <button class="btn" (click)="modal.set(null)">Cancel</button>
              <button
                class="btn btn-primary"
                [disabled]="!uEmail.trim() || !uName.trim() || !mReason.trim() || (sLimit !== null && sUsed >= sLimit)"
                (click)="submitAddUser(o.id)"
              >{{ (store.isSuperAdmin() || !store.isFull()) ? 'Add user' : 'Send to Approvals' }}</button>
            </div>
          </div>
        </div>
      }

      @if (modal() === 'removeUser' && targetUser()) {
        <div class="modal-backdrop" (click)="modal.set(null)">
          <div class="modal" (click)="$event.stopPropagation()">
            <div class="modal-head"><h3>Remove User from {{ o.name }}</h3><button class="btn btn-sm" (click)="modal.set(null)">×</button></div>
            <div class="modal-body">
              <p class="sec" style="margin:0">Removing <b class="mono">{{ targetUser()!.email }}</b> revokes access to this workspace immediately.</p>
              <div class="field"><label>Reason</label><input class="inp" [(ngModel)]="mReason" placeholder="e.g. Offboarded vendor" /></div>
            </div>
            <div class="modal-foot">
              <button class="btn" (click)="modal.set(null)">Cancel</button>
              <button class="btn btn-danger" [disabled]="!mReason.trim()" (click)="submitRemoveUser()">Remove user</button>
            </div>
          </div>
        </div>
      }

      @if (modal() === 'addSubOrg') {
        <div class="modal-backdrop" (click)="modal.set(null)">
          <div class="modal" (click)="$event.stopPropagation()">
            <div class="modal-head"><h3>Add Sub-Organization · {{ o.name }}</h3><button class="btn btn-sm" (click)="modal.set(null)">×</button></div>
            <div class="modal-body">
              <div class="callout" style="font-size:11.5px; padding:7px 10px">
                <span>Generates the next 6-digit Sub-Org ID under <code class="mono">{{ o.id }}</code> (e.g. <code class="mono">{{ o.id }}02</code>).</span>
              </div>
              <div class="field"><label>Sub-organization name</label><input class="inp" [(ngModel)]="newSubOrgName" placeholder="e.g. North Region" /></div>
            </div>
            <div class="modal-foot">
              <button class="btn" (click)="modal.set(null)">Cancel</button>
              <button class="btn btn-primary" [disabled]="!newSubOrgName.trim()" (click)="submitAddSubOrg(o.id)">Create sub-org</button>
            </div>
          </div>
        </div>
      }
    } @else {
      <div class="empty">Organization not found. <a routerLink="/orgs">Back</a></div>
    }
  `,
  styles: [`
    .sub-panel { border-top: 1px solid var(--ds-border); padding: 12px 16px; background: var(--ds-hover); }
    .row-sel td { background: var(--ds-hover); }
    .chart-bars { display: flex; align-items: flex-end; gap: 16px; height: 110px; padding: 10px 4px 0; border-bottom: 1px solid var(--ds-border); }
    .bar-col { flex: 1; display: grid; gap: 4px; justify-items: center; }
    .bar-pair { display: flex; align-items: flex-end; gap: 4px; height: 84px; width: 100%; justify-content: center; }
    .b-rev { width: 14px; background: var(--admin-accent); border-radius: 3px 3px 0 0; min-height: 3px; }
  .kv { display: grid; grid-template-columns: 130px 1fr; gap: 10px; font-size: 13px; }
    .kv > span:first-child { color: var(--ds-text-muted); }
    .b-cost { width: 14px; background: var(--warn); border-radius: 3px 3px 0 0; min-height: 3px; }
  `],
})
export class OrgDetailComponent {
  readonly store = inject(MockStoreService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly retentionFields = [
    { key: 'recordingsDays', label: 'Audio recordings' },
    { key: 'transcriptsDays', label: 'Transcripts' },
    { key: 'uploadsDays', label: 'Uploaded sheets' },
    { key: 'exportsDays', label: 'Exports' },
    { key: 'callOutputsDays', label: 'Call outputs' },
  ] as const;

  readonly tabs: { key: OrgTab; label: string }[] = [
    { key: 'overview', label: 'Overview' },
    { key: 'users', label: 'Users' },
    { key: 'credits', label: 'Plan & credits' },
    { key: 'billing', label: 'Billing' },
    { key: 'retention', label: 'Retention' },
    { key: 'agents', label: 'Agents' },
    { key: 'sessions', label: 'Activity' },
  ];

  readonly visibleTabs = computed(() => this.tabs.filter((t) => this.store.orgTabEnabled(t.key)));

  orgId = signal('');
  tab = signal<OrgTab>('overview');
  modal = signal<'assignPlan' | 'extendAccess' | 'unlock' | 'session' | 'lifecycle' | 'addUser' | 'removeUser' | 'addSubOrg' | null>(null);
  targetUser = signal<CustomerUser | null>(null);
  editing = signal(false);
  editReason = '';
  purgePreview = signal<number | null>(null);
  retDraft = signal<RetentionPolicy | null>(null);
  userQ = signal('');
  ledPage = signal(0);
  userMenuId = signal<string | null>(null);
  menuX = 0;
  menuY = 0;

  readonly customerRoles: CustomerRole[] = ['org_admin', 'org_agent_admin', 'campaign_manager', 'viewer'];
  readonly customerRoleLabels = CUSTOMER_ROLE_LABELS;
  uEmail = '';
  uName = '';
  uSubOrgId = '';
  newSubOrgName = '';
  uRole: CustomerRole = 'campaign_manager';
  uExternalId = '';

  draftAddons: string[] = [];
  draftSeatOverride: number | null = null;
  addonReason = '';

  editAccessPolicy: OrgAccessPolicy = 'email_only';
  editDomains = '';
  editSso: Org['ssoMode'] = 'Email + OTP';
  editOwner = 'st_rushil';
  mPlanId = '';
  mEffective: 'now' | 'next_period' = 'now';
  mValidUntil = addDaysIso(30);
  mOnExpiry: OnExpiryAction = 'block_dial';
  mReason = '';
  mUnlockEmail = '';
  mDuration: 15 | 30 | 60 = 30;
  mNotify = true;
  mTargetStatus: 'suspended' | 'active' | 'closed' = 'suspended';

  readonly org = computed(() => this.store.state().orgs.find((o) => o.id === this.orgId()) || null);
  readonly orgSubOrgs = computed(() => this.store.orgSubOrgs(this.orgId()));
  readonly orgUsers = computed(() => this.store.state().users.filter((u) => u.orgId === this.orgId()));
  readonly filteredOrgUsers = computed(() => {
    const q = this.userQ().trim().toLowerCase();
    return this.orgUsers().filter((u) => !q || `${u.id} ${u.subOrgId} ${this.store.subOrgName(u.subOrgId)} ${u.name} ${u.email} ${u.role}`.toLowerCase().includes(q));
  });
  readonly activeOwnersCount = computed(() => this.orgUsers().filter((u) => u.active && u.role === 'org_admin').length);
  readonly orgCreditLots = computed(() => this.store.orgCreditLots(this.orgId()));
  readonly orgLedger = computed(() => this.store.state().ledger.filter((l) => l.orgId === this.orgId()));
  readonly pagedLedger = computed(() => {
    const s = this.ledPage() * 15;
    return this.orgLedger().slice(s, s + 15);
  });
  readonly orgMonthly = computed(() => this.store.state().monthlyUsage.filter((m) => m.orgId === this.orgId()));
  readonly orgAgents = computed(() => this.store.state().agents.filter((a) => a.orgId === this.orgId()));
  readonly presetLabels = ENGINE_PRESET_LABELS;
  readonly engineRates = ENGINE_RATE_INR_PER_MIN;
  readonly telcoRate = TELCO_RATE_INR_PER_MIN;
  readonly analysisRate = ANALYSIS_INR_PER_CALL;
  readonly agentTotals = computed(() =>
    this.orgAgents().reduce(
      (t, a) => ({ calls: t.calls + a.callsMtd, minutes: t.minutes + a.minutesMtd, cost: t.cost + this.store.agentCost(a).total }),
      { calls: 0, minutes: 0, cost: 0 }
    )
  );
  readonly orgAudit = computed(() => this.store.state().audit.filter((a) => a.orgId === this.orgId()));
  readonly histKind = signal('');
  readonly histAll = signal(false);
  readonly historyRows = computed(() => {
    const k = this.histKind();
    return this.orgAudit().filter((a) => !k || a.action.startsWith(k) || (k === 'plan' && (a.action.startsWith('plan') || a.action.startsWith('credit'))));
  });
  readonly selSubOrg = signal<string | null>(null);
  subName = '';
  readonly selSubOrgObj = computed(() => this.orgSubOrgs().find((s) => s.id === this.selSubOrg()) || null);
  readonly subOrgMembers = computed(() => this.orgUsers().filter((u) => u.subOrgId === this.selSubOrg()));
  openSubOrg(id: string, name: string): void {
    this.selSubOrg.set(this.selSubOrg() === id ? null : id);
    this.subName = name;
  }
  readonly orgExemptTotal = computed(() =>
    this.orgLedger()
      .filter((l) => l.kind === 'exempt_usage')
      .reduce((acc, l) => ({ mins: acc.mins + (l.exemptMinutes || 0), cost: acc.cost + (l.internalCostInr || 0) }), { mins: 0, cost: 0 })
  );

  constructor() {
    effect(() => {
      if (!this.store.orgTabEnabled(this.tab())) this.tab.set('overview');
    });
    this.route.paramMap.subscribe((pm) => {
      const id = pm.get('id') || '';
      this.orgId.set(id);
      this.store.recordRecentOrg(id);
      this.ledPage.set(0);
      this.userMenuId.set(null);
      const o = this.store.state().orgs.find((x) => x.id === id);
      if (o) {
        this.editAccessPolicy = o.accessPolicy;
        this.editDomains = o.domains.join(', ');
        this.editSso = o.ssoMode;
        this.editOwner = o.accountOwnerStaffId;
        this.draftAddons = [...(o.addonIds ?? [])];
        this.draftSeatOverride = o.seatLimitOverride ?? null;
        this.addonReason = '';
      }
      const ret = this.store.state().retentionPolicies.find((r) => r.orgId === id);
      this.retDraft.set(ret ? { ...ret } : null);
      this.purgePreview.set(null);
    });
  }

  @HostListener('document:click')
  closeMenus(): void { this.userMenuId.set(null); }

  @HostListener('document:keydown.escape')
  onEsc(): void { this.modal.set(null); this.userMenuId.set(null); }

  toggleMenu(ev: MouseEvent, id: string): void {
    ev.stopPropagation();
    if (this.userMenuId() === id) { this.userMenuId.set(null); return; }
    const rect = (ev.target as HTMLElement).getBoundingClientRect();
    this.menuX = Math.max(12, rect.right - 185);
    this.menuY = rect.bottom + 4;
    this.userMenuId.set(id);
  }

  expiryActionLabel(a: OnExpiryAction): string {
    return a === 'auto_renew' ? 'Auto-renew cycle' : a === 'suspend_workspace' ? 'Suspend workspace' : 'Block new dials';
  }

  forceReinvite(userId: string): void { this.store.forceReinvite(userId); }
  resetMfa(userId: string): void { this.store.resetUserMfa(userId, 'MFA reset via support'); }
  toggleUser(userId: string): void { this.store.toggleUserActive(userId, 'Toggled active state'); }

  MathMin(a: number, b: number): number { return Math.min(a, b); }

  canEditAddons(): boolean {
    return this.store.can('plans.write') || this.store.can('orgs.write');
  }
  hasDraftAddon(id: string): boolean {
    return this.draftAddons.includes(id);
  }
  toggleDraftAddon(id: string): void {
    this.draftAddons = this.hasDraftAddon(id) ? this.draftAddons.filter((x) => x !== id) : [...this.draftAddons, id];
  }
  saveAddonsAndSeats(o: Org): void {
    this.store.setOrgAddons(o.id, this.draftAddons, this.addonReason);
    if ((o.seatLimitOverride ?? null) !== (this.draftSeatOverride ?? null)) {
      this.store.setSeatOverride(o.id, this.draftSeatOverride === undefined || this.draftSeatOverride === ('' as any) ? null : Number(this.draftSeatOverride), this.addonReason);
    }
    this.addonReason = '';
  }

  subOrgUserCount(subOrgId: string): number {
    return this.orgUsers().filter((u) => u.subOrgId === subOrgId).length;
  }
  openAddSubOrg(): void {
    this.newSubOrgName = '';
    this.modal.set('addSubOrg');
  }
  submitAddSubOrg(orgId: string): void {
    if (this.store.createSubOrg(orgId, this.newSubOrgName)) this.modal.set(null);
  }

  openAddUser(o: Org): void {
    this.uEmail = '';
    this.uName = '';
    this.uSubOrgId = this.store.defaultSubOrg(o.id)?.id || '';
    this.uRole = 'campaign_manager';
    this.uExternalId = '';
    this.mReason = '';
    this.modal.set('addUser');
  }
  submitAddUser(orgId: string): void {
    const ok = this.store.addUserToOrg(
      { orgId, subOrgId: this.uSubOrgId, email: this.uEmail, name: this.uName, role: this.uRole, externalId: this.uExternalId },
      this.mReason
    );
    if (ok !== null || !this.store.isSuperAdmin()) this.modal.set(null);
  }

  openRemoveUser(u: CustomerUser): void {
    this.targetUser.set(u);
    this.mReason = '';
    this.modal.set('removeUser');
  }
  submitRemoveUser(): void {
    const u = this.targetUser();
    if (!u) return;
    if (this.store.removeUserFromOrg(u.id, this.mReason)) {
      this.modal.set(null);
      this.targetUser.set(null);
    }
  }

  openUnlockAdmin(): void {
    const owner = this.orgUsers().find((u) => u.role === 'org_admin') || this.orgUsers()[0];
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
    this.mValidUntil = o.accessValidUntil || addDaysIso(30);
    this.mReason = '';
    this.modal.set('assignPlan');
  }
  submitAssignPlan(orgId: string): void {
    this.store.assignPlanToOrg(orgId, this.mPlanId, this.mEffective, this.mValidUntil || null, this.mReason);
    this.modal.set(null);
  }

  openExtendAccess(o: Org): void {
    this.mValidUntil = addDaysIso(30);
    this.mOnExpiry = o.onExpiryAction;
    this.mReason = '';
    this.modal.set('extendAccess');
  }
  submitExtendAccess(orgId: string): void {
    this.store.extendOrgAccess(orgId, this.mValidUntil, this.mOnExpiry, this.mReason);
    this.modal.set(null);
  }

  totalCost(m: MonthlyUsage): number {
    return this.store.vendorCost(m);
  }
  marginPct(m: MonthlyUsage): string {
    if (!m.revenueInr) return '—';
    return Math.round(((m.revenueInr - this.totalCost(m) - m.exemptCostInr) / m.revenueInr) * 100) + '%';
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
    this.store.updateRetention(cur, 'Updated retention TTLs');
  }
  runPurge(orgId: string): void {
    this.store.schedulePurge(orgId);
    this.purgePreview.set(null);
  }

  openSessionModal(): void {
    this.mReason = '';
    this.mDuration = 30;
    this.mNotify = true;
    this.modal.set('session');
  }
  submitSession(orgId: string): void {
    this.store.openCustomerPortal(orgId, this.mReason, this.mDuration);
    this.modal.set(null);
  }

  /** Reuses the active session for this org, otherwise asks for a reason first. */
  editAgent(): void {
    const s = this.store.activeSession();
    if (s && s.orgId === this.orgId()) this.store.openCustomerPortal(this.orgId(), s.reason, s.durationMin);
    else this.openSessionModal();
  }

  onEditPolicyChange(policy: OrgAccessPolicy): void {
    this.editAccessPolicy = policy;
    if (policy === 'email_only') {
      this.editDomains = '';
      if (this.editSso !== 'Email + OTP') this.editSso = 'Email + OTP';
    } else if (this.editSso === 'Email + OTP') {
      this.editSso = 'Google Workspace';
    }
  }

  startEdit(o: Org): void {
    this.editAccessPolicy = o.accessPolicy;
    this.editDomains = o.domains.join(', ');
    this.editSso = o.ssoMode;
    this.editOwner = o.accountOwnerStaffId;
    this.editReason = '';
    this.editing.set(true);
  }

  lifecycleLabel(): string {
    return this.mTargetStatus === 'active' ? 'Reactivate' : this.mTargetStatus === 'suspended' ? 'Suspend' : 'Close';
  }

  openLifecycleConfirm(status: 'suspended' | 'active' | 'closed'): void {
    this.mTargetStatus = status;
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
        accessPolicy: this.editAccessPolicy,
        domains: this.editAccessPolicy === 'domain_verified' ? this.editDomains.split(',').map((s) => s.trim()).filter(Boolean) : [],
        ssoMode: this.editSso,
        accountOwnerStaffId: this.editOwner,
      },
      this.editReason
    );
    this.editing.set(false);
  }
}
