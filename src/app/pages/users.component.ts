import { Component, HostListener, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { CustomerRole, CustomerUser } from '../data/models';
import { MockStoreService } from '../data/mock-store.service';

@Component({
  selector: 'app-users',
  standalone: true,
  imports: [FormsModule, RouterLink],
  template: `
    <div class="page-head">
      <div>
        <h1>Users (Cross-Organization)</h1>
        <p>Search any user email across all Echo customer and internal orgs, manage roles, reset MFA, or recover locked workspaces.</p>
      </div>
    </div>

    <div class="toolbar">
      <input class="inp" [ngModel]="q()" (ngModelChange)="q.set($event)" placeholder="Search user name or email across orgs…" />
      <select class="sel" [ngModel]="fOrg()" (ngModelChange)="fOrg.set($event)">
        <option value="">All organizations</option>
        @for (o of store.state().orgs; track o.id) { <option [value]="o.id">{{ o.name }}</option> }
      </select>
      <select class="sel" [ngModel]="fRole()" (ngModelChange)="fRole.set($event)">
        <option value="">All customer roles</option>
        @for (r of roles; track r) { <option [value]="r">{{ r }}</option> }
      </select>
    </div>

    <div class="card">
      <div class="scroll-x">
        <table class="tbl">
          <thead><tr><th>User</th><th>Organization</th><th>Role</th><th>Scope</th><th>PII</th><th>MFA / Status</th><th class="r">Actions</th></tr></thead>
          <tbody>
            @for (u of filtered(); track u.id) {
              <tr>
                <td>
                  <b>{{ u.name }}</b>
                  <div class="mono muted">{{ store.maskEmail(u.email) }}</div>
                </td>
                <td><a [routerLink]="['/orgs', u.orgId]">{{ store.orgName(u.orgId) }}</a></td>
                <td>
                  <select class="sel" style="width:auto; padding:4px 8px; font-size:12px" [ngModel]="u.role" [disabled]="!store.can('users.write')" (ngModelChange)="onRoleChange(u, $event)">
                    @for (r of roles; track r) { <option [value]="r">{{ r }}</option> }
                  </select>
                </td>
                <td class="sec">{{ u.scope }}</td>
                <td><span class="pill" [class.pill-green]="u.viewPii">{{ u.viewPii ? 'Yes' : 'Masked' }}</span></td>
                <td>
                  <span class="pill" [class.pill-green]="u.active" [class.pill-red]="!u.active">{{ u.active ? 'Active' : 'Inactive' }}</span>
                  @if (u.invitePending) { <span class="pill pill-amber" style="margin-left:4px">Pending</span> }
                  <span class="muted" style="font-size:11.5px; margin-left:6px">MFA: {{ u.mfaEnabled ? 'On' : 'Off' }}</span>
                </td>
                <td class="r" style="white-space:nowrap">
                  <button class="btn btn-sm" [disabled]="!store.can('users.write')" (click)="store.forceReinvite(u.id)">Re-invite</button>
                  <button class="btn btn-sm" style="margin-left:4px" [disabled]="!store.can('users.write')" (click)="store.resetUserMfa(u.id, 'Cross-org support MFA reset')">Reset MFA</button>
                  <button class="btn btn-sm" style="margin-left:4px" [disabled]="!store.can('users.write')" (click)="store.toggleUserActive(u.id, 'Cross-org support toggle')">{{ u.active ? 'Deactivate' : 'Reactivate' }}</button>
                </td>
              </tr>
            } @empty {
              <tr><td colspan="7"><div class="empty">No matching user memberships found.</div></td></tr>
            }
          </tbody>
        </table>
      </div>
    </div>

    @if (pendingAction()) {
      <div class="modal-backdrop" (click)="pendingAction.set(null)">
        <div class="modal" (click)="$event.stopPropagation()">
          <div class="modal-head"><h3>Confirm role change</h3><button class="btn btn-sm" (click)="pendingAction.set(null)">×</button></div>
          <div class="modal-body">
            <div class="field"><label>Reason (required for audit)</label><input class="inp" [(ngModel)]="reason" placeholder="Requested by Org Owner in support ticket" /></div>
          </div>
          <div class="modal-foot">
            <button class="btn" (click)="pendingAction.set(null)">Cancel</button>
            <button class="btn btn-primary" [disabled]="!reason.trim()" (click)="confirmRole()">Apply change</button>
          </div>
        </div>
      </div>
    }
  `,
})
export class UsersComponent {
  readonly store = inject(MockStoreService);
  readonly roles: CustomerRole[] = ['org_owner', 'ops_admin', 'agent_designer', 'campaign_manager', 'followup_specialist', 'billing_admin', 'viewer'];

  q = signal('');
  fOrg = signal('');
  fRole = signal('');
  pendingAction = signal<{ userId: string; role: CustomerRole } | null>(null);
  reason = '';

  readonly filtered = computed(() => {
    const query = this.q().trim().toLowerCase();
    return this.store.state().users.filter((u) => {
      if (this.fOrg() && u.orgId !== this.fOrg()) return false;
      if (this.fRole() && u.role !== this.fRole()) return false;
      if (query && !`${u.name} ${u.email} ${this.store.orgName(u.orgId)}`.toLowerCase().includes(query)) return false;
      return true;
    });
  });

  @HostListener('document:keydown.escape')
  onEsc(): void { this.pendingAction.set(null); }

  onRoleChange(u: CustomerUser, role: CustomerRole): void {
    this.reason = '';
    this.pendingAction.set({ userId: u.id, role });
  }
  confirmRole(): void {
    const p = this.pendingAction();
    if (!p) return;
    this.store.updateUserRole(p.userId, p.role, this.reason);
    this.pendingAction.set(null);
  }
}
