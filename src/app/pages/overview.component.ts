import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MockStoreService } from '../data/mock-store.service';

@Component({
  selector: 'app-overview',
  standalone: true,
  imports: [RouterLink, FormsModule],
  template: `
    <div class="page-head">
      <div>
        <h1>Overview</h1>
        <p>Tenancy health, portfolio ROI, expiring credits, and approvals across {{ store.state().orgs.length }} workspaces.</p>
      </div>
      <div class="head-actions">
        <a class="btn" routerLink="/orgs">Organizations</a>
        @if (store.routeEnabled('/sessions')) {
          <a class="btn btn-primary" routerLink="/sessions">Start session</a>
        }
      </div>
    </div>

    <div class="kpi-grid">
      <div class="kpi">
        <div class="kpi-label">Active orgs</div>
        <div class="kpi-val">{{ activeOrgsCount() }} <span class="muted" style="font-size:13px">/ {{ store.state().orgs.length }}</span></div>
        <div class="kpi-sub">{{ suspendedCount() }} suspended · 1 internal</div>
      </div>
      @if (store.isFull()) {
      <div class="kpi">
        <div class="kpi-label">MRR (Dec)</div>
        <div class="kpi-val">{{ store.fmtInr(mrrInr()) }}</div>
        <div class="kpi-sub">Paid monthly recurring</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">Portfolio ROI ({{ roiPeriod() ? roiPeriod() + 'm' : 'all' }})</div>
        <div class="kpi-val" [style.color]="portfolio().roiPct !== null && portfolio().roiPct! < 0 ? 'var(--red)' : 'var(--green)'">
          {{ portfolio().roiPct === null ? '—' : (portfolio().roiPct! >= 0 ? '+' : '') + portfolio().roiPct + '%' }}
        </div>
        <div class="kpi-sub">
          Margin {{ store.fmtInr(portfolio().margin) }} · {{ store.fmtInr(portfolio().revenue) }} rev / {{ store.fmtInr(portfolio().totalCost) }} cost
        </div>
      </div>
      }
      <div class="kpi">
        <div class="kpi-label">Paid usage (30d)</div>
        <div class="kpi-val">{{ store.fmtNum(paidMinutes30d()) }}m</div>
        <div class="kpi-sub">Deducted from org lots</div>
      </div>
      @if (store.isFull() && store.routeEnabled('/billing')) {
      <div class="kpi">
        <div class="kpi-label">Exempt / Internal cost</div>
        <div class="kpi-val">{{ store.fmtInr(portfolio().internalCost + exemptStats().cost) }}</div>
        <div class="kpi-sub">{{ store.fmtNum(exemptStats().mins) }}m support + internal R&D</div>
      </div>
      }
      <div class="kpi">
        <div class="kpi-label">Expiring ≤ 7d</div>
        <div class="kpi-val" [style.color]="expiringOrgsCount() ? 'var(--warn)' : ''">{{ expiringOrgsCount() }}</div>
        <div class="kpi-sub"><a routerLink="/orgs">Review tenures →</a></div>
      </div>
      @if (store.routeEnabled('/approvals')) {
      <div class="kpi">
        <div class="kpi-label">Waiting on you</div>
        <div class="kpi-val">{{ store.pendingApprovalsCount() }}</div>
        <div class="kpi-sub"><a routerLink="/approvals">Review queue →</a></div>
      </div>
      }
    </div>

    <div [class.grid-2]="store.isFull()" style="margin-bottom:14px">
      @if (store.isFull()) {
      <section class="card">
        <div class="card-head">
          <h2>Priority alerts</h2>
          <span class="muted" style="font-size:12px">Showing top {{ alerts().length }}</span>
        </div>
        <div>
          @for (al of alerts(); track al.id) {
            <a class="alert-row" [routerLink]="['/orgs', al.orgId]">
              <div style="min-width:0">
                <div style="display:flex; align-items:center; gap:7px">
                  <span class="dot" [class.dot-red]="al.sev === 'high'" [class.dot-amber]="al.sev === 'med'"></span>
                  <b class="mono">{{ al.orgId }}</b>
                  <span class="pill" style="font-size:10.5px">{{ al.kind }}</span>
                </div>
                <div class="muted trunc" style="font-size:12px; margin-top:2px">{{ al.detail }}</div>
              </div>
              <span class="muted" style="font-size:12px">→</span>
            </a>
          } @empty {
            <div class="empty">All organizations healthy.</div>
          }
        </div>
      </section>
      }

      <section class="card">
        <div class="card-head">
          <h2>Recent activity</h2>
          @if (store.routeEnabled('/audit')) { <a routerLink="/audit" style="font-size:12px">All events →</a> }
        </div>
        <div class="scroll-x">
          <table class="tbl">
            <thead><tr><th>Time</th><th>Actor</th><th>Org ID</th><th>Action</th></tr></thead>
            <tbody>
              @for (a of store.state().audit.slice(0, 6); track a.id) {
                <tr>
                  <td class="mono muted">{{ a.timestamp.slice(5, 16).replace('T', ' ') }}</td>
                  <td class="trunc" style="max-width:130px">{{ store.maskEmail(a.actor) }}</td>
                  <td><a class="mono" [routerLink]="a.orgId === 'global' ? (store.routeEnabled('/audit') ? '/audit' : '/overview') : ['/orgs', a.orgId]">{{ a.orgId }}</a></td>
                  <td><span class="mono" style="word-break: break-word">{{ a.action }}</span></td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </section>
    </div>

    @if (store.isFull()) {
    <section class="card">
      <div class="card-head">
        <div>
          <h2>ROI by Organization</h2>
          <span class="muted" style="font-size:11.5px">Margin ÷ total cost (Telecom + STT + LLM + TTS + Exempt) · Customer workspaces</span>
        </div>
        <select class="sel" style="width:auto; padding:4px 8px; font-size:12px" [ngModel]="roiPeriod()" (ngModelChange)="roiPeriod.set(+$event)">
          <option [ngValue]="1">Last 1 month</option>
          <option [ngValue]="3">Last 3 months</option>
          <option [ngValue]="6">Last 6 months</option>
          <option [ngValue]="0">All seeded</option>
        </select>
      </div>
      <div class="grid-2" style="padding:14px; gap:14px">
        <div>
          <div class="muted" style="font-size:11.5px; font-weight:650; text-transform:uppercase; margin-bottom:6px">Top 5 Performers</div>
          <div class="scroll-x">
            <table class="tbl">
              <thead><tr><th>Organization</th><th class="r">Rev</th><th class="r">Cost</th><th class="r">ROI</th></tr></thead>
              <tbody>
                @for (r of topRoi(); track r.id) {
                  <tr>
                    <td><a class="mono" [routerLink]="['/orgs', r.id]">{{ r.name }}</a></td>
                    <td class="r num">{{ store.fmtInr(r.revenue) }}</td>
                    <td class="r num">{{ store.fmtInr(r.cost) }}</td>
                    <td class="r num"><b [style.color]="r.roiPct !== null && r.roiPct >= 0 ? 'var(--green)' : 'var(--red)'">{{ r.roiPct === null ? '—' : '+' + r.roiPct + '%' }}</b></td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </div>
        <div>
          <div class="muted" style="font-size:11.5px; font-weight:650; text-transform:uppercase; margin-bottom:6px">Bottom 5 / Negative Margin</div>
          <div class="scroll-x">
            <table class="tbl">
              <thead><tr><th>Organization</th><th class="r">Rev</th><th class="r">Cost</th><th class="r">ROI</th></tr></thead>
              <tbody>
                @for (r of bottomRoi(); track r.id) {
                  <tr>
                    <td><a class="mono" [routerLink]="['/orgs', r.id]">{{ r.name }}</a></td>
                    <td class="r num">{{ store.fmtInr(r.revenue) }}</td>
                    <td class="r num">{{ store.fmtInr(r.cost) }}</td>
                    <td class="r num"><b [style.color]="r.roiPct !== null && r.roiPct < 0 ? 'var(--red)' : 'var(--green)'">{{ r.roiPct === null ? '—' : (r.roiPct >= 0 ? '+' : '') + r.roiPct + '%' }}</b></td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </section>
    }
  `,
  styles: [`
    .alert-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 10px 16px; border-bottom: 1px solid var(--ds-border); color: var(--ds-text); text-decoration: none; }
    .alert-row:last-child { border-bottom: none; }
    .alert-row:hover { background: var(--ds-hover); text-decoration: none; }
  `],
})
export class OverviewComponent {
  readonly store = inject(MockStoreService);
  roiPeriod = signal<number>(6);

