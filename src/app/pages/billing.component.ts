import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { EnginePreset, MonthlyUsage } from '../data/models';
import { MockStoreService } from '../data/mock-store.service';
import { ENGINE_PRESET_LABELS } from '../data/seed';
import { PagerComponent } from '../shared/pager.component';

@Component({
  selector: 'app-billing',
  standalone: true,
  imports: [FormsModule, RouterLink, PagerComponent],
  template: `
    <div class="page-head">
      <div>
        <h1>Billing & Usage</h1>
        <p>Monthly revenue, vendor costs (Telco + live STS or STT/LLM/TTS + post-call analysis), margin, and internal exempt costs.</p>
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

    <div class="grid-2" style="margin-bottom:14px; gap:14px">
      <section class="card card-pad">
        <h3 style="margin:0 0 8px; font-size:14px">Vendor cost by component ({{ month() }})</h3>
        @for (c of components(); track c.label) {
          <div class="bar-row">
            <span>{{ c.label }}</span>
            <div class="bar"><div [style.width.%]="c.pct"></div></div>
            <b class="mono">{{ store.fmtInr(c.value) }}</b>
          </div>
        }
      </section>
      <section class="card">
        <div class="card-head"><h3>Cost by engine preset (estimated, MTD)</h3></div>
        <table class="tbl">
          <thead><tr><th>Preset</th><th class="r">Agents</th><th class="r">Minutes</th><th class="r">Est. cost</th><th class="r">₹/min</th></tr></thead>
          <tbody>
            @for (p of presetMix(); track p.preset) {
              <tr>
                <td><span class="pill">{{ presetLabels[p.preset] }}</span></td>
                <td class="r">{{ p.agents }}</td>
                <td class="r">{{ store.fmtNum(p.minutes) }}</td>
                <td class="r"><b>{{ store.fmtInr(p.cost) }}</b></td>
                <td class="r mono">{{ p.minutes ? '₹' + (p.cost / p.minutes).toFixed(2) : '—' }}</td>
              </tr>
            }
          </tbody>
        </table>
        <div class="muted" style="font-size:11.5px; padding:8px 16px">From each agent's current preset and placeholder rates; Echo does not store the engine per call yet.</div>
      </section>
    </div>

    <div class="toolbar">
      <input class="inp" [ngModel]="q()" (ngModelChange)="q.set($event); page.set(0)" placeholder="Filter organization…" />
    </div>

    <div class="card">
      <div class="scroll-x">
        <table class="tbl">
          <thead><tr><th>Organization</th><th class="r">Paid Min</th><th class="r">Revenue</th><th class="r">Telco</th><th class="r">Engine</th><th class="r">Analysis</th><th class="r">Vendor Cost</th><th class="r">Exempt Cost</th><th class="r">Margin</th><th class="r">ROI</th></tr></thead>
          <tbody>
            @for (r of paged(); track r.orgId) {
              @let roi = rowRoi(r);
              <tr>
                <td><a class="mono" [routerLink]="['/orgs', r.orgId]">{{ r.orgId }}</a></td>
                <td class="r">{{ store.fmtNum(r.paidMinutes) }}</td>
                <td class="r">{{ store.fmtInr(r.revenueInr) }}</td>
                <td class="r muted">{{ store.fmtInr(r.costTelecomInr) }}</td>
                <td class="r muted" [title]="(r.costStsInr ? 'STS ' + store.fmtInr(r.costStsInr) : 'STT ' + store.fmtInr(r.costSttInr) + ' · LLM ' + store.fmtInr(r.costLlmInr) + ' · TTS ' + store.fmtInr(r.costTtsInr))">{{ store.fmtInr(engineCost(r)) }} <span class="pill" style="font-size:10px">{{ r.costStsInr ? 'STS' : 'Cascade' }}</span></td>
                <td class="r muted">{{ store.fmtInr(r.costAnalysisInr || 0) }}</td>
                <td class="r">{{ store.fmtInr(rowCost(r)) }}</td>
                <td class="r muted">{{ r.exemptMinutes ? store.fmtNum(r.exemptMinutes) + 'm (' + store.fmtInr(r.exemptCostInr) + ')' : '—' }}</td>
                <td class="r"><b>{{ rowMargin(r) }}</b></td>
                <td class="r num"><b [style.color]="roi !== null && roi < 0 ? 'var(--red)' : roi !== null ? 'var(--green)' : ''">{{ roi === null ? '—' : (roi >= 0 ? '+' : '') + roi + '%' }}</b></td>
              </tr>
            } @empty {
              <tr><td colspan="10"><div class="empty">No billing rows for {{ month() }}.</div></td></tr>
            }
          </tbody>
        </table>
      </div>
      <app-pager [total]="rows().length" [page]="page()" [pageSize]="pageSize()" (pageChange)="page.set($event)" (pageSizeChange)="pageSize.set($event)" />
    </div>
  `,
  styles: [`
    .bar-row { display: grid; grid-template-columns: 170px 1fr 90px; gap: 10px; align-items: center; font-size: 12.5px; padding: 4px 0; }
    .bar-row b { text-align: right; }
    .bar { height: 8px; background: var(--ds-hover); border-radius: 4px; overflow: hidden; }
    .bar > div { height: 100%; background: var(--ds-accent, #047857); }
  `],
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

  readonly presetLabels = ENGINE_PRESET_LABELS;

  rowCost(r: MonthlyUsage): number {
    return this.store.vendorCost(r);
  }
  engineCost(r: MonthlyUsage): number {
    return r.costSttInr + r.costLlmInr + r.costTtsInr + (r.costStsInr || 0);
  }
  readonly components = computed(() => {
    const t = this.rows().reduce(
      (a, r) => ({ tel: a.tel + r.costTelecomInr, sts: a.sts + (r.costStsInr || 0), stt: a.stt + r.costSttInr, llm: a.llm + r.costLlmInr, tts: a.tts + r.costTtsInr, ana: a.ana + (r.costAnalysisInr || 0) }),
      { tel: 0, sts: 0, stt: 0, llm: 0, tts: 0, ana: 0 }
    );
    const list = [
      { label: 'Telco (Ozonetel)', value: t.tel },
      { label: 'Live STS (Gemini / Grok)', value: t.sts },
      { label: 'STT', value: t.stt },
      { label: 'LLM', value: t.llm },
      { label: 'TTS', value: t.tts },
      { label: 'Post-call analysis', value: t.ana },
    ];
    const max = Math.max(1, ...list.map((c) => c.value));
    return list.map((c) => ({ ...c, pct: Math.round((c.value / max) * 100) }));
  });
  readonly presetMix = computed(() => {
    const out = new Map<EnginePreset, { preset: EnginePreset; agents: number; minutes: number; cost: number }>();
    for (const a of this.store.state().agents) {
      const p = out.get(a.preset) || { preset: a.preset, agents: 0, minutes: 0, cost: 0 };
      p.agents++; p.minutes += a.minutesMtd; p.cost += this.store.agentCost(a).total;
      out.set(a.preset, p);
    }
    return [...out.values()].sort((x, y) => y.cost - x.cost);
  });
  rowMargin(r: MonthlyUsage): string {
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
  rowRoi(r: MonthlyUsage): number | null {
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
      ['Org', 'Month', 'Paid Min', 'Revenue INR', 'Telco INR', 'STS INR', 'STT INR', 'LLM INR', 'TTS INR', 'Analysis INR', 'Vendor Cost INR', 'Exempt Min', 'Exempt Cost INR'],
      this.rows().map((r) => [this.store.orgName(r.orgId), r.month, r.paidMinutes, r.revenueInr, r.costTelecomInr, r.costStsInr || 0, r.costSttInr, r.costLlmInr, r.costTtsInr, r.costAnalysisInr || 0, this.rowCost(r), r.exemptMinutes, r.exemptCostInr])
    );
  }
}
