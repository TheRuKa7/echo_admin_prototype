import { Component, computed, effect, inject, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { CustomerRole } from '../data/models';
import { MockStoreService } from '../data/mock-store.service';
import { ALL_PERMISSION_META, CUSTOMER_ROLE_ACCESS, CUSTOMER_ROLE_LABELS, ROLE_LABELS, ROLE_PERMISSIONS } from '../data/seed';

/** Detail view for a customer membership (usr_…) or a staff account (st_…). */
@Component({
  selector: 'app-user-detail',
  standalone: true,
  imports: [FormsModule, RouterLink],
  template: `
    <div style="font-size:12px; margin-bottom:3px"><a routerLink="/users">← Users</a></div>

    @if (member(); as u) {
      <div class="page-head">
        <div>
          <div style="display:flex; align-items:center; gap:9px; flex-wrap:wrap">
            <h1 class="mono">{{ u.id }}</h1>
            <span class="st"><span class="dot" [class.dot-green]="u.active && !u.invitePending" [class.dot-amber]="u.invitePending" [class.dot-red]="!u.active"></span>{{ !u.active ? 'Inactive' : u.invitePending ? 'Invite pending' : 'Active' }}</span>
          </div>
          <p class="mono">{{ store.maskEmail(u.email) }} · {{ u.name }}</p>
        </div>
      </div>

      <div class="grid-2" style="gap:14px; align-items:start">
        <div class="card card-pad" style="display:grid; gap:10px">
          <h3 style="margin:0; font-size:14px">Membership</h3>
          <div class="kv"><span>Org ID</span><a class="mono" [routerLink]="['/orgs', u.orgId]">{{ u.orgId }}</a></div>
          <div class="kv"><span>Sub-Org ID</span><span class="mono">{{ u.subOrgId }} · {{ store.subOrgName(u.subOrgId) }}</span></div>
          <div class="kv"><span>Sub-org</span><span><span class="mono">{{ u.subOrgId }}</span> · {{ store.subOrgName(u.subOrgId) }}</span></div>
          <div class="kv"><span>Org type</span><span>{{ orgTier() }}</span></div>
          <div class="kv"><span>Role</span><b>{{ customerLabels[u.role] }}</b></div>
          <div class="kv"><span>Access</span><span class="sec">{{ roleAccess[u.role] }}</span></div>
          <div class="kv"><span>Scope</span><span>{{ u.scope }}</span></div>
          <div class="kv"><span>PII</span><span>{{ u.viewPii ? 'Visible' : 'Masked' }}</span></div>
          <div class="kv"><span>MFA</span><span>{{ u.mfaEnabled ? 'Enabled' : 'Not set up' }}</span></div>
          <div class="kv"><span>Added</span><span class="mono">{{ (u.createdAt || '—').slice(0, 10) }} by {{ u.createdBy || '—' }}</span></div>
          <div class="kv"><span>Last active</span><span class="mono">{{ u.lastActive.slice(0, 16).replace('T', ' ') }}</span></div>
        </div>

        @if (store.can('users.write')) {
          <div class="card card-pad" style="display:grid; gap:10px">
            <h3 style="margin:0; font-size:14px">Manage</h3>
            @if (!store.isSuperAdmin()) {
              <div class="callout"><span>Role and status changes go to a super admin for confirmation.</span></div>
            }
            <div class="field"><label>Role</label>
              <select class="sel" [(ngModel)]="newRole">
                @for (r of roles; track r) { <option [value]="r">{{ customerLabels[r] }}</option> }
              </select>
            </div>
            <div class="field"><label>Reason</label><input class="inp" [(ngModel)]="reason" placeholder="e.g. Requested by org admin" /></div>
            <div style="display:flex; gap:8px; flex-wrap:wrap">
              <button class="btn btn-primary" [disabled]="newRole === u.role || !reason.trim()" (click)="store.updateUserRole(u.id, newRole, reason); reason = ''">Change role</button>
              <button class="btn" [class.btn-danger]="u.active" [disabled]="!reason.trim()" (click)="store.toggleUserActive(u.id, reason); reason = ''">{{ u.active ? 'Deactivate' : 'Reactivate' }}</button>
              <button class="btn btn-danger" [disabled]="!reason.trim()" (click)="store.removeUserFromOrg(u.id, reason); reason = ''">Remove from org</button>
              <button class="btn" (click)="store.resetUserMfa(u.id, 'Reset from user detail')">Reset MFA</button>
              <button class="btn" (click)="store.forceReinvite(u.id)">Resend invite</button>
            </div>
          </div>
        }
      </div>

      @if (otherMemberships().length) {
        <div class="card" style="margin-top:14px">
          <div class="card-head"><h3>Other memberships of this email</h3></div>
          <table class="tbl">
            <thead><tr><th>User ID</th><th>Org ID</th><th>Sub-Org ID</th><th>Role</th></tr></thead>
            <tbody>
              @for (m of otherMemberships(); track m.id) {
                <tr><td><a class="mono" [routerLink]="['/users', m.id]">{{ m.id }}</a></td><td class="mono">{{ m.orgId }}</td><td class="mono">{{ m.subOrgId }}</td><td>{{ customerLabels[m.role] }}</td></tr>
              }
            </tbody>
          </table>
        </div>
      }
    } @else if (staff(); as s) {
      <div class="page-head">
        <div>
          <div style="display:flex; align-items:center; gap:9px; flex-wrap:wrap">
            <h1 class="mono">{{ s.id }}</h1>
            <span class="pill pill-indigo">{{ staffLabels[s.role] }}</span>
          </div>
          <p class="mono">{{ s.email }} · internal staff</p>
        </div>
      </div>
      <div class="card">
        <div class="card-head"><h3>Permissions</h3></div>
        <table class="tbl">
          <tbody>
            @for (p of staffPerms(); track p.key) { <tr><td>{{ p.label }}</td><td class="mono muted">{{ p.key }}</td></tr> }
          </tbody>
        </table>
      </div>
    } @else {
      <div class="empty">User not found.</div>
    }

    @if (member() || staff()) {
      <div class="card" style="margin-top:14px">
        <div class="card-head"><h3>History ({{ activity().length }})</h3></div>
        <div class="scroll-x">
          <table class="tbl">
            <thead><tr><th>When</th><th>Actor</th><th>Action</th><th>Org ID</th><th>Target</th></tr></thead>
            <tbody>
              @for (a of activity(); track a.id) {
                <tr>
                  <td class="mono muted">{{ a.timestamp.slice(5, 16).replace('T', ' ') }}</td>
                  <td class="mono">{{ store.maskEmail(a.actor) }}</td>
                  <td class="mono">{{ a.action }}</td>
                  <td class="mono">{{ a.orgId }}</td>
                  <td>{{ a.target }}</td>
                </tr>
              } @empty {
                <tr><td colspan="5"><div class="empty">No activity recorded.</div></td></tr>
              }
            </tbody>
          </table>
        </div>
      </div>
    }
  `,
  styles: [`
    .kv { display: grid; grid-template-columns: 110px 1fr; gap: 10px; font-size: 13px; }
    .kv > span:first-child { color: var(--ds-text-muted); }
  `],
})
export class UserDetailComponent {
  readonly store = inject(MockStoreService);
  readonly roles: CustomerRole[] = ['org_admin', 'org_agent_admin', 'campaign_manager', 'viewer'];
  readonly customerLabels = CUSTOMER_ROLE_LABELS;
  readonly roleAccess = CUSTOMER_ROLE_ACCESS;
  readonly staffLabels = ROLE_LABELS;

  private readonly id = toSignal(inject(ActivatedRoute).paramMap.pipe(map((p) => p.get('id') || '')), { initialValue: '' });

  newRole: CustomerRole = 'viewer';
  reason = '';

  readonly member = computed(() => this.store.state().users.find((x) => x.id === this.id()) || null);
  readonly staff = computed(() => this.store.state().staff.find((x) => x.id === this.id()) || null);
  readonly orgTier = computed(() => {
    const u = this.member();
    const o = u && this.store.state().orgs.find((x) => x.id === u.orgId);
    return o ? this.store.orgTier(o) : '—';
  });
  readonly otherMemberships = computed(() => {
    const u = this.member();
    return u ? this.store.state().users.filter((x) => x.email === u.email && x.id !== u.id) : [];
  });
  readonly staffPerms = computed(() => {
    const s = this.staff();
    return s ? ALL_PERMISSION_META.filter((p) => ROLE_PERMISSIONS[s.role].includes(p.key)) : [];
  });
  readonly activity = computed(() => {
    const m = this.member();
    if (m) return this.store.userHistory(m);
    const email = this.staff()?.email;
    return email ? this.store.state().audit.filter((a) => a.actor === email || a.target.includes(email)) : [];
  });

  constructor() {
    effect(() => {
      const u = this.member();
      if (u) {
        this.newRole = u.role;
        untracked(() => this.store.recordRecentUser(u.id));
      }
    });
  }
}
