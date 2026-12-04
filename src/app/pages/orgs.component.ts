import { Component, HostListener, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { OnExpiryAction, Org, OrgType } from '../data/models';
import { MockStoreService } from '../data/mock-store.service';
import { addDaysIso } from '../data/seed';
import { slugify } from '../data/ids';
import { PagerComponent } from '../shared/pager.component';
import { FilterBarComponent, FilterChip } from '../shared/filter-bar.component';

type QuickChip = 'all' | 'expiring' | 'low' | 'trial' | 'suspended' | 'internal';
type SortBy = 'name' | 'expiry' | 'balance' | 'calls' | 'roi';

@Component({
  selector: 'app-orgs',
  standalone: true,
  imports: [FormsModule, RouterLink, PagerComponent, FilterBarComponent],
  template: `
    <div class="page-head">
      <div>
        <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap">
          <h1>Organizations</h1>
          @if (store.isFull()) {
            <span class="scale-badge">Indexed: {{ store.fmtNum(store.indexStats.totalOrgs) }} orgs · ~{{ store.indexStats.queryLatencyMs }}ms</span>
          }
        </div>
        <p>{{ store.state().orgs.length }} workspaces · Filter by status, plan, or search by name or domain.</p>
      </div>
      <div class="head-actions">
        @if (store.isFull()) { <button class="btn" (click)="exportFilteredCsv()">Export CSV</button> }
        @if (store.can('orgs.write')) {
          <button class="btn btn-primary" (click)="openNew()">+ New organization</button>
        }
      </div>
    </div>

    <app-filter-bar
      allLabel="Views: All ({{ store.state().orgs.length }})"
      [showViews]="store.isFull()"
      [views]="orgViews()"
      [activeViewId]="activeViewId()"
      [query]="q()"
      placeholder="Search org name, domain, 6-digit ID, or tier:paid status:active…"
      [activeFiltersCount]="filterChips().length"
      [chips]="filterChips()"
      (queryChange)="q.set($event); activeViewId.set(null); page.set(0)"
      (selectView)="onSelectView($event)"
      (saveView)="onSaveView($event)"
      (removeChip)="removeChip($event)"
      (clearAll)="resetView()"
    >
      <div class="field">
        <label>Health</label>
        <select class="sel" [ngModel]="chip()" (ngModelChange)="setChip($event)">
          <option value="all">All ({{ store.state().orgs.length }})</option>
          <option value="expiring">Expiring ≤ 7d ({{ counts().expiring }})</option>
          <option value="low">Low balance ({{ counts().low }})</option>
          <option value="trial">Trials ({{ counts().trial }})</option>
          <option value="suspended">Suspended ({{ counts().suspended }})</option>
          <option value="internal">Internal ({{ counts().internal }})</option>
        </select>
      </div>
      <div class="field">
        <label>Tier</label>
        <select class="sel" [ngModel]="fTier()" (ngModelChange)="fTier.set($event); page.set(0)">
          <option value="">All tiers</option>
          <option value="paid">Paid</option>
          <option value="trial">Trial</option>
          <option value="free">Free</option>
          <option value="internal">Internal</option>
        </select>
      </div>
      <div class="field">
        <label>Status</label>
        <select class="sel" [ngModel]="fStatus()" (ngModelChange)="fStatus.set($event); page.set(0)">
          <option value="">All statuses</option>
          <option value="active">Active</option>
          <option value="trial">Trial</option>
          <option value="suspended">Suspended</option>
          <option value="closed">Closed</option>
        </select>
      </div>
      <div class="field">
        <label>Plan</label>
        <select class="sel" [ngModel]="fPlan()" (ngModelChange)="fPlan.set($event); page.set(0)">
          <option value="">All plans</option>
          @for (p of store.state().plans; track p.id) { <option [value]="p.id">{{ p.name }}</option> }
        </select>
      </div>
      <div class="field">
        <label>Workspace type</label>
        <select class="sel" [ngModel]="fType()" (ngModelChange)="fType.set($event); page.set(0)">
          <option value="">All types</option>
          <option value="customer">Customer</option>
          <option value="trial">Trial</option>
          <option value="internal">Internal</option>
        </select>
      </div>

      <select sort class="sel" style="width:auto" [ngModel]="sortBy()" (ngModelChange)="sortBy.set($event); page.set(0)">
        <option value="name">Sort: Name</option>
        <option value="expiry">Sort: Access expiry (soonest)</option>
        <option value="balance">Sort: Lowest balance %</option>
        <option value="calls">Sort: Calls (7d)</option>
        @if (store.isFull()) { <option value="roi">Sort: ROI (lowest first)</option> }
      </select>
    </app-filter-bar>

    <div class="card">
      <div class="scroll-x">
        <table class="tbl">
          <thead>
            <tr>
              @if (store.isFull()) {
                <th style="width:32px"><input type="checkbox" [checked]="allPagedSelected()" (change)="toggleAllPaged()" title="Select page rows" /></th>
                <th style="width:32px"></th>
              }
              <th>Organization</th>
              <th>Plan & Access Tenure</th>
              <th>Minutes Left</th>
              <th class="r">Calls (7d)</th>
              <th>Status</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            @for (o of paged(); track o.id) {
              <tr [class.row-sel]="store.isFull() && isSelected(o.id)">
                @if (store.isFull()) {
                  <td><input type="checkbox" [checked]="isSelected(o.id)" (change)="toggleOne(o.id)" /></td>
                  <td>
                    <button
                      type="button"
                      class="star-btn"
                      [class.on]="store.isPinnedOrg(o.id)"
                      (click)="store.togglePinOrg(o.id)"
                      [title]="store.isPinnedOrg(o.id) ? 'Unpin org' : 'Pin org to sidebar & palette'"
                    >{{ store.isPinnedOrg(o.id) ? '★' : '☆' }}</button>
                  </td>
                }
                <td>
                  <a class="mono" [routerLink]="['/orgs', o.id]" style="font-weight:600">{{ o.id }}</a>
                  <div class="muted" style="font-size:11.5px">{{ o.name }} · {{ store.staffEmail(o.accountOwnerStaffId) }}</div>
                </td>
                <td>
                  <div>{{ store.planName(o.planId) }}</div>
                  <div style="font-size:11.5px; margin-top:2px">
                    @if (!o.accessValidUntil) {
                      <span class="muted">Perpetual</span>
                    } @else {
                      <span [style.color]="store.isAccessExpired(o) ? 'var(--red)' : store.isExpiringSoon(o) ? 'var(--warn)' : 'var(--ds-text-muted)'">
                        Until {{ o.accessValidUntil }}
                        @if (store.daysUntil(o.accessValidUntil); as d) {
                          ({{ d < 0 ? 'expired' : d + 'd left' }})
                        }
                      </span>
                    }
                  </div>
                </td>
                <td>
                  @if (o.type === 'internal') {
                    <span class="st"><span class="dot dot-indigo"></span>Exempt</span>
                  } @else {
                    <div style="display:flex; align-items:center; gap:8px">
                      <div class="bar" [class.low]="store.minutesPctLeft(o) < 20" [class.warn]="store.minutesPctLeft(o) >= 20 && store.minutesPctLeft(o) < 40">
                        <span [style.width.%]="store.minutesPctLeft(o)"></span>
                      </div>
                      <span class="num muted" style="font-size:12px">{{ store.fmtNum(store.minutesRemaining(o)) }}m</span>
                    </div>
                  }
                </td>
                <td class="r">
                  {{ store.fmtNum(o.calls7d) }}
                  @if (o.failureRate7d >= 10) {
                    <span class="pill pill-red" style="margin-left:5px">{{ o.failureRate7d }}% err</span>
                  }
                </td>
                <td>
                  <span class="st">
                    <span class="dot" [class.dot-green]="o.status === 'active'" [class.dot-amber]="o.status === 'trial'" [class.dot-red]="o.status === 'suspended' || o.status === 'closed'"></span>
                    {{ o.status }}
                  </span>
                </td>
                <td class="r">
                  <div style="display:inline-flex; gap:6px">
                    @if (store.isFull()) {
                      <button type="button" class="btn btn-sm" (click)="peekOrg.set(o)">Peek</button>
                    }
                    <a class="btn btn-sm" [routerLink]="['/orgs', o.id]">Open</a>
                  </div>
                </td>
              </tr>
            } @empty {
              <tr><td [attr.colspan]="store.isFull() ? 8 : 6"><div class="empty">No matching organizations.</div></td></tr>
            }
          </tbody>
        </table>
      </div>
      <app-pager
        [total]="filtered().length"
        [page]="page()"
        [pageSize]="pageSize()"
        (pageChange)="page.set($event)"
        (pageSizeChange)="pageSize.set($event)"
      />
    </div>

    @if (store.isFull() && selectedCount() > 0) {
      <div class="bulk-bar">
        <span><b>{{ selectedCount() }}</b> workspace{{ selectedCount() === 1 ? '' : 's' }} selected</span>
        <div style="display:flex; gap:8px; flex-wrap:wrap">
          @if (store.can('orgs.write')) {
            <button class="btn btn-sm btn-primary" (click)="openBulkExtend()">Extend access date</button>
          }
          <button class="btn btn-sm" (click)="exportSelectedCsv()">Export selected CSV</button>
          <button class="btn btn-sm" (click)="clearSelection()">Clear</button>
        </div>
      </div>
    }

    @if (store.isFull() && peekOrg(); as po) {
      <div class="drawer-backdrop" (click)="peekOrg.set(null)">
        <aside class="drawer" (click)="$event.stopPropagation()">
          <div class="drawer-head">
            <div>
              <div class="mono muted" style="font-size:11.5px">{{ po.id }}</div>
              <h3 style="margin:2px 0 0">{{ po.name }}</h3>
              <div class="muted" style="font-size:12px">{{ po.domains.join(', ') }} · {{ po.ssoMode }}</div>
            </div>
            <div style="display:flex; gap:6px; align-items:center">
              <button type="button" class="btn btn-sm" (click)="store.togglePinOrg(po.id)">{{ store.isPinnedOrg(po.id) ? '★ Pinned' : '☆ Pin' }}</button>
              <button type="button" class="btn btn-sm" (click)="peekOrg.set(null)">×</button>
            </div>
          </div>
          <div class="drawer-body">
            <div class="kpi-grid" style="margin-bottom:0">
              <div class="kpi">
                <div class="kpi-label">Plan & Tier</div>
                <div style="font-weight:700; margin-top:2px">{{ store.planName(po.planId) }}</div>
                <div class="kpi-sub">{{ store.orgTier(po) }} · {{ po.status }}</div>
              </div>
              <div class="kpi">
                <div class="kpi-label">Access Valid Until</div>
                <div style="font-weight:700; margin-top:2px">{{ po.accessValidUntil || 'Perpetual' }}</div>
                <div class="kpi-sub">On expiry: {{ po.onExpiryAction }}</div>
              </div>
            </div>

            <div class="card card-pad">
              <div style="display:flex; justify-content:space-between; margin-bottom:8px">
                <b style="font-size:12.5px">Live Wallet Balance</b>
                <span class="mono">{{ po.type === 'internal' ? 'Exempt' : store.fmtNum(store.minutesRemaining(po)) + ' min' }}</span>
              </div>
              @for (lot of store.orgCreditLots(po.id).slice(0, 4); track lot.id) {
                <div style="display:flex; justify-content:space-between; font-size:12px; padding:5px 0; border-top:1px solid var(--ds-border)">
                  <div>
                    <div>{{ lot.label }}</div>
                    <div class="muted" style="font-size:11px">Exp: {{ lot.expiresAt || 'Never' }} · {{ lot.status }}</div>
                  </div>
                  <span class="mono">{{ store.fmtNum(lot.minutesRemaining) }}m</span>
                </div>
              }
            </div>

            <div class="card card-pad">
              @let poRoi = store.orgRoi(po.id);
              <div style="font-weight:650; font-size:12.5px; margin-bottom:6px">Seats, ROI & Ownership</div>
              <div style="font-size:12px">Seats: <b>{{ store.orgSeatsUsed(po) }} / {{ store.orgSeatLimit(po) ?? '∞' }}</b> · Add-ons: <b>{{ (po.addonIds ?? []).length }}</b></div>
              <div style="font-size:12px; margin-top:4px">
                ROI: <b [style.color]="poRoi.roiPct !== null && poRoi.roiPct < 0 ? 'var(--red)' : 'var(--green)'">
                  {{ poRoi.roiPct === null ? '—' : (poRoi.roiPct >= 0 ? '+' : '') + poRoi.roiPct + '%' }}
                </b> (Margin {{ store.fmtInr(poRoi.margin) }})
              </div>
              <div style="font-size:12px; margin-top:4px">Account Owner: <span class="mono">{{ store.staffEmail(po.accountOwnerStaffId) }}</span></div>
              <div style="font-size:12px; margin-top:4px">7d Calls: <b>{{ store.fmtNum(po.calls7d) }}</b> · Failure rate: <b>{{ po.failureRate7d }}%</b></div>
            </div>
          </div>
          <div class="drawer-foot">
            <button type="button" class="btn" (click)="peekOrg.set(null)">Close</button>
            <a class="btn btn-primary" [routerLink]="['/orgs', po.id]" (click)="peekOrg.set(null)">Open Full Workspace ↗</a>
          </div>
        </aside>
      </div>
    }

    @if (showBulkExtend()) {
      <div class="modal-backdrop" (click)="showBulkExtend.set(false)">
        <div class="modal" (click)="$event.stopPropagation()">
          <div class="modal-head"><h3>Bulk Extend Access ({{ selectedCount() }} orgs)</h3><button class="btn btn-sm" (click)="showBulkExtend.set(false)">×</button></div>
          <div class="modal-body">
            <div class="field"><label>New access valid until</label><input type="date" class="inp" [(ngModel)]="bulkDate" /></div>
            <div class="field">
              <label>On expiry behavior</label>
              <select class="sel" [(ngModel)]="bulkExpiryAction">
                <option value="block_dial">Block new dials (read-only portal)</option>
                <option value="suspend_workspace">Suspend workspace</option>
                <option value="auto_renew">Auto-renew next cycle</option>
              </select>
            </div>
            <div class="field"><label>Audit reason</label><input class="inp" [(ngModel)]="bulkReason" placeholder="e.g. Q4 procurement extension" /></div>
            @if (!store.isSuperAdmin()) {
              <div class="callout callout-warn">Non-Super Admin bulk changes are queued in Approvals for Super Admin sign-off.</div>
            }
          </div>
          <div class="modal-foot">
            <button class="btn" (click)="showBulkExtend.set(false)">Cancel</button>
            <button class="btn btn-primary" [disabled]="!bulkDate || !bulkReason.trim()" (click)="submitBulkExtend()">Apply to {{ selectedCount() }} orgs</button>
          </div>
        </div>
      </div>
    }

    @if (showNew()) {
      <div class="modal-backdrop" (click)="showNew.set(false)">
        <div class="modal" (click)="$event.stopPropagation()">
          <div class="modal-head"><h3>New Organization</h3><button class="btn btn-sm" (click)="showNew.set(false)">×</button></div>
          <div class="modal-body">
            <div class="field">
              <label>Organization name</label>
              <input class="inp" [(ngModel)]="newName" (ngModelChange)="onNewNameChange($event)" placeholder="e.g. Hindalco Packaging" />
            </div>
            @if (store.isFull()) {
              <div class="grid-2" style="gap:10px">
                <div class="field"><label>Verified domain</label><input class="inp" [(ngModel)]="newDomain" placeholder="e.g. hindalco.com" /></div>
                <div class="field"><label>URL / API slug</label><input class="inp mono" [(ngModel)]="newSlug" (ngModelChange)="slugEdited = true" placeholder="hindalco-packaging" /></div>
              </div>
              <div class="field"><label>External ID (CRM / automation key, optional)</label><input class="inp mono" [(ngModel)]="newExternalId" placeholder="e.g. sf_001_hindalco" /></div>
              <div class="callout" style="font-size:11.5px; padding:7px 10px">
                <span>ID preview: <code class="mono">6-digit numeric (e.g. 482910)</code> · slug <code class="mono">{{ previewSlug() }}</code></span>
              </div>
            } @else {
              <div class="field"><label>Verified email domain</label><input class="inp" [(ngModel)]="newDomain" placeholder="e.g. hindalco.com" /></div>
            }
            <div class="grid-2" style="gap:10px">
              <div class="field"><label>Type</label>
                <select class="sel" [(ngModel)]="newType">
                  <option value="customer">Customer</option>
                  <option value="trial">Trial</option>
                  <option value="internal">Internal (Exempt)</option>
                </select>
              </div>
              <div class="field"><label>Plan</label>
                <select class="sel" [(ngModel)]="newPlanId">
                  @for (p of store.state().plans; track p.id) { <option [value]="p.id">{{ p.name }}</option> }
                </select>
              </div>
              <div class="field"><label>Access valid until</label><input type="date" class="inp" [(ngModel)]="newValidUntil" [disabled]="newType === 'internal'" /></div>
              <div class="field"><label>Account owner</label>
                <select class="sel" [(ngModel)]="newOwnerId">
                  @for (s of store.state().staff; track s.id) { <option [value]="s.id">{{ s.email }}</option> }
                </select>
              </div>
            </div>
          </div>
          <div class="modal-foot" [style.justify-content]="store.isFull() ? 'space-between' : 'flex-end'">
            @if (store.isFull()) {
              <button type="button" class="btn btn-sm" (click)="copyNewOrgApi()">Copy API request</button>
            }
            <div style="display:flex; gap:8px">
              <button class="btn" (click)="showNew.set(false)">Cancel</button>
              <button class="btn btn-primary" [disabled]="!newName.trim() || !newDomain.trim()" (click)="submitNew()">Create workspace</button>
            </div>
          </div>
        </div>
      </div>
    }
  `,
})
export class OrgsComponent {
  readonly store = inject(MockStoreService);
  private readonly route = inject(ActivatedRoute);

  chip = signal<QuickChip>('all');
  q = signal('');
  fPlan = signal('');
  fTier = signal('');
  fStatus = signal('');
  fType = signal('');
  sortBy = signal<SortBy>('name');
  page = signal(0);
  pageSize = signal(15);
  showNew = signal(false);
  activeViewId = signal<string | null>(null);

  peekOrg = signal<Org | null>(null);
  selectedMap = signal<Record<string, boolean>>({});
  showBulkExtend = signal(false);
  bulkDate = addDaysIso(30);
  bulkExpiryAction: OnExpiryAction = 'block_dial';
  bulkReason = 'Contract renewal & tenure alignment';

  newName = '';
  newDomain = '';
  newSlug = '';
  newExternalId = '';
  slugEdited = false;
  newType: OrgType = 'customer';
  newPlanId = 'plan_trial';
  newOwnerId = 'st_rushil';
  newValidUntil = addDaysIso(7);

  constructor() {
    this.route.queryParamMap.subscribe((qp) => {
      const c = qp.get('chip') as QuickChip | null;
      if (c && ['all', 'expiring', 'low', 'trial', 'suspended', 'internal'].includes(c)) {
        this.chip.set(c);
        this.page.set(0);
      }
    });
  }

  readonly orgViews = computed(() => (this.store.state().savedViews ?? []).filter((v) => v.scope === 'orgs'));
  readonly selectedIds = computed(() => Object.keys(this.selectedMap()).filter((id) => this.selectedMap()[id]));
  readonly selectedCount = computed(() => this.selectedIds().length);

  readonly counts = computed(() => {
    const orgs = this.store.state().orgs;
    return {
      expiring: orgs.filter((o) => this.store.isExpiringSoon(o) || this.store.isAccessExpired(o)).length,
      low: orgs.filter((o) => o.type !== 'internal' && this.store.minutesPctLeft(o) < 20).length,
      trial: orgs.filter((o) => o.status === 'trial').length,
      suspended: orgs.filter((o) => o.status === 'suspended').length,
      internal: orgs.filter((o) => o.type === 'internal').length,
    };
  });

  readonly filterChips = computed<FilterChip[]>(() => {
    const out: FilterChip[] = [];
    if (this.chip() !== 'all') out.push({ key: 'chip', label: `Health: ${this.chip()}` });
    if (this.fTier()) out.push({ key: 'tier', label: `Tier: ${this.fTier()}` });
    if (this.fStatus()) out.push({ key: 'status', label: `Status: ${this.fStatus()}` });
    if (this.fPlan()) out.push({ key: 'plan', label: `Plan: ${this.store.planName(this.fPlan())}` });
    if (this.fType()) out.push({ key: 'type', label: `Type: ${this.fType()}` });
    return out;
  });

  readonly filtered = computed(() => {
    const { tokens, text } = this.store.parseQuery(this.q());
    const ch = this.chip();
    const list = this.store.state().orgs.filter((o) => {
      if (ch === 'expiring' && !this.store.isExpiringSoon(o) && !this.store.isAccessExpired(o)) return false;
      if (ch === 'low' && (o.type === 'internal' || this.store.minutesPctLeft(o) >= 20)) return false;
      if (ch === 'trial' && o.status !== 'trial') return false;
      if (ch === 'suspended' && o.status !== 'suspended') return false;
      if (ch === 'internal' && o.type !== 'internal') return false;
      if (this.fPlan() && o.planId !== this.fPlan()) return false;
      if (this.fTier() && this.store.orgTier(o) !== this.fTier()) return false;
      if (this.fStatus() && o.status !== this.fStatus()) return false;
      if (this.fType() && o.type !== this.fType()) return false;
      if (tokens['tier'] && this.store.orgTier(o) !== tokens['tier']) return false;
      if (tokens['status'] && o.status !== tokens['status']) return false;
      if (tokens['type'] && o.type !== tokens['type']) return false;
      if (tokens['plan'] && !o.planId.toLowerCase().includes(tokens['plan'])) return false;
      if (tokens['domain'] && !o.domains.some((d) => d.toLowerCase().includes(tokens['domain']))) return false;
      if (text && !`${o.name} ${o.slug ?? ''} ${o.externalId ?? ''} ${o.domains.join(' ')} ${o.id}`.toLowerCase().includes(text)) return false;
      return true;
    });
    const s = this.sortBy();
    return [...list].sort((a, b) => {
      if (s === 'balance') return this.store.minutesPctLeft(a) - this.store.minutesPctLeft(b);
      if (s === 'calls') return b.calls7d - a.calls7d;
      if (s === 'roi') {
        const ra = this.store.orgRoi(a.id).roiPct ?? 999999;
        const rb = this.store.orgRoi(b.id).roiPct ?? 999999;
        return ra - rb;
      }
      if (s === 'expiry') {
        const ad = a.accessValidUntil ?? '9999-12-31';
        const bd = b.accessValidUntil ?? '9999-12-31';
        return ad.localeCompare(bd);
      }
      return a.name.localeCompare(b.name);
    });
  });

  readonly paged = computed(() => {
    const start = this.page() * this.pageSize();
    return this.filtered().slice(start, start + this.pageSize());
  });

  readonly allPagedSelected = computed(() => {
    const rows = this.paged();
    return rows.length > 0 && rows.every((o) => !!this.selectedMap()[o.id]);
  });

  @HostListener('document:keydown.escape')
  onEsc(): void {
    this.showNew.set(false);
    this.peekOrg.set(null);
    this.showBulkExtend.set(false);
  }

  setChip(c: QuickChip): void {
    this.chip.set(c);
    this.activeViewId.set(null);
    this.page.set(0);
  }

  resetView(): void {
    this.activeViewId.set(null);
    this.chip.set('all');
    this.q.set('');
    this.fPlan.set('');
    this.fTier.set('');
    this.fStatus.set('');
    this.fType.set('');
    this.page.set(0);
  }

  onSelectView(id: string | null): void {
    if (!id) { this.resetView(); return; }
    const v = this.orgViews().find((x) => x.id === id);
    if (!v) return;
    this.resetView();
    this.activeViewId.set(v.id);
    this.q.set(v.query || '');
    this.chip.set((v.chip as QuickChip) || 'all');
  }

  onSaveView(name: string): void {
    this.store.saveView('orgs', name, this.q(), this.chip());
  }

  removeChip(key: string): void {
    if (key === 'chip') this.chip.set('all');
    if (key === 'tier') this.fTier.set('');
    if (key === 'status') this.fStatus.set('');
    if (key === 'plan') this.fPlan.set('');
    if (key === 'type') this.fType.set('');
    this.page.set(0);
  }

  isSelected(id: string): boolean { return !!this.selectedMap()[id]; }
  toggleOne(id: string): void { this.selectedMap.update((m) => ({ ...m, [id]: !m[id] })); }
  toggleAllPaged(): void {
    const next = !this.allPagedSelected();
    this.selectedMap.update((m) => {
      const copy = { ...m };
      this.paged().forEach((o) => (copy[o.id] = next));
      return copy;
    });
  }
  clearSelection(): void { this.selectedMap.set({}); }

  openBulkExtend(): void {
    this.bulkDate = addDaysIso(30);
    this.bulkReason = 'Bulk tenure extension from Orgs view';
    this.showBulkExtend.set(true);
  }

  submitBulkExtend(): void {
    this.store.bulkExtendOrgs(this.selectedIds(), this.bulkDate, this.bulkExpiryAction, this.bulkReason);
    this.showBulkExtend.set(false);
    this.clearSelection();
  }

  exportFilteredCsv(): void {
    this.exportOrgs(this.filtered(), 'echo_admin_orgs_filtered.csv');
  }

  exportSelectedCsv(): void {
    const set = new Set(this.selectedIds());
    this.exportOrgs(this.store.state().orgs.filter((o) => set.has(o.id)), 'echo_admin_orgs_selected.csv');
  }

  private exportOrgs(list: Org[], file: string): void {
    this.store.downloadCsv(
      file,
      ['Org ID', 'Name', 'Domains', 'Plan', 'Tier', 'Status', 'Access Valid Until', 'Minutes Remaining', 'Calls 7d'],
      list.map((o) => [o.id, o.name, o.domains.join(';'), o.planId, this.store.orgTier(o), o.status, o.accessValidUntil || 'Perpetual', this.store.minutesRemaining(o), o.calls7d])
    );
  }

  openNew(): void {
    this.newName = '';
    this.newDomain = '';
    this.newSlug = '';
    this.newExternalId = '';
    this.slugEdited = false;
    this.newType = 'trial';
    this.newPlanId = 'plan_trial';
    this.newValidUntil = addDaysIso(7);
    this.newOwnerId = this.store.activeStaffId();
    this.showNew.set(true);
  }

  onNewNameChange(v: string): void {
    this.newName = v;
    if (!this.slugEdited) this.newSlug = slugify(v);
  }

  previewSlug(): string {
    return slugify(this.newSlug || this.newName) || 'org-slug';
  }

  copyNewOrgApi(): void {
    const payload = {
      method: 'POST',
      path: '/api/admin/orgs',
      body: {
        name: this.newName.trim() || 'Acme Logistics',
        domain: this.newDomain.trim() || 'acmelogistics.in',
        slug: this.previewSlug(),
        ...(this.newExternalId.trim() ? { externalId: this.newExternalId.trim() } : {}),
        type: this.newType,
        planId: this.newPlanId,
        ownerStaffId: this.newOwnerId,
        accessValidUntil: this.newType === 'internal' ? null : this.newValidUntil,
      },
    };
    navigator.clipboard?.writeText(JSON.stringify(payload, null, 2));
    this.store.notify('Copied API request JSON');
  }

  submitNew(): void {
    const res = this.store.createOrg({
      name: this.newName,
      domain: this.newDomain,
      slug: this.newSlug,
      externalId: this.newExternalId,
      type: this.newType,
      planId: this.newPlanId,
      ownerStaffId: this.newOwnerId,
      accessValidUntil: this.newValidUntil,
    });
    if (res) this.showNew.set(false);
  }
}
