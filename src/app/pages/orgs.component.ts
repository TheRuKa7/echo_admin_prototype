import { Component, HostListener, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { OrgType } from '../data/models';
import { MockStoreService } from '../data/mock-store.service';
import { addDaysIso } from '../data/seed';
import { PagerComponent } from '../shared/pager.component';

type QuickChip = 'all' | 'expiring' | 'low' | 'trial' | 'suspended' | 'internal';
type SortBy = 'name' | 'expiry' | 'balance' | 'calls';

@Component({
  selector: 'app-orgs',
  standalone: true,
  imports: [FormsModule, RouterLink, PagerComponent],
  template: `
    <div class="page-head">
      <div>
        <h1>Organizations</h1>
        <p>{{ store.state().orgs.length }} workspaces · Filter by tenure expiry, balance health, or search by domain.</p>
      </div>
      <button
        class="btn btn-primary"
        [disabled]="!store.can('orgs.write')"
        [title]="store.can('orgs.write') ? 'Provision workspace' : store.whyDenied('orgs.write')"
        (click)="openNew()"
      >+ New organization</button>
    </div>

    <div class="chips">
      <button class="chip" [class.on]="chip() === 'all'" (click)="setChip('all')">All <b>{{ store.state().orgs.length }}</b></button>
      <button class="chip" [class.on]="chip() === 'expiring'" (click)="setChip('expiring')">Expiring ≤ 7d <b>{{ counts().expiring }}</b></button>
      <button class="chip" [class.on]="chip() === 'low'" (click)="setChip('low')">Low balance <b>{{ counts().low }}</b></button>
      <button class="chip" [class.on]="chip() === 'trial'" (click)="setChip('trial')">Trials <b>{{ counts().trial }}</b></button>
      <button class="chip" [class.on]="chip() === 'suspended'" (click)="setChip('suspended')">Suspended <b>{{ counts().suspended }}</b></button>
      <button class="chip" [class.on]="chip() === 'internal'" (click)="setChip('internal')">Internal <b>{{ counts().internal }}</b></button>
    </div>

    <div class="toolbar">
      <input class="inp" [ngModel]="q()" (ngModelChange)="q.set($event); page.set(0)" placeholder="Search org name, domain, or ID…" />
      <select class="sel" [ngModel]="fPlan()" (ngModelChange)="fPlan.set($event); page.set(0)">
        <option value="">All plans</option>
        @for (p of store.state().plans; track p.id) { <option [value]="p.id">{{ p.name }}</option> }
      </select>
      <select class="sel" [ngModel]="sortBy()" (ngModelChange)="sortBy.set($event); page.set(0)">
        <option value="name">Sort: Name</option>
        <option value="expiry">Sort: Access expiry (soonest)</option>
        <option value="balance">Sort: Lowest balance %</option>
        <option value="calls">Sort: Calls (7d)</option>
      </select>
    </div>

    <div class="card">
      <div class="scroll-x">
        <table class="tbl">
          <thead>
            <tr>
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
              <tr>
                <td>
                  <a [routerLink]="['/orgs', o.id]" style="font-weight:600">{{ o.name }}</a>
                  <div class="muted" style="font-size:11.5px">{{ o.domains[0] }} · {{ store.staffName(o.accountOwnerStaffId) }}</div>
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
                <td class="r"><a class="btn btn-sm" [routerLink]="['/orgs', o.id]">Open</a></td>
              </tr>
            } @empty {
              <tr><td colspan="6"><div class="empty">No matching organizations.</div></td></tr>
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

    @if (showNew()) {
      <div class="modal-backdrop" (click)="showNew.set(false)">
        <div class="modal" (click)="$event.stopPropagation()">
          <div class="modal-head"><h3>New Organization</h3><button class="btn btn-sm" (click)="showNew.set(false)">×</button></div>
          <div class="modal-body">
            <div class="field"><label>Organization name</label><input class="inp" [(ngModel)]="newName" placeholder="e.g. Hindalco Packaging" /></div>
            <div class="field"><label>Verified email domain</label><input class="inp" [(ngModel)]="newDomain" placeholder="e.g. hindalco.com" /></div>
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
                  @for (s of store.state().staff; track s.id) { <option [value]="s.id">{{ s.name }}</option> }
                </select>
              </div>
            </div>
          </div>
          <div class="modal-foot">
            <button class="btn" (click)="showNew.set(false)">Cancel</button>
            <button class="btn btn-primary" [disabled]="!newName.trim() || !newDomain.trim()" (click)="submitNew()">Create workspace</button>
          </div>
        </div>
      </div>
    }
  `,
})
export class OrgsComponent {
  readonly store = inject(MockStoreService);

  chip = signal<QuickChip>('all');
  q = signal('');
  fPlan = signal('');
  sortBy = signal<SortBy>('name');
  page = signal(0);
  pageSize = signal(15);
  showNew = signal(false);

  newName = '';
  newDomain = '';
  newType: OrgType = 'customer';
  newPlanId = 'plan_trial';
  newOwnerId = 'st_rushil';
  newValidUntil = addDaysIso(7);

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

  readonly filtered = computed(() => {
    const query = this.q().trim().toLowerCase();
    const ch = this.chip();
    const list = this.store.state().orgs.filter((o) => {
      if (ch === 'expiring' && !this.store.isExpiringSoon(o) && !this.store.isAccessExpired(o)) return false;
      if (ch === 'low' && (o.type === 'internal' || this.store.minutesPctLeft(o) >= 20)) return false;
      if (ch === 'trial' && o.status !== 'trial') return false;
      if (ch === 'suspended' && o.status !== 'suspended') return false;
      if (ch === 'internal' && o.type !== 'internal') return false;
      if (this.fPlan() && o.planId !== this.fPlan()) return false;
      if (query && !`${o.name} ${o.domains.join(' ')} ${o.id}`.toLowerCase().includes(query)) return false;
      return true;
    });
    const s = this.sortBy();
    return [...list].sort((a, b) => {
      if (s === 'balance') return this.store.minutesPctLeft(a) - this.store.minutesPctLeft(b);
      if (s === 'calls') return b.calls7d - a.calls7d;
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

  @HostListener('document:keydown.escape')
  onEsc(): void { this.showNew.set(false); }

  setChip(c: QuickChip): void {
    this.chip.set(c);
    this.page.set(0);
  }

  openNew(): void {
    this.newName = '';
    this.newDomain = '';
    this.newType = 'trial';
    this.newPlanId = 'plan_trial';
    this.newValidUntil = addDaysIso(7);
    this.newOwnerId = this.store.activeStaffId();
    this.showNew.set(true);
  }

  submitNew(): void {
    this.store.createOrg({
      name: this.newName,
      domain: this.newDomain,
      type: this.newType,
      planId: this.newPlanId,
      ownerStaffId: this.newOwnerId,
      accessValidUntil: this.newValidUntil,
    });
    this.showNew.set(false);
  }
}
