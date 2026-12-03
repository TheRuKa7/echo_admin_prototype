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
        <h1>Plans Catalog</h1>
        <p>Commercial minute plans, prices, overage block rules, and low-balance warning thresholds.</p>
      </div>
      <div class="head-actions">
        <button
          class="btn btn-primary"
          [disabled]="!store.can('plans.write')"
          [title]="store.can('plans.write') ? 'Create a new commercial plan' : store.whyDenied('plans.write')"
          (click)="openEdit()"
        >+ Create plan</button>
      </div>
    </div>

    <div class="card">
      <div class="scroll-x">
        <table class="tbl">
          <thead><tr><th>Plan Name</th><th>Period</th><th class="r">Included Min</th><th class="r">Price</th><th>Overage Policy</th><th>Warnings</th><th class="r">Active Orgs</th><th></th></tr></thead>
          <tbody>
            @for (p of store.state().plans; track p.id) {
              <tr>
                <td><b>{{ p.name }}</b> <span class="mono muted" style="font-size:11px">{{ p.id }}</span></td>
                <td>{{ p.period }}</td>
                <td class="r mono">{{ p.overagePolicy === 'exempt' ? 'Unlimited' : store.fmtNum(p.includedMinutes) }}</td>
                <td class="r">{{ p.priceInr ? store.fmtInr(p.priceInr) : 'Free' }} ({{ p.currency }})</td>
                <td>
                  @if (p.overagePolicy === 'allow') {
                    <span class="pill pill-green">Allow: {{ p.blockSizeMinutes }}m @ {{ store.fmtInr(p.blockPriceInr) }} (cap {{ p.blockCapPerPeriod }})</span>
                  } @else if (p.overagePolicy === 'exempt') {
                    <span class="pill pill-indigo">Exempt (Internal)</span>
                  } @else {
                    <span class="pill">Block at 0</span>
                  }
                </td>
                <td class="mono">{{ p.warnThresholdPct1 }}% / {{ p.warnThresholdPct2 }}%</td>
                <td class="r"><b>{{ orgCount(p.id) }}</b></td>
                <td class="r">
                  <button class="btn btn-sm" [disabled]="!store.can('plans.write')" (click)="openEdit(p)">Edit</button>
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    </div>

    @if (editing(); as ed) {
      <div class="modal-backdrop" (click)="editing.set(null)">
        <div class="modal" (click)="$event.stopPropagation()">
          <div class="modal-head"><h3>{{ isNew ? 'Create Plan' : 'Edit Plan · ' + ed.name }}</h3><button class="btn btn-sm" (click)="editing.set(null)">×</button></div>
          <div class="modal-body">
            <div class="field"><label>Plan name</label><input class="inp" [(ngModel)]="ed.name" /></div>
            <div class="grid-2" style="gap:10px">
              <div class="field"><label>Currency</label>
                <select class="sel" [(ngModel)]="ed.currency"><option value="INR">INR (₹)</option><option value="USD">USD ($)</option></select>
              </div>
              <div class="field"><label>Billing period</label>
                <select class="sel" [(ngModel)]="ed.period"><option value="1_week">1 week</option><option value="4_weeks">4 weeks</option><option value="monthly">Monthly</option><option value="unlimited">Unlimited</option></select>
              </div>
              <div class="field"><label>Included minutes</label><input type="number" class="inp" [(ngModel)]="ed.includedMinutes" /></div>
              <div class="field"><label>Base price</label><input type="number" class="inp" [(ngModel)]="ed.priceInr" /></div>
            </div>
            <div class="field"><label>Overage policy</label>
              <select class="sel" [(ngModel)]="ed.overagePolicy">
                <option value="block">Block dialing at 0 remaining</option>
                <option value="allow">Allow auto-top-up blocks up to cap</option>
                <option value="exempt">Exempt (internal org)</option>
              </select>
            </div>
            @if (ed.overagePolicy === 'allow') {
              <div class="grid-2" style="gap:10px">
                <div class="field"><label>Block size (min)</label><input type="number" class="inp" [(ngModel)]="ed.blockSizeMinutes" /></div>
                <div class="field"><label>Block price</label><input type="number" class="inp" [(ngModel)]="ed.blockPriceInr" /></div>
                <div class="field"><label>Cap blocks / period</label><input type="number" class="inp" [(ngModel)]="ed.blockCapPerPeriod" /></div>
              </div>
            }
            <div class="grid-2" style="gap:10px">
              <div class="field"><label>Warn threshold 1 (%)</label><input type="number" class="inp" [(ngModel)]="ed.warnThresholdPct1" /></div>
              <div class="field"><label>Warn threshold 2 (%)</label><input type="number" class="inp" [(ngModel)]="ed.warnThresholdPct2" /></div>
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

  orgCount(planId: string): number {
    return this.store.state().orgs.filter((o) => o.planId === planId).length;
  }

  openEdit(p?: Plan): void {
    this.isNew = !p;
    this.editing.set(
      p
        ? { ...p }
        : {
            id: 'plan_' + Math.random().toString(36).slice(2, 7),
            name: '',
            currency: 'INR',
            period: 'monthly',
            includedMinutes: 2000,
            priceInr: 40000,
            overagePolicy: 'block',
            blockSizeMinutes: 1000,
            blockPriceInr: 18000,
            blockCapPerPeriod: 2,
            warnThresholdPct1: 80,
            warnThresholdPct2: 95,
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