  readonly portfolio = computed(() => this.store.portfolioRoi(this.roiPeriod()));

  readonly orgRoiRows = computed(() => {
    const m = this.roiPeriod();
    return this.store.state().orgs
      .filter((o) => o.type !== 'internal')
      .map((o) => ({ id: o.id, name: o.name, ...this.store.orgRoi(o.id, m) }))
      .filter((r) => r.cost > 0 || r.revenue > 0);
  });

  readonly topRoi = computed(() =>
    [...this.orgRoiRows()].sort((a, b) => (b.roiPct ?? -9999) - (a.roiPct ?? -9999)).slice(0, 5)
  );
  readonly bottomRoi = computed(() =>
    [...this.orgRoiRows()].sort((a, b) => (a.roiPct ?? 9999) - (b.roiPct ?? 9999)).slice(0, 5)
  );

  readonly activeOrgsCount = computed(() => this.store.state().orgs.filter((o) => o.status === 'active' || o.status === 'trial').length);
  readonly suspendedCount = computed(() => this.store.state().orgs.filter((o) => o.status === 'suspended').length);

  readonly mrrInr = computed(() =>
    this.store.state().monthlyUsage.filter((m) => m.month === '2026-12').reduce((acc, m) => acc + m.revenueInr, 0)
  );
  readonly paidMinutes30d = computed(() =>
    this.store.state().monthlyUsage.filter((m) => m.month === '2026-12').reduce((acc, m) => acc + m.paidMinutes, 0)
  );
  readonly exemptStats = computed(() =>
    this.store.state().monthlyUsage.filter((m) => m.month === '2026-12').reduce(
      (a, m) => ({ mins: a.mins + m.exemptMinutes, cost: a.cost + m.exemptCostInr }),
      { mins: 0, cost: 0 }
    )
  );

