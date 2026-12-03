import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MockStoreService } from '../data/mock-store.service';

@Component({
  selector: 'app-billing',
  standalone: true,
  imports: [FormsModule, RouterLink],
  template: `
    <div class="page-head">
      <div>
        <h1>Billing & Cross-Org Usage</h1>
        <p>Track monthly customer minutes, billed revenue, underlying telecom/STT/LLM/TTS costs, margin, and internal exempt costs.</p>
      </div>
      <div class="head-actions">
        <select class="sel" style="width:auto" [ngModel]="month()" (ngModelChange)="month.set($event)">
          @for (m of months; track m) { <option [value]="m">{{ m }}</option> }
        </select>
        <button
          class="btn btn-primary"
          [disabled]="!store.can('billing.export')"
          [title]="store.can('billing.export') ? 'Download monthly usage & margin CSV' : store.whyDenied('billing.export')"
          (click)="exportCsv()"
        >Export CSV</button>
      </div>
    </div>

    <div class="kpi-grid">
      <div class="kpi"><div class="kpi-label">Total revenue ({{ month() }})</div><div class="kpi-val">{{ store.fmtInr(totals().rev) }}</div></div>
      <div class="kpi"><div class="kpi-label">Vendor + exempt cost</div><div class="kpi-val">{{ store.fmtInr(totals().cost + totals().exCost) }}</div></div>
      <div class="kpi"><div class="kpi-label">Net gross margin</div><div class="kpi-val">{{ totalMarginPct() }}</div></div>
      <div class="kpi"><div class="kpi-label">Exempt minutes (internal cost)</div><div class="kpi-val">{{ store.fmtNum(totals().exMin) }} min</div><div class="kpi-sub">Cost {{ store.fmtInr(totals().exCost) }} · 0 billed</div></div>
    </div>

    <div class="card">
      <div class="scroll-x">
        <table class="tbl">
          <thead><tr><th>Organization</th><th class="r">Paid Min</th><th class="r">Revenue</th><th class="r">Telecom+STT+LLM+TTS</th><th class="r">Exempt Min (Cost)</th><th class="r">Overage Blocks</th><th class="r">Margin</th></tr></thead>
          <tbody>
            @for (r of rows(); track r.orgId) {
              <tr>
                <td><a [routerLink]="['/orgs', r.orgId]"><b>{{ store.orgName(r.orgId) }}</b></a></td>
                <td class="r">{{ store.fmtNum(r.paidMinutes) }}</td>
                <td class="r">{{ store.fmtInr(r.revenueInr) }}</td>
                <td class="r">{{ store.fmtInr(rowCost(r)) }}</td>
                <td class="r muted">{{ store.fmtNum(r.exemptMinutes) }} min ({{ store.fmtInr(r.exemptCostInr) }})</td>
                <td class="r">{{ r.overageBlocks }}</td>
                <td class="r"><b>{{ rowMargin(r) }}</b></td>
              </tr>
            } @empty {
              <tr><td colspan="7"><div class="empty">No usage recorded for {{ month() }}.</div></td></tr>
            }
          </tbody>
        </table>
      </div>
    </div>
  `,
})
export class BillingComponent {
  readonly store = inject(MockStoreService);
  readonly months = ['2026-12', '2026-11', '2026-10', '2026-09', '2026-08', '2026-07'];
  month = signal('2026-12');

  readonly rows = computed(() => this.store.state().monthlyUsage.filter((m) => m.month === this.month()));

  readonly totals = computed(() =>
    this.rows().reduce(
      (a, r) => ({
        rev: a.rev + r.revenueInr,
        cost: a.cost + this.rowCost(r),
        exMin: a.exMin + r.exemptMinutes,
        exCost: a.exCost + r.exemptCostInr,
      }),
      { rev: 0, cost: 0, exMin: 0, exCost: 0 }
    )
  );

  rowCost(r: { costTelecomInr: number; costSttInr: number; costLlmInr: number; costTtsInr: number }): number {
    return r.costTelecomInr + r.costSttInr + r.costLlmInr + r.costTtsInr;
  }

  rowMargin(r: { revenueInr: number; costTelecomInr: number; costSttInr: number; costLlmInr: number; costTtsInr: number; exemptCostInr: number }): string {
    if (!r.revenueInr) return '—';
    return Math.round(((r.revenueInr - this.rowCost(r) - r.exemptCostInr) / r.revenueInr) * 100) + '%';
  }

  totalMarginPct(): string {
    const t = this.totals();
    if (!t.rev) return '—';
    return Math.round(((t.rev - t.cost - t.exCost) / t.rev) * 100) + '%';
  }

  exportCsv(): void {
    this.store.downloadCsv(
      `echo_billing_${this.month()}.csv`,
      ['Org', 'Month', 'Paid Min', 'Revenue INR', 'Vendor Cost INR', 'Exempt Min', 'Exempt Cost INR', 'Overage Blocks'],
      this.rows().map((r) => [this.store.orgName(r.orgId), r.month, r.paidMinutes, r.revenueInr, this.rowCost(r), r.exemptMinutes, r.exemptCostInr, r.overageBlocks])
    );
  }
}
