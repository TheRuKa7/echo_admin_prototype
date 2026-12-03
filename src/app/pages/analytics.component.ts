import { Component, inject } from '@angular/core';
import { MockStoreService } from '../data/mock-store.service';

@Component({
  selector: 'app-analytics',
  standalone: true,
  template: `
    <div class="page-head">
      <div>
        <div style="display:flex; align-items:center; gap:8px">
          <h1>Product Analytics</h1>
          <span class="pill pill-indigo">Phase 2 Preview</span>
        </div>
        <p>PostHog adoption &amp; launch funnels · Caller phones, names, and transcripts scrubbed before ingestion.</p>
      </div>
    </div>

    <div class="grid-2">
      <div class="card card-pad">
        <h3 style="margin:0 0 12px; font-size:14px">Daily Active Customer Users (7d)</h3>
        <div style="display:grid; gap:10px">
          @for (row of dauRows; track row.org) {
            <div>
              <div style="display:flex; justify-content:space-between; font-size:12.5px; margin-bottom:4px">
                <b>{{ row.org }}</b>
                <span class="mono">{{ row.dau }} DAU · {{ row.sessions }} sessions/d</span>
              </div>
              <div class="bar"><span [style.width.%]="row.pct"></span></div>
            </div>
          }
        </div>
      </div>

      <div class="card card-pad">
        <h3 style="margin:0 0 12px; font-size:14px">Campaign Launch Funnel (30d)</h3>
        <div style="display:grid; gap:10px">
          @for (f of funnel; track f.step) {
            <div>
              <div style="display:flex; justify-content:space-between; font-size:12.5px; margin-bottom:4px">
                <span>{{ f.step }}</span>
                <span class="mono"><b>{{ store.fmtNum(f.count) }}</b> ({{ f.pct }}%)</span>
              </div>
              <div class="bar"><span [style.width.%]="f.pct"></span></div>
            </div>
          }
        </div>
      </div>
    </div>
  `,
})
export class AnalyticsComponent {
  readonly store = inject(MockStoreService);
  readonly dauRows = [
    { org: 'Moglix', dau: 18, sessions: 54, pct: 90 },
    { org: 'PI Industries', dau: 7, sessions: 19, pct: 35 },
    { org: 'Cognilix Internal', dau: 9, sessions: 41, pct: 45 },
    { org: 'Acme Logistics', dau: 2, sessions: 4, pct: 10 },
  ];
  readonly funnel = [
    { step: '1. New Campaign modal', count: 312, pct: 100 },
    { step: '2. Sheet upload & conversion', count: 274, pct: 88 },
    { step: '3. Validation & dial start', count: 249, pct: 80 },
    { step: '4. Completed & exported', count: 221, pct: 71 },
  ];
}
