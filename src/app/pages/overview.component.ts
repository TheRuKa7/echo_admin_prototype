import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MockStoreService } from '../data/mock-store.service';

@Component({
  selector: 'app-overview',
  standalone: true,
  imports: [RouterLink],
  template: `
    <div class="page-head">
      <div>
        <h1>Platform Overview</h1>
        <p>Cross-organization health, commercial utilization, exempt internal usage, and actions requiring staff attention.</p>
      </div>
      <div class="head-actions">
        <a class="btn" routerLink="/orgs">Manage organizations</a>
        <a class="btn btn-primary" routerLink="/sessions">Support sessions</a>
      </div>
    </div>

    <div class="kpi-grid">
      <div class="kpi">
        <div class="kpi-label">Active organizations</div>
        <div class="kpi-val">{{ activeOrgsCount() }} <span class="muted" style="font-size:13px">/ {{ store.state().orgs.length }}</span></div>
        <div class="kpi-sub">{{ suspendedCount() }} suspended · 1 internal org</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">MRR (Dec 2026)</div>
        <div class="kpi-val">{{ store.fmtInr(mrrInr()) }}</div>
        <div class="kpi-sub">Across active paid plans</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">Paid minutes (30d)</div>
        <div class="kpi-val">{{ store.fmtNum(paidMinutes30d()) }}</div>
        <div class="kpi-sub">Metered from customer wallets</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">Exempt minutes (30d · our cost)</div>
        <div class="kpi-val">{{ store.fmtNum(exemptStats().mins) }} min</div>
        <div class="kpi-sub">0 charged to customers · Cost {{ store.fmtInr(exemptStats().cost) }}</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">Orgs under 20% balance</div>
        <div class="kpi-val" [style.color]="lowBalanceOrgs().length ? 'var(--red)' : ''">{{ lowBalanceOrgs().length }}</div>
        <div class="kpi-sub">{{ lowBalanceNames() }}</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">Pending approvals</div>
        <div class="kpi-val">{{ store.pendingApprovalsCount() }}</div>
        <div class="kpi-sub"><a routerLink="/approvals">Review queue →</a></div>
      </div>
    </div>

    <div class="grid-2">
      <section class="card">
        <div class="card-head">
          <h2>Attention & alerts</h2>
          <span class="pill">{{ alerts().length }} active</span>
        </div>
        <div style="display:grid">
          @for (al of alerts(); track al.id) {
            <a class="alert-row" [routerLink]="['/orgs', al.orgId]">
              <div>
                <div style="display:flex; align-items:center; gap:8px">
                  <span class="pill" [class.pill-red]="al.sev === 'high'" [class.pill-amber]="al.sev === 'med'">{{ al.kind }}</span>
                  <b>{{ al.orgName }}</b>
                </div>
                <div class="sec" style="font-size:12.5px; margin-top:4px">{{ al.detail }}</div>
              </div>
              <span class="muted" style="font-size:12px">Inspect →</span>
            </a>
          } @empty {
            <div class="empty">No active operational alerts across customer orgs.</div>
          }
        </div>
      </section>

      <section class="card">
        <div class="card-head">
          <h2>Recent audit & staff activity</h2>
          <a routerLink="/audit" style="font-size:12px">View full log →</a>
        </div>
        <div class="scroll-x">
          <table class="tbl">
            <thead><tr><th>When</th><th>Actor</th><th>Org</th><th>Action</th></tr></thead>
            <tbody>
              @for (a of store.state().audit.slice(0, 6); track a.id) {
                <tr>
                  <td class="mono muted">{{ a.timestamp.slice(0, 16).replace('T', ' ') }}</td>
                  <td>{{ store.maskEmail(a.actor) }}</td>
                  <td><a [routerLink]="a.orgId === 'global' ? '/audit' : ['/orgs', a.orgId]">{{ a.orgName }}</a></td>
                  <td><span class="mono" style="word-break: break-word">{{ a.action }}</span></td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </section>
    </div>
  `,
  styles: [`
    .alert-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 12px 16px; border-bottom: 1px solid var(--ds-border); color: var(--ds-text); text-decoration: none; }
    .alert-row:last-child { border-bottom: none; }
    .alert-row:hover { background: var(--ds-hover); text-decoration: none; }
  `],
})
export class OverviewComponent {
  readonly store = inject(MockStoreService);

  readonly activeOrgsCount = computed(() => this.store.state().orgs.filter((o) => o.status === 'active' || o.status === 'trial').length);
  readonly suspendedCount = computed(() => this.store.state().orgs.filter((o) => o.status === 'suspended').length);

  readonly mrrInr = computed(() =>
    this.store.state().monthlyUsage
      .filter((m) => m.month === '2026-12')
      .reduce((acc, m) => acc + m.revenueInr, 0)
  );

  readonly paidMinutes30d = computed(() =>
    this.store.state().monthlyUsage
      .filter((m) => m.month === '2026-12')
      .reduce((acc, m) => acc + m.paidMinutes, 0)
  );

  readonly exemptStats = computed(() => {
    const dec = this.store.state().monthlyUsage.filter((m) => m.month === '2026-12');
    return {
      mins: dec.reduce((a, m) => a + m.exemptMinutes, 0),
      cost: dec.reduce((a, m) => a + m.exemptCostInr, 0),
    };
  });

  readonly lowBalanceOrgs = computed(() =>
    this.store.state().orgs.filter((o) => o.type !== 'internal' && this.store.minutesPctLeft(o) < 20)
  );
  readonly lowBalanceNames = computed(() =>
    this.lowBalanceOrgs().map((o) => o.name).join(', ') || 'All wallets healthy'
  );

  readonly alerts = computed(() => {
    const out: { id: string; orgId: string; orgName: string; kind: string; sev: 'high' | 'med'; detail: string }[] = [];
    for (const o of this.store.state().orgs) {
      const pct = this.store.minutesPctLeft(o);
      if (o.status === 'suspended') {
        out.push({ id: o.id + '_susp', orgId: o.id, orgName: o.name, kind: 'Suspended Org', sev: 'high', detail: 'Account suspended; Legal Hold active on retention artifacts.' });
      } else if (o.type !== 'internal' && pct < 20) {
        out.push({ id: o.id + '_bal', orgId: o.id, orgName: o.name, kind: 'Low Balance', sev: 'high', detail: `Only ${this.store.minutesRemaining(o)} min left (${pct}% of plan). Risk of dial block.` });
      }
      if (o.failureRate7d >= 10) {
        out.push({ id: o.id + '_fail', orgId: o.id, orgName: o.name, kind: 'Failure Spike', sev: 'med', detail: `7d call failure rate ${o.failureRate7d}% exceeds 10% threshold.` });
      }
      if (o.planId === 'plan_pi_phase1') {
        out.push({ id: o.id + '_exp', orgId: o.id, orgName: o.name, kind: 'Plan Transition', sev: 'med', detail: 'PI Phase 1 ends 29 Jan 2027 — prepare switch to PI Monthly.' });
      }
    }
    return out;
  });
}