  readonly expiringOrgsCount = computed(() =>
    this.store.state().orgs.filter((o) => this.store.isExpiringSoon(o) || this.store.isAccessExpired(o)).length
  );

  readonly alerts = computed(() => {
    const out: { id: string; orgId: string; orgName: string; kind: string; sev: 'high' | 'med'; detail: string }[] = [];
    for (const o of this.store.state().orgs) {
      const days = this.store.daysUntil(o.accessValidUntil);
      const pct = this.store.minutesPctLeft(o);
      if (o.status === 'suspended') {
        out.push({ id: o.id + '_susp', orgId: o.id, orgName: o.name, kind: 'Suspended', sev: 'high', detail: `Suspended${o.accessValidUntil ? ' · expired ' + o.accessValidUntil : ''}` });
      } else if (days !== null && days <= 7 && o.type !== 'internal') {
        out.push({ id: o.id + '_exp', orgId: o.id, orgName: o.name, kind: `Expires in ${Math.max(0, days)}d`, sev: 'high', detail: `Access ends ${o.accessValidUntil} -> ${o.onExpiryAction.replace('_', ' ')}` });
      } else if (o.type !== 'internal' && pct < 20) {
        out.push({ id: o.id + '_bal', orgId: o.id, orgName: o.name, kind: 'Low balance', sev: 'high', detail: `${this.store.minutesRemaining(o)}m left (${pct}%)` });
      } else if (o.failureRate7d >= 10) {
        out.push({ id: o.id + '_fail', orgId: o.id, orgName: o.name, kind: 'Failure spike', sev: 'med', detail: `${o.failureRate7d}% failed calls (7d)` });
      }
      if (out.length >= 8) break;
    }
    return out;
  });
}
