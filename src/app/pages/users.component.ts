import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { CustomerRole, CustomerUser } from '../data/models';
import { MockStoreService } from '../data/mock-store.service';
import { CUSTOMER_ROLE_LABELS } from '../data/seed';
import { PagerComponent } from '../shared/pager.component';

interface UserRow {
  u: CustomerUser;
  orgKind: 'internal' | 'customer';
  tier: 'internal' | 'free' | 'trial' | 'paid';
  status: 'active' | 'pending' | 'inactive';
}

@Component({
  selector: 'app-users',
  standalone: true,
  imports: [FormsModule, RouterLink, PagerComponent],
  template: `
    <div class="page-head">
      <div>
        <h1>Users</h1>
        <p>{{ rows().length }} workspace memberships across internal and customer orgs. Filter from each column header.</p>
      </div>
      @if (hasFilters()) { <button class="btn" (click)="clear()">Clear filters</button> }
    </div>

    <div class="card">
      <div class="scroll-x">
        <table class="tbl">
          <thead>
            <tr><th>User ID</th><th>Email</th><th>Org ID</th><th>Org type</th><th>Plan status</th><th>Role</th><th>Status</th></tr>
            <tr class="filter-row">
              <th><input class="inp f" [ngModel]="fId()" (ngModelChange)="set(fId, $event)" placeholder="usr_…" /></th>
              <th><input class="inp f" [ngModel]="fEmail()" (ngModelChange)="set(fEmail, $event)" placeholder="Email contains…" /></th>
              <th><input class="inp f" [ngModel]="fOrg()" (ngModelChange)="set(fOrg, $event)" placeholder="org_…" /></th>
              <th>
                <select class="sel f" [ngModel]="fKind()" (ngModelChange)="set(fKind, $event)">
                  <option value="">All</option><option value="internal">Internal</option><option value="customer">Customer</option>
                </select>
              </th>
              <th>
                <select class="sel f" [ngModel]="fTier()" (ngModelChange)="set(fTier, $event)">
                  <option value="">All</option><option value="free">Free</option><option value="trial">Trial</option><option value="paid">Paid</option><option value="internal">Internal</option>
                </select>
              </th>
              <th>
                <select class="sel f" [ngModel]="fRole()" (ngModelChange)="set(fRole, $event)">
                  <option value="">All</option>
                  @for (r of roles; track r) { <option [value]="r">{{ roleLabels[r] }}</option> }
                </select>
              </th>
              <th>
                <select class="sel f" [ngModel]="fStatus()" (ngModelChange)="set(fStatus, $event)">
                  <option value="">All</option><option value="active">Active</option><option value="pending">Invite pending</option><option value="inactive">Inactive</option>
                </select>
              </th>
            </tr>
          </thead>
          <tbody>
            @for (r of paged(); track r.u.id) {
              <tr>
                <td><a class="mono" [routerLink]="['/users', r.u.id]">{{ r.u.id }}</a></td>
                <td class="mono">{{ store.maskEmail(r.u.email) }}</td>
                <td><a class="mono" [routerLink]="['/orgs', r.u.orgId]">{{ r.u.orgId }}</a></td>
                <td><span class="pill" [class.pill-indigo]="r.orgKind === 'internal'">{{ r.orgKind }}</span></td>
                <td><span class="pill" [class.pill-green]="r.tier === 'paid'" [class.pill-amber]="r.tier === 'trial'">{{ r.tier }}</span></td>
                <td>{{ roleLabels[r.u.role] }}</td>
                <td>
                  <span class="st"><span class="dot" [class.dot-green]="r.status === 'active'" [class.dot-amber]="r.status === 'pending'" [class.dot-red]="r.status === 'inactive'"></span>{{ statusLabel(r.status) }}</span>
                </td>
              </tr>
            } @empty {
              <tr><td colspan="7"><div class="empty">No users match these filters.</div></td></tr>
            }
          </tbody>
        </table>
      </div>
      <app-pager [total]="filtered().length" [page]="page()" [pageSize]="pageSize()" (pageChange)="page.set($event)" (pageSizeChange)="pageSize.set($event)" />
    </div>
  `,
  styles: [`
    .filter-row th { padding-top: 0; font-weight: 400; }
    .f { width: 100%; min-width: 96px; padding: 4px 7px; font-size: 12px; }
  `],
})
export class UsersComponent {
  readonly store = inject(MockStoreService);
  readonly roles: CustomerRole[] = ['org_admin', 'org_agent_admin', 'campaign_manager', 'viewer'];
  readonly roleLabels = CUSTOMER_ROLE_LABELS;

  fId = signal('');
  fEmail = signal('');
  fOrg = signal('');
  fKind = signal('');
  fTier = signal('');
  fRole = signal('');
  fStatus = signal('');
  page = signal(0);
  pageSize = signal(15);

  readonly rows = computed<UserRow[]>(() => {
    const orgs = new Map(this.store.state().orgs.map((o) => [o.id, o]));
    return this.store.state().users.map((u) => {
      const o = orgs.get(u.orgId);
      const tier = o ? this.store.orgTier(o) : 'free';
      return {
        u,
        orgKind: tier === 'internal' ? 'internal' : 'customer',
        tier,
        status: !u.active ? 'inactive' : u.invitePending ? 'pending' : 'active',
      };
    });
  });

  readonly filtered = computed(() => {
    const has = (v: string, q: string) => !q.trim() || v.toLowerCase().includes(q.trim().toLowerCase());
    return this.rows().filter((r) =>
      has(r.u.id, this.fId()) &&
      has(r.u.email, this.fEmail()) &&
      has(r.u.orgId, this.fOrg()) &&
      (!this.fKind() || r.orgKind === this.fKind()) &&
      (!this.fTier() || r.tier === this.fTier()) &&
      (!this.fRole() || r.u.role === this.fRole()) &&
      (!this.fStatus() || r.status === this.fStatus())
    );
  });

  readonly paged = computed(() => {
    const start = this.page() * this.pageSize();
    return this.filtered().slice(start, start + this.pageSize());
  });

  readonly hasFilters = computed(() =>
    [this.fId(), this.fEmail(), this.fOrg(), this.fKind(), this.fTier(), this.fRole(), this.fStatus()].some((v) => !!v)
  );

  set(sig: ReturnType<typeof signal<string>>, v: string): void {
    sig.set(v);
    this.page.set(0);
  }

  clear(): void {
    for (const s of [this.fId, this.fEmail, this.fOrg, this.fKind, this.fTier, this.fRole, this.fStatus]) s.set('');
    this.page.set(0);
  }

  statusLabel(s: UserRow['status']): string {
    return s === 'pending' ? 'Invite pending' : s === 'inactive' ? 'Inactive' : 'Active';
  }
}
