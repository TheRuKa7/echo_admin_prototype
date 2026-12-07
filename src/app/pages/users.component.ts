import { Component, HostListener, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { CustomerRole, CustomerUser } from '../data/models';
import { MockStoreService } from '../data/mock-store.service';
import { CUSTOMER_ROLE_LABELS } from '../data/seed';
import { PagerComponent } from '../shared/pager.component';
import { FilterBarComponent, FilterChip } from '../shared/filter-bar.component';
import { ColumnFilterComponent } from '../shared/column-filter.component';

interface UserRow {
  u: CustomerUser;
  orgKind: 'internal' | 'customer';
  tier: 'internal' | 'free' | 'trial' | 'paid';
  status: 'active' | 'pending' | 'inactive';
}

@Component({
  selector: 'app-users',
  standalone: true,
  imports: [FormsModule, RouterLink, PagerComponent, FilterBarComponent, ColumnFilterComponent],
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
      [showFiltersButton]="false"
      [views]="userViews()"
      [activeViewId]="activeViewId()"
      [query]="q()"
      placeholder="Search 8-digit ID, name, email, or mfa:off role:org_admin status:pending…"
      [activeFiltersCount]="filterChips().length"
      [chips]="filterChips()"
      (queryChange)="q.set($event); activeViewId.set(null); page.set(0)"
      (selectView)="onSelectView($event)"
      (saveView)="onSaveView($event)"
      (removeChip)="removeChip($event)"
      (clearAll)="clear()"
    />

    <div class="card">
      <div class="scroll-x">
        <table class="tbl">
          <thead>
            <tr>
              @if (store.isFull()) {
                <th style="width:32px"><input type="checkbox" [checked]="allPagedSelected()" (change)="toggleAllPaged()" title="Select page rows" /></th>
              }
              <th>User ID</th>
              <th>
                <span class="th-flt">
                  <span>Email</span>
                  <app-col-filter #cfMfa label="Email / MFA" [active]="!!fMfa()" (clear)="fMfa.set(''); page.set(0)">
                    <button type="button" class="cf-opt" [class.on]="!fMfa()" (click)="fMfa.set(''); page.set(0); cfMfa.close()">Any MFA status</button>
                    <button type="button" class="cf-opt" [class.on]="fMfa() === 'on'" (click)="fMfa.set('on'); page.set(0); cfMfa.close()">MFA Enabled</button>
                    <button type="button" class="cf-opt" [class.on]="fMfa() === 'off'" (click)="fMfa.set('off'); page.set(0); cfMfa.close()">MFA Disabled</button>
                  </app-col-filter>
                </span>
              </th>
              <th>
                <span class="th-flt">
                  <span>Org ID</span>
                  <app-col-filter #cfOrg label="Org ID" [active]="!!fOrg().trim()" (clear)="fOrg.set(''); page.set(0)">
                    <input class="inp" [ngModel]="fOrg()" (ngModelChange)="fOrg.set($event); page.set(0)" placeholder="4-digit org ID (e.g. 1001)" />
                  </app-col-filter>
                </span>
              </th>
              <th>
                <span class="th-flt">
                  <span>Sub-Org ID</span>
                  <app-col-filter #cfSub label="Sub-Org ID" [active]="!!fSubOrg().trim()" (clear)="fSubOrg.set(''); page.set(0)">
                    <input class="inp" [ngModel]="fSubOrg()" (ngModelChange)="fSubOrg.set($event); page.set(0)" placeholder="6-digit sub-org (e.g. 100102)" />
                  </app-col-filter>
                </span>
              </th>
              <th>
                <span class="th-flt">
                  <span>Org type</span>
                  <app-col-filter #cfKind label="Org type" [active]="!!fKind()" (clear)="fKind.set(''); page.set(0)">
                    <button type="button" class="cf-opt" [class.on]="!fKind()" (click)="fKind.set(''); page.set(0); cfKind.close()">All types</button>
                    <button type="button" class="cf-opt" [class.on]="fKind() === 'internal'" (click)="fKind.set('internal'); page.set(0); cfKind.close()">Internal</button>
                    <button type="button" class="cf-opt" [class.on]="fKind() === 'customer'" (click)="fKind.set('customer'); page.set(0); cfKind.close()">Customer</button>
                  </app-col-filter>
                </span>
              </th>
              <th>
                <span class="th-flt">
                  <span>Plan status</span>
                  <app-col-filter #cfTier label="Plan status" [active]="!!fTier()" (clear)="fTier.set(''); page.set(0)">
                    <button type="button" class="cf-opt" [class.on]="!fTier()" (click)="fTier.set(''); page.set(0); cfTier.close()">All tiers</button>
                    @for (t of ['paid', 'trial', 'free', 'internal']; track t) {
                      <button type="button" class="cf-opt" [class.on]="fTier() === t" (click)="fTier.set(t); page.set(0); cfTier.close()">{{ t }}</button>
                    }
                  </app-col-filter>
                </span>
              </th>
              <th>
                <span class="th-flt">
                  <span>Role</span>
                  <app-col-filter #cfRole label="Role" [active]="!!fRole()" (clear)="fRole.set(''); page.set(0)">
                    <button type="button" class="cf-opt" [class.on]="!fRole()" (click)="fRole.set(''); page.set(0); cfRole.close()">All roles</button>
                    @for (r of roles; track r) {
                      <button type="button" class="cf-opt" [class.on]="fRole() === r" (click)="fRole.set(r); page.set(0); cfRole.close()">{{ roleLabels[r] }}</button>
                    }
                  </app-col-filter>
                </span>
              </th>
              <th>
                <span class="th-flt">
                  <span>Status</span>
                  <app-col-filter #cfSt label="Status" [active]="!!fStatus()" (clear)="fStatus.set(''); page.set(0)">
                    <button type="button" class="cf-opt" [class.on]="!fStatus()" (click)="fStatus.set(''); page.set(0); cfSt.close()">All statuses</button>
                    <button type="button" class="cf-opt" [class.on]="fStatus() === 'active'" (click)="fStatus.set('active'); page.set(0); cfSt.close()">Active</button>
                    <button type="button" class="cf-opt" [class.on]="fStatus() === 'pending'" (click)="fStatus.set('pending'); page.set(0); cfSt.close()">Invite pending</button>
                    <button type="button" class="cf-opt" [class.on]="fStatus() === 'inactive'" (click)="fStatus.set('inactive'); page.set(0); cfSt.close()">Inactive</button>
                  </app-col-filter>
                </span>
              </th>
              <th>Added</th>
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
                <td class="mono">{{ r.u.subOrgId }}</td>
                <td><span class="pill" [class.pill-indigo]="r.orgKind === 'internal'">{{ r.orgKind }}</span></td>
                <td><span class="pill" [class.pill-green]="r.tier === 'paid'" [class.pill-amber]="r.tier === 'trial'">{{ r.tier }}</span></td>
                <td>{{ roleLabels[r.u.role] }}</td>
                <td>
                  <span class="st"><span class="dot" [class.dot-green]="r.status === 'active'" [class.dot-amber]="r.status === 'pending'" [class.dot-red]="r.status === 'inactive'"></span>{{ statusLabel(r.status) }}</span>
                </td>
                <td class="mono muted" [title]="'by ' + (r.u.createdBy || '—')">{{ (r.u.createdAt || '—').slice(0, 10) }}</td>
              </tr>
            } @empty {
              <tr><td [attr.colspan]="store.isFull() ? 11 : 10"><div class="empty">No users match these filters.</div></td></tr>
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
  fSubOrg = signal('');
  fKind = signal('');
  fTier = signal('');
  fRole = signal('');
  fStatus = signal('');
  fMfa = signal('');
  page = signal(0);
  pageSize = signal(15);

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
    if (this.fSubOrg().trim()) out.push({ key: 'suborg', label: `Sub-Org: ${this.fSubOrg().trim()}` });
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
      if (this.fOrg().trim() && !has(r.u.orgId, this.fOrg())) return false;
      if (this.fSubOrg().trim() && !has(r.u.subOrgId, this.fSubOrg())) return false;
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
      if (tokens['org'] && !r.u.orgId.toLowerCase().includes(tokens['org']) && !r.u.subOrgId.toLowerCase().includes(tokens['org'])) return false;
      if (tokens['domain'] && !r.u.email.toLowerCase().includes(tokens['domain'])) return false;
      if (text && !`${r.u.id} ${r.u.name} ${r.u.email} ${r.u.orgId} ${r.u.subOrgId}`.toLowerCase().includes(text)) return false;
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

  clear(): void {
    this.q.set('');
    this.activeViewId.set(null);
    for (const s of [this.fOrg, this.fSubOrg, this.fKind, this.fTier, this.fRole, this.fStatus, this.fMfa]) s.set('');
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
    if (key === 'suborg') this.fSubOrg.set('');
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
      ['User ID', 'Name', 'Email', 'Org ID', 'Sub-Org ID', 'Org Kind', 'Tier', 'Role', 'MFA', 'Status'],
      list.map((r) => [r.u.id, r.u.name, r.u.email, r.u.orgId, r.u.subOrgId, r.orgKind, r.tier, this.roleLabels[r.u.role], r.u.mfaEnabled, r.status])
    );
  }

  statusLabel(s: UserRow['status']): string {
    return s === 'pending' ? 'Invite pending' : s === 'inactive' ? 'Inactive' : 'Active';
  }
}
