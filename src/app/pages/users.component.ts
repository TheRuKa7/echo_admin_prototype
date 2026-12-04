import { Component, HostListener, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { CustomerRole, CustomerUser } from '../data/models';
import { MockStoreService } from '../data/mock-store.service';
import { CUSTOMER_ROLE_LABELS } from '../data/seed';
import { PagerComponent } from '../shared/pager.component';
import { FilterBarComponent, FilterChip } from '../shared/filter-bar.component';

interface UserRow {
  u: CustomerUser;
  orgKind: 'internal' | 'customer';
  tier: 'internal' | 'free' | 'trial' | 'paid';
  status: 'active' | 'pending' | 'inactive';
}

@Component({
  selector: 'app-users',
  standalone: true,
  imports: [FormsModule, RouterLink, PagerComponent, FilterBarComponent],
  template: `
    <div class="page-head">
      <div>
        <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap">
          <h1>Users</h1>
          @if (store.isFull()) {
            <span class="scale-badge">Indexed: {{ store.fmtNum(store.indexStats.totalUsers) }} users · ~{{ store.indexStats.queryLatencyMs }}ms</span>
          }
        </div>
        <p>{{ rows().length }} memberships across internal and customer orgs.</p>
      </div>
      @if (store.isFull()) {
        <div class="head-actions">
          <button class="btn" (click)="exportCsv(filtered(), 'echo_admin_users_filtered.csv')">Export CSV</button>
        </div>
      }
    </div>

    <app-filter-bar
      allLabel="Views: All ({{ rows().length }})"
      [showViews]="store.isFull()"
      [views]="userViews()"
      [activeViewId]="activeViewId()"
      [query]="q()"
      placeholder="Search ID, name, email, or mfa:off role:org_admin status:pending…"
      [activeFiltersCount]="filterChips().length"
      [chips]="filterChips()"
      (queryChange)="q.set($event); activeViewId.set(null); page.set(0)"
      (selectView)="onSelectView($event)"
      (saveView)="onSaveView($event)"
      (removeChip)="removeChip($event)"
      (clearAll)="clear()"
    >
      <div class="field">
        <label>Org ID</label>
        <input class="inp" [ngModel]="fOrg()" (ngModelChange)="fOrg.set($event); page.set(0)" placeholder="6-digit org ID (e.g. 100001)" />
      </div>
      <div class="field">
        <label>Org type</label>
        <select class="sel" [ngModel]="fKind()" (ngModelChange)="fKind.set($event); page.set(0)">
          <option value="">All</option>
          <option value="internal">Internal</option>
          <option value="customer">Customer</option>
        </select>
      </div>
      <div class="field">
        <label>Plan status</label>
        <select class="sel" [ngModel]="fTier()" (ngModelChange)="fTier.set($event); page.set(0)">
          <option value="">All</option>
          <option value="free">Free</option>
          <option value="trial">Trial</option>
          <option value="paid">Paid</option>
          <option value="internal">Internal</option>
        </select>
      </div>
      <div class="field">
        <label>Role</label>
        <select class="sel" [ngModel]="fRole()" (ngModelChange)="fRole.set($event); page.set(0)">
          <option value="">All roles</option>
          @for (r of roles; track r) { <option [value]="r">{{ roleLabels[r] }}</option> }
        </select>
      </div>
      <div class="field">
        <label>Status</label>
        <select class="sel" [ngModel]="fStatus()" (ngModelChange)="fStatus.set($event); page.set(0)">
          <option value="">All</option>
          <option value="active">Active</option>
          <option value="pending">Invite pending</option>
          <option value="inactive">Inactive</option>
        </select>
      </div>
      <div class="field">
        <label>MFA</label>
        <select class="sel" [ngModel]="fMfa()" (ngModelChange)="fMfa.set($event); page.set(0)">
          <option value="">Any</option>
          <option value="on">Enabled</option>
          <option value="off">Disabled</option>
        </select>
      </div>
    </app-filter-bar>

    <div class="card">
      <div class="scroll-x">
        <table class="tbl">
          <thead>
            <tr>
              @if (store.isFull()) {
                <th style="width:32px"><input type="checkbox" [checked]="allPagedSelected()" (change)="toggleAllPaged()" title="Select page rows" /></th>
              }
              <th>User ID</th><th>Email</th><th>Org ID</th><th>Org type</th><th>Plan status</th><th>Role</th><th>Status</th>
              @if (store.isFull()) { <th></th> }
            </tr>
          </thead>
          <tbody>
            @for (r of paged(); track r.u.id) {
              <tr [class.row-sel]="store.isFull() && isSelected(r.u.id)">
                @if (store.isFull()) {
                  <td><input type="checkbox" [checked]="isSelected(r.u.id)" (change)="toggleOne(r.u.id)" /></td>
                }
                <td><a class="mono" [routerLink]="['/users', r.u.id]">{{ r.u.id }}</a></td>
                <td class="mono">
                  {{ store.maskEmail(r.u.email) }}
                  @if (!r.u.mfaEnabled) { <span class="pill pill-amber" style="margin-left:4px; font-size:10px">No MFA</span> }
                </td>
                <td><a class="mono" [routerLink]="['/orgs', r.u.orgId]">{{ r.u.orgId }}</a></td>
                <td><span class="pill" [class.pill-indigo]="r.orgKind === 'internal'">{{ r.orgKind }}</span></td>
                <td><span class="pill" [class.pill-green]="r.tier === 'paid'" [class.pill-amber]="r.tier === 'trial'">{{ r.tier }}</span></td>
                <td>{{ roleLabels[r.u.role] }}</td>
                <td>
                  <span class="st"><span class="dot" [class.dot-green]="r.status === 'active'" [class.dot-amber]="r.status === 'pending'" [class.dot-red]="r.status === 'inactive'"></span>{{ statusLabel(r.status) }}</span>
                </td>
                @if (store.isFull()) {
                  <td class="r"><button type="button" class="btn btn-sm" (click)="peekUser.set(r.u)">Peek</button></td>
                }
              </tr>
            } @empty {
              <tr><td [attr.colspan]="store.isFull() ? 9 : 7"><div class="empty">No users match these filters.</div></td></tr>
            }
          </tbody>
        </table>
      </div>
      <app-pager [total]="filtered().length" [page]="page()" [pageSize]="pageSize()" (pageChange)="page.set($event)" (pageSizeChange)="pageSize.set($event)" />
    </div>

    @if (store.isFull() && selectedCount() > 0) {
      <div class="bulk-bar">
        <span><b>{{ selectedCount() }}</b> user membership{{ selectedCount() === 1 ? '' : 's' }} selected</span>
        <div style="display:flex; gap:8px; flex-wrap:wrap">
          @if (store.can('users.write')) {
            <button class="btn btn-sm" (click)="runBulk('mfa_reset')">Reset MFA</button>
            <button class="btn btn-sm" (click)="runBulk('reinvite')">Send re-invite</button>
            <button class="btn btn-sm btn-danger" (click)="runBulk('deactivate')">Deactivate</button>
            <button class="btn btn-sm btn-danger" (click)="runBulkRemove()">Remove from org</button>
          }
          <button class="btn btn-sm" (click)="exportCsv(selectedRows(), 'echo_admin_users_selected.csv')">Export CSV</button>
          <button class="btn btn-sm" (click)="clearSelection()">Clear</button>
        </div>
      </div>
    }

    @if (store.isFull() && peekUser(); as pu) {
      <div class="drawer-backdrop" (click)="peekUser.set(null)">
        <aside class="drawer" (click)="$event.stopPropagation()">
          <div class="drawer-head">
            <div>
              <div class="mono muted" style="font-size:11.5px">{{ pu.id }}</div>
              <h3 style="margin:2px 0 0">{{ pu.name }}</h3>
              <div class="mono muted" style="font-size:12px">{{ store.maskEmail(pu.email) }}</div>
            </div>
            <button type="button" class="btn btn-sm" (click)="peekUser.set(null)">×</button>
          </div>
          <div class="drawer-body">
            <div style="display:flex; gap:6px; flex-wrap:wrap">
              <span class="pill">{{ roleLabels[pu.role] }}</span>
              <span class="pill" [class.pill-green]="pu.mfaEnabled" [class.pill-amber]="!pu.mfaEnabled">MFA: {{ pu.mfaEnabled ? 'On' : 'Off' }}</span>
              <span class="pill" [class.pill-red]="!pu.active">{{ !pu.active ? 'Inactive' : pu.invitePending ? 'Invite pending' : 'Active' }}</span>
            </div>

            <div class="card card-pad">
              <div style="font-weight:650; font-size:12.5px; margin-bottom:8px">All Org Memberships ({{ peekMemberships().length }})</div>
              @for (m of peekMemberships(); track m.id) {
                <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; padding:6px 0; border-top:1px solid var(--ds-border)">
                  <div>
                    <a class="mono" [routerLink]="['/orgs', m.orgId]" (click)="peekUser.set(null)">{{ store.orgName(m.orgId) }}</a>
                    <div class="muted" style="font-size:11px">{{ m.id }} · {{ roleLabels[m.role] }} · Scope: {{ m.scope }}</div>
                  </div>
                  <a class="btn btn-sm" [routerLink]="['/users', m.id]" (click)="peekUser.set(null)">Open</a>
                </div>
              }
            </div>

            @if (store.can('users.write')) {
              <div class="card card-pad" style="display:flex; gap:8px; flex-wrap:wrap">
                <button class="btn btn-sm" (click)="store.resetUserMfa(pu.id, 'Quick reset from inspector')">Reset MFA</button>
                <button class="btn btn-sm" (click)="store.forceReinvite(pu.id)">Send re-invite</button>
              </div>
            }
          </div>
          <div class="drawer-foot">
            <button type="button" class="btn" (click)="peekUser.set(null)">Close</button>
            <a class="btn btn-primary" [routerLink]="['/users', pu.id]" (click)="peekUser.set(null)">Open Full Profile ↗</a>
          </div>
        </aside>
      </div>
    }
  `,
  styles: [`
    .filter-row th { padding-top: 0; font-weight: 400; }
    .f { width: 100%; min-width: 0; padding: 4px 6px; font-size: 11.5px; }
    table.tbl th, table.tbl td { padding: 8px 8px; font-size: 12px; }
  `],
})
export class UsersComponent {
  readonly store = inject(MockStoreService);
  private readonly route = inject(ActivatedRoute);
  readonly roles: CustomerRole[] = ['org_admin', 'org_agent_admin', 'campaign_manager', 'viewer'];
  readonly roleLabels = CUSTOMER_ROLE_LABELS;

  q = signal('');
  activeViewId = signal<string | null>(null);

  fOrg = signal('');
  fKind = signal('');
  fTier = signal('');
  fRole = signal('');
  fStatus = signal('');
  fMfa = signal('');
  page = signal(0);
  pageSize = signal(15);

  peekUser = signal<CustomerUser | null>(null);
  selectedMap = signal<Record<string, boolean>>({});

  constructor() {
    this.route.queryParamMap.subscribe((qp) => {
      const qv = qp.get('q');
      if (qv !== null) {
        this.q.set(qv);
        this.page.set(0);
      }
    });
  }

  readonly userViews = computed(() => (this.store.state().savedViews ?? []).filter((v) => v.scope === 'users'));
  readonly selectedIds = computed(() => Object.keys(this.selectedMap()).filter((id) => this.selectedMap()[id]));
  readonly selectedCount = computed(() => this.selectedIds().length);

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

  readonly filterChips = computed<FilterChip[]>(() => {
    const out: FilterChip[] = [];
    if (this.fOrg().trim()) out.push({ key: 'org', label: `Org: ${this.fOrg().trim()}` });
    if (this.fKind()) out.push({ key: 'kind', label: `Type: ${this.fKind()}` });
    if (this.fTier()) out.push({ key: 'tier', label: `Plan: ${this.fTier()}` });
    if (this.fRole()) out.push({ key: 'role', label: `Role: ${this.roleLabels[this.fRole() as CustomerRole] || this.fRole()}` });
    if (this.fStatus()) out.push({ key: 'status', label: `Status: ${this.fStatus()}` });
    if (this.fMfa()) out.push({ key: 'mfa', label: `MFA: ${this.fMfa()}` });
    return out;
  });

  readonly filtered = computed(() => {
    const has = (v: string, q: string) => !q.trim() || v.toLowerCase().includes(q.trim().toLowerCase());
    const { tokens, text } = this.store.parseQuery(this.q());
    return this.rows().filter((r) => {
      if (!has(r.u.orgId, this.fOrg())) return false;
      if (this.fKind() && r.orgKind !== this.fKind()) return false;
      if (this.fTier() && r.tier !== this.fTier()) return false;
      if (this.fRole() && r.u.role !== this.fRole()) return false;
      if (this.fStatus() && r.status !== this.fStatus()) return false;
      if (this.fMfa() === 'on' && !r.u.mfaEnabled) return false;
      if (this.fMfa() === 'off' && r.u.mfaEnabled) return false;
      if (tokens['mfa'] === 'off' && r.u.mfaEnabled) return false;
      if (tokens['mfa'] === 'on' && !r.u.mfaEnabled) return false;
      if (tokens['role'] && r.u.role !== tokens['role']) return false;
      if (tokens['tier'] && r.tier !== tokens['tier']) return false;
      if (tokens['status'] && r.status !== tokens['status']) return false;
      if (tokens['org'] && !r.u.orgId.toLowerCase().includes(tokens['org'])) return false;
      if (tokens['domain'] && !r.u.email.toLowerCase().includes(tokens['domain'])) return false;
      if (text && !`${r.u.id} ${r.u.name} ${r.u.email} ${r.u.orgId}`.toLowerCase().includes(text)) return false;
      return true;
    });
  });

  readonly paged = computed(() => {
    const start = this.page() * this.pageSize();
    return this.filtered().slice(start, start + this.pageSize());
  });

  readonly selectedRows = computed(() => {
    const set = new Set(this.selectedIds());
    return this.rows().filter((r) => set.has(r.u.id));
  });

  readonly allPagedSelected = computed(() => {
    const rows = this.paged();
    return rows.length > 0 && rows.every((r) => !!this.selectedMap()[r.u.id]);
  });

  readonly peekMemberships = computed(() => {
    const pu = this.peekUser();
    return pu ? this.store.state().users.filter((u) => u.email === pu.email) : [];
  });

  clear(): void {
    this.q.set('');
    this.activeViewId.set(null);
    for (const s of [this.fOrg, this.fKind, this.fTier, this.fRole, this.fStatus, this.fMfa]) s.set('');
    this.page.set(0);
  }

  onSelectView(id: string | null): void {
    if (!id) { this.clear(); return; }
    const v = this.userViews().find((x) => x.id === id);
    if (!v) return;
    this.clear();
    this.activeViewId.set(v.id);
    this.q.set(v.query || '');
  }

  onSaveView(name: string): void {
    this.store.saveView('users', name, this.q());
  }

  removeChip(key: string): void {
    if (key === 'org') this.fOrg.set('');
    if (key === 'kind') this.fKind.set('');
    if (key === 'tier') this.fTier.set('');
    if (key === 'role') this.fRole.set('');
    if (key === 'status') this.fStatus.set('');
    if (key === 'mfa') this.fMfa.set('');
    this.page.set(0);
  }

  runBulkRemove(): void {
    for (const id of this.selectedIds()) {
      this.store.removeUserFromOrg(id, 'Bulk remove from Users view');
    }
    this.clearSelection();
  }

  isSelected(id: string): boolean { return !!this.selectedMap()[id]; }
  toggleOne(id: string): void { this.selectedMap.update((m) => ({ ...m, [id]: !m[id] })); }
  toggleAllPaged(): void {
    const next = !this.allPagedSelected();
    this.selectedMap.update((m) => {
      const copy = { ...m };
      this.paged().forEach((r) => (copy[r.u.id] = next));
      return copy;
    });
  }
  clearSelection(): void { this.selectedMap.set({}); }

  runBulk(action: 'mfa_reset' | 'reinvite' | 'deactivate'): void {
    this.store.bulkUserAction(this.selectedIds(), action, `Bulk ${action} from Users view`);
    this.clearSelection();
  }

  exportCsv(list: UserRow[], filename: string): void {
    this.store.downloadCsv(
      filename,
      ['User ID', 'Name', 'Email', 'Org ID', 'Org Kind', 'Tier', 'Role', 'MFA', 'Status'],
      list.map((r) => [r.u.id, r.u.name, r.u.email, r.u.orgId, r.orgKind, r.tier, this.roleLabels[r.u.role], r.u.mfaEnabled, r.status])
    );
  }

  statusLabel(s: UserRow['status']): string {
    return s === 'pending' ? 'Invite pending' : s === 'inactive' ? 'Inactive' : 'Active';
  }
}
