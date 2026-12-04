import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MockStoreService } from '../data/mock-store.service';
import { PagerComponent } from '../shared/pager.component';

@Component({
  selector: 'app-billing',
  standalone: true,
  imports: [FormsModule, RouterLink, PagerComponent],
  template: `
    <div class="page-head">
      <div>
        <h1>Billing & Usage</h1>
        <p>Monthly revenue, vendor costs (Telecom + STT + LLM + TTS), margin, and internal exempt costs.</p>
      </div>
      <div class="head-actions">
        <select class="sel" style="width:auto" [ngModel]="month()" (ngModelChange)="month.set($event); page.set(0)">
          @for (m of months; track m) { <option [value]="m">{{ m }}</option> }
        </select>
        @if (store.can('billing.export')) { <button class="btn btn-primary" (click)="exportCsv()">Export CSV</button> }
      </div>
    </div>

    <div class="kpi-grid">
      <div class="kpi"><div class="kpi-label">Revenue ({{ month() }})</div><div class="kpi-val">{{ store.fmtInr(totals().rev) }}</div></div>
      <div class="kpi"><div class="kpi-label">Vendor + exempt cost</div><div class="kpi-val">{{ store.fmtInr(totals().cost + totals().exCost) }}</div></div>
      <div class="kpi"><div class="kpi-label">Gross margin</div><div class="kpi-val">{{ totalMarginPct() }}</div></div>
      <div class="kpi">
        <div class="kpi-label">Month ROI</div>
        <div class="kpi-val" [style.color]="totalRoiPct() !== null && totalRoiPct()! < 0 ? 'var(--red)' : 'var(--green)'">
          {{ totalRoiPct() === null ? '—' : (totalRoiPct()! >= 0 ? '+' : '') + totalRoiPct() + '%' }}
        </div>
        <div class="kpi-sub">Net margin ÷ total cost</div>
      </div>
      <div class="kpi"><div class="kpi-label">Exempt cost</div><div class="kpi-val">{{ store.fmtInr(totals().exCost) }}</div><div class="kpi-sub">{{ store.fmtNum(totals().exMin) }}m internal/support</div></div>
    </div>

    <div class="toolbar">
      <input class="inp" [ngModel]="q()" (ngModelChange)="q.set($event); page.set(0)" placeholder="Filter organization…" />
    </div>

    <div class="card">
      <div class="scroll-x">
        <table class="tbl">
          <thead><tr><th>Organization</th><th class="r">Paid Min</th><th class="r">Revenue</th><th class="r">Vendor Cost</th><th class="r">Exempt Cost</th><th class="r">Margin</th><th class="r">ROI</th></tr></thead>
          <tbody>
            @for (r of paged(); track r.orgId) {
              @let roi = rowRoi(r);
              <tr>
                <td><a class="mono" [routerLink]="['/orgs', r.orgId]">{{ r.orgId }}</a></td>
                <td class="r">{{ store.fmtNum(r.paidMinutes) }}</td>
                <td class="r">{{ store.fmtInr(r.revenueInr) }}</td>
                <td class="r">{{ store.fmtInr(rowCost(r)) }}</td>
                <td class="r muted">{{ r.exemptMinutes ? store.fmtNum(r.exemptMinutes) + 'm (' + store.fmtInr(r.exemptCostInr) + ')' : '—' }}</td>
                <td class="r"><b>{{ rowMargin(r) }}</b></td>
                <td class="r num"><b [style.color]="roi !== null && roi < 0 ? 'var(--red)' : roi !== null ? 'var(--green)' : ''">{{ roi === null ? '—' : (roi >= 0 ? '+' : '') + roi + '%' }}</b></td>
              </tr>
            } @empty {
              <tr><td colspan="7"><div class="empty">No billing rows for {{ month() }}.</div></td></tr>
            }
          </tbody>
        </table>
      </div>
      <app-pager [total]="rows().length" [page]="page()" [pageSize]="pageSize()" (pageChange)="page.set($event)" (pageSizeChange)="pageSize.set($event)" />
    </div>
  `,
})
export class BillingComponent {
  readonly store = inject(MockStoreService);
  readonly months = ['2026-12', '2026-11', '2026-10', '2026-09', '2026-08', '2026-07'];
  month = signal('2026-12');
  q = signal('');
  page = signal(0);
  pageSize = signal(15);

  readonly rows = computed(() => {
    const query = this.q().trim().toLowerCase();
    return this.store.state().monthlyUsage.filter((m) =>
      m.month === this.month() && (!query || this.store.orgName(m.orgId).toLowerCase().includes(query))
    );
  });
  readonly paged = computed(() => {
    const s = this.page() * this.pageSize();
    return this.rows().slice(s, s + this.pageSize());
  });

  readonly totals = computed(() =>
    this.rows().reduce(
      (a, r) => ({ rev: a.rev + r.revenueInr, cost: a.cost + this.rowCost(r), exMin: a.exMin + r.exemptMinutes, exCost: a.exCost + r.exemptCostInr }),
      { rev: 0, cost: 0, exMin: 0, exCost: 0 }
    )
  );

  rowCost(r: { costTelecomInr: number; costSttInr: number; costLlmInr: number; costTtsInr: number }): number {
    return r.costTelecomInr + r.costSttInr + r.costLlmInr + r.costTtsInr;
  }
  rowMargin(r: { revenueInr: number; costTelecomInr: number; costSttInr: number; costLlmInr: number; costTtsInr: number; exemptCostInr: number }): string {
    if (!r.revenueInr) {
      // Vendor cost already covers exempt calls for internal/POC orgs; don't add exempt twice.
      const cost = this.rowCost(r);
      return cost ? `−${this.store.fmtInr(cost)} (no revenue)` : '—';
    }
    return Math.round(((r.revenueInr - this.rowCost(r) - r.exemptCostInr) / r.revenueInr) * 100) + '%';
  }
  totalMarginPct(): string {
    const t = this.totals();
    return t.rev ? Math.round(((t.rev - t.cost - t.exCost) / t.rev) * 100) + '%' : '—';
  }
  rowRoi(r: { revenueInr: number; costTelecomInr: number; costSttInr: number; costLlmInr: number; costTtsInr: number; exemptCostInr: number }): number | null {
    const c = this.rowCost(r) + r.exemptCostInr;
    return c ? Math.round(((r.revenueInr - c) / c) * 1000) / 10 : null;
  }
  totalRoiPct(): number | null {
    const t = this.totals();
    const c = t.cost + t.exCost;
    return c ? Math.round(((t.rev - c) / c) * 1000) / 10 : null;
  }
  exportCsv(): void {
    this.store.downloadCsv(
      `echo_billing_${this.month()}.csv`,
      ['Org', 'Month', 'Paid Min', 'Revenue INR', 'Vendor Cost INR', 'Exempt Min', 'Exempt Cost INR'],
      this.rows().map((r) => [this.store.orgName(r.orgId), r.month, r.paidMinutes, r.revenueInr, this.rowCost(r), r.exemptMinutes, r.exemptCostInr])
    );
  }
}
