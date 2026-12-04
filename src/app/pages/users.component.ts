import { Component, HostListener, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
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
        <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap">
          <h1>Users</h1>
          <span class="scale-badge">Indexed: {{ store.fmtNum(store.indexStats.totalUsers) }} users · ~{{ store.indexStats.queryLatencyMs }}ms</span>
        </div>
        <p>{{ rows().length }} interactive memberships across internal and customer orgs · Structured search + column filters + quick-peek inspector.</p>
      </div>
      <div class="head-actions">
        @if (hasFilters()) { <button class="btn" (click)="clear()">Clear filters</button> }
        <button class="btn" (click)="exportCsv(filtered(), 'echo_admin_users_filtered.csv')">Export CSV</button>
      </div>
    </div>

    <div class="saved-bar">
      <span class="muted" style="font-size:11.5px; font-weight:600">Saved views:</span>
      <button type="button" class="chip" [class.on]="!activeViewId()" (click)="clear()">All ({{ rows().length }})</button>
      @for (v of userViews(); track v.id) {
        <button type="button" class="chip" [class.on]="activeViewId() === v.id" (click)="applyView(v)">
          <span>{{ v.name }}</span>
          <span class="chip-del" title="Remove view" (click)="$event.stopPropagation(); store.deleteView(v.id)">×</span>
        </button>
      }
      @if (!savingView()) {
        <button type="button" class="btn btn-sm" (click)="savingView.set(true)">+ Save view</button>
      } @else {
        <span style="display:inline-flex; gap:5px; align-items:center">
          <input class="inp" style="width:150px; padding:3px 8px; font-size:12px" [(ngModel)]="newViewName" placeholder="View name…" (keydown.enter)="confirmSaveView()" />
          <button type="button" class="btn btn-sm btn-primary" (click)="confirmSaveView()">Save</button>
          <button type="button" class="btn btn-sm" (click)="savingView.set(false)">×</button>
        </span>
      }
    </div>

    <div class="toolbar">
      <input class="inp" style="min-width:340px" [ngModel]="q()" (ngModelChange)="q.set($event); activeViewId.set(null); page.set(0)" placeholder="Quick query (e.g. mfa:off role:org_admin domain:moglix status:pending)…" />
    </div>

    <div class="q-hint">
      <span>Tokens:</span>
      <code (click)="appendToken('mfa:off')">mfa:off</code>
      <code (click)="appendToken('role:org_admin')">role:org_admin</code>
      <code (click)="appendToken('status:pending')">status:pending</code>
      <code (click)="appendToken('tier:paid')">tier:paid</code>
      <code (click)="appendToken('domain:moglix')">domain:moglix</code>
    </div>

    <div class="card">
      <div class="scroll-x">
        <table class="tbl">
          <thead>
            <tr>
              <th style="width:32px"><input type="checkbox" [checked]="allPagedSelected()" (change)="toggleAllPaged()" title="Select page rows" /></th>
              <th>User ID</th><th>Email</th><th>Org ID</th><th>Org type</th><th>Plan status</th><th>Role</th><th>Status</th><th></th>
            </tr>
            <tr class="filter-row">
              <th></th>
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
              <th></th>
            </tr>
          </thead>
          <tbody>
            @for (r of paged(); track r.u.id) {
              <tr [class.row-sel]="isSelected(r.u.id)">
                <td><input type="checkbox" [checked]="isSelected(r.u.id)" (change)="toggleOne(r.u.id)" /></td>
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
                <td class="r"><button type="button" class="btn btn-sm" (click)="peekUser.set(r.u)">Peek</button></td>
              </tr>
            } @empty {
              <tr><td colspan="9"><div class="empty">No users match these filters.</div></td></tr>
            }
          </tbody>
        </table>
      </div>
      <app-pager [total]="filtered().length" [page]="page()" [pageSize]="pageSize()" (pageChange)="page.set($event)" (pageSizeChange)="pageSize.set($event)" />
    </div>

    @if (selectedCount() > 0) {
      <div class="bulk-bar">
        <span><b>{{ selectedCount() }}</b> user membership{{ selectedCount() === 1 ? '' : 's' }} selected</span>
        <div style="display:flex; gap:8px; flex-wrap:wrap">
          @if (store.can('users.write')) {
            <button class="btn btn-sm" (click)="runBulk('mfa_reset')">Reset MFA</button>
            <button class="btn btn-sm" (click)="runBulk('reinvite')">Send re-invite</button>
            <button class="btn btn-sm btn-danger" (click)="runBulk('deactivate')">Deactivate</button>
          }
          <button class="btn btn-sm" (click)="exportCsv(selectedRows(), 'echo_admin_users_selected.csv')">Export CSV</button>
          <button class="btn btn-sm" (click)="clearSelection()">Clear</button>
        </div>
      </div>
    }

    @if (peekUser(); as pu) {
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
  savingView = signal(false);
  newViewName = '';

  fId = signal('');
  fEmail = signal('');
  fOrg = signal('');
  fKind = signal('');
  fTier = signal('');
  fRole = signal('');
  fStatus = signal('');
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

  readonly filtered = computed(() => {
    const has = (v: string, q: string) => !q.trim() || v.toLowerCase().includes(q.trim().toLowerCase());
    const { tokens, text } = this.store.parseQuery(this.q());
    return this.rows().filter((r) => {
      if (!has(r.u.id, this.fId()) || !has(r.u.email, this.fEmail()) || !has(r.u.orgId, this.fOrg())) return false;
      if (this.fKind() && r.orgKind !== this.fKind()) return false;
      if (this.fTier() && r.tier !== this.fTier()) return false;
      if (this.fRole() && r.u.role !== this.fRole()) return false;
      if (this.fStatus() && r.status !== this.fStatus()) return false;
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

  readonly hasFilters = computed(() =>
    !!this.q().trim() ||
    [this.fId(), this.fEmail(), this.fOrg(), this.fKind(), this.fTier(), this.fRole(), this.fStatus()].some((v) => !!v)
  );

  @HostListener('document:keydown.escape')
  onEsc(): void { this.peekUser.set(null); }

  set(sig: ReturnType<typeof signal<string>>, v: string): void {
    sig.set(v);
    this.page.set(0);
  }

  clear(): void {
    this.q.set('');
    this.activeViewId.set(null);
    for (const s of [this.fId, this.fEmail, this.fOrg, this.fKind, this.fTier, this.fRole, this.fStatus]) s.set('');
    this.page.set(0);
  }

  applyView(v: { id: string; query: string }): void {
    this.clear();
    this.activeViewId.set(v.id);
    this.q.set(v.query || '');
  }

  confirmSaveView(): void {
    if (!this.newViewName.trim()) return;
    this.store.saveView('users', this.newViewName, this.q());
    this.newViewName = '';
    this.savingView.set(false);
  }

  appendToken(tok: string): void {
    const cur = this.q().trim();
    if (!cur.includes(tok)) {
      this.q.set(cur ? `${cur} ${tok}` : tok);
      this.page.set(0);
    }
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
