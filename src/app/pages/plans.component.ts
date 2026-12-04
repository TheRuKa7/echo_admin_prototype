import { Component, HostListener, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Plan } from '../data/models';
import { MockStoreService } from '../data/mock-store.service';

@Component({
  selector: 'app-plans',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="page-head">
      <div>
        <h1>Plans</h1>
        <p>Subscription (fixed term) or monthly-renewal plans with minutes, tenure and overage rules.</p>
      </div>
      @if (store.can('plans.write')) { <button class="btn btn-primary" (click)="openEdit()">+ Create plan</button> }
    </div>

    <div class="card">
      <div class="scroll-x">
        <table class="tbl">
          <thead><tr><th>Plan ID</th><th>Billing</th><th>Tenure & Expiry</th><th class="r">Minutes</th><th class="r">Price</th><th>Overage</th><th class="r">Orgs</th><th></th></tr></thead>
          <tbody>
            @for (p of store.state().plans; track p.id) {
              <tr>
                <td><span class="mono">{{ p.id }}</span><div class="muted" style="font-size:11.5px">{{ p.name }}</div></td>
                <td>
                  @if (p.billing === 'subscription') { <span class="pill pill-indigo">Subscription · {{ p.termMonths ?? 12 }} mo</span> }
                  @else { <span class="pill">Renews monthly</span> }
                </td>
                <td>
                  <div>{{ p.defaultTenureDays ? p.defaultTenureDays + ' days' : 'Unlimited' }}</div>
                  <div class="muted" style="font-size:11.5px">Credits: {{ expiryRuleLabel(p.creditExpiryRule) }}</div>
                </td>
                <td class="r mono">{{ p.overagePolicy === 'exempt' ? '∞' : store.fmtNum(p.includedMinutes) }}</td>
                <td class="r">{{ p.priceInr ? store.fmtInr(p.priceInr) : 'Free' }}</td>
                <td>
                  @if (p.overagePolicy === 'allow') {
                    <span class="pill pill-green">Auto +{{ p.blockSizeMinutes }}m ({{ store.fmtInr(p.blockPriceInr) }}, cap {{ p.blockCapPerPeriod }})</span>
                  } @else if (p.overagePolicy === 'exempt') {
                    <span class="pill pill-indigo">Exempt</span>
                  } @else {
                    <span class="pill">Block at 0</span>
                  }
                </td>
                <td class="r"><b>{{ orgCount(p.id) }}</b></td>
                <td class="r">@if (store.can('plans.write')) { <button class="btn btn-sm" (click)="openEdit(p)">Edit</button> }</td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    </div>

    @if (editing(); as ed) {
      <div class="modal-backdrop" (click)="editing.set(null)">
        <div class="modal" (click)="$event.stopPropagation()">
          <div class="modal-head"><h3>{{ isNew ? 'Create Plan' : 'Edit · ' + ed.name }}</h3><button class="btn btn-sm" (click)="editing.set(null)">×</button></div>
          <div class="modal-body">
            @if (!store.isSuperAdmin()) {
              <div class="callout"><span>Saving sends this plan to a super admin for confirmation.</span></div>
            }
            <div class="field"><label>Name</label><input class="inp" [(ngModel)]="ed.name" /></div>
            <div class="grid-2" style="gap:10px">
              <div class="field"><label>Billing</label>
                <select class="sel" [(ngModel)]="ed.billing">
                  <option value="monthly">Renews monthly</option>
                  <option value="subscription">Subscription (fixed term)</option>
                </select>
              </div>
              @if (ed.billing === 'subscription') {
                <div class="field"><label>Term (months)</label>
                  <select class="sel" [(ngModel)]="ed.termMonths">
                    <option [ngValue]="1">1</option><option [ngValue]="3">3</option><option [ngValue]="6">6</option><option [ngValue]="12">12</option><option [ngValue]="24">24</option>
                  </select>
                </div>
              }
            </div>
            <div class="grid-2" style="gap:10px">
              <div class="field"><label>Currency</label><select class="sel" [(ngModel)]="ed.currency"><option value="INR">INR (₹)</option><option value="USD">USD ($)</option></select></div>
              <div class="field"><label>Default tenure (days, blank = perpetual)</label><input type="number" class="inp" [(ngModel)]="ed.defaultTenureDays" /></div>
              <div class="field"><label>Included minutes</label><input type="number" class="inp" [(ngModel)]="ed.includedMinutes" /></div>
              <div class="field"><label>Base price</label><input type="number" class="inp" [(ngModel)]="ed.priceInr" /></div>
            </div>
            <div class="grid-2" style="gap:10px">
              <div class="field"><label>Credit expiration rule</label>
                <select class="sel" [(ngModel)]="ed.creditExpiryRule">
                  <option value="end_of_period">Expire at end of tenure</option>
                  <option value="rollover_30d">Rollover +30 days</option>
                  <option value="never">Never expire</option>
                </select>
              </div>
              <div class="field"><label>Overage policy</label>
                <select class="sel" [(ngModel)]="ed.overagePolicy">
                  <option value="block">Block at 0</option>
                  <option value="allow">Auto overage blocks</option>
                  <option value="exempt">Exempt</option>
                </select>
              </div>
            </div>
          </div>
          <div class="modal-foot">
            <button class="btn" (click)="editing.set(null)">Cancel</button>
            <button class="btn btn-primary" [disabled]="!ed.name.trim()" (click)="save()">Save plan</button>
          </div>
        </div>
      </div>
    }
  `,
})
export class PlansComponent {
  readonly store = inject(MockStoreService);
  editing = signal<Plan | null>(null);
  isNew = false;

  @HostListener('document:keydown.escape')
  onEsc(): void { this.editing.set(null); }

  orgCount(planId: string): number { return this.store.state().orgs.filter((o) => o.planId === planId).length; }
  expiryRuleLabel(r: Plan['creditExpiryRule']): string {
    return r === 'end_of_period' ? 'Expire on end date' : r === 'rollover_30d' ? 'Rollover +30d' : 'Never expire';
  }

  openEdit(p?: Plan): void {
    this.isNew = !p;
    this.editing.set(
      p ? { ...p } : {
        id: 'plan_' + Math.random().toString(36).slice(2, 7), name: '', currency: 'INR', period: 'monthly', billing: 'monthly', termMonths: 12,
        defaultTenureDays: 30, creditExpiryRule: 'end_of_period', includedMinutes: 2000, priceInr: 40000,
        overagePolicy: 'block', blockSizeMinutes: 1000, blockPriceInr: 18000, blockCapPerPeriod: 2, warnThresholdPct1: 80, warnThresholdPct2: 95,
      }
    );
  }
  save(): void {
    const ed = this.editing();
    if (!ed) return;
    this.store.savePlan(ed);
    this.editing.set(null);
  }
}
