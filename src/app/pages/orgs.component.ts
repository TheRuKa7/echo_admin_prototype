import { Component, HostListener, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { OrgStatus, OrgType } from '../data/models';
import { MockStoreService } from '../data/mock-store.service';

@Component({
  selector: 'app-orgs',
  standalone: true,
  imports: [FormsModule, RouterLink],
  template: `
    <div class="page-head">
      <div>
        <h1>Organizations</h1>
        <p>Manage customer workspaces, Cognilix internal dogfood orgs, balance health, and assigned account owners.</p>
      </div>
      <div class="head-actions">
        <button
          class="btn btn-primary"
          [disabled]="!store.can('orgs.write')"
          [title]="store.can('orgs.write') ? 'Provision a new workspace' : store.whyDenied('orgs.write')"
          (click)="openNew()"
        >
          + New organization
        </button>
      </div>
    </div>

    <div class="toolbar">
      <input class="inp" [ngModel]="q()" (ngModelChange)="q.set($event)" placeholder="Search organization or domain…" />
      <select class="sel" [ngModel]="fStatus()" (ngModelChange)="fStatus.set($event)">
        <option value="">All statuses</option>
        <option value="active">Active</option>
        <option value="trial">Trial</option>
        <option value="suspended">Suspended</option>
      </select>
      <select class="sel" [ngModel]="fType()" (ngModelChange)="fType.set($event)">
        <option value="">All types</option>
        <option value="customer">Customer</option>
        <option value="trial">Trial</option>
        <option value="internal">Internal (Exempt)</option>
      </select>
      <select class="sel" [ngModel]="fPlan()" (ngModelChange)="fPlan.set($event)">
        <option value="">All plans</option>
        @for (p of store.state().plans; track p.id) {
          <option [value]="p.id">{{ p.name }}</option>
        }
      </select>
    </div>

    <div class="card">
      <div class="scroll-x">
        <table class="tbl">
          <thead>
            <tr>
              <th>Organization</th>
              <th>Type</th>
              <th>Plan</th>
              <th>Minutes remaining</th>
              <th class="r">Calls (7d)</th>
              <th class="r">Failure %</th>
              <th>Account owner</th>
              <th>Status</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            @for (o of filtered(); track o.id) {
              <tr>
                <td>
                  <a [routerLink]="['/orgs', o.id]" style="font-weight:600">{{ o.name }}</a>
                  <div class="muted" style="font-size:11.5px">{{ o.domains.join(', ') }} · {{ o.ssoMode }}</div>
                </td>
                <td>
                  <span class="pill" [class.pill-indigo]="o.type === 'internal'">{{ o.type }}</span>
                </td>
                <td>{{ store.planName(o.planId) }}</td>
                <td>
                  @if (o.type === 'internal') {
                    <span class="pill pill-indigo">Unlimited · Exempt</span>
                  } @else {
                    <div style="display:flex; align-items:center; gap:8px">
                      <div class="bar" [class.low]="store.minutesPctLeft(o) < 20" [class.warn]="store.minutesPctLeft(o) >= 20 && store.minutesPctLeft(o) < 40">
                        <span [style.width.%]="store.minutesPctLeft(o)"></span>
                      </div>
                      <span class="num" style="font-size:12px">{{ store.fmtNum(store.minutesRemaining(o)) }} / {{ store.fmtNum(o.minutesIncluded) }}</span>
                    </div>
                  }
                </td>
                <td class="r">{{ store.fmtNum(o.calls7d) }}</td>
                <td class="r" [style.color]="o.failureRate7d >= 10 ? 'var(--red)' : ''">{{ o.failureRate7d }}%</td>
                <td>{{ store.staffName(o.accountOwnerStaffId) }}</td>
                <td>
                  <span class="pill" [class.pill-green]="o.status === 'active'" [class.pill-amber]="o.status === 'trial'" [class.pill-red]="o.status === 'suspended' || o.status === 'closed'">
                    {{ o.status }}
                  </span>
                </td>
                <td class="r">
                  <a class="btn btn-sm" [routerLink]="['/orgs', o.id]">Open</a>
                </td>
              </tr>
            } @empty {
              <tr><td colspan="9"><div class="empty">No organizations match the current filters.</div></td></tr>
            }
          </tbody>
        </table>
      </div>
    </div>

    @if (showNew()) {
      <div class="modal-backdrop" (click)="showNew.set(false)">
        <div class="modal" (click)="$event.stopPropagation()">
          <div class="modal-head">
            <h3>New Organization</h3>
            <button class="btn btn-sm" (click)="showNew.set(false)">×</button>
          </div>
          <div class="modal-body">
            <div class="field">
              <label>Organization name</label>
              <input class="inp" [(ngModel)]="newName" placeholder="e.g. Hindalco Packaging" />
            </div>
            <div class="field">
              <label>Primary verified domain</label>
              <input class="inp" [(ngModel)]="newDomain" placeholder="e.g. hindalco.com" />
            </div>
            <div class="grid-2" style="gap:10px">
              <div class="field">
                <label>Organization type</label>
                <select class="sel" [(ngModel)]="newType">
                  <option value="customer">Customer</option>
                  <option value="trial">Trial</option>
                  <option value="internal">Internal (Usage Exempt)</option>
                </select>
              </div>
              <div class="field">
                <label>Initial plan</label>
                <select class="sel" [(ngModel)]="newPlanId">
                  @for (p of store.state().plans; track p.id) {
                    <option [value]="p.id">{{ p.name }}</option>
                  }
                </select>
              </div>
            </div>
            <div class="field">
              <label>Account owner (Cognilix staff)</label>
              <select class="sel" [(ngModel)]="newOwnerId">
                @for (s of store.state().staff; track s.id) {
                  <option [value]="s.id">{{ s.name }}</option>
                }
              </select>
            </div>
          </div>
          <div class="modal-foot">
            <button class="btn" (click)="showNew.set(false)">Cancel</button>
            <button class="btn btn-primary" [disabled]="!newName.trim() || !newDomain.trim()" (click)="submitNew()">Create organization</button>
          </div>
        </div>
      </div>
    }
  `,
})
export class OrgsComponent {
  readonly store = inject(MockStoreService);

  q = signal('');
  fStatus = signal<OrgStatus | ''>('');
  fType = signal<OrgType | ''>('');
  fPlan = signal('');
  showNew = signal(false);

  newName = '';
  newDomain = '';
  newType: OrgType = 'customer';
  newPlanId = 'plan_trial';
  newOwnerId = 'st_rushil';

  readonly filtered = computed(() => {
    const query = this.q().trim().toLowerCase();
    return this.store.state().orgs.filter((o) => {
      if (this.fStatus() && o.status !== this.fStatus()) return false;
      if (this.fType() && o.type !== this.fType()) return false;
      if (this.fPlan() && o.planId !== this.fPlan()) return false;
      if (query && !`${o.name} ${o.domains.join(' ')}`.toLowerCase().includes(query)) return false;
      return true;
    });
  });

  @HostListener('document:keydown.escape')
  onEsc(): void {
    this.showNew.set(false);
  }

  openNew(): void {
    this.newName = '';
    this.newDomain = '';
    this.newType = 'customer';
    this.newPlanId = 'plan_trial';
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
    });
    this.showNew.set(false);
  }
}
