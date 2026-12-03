import { Component, HostListener, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { CustomerRole, CustomerUser } from '../data/models';
import { MockStoreService } from '../data/mock-store.service';
import { OrgPickerComponent } from '../shared/org-picker.component';
import { PagerComponent } from '../shared/pager.component';

type UserChip = 'all' | 'owners' | 'multiorg' | 'pending' | 'pii';

@Component({
  selector: 'app-users',
  standalone: true,
  imports: [FormsModule, RouterLink, OrgPickerComponent, PagerComponent],
  template: `
    <div class="page-head">
      <div>
        <h1>Users</h1>
        <p>{{ store.state().users.length }} memberships indexed · Search by email/name or filter by organization.</p>
      </div>
    </div>

    <div class="chips">
      <button class="chip" [class.on]="chip() === 'all'" (click)="setChip('all')">All <b>{{ store.state().users.length }}</b></button>
      <button class="chip" [class.on]="chip() === 'owners'" (click)="setChip('owners')">Org Owners</button>
      <button class="chip" [class.on]="chip() === 'multiorg'" (click)="setChip('multiorg')">Multi-org users</button>
      <button class="chip" [class.on]="chip() === 'pending'" (click)="setChip('pending')">Pending invite</button>
      <button class="chip" [class.on]="chip() === 'pii'" (click)="setChip('pii')">PII visible</button>
    </div>

    <div class="toolbar">
      <input class="inp" [ngModel]="q()" (ngModelChange)="q.set($event); page.set(0)" placeholder="Search exact email or name…" />
      <app-org-picker mode="single" [allowAll]="true" [value]="fOrg()" (valueChange)="fOrg.set($event); page.set(0)" placeholder="Filter by organization…" />
      <select class="sel" [ngModel]="fRole()" (ngModelChange)="fRole.set($event); page.set(0)">
        <option value="">All roles</option>
        @for (r of roles; track r) { <option [value]="r">{{ r }}</option> }
      </select>
    </div>

    <div class="card">
      <div class="scroll-x">
        <table class="tbl">
          <thead><tr><th>User</th><th>Organization</th><th>Role</th><th>PII</th><th>Status</th><th class="r">Actions</th></tr></thead>
          <tbody>
            @for (u of paged(); track u.id) {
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
                <td>{{ u.viewPii ? 'Visible' : 'Masked' }}</td>
                <td>
                  <span class="st"><span class="dot" [class.dot-green]="u.active" [class.dot-red]="!u.active"></span>{{ u.active ? 'Active' : 'Inactive' }}</span>
                  @if (u.invitePending) { <span class="pill pill-amber" style="margin-left:5px">Pending</span> }
                </td>
                <td class="r">
                  <button class="btn btn-sm" [disabled]="!store.can('users.write')" (click)="toggleMenu($event, u.id)">Actions ▾</button>
                  @if (menuId() === u.id) {
                    <div class="menu-pop" [style.top.px]="menuY" [style.left.px]="menuX" (click)="$event.stopPropagation()">
                      <button class="menu-item" (click)="menuId.set(null); store.forceReinvite(u.id)">Force re-invite</button>
                      <button class="menu-item" (click)="menuId.set(null); store.resetUserMfa(u.id, 'Support MFA reset')">Reset MFA</button>
                      <button class="menu-item" [class.danger]="u.active" (click)="menuId.set(null); store.toggleUserActive(u.id, 'Support user status change')">
                        {{ u.active ? 'Deactivate' : 'Reactivate' }}
                      </button>
                    </div>
                  }
                </td>
              </tr>
            } @empty {
              <tr><td colspan="6"><div class="empty">No matching users.</div></td></tr>
            }
          </tbody>
        </table>
      </div>
      <app-pager [total]="filtered().length" [page]="page()" [pageSize]="pageSize()" (pageChange)="page.set($event)" (pageSizeChange)="pageSize.set($event)" />
    </div>

    @if (pendingAction()) {
      <div class="modal-backdrop" (click)="pendingAction.set(null)">
        <div class="modal" (click)="$event.stopPropagation()">
          <div class="modal-head"><h3>Confirm role change</h3><button class="btn btn-sm" (click)="pendingAction.set(null)">×</button></div>
          <div class="modal-body">
            <div class="field"><label>Reason</label><input class="inp" [(ngModel)]="reason" placeholder="Requested by Org Owner" /></div>
          </div>
          <div class="modal-foot">
            <button class="btn" (click)="pendingAction.set(null)">Cancel</button>
            <button class="btn btn-primary" [disabled]="!reason.trim()" (click)="confirmRole()">Apply</button>
          </div>
        </div>
      </div>
    }
  `,
})
export class UsersComponent {
  readonly store = inject(MockStoreService);
  readonly roles: CustomerRole[] = ['org_owner', 'ops_admin', 'agent_designer', 'campaign_manager', 'followup_specialist', 'billing_admin', 'viewer'];

  chip = signal<UserChip>('all');
  q = signal('');
  fOrg = signal('');
  fRole = signal('');
  page = signal(0);
  pageSize = signal(15);
  menuId = signal<string | null>(null);
  menuX = 0;
  menuY = 0;
  pendingAction = signal<{ userId: string; role: CustomerRole } | null>(null);
  reason = '';

  private readonly multiOrgEmails = computed(() => {
    const counts = new Map<string, number>();
    for (const u of this.store.state().users) counts.set(u.email, (counts.get(u.email) || 0) + 1);
    return new Set([...counts.entries()].filter(([, c]) => c > 1).map(([e]) => e));
  });

  readonly filtered = computed(() => {
    const query = this.q().trim().toLowerCase();
    const ch = this.chip();
    const multi = this.multiOrgEmails();
    return this.store.state().users.filter((u) => {
      if (ch === 'owners' && u.role !== 'org_owner') return false;
      if (ch === 'multiorg' && !multi.has(u.email)) return false;
      if (ch === 'pending' && !u.invitePending) return false;
      if (ch === 'pii' && !u.viewPii) return false;
      if (this.fOrg() && u.orgId !== this.fOrg()) return false;
      if (this.fRole() && u.role !== this.fRole()) return false;
      if (query && !`${u.name} ${u.email} ${this.store.orgName(u.orgId)}`.toLowerCase().includes(query)) return false;
      return true;
    });
  });

  readonly paged = computed(() => {
    const start = this.page() * this.pageSize();
    return this.filtered().slice(start, start + this.pageSize());
  });

  @HostListener('document:click')
  closeMenus(): void { this.menuId.set(null); }

  @HostListener('document:keydown.escape')
  onEsc(): void { this.pendingAction.set(null); this.menuId.set(null); }

  setChip(c: UserChip): void { this.chip.set(c); this.page.set(0); }

  toggleMenu(ev: MouseEvent, id: string): void {
    ev.stopPropagation();
    if (this.menuId() === id) { this.menuId.set(null); return; }
    const rect = (ev.target as HTMLElement).getBoundingClientRect();
    this.menuX = Math.max(12, rect.right - 185);
    this.menuY = rect.bottom + 4;
    this.menuId.set(id);
  }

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
