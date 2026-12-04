import { Component, HostListener, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Plan, PlanFeature } from '../data/models';
import { FEATURE_LABELS } from '../data/seed';
import { newId } from '../data/ids';
import { MockStoreService } from '../data/mock-store.service';

@Component({
  selector: 'app-plans',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="page-head">
      <div>
        <h1>Plans</h1>
        <p>{{ store.isFull() ? 'Subscription or monthly plans with minute allocations, seat limits, enterprise features, and add-ons.' : 'Basic commercial plans with minute allocations, seat limits, and tenure rules.' }}</p>
      </div>
      @if (store.can('plans.write')) { <button class="btn btn-primary" (click)="openEdit()">+ Create plan</button> }
    </div>

    <div class="card" style="margin-bottom:14px">
      <div class="scroll-x">
        <table class="tbl">
          <thead>
            <tr>
              <th>Plan ID</th><th>Billing</th><th>Tenure & Expiry</th><th class="r">Minutes</th><th class="r">Seats</th>
              @if (store.isFull()) { <th>Features</th> }
              <th class="r">Price</th><th>Overage</th><th class="r">Orgs</th><th></th>
            </tr>
          </thead>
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
                <td class="r mono">{{ p.seatLimit === null ? 'Unlimited' : p.seatLimit + ' seats' }}</td>
                @if (store.isFull()) {
                  <td>
                    <div style="display:flex; gap:4px; flex-wrap:wrap; max-width:220px">
                      @for (f of p.features; track f) { <span class="pill" style="font-size:10px">{{ featureLabels[f] }}</span> }
                      @if (!p.features.length) { <span class="muted" style="font-size:11.5px">Base</span> }
                    </div>
                  </td>
                }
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

    @if (store.isFull()) {
    <div class="card">
      <div class="card-head">
        <h2>Add-ons Catalog</h2>
        <span class="muted" style="font-size:12px">Attachable per workspace inside Org -> Plan & credits</span>
      </div>
      <div class="scroll-x">
        <table class="tbl">
          <thead><tr><th>Add-on ID</th><th>Name</th><th>Capability / Seat Boost</th><th class="r">Monthly Price</th></tr></thead>
          <tbody>
            @for (a of store.addonsCatalog(); track a.id) {
              <tr>
                <td class="mono muted">{{ a.id }}</td>
                <td>
                  <b>{{ a.name }}</b>
                  <div class="muted" style="font-size:11.5px">{{ a.description }}</div>
                </td>
                <td>
                  @if (a.feature) { <span class="pill pill-indigo">{{ featureLabels[a.feature] }}</span> }
                  @if (a.extraSeats) { <span class="pill pill-green">+{{ a.extraSeats }} seats</span> }
                </td>
                <td class="r num">{{ store.fmtInr(a.priceInrMonthly) }}/mo</td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    </div>
    }

    @if (editing(); as ed) {
      <div class="modal-backdrop" (click)="editing.set(null)">
        <div class="modal" (click)="$event.stopPropagation()">
          <div class="modal-head"><h3>{{ isNew ? 'Create Plan' : 'Edit · ' + ed.name }}</h3><button class="btn btn-sm" (click)="editing.set(null)">×</button></div>
          <div class="modal-body">
            @if (store.isFull() && !store.isSuperAdmin()) {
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
              <div class="field"><label>Seat limit (blank = unlimited)</label><input type="number" class="inp" [(ngModel)]="ed.seatLimit" placeholder="Unlimited" /></div>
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
            @if (store.isFull()) {
              <div class="field">
                <label>Included Enterprise Features</label>
                <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(175px, 1fr)); gap:6px; margin-top:4px">
                  @for (f of allFeatures; track f) {
                    <label style="display:flex; align-items:center; gap:6px; font-weight:400; font-size:12.5px">
                      <input type="checkbox" [checked]="ed.features.includes(f)" (change)="toggleFeature(ed, f)" />
                      <span>{{ featureLabels[f] }}</span>
                    </label>
                  }
                </div>
              </div>
            }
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
  readonly featureLabels = FEATURE_LABELS;
  readonly allFeatures = Object.keys(FEATURE_LABELS) as PlanFeature[];
  editing = signal<Plan | null>(null);
  isNew = false;

  @HostListener('document:keydown.escape')
  onEsc(): void { this.editing.set(null); }

  orgCount(planId: string): number { return this.store.state().orgs.filter((o) => o.planId === planId).length; }
  expiryRuleLabel(r: Plan['creditExpiryRule']): string {
    return r === 'end_of_period' ? 'Expire on end date' : r === 'rollover_30d' ? 'Rollover +30d' : 'Never expire';
  }

  toggleFeature(ed: Plan, f: PlanFeature): void {
    ed.features = ed.features.includes(f) ? ed.features.filter((x) => x !== f) : [...ed.features, f];
  }

  openEdit(p?: Plan): void {
    this.isNew = !p;
    this.editing.set(
      p ? { ...p, features: [...p.features] } : {
        id: newId('pln'), name: '', currency: 'INR', period: 'monthly', billing: 'monthly', termMonths: 12,
        defaultTenureDays: 30, creditExpiryRule: 'end_of_period', includedMinutes: 2000, priceInr: 40000,
        seatLimit: 25, features: ['audit_export'],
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
